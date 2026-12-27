import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { routeMotionEnabled } from '../routeMotion';

// Leaflet popup strings are HTML. Facility names come from public map data.
function escaped(value: string) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  title: string;
  type?: 'user' | 'destination' | 'police' | 'hospital' | 'hazard' | 'pharmacy' | 'metro';
  subtitle?: string;
  phone?: string;
}

export interface MapViewProps {
  center?: [number, number];
  zoom?: number;
  markers?: MapMarkerItem[];
  routeCoordinates?: [number, number][];
  alternatives?: { id: string; coordinates: [number,number][]; color: string }[];
  onAlternative?: (id: string) => void;
  routeColor?: string;
  routeReplay?: number;
  followDevice?: boolean;
  showUserPulse?: boolean;
  userPosition?: [number, number];
  fitDestination?: [number, number];
  userLabel?: string;
  accuracy?: number;
  onLocate?: () => void;
  className?: string;
  onMarkerClick?: (marker: MapMarkerItem) => void;
  interactive?: boolean;
  draggableUser?: boolean;
  onUserPositionChange?: (lat: number, lng: number) => void;
  onMapClick?: (lat: number, lng: number) => void;
  isLocateMode?: boolean;
}

/**
 * Leaflet map using free, properly-licensed tiles:
 *   • Standard  — OpenStreetMap (© OpenStreetMap contributors)
 *   • Satellite — Esri World Imagery (Tiles © Esri)
 * No Google tile endpoints are used (those are unlicensed for this and violate
 * Google's terms). Attribution is always shown, as the tile licences require.
 */
