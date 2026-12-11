// Element IDs verified to exist in the served SafeHer static UI.
// Grouped by screen so Selenium tests can assert the UI is fully present.

export const SCREENS = [
  'screen-auth', 'screen-landing', 'screen-home', 'screen-routes',
  'screen-navigation', 'screen-share', 'screen-recipient1', 'screen-alerts',
  'screen-facilities', 'screen-sos', 'screen-profile', 'screen-admin'
];

export const HEADER_CONTROLS = [
  'btn-header-gps', 'maps-status-pill', 'supabase-status-pill', 'btn-header-auth',
  'header-user-avatar', 'btn-header-logout', 'btn-header-sos'
];

export const AUTH_ELEMENTS = [
  'auth-tab-btn-login', 'auth-tab-btn-register', 'auth-section-login',
  'auth-login-email', 'btn-login-send-token', 'btn-quick-fill-priya',
  'btn-quick-fill-admin', 'auth-section-register', 'auth-reg-name',
  'auth-reg-email', 'auth-reg-phone', 'btn-reg-send-token'
];

export const HOME_ELEMENTS = [
  'home-leaflet-map', 'gps-coords-display', 'select-home-map-layer',
  'btn-toggle-traffic', 'btn-recenter-home', 'input-origin',
  'input-destination', 'btn-swap-locations', 'btn-find-routes'
];

export const ROUTES_ELEMENTS = [
  'route-dest-badge', 'input-routes-search-dest', 'btn-routes-search-go',
  'route-card-r1', 'card-r1-dist', 'card-r1-time', 'card-r1-police',
  'route-card-r2', 'card-r2-score', 'route-card-r3', 'card-r3-score',
  'route-checkpoints-panel'
];

export const NAV_ELEMENTS = [
  'nav-leaflet-map', 'nav-destination-name', 'nav-turn-instruction',
  'nav-turn-distance', 'btn-audio-toggle', 'nav-route-name',
  'nav-route-score', 'btn-end-navigation'
];

export const FACILITIES_ELEMENTS = [
  'input-facility-search', 'facilities-feed-list', 'facilities-leaflet-map',
  'btn-facilities-refresh-gps', 'btn-facilities-recenter'
];

export const SOS_ELEMENTS = [
  'sos-main-trigger', 'btn-quick-sos-whatsapp', 'contacts-section',
  'contacts-count-badge', 'btn-open-add-contact', 'contacts-list-container'
];

export const PROFILE_ELEMENTS = [
  'profile-display-name', 'profile-display-email', 'profile-display-phone',
  'btn-open-edit-profile', 'btn-open-trusted-contacts', 'pref-auto-share',
  'pref-voice-nav', 'pref-night-mode', 'pref-vibration', 'btn-open-delete-account'
];

export const ADMIN_ELEMENTS = [
  'admin-kpi-users', 'admin-kpi-trips', 'admin-kpi-sos', 'admin-kpi-facilities',
  'admin-users-table-body', 'admin-facilities-table-body', 'admin-health-uptime',
  'admin-logs-container', 'admin-audit-container'
];

export const MODALS = [
  'modal-report-incident', 'modal-add-contact', 'modal-edit-profile',
  'modal-manage-contacts', 'modal-sos-distress', 'modal-add-facility',
  'modal-delete-account'
];

export const FORM_FIELDS = [
  'contact-name', 'contact-phone', 'contact-relationship',
  'report-title', 'report-location', 'new-fac-name', 'new-fac-address',
  'profile-name', 'profile-email', 'profile-phone'
];
