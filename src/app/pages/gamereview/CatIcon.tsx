import { useState } from "react";
import { CATS } from "../../lib/review/categories";
import type { Cat } from "../../lib/review/categories";

interface CatIconProps {
  cat: Cat;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/** Ikon kategori langkah; bila gambar gagal dimuat jatuh ke lencana teks berwarna. */
export function CatIcon({ cat, size, className, style }: CatIconProps) {
  const [failed, setFailed] = useState(false);
  const m = CATS[cat];
  if (!m) return null;
  const dim = size ? { width: size, height: size } : {};
  if (failed) {
    return (
      <span className={(className ? className + " " : "") + "icon-fallback"} title={m.label} style={{ ...style, ...dim, background: m.color }}>
        {m.icon}
      </span>
    );
  }
  return <img className={className} src={m.img} alt={m.label} title={m.label} draggable={false} style={{ ...dim, ...style }} onError={() => setFailed(true)} />;
}
