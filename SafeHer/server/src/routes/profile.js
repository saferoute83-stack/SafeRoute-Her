import { Router } from 'express';
import { db } from '../supabase.js';

const router = Router();

// GET user profile
router.get('/', async (req, res) => {
  try {
    const profile = await db.getProfile(req.user.sub);
    res.json({ success: true, profile });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// UPDATE user profile
router.put('/', async (req, res) => {
  try {
    const updated = await db.updateProfile(req.user.sub, req.body);
    res.json({ success: true, profile: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
