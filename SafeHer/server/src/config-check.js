// Phase 7 — production configuration verification.
//
// A pure, testable check of the environment the server needs to run safely in
// production. It NEVER reads or logs secret VALUES — only whether each required
// variable is present — and it never throws, so a misconfiguration is surfaced
// loudly in the logs without taking the service down (the app still boots on
// its in-memory seed). Returns a structured report the startup code logs.
//
// Critical in production:
//   JWT_SECRET                 — without it, tokens are signed with a random
//                                per-boot secret, so every restart silently logs
//                                everyone out. Must be a stable, strong secret.
//   SUPABASE_URL               — persistence target; absent ⇒ in-memory only.
//   SUPABASE_SERVICE_ROLE_KEY  — the only key that can read/write behind RLS.
export function verifyProductionConfig(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  const checks = [];

  const present = (name) => typeof env[name] === 'string' && env[name].trim().length > 0;

  // JWT secret — the one that genuinely must be set in production.
  checks.push({
    name: 'JWT_SECRET',
    ok: present('JWT_SECRET'),
    severity: 'critical',
    hint: 'Set a stable strong secret; otherwise every restart invalidates all sessions.'
  });

  // Persistence. Missing Supabase is a WARNING, not fatal: the app runs on its
  // in-memory store, but production data would not survive a restart.
  checks.push({
    name: 'SUPABASE_URL',
    ok: present('SUPABASE_URL'),
    severity: 'warning',
    hint: 'Without Supabase the app runs in-memory only; data is lost on restart.'
  });
  checks.push({
    name: 'SUPABASE_SERVICE_ROLE_KEY',
    ok: present('SUPABASE_SERVICE_ROLE_KEY'),
    severity: 'warning',
    hint: 'The service-role key is required to read/write behind RLS; the anon key cannot.'
  });

  const missingCritical = checks.filter(c => !c.ok && c.severity === 'critical');
  const missingWarnings = checks.filter(c => !c.ok && c.severity === 'warning');

  return {
    isProd,
    // Outside production the checks are advisory, so the report is vacuously ok.
    ok: !isProd || missingCritical.length === 0,
    checks,
    missingCritical: missingCritical.map(c => c.name),
    missingWarnings: missingWarnings.map(c => c.name)
  };
}

// Log the report at startup. Only called for its side effects; returns the
// report so callers/tests can inspect it.
export function logConfigReport(report, logger = console) {
  if (!report.isProd) {
    logger.log('[SafeHer Config] Non-production environment — config checks are advisory only.');
    return report;
  }
  for (const c of report.checks) {
    if (c.ok) continue;
    const line = `[SafeHer Config] ${c.severity === 'critical' ? 'MISSING (critical)' : 'missing'}: ${c.name} — ${c.hint}`;
    if (c.severity === 'critical') logger.error(line);
    else logger.warn(line);
  }
  if (report.ok && report.missingWarnings.length === 0) {
    logger.log('[SafeHer Config] Production configuration verified — all required variables are set.');
  } else if (report.ok) {
    logger.warn('[SafeHer Config] Production running with reduced persistence (see warnings above).');
  } else {
    logger.error('[SafeHer Config] Production configuration INCOMPLETE — see critical items above.');
  }
  return report;
}
