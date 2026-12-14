import { MapView, MapMarkerItem, MapViewProps } from './MapView';

export type { MapMarkerItem };
export type LeafletMapProps = MapViewProps;

// The app's map. Renders with Leaflet using free OpenStreetMap tiles
// (Esri World Imagery for the optional satellite view) — no Google tiles.
export const LeafletMap = MapView;
export default MapView;
