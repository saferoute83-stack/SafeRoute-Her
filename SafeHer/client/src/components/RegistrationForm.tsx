import React, { useState } from 'react';
import { Check, Circle, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';

export interface RegistrationDetails {
  full_name: string;
  email: string;
  phone: string;
  date_of_birth?: string;
  gender?: string;
  password: string;
  confirmPassword: string;
}

function PasswordField({ confirm = false, value, onChange }: {
  confirm?: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const id = confirm ? 'confirm-password' : 'password';
  const label = confirm ? 'Confirm password' : 'Password';
  return (
    <div>
      <label className="field-title" htmlFor={id}>
        <LockKeyhole size={15} aria-hidden="true" />{label}<span aria-hidden="true">*</span>
      </label>
      <div className="auth-field">
        <input id={id} type={visible ? 'text' : 'password'} value={value}
          aria-describedby="password-checks" autoComplete="new-password" required
          onChange={event => onChange(event.target.value)}
          placeholder={confirm ? 'Re-enter your password' : 'Create a password'} />
        <button type="button" onClick={() => setVisible(!visible)} aria-controls={id}
          aria-label={`${visible ? 'Hide' : 'Show'} ${confirm ? 'confirmation' : 'password'}`}
          className="-mr-3 grid h-11 w-11 place-items-center rounded-lg hover:text-brand-700">
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}

export function RegistrationForm({ loading, onRegister }: {
  loading: boolean;
  onRegister: (details: RegistrationDetails) => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const mobile = phone.replace(/[\s().-]/g, '');
  const validMobile = /^\+?\d{8,15}$/.test(mobile);
  const matches = passwordChecks(password, confirmation).every(([, valid]) => valid);
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matches || loading) return;
    if (!validMobile) {
      setPhoneTouched(true);
      event.currentTarget.querySelector<HTMLInputElement>('[name="phone"]')?.focus();
      return;
    }
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) || '').trim();
    onRegister({
      full_name: field('full_name'),
      email: field('email').toLowerCase(),
      phone: mobile,
      date_of_birth: field('date_of_birth'),
      gender: field('gender'),
      password,
      confirmPassword: confirmation
    });
  }

  return (
    <form className="registration-form" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          <span className="field-title">Full name<span aria-hidden="true">*</span></span>
          <span className="auth-field">
            <UserRound aria-hidden="true" />
            <input name="full_name" required autoComplete="name" pattern=".*\S.*" placeholder="Full name" />
          </span>
        </label>
        <label className="min-w-0">
          <span className="field-title">Mobile number<span aria-hidden="true">*</span></span>
          <span className="auth-field">
            <Phone aria-hidden="true" />
            <input name="phone" type="tel" autoComplete="tel" required value={phone} maxLength={24}
              onChange={event => setPhone(event.target.value)} onBlur={() => setPhoneTouched(true)}
              placeholder="+91 98765 43210" aria-invalid={phoneTouched && !validMobile}
              aria-describedby={phoneTouched && !validMobile ? 'phone-hint' : undefined} />
          </span>
          {phoneTouched && !validMobile && <span id="phone-hint" className="mt-1 block text-xs text-red-700">Enter 8 to 15 digits.</span>}
        </label>
      </div>
      <label className="block">
        <span className="field-title">Email address<span aria-hidden="true">*</span></span>
        <span className="auth-field"><Mail aria-hidden="true" />
          <input type="email" name="email" autoComplete="email" required placeholder="name@example.com" />
        </span>
      </label>
      <PersonalFields />
      <NewPasswordFields {...{password, setPassword, confirmation, setConfirmation}} />
      <button className="primary-action" type="submit" disabled={loading || !matches}>
        {loading ? 'Creating account…' : 'Create Account'}
      </button>
    </form>
  );
}

export function PersonalFields({dateOfBirth = '', gender = ''}: {dateOfBirth?: string; gender?: string}) {
  const today = new Date();
  const maxDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0,10);

  return (
      <div className="grid grid-cols-2 gap-3 max-[400px]:grid-cols-1">
        <label className="min-w-0">
          <span className="field-title">Date of birth<span aria-hidden="true">*</span></span>
          <span className="auth-field">
            <input name="date_of_birth" type="date" autoComplete="bday" max={maxDate} defaultValue={dateOfBirth} required />
          </span>
        </label>
        <label className="min-w-0">
          <span className="field-title">Gender<span aria-hidden="true">*</span></span>
          <span className="auth-field">
            <select name="gender" defaultValue={gender} autoComplete="sex" required>
              <option value="" disabled>Select gender</option>
              <option value="woman">Woman</option>
              <option value="man">Man</option>
              <option value="non_binary">Non-binary</option>
              <option value="other">Another gender</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </span>
        </label>
      </div>
  );
}

export function passwordChecks(password: string, confirmation: string) {
  const checks: [string, boolean][] = [
    ['At least 8 characters', password.length >= 8],
    ['One number', /[0-9]/.test(password)],
    ['One uppercase letter', /[A-Z]/.test(password)],
    ['One lowercase letter', /[a-z]/.test(password)],
    ['One special character', /[^A-Za-z0-9\s]/.test(password)],
    ['Passwords match', password !== '' && password === confirmation]
  ];
  return checks;
}

export function NewPasswordFields({password, setPassword, confirmation, setConfirmation}: {
  password: string;
  confirmation: string;
  setPassword: (value: string) => void;
  setConfirmation: (value: string) => void;
}) {
  const checks = passwordChecks(password, confirmation);
  return (
    <>
      <PasswordField value={password} onChange={setPassword} />
      <ul id="password-checks" aria-label="Password requirements" aria-live="polite" className="password-checks">
        {checks.map(([text, valid]) => (
          <li key={text} className={valid ? 'text-emerald-800' : 'text-slate-600'}>
            {valid ? <Check size={16} strokeWidth={3} className="rounded-full bg-emerald-700 p-0.5 text-white" aria-hidden="true" />
              : <Circle size={16} className="text-slate-400" aria-hidden="true" />}
            <span><span className="sr-only">{valid ? 'Met. ' : 'Required. '}</span>{text}</span>
          </li>
        ))}
      </ul>
      <PasswordField value={confirmation} onChange={setConfirmation} confirm />
    </>
  );
}
