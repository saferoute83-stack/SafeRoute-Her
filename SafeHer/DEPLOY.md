# Deploying SafeHer Route to Render

This guide takes you from the GitHub repo to a live HTTPS website, step by step.
No prior DevOps experience needed. Everything here is **free-tier friendly**.

> **What you are deploying:** ONE service. The Node/Express server serves both
> the API and the built React website from the same place, so there is only one
> thing to deploy. HTTPS is required — the app uses your phone's GPS, and
> browsers only allow location access over HTTPS. Render gives you HTTPS
> automatically.

---

## 0. Before you start

You need:
- A **GitHub account** with this repository (already done).
- A free **Render account** → https://render.com (sign up with GitHub).
- *(Optional but recommended)* a free **Supabase** project — so accounts and
  trusted contacts survive restarts. Without it the app still works, but data
  resets whenever the server restarts.
- *(Optional)* a **Google Cloud** project — only if you want "Sign in with
  Google". Email/password sign-in works without it.

---

## 1. (Optional) Set up Supabase for persistence

Skip this if you just want a quick demo. Do it if real users will sign up.

1. Go to https://supabase.com → **New project**. Pick a name and a strong
   database password. Wait ~2 minutes for it to finish.
2. In the project, open **SQL Editor → New query**.
3. Open `server/supabase_schema.sql` from this repo, copy **all** of it, paste
   it into the query box, and click **Run**. This creates every table.
4. Go to **Project Settings → API** and copy two values for later:
   - **Project URL** (looks like `https://abcd1234.supabase.co`) → this is `SUPABASE_URL`.
   - **`service_role` secret key** → this is `SUPABASE_SERVICE_ROLE_KEY`.

> ⚠️ The `service_role` key is a **secret**. Only ever paste it into Render's
> environment variables (Step 3). Never put it in the website code, never commit
> it to GitHub. The `users` table is locked so this key is the only way in.

---

## 2. (Optional) Set up Google Sign-In

Skip if you only want email/password.

1. Go to https://console.cloud.google.com → create/select a project.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
3. Application type: **Web application**.
4. Under **Authorized JavaScript origins**, add your live URL once you have it
   from Step 3 (e.g. `https://safeher.onrender.com`). You can add it now with a
   placeholder and edit it after Step 3 — it must match your real site exactly,
   including `https://` and no trailing slash.
5. Copy the **Client ID** (looks like `xxxx.apps.googleusercontent.com`) → this
   is `GOOGLE_CLIENT_ID`. (The client ID is not secret, but still set it as an
   env var so you can change it without editing code.)

---

## 3. Deploy to Render

The repo already includes a correct `Dockerfile`, so Render builds everything
for you — you mostly just set environment variables.

1. In Render, click **New + → Web Service**.
2. **Connect** your GitHub account and pick this repository.
3. Render detects the `Dockerfile` and sets **Runtime: Docker** automatically.
   Leave the build/start commands blank (the Dockerfile handles them).
4. Choose the **Free** instance type (fine to start).
5. Scroll to **Environment Variables** and add the ones in the table below
   (at minimum `JWT_SECRET`).
6. Click **Create Web Service**. The first build takes a few minutes. When it
   finishes you'll get a URL like `https://safeher.onrender.com` — that's your
   live site.

> **Note on the free tier:** a free Render service "sleeps" after inactivity and
> takes ~30s to wake on the next visit. That's normal. Upgrade the instance to
> keep it always-on.

### If Render does NOT detect Docker (Node runtime instead)
Set these manually:
- **Build Command:**
  `npm --prefix server install && npm --prefix client install && npm --prefix client run build`
- **Start Command:** `npm --prefix server start`

---

## 4. Environment variables (set these in Render)

