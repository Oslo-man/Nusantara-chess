import NextMove from "./svg/nextMove";
import SkipGame from "./svg/skipGame";
import Play from "./svg/play";
import Pause from "./svg/pause";
import { useReviewCtx } from "./ReviewContext";

export function GameButtons({ variant }: { variant: "below" }) {
  const { controller, state } = useReviewCtx();
  const t = controller ? controller.tree : null;
  const atStart = !t || !t.cur.parent;
  const atEnd = !t || !t.nextChildOf(t.cur);
  const noMoves = !controller || !controller.hasMoves;
  const label = state.autoPlaying ? "Jeda" : "Putar otomatis";
  void state.rev;
  return (
    <div className={"bc-gbtns bc-gbtns-" + variant} role="group" aria-label="Navigasi langkah">
      <button type="button" data-nav="first" title="Langkah pertama" aria-label="Langkah pertama" disabled={atStart} onClick={() => controller && controller.goStart()}>
        <SkipGame class="bc-gi bc-gi-skip bc-rot" />
      </button>
      <button type="button" data-nav="prev" title="Sebelumnya" aria-label="Sebelumnya" disabled={atStart} onClick={() => controller && controller.goPrev()}>
        <NextMove class="bc-gi bc-gi-step bc-rot" />
      </button>
      <button type="button" data-nav="play" className={state.autoPlaying ? "is-playing" : undefined} aria-pressed={state.autoPlaying} title={label} aria-label={label} disabled={noMoves} onClick={() => controller && controller.toggleAutoPlay()}>
        <Play class="bc-gi bc-gi-step bc-gi-play" />
        <Pause class="bc-gi bc-gi-step bc-gi-pause" />
      </button>
      <button type="button" data-nav="next" title="Berikutnya" aria-label="Berikutnya" disabled={atEnd} onClick={() => controller && controller.goNext()}>
        <NextMove class="bc-gi bc-gi-step" />
      </button>
      <button type="button" data-nav="last" title="Langkah terakhir" aria-label="Langkah terakhir" disabled={atEnd} onClick={() => controller && controller.goEnd()}>
        <SkipGame class="bc-gi bc-gi-skip" />
      </button>
    </div>
  );
}
