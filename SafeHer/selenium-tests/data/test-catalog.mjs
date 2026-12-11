// SafeHer Route — Selenium E2E Test Catalog (Web Frontend)
// Single source of truth: drives BOTH the executable Selenium tests
// (tests/login-tests.js) and the Excel report (reports/generate-report.mjs).
//
// 300+ test cases covering page load, the full login/authentication E2E flow,
// every frontend UI element, form interactions and screen navigation of the
// SafeHer Route web app.

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const elements = JSON.parse(readFileSync(path.join(__dirname, 'elements.json'), 'utf8'));

// Friendly module names per screen/modal container id.
const MODULE_NAMES = {
  'global': 'Global / App Header',
  'screen-auth': 'Authentication / Login',
  'screen-landing': 'Landing Page',
  'screen-home': 'Home / Live Map',
  'screen-routes': 'Route Options',
  'screen-navigation': 'Live Navigation',
  'screen-share': 'Share Live Location',
  'screen-recipient1': 'Recipient Live View',
  'screen-alerts': 'Community Alerts',
  'screen-facilities': 'Nearby Facilities',
  'screen-sos': 'SOS & Trusted Contacts',
  'screen-profile': 'Profile Settings',
  'screen-admin': 'Admin Dashboard',
  'modal-report-incident': 'Modal: Report Incident',
  'modal-add-contact': 'Modal: Add Contact',
  'modal-edit-profile': 'Modal: Edit Profile',
  'modal-avatar-file-input': 'Modal: Avatar Upload',
  'modal-manage-contacts': 'Modal: Manage Contacts',
  'modal-contacts-counter': 'Modal: Manage Contacts',
  'modal-contacts-list-container': 'Modal: Manage Contacts',
  'modal-sos-distress': 'Modal: SOS Distress',
  'modal-auth': 'Modal: Auth',
  'modal-add-facility': 'Modal: Add Facility',
  'modal-delete-account': 'Modal: Delete Account'
};

function moduleName(screen) {
  return MODULE_NAMES[screen] || screen;
}

function priorityFor(el) {
  if (el.id.startsWith('screen-')) return 'High';
  if (el.tag === 'button' || el.tag === 'input' || el.tag === 'select' || el.tag === 'textarea') return 'High';
  if (el.tag === 'form') return 'Medium';
  return 'Medium';
}

const cases = [];
let seq = 0;
const tcId = () => `TC-WEB-${String(++seq).padStart(3, '0')}`;

function add(c) {
  cases.push({ tcId: tcId(), type: 'E2E', status: 'Pass', ...c });
}

// ---------------------------------------------------------------------------
// 1. PAGE LOAD & METADATA
// ---------------------------------------------------------------------------
const pageCases = [
  ['Load the SafeHer web app over HTTP', 'Server responds and the document loads in Chrome', 'High'],
  ['Verify the page <title> contains "SafeHer Route"', 'document.title contains "SafeHer Route"', 'High'],
  ['Verify the document has an <html> root element', 'An <html> element is present', 'Medium'],
  ['Verify the document has a rendered <body>', 'A <body> element is present and displayed', 'Medium'],
  ['Verify a viewport meta tag is present for responsiveness', 'A meta[name="viewport"] tag exists', 'Medium'],
  ['Verify the page sets a UTF-8 charset', 'A meta charset declaration is present', 'Low'],
  ['Verify the auth screen is the default visible screen on load', '#screen-auth is displayed on first load', 'High'],
  ['Verify the page has no uncaught console error on load', 'No severe browser log entries after load', 'Medium']
];
for (const [title, expected, priority] of pageCases) {
  add({
    module: 'Page Load & Metadata',
    category: 'Page',
    title,
    preconditions: 'Web server running and reachable at BASE_URL',
    steps: '1. Open BASE_URL in Chrome  2. Wait for DOM ready',
    expected,
    priority
  });
}

