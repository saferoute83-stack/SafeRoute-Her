import { ActionFeedback } from '../components/ActionFeedback';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { RegistrationForm, type RegistrationDetails } from '../components/RegistrationForm';
import welcome from '../art/welcome.webp';
import { api, clearStoredSession, SESSION_KEY, TOKEN_KEY } from '../services/api';
import { isNativeAndroid } from '../services/nativeSms';
import { nativeGoogleSignIn } from '../services/nativeGoogleAuth';

// window.google is declared globally in gsi.d.ts;
// the Google Identity Services library attaches google.accounts.id to that object.

interface AuthScreenProps {
  sessionExpired: boolean;
  onSuccess: (user: any) => void;
  showToast: (msg: string) => void;
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';
type GoogleCredential = { credential?: string };

// Google keeps its configuration for the lifetime of the page. Forward results
// to the current form, including when it mounts again after logout.
let initializedClientId: string | undefined;
let receiveCredential: ((response: GoogleCredential) => void) | undefined;

export const AuthScreen: React.FC<AuthScreenProps> = ({ sessionExpired, onSuccess, showToast }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [verifyFirst, setVerifyFirst] = useState(false);
  const [verification, setVerification] = useState<{message: string; sent: boolean} | null>(null);
  const [resending, setResending] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [reset, setReset] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  // Packaged Android: Google blocks GSI inside a WebView, so we use native
  // Google Sign-In instead of rendering the GSI button.
  const native = isNativeAndroid();

  // Persist the issued JWT so future requests can carry it.
  const finishAuth = (res: any) => {
    if (!res?.user?.id || !res.token) throw new Error('Incomplete sign-in. Please try again.');
    try {
      localStorage.setItem(TOKEN_KEY, res.token);
      localStorage.setItem(SESSION_KEY, JSON.stringify(res.user));
    } catch {
      clearStoredSession();
      throw new Error('Allow site storage in your browser and try again.');
    }
    onSuccess(res.user);
  };

  // --- Google Sign-In ---
  const handleGoogleCredential = useCallback(async (response: GoogleCredential) => {
    const credential = response?.credential;
    if (!credential) return;
    setLoading(true);
    try {
      const res = await api.googleLogin(credential);
      finishAuth(res);
      showToast(`🔓 Welcome, ${res.user.full_name || res.user.name || 'User'}!`);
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
      setEmailEnabled(cfg.emailEnabled === true);
      setVerifyFirst(cfg.verificationRequired === true);
      if (cfg.googleEnabled && cfg.googleClientId) {
        setGoogleClientId(cfg.googleClientId);
        setGoogleEnabled(true);
      }
    });

    return () => { cancelled = true; };
  }, []);

  // Native Android Google Sign-In (GSI can't run in a WebView). Returns null if
  // the user cancels; surfaces a real error otherwise.
  const handleNativeGoogle = useCallback(async () => {
    setLoading(true);
    try {
      const result = await nativeGoogleSignIn(googleClientId);
      if (!result) return; // unavailable or cancelled
      const res = await api.googleLogin(result.idToken);
      finishAuth(res);
      showToast(`🔓 Welcome, ${res.user.full_name || res.user.name || 'User'}!`);
    } catch (err: any) {
      alert('Google sign-in failed: ' + err.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleClientId]);

  useEffect(() => {
    if (!googleEnabled || !googleClientId || native) return; // native uses handleNativeGoogle

    receiveCredential = handleGoogleCredential;
    let renderedWidth = 0;

    const renderBtn = () => {
      const host = googleBtnRef.current;
      if (!window.google?.accounts?.id || !host) return;
      try {
        if (initializedClientId !== googleClientId) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: (response: GoogleCredential) => receiveCredential?.(response)
          });
          initializedClientId = googleClientId;
        }
        // GSI needs a fixed pixel width; size it to the container (max 400) so
        // the button never overflows on a phone and fills the card on desktop.
        const w = Math.max(240, Math.min(400, host.clientWidth || 320));
        if (w === renderedWidth && host.childElementCount) return;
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
        renderedWidth = w;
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
    let script = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    if (window.google?.accounts?.id) {
      renderBtn();
    } else if (script) {
      script.addEventListener('load', renderBtn, { once: true });
    } else {
      script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', renderBtn, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      receiveCredential = undefined;
      script?.removeEventListener('load', renderBtn);
      window.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
    };
  }, [googleEnabled, googleClientId, handleGoogleCredential, native]);

  // --- Email + password sign in ---
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const resend = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'resend';
    if (!email || !email.includes('@') || !password) {
      alert('Please enter your email and password');
      return;
    }
    setLoading(true);
    try {
      setResending(resend);
      const res = await api.login(email.trim().toLowerCase(), password, resend);
      if (res.verificationRequired) {
        setVerification({ message: res.message, sent: res.sent });
        return;
      }
      if (resend) {
        setVerification(null);
        showToast('You can sign in now.');
        return;
      }
      finishAuth(res);
      showToast(`🔓 Welcome back, ${res.user.full_name || res.user.name || 'User'}!`);
    } catch (err: any) {
      if (resend) setVerification({message: err.message, sent: false});
      else alert('Login failed: ' + err.message);
    } finally {
      setResending(false);
      setLoading(false);
    }
  };

