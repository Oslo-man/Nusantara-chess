import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

interface LegalDialogProps {
  id: string;
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** Dialog hukum berbasis <dialog>; buka/tutup dikendalikan state induk. */
export function LegalDialog({ id, title, open, onClose, children }: LegalDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open && typeof dlg.showModal === "function") dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);
  return (
    <dialog
      className="legal-dialog"
      id={id}
      aria-labelledby={id + "-title"}
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="legal-dialog-head">
        <h2 id={id + "-title"}>{title}</h2>
        <button type="button" className="legal-close" data-legal-close="" aria-label="Tutup" onClick={onClose}>×</button>
      </div>
      <div className="legal-dialog-body">{children}</div>
    </dialog>
  );
}