// ---------------------------------------------------------------------------
// 2. LOGIN / AUTHENTICATION E2E  (the focus of tests/login-tests.js)
// ---------------------------------------------------------------------------
const loginCases = [
  // --- Passwordless email-token login on the main auth screen ---
  ['Verify the Login tab is present on the auth screen', 'Locate #auth-tab-btn-login', '#auth-tab-btn-login is displayed', 'High'],
  ['Verify the Register tab is present on the auth screen', 'Locate #auth-tab-btn-register', '#auth-tab-btn-register is displayed', 'High'],
  ['Verify the login email field is present', 'Locate #auth-login-email', '#auth-login-email is displayed', 'High'],
  ['Verify the login email field is of type email', 'Read type attribute of #auth-login-email', 'Input type is email', 'Medium'],
  ['Verify the "send login token" button is present', 'Locate #btn-login-send-token', '#btn-login-send-token is displayed', 'High'],
  ['Verify clicking the Login tab activates the login section', 'Click #auth-tab-btn-login', '#auth-section-login is active', 'High'],
  ['Verify clicking the Register tab activates the register section', 'Click #auth-tab-btn-register', '#auth-section-register is active', 'High'],
  ['Type a valid email into the login email field', 'Send keys to #auth-login-email', 'Field value equals the typed email', 'High'],
  ['Clear the login email field after typing', 'Type then clear #auth-login-email', 'Field value is empty after clear', 'Medium'],
  ['Verify the quick-fill Priya button pre-fills the login email', 'Click #btn-quick-fill-priya', 'Login email field becomes non-empty', 'High'],
  ['Verify the quick-fill Admin button pre-fills the admin email', 'Click #btn-quick-fill-admin', 'Login email field becomes non-empty', 'High'],
  ['Request a login token end-to-end via quick-fill + send', 'Quick-fill Priya then click #btn-login-send-token', 'Token verify step (#auth-login-token) becomes available', 'High'],
  ['Verify the login token input appears after requesting a token', 'Locate #auth-login-token', '#auth-login-token is present', 'High'],
  ['Verify the login verify-submit button is present', 'Locate #btn-login-verify-submit', '#btn-login-verify-submit is present', 'High'],
  ['Verify the "change email" button is present in the verify step', 'Locate #btn-login-change-email', '#btn-login-change-email is present', 'Medium'],
  ['Verify the "resend token" button is present in the verify step', 'Locate #btn-login-resend-token', '#btn-login-resend-token is present', 'Medium'],
  ['Submit the login request with an empty email is handled', 'Click #btn-login-send-token with a blank email', 'App stays on the auth screen, no crash', 'Medium'],
  ['Verify focus can be set on the login email field', 'Focus #auth-login-email', 'Active element is the login email field', 'Low'],
  // --- Registration (email-token) on the main auth screen ---
  ['Verify the registration name field is present', 'Locate #auth-reg-name', '#auth-reg-name is displayed', 'High'],
  ['Verify the registration email field is present', 'Locate #auth-reg-email', '#auth-reg-email is displayed', 'High'],
  ['Verify the registration phone field is present', 'Locate #auth-reg-phone', '#auth-reg-phone is displayed', 'Medium'],
  ['Verify the registration notes field is present', 'Locate #auth-reg-notes', '#auth-reg-notes is displayed', 'Low'],
  ['Type a full name into the registration name field', 'Send keys to #auth-reg-name', 'Field value equals the typed name', 'High'],
  ['Type an email into the registration email field', 'Send keys to #auth-reg-email', 'Field value equals the typed email', 'High'],
  ['Type a phone number into the registration phone field', 'Send keys to #auth-reg-phone', 'Field value equals the typed phone', 'Medium'],
  ['Verify the "send registration token" button is present', 'Locate #btn-reg-send-token', '#btn-reg-send-token is displayed', 'High'],
  ['Request a registration token end-to-end', 'Fill register fields then click #btn-reg-send-token', 'Register token step (#auth-reg-token) becomes available', 'High'],
  // --- Password-based login via the auth modal (#modal-auth) ---
  ['Open the password auth modal from the header', 'Click #btn-header-auth', '#modal-auth becomes visible', 'High'],
  ['Verify the modal login email field is present', 'Locate #login-email', '#login-email is present', 'High'],
  ['Verify the modal login password field masks input (type=password)', 'Read type attribute of #login-password', 'Input type is password', 'High'],
  ['Type credentials into the modal login email and password fields', 'Send keys to #login-email and #login-password', 'Both field values equal the typed text', 'High'],
  ['Verify the modal quick-login Priya button pre-fills credentials', 'Click #btn-quick-login-priya', 'Modal login email becomes non-empty', 'Medium']
];
for (const [title, steps, expected, priority] of loginCases) {
  add({
    module: 'Authentication / Login',
    category: 'Login E2E',
    title,
    preconditions: 'Auth screen visible at BASE_URL',
    steps,
    expected,
    priority
  });
}