  // --- Create account (email + password) ---
  const handleRegister = async (details: RegistrationDetails) => {
    setLoading(true);
    try {
      const res = await api.register(details);
      if (res.verificationRequired) {
        setEmail(details.email);
        setPassword('');
        setVerification({message: res.message, sent: res.sent});
        setActiveTab('login');
        return;
      }
      finishAuth(res);
      showToast(`🎉 Account created. Welcome, ${res.user.full_name || res.user.name || 'User'}!`);
    } catch (err: any) {
      alert('Registration failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const signingIn = activeTab === 'login';

  return (
    <div className="welcome-page">
      <div className="welcome-panel lg:grid-cols-[55%_45%] lg:items-center">
        <div className="relative lg:self-stretch">
          <img src={welcome} alt="" width="1536" height="1024" className="auth-scene w-full" />
          <div className="auth-heading">
            <h1 className="text-[clamp(1.25rem,6vw,1.875rem)] lg:text-[clamp(2rem,min(3vw,6svh),4rem)] font-bold leading-tight tracking-tight text-slate-950">
              {signingIn ? 'Welcome to' : 'Join'}<br />
              <span className="text-[1.12em] font-extrabold">Safe<span className="text-brand-700">Her Route</span></span>
            </h1>
            <p className="mt-1.5 text-[clamp(.75rem,3.5vw,1rem)] max-[350px]:tracking-tight lg:mt-2 lg:text-[clamp(1rem,min(1.3vw,2.8svh),1.375rem)] leading-snug text-slate-600">
              {signingIn ? 'Log in to continue your safe journey' : 'Create your account to get started.'}
            </p>
          </div>
        </div>
        <div className="relative -mt-4 rounded-t-3xl bg-white px-5 pb-8 pt-6 sm:p-8 lg:mx-auto lg:mt-0 lg:w-full lg:max-w-xl lg:py-7 lg:px-8">
          <h2 className="mb-5 hidden text-3xl font-bold tracking-tight text-slate-900 lg:block">
            {signingIn ? 'Sign in' : 'Create account'}
          </h2>
          {!signingIn ? (
            <>
              {verifyFirst && <p className="mb-3 text-sm text-slate-700">Check your inbox after registration to verify your email before signing in.</p>}
              <RegistrationForm loading={loading} onRegister={handleRegister} />
            </>
          ) : (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              {verification && (
                <ActionFeedback kind={verification.sent ? 'success' : 'error'}>
                  {verification.message}
                </ActionFeedback>
              )}
              {sessionExpired && !verification && (
                <p role="status" className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
                  Your session expired. Please sign in again.
                </p>
              )}
              <label className="auth-field">
                <Mail aria-hidden="true" />
                <span className="sr-only">Email address</span>
                <input type="email" autoComplete="email" required value={email}
                  disabled={loading || reset === 'pending'}
                  onChange={(e) => { setEmail(e.target.value); setReset('idle'); setVerification(null); }} placeholder="Email address" />
              </label>
              <div className="auth-field">
                <LockKeyhole aria-hidden="true" />
                <label className="sr-only" htmlFor="password">Password</label>
                <input id="password" type={showPassword ? 'text' : 'password'} required
                  autoComplete="current-password"
                  disabled={loading} value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password" />
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="-mr-3 flex h-11 w-11 items-center justify-center rounded-lg hover:text-brand-700">
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <details className="text-sm text-slate-700">
                <summary className="cursor-pointer font-semibold text-brand-800">Forgot password?</summary>
                {emailEnabled ? <>
                  <p className="mt-2">Enter your sign-in email above. Only the latest reset link will work.</p>
                  <button type="button" className="min-h-11 font-semibold text-brand-800 underline" disabled={loading || reset === 'pending'}
                    onClick={async event => {
                      if (!event.currentTarget.form?.querySelector<HTMLInputElement>('input[type=email]')?.reportValidity()) return;
                      setReset('pending');
                      try {
                        await api.forgotPassword(email.trim());
                        setReset('success');
                      } catch { setReset('error'); }
                    }}>
                    {reset === 'pending' ? 'Requesting link…' : reset === 'error' ? 'Retry reset request'
                      : reset === 'success' ? 'Request another link' : 'Request reset link'}
                  </button>
                  {reset !== 'idle' && <ActionFeedback kind={reset}>
                    {reset === 'pending' ? 'Requesting a password reset…'
                      : reset === 'error' ? 'Couldn’t request a link. Check your connection and try again.'
                      : 'If this email matches an account, check your inbox and spam folder for a reset link.'}
                  </ActionFeedback>}
                </> : <p className="mt-2">Email resets are currently unavailable. If you signed up with Google, use Google to sign in.</p>}
              </details>
              <button type="submit" disabled={loading || reset === 'pending'} className="primary-action">
                {loading && !resending ? 'Signing in…' : 'Sign In'}
              </button>
              {verification && (
                <div className="text-center text-sm text-slate-700">
                  <p>Need another link? Enter your password above.</p>
                  <button type="submit" value="resend" className="min-h-11 font-semibold text-brand-800 underline"
                    disabled={loading || reset === 'pending'}>
                    {resending ? 'Requesting a link…' : 'Resend verification link'}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Google Sign-In */}
          <div className="mt-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">or</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
            {googleEnabled && native ? (
              // Packaged Android: native Google Sign-In (GSI can't run in a WebView).
              <button
                type="button"
                onClick={handleNativeGoogle}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm shadow-sm hover:bg-slate-50 transition cursor-pointer disabled:opacity-60"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
                </svg>
                <span>Continue with Google</span>
              </button>
            ) : googleEnabled ? (
              // Web: real Google Identity Services button (server has Google OAuth configured).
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
          <p className="mt-3 text-center text-sm text-slate-600">
            {signingIn ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button
              type="button"
              disabled={loading || reset === 'pending'}
              onClick={() => {
                setPassword('');
                setVerification(null);
                setShowPassword(false);
                setReset('idle');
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
