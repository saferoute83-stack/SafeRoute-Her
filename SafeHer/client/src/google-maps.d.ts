// TypeScript declarations for Google Maps JavaScript API
declare namespace google {
  export namespace maps {
    export class Map {
      constructor(element: HTMLElement, options?: any);
      setCenter(latLng: any): void;
      setZoom(zoom: number): void;
      panTo(latLng: any): void;
      fitBounds(bounds: any, padding?: any): void;
      addListener(eventName: string, handler: Function): any;
      getZoom(): number;
      getCenter(): any;
      setMapTypeId(typeId: any): void;
    }
    export class LatLng {
      constructor(lat: number, lng: number);
      lat(): number;
      lng(): number;
    }
    export class LatLngBounds {
      constructor(sw?: any, ne?: any);
      extend(point: any): void;
      isEmpty(): boolean;
    }
    export class Circle {
      constructor(options?: any);
      setMap(map: any): void;
      setCenter(latLng: any): void;
      setRadius(radius: number): void;
    }
    export class Polyline {
      constructor(options?: any);
      setMap(map: any): void;
      setPath(path: any): void;
      getPath(): any;
    }
    export class InfoWindow {
      constructor(options?: any);
      open(options?: any): void;
      close(): void;
      setContent(content: any): void;
      setPosition(latLng: any): void;
    }
    export class OverlayView {
      setMap(map: any): void;
      getPanes(): any;
      getProjection(): any;
      draw(): void;
      onAdd(): void;
      onRemove(): void;
    }
    export class Geocoder {
      geocode(request: any): Promise<any>;
    }
    export namespace event {
      export function clearInstanceListeners(instance: any): void;
      export function addListener(instance: any, eventName: string, handler: Function): any;
      export function removeListener(listener: any): void;
    }
    export enum MapTypeId {
      ROADMAP = 'roadmap',
      SATELLITE = 'satellite',
      HYBRID = 'hybrid',
      TERRAIN = 'terrain'
    }
  }
}

interface Window {
  // `google` is kept for Google Identity Services (Google Sign-In) typing in
  // AuthScreen. The Google Maps JS globals were removed — the app uses the free
  // OpenStreetMap / Leaflet stack for all mapping.
  google: any;
}
