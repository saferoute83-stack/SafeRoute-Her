import { Router } from 'express';
import { db } from '../supabase.js';

const router = Router();

// GET all trusted contacts
router.get('/', async (req, res) => {
  try {
    const contacts = await db.getContacts(req.user.sub);
    res.json({ success: true, contacts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ADD a new trusted contact
router.post('/', async (req, res) => {
  try {
    const { name, phone, relationship } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ success: false, error: 'Name and phone are required.' });
    }
    const newContact = await db.addContact(req.user.sub, { name, phone, relationship: relationship || 'Family' });
    res.status(201).json({ success: true, contact: newContact });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE a trusted contact
router.delete('/:id', async (req, res) => {
  try {
    await db.deleteContact(req.user.sub, req.params.id);
    res.json({ success: true, message: 'Contact deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