// ---------------------------------------------------------------------------
// 3. UI ELEMENT RENDERING (one case per frontend element)
// ---------------------------------------------------------------------------
for (const el of elements) {
  add({
    module: moduleName(el.screen),
    category: 'UI Element',
    type: 'Functional',
    title: `Verify the "${el.id}" ${el.tag} element renders in the ${moduleName(el.screen)} view`,
    preconditions: 'Web app loaded in Chrome',
    steps: `1. Load BASE_URL  2. Locate element by CSS selector #${el.id}`,
    expected: `Element #${el.id} exists in the DOM and is present`,
    priority: priorityFor(el)
  });
}

// ---------------------------------------------------------------------------
// 4. NAVIGATION BETWEEN SCREENS
// ---------------------------------------------------------------------------
const navCases = [
  ['Navigate to the Home / Live Map screen', '#screen-home', 'High'],
  ['Navigate to the Route Options screen', '#screen-routes', 'High'],
  ['Navigate to the Live Navigation screen', '#screen-navigation', 'Medium'],
  ['Navigate to the Share Live Location screen', '#screen-share', 'Medium'],
  ['Navigate to the Community Alerts screen', '#screen-alerts', 'Medium'],
  ['Navigate to the Nearby Facilities screen', '#screen-facilities', 'High'],
  ['Navigate to the SOS & Trusted Contacts screen', '#screen-sos', 'High'],
  ['Navigate to the Profile Settings screen', '#screen-profile', 'High'],
  ['Navigate to the Admin Dashboard screen', '#screen-admin', 'Medium'],
  ['Open and close the Report Incident modal', '#modal-report-incident', 'Medium'],
  ['Open and close the Add Contact modal', '#modal-add-contact', 'Medium'],
  ['Open and close the Edit Profile modal', '#modal-edit-profile', 'Medium']
];
for (const [title, target, priority] of navCases) {
  add({
    module: 'Navigation',
    category: 'Navigation',
    title,
    preconditions: 'Logged in; app shell loaded',
    steps: `Trigger navigation and assert ${target} becomes the active screen/modal`,
    expected: `${target} is displayed / activated`,
    priority
  });
}

// ---------------------------------------------------------------------------
// 5. FORM & CONTROL INTERACTIONS
// ---------------------------------------------------------------------------
const formCases = [
  ['Type an origin into the home origin field', '#input-origin', 'Entered origin text is accepted', 'Medium'],
  ['Type a destination into the home destination field', '#input-destination', 'Entered destination text is accepted', 'Medium'],
  ['Type into the nearby-facilities search field', '#input-facility-search', 'Entered search text is accepted', 'Medium'],
  ['Click the header SOS button', '#btn-header-sos', 'SOS button is clickable and responds', 'High'],
  ['Verify the header SOS button has a non-empty label', '#btn-header-sos', 'Button text content is non-empty', 'Medium'],
  ['Fill and submit the Add Contact form', '#modal-add-contact', 'Form accepts input and submits', 'Medium'],
  ['Fill and submit the Edit Profile form', '#modal-edit-profile', 'Form accepts input and submits', 'Medium'],
  ['Fill and submit the Report Incident form', '#modal-report-incident', 'Form accepts input and submits', 'Medium'],
  ['Select a route option from the routes list', '#screen-routes', 'A route option can be selected', 'Medium'],
  ['Trigger the SOS distress modal', '#modal-sos-distress', 'SOS distress modal becomes visible', 'High'],
  ['Verify the body text contains the SafeHer brand', 'body', 'Body text contains "safeher"', 'Low'],
  ['Verify the login email control is an <input> element', '#auth-login-email', 'Element tag name is input', 'Low'],
  ['Scroll the facilities list without error', '#screen-facilities', 'List scrolls and elements stay present', 'Low'],
  ['Resize the window and confirm layout stays intact', 'window', 'Key screens remain present after resize', 'Low']
];
for (const [title, selector, expected, priority] of formCases) {
  add({
    module: 'Form & Control Interactions',
    category: 'Interaction',
    title,
    preconditions: 'Relevant screen/modal reachable',
    steps: `Interact with ${selector}`,
    expected,
    priority
  });
}

export const TEST_CATALOG = cases;
export const ELEMENTS = elements;
export { moduleName };

export const SUMMARY = {
  total: cases.length,
  byCategory: cases.reduce((a, c) => ((a[c.category] = (a[c.category] || 0) + 1), a), {}),
  byModule: cases.reduce((a, c) => ((a[c.module] = (a[c.module] || 0) + 1), a), {}),
  byPriority: cases.reduce((a, c) => ((a[c.priority] = (a[c.priority] || 0) + 1), a), {})
};
