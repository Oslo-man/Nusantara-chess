import { Board } from "./Board";
import { Evaluation } from "./Evaluation";
import { Name } from "./Name";
import { useReviewCtx } from "./ReviewContext";

export function Game() {
  const { state } = useReviewCtx();
  const f = state.flipped;
  return (
    <div className="bc-game" id="boardArea">
      <div className="bc-evalcol"><Evaluation /></div>
      <div className="bc-boardcol">
        <Name id="playerTop" side={f ? "w" : "b"} />
        <Board />
        <Name id="playerBottom" side={f ? "b" : "w"} />
      </div>
    </div>
  );
}
