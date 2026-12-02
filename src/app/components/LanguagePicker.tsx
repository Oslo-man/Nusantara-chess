import { useEffect, useRef, useState } from "react";
import { getLanguage } from "../lib/runtime";

const FALLBACK = [
  { code: "id", label: "Indonesia" },
  { code: "en", label: "English" }
];

/** Pemilih bahasa; menggantikan `language.bindMenu` yang mengisi menu lewat innerHTML. */
export function LanguagePicker() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("id");
  const [iconFailed, setIconFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const languages = (getLanguage() && getLanguage()!.SUPPORTED) || FALLBACK;

  useEffect(() => {
    const lang = getLanguage();
    if (lang) setCurrent(lang.get());
    const onChanged = () => {
      const l = getLanguage();
      if (l) setCurrent(l.get());
    };
    window.addEventListener("nusantara:language-changed", onChanged);
    return () => window.removeEventListener("nusantara:language-changed", onChanged);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        if (btnRef.current) btnRef.current.focus();
      }
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="lang-picker" data-lang-picker="" data-no-i18n="" ref={rootRef}>
      <button
        type="button"
        className="lang-btn"
        data-lang-btn=""
        aria-haspopup="menu"
        aria-expanded={open ? "true" : "false"}
        aria-label="Bahasa / Language"
        title="Bahasa / Language"
        ref={btnRef}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        {iconFailed ? (
          <span className="lang-btn-icon" aria-hidden="true">🌐</span>
        ) : (
          <img
            className="lang-btn-icon"
            src="https://unpkg.com/lucide-static@latest/icons/globe.svg"
            width="22"
            height="22"
            alt=""
            aria-hidden="true"
            onError={() => setIconFailed(true)}
          />
        )}
      </button>
      <div className="lang-menu" data-lang-menu="" role="menu" aria-label="Bahasa / Language" hidden={!open}>
        {languages.map((l) => (
          <button
            type="button"
            key={l.code}
            className={"lang-menu-item" + (l.code === current ? " is-active" : "")}
            role="menuitemradio"
            aria-checked={l.code === current ? "true" : "false"}
            data-lang={l.code}
            onClick={() => {
              const lang = getLanguage();
              if (lang) lang.set(l.code);
              setCurrent(l.code);
              setOpen(false);
              if (btnRef.current) btnRef.current.focus();
            }}
          >
            <span className="lang-menu-check" aria-hidden="true">✓</span>
            <span className="lang-menu-label">{l.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
