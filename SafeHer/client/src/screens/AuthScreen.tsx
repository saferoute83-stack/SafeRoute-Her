import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api';

// window.google is declared globally in google-maps.d.ts (Google Maps JS SDK);
// the Google Identity Services library attaches google.accounts.id to the same object.

interface AuthScreenProps {
  onSuccess: (user: any) => void;
  showToast: (msg: string) => void;
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, showToast }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  // Persist the issued JWT so future requests can carry it.
  const finishAuth = (res: any) => {
    if (res?.token) {
      try { localStorage.setItem('safeher_token', res.token); } catch {}
    }
    onSuccess(res.user);
  };

  // --- Google Sign-In ---
  const handleGoogleCredential = useCallback(async (response: any) => {
    const credential = response?.credential;
    if (!credential) return;
    setLoading(true);
    try {
      const res = await api.googleLogin(credential);
      showToast(`🔓 Welcome, ${res.user.full_name || res.user.name || 'User'}!`);
      finishAuth(res);
    } catch (err: any) {
      alert('Google sign-in failed: ' + err.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load config, then the Google Identity Services script + button.
  useEffect(() => {
    let cancelled = false;

    api.getAuthConfig().then((cfg) => {
      if (cancelled) return;
      if (cfg.googleEnabled && cfg.googleClientId) {
        setGoogleClientId(cfg.googleClientId);
        setGoogleEnabled(true);
      }
    });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!googleEnabled || !googleClientId) return;

    let initialized = false;

    const renderBtn = () => {
      const host = googleBtnRef.current;
      if (!window.google?.accounts?.id || !host) return;
      try {
        if (!initialized) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleCredential
          });
          initialized = true;
        }
        // GSI needs a fixed pixel width; size it to the container (max 400) so
        // the button never overflows on a phone and fills the card on desktop.
        const w = Math.max(240, Math.min(400, host.clientWidth || 320));
        host.innerHTML = '';
        window.google.accounts.id.renderButton(host, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'center',
          width: w
        });
      } catch (e) {
        /* GSI not ready yet */
      }
    };

    // Re-render on resize so the width stays correct across breakpoints.
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderBtn, 150);
    };
    window.addEventListener('resize', onResize);

    // Load the GSI library once, then render.
    const existing = document.querySelector(`script[src="${GSI_SRC}"]`) as HTMLScriptElement | null;
    if (window.google?.accounts?.id) {
      renderBtn();
    } else if (existing) {
      existing.addEventListener('load', renderBtn, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', renderBtn, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
    };
  }, [googleEnabled, googleClientId, handleGoogleCredential, activeTab]);

  // --- Email + password sign in ---
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes('@') || !password) {
      alert('Please enter your email and password');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login(email.trim().toLowerCase(), password);
      showToast(`🔓 Welcome back, ${res.user.full_name || res.user.name || 'User'}!`);
      finishAuth(res);
    } catch (err: any) {
      alert('Login failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // --- Create account (email + password) ---
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      alert('Please enter your full name');
      return;
    }
    if (!email || !email.includes('@')) {
      alert('Please enter a valid email address');
      return;
    }
    if (!password || password.length < 6) {
      alert('Please choose a password of at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password
      });
      showToast(`🎉 Account created. Welcome, ${res.user.full_name || res.user.name || 'User'}!`);
      finishAuth(res);
    } catch (err: any) {
      alert('Registration failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 text-sm font-medium outline-none';
  const submitClass =
    'w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50';

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 min-h-[calc(100vh-5rem)] bg-radial from-emerald-50/50 via-slate-50 to-white">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-700 p-6 sm:p-8 text-white text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 shadow-inner mb-3">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M10 12c1.5-2 2.5-2 4-4" />
              <path d="M10 17c1.5-2 2.5-3 4-6" />
            </svg>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            SafeHer <span className="text-emerald-300">Route</span>
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100 mt-1 font-medium">
            Sign in with Google or your email &amp; password to open the application
          </p>
        </div>

        <div className="p-6 sm:p-8">
          {/* Tabs: Sign In / Create Account */}
          <div className="flex items-center bg-slate-100 p-1 rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => setActiveTab('login')}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              🔑 Sign In
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              📝 Create Account
            </button>
          </div>

          {activeTab === 'login' ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={loading} className={submitClass}>
                {loading ? <span>⏳ Signing in...</span> : (<><span>🔓</span><span>Sign In</span></>)}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choose a password (min 6 characters)"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={loading} className={submitClass}>
                {loading ? <span>⏳ Creating account...</span> : (<><span>📝</span><span>Create Account</span></>)}
              </button>
            </form>
          )}

          {/* Google Sign-In */}
          <div className="mt-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">or</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
            {googleEnabled ? (
              // Real Google Identity Services button (server has Google OAuth configured).
              <div ref={googleBtnRef} className="flex justify-center" />
            ) : (
              // Google OAuth not configured on this server — show the button but be
              // honest when tapped instead of silently doing nothing.
              <button
                type="button"
                onClick={() =>
                  alert(
                    "Google sign-in isn't set up on this server yet. Please sign in with your email and password, or ask the administrator to configure Google OAuth."
                  )
                }
                className="w-full flex items-center justify-center gap-3 py-3 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm shadow-sm hover:bg-slate-50 transition cursor-pointer"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
                </svg>
                <span>Continue with Google</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
