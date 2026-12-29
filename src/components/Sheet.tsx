import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface SheetProps { title: string; onClose: () => void; children: ReactNode; }

/** A native dialog: the browser handles focus, Escape and the page behind it. */
export function Sheet({ title, onClose, children }: SheetProps): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} className="sheet" aria-labelledby={titleId}
      onCancel={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); onClose(); } }}>
      <div className="sheet-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button no-print" aria-label="Close" onClick={onClose}><X size={22} /></button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
