import React from 'react';
import { Check, CircleAlert, CircleDashed, Clock3, Send } from 'lucide-react';

const statuses = {
  idle: { icon: CircleDashed, label: 'Not sent', color: 'text-slate-600' },
  // The recipient pressed the confirmation button on their link.
  acknowledged: { icon: Check, label: 'Receipt confirmed through this link', color: 'text-emerald-800' },
  invalid: { icon: CircleAlert, label: 'Check phone number', color: 'text-red-700' },
  preparing: { icon: Clock3, label: 'Preparing message…', color: 'text-slate-600' },
  queued: { icon: Clock3, label: 'Ready to share', color: 'text-slate-600' },
  pending: { icon: Send, label: 'WhatsApp requested · Send unconfirmed', color: 'text-amber-800' },
  opened: { icon: Send, label: 'You confirmed WhatsApp opened · Send unconfirmed', color:'text-amber-800' },
  unsent: { icon: CircleAlert, label:'You reported a send failure · Retry', color:'text-red-700' },
  failed: { icon: CircleAlert, label: 'Could not start sharing', color: 'text-red-700' },
  sms: { icon: Check, label: 'SMS submitted · Delivery unknown', color: 'text-blue-800' },
  sent: { icon: Check, label: 'Sent by you · Delivery unknown', color: 'text-blue-800' },
};
export type DeliveryState = keyof typeof statuses;

export function DeliveryStatus({ state, name }: { state: DeliveryState; name: string }) {
  const { icon: Icon, color, label } = statuses[state];
  return (
    <div role="status" aria-atomic="true" data-delivery={state}
      className={`mt-3 flex items-center gap-1.5 text-xs font-medium ${color}`}>
      <span className="sr-only">{name} message status</span>
      <Icon size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
      {label}
    </div>
  );
}
