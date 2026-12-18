import { useState } from 'react';
import { NewPasswordFields, passwordChecks } from '../components/RegistrationForm';
import { api, clearStoredSession, SESSION_KEY, TOKEN_KEY } from '../services/api';

export default function EmailAction({ path, token }: { path: string; token: string | null }) {
  const reset = path === '/reset-password';
  const verify = path === '/verify-email';
  const title = reset ? 'Reset password' : verify ? 'Verify email' : 'Confirm email change';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState(token ? '' : 'This link is incomplete.');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const valid = !reset || passwordChecks(password, confirmation).every(([, ok]) => ok);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid || !token || busy) return;
    setError('');
    setBusy(true);
    try {
      const result = reset ? await api.resetPassword(token, password, confirmation)
        : verify ? await api.verifyEmail(token) : await api.confirmEmailChange(token);
      // Never switch a visitor to a different account just because they opened a link.
      try {
        const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        if (session && session.id === result.user?.id) {
          if (result.token) localStorage.setItem(TOKEN_KEY, result.token);
          localStorage.setItem(SESSION_KEY, JSON.stringify(result.user));
        }
      } catch { clearStoredSession(); }
      setPassword('');
      setConfirmation('');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'Check your connection and try again.');
    } finally { setBusy(false); }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-brand-50 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-lg">
        <p className="font-bold text-brand-800">SafeHer Route</p>
        <h1 className="text-2xl font-bold text-slate-950">{title}</h1>
        {done ? <p role="status">{reset ? 'Password changed. You can sign in with your new password.'
          : verify ? 'Your email is verified.' : 'Email updated. Use the new address to sign in.'}</p> : (
          <form className="registration-form" onSubmit={submit}>
            {reset && <NewPasswordFields {...{password, setPassword, confirmation, setConfirmation}} />}
            {!reset && <p>Continue only if you requested this {verify ? 'verification' : 'change'}.</p>}
            {error && <p role="alert" className="text-red-700">{error} {reset
              ? 'Request a new link from Forgot password on the sign-in page.'
              : 'Request a new link from Account security in your profile.'}</p>}
            <button className="primary-action" disabled={!valid || !token || busy}>{busy ? 'Saving…' : title}</button>
          </form>
        )}
        <a className="inline-flex min-h-11 items-center font-semibold text-brand-800 underline" href="/">Return to SafeHer Route</a>
      </div>
    </main>
  );
}
