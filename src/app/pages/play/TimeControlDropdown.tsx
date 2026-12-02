import { useEffect, useRef, useState } from "react";
import { hideImgInvisible } from "../../components/dom-handlers";
import type { TimeControl } from "../../lib/play/play-game";

const GROUPS: Array<{ category: "bullet" | "blitz" | "rapid"; label: string; options: Array<{ time: number; inc: number; text: string }> }> = [
  { category: "bullet", label: "Bullet", options: [{ time: 60, inc: 0, text: "1+0" }, { time: 60, inc: 1, text: "1+1" }, { time: 120, inc: 1, text: "2+1" }] },
  { category: "blitz", label: "Blitz", options: [{ time: 180, inc: 0, text: "3+0" }, { time: 180, inc: 2, text: "3+2" }, { time: 300, inc: 0, text: "5+0" }] },
  { category: "rapid", label: "Rapid", options: [{ time: 600, inc: 0, text: "10+0" }, { time: 900, inc: 10, text: "15+10" }, { time: 1800, inc: 0, text: "30+0" }] }
];

const CUSTOM_ZERO_MINUTE_SECONDS = 15;

function customCategory(time: number, inc: number): "bullet" | "blitz" | "rapid" {
  const est = time + 40 * inc;
  return est < 180 ? "bullet" : est < 480 ? "blitz" : "rapid";
}

function labelOf(tc: TimeControl): string {
  if (!tc.custom) return tc.time / 60 + "+" + tc.inc;
  const mins = Math.floor(tc.time / 60);
  return (mins > 0 ? String(mins) : "0:" + String(tc.time).padStart(2, "0")) + "+" + tc.inc;
}

const isCategory = (c: string): c is "bullet" | "blitz" | "rapid" => c === "bullet" || c === "blitz" || c === "rapid";

interface TimeControlDropdownProps {
  value: TimeControl | null;
  onChange: (tc: TimeControl) => void;
}

/** Pilihan kontrol waktu (preset + kustom). Terkontrol: pilihan disimpan oleh pemanggil. */
export function TimeControlDropdown({ value, onChange }: TimeControlDropdownProps) {
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [minutes, setMinutes] = useState(10);
  const [bonus, setBonus] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [open]);

  const choose = (tc: TimeControl) => {
    onChange(tc);
    setOpen(false);
  };
  const applyCustom = () => {
    const time = minutes > 0 ? minutes * 60 : CUSTOM_ZERO_MINUTE_SECONDS;
    choose({ time, inc: bonus, category: customCategory(time, bonus), custom: true });
  };

  return (
    <div className={"time-dropdown" + (open ? " open" : "")} id="time-dropdown" ref={rootRef}>
      <button type="button" className="time-dropdown-trigger" id="time-dropdown-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="time-dropdown-trigger-icon" id="time-dropdown-trigger-icon">
          {value && isCategory(value.category) ? (
            <img className="time-trigger-img" src={"images/" + value.category + ".svg"} alt="" onError={hideImgInvisible} />
          ) : (
            <svg className="time-trigger-default" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="13" r="8" />
              <path d="M12 9v4l2.5 2.5M9 2h6" />
            </svg>
          )}
        </span>
        <span className="time-dropdown-trigger-label" id="time-dropdown-trigger-label">{value ? labelOf(value) : "Pilih kontrol waktu"}</span>
        <span className="time-dropdown-caret" aria-hidden="true">▾</span>
      </button>
      <div className="time-dropdown-panel" id="time-dropdown-panel" role="listbox" aria-label="Pilih kontrol waktu">
        {GROUPS.map((g) => (
          <div key={g.category}>
            <p className="time-category">
              <img className="time-category-icon" src={"images/" + g.category + ".svg"} alt="" onError={hideImgInvisible} />
              {g.label}
            </p>
            <div className="time-option-row">
              {g.options.map((o) => {
                const selected = !!value && !value.custom && value.time === o.time && value.inc === o.inc && value.category === g.category;
                return (
                  <button
                    key={o.text}
                    type="button"
                    className={"time-option" + (selected ? " selected" : "")}
                    role="option"
                    aria-selected={selected}
                    data-time={o.time}
                    data-inc={o.inc}
                    data-category={g.category}
                    onClick={() => choose({ time: o.time, inc: o.inc, category: g.category })}
                  >
                    {o.text}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div className={"time-custom" + (customOpen ? " open" : "")} id="time-custom">
          <button
            type="button"
            className={"time-custom-toggle" + (value && value.custom ? " selected" : "")}
            id="time-custom-toggle"
            aria-expanded={customOpen}
            aria-controls="time-custom-panel"
            onClick={() => setCustomOpen((o) => !o)}
          >
            <span className="time-custom-toggle-label">Kendali Waktu Kustom</span>
            <svg className="time-custom-chevron time-custom-chevron-down" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
            <svg className="time-custom-chevron time-custom-chevron-up" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m18 15-6-6-6 6" />
            </svg>
          </button>
          <div className="time-custom-panel" id="time-custom-panel" role="group" aria-label="Kendali Waktu Kustom">
            <div className="time-custom-field">
              <label className="time-custom-label" htmlFor="time-custom-minutes">
                <span>Waktu Awal</span>
                <output id="time-custom-minutes-out" htmlFor="time-custom-minutes">{minutes > 0 ? minutes + " menit" : "0 menit (" + CUSTOM_ZERO_MINUTE_SECONDS + " dtk)"}</output>
              </label>
              <input type="range" id="time-custom-minutes" min="0" max="120" step="1" value={minutes} onChange={(e) => setMinutes(parseInt(e.target.value, 10) || 0)} />
            </div>
            <div className="time-custom-field">
              <label className="time-custom-label" htmlFor="time-custom-bonus">
                <span>Bonus Waktu</span>
                <output id="time-custom-bonus-out" htmlFor="time-custom-bonus">{bonus + " detik"}</output>
              </label>
              <input type="range" id="time-custom-bonus" min="0" max="60" step="1" value={bonus} onChange={(e) => setBonus(parseInt(e.target.value, 10) || 0)} />
            </div>
            <button type="button" className="btn-primary time-custom-apply" id="time-custom-apply" onClick={applyCustom}>Pilih</button>
          </div>
        </div>
      </div>
    </div>
  );
}
