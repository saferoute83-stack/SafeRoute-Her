import { GoogleMapComponent, MapMarkerItem, GoogleMapProps } from './GoogleMapComponent';

export type { MapMarkerItem };
export type LeafletMapProps = GoogleMapProps;

// LeafletMap now points directly to Google Maps Platform JavaScript API
export const LeafletMap = GoogleMapComponent;
export default GoogleMapComponent;
