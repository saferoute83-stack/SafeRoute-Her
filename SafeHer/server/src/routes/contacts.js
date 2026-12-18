import { Router } from 'express';
import { db, MAX_TRUSTED_CONTACTS } from '../supabase.js';

const router = Router();

// All routes below run behind the `authenticate` middleware (see index.js), so
// req.user.sub is always the logged-in owner. Every query is scoped to that id,
// so one user can never read or change another user's contacts.

// Basic phone sanity check — digits, spaces, +, -, (, ) only; 7-20 chars.
function isValidPhone(phone) {
  const cleaned = String(phone || '').trim();
  if (!/^[0-9+\-()\s]{7,20}$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

// GET all trusted contacts for the logged-in user
router.get('/', async (req, res) => {
  try {
    const contacts = await db.getContacts(req.user.sub);
    res.json({ success: true, max: MAX_TRUSTED_CONTACTS, contacts });
  } catch (err) {
    res.status(503).json({ success: false, error: 'Trusted contacts are unavailable. Please try again.' });
  }
});

// ADD a new trusted contact (name + phone required; max 5 enforced in db)
router.post('/', async (req, res) => {
  try {
    const { name, phone, relationship } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ success: false, error: 'A valid phone number is required.' });
    }
    const newContact = await db.addContact(req.user.sub, {
      name: String(name).trim(),
      phone: String(phone).trim(),
      relationship: relationship || 'Contact'
    });
    res.status(201).json({ success: true, contact: newContact });
  } catch (err) {
    // The 5-contact limit is a client error (409), not a server fault.
    if (err.code === 'CONTACT_LIMIT') {
      return res.status(409).json({ success: false, error: err.message });
    }
    res.status(503).json({ success: false, error: 'Trusted contacts are unavailable. Please try again.' });
  }
});

// EDIT an existing trusted contact
router.put('/:id', async (req, res) => {
  try {
    const { name, phone, relationship } = req.body;
    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Full name cannot be empty.' });
    }
    if (phone !== undefined && !isValidPhone(phone)) {
      return res.status(400).json({ success: false, error: 'A valid phone number is required.' });
    }
    const updated = await db.updateContact(req.user.sub, req.params.id, {
      ...(name !== undefined ? { name: String(name).trim() } : {}),
      ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
      ...(relationship !== undefined ? { relationship } : {})
    });
    res.json({ success: true, contact: updated });
  } catch (err) {
    if (err.code === 'NOT_FOUND') {
      return res.status(404).json({ success: false, error: err.message });
    }
    res.status(503).json({ success: false, error: 'Trusted contacts are unavailable. Please try again.' });
  }
});

// DELETE a trusted contact
router.delete('/:id', async (req, res) => {
  try {
    await db.deleteContact(req.user.sub, req.params.id);
    res.json({ success: true, message: 'Contact deleted.' });
  } catch (err) {
    if (err.code === 'NOT_FOUND') {
      return res.status(404).json({ success: false, error: err.message });
    }
    res.status(503).json({ success: false, error: 'Trusted contacts are unavailable. Please try again.' });
  }
});

export default router;
