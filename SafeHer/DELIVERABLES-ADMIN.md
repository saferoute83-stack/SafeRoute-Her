# Checkpoint 4 — Admin roles, Announcements & Notifications

## Roles (enforced on the backend)
Three roles: `user` (default) < `admin` < `super_admin`.
- **All new accounts are `user`.** Registration, Google sign-in and first-login
  provisioning hard-code the role server-side; a `role` field in a request body
  is ignored. Admin can never be self-granted.
- Authorization lives in the signed JWT and is checked by middleware — the UI
  only *hides* controls, it never *grants* access. `requireAdmin` allows
  `admin` + `super_admin`; `requireSuperAdmin` allows only `super_admin`.
- **Only a super admin can manage admins.** `PUT /api/admin/users/:id/role`
  promotes/demotes strictly between `user` and `admin`. It refuses to: assign or
  alter `super_admin` (seed-only, so the API can't escalate to the top role),
  change your own role, or touch an unknown user. Suspend/delete likewise refuse
  a `super_admin` target or your own account.

Demo accounts: `admin@safeher.org` (super_admin), `manager@safeher.org` (admin),
`priya@email.com` (user). Passwords via env or dev defaults.

## Announcements → Notifications (the only user-facing channel)
**Routine admin actions never notify users.** Creating or editing an
announcement produces a **draft** and notifies no one. Publishing is the *single*
action that fans out a notification to every user:
- `GET/POST/PUT/DELETE /api/admin/announcements` — manage (admin+).
- `POST /api/admin/announcements/:id/publish` — publish; fans out one
  notification per user and emits a `announcement_published` socket event.
  Idempotent: re-publishing notifies no one again.
- Users read via `GET /api/announcements` (published only) and
  `GET /api/notifications` (their own), with `POST /:id/read` and `read-all`.

Client: a notifications **bell** in the navbar shows the unread count and a panel
of published announcements; a socket event + 60 s poll keep it fresh. The Admin
link is shown only to admins/super admins; the admin screen is also role-gated,
and the API is the real gate.

## Honesty fixes in the admin surface
The old dashboard shipped fabricated data and wouldn't even authenticate:
- Admin calls now send the `Authorization: Bearer` token (previously none — they
  would have 403'd in production).
- Removed the hardcoded **"Route Safety Score 92%"**, the fake KPI fallbacks
  (`users.length || 4`, Active Trips "1", Facilities "14"), the fake Supabase
  project id, and the invented **"Google Maps Platform API latency: 12ms"** line
  (the app no longer uses Google Maps at all).
- KPIs now come from `GET /api/admin/metrics` (real counts; SOS filtered to 24 h).
- Audit entries are attributed to the **real acting admin** (from the JWT), not a
  hardcoded "Security Admin". System health reports only attestable values.

## Verification
- Server tests: **35/35 pass** (`node --test`) incl. 7 new admin tests (role
  helpers, role-change guards, draft-doesn't-notify, publish fan-out, idempotent
  re-publish, mark-read, published-only feed).
- Client builds clean (`tsc && vite build`).
- Live (curl) end-to-end confirmed: user→403 on admin API; draft = 0
  notifications; publish notified 5 users and the user then had 1 unread; plain
  admin can't change roles (403); super admin promoted a user; super_admin
  target/self-change rejected (403); invalid role rejected (400); audit shows the
  real admin name.
