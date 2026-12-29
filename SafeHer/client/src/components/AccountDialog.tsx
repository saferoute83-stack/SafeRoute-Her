import { ActionFeedback } from './ActionFeedback';
import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api, getAuthToken, SessionExpiredError, TOKEN_KEY } from '../services/api';
import { FormDialog } from './FormDialog';
import { PersonalFields, NewPasswordFields, passwordChecks } from './RegistrationForm';

interface Account {
  id: string;
  phone?: string;
  gender?: string;
  date_of_birth?: string;
  auth_provider?: string;
  email_verified?: boolean;
  email?: string;
  profile_complete?: boolean;
}

export function AccountDialog({ mode, account, onClose, onComplete, onExpired, onDeleted }: {
  mode: 'details' | 'security';
  account: Account;
  onClose: () => void;
  onComplete: (user: Account) => void;
  onExpired: () => void;
  onDeleted: () => void;
}) {
  const [deleteText, setDeleteText] = useState('');
  const [pending, setPending] = useState('');
  const busy = Boolean(pending);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [linkSent, setLinkSent] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [simulated, setSimulated] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  useEffect(() => {
    if (mode === 'security') api.getAuthConfig().then(cfg => {
      setEmailEnabled(cfg.emailEnabled === true);
      setSimulated(cfg.emailSimulated === true);
    });
  }, [mode]);
  const [current, setCurrent] = useState('');
  const details = mode === 'details';
  const valid = passwordChecks(password, confirmation).every(([, ok]) => ok);

  async function save(action: 'details' | 'password' | 'devices' | 'verify' | 'email' | 'delete', event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    const token = getAuthToken();
    if (!token) return onExpired();
    setPending(action);
    setError('');
    setNotice('');
    setLinkSent(false);
    try {
      if (action === 'delete') {
        if (deleteText !== 'DELETE' || !window.confirm('Permanently delete your SafeHer account and end all sharing?')) return;
        await api.deleteAccount();
        if (getAuthToken() === token) onDeleted();
        return;
      }
      if (action === 'email' || action === 'verify') {
        const response = action === 'verify' ? await api.sendVerificationEmail() : await api.requestEmailChange(newEmail.trim());
        if (getAuthToken() !== token) return;
        if (!response.sent) setError(response.message || 'Email delivery is unavailable right now.');
        else {
          setLinkSent(!simulated);
          setNotice(simulated ? 'Check the simulated inbox. No external email was sent.' : 'Check your inbox for a confirmation link.');
        }
        return;
      }
      if (action === 'details') {
        const data = new FormData(event!.currentTarget);
        const phone = String(data.get('phone')).replace(/[\s().-]/g, '');
        if (!/^\+?\d{8,15}$/.test(phone)) throw new Error('Enter a mobile number with 8 to 15 digits.');
        const { user } = await api.completeProfile({
          phone, date_of_birth: String(data.get('date_of_birth')), gender: String(data.get('gender'))
        });
        if (token !== getAuthToken()) return;
        if (user?.id !== account.id || !user.profile_complete) throw new Error('Could not confirm profile details.');
        onComplete(user);
        return;
      }
      if (action === 'password' && (!valid || !current)) return;
      if (action === 'password' && password === current) throw new Error('Choose a different password.');
      const result = action === 'password'
        ? await api.changePassword(current, password, confirmation)
        : await api.logoutAll();
      if (token !== getAuthToken()) return;
      if (!result.token) return onExpired();
      try { localStorage.setItem(TOKEN_KEY, result.token); } catch { return onExpired(); }
      setCurrent('');
      setPassword('');
      setConfirmation('');
      setNotice(action === 'password' ? 'Password changed. Other devices signed out.' : 'Other devices signed out.');
    } catch (err) {
      if (token !== getAuthToken()) return;
      if (err instanceof SessionExpiredError) return onExpired();
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'Check your connection and try again.');
    } finally { setPending(''); }
  }

  return (
    <FormDialog titleId="account-title" onClose={onClose}>
      <div className="space-y-4 flex max-h-[92dvh] flex-col rounded-2xl bg-white p-5 text-sm text-slate-700">
        <div className="shrink-0 flex items-center justify-between">
          <h2 id="account-title" className="text-lg font-bold text-slate-950">{details ? 'Complete your profile' : 'Account security'}</h2>
          <button type="button" aria-label="Close account dialog" className="grid h-11 w-11 place-items-center rounded-full hover:bg-brand-50" onClick={onClose}><X size={20} /></button>
        </div>
        <div data-dialog-body className="min-h-0 overflow-y-auto overscroll-contain -mx-5 px-5 space-y-4">
          {details ? (
            <form className="registration-form" onSubmit={event => save('details', event)}>
              <label>
                <span className="field-title">Mobile number</span>
                <span className="auth-field">
                  <input type="tel" autoComplete="tel" name="phone" required maxLength={24}
                    defaultValue={account.phone || ''} placeholder="+91 98765 43210" />
                </span>
              </label>
              <PersonalFields dateOfBirth={account.date_of_birth || ''} gender={account.gender || ''} />
              <button className="primary-action" disabled={busy}>Save details</button>
            </form>
          ) : (
            <>
              {account.auth_provider === 'google' ? (
                <p>Manage your Google password in your Google Account.</p>
              ) : (
                <form className="registration-form" onSubmit={event => save('password', event)}>
                  <label>
                    <span className="field-title">Current password</span>
                    <span className="auth-field">
                      <input type="password" required autoComplete="current-password" value={current}
                        onChange={event => setCurrent(event.target.value)} />
                    </span>
                  </label>
                  <NewPasswordFields {...{password, setPassword, confirmation, setConfirmation}} />
                  <p>Changing your password signs you out on other devices.</p>
                  <button className="primary-action" disabled={busy || !valid || !current}>Change password</button>
                </form>
              )}
              <button type="button" className="w-full rounded-xl border border-slate-300 p-3 font-semibold text-brand-800 hover:bg-brand-50"
                onClick={() => save('devices')} disabled={busy}>Sign out other devices</button>
              {emailEnabled && account.auth_provider !== 'google' && (
                <section className="space-y-2 border-t border-slate-200 pt-3">
                  <h3 className="font-semibold text-slate-900">Sign-in email</h3>
                  <p className="break-all">{account.email} · {account.email_verified ? 'Verified' : 'Unverified'}</p>
                  {!account.email_verified && <button type="button" className="min-h-11 font-semibold text-brand-800 underline" disabled={busy}
                    onClick={() => save('verify')}>{pending === 'verify' ? 'Requesting link…' : 'Send verification link'}</button>}
                  <details>
                    <summary className="cursor-pointer py-2 font-semibold text-brand-800">Change email address</summary>
                    <form className="registration-form" onSubmit={event => save('email', event)}>
                      <label><span className="field-title">New sign-in email</span>
                        <span className="auth-field"><input type="email" required autoComplete="email"
                          value={newEmail} onChange={event => setNewEmail(event.target.value)} /></span></label>
                      <p>We’ll change your address after you confirm the link in your new inbox.</p>
                      <button className="primary-action" disabled={busy}>Send confirmation link</button>
                    </form>
                  </details>
                </section>
              )}
              <details className="border-t border-slate-200 pt-2">
                <summary className="cursor-pointer py-3 font-semibold text-red-700">Delete account</summary>
                <p>This permanently removes your account, contacts and saved trips. Live sharing will end. Messages already sent remain with their recipients.</p>
                <label className="mt-3 block">Type DELETE to confirm
                  <input type="text" autoComplete="off" className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                    value={deleteText} onChange={e => setDeleteText(e.target.value)} />
                </label>
                <button type="button" disabled={busy || deleteText !== 'DELETE'} onClick={() => save('delete')}
                  className="mt-2 min-h-11 rounded-xl bg-red-700 px-4 font-bold text-white disabled:opacity-50">
                  Permanently delete account
                </button>
              </details>
            </>
          )}
          {error && <ActionFeedback kind="error">{error}</ActionFeedback>}
          {busy ? <ActionFeedback kind="pending">
            {pending === 'verify' || pending === 'email' ? 'Requesting your email link…' : 'Saving…'}
          </ActionFeedback> : notice && <ActionFeedback kind="success">
            <p>{notice}</p>
            {linkSent && <p className="mt-1 text-xs">Check your spam folder too. Use the newest link for this request.</p>}
          </ActionFeedback>}
        </div>
      </div>
    </FormDialog>
  );
}
