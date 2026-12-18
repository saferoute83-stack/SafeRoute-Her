import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const linkPath = window.location.pathname;
const emailAction = ['/reset-password', '/verify-email', '/confirm-email-change'].includes(linkPath);
const token = emailAction ? new URLSearchParams(window.location.search).get('token') : null;
if (emailAction) window.history.replaceState(null, '', '/');
const EmailAction = React.lazy(() => import('./screens/EmailAction'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {emailAction ? <React.Suspense fallback={<p role="status">Loading…</p>}>
      <EmailAction path={linkPath} token={token} />
    </React.Suspense> : <App />}
  </React.StrictMode>
);
