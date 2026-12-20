// Backend password policy — enforced server-side so it holds for every client
// (web, Android, API), independent of any frontend check.
//
// Requirements: at least 8 characters, and at least one uppercase letter, one
// lowercase letter, one number, and one special character.

export const PASSWORD_RULES = {
  minLength: 8,
  upper: /[A-Z]/,
  lower: /[a-z]/,
  number: /[0-9]/,
  // Anything that is not a letter, digit or whitespace counts as "special".
  special: /[^A-Za-z0-9\s]/
};

// Human-readable summary (shown to clients so the UI can mirror the rule).
export const PASSWORD_POLICY_TEXT =
  'Password must be at least 8 characters and include an uppercase letter, a ' +
  'lowercase letter, a number and a special character.';

// Validate a password against the policy. Returns { ok, error }.
export function validatePasswordStrength(password) {
  const pw = typeof password === 'string' ? password : '';
  if (Buffer.byteLength(pw, 'utf8') > 72) return { ok:false, error: 'Password must fit within 72 UTF-8 bytes.' };
  if (pw.length < PASSWORD_RULES.minLength) {
    return { ok: false, error: `Password must be at least ${PASSWORD_RULES.minLength} characters.` };
  }
  if (!PASSWORD_RULES.upper.test(pw)) return { ok: false, error: 'Password must include an uppercase letter.' };
  if (!PASSWORD_RULES.lower.test(pw)) return { ok: false, error: 'Password must include a lowercase letter.' };
  if (!PASSWORD_RULES.number.test(pw)) return { ok: false, error: 'Password must include a number.' };
  if (!PASSWORD_RULES.special.test(pw)) return { ok: false, error: 'Password must include a special character.' };
  return { ok: true };
}

// Optional confirm-password match check (frontend also checks this, but the
// backend verifies it when a confirmation is supplied). Returns { ok, error }.
export function passwordsMatch(password, confirmation) {
  if (confirmation == null) return { ok: true }; // no confirmation supplied → nothing to check
  if (password !== confirmation) return { ok: false, error: 'Passwords do not match.' };
  return { ok: true };
}
