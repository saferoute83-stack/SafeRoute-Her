import { useState, type FormEvent } from 'react';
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
  profile_complete?: boolean;
}

export function AccountDialog({ mode, account, onClose, onComplete, onExpired }: {
  mode: 'details' | 'security';
  account: Account;
  onClose: () => void;
  onComplete: (user: Account) => void;
  onExpired: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [current, setCurrent] = useState('');
  const details = mode === 'details';
  const valid = passwordChecks(password, confirmation).every(([, ok]) => ok);

  async function save(action: 'details' | 'password' | 'devices', event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    const token = getAuthToken();
    if (!token) return onExpired();
    setBusy(true);
    setError('');
    setNotice('');
    try {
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
    } finally { setBusy(false); }
  }

  return (
    <FormDialog titleId="account-title" onClose={onClose}>
      <div className="space-y-4 rounded-2xl bg-white p-5 text-sm text-slate-700">
        <div className="flex items-center justify-between">
          <h2 id="account-title" className="text-lg font-bold text-slate-950">{details ? 'Complete your profile' : 'Account security'}</h2>
          <button type="button" aria-label="Close account dialog" className="grid h-11 w-11 place-items-center rounded-full hover:bg-brand-50" onClick={onClose}><X size={20} /></button>
        </div>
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
          </>
        )}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <p role="status" className="text-brand-800">{busy ? 'Saving…' : notice}</p>
      </div>
    </FormDialog>
  );
}
