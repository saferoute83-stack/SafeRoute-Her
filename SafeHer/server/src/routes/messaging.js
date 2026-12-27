// This release exposes capabilities only. Exercise the adapter using isolated
// tests until verified recipient delivery and live session binding are approved.
import { Router } from 'express';
const router = Router();
router.get('/config', (_req,res) => res.json({
  success:true, provider:'disabled', realMessagingEnabled:false,
  manualFallbackAlwaysAvailable:true, consentRequired:true
}));
router.use((_req, res) => res.status(404).json({
  success:false, sent:false, error:'Automatic messaging is disabled.'
}));
export default router;
