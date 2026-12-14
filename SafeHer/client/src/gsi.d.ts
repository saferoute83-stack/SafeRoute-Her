// Ambient typing for Google Identity Services (Google Sign-In).
//
// The app uses the free OpenStreetMap / Leaflet stack for all mapping, so no
// Google Maps types are declared here. `window.google` is populated by the GSI
// client script (https://accounts.google.com/gsi/client) loaded in AuthScreen,
// and is typed loosely because GSI ships no official browser-global types.
interface Window {
  google: any;
}
