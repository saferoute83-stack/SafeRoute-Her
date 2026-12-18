// Phase 7 — production configuration verification tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyProductionConfig } from '../src/config-check.js';

test('config: non-production is advisory (ok regardless of missing vars)', () => {
  const r = verifyProductionConfig({ NODE_ENV: 'development' });
  assert.equal(r.isProd, false);
  assert.equal(r.ok, true);
});

test('config: production without JWT_SECRET is reported as incomplete (critical)', () => {
  const r = verifyProductionConfig({ NODE_ENV: 'production' });
  assert.equal(r.isProd, true);
  assert.equal(r.ok, false, 'missing JWT_SECRET fails the critical check');
  assert.ok(r.missingCritical.includes('JWT_SECRET'));
});

test('config: production with JWT_SECRET but no Supabase is ok with warnings', () => {
  const r = verifyProductionConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) });
  assert.equal(r.ok, true, 'critical satisfied');
  assert.deepEqual(r.missingWarnings.sort(), ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_URL']);
});

test('config: fully configured production reports no missing vars and never exposes values', () => {
  const env = { NODE_ENV: 'production', JWT_SECRET: 'secret-value', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srk' };
  const r = verifyProductionConfig(env);
  assert.equal(r.ok, true);
  assert.equal(r.missingWarnings.length, 0);
  // The report carries only names + booleans, never the secret values.
  assert.equal(JSON.stringify(r).includes('secret-value'), false, 'secret values are never in the report');
});
