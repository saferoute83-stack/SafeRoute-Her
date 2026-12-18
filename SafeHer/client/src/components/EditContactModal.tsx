import { FormDialog } from './FormDialog';
import React, { useState } from 'react';
import { api } from '../services/api';
import { TrustedContact } from '../types';

interface EditContactModalProps {
  contact: TrustedContact | null;   // the contact being edited; null hides the modal
  onClose: () => void;
  onSuccess: (contact: TrustedContact) => void;
}

// Edit an existing trusted contact (full name + phone + relationship). Mirrors
// AddContactModal but prefills the fields and calls PUT /api/contacts/:id.
export const EditContactModal: React.FC<EditContactModalProps> = ({ contact, onClose, onSuccess }) => {
  const [name, setName] = useState(contact?.name || '');
  const [phone, setPhone] = useState(contact?.phone || '');
  const [relationship, setRelationship] = useState(contact?.relationship || 'Contact');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Keep local fields in sync when a different contact is opened for editing.
  React.useEffect(() => {
    setName(contact?.name || '');
    setPhone(contact?.phone || '');
    setRelationship(contact?.relationship || 'Contact');
  }, [contact]);

  if (!contact) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setIsSubmitting(true);
    try {
      const updated = await api.updateContact(contact.id, { name: name.trim(), phone: phone.trim(), relationship });
      onSuccess(updated);
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to update contact');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialog titleId="EditContactModal-title" onClose={onClose}>
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
          <h2 id="EditContactModal-title" className="text-xl font-bold text-slate-900">Edit Trusted Contact</h2>
          <button aria-label="Close dialog" onClick={onClose} className="text-slate-600 hover:text-slate-600 text-2xl leading-none p-1">&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="EditContactModal-name" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">Full Name</label>
            <input id="EditContactModal-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label htmlFor="EditContactModal-phone" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">Phone Number</label>
            <input id="EditContactModal-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 font-mono"
            />
          </div>
          <div>
            <label htmlFor="EditContactModal-relationship" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">Relationship</label>
            <select id="EditContactModal-relationship"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-white"
            >
              <option value="Mother">Mother</option>
              <option value="Father">Father</option>
              <option value="Sister">Sister</option>
              <option value="Brother">Brother</option>
              <option value="Spouse / Partner">Spouse / Partner</option>
              <option value="Friend">Friend</option>
              <option value="Colleague">Colleague</option>
              <option value="Contact">Other</option>
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 transition shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </FormDialog>
  );
};
