import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';

export function ActionFeedback({ kind, children }: {
  kind: 'pending' | 'success' | 'error';
  children: ReactNode;
}) {
  const error = kind === 'error';
  const Icon = error ? CircleAlert : kind === 'pending' ? LoaderCircle : CircleCheck;
  return (
    <div role={error ? 'alert' : 'status'} className={'flex items-start gap-2 rounded-xl p-3 text-sm ' +
      (error ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-800')}>
      <Icon aria-hidden="true" size={18} className={'mt-0.5 shrink-0 ' + (kind === 'pending' ? 'routing-progress' : '')} />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}
