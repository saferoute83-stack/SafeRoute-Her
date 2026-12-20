import { Router } from 'express';
import { db } from '../supabase.js';

const router = Router();

async function handleProfile(req, res) {
  res.set('Cache-Control', 'private, no-store');
  const saving = req.method === 'PUT';
  try {
    if (saving && req.body?.phone !== undefined && (typeof req.body.phone !== 'string' ||
        !/^\+?\d{8,15}$/.test(req.body.phone.replace(/[\s().-]/g,'')))) {
      return res.status(400).json({success:false,error:'Enter a mobile number with 8 to 15 digits.'});
    }
    const profile = saving
      ? await db.updateProfile(req.user.sub, req.body)
      : await db.getProfile(req.user.sub);
    if (!profile) {
      return res.status(401).json({ success: false, error: 'Please sign in again.' });
    }
    res.json({ success: true, profile });
  } catch (err) {
    // Database messages can contain personal information. Log only the code.
    console.warn('[Profile]', req.method, err.code || 'unavailable');
    res.status(503).json({
      success: false,
      error: `Could not ${saving ? 'save' : 'load'} your profile. Please try again.`
    });
  }
}

router.get('/', handleProfile);
router.put('/', handleProfile);

export default router;
