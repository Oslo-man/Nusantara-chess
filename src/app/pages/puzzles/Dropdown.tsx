import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

interface Props {
  /** awalan class: "theme" -> .theme-dropdown-*, "toggle" -> .toggle-dropdown-* */
  kind: "theme" | "toggle";
  toggleId: string;
  panelId: string;
  display: ReactNode;
  children: ReactNode;
}

/** Dropdown dengan panel yang menutup saat klik di luar (markup & class sama dengan versi lama). */
export function Dropdown({ kind, toggleId, panelId, display, children }: Props) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (toggleRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [open]);
  const o = open ? " open" : "";
  return (
    <div className={kind + "-dropdown-wrapper"}>
      <div
        ref={toggleRef}
        className={kind + "-dropdown-toggle" + o}
        id={toggleId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {display}
        <span className={kind + "-dropdown-arrow"}>▼</span>
      </div>
      <div ref={panelRef} className={kind + "-dropdown-panel" + o} id={panelId} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
