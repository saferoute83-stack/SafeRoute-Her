// Canonical message statuses for emergency/arrival messaging.
//
// HONESTY RULE: only ever set a status for which there is actual evidence.
//   - Opening WhatsApp is NOT proof of delivery.
//   - A tracking-link receipt is NOT proof of WhatsApp delivery (they are
//     independent signals and are tracked as separate states).
//   - "provider_accepted" means the official API accepted the message for
//     delivery — still not delivery. Only a provider delivery/read receipt
//     proves delivery/read.
//
// These mirror the client's manual-flow states (DeliveryStatus.tsx) and ADD the
// provider-backed states the official WhatsApp Business Cloud API can prove.
export const STATUS = Object.freeze({
  NOT_SENT: 'not_sent',
  PREPARING: 'preparing',
  READY: 'ready',                          // ready to share
  WHATSAPP_OPENED: 'whatsapp_opened',      // manual flow: user confirmed WhatsApp opened
  SENDING_UNCONFIRMED: 'sending_unconfirmed',
  SENT_BY_USER: 'sent_by_user',            // manual flow: user says they pressed send; delivery unknown
  PROVIDER_ACCEPTED: 'provider_accepted',  // official API accepted the message (NOT delivered yet)
  DELIVERED: 'delivered',                  // provider delivery receipt
  READ: 'read',                            // provider read receipt
  FAILED: 'failed',
  DELIVERY_UNKNOWN: 'delivery_unknown',
  RECEIPT_CONFIRMED_LINK: 'receipt_confirmed_link' // recipient confirmed via the tracking link
});

// What kind of evidence backs each status — so no layer can over-claim.
export const EVIDENCE = Object.freeze({
  [STATUS.NOT_SENT]: 'none',
  [STATUS.PREPARING]: 'local',
  [STATUS.READY]: 'local',
  [STATUS.WHATSAPP_OPENED]: 'user-asserted',
  [STATUS.SENDING_UNCONFIRMED]: 'user-asserted',
  [STATUS.SENT_BY_USER]: 'user-asserted',
  [STATUS.PROVIDER_ACCEPTED]: 'provider-accepted',
  [STATUS.DELIVERED]: 'provider-receipt',
  [STATUS.READ]: 'provider-receipt',
  [STATUS.FAILED]: 'provider-or-user',
  [STATUS.DELIVERY_UNKNOWN]: 'none',
  [STATUS.RECEIPT_CONFIRMED_LINK]: 'tracking-link'
});

// Progress rank so an out-of-order webhook can never downgrade a status
// (a late "accepted" must not overwrite a "read"). FAILED is terminal-ish but
// can be superseded by a real later receipt, so it ranks below delivered.
const RANK = {
  [STATUS.NOT_SENT]: 0,
  [STATUS.PREPARING]: 1,
  [STATUS.READY]: 2,
  [STATUS.WHATSAPP_OPENED]: 3,
  [STATUS.SENDING_UNCONFIRMED]: 3,
  [STATUS.FAILED]: 4,
  [STATUS.SENT_BY_USER]: 5,
  [STATUS.PROVIDER_ACCEPTED]: 6,
  [STATUS.DELIVERED]: 7,
  [STATUS.READ]: 8,
  // Independent signal — not on the WhatsApp delivery ladder.
  [STATUS.DELIVERY_UNKNOWN]: 5,
  [STATUS.RECEIPT_CONFIRMED_LINK]: 6
};

export function rankOf(status) {
  return Number.isFinite(RANK[status]) ? RANK[status] : -1;
}

// True when `next` is a forward move from `current` (never regress a proven
// state). Provider receipts (delivered/read) always win over accepted.
export function isForward(current, next) {
  if (!current) return true;
  return rankOf(next) > rankOf(current);
}

// Map a WhatsApp Cloud API message-status string to our canonical status.
// NOTE: WhatsApp's own "sent" means "accepted by the platform", NOT delivered.
export function fromWhatsAppStatus(s) {
  switch (String(s || '').toLowerCase()) {
    case 'sent': return STATUS.PROVIDER_ACCEPTED;
    case 'delivered': return STATUS.DELIVERED;
    case 'read': return STATUS.READ;
    case 'failed': return STATUS.FAILED;
    case 'deleted': return STATUS.FAILED;
    default: return null; // unknown events are ignored, never guessed
  }
}

export function isValidStatus(s) {
  return Object.values(STATUS).includes(s);
}
