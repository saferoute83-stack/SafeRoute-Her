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

// Only isolated tests can use memory. Never treat a storage failure as consent.
async function useDb() {
  if (supabase) return true;
  if (process.env.NODE_ENV === 'production') throw Error('Messaging storage unavailable');
  return false;
}

function checked({data,error}, required = false) {
  if (error || (required && !data)) throw Error('Messaging storage unavailable');
  return data;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}
const ckey = (userId, contactId) => `${userId}:${contactId}`;

// ---- consent ----
export async function getConsent(userId, contactId) {
  if (await useDb()) {
    const result = await supabase.from('message_consent')
      .select('*').eq('user_id', userId).eq('contact_id', String(contactId)).maybeSingle();
    return checked(result);
  }
  return mem.consent.get(ckey(userId, contactId)) || null;
}

export async function upsertConsent(userId, contactId, patch) {
  const now = new Date().toISOString();
  if (await useDb()) {
    const existing = await getConsent(userId, contactId);
    const row = { user_id: userId, contact_id: String(contactId), updated_at: now,
      ...(existing ? {} : { created_at: now }), ...patch };
    const result = await supabase.from('message_consent')
      .upsert(row, { onConflict: 'user_id,contact_id' }).select().maybeSingle();
    return checked(result,true);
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
    const now = new Date().toISOString();
    return checked(await supabase.from('message_consent')
      .update({status:'granted',confirmed_at:now,token_hash:null})
      .eq('token_hash',tokenHash).eq('status','pending').gt('expires_at',now)
      .select('user_id,contact_id').maybeSingle());
  }
  for (const row of mem.consent.values()) {
    if (row.status === 'pending' && row.token_hash && row.token_hash === tokenHash && Date.parse(row.expires_at) > Date.now()) {
      row.status = 'granted'; row.confirmed_at = new Date().toISOString(); row.token_hash = null;
      return { user_id: row.user_id, contact_id: row.contact_id };
    }
  }
  return null;
}

// ---- deliveries ----
export async function getDeliveryByIdem(idempotencyKey) {
  if (await useDb()) {
    const result = await supabase.from('message_deliveries')
      .select('*').eq('idempotency_key', idempotencyKey).maybeSingle();
    return checked(result);
  }
  return mem.deliveries.get(idempotencyKey) || null;
}

export async function createDelivery(row) {
  const now = new Date().toISOString();
  const full = { status: 'preparing', attempts: 0, last_error: null, cancelled: false,
    provider_message_id: null, created_at: now, updated_at: now, ...row };
  if (await useDb()) {
    // Insert; a unique-violation means a concurrent/duplicate request already
    // claimed it. Only the winner may initiate the handoff.
    const { data, error } = await supabase.from('message_deliveries').insert(full).select().maybeSingle();
    if (error?.code === '23505') return null;
    return checked({data,error},true);
  }
  if (mem.deliveries.has(row.idempotency_key)) return null;
  mem.deliveries.set(row.idempotency_key, full);
  return full;
}

export async function updateDelivery(idempotencyKey, patch, expected) {
  const now = new Date().toISOString();
  if (await useDb()) {
    let query = supabase.from('message_deliveries')
      .update({ ...patch, updated_at: now }).eq('idempotency_key', idempotencyKey);
    if (expected) query = query.eq('status',expected);
    return checked(await query.select().maybeSingle(), !expected);
  }
  const row = mem.deliveries.get(idempotencyKey);
  if (!row || (expected && expected !== row.status)) return null;
  Object.assign(row, patch, { updated_at: now });
  if (row.provider_message_id) mem.byProvider.set(row.provider_message_id, idempotencyKey);
  return row;
}

export async function getDeliveryByProviderId(providerMessageId) {
  if (await useDb()) {
    const result = await supabase.from('message_deliveries')
      .select('*').eq('provider_message_id', providerMessageId).maybeSingle();
    return checked(result);
  }
  const key = mem.byProvider.get(providerMessageId);
  return key ? mem.deliveries.get(key) || null : null;
}

// Owner-scoped list. Never returns another user's rows.
export async function listDeliveries(userId, sessionId) {
  if (await useDb()) {
    let q = supabase.from('message_deliveries').select('*').eq('user_id', userId);
    if (sessionId) q = q.eq('session_id', String(sessionId));
    return checked(await q,true);
  }
  return [...mem.deliveries.values()]
    .filter(r => r.user_id === userId && (!sessionId || r.session_id === String(sessionId)));
}

export async function cancelSession(userId, sessionId) {
  if (await useDb()) {
    checked(await supabase.from('message_deliveries').update({ cancelled: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId).eq('session_id', String(sessionId)));
    return;
  }
  for (const r of mem.deliveries.values()) {
    if (r.user_id === userId && r.session_id === String(sessionId)) r.cancelled = true;
  }
}

// Remove every messaging record (consent + deliveries) for one owner, for the
// account-deletion workflow. On Supabase the rows also cascade via the users FK;
// this is a defensive explicit delete there and the ONLY cleanup for the
// in-memory fallback, so a deleted account leaves no consent/digest or delivery
// record behind.
export async function purgeUser(userId) {
  if (!userId) return;
  if (await useDb()) {
    checked(await supabase.from('message_deliveries').delete().eq('user_id', userId));
    checked(await supabase.from('message_consent').delete().eq('user_id', userId));
    return;
  }
  for (const [k, r] of mem.consent) if (r.user_id === userId) mem.consent.delete(k);
  for (const [k, r] of mem.deliveries) {
    if (r.user_id === userId) {
      if (r.provider_message_id) mem.byProvider.delete(r.provider_message_id);
      mem.deliveries.delete(k);
    }
  }
}

// test-only reset
export function _resetMemory() {
  mem.consent.clear(); mem.deliveries.clear(); mem.byProvider.clear();
}
