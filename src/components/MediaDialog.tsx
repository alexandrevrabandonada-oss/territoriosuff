import { useEffect, useRef, type ReactNode } from "react";

export function MediaDialog({ titleId, descriptionId, onClose, children }: {
  titleId: string; descriptionId?: string; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-dialog-focus]")?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} aria-describedby={descriptionId}
      className="fixed inset-0 m-auto max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 text-white backdrop:bg-black/85"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}
