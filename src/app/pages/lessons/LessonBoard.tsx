import { ChessBoard } from "../../components/chess/ChessBoard";
import type { useLessonBoard } from "./useLessonBoard";

type BoardApi = ReturnType<typeof useLessonBoard>;

export function LessonBoard({ board }: { board: BoardApi }) {
  const { state, interaction, interactive, wrongFlash } = board;
  return (
    <ChessBoard
      id="lessonBoard"
      classPrefix="lesson"
      ariaLabel="Papan catur interaktif untuk lesson ini"
      squares={state ? state.game.board : []}
      interaction={interaction}
      enabled={interactive}
      movableColor={state ? state.game.turn : null}
      lastMove={state ? state.lastMove : null}
      locked={!!state && state.locked}
      wrongFlash={wrongFlash}
    />
  );
}
