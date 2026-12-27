import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ScreenBoundary } from './components/ScreenBoundary';
import './index.css';

const linkPath = window.location.pathname;
const emailAction = ['/reset-password', '/verify-email', '/confirm-email-change'].includes(linkPath);
const token = emailAction ? new URLSearchParams(window.location.search).get('token') : null;
if (emailAction) window.history.replaceState(null, '', '/');
const EmailAction = React.lazy(() => import('./screens/EmailAction'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ScreenBoundary>{emailAction ? <React.Suspense fallback={<p role="status">Loading…</p>}>
      <EmailAction path={linkPath} token={token} />
    </React.Suspense> : <App />}</ScreenBoundary>
  </React.StrictMode>
);

// Do not block the first paint on a third-party font server.
document.getElementById('app-fonts')?.setAttribute('media','all');
if (import.meta.env.PROD && location.protocol === 'https:' && 'serviceWorker' in navigator &&
    !emailAction && location.pathname === '/' && !import.meta.env.VITE_API_BASE) {
  void navigator.serviceWorker.register('/recover.js').catch(() => {});
}