export const MapView: React.FC<MapViewProps> = ({
  center = [21, 79],
  zoom = 15,
  markers = [],
  routeCoordinates, alternatives, onAlternative,
  routeColor = '#15803d',
  routeReplay = 0,
  followDevice = false,
  showUserPulse = true,
  userPosition,
  fitDestination,
  userLabel = 'Starting point',
  accuracy,
  onLocate,
  className = 'w-full h-full min-h-[400px]',
  onMarkerClick,
  interactive = true,
  draggableUser = true,
  onUserPositionChange,
  onMapClick
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerGroupRef = useRef<L.FeatureGroup | null>(null);
  const markerClick = useRef(onMarkerClick);
  const pickAlternative = useRef(onAlternative);
  const positionChange = useRef(onUserPositionChange);
  markerClick.current = onMarkerClick;
  pickAlternative.current = onAlternative;
  positionChange.current = onUserPositionChange;
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const baseLayersRef = useRef<{ [key: string]: L.TileLayer }>({});
  const [loadingTiles, setLoadingTiles] = useState(true);
  const didFallback = useRef(false);
  const [tileError, setTileError] = useState(false);
  const [mapType, setMapType] = useState<'standard' | 'satellite'>('standard');

  // Initialise the map with OpenStreetMap tiles.
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const initialPos = userPosition || center;

      const map = L.map(mapContainerRef.current, {
        center: initialPos,
        zoom,
        zoomControl: false,
        attributionControl: true, // tile licences require visible attribution
        dragging: interactive,
        scrollWheelZoom: interactive,
        doubleClickZoom: interactive
      });

      // Use the canonical OSM endpoint, normal browser caching and visible credit.
      const standard = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      });

      // Esri World Imagery for an optional satellite view (free, attribution required).
      const satellite = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics'
        }
      );

      baseLayersRef.current = { standard, satellite };


      markersLayerRef.current = L.layerGroup().addTo(map);
      routeLayerGroupRef.current = L.featureGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    const resize = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resize.observe(mapContainerRef.current);
    return () => {
      resize.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      routeLayerGroupRef.current = null;
      baseLayersRef.current = {};
    };
  }, []);

  // Base-layer switching (Standard / Satellite).
  useEffect(() => {
    if (!mapInstanceRef.current || !baseLayersRef.current) return;
    const map = mapInstanceRef.current;
    const layer = baseLayersRef.current[mapType];
    setTileError(false);
    setLoadingTiles(true);
    // Reveal the map as soon as one tile is ready. Never hide a usable
    // map during panning or leave the loader covering the error controls.
    const reveal = () => { setLoadingTiles(false); setTileError(false); };
    const checkTiles = () => {
      setLoadingTiles(false);
      const tiles = layer.getContainer()?.querySelectorAll('img');
      const failed = !tiles?.length || !Array.from(tiles).some(tile => tile.naturalWidth > 0);
      if (failed && !didFallback.current) {
        didFallback.current = true;
        setMapType(mapType === 'standard' ? 'satellite' : 'standard');
      } else setTileError(failed);
    };
    const timeout = window.setTimeout(checkTiles, 10000);
    layer.on('tileload', reveal);
    layer.on('load', checkTiles);
    const reconnect = () => {
      const tiles = layer.getContainer()?.querySelectorAll('img');
      if (tiles?.length && Array.from(tiles).every(tile => tile.naturalWidth > 0)) return;
      didFallback.current = false;
      layer.redraw();
    };
    window.addEventListener('online',reconnect);
    layer.addTo(map);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('online',reconnect);
      layer.off('tileload', reveal);
      layer.off('load', checkTiles);
      if (map.hasLayer(layer)) map.removeLayer(layer);
    };
  }, [mapType]);

  // Map click → report position.
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const handleMapClick = (e: L.LeafletMouseEvent) => {
      onMapClick?.(e.latlng.lat, e.latlng.lng);
      onUserPositionChange?.(e.latlng.lat, e.latlng.lng);
    };
    map.on('click', handleMapClick);
    return () => { map.off('click', handleMapClick); };
  }, [onMapClick, onUserPositionChange]);

  // Pan to target on position/zoom change.
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    map.invalidateSize();
    if (routeCoordinates?.length) return;
    if (fitDestination && userPosition) {
      map.fitBounds([userPosition, fitDestination], {
        paddingTopLeft: [50, 92], paddingBottomRight: [50, 48], maxZoom: zoom, animate: false
      });
    } else {
      map.setView(fitDestination || userPosition || center, fitDestination ? 15 : zoom, { animate: false });
    }
  }, [center[0], center[1], zoom, userPosition?.[0], userPosition?.[1], fitDestination?.[0], fitDestination?.[1]]);

  // Keep the full line visible underneath the animated route trace.
  useEffect(() => {
    if (!mapInstanceRef.current || !routeLayerGroupRef.current) return;
    const group = routeLayerGroupRef.current;
    group.clearLayers();

    if (routeCoordinates && routeCoordinates.length > 1) {
      const bounds = L.latLngBounds(routeCoordinates);
      for (const other of alternatives || []) {
        bounds.extend(L.latLngBounds(other.coordinates));
        const line = L.polyline(other.coordinates, {
          color:other.color, opacity:0.8, weight:5, dashArray:'8 6', bubblingMouseEvents:false
        }).addTo(group);
        line.on('click',()=>pickAlternative.current?.(other.id));
      }
      const outerGlow = L.polyline(routeCoordinates, {
        color: routeColor, weight: 12, opacity: 0.23, lineCap: 'round', lineJoin: 'round'
      });
      const mainRoute = L.polyline(routeCoordinates, {
        color: routeColor, weight: 6, opacity: 0.95, lineCap: 'round', lineJoin: 'round'
      });
      outerGlow.addTo(group);
      mainRoute.addTo(group);
      const path = mainRoute.getElement();
      if (path && routeColor) {
        path.setAttribute('pathLength', '1');
        path.classList.add('trip-trace');
      }
      const map = mapInstanceRef.current;
      // The direction and summary panels sit outside the map. Leave space
      // for the layer selector and zoom controls even on a short phone.
      const frameRoute = () => {
        const small = map.getSize().y < 300;
        map.fitBounds(bounds, {
          paddingTopLeft: [74, small ? 62 : 82],
          paddingBottomRight: [74, small ? 34 : 48],
          animate: false, maxZoom: 18
        });
      };
      frameRoute();
      map.on('resize', frameRoute);
      return () => { map.off('resize', frameRoute); };
    }
  }, [routeCoordinates, routeColor, routeReplay, alternatives]);

  // Keep the moving marker in view during guidance without fighting a
  // manual pan on every GPS tick or reframing the route comparison.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (followDevice && userPosition && map && !map.getBounds().pad(-0.12).contains(userPosition)) {
      map.panTo(userPosition, {animate:false});
    }
  }, [followDevice, userPosition?.[0], userPosition?.[1]]);

  // User beacon + facility markers.
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const layer = L.layerGroup().addTo(mapInstanceRef.current);

    const effectiveUserPos = userPosition;

    if (showUserPulse && effectiveUserPos) {
      if (accuracy && accuracy > 0) {
        L.circle(effectiveUserPos, {
          radius: accuracy, color: '#059669', weight: 1.5, fillColor: '#10b981', fillOpacity: 0.16
        }).addTo(layer);
      }

      const userIcon = L.divIcon({
        className: 'custom-user-marker',
        html: `
          <div class="relative flex items-center justify-center w-12 h-12 pointer-events-none select-none">
            <div class="absolute w-12 h-12 rounded-full bg-emerald-500/30 user-pulse-ring"></div>
            <div class="w-6 h-6 rounded-full bg-emerald-600 border-2 border-white shadow-lg flex items-center justify-center">
              <div class="w-2.5 h-2.5 rounded-full bg-white"></div>
            </div>
          </div>
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 24]
      });

      const userMarker = L.marker(effectiveUserPos, {
        icon: userIcon,
        zIndexOffset: 1000,
        draggable: draggableUser && !!onUserPositionChange,
        title: userLabel
      }).addTo(layer);

      if (draggableUser && onUserPositionChange) {
        userMarker.on('dragend', (e: any) => {
          const pos = e.target.getLatLng();
          positionChange.current?.(pos.lat, pos.lng);
        });
      }

      userMarker.bindPopup(`
        <div class="p-3 text-xs min-w-[190px]">
          <div class="font-bold text-slate-900 text-sm mb-1 flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span> ${escaped(userLabel)}
          </div>
          <p class="text-slate-600 font-mono text-[11px] mb-1 font-semibold">${effectiveUserPos[0].toFixed(5)}°, ${effectiveUserPos[1].toFixed(5)}°</p>
        </div>
      `);
    }

    return () => { layer.remove(); };
  }, [userPosition?.[0], userPosition?.[1], userLabel, accuracy, showUserPulse, draggableUser, !!onUserPositionChange]);

  // A moving GPS beacon must not recreate every facility popup and marker.
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markers.forEach((m) => {
      let iconHtml = '';
      if (m.type === 'destination') {
        iconHtml = `
          <div class="flex flex-col items-center -translate-x-1/2 -translate-y-full cursor-pointer hover:scale-110 transition-transform">
            <div class="w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg border-2 border-white ring-2 ring-rose-200">
              <svg class="w-4 h-4 fill-current" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"></path></svg>
            </div>
            <div class="w-2.5 h-1 bg-black/20 rounded-full blur-[1px] mt-0.5"></div>
          </div>
        `;
      } else if (m.type === 'police') {
        iconHtml = `
          <div class="w-8 h-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-700 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${escaped(m.title)}">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 15l-4-4 1.41-1.41L10 13.17l6.59-6.59L18 8l-8 8z"></path></svg>
          </div>
        `;
      } else if (m.type === 'hospital') {
        iconHtml = `
          <div class="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${escaped(m.title)}">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M19 10.5h-5.5V5h-3v5.5H5v3h5.5V19h3v-5.5H19v-3z"></path></svg>
          </div>
        `;
      } else if (m.type === 'metro') {
        iconHtml = `
          <div class="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-purple-600 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${escaped(m.title)}">
            <svg class="w-4 h-4 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="13" rx="2"></rect><path d="M16 19l2 2m-12 0l2-2m-2-7h12"></path></svg>
          </div>
        `;
      } else {
        // pharmacy / other support facility
        iconHtml = `
          <div class="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-600 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${escaped(m.title)}">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"></path></svg>
          </div>
        `;
      }

      const icon = L.divIcon({ className: 'custom-div-icon', html: iconHtml, iconSize: [0, 0], iconAnchor: [0, 0] });
      const leafletMarker = L.marker([m.lat, m.lng], {
        icon, title: m.title, zIndexOffset: m.type === 'destination' ? 1100 : 0
      }).addTo(layer);

      leafletMarker.bindPopup(`
        <div class="p-3.5 max-w-xs font-sans">
          <div class="font-bold text-slate-900 text-sm mb-1">${escaped(m.title)}</div>
          ${m.subtitle ? `<div class="text-xs text-slate-500 mb-2">${escaped(m.subtitle)}</div>` : ''}
          ${m.phone ? `<a href="tel:${m.phone.replace(/[^0-9+]/g, '')}" class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">📞 Call ${escaped(m.phone)}</a>` : ''}
        </div>
      `);

      leafletMarker.on('click', () => { markerClick.current?.(m); });
    });
  }, [markers]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn(1, { animate: routeMotionEnabled() });
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut(1, { animate: routeMotionEnabled() });
  const handleRecenter = () => {
    onLocate?.();
    const target = userPosition || center;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
      mapInstanceRef.current.flyTo(target, userPosition ? 16 : zoom, { animate: routeMotionEnabled(), duration: 0.35 });
    }
  };

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div ref={mapContainerRef} data-layer={mapType} className="w-full h-full" />

      {loadingTiles && !tileError && (
        <div role="status" className="map-loading loading-fill">
          <span className="relative rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-brand-800 shadow-sm">Loading map…</span>
        </div>
      )}
      {/* Base-layer switcher */}
      <div className="map-selector absolute top-4 left-4 z-20 pointer-events-auto">
        <div className="bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl shadow-md border border-slate-200 flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
          <select
            aria-label="Map layer"
            value={mapType}
            onChange={(e) => { didFallback.current = true; setMapType(e.target.value as 'standard' | 'satellite'); }}
            className="bg-transparent border-0 text-xs font-bold text-slate-800 py-0 pl-1 pr-6 focus:ring-0 cursor-pointer"
          >
            <option value="standard">🗺️ Standard (OSM)</option>
            <option value="satellite">🛰️ Satellite</option>
          </select>
        </div>
      </div>

      {tileError && (
        <div role="status" className="absolute top-20 left-3 right-3 z-20 mx-auto max-w-xs rounded-xl bg-white p-3 text-center text-sm text-slate-800 shadow-md">
          Map tiles unavailable.
          <button type="button" className="ml-2 font-semibold text-brand-700"
            onClick={() => { setTileError(false); baseLayersRef.current[mapType].redraw(); }}>Retry</button>
          <button type="button" className="mt-1 block w-full font-semibold text-brand-700"
            onClick={() => setMapType(mapType === 'standard' ? 'satellite' : 'standard')}>
            Switch to {mapType === 'standard' ? 'satellite' : 'street map'}
          </button>
        </div>
      )}

      {/* Zoom controls */}
      <div className="map-zoom absolute right-4 bottom-24 sm:bottom-28 z-20 flex flex-col space-y-2 pointer-events-auto">
        <button type="button" aria-label="Zoom in" onClick={handleZoomIn}
          className="w-10 h-10 bg-white/95 backdrop-blur rounded-full shadow-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 text-xl font-bold transition active:scale-95 cursor-pointer">+</button>
        <button type="button" aria-label="Zoom out" onClick={handleZoomOut}
          className="w-10 h-10 bg-white/95 backdrop-blur rounded-full shadow-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 text-xl font-bold transition active:scale-95 cursor-pointer">−</button>
      </div>

      {/* Recenter */}
      <div className="map-recenter absolute left-4 bottom-24 sm:bottom-28 z-20 pointer-events-auto">
        <button type="button" aria-label="Recenter current location" onClick={handleRecenter}
          className="w-10 h-10 bg-white/95 backdrop-blur rounded-full shadow-md border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition active:scale-95 cursor-pointer" title="Recenter location">
          <svg className="w-5 h-5 fill-current text-emerald-700" viewBox="0 0 24 24">
            <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2h-2.06zM12 19c-3.87 0-7-7-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default MapView;
