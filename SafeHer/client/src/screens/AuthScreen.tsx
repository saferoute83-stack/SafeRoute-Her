import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import welcome from '../art/welcome.webp';
import { api } from '../services/api';

// window.google is declared globally in gsi.d.ts;
// the Google Identity Services library attaches google.accounts.id to that object.

interface AuthScreenProps {
  onSuccess: (user: any) => void;
  showToast: (msg: string) => void;
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, showToast }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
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

  const signingIn = activeTab === 'login';

  return (
    <div className="welcome-page">
      <div className="welcome-panel lg:max-w-5xl lg:grid lg:grid-cols-2 lg:items-center">
        <div className="relative lg:self-end">
          <img src={welcome} alt="" width="1536" height="1024" className="w-full" />
          <div className="absolute inset-x-[6%] top-[16%] lg:-top-5">
            <h1 className="text-[clamp(1.25rem,6vw,1.875rem)] font-bold leading-tight tracking-tight text-slate-950">
              {signingIn ? 'Welcome to' : 'Join'}<br />
              <span className="text-[1.12em] font-extrabold">SafeHer <span className="text-brand-700">Route</span></span>
            </h1>
            <p className="mt-2 max-w-[60%] text-[clamp(.75rem,3.5vw,1rem)] leading-snug text-slate-600">
              {signingIn ? 'Sign in to plan your next trip.' : 'Create your account to get started.'}
            </p>
          </div>
        </div>
        <div className="relative -mt-4 rounded-t-3xl bg-white px-5 pb-8 pt-6 sm:p-8 lg:mt-0 lg:py-14 lg:px-12">
          <h2 className="mb-6 hidden text-2xl font-bold tracking-tight text-slate-900 lg:block">
            {signingIn ? 'Sign in' : 'Create account'}
          </h2>
          <form onSubmit={signingIn ? handlePasswordLogin : handleRegister} className="space-y-4">
            {!signingIn && (
              <label className="auth-field">
                <UserRound aria-hidden="true" />
                <span className="sr-only">Full name</span>
                <input type="text" autoComplete="name" required value={fullName}
                  onChange={(e) => setFullName(e.target.value)} placeholder="Full name" />
              </label>
            )}
            <label className="auth-field">
              <Mail aria-hidden="true" />
              <span className="sr-only">Email address</span>
              <input type="email" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="Email address" />
            </label>
            <div className="auth-field">
              <LockKeyhole aria-hidden="true" />
              <label className="sr-only" htmlFor="password">Password</label>
              <input id="password" type={showPassword ? 'text' : 'password'} required
                autoComplete={signingIn ? 'current-password' : 'new-password'}
                value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder={signingIn ? 'Password' : 'Password (6+ chars)'} />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="-mr-3 flex h-11 w-11 items-center justify-center rounded-lg hover:text-brand-700">
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <button type="submit" disabled={loading} className="primary-action">
              {signingIn ? (loading ? 'Signing in…' : 'Sign In') : (loading ? 'Creating account…' : 'Create Account')}
            </button>
          </form>

          {/* Google Sign-In */}
          <div className="mt-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">or</span>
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
                className="w-full flex items-center justify-center gap-3 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm shadow-sm hover:bg-slate-50 transition cursor-pointer"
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
          <p className="mt-5 text-center text-sm text-slate-600">
            {signingIn ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setShowPassword(false);
                setActiveTab(signingIn ? 'register' : 'login');
              }}
              className="py-2 font-bold text-brand-700 hover:underline"
            >
              {signingIn ? 'Create Account' : 'Sign In'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
