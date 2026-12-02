import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PlayGameController } from "../../lib/play/play-game";
import type { MoveResponse, Outcome, PlayApi, PlayEngine, PlayState } from "../../lib/play/play-game";
import { getApi, getChessGame, getStockfishClass } from "../../lib/runtime";
import { playSound, preloadSounds } from "../../lib/sounds";

// Dependensi dibaca saat dipanggil (bukan saat dibuat) karena skrip bersama dimuat setelah halaman tampil.
const lazyApi: PlayApi = {
  submitMove: (id, from, to, promo) => getApi().submitMove(id, from, to, promo) as Promise<MoveResponse>,
  getMatchState: (id) => getApi().getMatchState(id) as ReturnType<PlayApi["getMatchState"]>,
  claimTimeout: (id) => getApi().claimTimeout(id) as Promise<MoveResponse>,
  resign: (id) => getApi().resign(id) as Promise<MoveResponse>,
  abortMatch: (id) => getApi().abortMatch(id)
};

function createEngine(): PlayEngine {
  const Engine = getStockfishClass();
  return new Engine();
}

/** Controller permainan /play + state-nya sebagai store React. `onGameOver` dibaca terbaru lewat ref. */
export function usePlayGame(onGameOver: (outcome: Outcome, snapshot: PlayState) => void) {
  const overRef = useRef(onGameOver);
  overRef.current = onGameOver;
  const [controller] = useState(
    () =>
      new PlayGameController({
        api: lazyApi,
        createEngine,
        ChessGame: { fromFEN: (fen) => getChessGame().fromFEN(fen) },
        onMove: (kind) => {
          preloadSounds();
          playSound(kind);
        },
        onGameOver: (outcome, snapshot) => overRef.current(outcome, snapshot)
      })
  );
  useEffect(() => () => controller.dispose(), [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  return { controller, state };
}
