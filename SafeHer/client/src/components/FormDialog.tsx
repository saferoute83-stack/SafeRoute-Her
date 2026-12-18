import { useLayoutEffect, useRef, type ReactNode } from 'react';

// Native modal focus containment, Escape dismissal and focus return.
export function FormDialog({ titleId, onClose, children }: {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={onClose}
      className="m-auto max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl bg-transparent text-slate-800 backdrop:bg-black/50">
      {children}
    </dialog>
  );
}
