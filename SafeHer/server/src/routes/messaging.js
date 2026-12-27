// Only expose capabilities. The simulated adapter is for isolated tests.
// Do not expose in-memory session state or accept browser-supplied recipients.
// Before enabling, bind each request to a persisted owner, contact and consent.
import { Router } from 'express';

const router = Router();
router.get('/config', (_req, res) => res.json({
  success: true, provider: 'disabled', realMessagingEnabled: false,
  manualFallbackAlwaysAvailable: true, consentRequired: true
}));
router.use((_req, res) => res.status(404).json({
  success: false, sent: false, error: 'Automatic messaging is disabled.'
}));
export default router;
