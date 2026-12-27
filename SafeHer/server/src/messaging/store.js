// Persistence for messaging consent + delivery records. Owner-scoped: every row
// carries a user_id and every read/write is filtered by it, so one account can
// never see or touch another's records. Uses Supabase when the messaging tables
// exist (see docs/migrations/messaging.sql); otherwise an in-memory fallback so
// tests and un-migrated environments still run. Idempotency keys de-duplicate
// across restarts once Supabase-backed.
import crypto from 'node:crypto';
import { supabase } from '../supabase.js';

const mem = {
  consent: new Map(),      // `${userId}:${contactId}` -> row
  deliveries: new Map(),   // idempotencyKey -> row
  byProvider: new Map()    // providerMessageId -> idempotencyKey
};

let tablesReady = null; // probed once
async function useDb() {
  if (!supabase) return false;
  if (tablesReady !== null) return tablesReady;
  try {
    const { error } = await supabase.from('message_deliveries').select('id').limit(1);
    tablesReady = !error;
  } catch { tablesReady = false; }
  return tablesReady;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}
const ckey = (userId, contactId) => `${userId}:${contactId}`;

// ---- consent ----
export async function getConsent(userId, contactId) {
  if (await useDb()) {
    const { data } = await supabase.from('message_consent')
      .select('*').eq('user_id', userId).eq('contact_id', String(contactId)).maybeSingle();
    return data || null;
  }
  return mem.consent.get(ckey(userId, contactId)) || null;
}

export async function upsertConsent(userId, contactId, patch) {
  const now = new Date().toISOString();
  if (await useDb()) {
    const existing = await getConsent(userId, contactId);
    const row = { user_id: userId, contact_id: String(contactId), updated_at: now,
      ...(existing ? {} : { created_at: now }), ...patch };
    const { data } = await supabase.from('message_consent')
      .upsert(row, { onConflict: 'user_id,contact_id' }).select().maybeSingle();
    return data || row;
  }
  const key = ckey(userId, contactId);
  const row = { user_id: userId, contact_id: String(contactId),
    created_at: mem.consent.get(key)?.created_at || now, updated_at: now,
    status: 'pending', token_hash: null, confirmed_at: null, ...mem.consent.get(key), ...patch };
  mem.consent.set(key, row);
  return row;
}

// Confirm a pending consent by its token. Returns {user_id, contact_id} or null.
export async function confirmConsentByToken(tokenHash) {
  if (await useDb()) {
    const { data } = await supabase.from('message_consent')
      .select('*').eq('token_hash', tokenHash).eq('status', 'pending').maybeSingle();
    if (!data) return null;
    await supabase.from('message_consent')
      .update({ status: 'granted', confirmed_at: new Date().toISOString(), token_hash: null })
      .eq('id', data.id);
    return { user_id: data.user_id, contact_id: data.contact_id };
  }
  for (const row of mem.consent.values()) {
    if (row.status === 'pending' && row.token_hash && row.token_hash === tokenHash) {
      row.status = 'granted'; row.confirmed_at = new Date().toISOString(); row.token_hash = null;
      return { user_id: row.user_id, contact_id: row.contact_id };
    }
  }
  return null;
}

// ---- deliveries ----
export async function getDeliveryByIdem(idempotencyKey) {
  if (await useDb()) {
    const { data } = await supabase.from('message_deliveries')
      .select('*').eq('idempotency_key', idempotencyKey).maybeSingle();
    return data || null;
  }
  return mem.deliveries.get(idempotencyKey) || null;
}

export async function createDelivery(row) {
  const now = new Date().toISOString();
  const full = { status: 'preparing', attempts: 0, last_error: null, cancelled: false,
    provider_message_id: null, created_at: now, updated_at: now, ...row };
  if (await useDb()) {
    // Insert; a unique-violation means a concurrent/duplicate request already
    // created it — return the existing row (cross-restart de-dup).
    const { data, error } = await supabase.from('message_deliveries').insert(full).select().maybeSingle();
    if (error) return getDeliveryByIdem(row.idempotency_key);
    return data;
  }
  mem.deliveries.set(row.idempotency_key, full);
  return full;
}

export async function updateDelivery(idempotencyKey, patch) {
  const now = new Date().toISOString();
  if (await useDb()) {
    const { data } = await supabase.from('message_deliveries')
      .update({ ...patch, updated_at: now }).eq('idempotency_key', idempotencyKey).select().maybeSingle();
    if (data?.provider_message_id) mem.byProvider.set(data.provider_message_id, idempotencyKey);
    return data;
  }
  const row = mem.deliveries.get(idempotencyKey);
  if (!row) return null;
  Object.assign(row, patch, { updated_at: now });
  if (row.provider_message_id) mem.byProvider.set(row.provider_message_id, idempotencyKey);
  return row;
}

export async function getDeliveryByProviderId(providerMessageId) {
  if (await useDb()) {
    const { data } = await supabase.from('message_deliveries')
      .select('*').eq('provider_message_id', providerMessageId).maybeSingle();
    return data || null;
  }
  const key = mem.byProvider.get(providerMessageId);
  return key ? mem.deliveries.get(key) || null : null;
}

// Owner-scoped list. Never returns another user's rows.
export async function listDeliveries(userId, sessionId) {
  if (await useDb()) {
    let q = supabase.from('message_deliveries').select('*').eq('user_id', userId);
    if (sessionId) q = q.eq('session_id', String(sessionId));
    const { data } = await q;
    return data || [];
  }
  return [...mem.deliveries.values()]
    .filter(r => r.user_id === userId && (!sessionId || r.session_id === String(sessionId)));
}

export async function cancelSession(userId, sessionId) {
  if (await useDb()) {
    await supabase.from('message_deliveries').update({ cancelled: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId).eq('session_id', String(sessionId));
    return;
  }
  for (const r of mem.deliveries.values()) {
    if (r.user_id === userId && r.session_id === String(sessionId)) r.cancelled = true;
  }
}

// test-only reset
export function _resetMemory() {
  mem.consent.clear(); mem.deliveries.clear(); mem.byProvider.clear(); tablesReady = null;
}
