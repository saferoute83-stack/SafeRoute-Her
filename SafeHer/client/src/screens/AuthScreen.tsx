import React, { useState, useEffect } from 'react';
import { api } from '../services/api';

interface AuthScreenProps {
  onSuccess: (user: any) => void;
  showToast: (msg: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, showToast }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [loading, setLoading] = useState(false);

  // Form states - allow any email entered by user
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [token, setToken] = useState('');
  const [devToken, setDevToken] = useState<string | null>(null);

  // Email delivery config (SMTP & Resend)
  const [resendStatus, setResendStatus] = useState<{
    configured: boolean;
    provider?: string;
    smtpUser?: string | null;
    fromEmail: string;
    supportsAnyEmail?: boolean;
    message?: string;
  }>({
    configured: true,
    provider: 'smtp',
    smtpUser: 'bashaips91619@gmail.com',
    fromEmail: 'SafeHer Route <bashaips91619@gmail.com>',
    supportsAnyEmail: true
  });
  const [customApiKey, setCustomApiKey] = useState('');

  useEffect(() => {
    api.checkResendStatus().then(setResendStatus);
  }, []);

  const handleSendToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes('@')) {
      alert('Please enter a valid email address');
      return;
    }
    setLoading(true);
    try {
      const res = await api.sendAuthToken(
        email.trim().toLowerCase(),
        activeTab,
        fullName.trim(),
        phone.trim()
      );
      if (res.token) {
        setDevToken(res.token);
      }
      setStep('verify');
      showToast(`📩 Verification token dispatched to ${email}`);
    } catch (err: any) {
      alert('Could not send token: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || token.length < 6) {
      alert('Please enter the complete 6-digit code');
      return;
    }
    setLoading(true);
    try {
      const res = await api.verifyAuthToken(email.trim().toLowerCase(), token.trim());
      showToast(`🔓 Welcome to SafeHer Route, ${res.user.name || res.user.full_name || 'User'}!`);
      onSuccess(res.user);
    } catch (err: any) {
      alert('Token verification failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveResendKey = async () => {
    if (!customApiKey.trim()) return;
    const res = await api.setResendKey(customApiKey.trim());
    if (res.success) {
      showToast('✅ Resend API key configured! Live emails active.');
      api.checkResendStatus().then(setResendStatus);
    } else {
      alert('Error: ' + res.error);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 min-h-[calc(100vh-5rem)] bg-radial from-emerald-50/50 via-slate-50 to-white">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 p-6 sm:p-8 text-white text-center">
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
            Verify your email with a secure token to open the application
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-emerald-100 border border-white/20">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>
              {resendStatus.configured
                ? resendStatus.provider === 'smtp'
                  ? `Live SMTP Token Auth (${resendStatus.smtpUser})`
                  : 'Live Email Token Auth Active'
                : 'Token Authentication'}
            </span>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {/* Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setStep('request');
              }}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              🔑 Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('register');
                setStep('request');
              }}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              📝 Create Account
            </button>
          </div>

          {step === 'request' ? (
            <form onSubmit={handleSendToken} className="space-y-4">
              {activeTab === 'register' && (
                <>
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
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 text-sm font-medium outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 text-sm font-medium outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Notes
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Blood group / Allergies"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 text-sm font-medium outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter any email address (e.g. you@gmail.com)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 text-sm font-medium outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  We'll send a 6-digit authentication token to this email address. Any email address is supported.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <span>⏳ Dispatching Token via Live Email...</span>
                ) : (
                  <>
                    <span>🚀</span>
                    <span>Send Verification Token to Email</span>
                  </>
                )}
              </button>

              {activeTab === 'login' && (
                <div className="pt-2">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider text-center mb-2">
                    Or Quick Select User:
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEmail('priya@email.com')}
                      className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>👩</span>
                      <span>Priya (User)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmail('admin@safeher.org')}
                      className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>🛡️</span>
                      <span>Ananya (Admin)</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block animate-ping mr-1.5"></span>
                <span className="text-xs font-bold text-emerald-900">Verification Token Sent!</span>
                <p className="text-xs text-emerald-700 mt-1">
                  Check your inbox at <strong className="font-bold underline text-emerald-900">{email}</strong>
                </p>
                {devToken && (
                  <div className="mt-2 p-2 rounded-lg bg-white border border-emerald-300 text-[11px] text-emerald-800 font-mono flex items-center justify-center gap-2">
                    <span>
                      🔑 Security Token: <strong>{devToken}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setToken(devToken)}
                      className="underline font-bold text-emerald-800 cursor-pointer"
                    >
                      ⚡ Auto-fill
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={handleVerifyToken} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-center">
                    Enter 6-Digit Email Token
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="123456"
                    className="w-full text-center tracking-[0.5em] font-mono text-2xl font-black py-3 rounded-xl border-2 border-emerald-600 focus:ring-4 focus:ring-emerald-100 text-slate-900 outline-none bg-emerald-50/20"
                  />
                  <p className="text-[11px] text-slate-400 text-center mt-1">Code expires in 10 minutes</p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <span>⏳ Verifying Token...</span>
                  ) : (
                    <>
                      <span>🔓</span>
                      <span>Verify Token & Open SafeHer</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => setStep('request')}
                    className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                  >
                    ← Change Email
                  </button>
                  <button
                    type="button"
                    onClick={handleSendToken}
                    className="text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"
                  >
                    Resend Token
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Email Service Configuration Drawer */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <details className="group">
              <summary className="flex items-center justify-between cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-800 select-none">
                <span className="flex items-center gap-1.5">
                  <span>⚙️</span>
                  <span>Email Authentication Server Status</span>
                  <span
                    className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      resendStatus.configured
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {resendStatus.configured
                      ? resendStatus.provider === 'smtp'
                        ? `🟢 Gmail SMTP Connected (${resendStatus.smtpUser})`
                        : '🟢 Live Email Connected'
                      : '⚠️ Email Not Set'}
                  </span>
                </span>
                <span className="transition group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2.5">
                <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 text-emerald-900">
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    <span>✅</span>
                    <span>Universal Email Token Delivery Active</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Connected to Gmail SMTP: <strong className="font-mono">{resendStatus.smtpUser || 'bashaips91619@gmail.com'}</strong>.
                    Verification tokens can be sent to and authenticated from <strong>any email address</strong> entered by the user.
                  </p>
                </div>
                <p>Optional: Configure fallback Resend API Key:</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customApiKey}
                    onChange={(e) => setCustomApiKey(e.target.value)}
                    placeholder="re_123456789..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleSaveResendKey}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shrink-0 cursor-pointer"
                  >
                    Save Key
                  </button>
                </div>
              </div>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
};
