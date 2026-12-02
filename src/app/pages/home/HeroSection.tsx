import { useRuntime, getPieceSvg } from "../../lib/runtime";

const ROWS = [
  ["br", "bn", "bb", "bq", "bk", "bb", "bn", "br"],
  ["bp", "bp", "bp", "bp", "bp", "bp", "bp", "bp"],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ["wp", "wp", "wp", "wp", "wp", "wp", "wp", "wp"],
  ["wr", "wn", "wb", "wq", "wk", "wb", "wn", "wr"]
];

function HeroBoard() {
  const ready = useRuntime([]);
  const pieces = ready ? getPieceSvg() : {};
  return (
    <div className="hero-board-grid" id="heroBoardGrid">
      {ready &&
        ROWS.flatMap((row, r) =>
          row.map((piece, c) => (
            <div
              key={r * 8 + c}
              className={"hero-square " + ((r + c) % 2 === 0 ? "light" : "dark")}
              dangerouslySetInnerHTML={{ __html: piece ? pieces[piece] || "" : "" }}
            />
          ))
        )}
    </div>
  );
}

export function HeroSection({ onStart }: { onStart: () => void }) {
  return (
    <section className="hero">
      <div className="hero-copy">
        <h1>Catur Indonesia, dari latihan sampai rating.</h1>
        <p>
          Main online dengan sistem Elo, latihan bebas melawan karakter bot, ribuan puzzle personal, dan bedah setiap partaimu dengan analisis Stockfish — semua di satu tempat.
        </p>
        <button type="button" className="btn hero-cta" id="heroCta" onClick={onStart}>Mulai Bermain</button>
      </div>
      <div className="hero-board" aria-hidden="true">
        <HeroBoard />
      </div>
    </section>
  );
}
