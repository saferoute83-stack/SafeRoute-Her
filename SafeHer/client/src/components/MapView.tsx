import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { routeMotionEnabled } from '../routeMotion';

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
  routeColor?: string;
  routeReplay?: number;
  navigationView?: boolean;
  showUserPulse?: boolean;
  userPosition?: [number, number];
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
  center = [13.0848, 80.2140],
  zoom = 15,
  markers = [],
  routeCoordinates,
  routeColor = '#15803d',
  routeReplay = 0,
  navigationView = false,
  showUserPulse = true,
  userPosition,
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
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const baseLayersRef = useRef<{ [key: string]: L.TileLayer }>({});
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

      // Standard base map: CARTO "Voyager" raster tiles. These render
      // OpenStreetMap data but are served on a CDN that permits application
      // use — unlike openstreetmap.org's raw tiles, whose usage policy blocks
      // apps (they return a "403 / Access blocked" tile). Free, no API key.
      const standard = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', {
        maxZoom: 20,
        subdomains: ['a', 'b', 'c', 'd'],
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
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
      standard.addTo(map);

      markersLayerRef.current = L.layerGroup().addTo(map);
      routeLayerGroupRef.current = L.featureGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    const timer = setTimeout(() => {
      try { map.invalidateSize(); } catch { /* ignore */ }
    }, 200);
    return () => clearTimeout(timer);
  }, []);

  // Base-layer switching (Standard / Satellite).
  useEffect(() => {
    if (!mapInstanceRef.current || !baseLayersRef.current) return;
    const map = mapInstanceRef.current;
    const layers = baseLayersRef.current;
    Object.values(layers).forEach((layer) => {
      if (map.hasLayer(layer)) map.removeLayer(layer);
    });
    (layers[mapType] || layers.standard).addTo(map);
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
    const target = userPosition || center;
    mapInstanceRef.current.invalidateSize();
    mapInstanceRef.current.flyTo(target, zoom, { animate: routeMotionEnabled(), duration: 0.35 });
  }, [center[0], center[1], zoom, userPosition?.[0], userPosition?.[1]]);

  // Keep the full line visible underneath the animated route trace.
  useEffect(() => {
    if (!mapInstanceRef.current || !routeLayerGroupRef.current) return;
    const group = routeLayerGroupRef.current;
    group.clearLayers();

    if (routeCoordinates && routeCoordinates.length > 1) {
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
      // Keep the two markers clear of the navigation instructions and trip summary.
      const frameRoute = () => {
        const top = navigationView && window.innerWidth < 640 ? 162 : 48;
        const bottom = navigationView ? (window.innerWidth >= 1280 ? 158 : 252) : 48;
        map.fitBounds(mainRoute.getBounds(), {
          paddingTopLeft: [48, top], paddingBottomRight: [48, bottom], animate: false
        });
      };
      frameRoute();
      map.on('resize', frameRoute);
      return () => { map.off('resize', frameRoute); };
    }
  }, [routeCoordinates, routeColor, routeReplay, navigationView]);

  // User beacon + facility markers.
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current) return;
    const layer = markersLayerRef.current;
    layer.clearLayers();

    const effectiveUserPos = userPosition || center;

    if (showUserPulse && effectiveUserPos) {
      L.circle(effectiveUserPos, {
        radius: 45, color: '#059669', weight: 1.5, fillColor: '#10b981', fillOpacity: 0.16
      }).addTo(layer);

      const userIcon = L.divIcon({
        className: 'custom-user-marker',
        html: `
          <div class="relative flex items-center justify-center w-12 h-12 -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none">
            <div class="absolute w-12 h-12 rounded-full bg-emerald-500/30 user-pulse-ring"></div>
            <div class="w-6 h-6 rounded-full bg-emerald-600 border-2 border-white shadow-lg flex items-center justify-center">
              <div class="w-2.5 h-2.5 rounded-full bg-white"></div>
            </div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });

      const userMarker = L.marker(effectiveUserPos, {
        icon: userIcon,
        zIndexOffset: 1000,
        draggable: draggableUser,
        title: 'Your Live GPS Location (Drag or tap map to adjust)'
      }).addTo(layer);

      if (draggableUser && onUserPositionChange) {
        userMarker.on('dragend', (e: any) => {
          const pos = e.target.getLatLng();
          onUserPositionChange(pos.lat, pos.lng);
        });
      }

      userMarker.bindPopup(`
        <div class="p-3 text-xs min-w-[190px]">
          <div class="font-bold text-slate-900 text-sm mb-1 flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span> Live GPS
          </div>
          <p class="text-slate-600 font-mono text-[11px] mb-1 font-semibold">${effectiveUserPos[0].toFixed(5)}° N, ${effectiveUserPos[1].toFixed(5)}° E</p>
          <span class="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wider">● Your location</span>
        </div>
      `);
    }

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
          <div class="w-8 h-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-700 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${m.title}">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 15l-4-4 1.41-1.41L10 13.17l6.59-6.59L18 8l-8 8z"></path></svg>
          </div>
        `;
      } else if (m.type === 'hospital') {
        iconHtml = `
          <div class="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${m.title}">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M19 10.5h-5.5V5h-3v5.5H5v3h5.5V19h3v-5.5H19v-3z"></path></svg>
          </div>
        `;
      } else if (m.type === 'metro') {
        iconHtml = `
          <div class="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-purple-600 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${m.title}">
            <svg class="w-4 h-4 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="13" rx="2"></rect><path d="M16 19l2 2m-12 0l2-2m-2-7h12"></path></svg>
          </div>
        `;
      } else {
        // pharmacy / other support facility
        iconHtml = `
          <div class="w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-600 shadow-md flex items-center justify-center text-white ring-2 ring-white hover:scale-110 transition-transform cursor-pointer" title="${m.title}">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"></path></svg>
          </div>
        `;
      }

      const icon = L.divIcon({ className: 'custom-div-icon', html: iconHtml, iconSize: [0, 0], iconAnchor: [0, 0] });
      const leafletMarker = L.marker([m.lat, m.lng], { icon }).addTo(layer);

      leafletMarker.bindPopup(`
        <div class="p-3.5 max-w-xs font-sans">
          <div class="font-bold text-slate-900 text-sm mb-1">${m.title}</div>
          ${m.subtitle ? `<div class="text-xs text-slate-500 mb-2">${m.subtitle}</div>` : ''}
          ${m.phone ? `<a href="tel:${m.phone}" class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">📞 Call ${m.phone}</a>` : ''}
        </div>
      `);

      leafletMarker.on('click', () => { onMarkerClick?.(m); });
    });
  }, [markers, userPosition, showUserPulse, onMarkerClick]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn(1, { animate: routeMotionEnabled() });
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut(1, { animate: routeMotionEnabled() });
  const handleRecenter = () => {
    const target = userPosition || center;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
      mapInstanceRef.current.flyTo(target, 16, { animate: routeMotionEnabled(), duration: 0.35 });
    }
  };

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div ref={mapContainerRef} data-layer={mapType} className="w-full h-full" />

      {/* Base-layer switcher */}
      <div className="map-selector absolute top-4 left-4 z-20 pointer-events-auto">
        <div className="bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl shadow-md border border-slate-200 flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
          <select
            aria-label="Map layer"
            value={mapType}
            onChange={(e) => setMapType(e.target.value as 'standard' | 'satellite')}
            className="bg-transparent border-0 text-xs font-bold text-slate-800 py-0 pl-1 pr-6 focus:ring-0 cursor-pointer"
          >
            <option value="standard">🗺️ Standard (OSM)</option>
            <option value="satellite">🛰️ Satellite</option>
          </select>
        </div>
      </div>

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
