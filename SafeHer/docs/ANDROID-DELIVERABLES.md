# SafeHer Route — Android deliverables & Play Store readiness

Final report for the Android work on branch `claude/android-apk`
(based on `main` @ `f03e4a6`). Companion docs: `ANDROID-AUDIT.md` (per-phase
audit), `ANDROID-RELEASE.md` (signing/AAB), `ANDROID-INTEGRATION-FOR-CODEX.md`
(backend/Console items), `assetlinks.json` (deep-link file for Codex to host).

> **Architecture:** the Android app is the **same** React build as the website,
> inside a Capacitor 6 WebView. Native capability is added through small,
> feature-detected bridges injected only into the packaged app; the website never
> ships them, so web behaviour is unchanged. `mobile/android` and `mobile/www` are
> generated and git-ignored.

## 1. Evidence-based completion: ~80%

Counts what is implemented **and** verified by code/build here. The remaining ~20%
is work that genuinely needs a physical device or owner-only credentials (release
signing, Google Cloud Console, FCM) and cannot be finished in a build container.

| Phase | Scope | State | Verified by |
|---|---|---|---|
| 1 | Native shell (icon, splash, back button, keyboard, status bar) | ✅ Done | `[build]` APK |
| 3 | Background / locked-screen location (foreground service) wired into live share | ✅ Done | `[build]` APK, merged manifest |
| 6 | Local notifications (arrival + check-in reminders) | ✅ Done | `[build]` APK |
| 7 | Security hardening (drop RECEIVE_BOOT_COMPLETED, allowBackup=false, HTTPS-only) | ✅ Done | `[build]` aapt |
| 2 | Native Google Sign-In + email login + email deep links | ✅ App side done; needs Console + assetlinks | `[build]` APK + dex |
| 4 | Maps / search / 3 routes / modes / turn-by-turn / reroute / voice / arrival | ✅ Present + honest | `[code]`/`[build]` unit tests |
| 5 | SOS (SMS honesty, per-contact status, practice isolation, dedupe) | ✅ Honest | `[code]`/`[build]` |
| 8 | Release prep (tests, debug APK, signed-AAB pipeline, this checklist) | ✅ Done (signing pipeline proven) | `[build]` |
| — | Push notifications (FCM) | ⬅ Codex backend | n/a |
| — | Physical-device testing | ❌ No device in container | n/a |

## 2. Completed feature list (implemented + build/code verified)

- One codebase for web + Android; branded adaptive icon + splash; Android back
  button, status bar, keyboard insets, safe-area handling.
- Background/locked-screen location during an active journey/share via a foreground
  service + persistent notification; stops the instant sharing ends; funnels into
  the existing share pipeline (no backend change).
- OS local notifications for arrival and check-in reminders (fire while
  backgrounded/locked); permission primed at startup.
- Security: only justified permissions (RECEIVE_BOOT_COMPLETED stripped),
  `allowBackup=false`, `usesCleartextTraffic=false`, WebView at secure defaults.
- Native Google Sign-In (WebView-safe) posting to the existing `/api/auth/google`;
  web keeps Google Identity Services.
- Email reset/verify/confirm links open in-app via Android App Links.
- Maps, place search, 3 route options, car/two-wheeler/walk, turn-by-turn,
  reroute, voice guidance, arrival — with honest mode handling (never relabels
  driving as walking).
- SOS: direct-from-SIM SMS with honest per-contact status (never "Delivered"
  without a receipt), isolated practice mode, duplicate-send prevention.
- Tests: **126/126** pass (client 18, server 108). Debug APK and signed-release
  AAB pipeline both build-verified.

## 3. Remaining issues / blockers

| Item | Why it's blocked | Owner |
|---|---|---|
| Signed release AAB upload | Needs your upload keystore (never committed) | You — `ANDROID-RELEASE.md` |
| Google Sign-In on device | Needs an Android OAuth client (pkg + signing SHA-1) in Google Cloud Console | You |
| Deep links verify on device | Needs `/.well-known/assetlinks.json` served on the backend | Codex — file provided |
| Push notifications (FCM) | Needs an FCM project + a backend device-token endpoint | Codex |
| At-rest token encryption | Needs a secure-storage plugin + async refactor of shared `api.ts` | Coordinate w/ Codex |
| Physical-device testing | No device/emulator in the build container | You / device lab |

