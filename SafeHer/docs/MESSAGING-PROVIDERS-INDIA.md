# Emergency messaging providers for India — research (Phase 1)

Research to inform which transport to enable **later, with owner approval**. The
default today is the **simulated provider** (₹0, no real messages); the WhatsApp
Cloud adapter exists but is disabled. Nothing here activates a paid service.
Pricing moves often — **verify current rates with each provider before
enabling**; the figures below are order-of-magnitude only. The compliance rules
are the stable, important part.

## Options compared

| Provider | Channel | India cost (approx, verify) | Strengths | Limits / caveats |
|---|---|---|---|---|
| **Meta WhatsApp Business Cloud API** (direct) | WhatsApp | Meta-hosted free; per-message by category. **Utility** templates are cheapest and there is a free service-conversation tier | No BSP markup; our adapter already targets it; rich delivery/read receipts | Needs a Meta Business account, a verified business number, **pre-approved templates**, and recipient **opt-in**; business-initiated msgs must use a template |
| **MSG91** (India) | SMS + WhatsApp | Low per-SMS; WhatsApp at Meta rates + small markup | India-based, **DLT-integrated**, simple APIs, good for an SMS fallback | SMS needs DLT entity + template registration (below) |
| **Gupshup** (India) | WhatsApp (BSP) + SMS | Meta rates + BSP fee | Established WhatsApp BSP; template management | BSP onboarding; markup over direct Cloud API |
| **Twilio** | SMS + WhatsApp | Higher per-message; USD-billed | Global, reliable, strong SDKs | Pricier; India **SMS still needs DLT**; WhatsApp via Twilio senders |
| **AWS SNS** | SMS | Pay-as-you-go | Fits if already on AWS | India SMS needs DLT; no WhatsApp; limited receipts |
| **Simulated provider** (current default) | — | ₹0 | No real sends; drives the full pipeline in tests | Not a real channel (by design) |

## India compliance requirements (stable, must-do before real sends)

1. **SMS → DLT registration (TRAI TCCCPR 2018).** Any SMS from a business number
   in India must go through **DLT** (Distributed Ledger Technology): register as a
   Principal Entity on an operator DLT portal, register the **sender/header** and
   **content templates**, and classify traffic (transactional / service /
   promotional). Emergency alerts are service/transactional but still need a
   registered template. Promotional traffic is blocked to **DND**-registered
   numbers; genuine transactional/service messages are exempt — do not misuse it.
2. **WhatsApp → Business Platform policy.** Verified business, **opt-in** before
   messaging, and **pre-approved message templates** for business-initiated
   messages (an emergency "utility" template). Opening WhatsApp manually (our
   fallback) is the user's own message and needs no template.
3. **DPDP Act 2023 (India data protection).** Processing personal data (phone
   numbers, location) needs **consent**, purpose limitation and the ability to
   **withdraw**. SafeHer's design already fits: recipient-**confirmed** consent, a
   server-side phone digest (never the raw number in logs), revocation, and
   deletion cleanup.

## Recommendation
When (and only when) the owner approves real messaging:
- **Primary: Meta WhatsApp Cloud API direct** for an emergency **utility
  template** — lowest cost, best receipts, and the adapter is already written.
- **Optional SMS fallback via an India DLT-registered aggregator** (MSG91 or
  Gupshup) for recipients without WhatsApp. This needs a second adapter
  implementing the same provider contract (`sendTemplate` / `parseWebhook` /
  `verifyWebhook`) — the messaging layer is provider-agnostic, so adding it does
  not touch the core service.
- Keep **manual WhatsApp sharing** always available as the zero-cost, no-template
  path.
- Keep the **simulated provider** as the default for dev/CI — real sends stay
  gated by `MESSAGING_PROVIDER=whatsapp_cloud` + `WHATSAPP_ENABLED=true` +
  credentials, and practice mode can never send.

## Environment variables (names only — set by the owner, never committed)
As read by the code today:
`MESSAGING_PROVIDER` (`simulated` default | `whatsapp_cloud`), `WHATSAPP_ENABLED`,
`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`,
`WHATSAPP_GRAPH_VERSION`, `WHATSAPP_TEMPLATE_LANG`, `WHATSAPP_TIMEOUT_MS`,
`WHATSAPP_EMERGENCY_TEMPLATE`, `WHATSAPP_ARRIVAL_TEMPLATE`,
`MESSAGING_WEBHOOK_VERIFY_TOKEN`, `MESSAGING_MAX_RETRIES`. (An SMS fallback would
add that provider's key + DLT sender/template ids.)
