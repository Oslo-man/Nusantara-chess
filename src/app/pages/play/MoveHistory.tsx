import { useEffect, useRef } from "react";

interface MoveHistoryProps {
  id: string;
  sans: string[];
  /** ply yang sedang ditampilkan (0 = posisi awal); baris pasangannya disorot */
  activePly: number;
  /** gulir ke langkah terakhir saat daftar bertambah (permainan live) */
  followEnd?: boolean;
}

/** Daftar langkah berpasangan ("1. e4 e5"); markup `li[data-move-number] > .mv-num .mv-w .mv-b` sama dengan versi lama. */
export function MoveHistory({ id, sans, activePly, followEnd }: MoveHistoryProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < sans.length; i += 2) {
    const n = i / 2 + 1;
    rows.push(
      <li key={n} data-move-number={n} className={activePly >= 1 && Math.ceil(activePly / 2) === n ? "history-active" : undefined}>
        <span className="mv-num">{n}.</span>
        <span className="mv-w">{sans[i]}</span>
        {sans[i + 1] !== undefined && <span className="mv-b">{sans[i + 1]}</span>}
      </li>
    );
  }
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (followEnd) {
      list.scrollTop = list.scrollHeight;
      if (list.parentElement) list.parentElement.scrollTop = list.parentElement.scrollHeight;
      return;
    }
    const active = list.querySelector("li.history-active") as HTMLElement | null;
    if (!active) {
      list.scrollTop = 0;
      return;
    }
    const top = active.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + active.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + active.offsetHeight - list.clientHeight;
  }, [sans.length, activePly, followEnd]);
  return <ol id={id} ref={listRef} className="move-history">{rows}</ol>;
}
