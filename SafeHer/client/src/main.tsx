import React from 'react';
import ReactDOM from 'react-dom/client';
import { IntroScreen } from './screens/IntroScreen';
import { OfflineNotice } from './components/TravelStatus';
import { SESSION_KEY, TOKEN_KEY } from './services/sessionKeys';
import './theme.css';
import { ScreenBoundary } from './components/ScreenBoundary';
import './index.css';

const linkPath = window.location.pathname;
if (linkPath === '/' && location.search === '?recovered=1' && !location.hash) {
  window.history.replaceState(null, '', '/');
}
const emailAction = ['/reset-password', '/verify-email', '/confirm-email-change'].includes(linkPath);
const token = emailAction ? new URLSearchParams(window.location.search).get('token') : null;
if (emailAction) window.history.replaceState(null, '', '/');
const EmailAction = React.lazy(() => import('./screens/EmailAction'));

const App = React.lazy(() => import('./App'));
const loading = <p role="status" className="p-6">Loading SafeHer Route…</p>;
function welcome() {
  try { return !localStorage.getItem(SESSION_KEY) && !localStorage.getItem(TOKEN_KEY); }
  catch { return true; }
}

// Keep the public welcome screen independent of the map, session and trip UI.
// A stored or expired session always goes through the normal session checks.
function Website() {
  const [intro,setIntro] = React.useState(welcome);
  React.useLayoutEffect(()=>{
    if (!intro) return;
    document.title='SafeHer Route · Welcome';
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    function theme() {
      let stored;
      try { stored=localStorage.getItem('safeher_theme'); } catch { /* optional */ }
      document.documentElement.dataset.theme = stored==='dark' || stored==='light' ? stored : media.matches ? 'dark' : 'light';
    }
    theme();
    media.addEventListener('change',theme);
    const signedIn = () => { if (!welcome()) setIntro(false); };
    window.addEventListener('storage',signedIn);
    return () => {
      media.removeEventListener('change',theme);
      window.removeEventListener('storage',signedIn);
    };
  },[intro]);
  React.useEffect(()=>{
    const connection = (navigator as Navigator & {connection?:{saveData?:boolean; effectiveType?:string}}).connection;
    if (!intro || connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '') || !navigator.onLine) return;
    const timer = window.setTimeout(()=>{
      void import('./App').catch(()=>{});
      void import('./screens/AuthScreen').catch(()=>{});
    },0);
    return () => clearTimeout(timer);
  },[intro]);
  if (!intro) return <App />;
  return <>
    <a href="#web-main" className="skip-content">Skip to content</a>
    <OfflineNotice />
    <main id="web-main" tabIndex={-1} className="min-h-screen flex flex-col">
      <IntroScreen onGetStarted={()=>setIntro(false)} />
    </main>
  </>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ScreenBoundary><React.Suspense fallback={loading}>
      {emailAction ? <EmailAction path={linkPath} token={token} /> : <Website />}
    </React.Suspense></ScreenBoundary>
  </React.StrictMode>
);

if (import.meta.env.PROD && location.protocol === 'https:' && 'serviceWorker' in navigator &&
    !emailAction && location.pathname === '/' && !import.meta.env.VITE_API_BASE) {
  void navigator.serviceWorker.register('/recover.js').catch(() => {});
}
