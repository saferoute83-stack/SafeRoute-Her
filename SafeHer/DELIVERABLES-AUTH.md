# Checkpoint 1 — Authentication (Google Sign-In + email/password)

## What changed

- **Phone/email OTP removed entirely.** The 6-digit email-token flow
  (`/send-token`, `/verify-token`), the Resend/SMTP email module, and all
  related UI are gone. `nodemailer` was dropped from the server dependencies.
- **Sign in / Create account with email + password**, plus **Sign in with
  Google** (Google Identity Services, verified server-side).
- **New registrations always get the `user` role.** The server hard-codes it;
  a `role` field in the request body is ignored. Admin is never self-granted.
- **One canonical front-end.** The Node server now serves the **React build**
  (`client/dist`) at `/` — the same bundle Android ships via Capacitor. The old
  standalone static app (`index.html`, `css/`, `js/`) was removed. Web and
  Android now run identical code.
- **Secrets hygiene.** Added `server/.env.example`; the repo `.gitignore`
  already ignores `.env`/`.env.*` (verified no `.env` is tracked). No real keys
  are committed.

## New / changed endpoints

| Method | Path | Auth | Purpose |
|-------|------|------|---------|
| GET  | `/api/auth/config` | public | `{ googleEnabled, googleClientId }` — the client renders the Google button only when enabled. |
| POST | `/api/auth/google` | public | Verify a Google ID token, provision/login, return our JWT. |
| POST | `/api/auth/register` | public | Email + password sign-up (role forced to `user`). |
| POST | `/api/auth/login` | public | Email + password sign-in. |
| POST | `/api/auth/forgot-password` | public | Uniform response; never reveals whether an account exists. |
| POST | `/api/auth/delete-account` | JWT | Deletes only the caller's own account. |

Removed: `/send-token`, `/verify-token`, `/email-status`, `/resend-status`,
`/set-smtp-credentials`, `/set-resend-key`.

## How Google sign-in is verified (secure by default)

1. The browser gets a signed Google **ID token** via Google Identity Services.
2. The server sends it to Google's `oauth2.googleapis.com/tokeninfo`, which
   validates the signature and expiry.
3. The server additionally checks the **audience** (`aud`) equals your
   `GOOGLE_CLIENT_ID`, the **issuer** is Google, the token is unexpired, and the
   **email is verified** — so a token minted for any other app is rejected.
4. Only then is a SafeHer JWT issued.

Sign in with Google is **offered only when `GOOGLE_CLIENT_ID` is set**; otherwise
the login screen simply shows email + password.

## Configuration (what you provide, in `server/.env`)

Copy `server/.env.example` to `server/.env` and fill in:

- `GOOGLE_CLIENT_ID` — OAuth 2.0 **Web** client ID from Google Cloud Console →
  APIs & Services → Credentials → Create OAuth client ID → Web application.
  Add your site origin (e.g. `http://localhost:5000`) to **Authorized
  JavaScript origins**. This value is **not secret** (it ships to the browser).
- `JWT_SECRET` — a long random string (used to sign login tokens).
- `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` — optional, for persistence
  (Checkpoint 5). The service-role key **is** secret; keep it only in `.env`.

## Tests (all green)

- **Server unit tests:** `cd server && node --test` → **17/17 pass**
  (9 sharing + 8 new auth: role enforcement, duplicate-email, password check,
  Google provisioning/linking, token audience-mismatch rejection, valid-token
  normalization).
- **Live API smoke test:** register → `user` role + JWT; `role:admin` in body
  ignored; login 200 / bad-password 401; Google-without-config 401; admin route
  401 (no token) / 200 (admin) / 403 (user).
- **Playwright UI (against the backend-served React build at `:5000`):**
  **12/12 pass** — login, SOS two-box screen, trusted contacts, individual
  share → session → WhatsApp `/t/` link → standalone tracker → Stop Sharing.

## Known follow-ups (not this checkpoint)

- `client/index.html` still loads Google Maps with a hardcoded browser key. A
  Maps **browser** key is designed to be public (restrict it by HTTP referrer),
  but it will be removed when **Checkpoint 2** switches the maps to the free
  OpenStreetMap stack.
- The Selenium/Appium E2E suites target the retired static UI and need rewriting
  for the React app (tracked for a later cleanup).
