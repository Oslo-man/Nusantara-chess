import { useEffect, useMemo, useRef, useState } from "react";
import { NavIcon } from "../../components/NavIcons";
import { boardFromFen, resultLabel } from "../../lib/play/saved-games";
import type { SavedGame } from "../../lib/play/saved-games";
import { MoveHistory } from "./MoveHistory";
import { PlayBoard } from "./PlayBoard";
import { copyPgn } from "./pgn-actions";

const FIRST_TICK_MS = 400;

interface ReplayPageProps {
  active: boolean;
  game: SavedGame | null;
  onBack: () => void;
}

export function ReplayPage({ active, game, onBack }: ReplayPageProps) {
  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1200);
  const pageRef = useRef<HTMLDivElement>(null);
  /** langkah pertama setelah menekan putar dijadwalkan cepat (<= 400 ms) */
  const firstTick = useRef(false);
  const maxPly = game ? game.plySnapshots.length - 1 : 0;

  // Game baru dibuka: mulai dari posisi terakhir, tanpa putar otomatis.
  useEffect(() => {
    setPlaying(false);
    setPly(game ? game.plySnapshots.length - 1 : 0);
    if (pageRef.current) pageRef.current.scrollTop = 0;
  }, [game]);

  // Meninggalkan halaman menghentikan putar otomatis.
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);

  // Putar otomatis: langkah pertama cepat (<= 400 ms), berikutnya sesuai kecepatan.
  useEffect(() => {
    if (!playing || !game) return;
    if (ply >= maxPly) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setPly((p) => Math.min(p + 1, maxPly)), firstTick.current ? Math.min(speed, FIRST_TICK_MS) : speed);
    firstTick.current = false;
    return () => clearTimeout(t);
  }, [playing, ply, speed, maxPly, game]);

  const squares = useMemo(() => (game ? boardFromFen(game.plySnapshots[Math.max(0, Math.min(ply, maxPly))]) : []), [game, ply, maxPly]);
  const lastMove = game && ply >= 1 && game.lastMoveSquaresPerPly ? game.lastMoveSquaresPerPly[ply - 1] || null : null;

  const stop = () => setPlaying(false);
  const go = (n: number) => {
    stop();
    setPly(Math.max(0, Math.min(maxPly, n)));
  };
  const toggleAutoplay = () => {
    if (playing) return stop();
    if (!game || maxPly < 1) return;
    firstTick.current = true;
    if (ply >= maxPly) setPly(0);
    setPlaying(true);
  };

  return (
    <div id="replay-page" ref={pageRef} className={"page" + (active ? " active" : "")}>
      <div className="main-content">
        <div className="app-header">
          <button type="button" className="quit-btn-corner" id="replay-back-btn" title="Kembali" onClick={() => { stop(); onBack(); }}>
            <span style={{ fontSize: "20px" }}>←</span>
          </button>
          <div className="app-header-row">
            <div className="brand-row brand-row-center">
              <span className="brand-text" id="replay-title">{game ? "vs " + (game.opponentName || "Bot") + " (" + resultLabel(game.result) + ")" : "Riwayat Permainan"}</span>
            </div>
          </div>
        </div>
        <div className="game-area">
          <div className="board-wrapper replay-board-wrapper">
            {game && <PlayBoard id="replay-chessboard" squares={squares} orientation={game.playerColor} lastMove={lastMove} />}
          </div>
          <div className="move-nav-panel">
            <button type="button" className="nav-btn" id="replay-nav-first-btn" title="Ke Awal" aria-label="Ke Awal" disabled={ply <= 0} onClick={() => go(0)}><NavIcon name="first" /></button>
            <button type="button" className="nav-btn" id="replay-nav-back-btn" title="Mundur" aria-label="Mundur" disabled={ply <= 0} onClick={() => go(ply - 1)}><NavIcon name="prev" /></button>
            <button type="button" className="nav-btn" id="replay-nav-forward-btn" title="Maju" aria-label="Maju" disabled={ply >= maxPly} onClick={() => go(ply + 1)}><NavIcon name="next" /></button>
            <button type="button" className="nav-btn" id="replay-nav-last-btn" title="Ke Terbaru" aria-label="Ke Terbaru" disabled={ply >= maxPly} onClick={() => go(maxPly)}><NavIcon name="last" /></button>
            <div className="replay-autoplay">
              <button type="button" className={"replay-autoplay-btn" + (playing ? " is-playing" : "")} id="replay-autoplay-btn" aria-pressed={playing} title={playing ? "Jeda" : "Putar otomatis"} onClick={toggleAutoplay}>
                <NavIcon name="play" className="replay-ap-icon replay-ap-play" />
                <NavIcon name="pause" className="replay-ap-icon replay-ap-pause" />
                <span id="replay-autoplay-label">{playing ? "Jeda" : "Putar otomatis"}</span>
              </button>
              <label className="replay-autoplay-speed">
                <span className="replay-autoplay-speed-text">Kecepatan</span>
                <select id="replay-autoplay-speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Kecepatan putar otomatis">
                  <option value="2000">Lambat</option>
                  <option value="1200">Normal</option>
                  <option value="700">Cepat</option>
                  <option value="350">Sangat cepat</option>
                </select>
              </label>
            </div>
          </div>
          <button type="button" className="btn-secondary" id="replay-copy-pgn-btn" onClick={() => game && copyPgn(game.pgn || "")}>Salin PGN</button>
          <div className="move-history-wrap">
            <h3>Riwayat Langkah</h3>
            <MoveHistory id="replay-move-history" sans={game && Array.isArray(game.sanHistory) ? game.sanHistory : []} activePly={ply} />
          </div>
        </div>
      </div>
    </div>
  );
}
