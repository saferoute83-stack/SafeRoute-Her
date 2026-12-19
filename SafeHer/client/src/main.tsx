import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const EMAIL_PATHS = ['/reset-password', '/verify-email', '/confirm-email-change'];
const EmailAction = React.lazy(() => import('./screens/EmailAction'));
const root = ReactDOM.createRoot(document.getElementById('root')!);

type DeepLink = { path: string; token: string | null };

// Resolve an email-action target from either the web URL (website) or a native
// deep link captured by native-deeplink-bridge.js (packaged Android app). The
// native global/event never exist on the web, so web behaviour is unchanged.
function resolveEmailAction(): DeepLink | null {
  const dl = (window as unknown as { __SAFEHER_DEEPLINK__?: DeepLink }).__SAFEHER_DEEPLINK__;
  if (dl && EMAIL_PATHS.includes(dl.path)) return { path: dl.path, token: dl.token ?? null };

  const path = window.location.pathname;
  if (EMAIL_PATHS.includes(path)) {
    return { path, token: new URLSearchParams(window.location.search).get('token') };
  }
  return null;
}

function mount() {
  const action = resolveEmailAction();
  if (action) {
    // Clear the one-shot state so a manual refresh returns to the app home.
    (window as unknown as { __SAFEHER_DEEPLINK__?: DeepLink | null }).__SAFEHER_DEEPLINK__ = null;
    if (EMAIL_PATHS.includes(window.location.pathname)) window.history.replaceState(null, '', '/');
    root.render(
      <React.StrictMode>
        <React.Suspense fallback={<p role="status">Loading…</p>}>
          <EmailAction path={action.path} token={action.token} />
        </React.Suspense>
      </React.StrictMode>
    );
  } else {
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  }
}

mount();
// Packaged app: a deep link may arrive after boot (cold launch url resolves
// async, or a warm 'appUrlOpen'); re-mount into the email action when it does.
window.addEventListener('safeher:deeplink', mount);
