import React, { useState } from 'react';
import { TrustedContact } from '../types';
import { api } from '../services/api';
import { EditContactModal } from '../components/EditContactModal';

interface ContactsScreenProps {
  contacts: TrustedContact[];
  contactStatus: 'loading' | 'ready' | 'error';
  onOpenAddContactModal: () => void;
  onRefreshContacts: () => void;
  showToast: (msg: string) => void;
}

const MAX_CONTACTS = 5;

// Standalone Trusted Contacts management screen (design Board, screen 6).
// Add / edit / delete up to five contacts. Sharing itself happens from the SOS
// screen — this screen only manages who is in the circle.
export const ContactsScreen: React.FC<ContactsScreenProps> = ({
  contacts,
  contactStatus,
  onOpenAddContactModal,
  onRefreshContacts,
  showToast
}) => {
  const [editing, setEditing] = useState<TrustedContact | null>(null);
  const atLimit = contacts.length >= MAX_CONTACTS;

  async function handleDelete(contact: TrustedContact) {
    if (window.confirm(`Remove ${contact.name} from your trusted contacts?`)) {
      try {
        await api.deleteContact(contact.id);
      } catch {
        showToast('Could not remove this contact. Please try again.');
        return;
      }
      onRefreshContacts();
      showToast(`${contact.name} removed.`);
    }
  }

  return (
    <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 pb-28 lg:pb-10">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Trusted Contacts</h1>
        <span className="text-xs font-semibold text-slate-500">{contacts.length}/{MAX_CONTACTS}</span>
      </div>
      <p className="text-sm text-slate-500 mb-6">
        Choose up to {MAX_CONTACTS} people for emergency messages and live location links.
      </p>

      <button
        type="button"
        onClick={onOpenAddContactModal}
        disabled={atLimit || contactStatus !== 'ready'}
        className="w-full sm:w-auto mb-5 py-2.5 px-5 rounded-xl bg-brand-700 hover:bg-brand-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
        title={atLimit ? `Limit of ${MAX_CONTACTS} contacts reached` : 'Add a trusted contact'}
      >
        + Add Contact
      </button>

      {atLimit && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
          You've reached the maximum of {MAX_CONTACTS} trusted contacts. Remove one to add another.
        </p>
      )}

      {contactStatus === 'error' ? (
        <p role="alert">Couldn’t load your contacts. <button type="button" className="underline" onClick={onRefreshContacts}>Try again</button></p>
      ) : contactStatus === 'loading' ? <p role="status">Loading contacts…</p> : contacts.length === 0 ? (
        <div className="text-sm text-slate-500 bg-brand-50/60 border border-brand-100 rounded-2xl p-8 text-center">
          No trusted contacts yet. Add someone you trust to share your live location with in an emergency.
        </div>
      ) : (
        <div className="space-y-3">
          {contacts.map((c, i) => (
            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-800 font-bold flex items-center justify-center text-sm shrink-0 border border-brand-200">
                  {c.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-sm truncate">{i + 1}. {c.name}</div>
                  <div className="text-xs text-slate-500 font-mono truncate">{c.phone}</div>
                  {c.relationship && <div className="text-[11px] text-slate-400">{c.relationship}</div>}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a href={`tel:${c.phone}`} title="Call" className="p-2 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 transition">
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"></path></svg>
                </a>
                <button onClick={() => setEditing(c)} title="Edit" className="p-2 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition">
                  <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                </button>
                <button onClick={() => handleDelete(c)} title="Delete" className="p-2 rounded-lg text-slate-400 hover:text-red-600 transition">
                  <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 flex items-start gap-2 text-xs text-slate-500 bg-brand-50/60 border border-brand-100 rounded-xl px-4 py-3">
        <span className="text-brand-700 font-bold">ⓘ</span>
        <span>You can add up to {MAX_CONTACTS} trusted contacts. They will receive your live-location link when you share it from the SOS screen — SafeHer never messages them on its own.</span>
      </div>

      <EditContactModal
        contact={editing}
        onClose={() => setEditing(null)}
        onSuccess={() => { onRefreshContacts(); showToast('Contact updated.'); }}
      />
    </div>
  );
};

export default ContactsScreen;