## 4. Test results (actual counts, this run)

- Client (`npm --prefix client test`): **18 passed, 0 failed**.
- Server (`npm --prefix server test`): **108 passed, 0 failed**.
- Total: **126 passed, 0 failed.** All **simulated/unit** tests (Node test runner).
  No emulator or device tests were run — none are claimed.

## 5. Physical-device testing results

**None performed.** This build container has no emulator or physical device, so no
`[device]` result is claimed anywhere. The device matrix still to run (Phase 8):
Android versions & screen sizes, GPS on/off, permissions granted/denied,
online/offline, screen-lock during an active share, against the production API.

## 6. Backend changes required (for Codex)

1. **Host `assetlinks.json`** at `https://safeher-route.onrender.com/.well-known/assetlinks.json`
   (file + fingerprint guidance in `docs/assetlinks.json` / `ANDROID-INTEGRATION-FOR-CODEX.md`).
2. **Push/FCM (optional):** FCM project + endpoint to register device tokens and send
   messages, if push is in scope.
3. Nothing else. Google Sign-In, background location and SOS reuse existing APIs
   unchanged.

## 7. GitHub branch & commits

Branch `claude/android-apk` (off `main` @ `f03e4a6`). Not merged to `main`; no Play
upload — awaiting your approval.

```
e59be88 docs(android): mark the dead "Delivered" state as removed in the Phase 5 audit
2e60ae7 fix(sos): remove the unreachable "Delivered" status (honesty hardening)
b7c2458 docs(android): Phase 5 — SOS audit (honest; one latent risk flagged)
2888bf4 docs(android): Phase 4 — maps & navigation audit (no code change needed)
adc0195 feat(android): Phase 2 — email deep links (App Links) open in-app
b59f355 feat(android): Phase 2 — native Google Sign-In (no backend change)
bba5b2d feat(android): Phase 7 — security hardening (permissions, backup, HTTPS-only)
b97fb95 feat(android): Phase 6 — local notifications (arrival + check-in reminders)
79f1cac feat(android): wire background location into live sharing (Phase 3 end-to-end)
659afe0 feat(android): Phase 3 — background/locked-screen location (foreground service)
131640b feat(android): Phase 1 — native shell (icon, splash, back button, keyboard, status bar)
9a079cd docs(android): Android audit report + phased plan
```

## 8. Google Play Store readiness checklist

### Build / signing
- [x] Release build pipeline (`./gradlew bundleRelease`) produces a signed AAB
- [ ] Real upload keystore created & backed up (you)
- [ ] `versionCode` bumped per upload
- [ ] Play App Signing enrolled; Play's SHA-256 added to Google Sign-In + assetlinks

### Store listing
- [ ] App name, short & full description
- [ ] Feature graphic (1024×500) + phone screenshots (≥2)
- [ ] App icon 512×512 (adaptive icon already in the app)
- [ ] Category, contact email, external privacy-policy URL

### Policy / data safety (SafeHer is permission-heavy — expect review)
- [ ] **Background location** declaration + demo video (Play scrutinises this):
      used only during an active journey/live-share the user starts; foreground
      service + persistent notification; stops on end.
- [ ] **SMS (`SEND_SMS`)** declaration: core, user-initiated emergency function;
      Play restricts SMS permissions and may require the Permissions Declaration
      Form or a policy exception.
- [ ] Data safety form: location (shared with chosen contacts via a link),
      account email/profile; in transit over HTTPS; user can delete account/data.
- [ ] Foreground-service-type (`location`) declaration (targetSdk 34).
- [ ] Prominent-disclosure consent screen before first background-location use.

### Honesty / safety (standing product rules)
- [x] No "Delivered" claim without a real receipt
- [x] Driving directions never presented as verified walking directions
- [x] Practice mode never sends real messages; tests never send real messages
- [x] App states it is not a replacement for official emergency services

### Pre-launch
- [ ] Internal testing track install on real devices (device matrix in §5)
- [ ] Play Console pre-launch report reviewed
- [ ] Production backend reachable from the packaged app

Legend: [x] done/verified here · [ ] remaining (mostly owner/device/Console).
