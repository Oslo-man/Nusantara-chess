import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BotGameController } from "../../lib/bot/bot-game";
import type { PracticeApi } from "../../lib/bot/bot-game";
import { EngineClient } from "../../lib/engine/engine-client";
import { getApi, getChessGame } from "../../lib/runtime";
import { playSound, preloadSounds } from "../../lib/sounds";

// Dependensi dibaca saat dipanggil (bukan saat dibuat) karena skrip bersama dimuat setelah halaman tampil.
const lazyApi: PracticeApi = {
  startPractice: (...a) => getApi().startPractice(...a),
  submitPracticeMove: (...a) => getApi().submitPracticeMove(...a),
  getPracticeState: (id) => getApi().getPracticeState(id) as ReturnType<PracticeApi["getPracticeState"]>,
  resignPractice: (id) => getApi().resignPractice(id)
};

/** Controller permainan bot + state-nya sebagai store React. `timeMs` = waktu pencarian mesin saat ini. */
export function useBotGame(timeMs: number) {
  const timeRef = useRef(timeMs);
  timeRef.current = timeMs;
  const [controller] = useState(
    () =>
      new BotGameController({
        api: lazyApi,
        ChessGame: { fromFEN: (fen) => getChessGame().fromFEN(fen) },
        createEngine: (file) => new EngineClient("/" + file),
        searchMs: () => timeRef.current,
        onMove: (kind) => {
          preloadSounds();
          playSound(kind);
        }
      })
  );
  useEffect(() => () => controller.dispose(), [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  return { controller, state };
}