| Variable | Required? | What it is | Example |
|---|---|---|---|
| `JWT_SECRET` | **Yes** | Long random string used to sign login tokens. Generate one and keep it secret. | a 40+ char random string |
| `CORS_ORIGINS` | Recommended | Comma-separated list of allowed site origins. Set it to your Render URL (and your custom domain). | `https://safeher.onrender.com` |
| `NODE_ENV` | Recommended | Set to `production`. | `production` |
| `GOOGLE_CLIENT_ID` | Optional | Enables "Sign in with Google" (Step 2). | `xxxx.apps.googleusercontent.com` |
| `SUPABASE_URL` | Optional | Your Supabase project URL (Step 1). Enables persistence. | `https://abcd1234.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Supabase service-role **secret** (Step 1). Needed with `SUPABASE_URL`. | *(secret)* |
| `JWT_TTL` | Optional | How long a login lasts. Default `2h`. | `7d` |
| `DEMO_USER_PASSWORD` / `DEMO_ADMIN_PASSWORD` / `DEMO_MANAGER_PASSWORD` | Optional | Override the seeded demo-account passwords. | *(your choice)* |

> You do **not** set `PORT` — Render provides it and the server reads it
> automatically.
>
> **Secrets rule:** only `JWT_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` are truly
> secret. Set them in Render only. Never commit a real `.env` (the repo's
> `.gitignore` already blocks `.env` files). See `server/.env.example` for the
> full list with comments.

After adding or changing env vars, click **Manual Deploy → Deploy latest commit**
(or just save — Render redeploys).

---

## 5. Point CORS / Google at your real URL

Once you know your live URL (e.g. `https://safeher.onrender.com`):
1. Set `CORS_ORIGINS` to it in Render (Step 4) and redeploy.
2. If you set up Google Sign-In, add that exact URL to **Authorized JavaScript
   origins** in Google Cloud (Step 2). Without this, the Google button fails.

### Custom domain
In Render → your service → **Settings → Custom Domains**, add your domain and
follow the DNS instructions. Then add the custom domain to `CORS_ORIGINS` and to
Google's authorized origins too.

---

## 6. (Optional) Android app

The website and the Android app share one React build. For a packaged Android
app, point it at your deployed backend at **build time** (a bundled app can't use
the website's relative `/api`):

```bash
VITE_API_BASE=https://safeher.onrender.com/api \
VITE_SOCKET_URL=https://safeher.onrender.com \
  npm --prefix client run build
npm --prefix mobile run prepare:www   # then add:android / open in Android Studio
```

`VITE_*` values are **not secret** (they ship in the app). Never put secrets in them.

---

## 7. What survives a restart / redeploy?

- **With Supabase configured:** user accounts (incl. passwords), trusted
  contacts, announcements and notifications are loaded from Supabase on startup,
  so they persist across restarts and redeploys.
- **Without Supabase:** the app runs on an in-memory store — great for a demo,
  but everything (including newly registered users) resets when the server
  restarts. Add Supabase before inviting real users.

---

## 8. Safety & honesty (please keep this accurate)

SafeHer helps a user **share their own live location** with trusted contacts and
reach emergency support quickly. Be clear with your users that:

- **SafeHer does not automatically contact the police** and does not send any
  messages on its own.
- Sharing works by opening **WhatsApp** with a prepared message and a live link —
  **the user must press Send themselves.** A contact is only marked "Shared"
  after the user confirms they sent it.
- **SafeHer is not a replacement for official emergency services.** In a real
  emergency, call your local emergency number (112 in India).

Do not advertise automatic alerting, SMS dispatch, or police notification unless
you actually build and pay for those services (and then say so truthfully).

---

## 9. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Google button missing | `GOOGLE_CLIENT_ID` not set, or your URL isn't in Google's Authorized JavaScript origins. |
| Login/API calls blocked in the browser console (CORS) | Add your exact site URL to `CORS_ORIGINS` and redeploy. |
| "Location permission denied" | The site must be HTTPS (Render is) and the user must allow location in the browser. |
| Accounts disappear after a redeploy | Supabase isn't configured — set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`. |
| First request after idle is slow | Free Render instance was asleep; upgrade to keep it warm. |
| Build fails | Check the Render build logs. Ensure you didn't set a custom build command that conflicts with the Dockerfile. |
| CI passes but no deploy is triggered (every release is manual) | Compare the main SHA, required checks and Render Events before retrying. See [`docs/RENDER-AUTODEPLOY.md`](docs/RENDER-AUTODEPLOY.md) for the full diagnosis, the single-trigger decision, owner steps, verification and rollback. |
| Email (verify/reset) never arrives on Render | Render's free tier blocks outbound SMTP ports (25/465/587). Use an HTTPS email API instead — configure one provider key, a verified sender and the HTTPS origin. See [`docs/EMAIL-PROVIDERS.md`](docs/EMAIL-PROVIDERS.md). |
