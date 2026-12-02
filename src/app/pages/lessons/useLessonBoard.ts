import { useCallback, useEffect, useRef, useState } from "react";
import { useBoardInteraction } from "../../components/chess/useBoardInteraction";
import { getApi, getChessGame } from "../../lib/runtime";
import type { ChessGameLike, ChessMove, LessonFull } from "../../lib/runtime";

const WRONG_RESET_MS = 1100;

const normSan = (san: unknown) => String(san == null ? "" : san).replace(/[+#!?]/g, "");

interface LessonGame {
  game: ChessGameLike;
  lastMove: { from: number; to: number } | null;
  locked: boolean;
  solved: boolean;
}

export interface Feedback {
  correct: boolean;
  heading: string;
  text: string;
}

const fresh = (lesson: LessonFull): LessonGame => ({ game: getChessGame().fromFEN(lesson.fen), lastMove: null, locked: false, solved: false });

/** Logika satu lesson (jawab satu langkah). Interaksi papan (klik/seret/keyboard) dari useBoardInteraction. */
export function useLessonBoard(lesson: LessonFull | null, signedIn: boolean) {
  const [state, setState] = useState<LessonGame | null>(null);
  const [fenError, setFenError] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [wrongFlash, setWrongFlash] = useState(false);
  const explainRef = useRef<HTMLElement>(null);

  const attemptMove = useCallback(
    (move: ChessMove) => {
      if (!state || !lesson) return;
      const before = state.game;
      const after = before.clone();
      after.applyMove(move);
      const playedSan = before.moveToSANFull(move, after);
      const correct = normSan(playedSan) === normSan(lesson.correctSan);
      setState({ game: after, lastMove: { from: move.from, to: move.to }, locked: true, solved: correct });
      if (correct) {
        setFeedback({ correct: true, heading: "Benar — " + lesson.correctSan, text: lesson.explanation });
        if (signedIn) getApi().markLessonCompleted(lesson.id).catch(() => undefined);
      } else {
        const fb = lesson.wrongFeedback || {};
        const key = Object.keys(fb).find((k) => normSan(k) === normSan(playedSan));
        setFeedback({ correct: false, heading: "Langkah yang salah.", text: key ? fb[key] : "" });
        setWrongFlash(true);
      }
    },
    [state, lesson, signedIn]
  );

  const interactive = !!state && !state.locked;
  const interaction = useBoardInteraction({
    enabled: interactive,
    pieceAt: (idx) => (state ? state.game.board[idx] : null),
    canPick: (idx) => {
      const p = state ? state.game.board[idx] : null;
      return !!p && !!state && p.color === state.game.turn;
    },
    legalMovesFrom: (idx) => (state ? state.game.legalMovesFor(idx) : []),
    onMove: attemptMove,
    squareSelector: ".lesson-square"
  });
  const clearSelection = interaction.clear;

  // (Re)mulai saat lesson tersedia.
  useEffect(() => {
    if (!lesson) return;
    try {
      setState(fresh(lesson));
      setFenError(false);
      setFeedback(null);
      setWrongFlash(false);
      clearSelection();
    } catch {
      setFenError(true);
    }
  }, [lesson, clearSelection]);

  // Setelah langkah salah, papan kembali ke posisi awal.
  useEffect(() => {
    if (!wrongFlash || !lesson) return;
    const id = setTimeout(() => {
      setState((s) => (s && !s.solved ? fresh(lesson) : s));
      setWrongFlash(false);
    }, WRONG_RESET_MS);
    return () => clearTimeout(id);
  }, [wrongFlash, lesson]);

  // Fokus keyboard mengikuti kotak terpilih; penjelasan digulir ke tampilan.
  const { selected, viaKeyboard, boardRef } = interaction;
  useEffect(() => {
    if (viaKeyboard && selected != null && boardRef.current) {
      const el = boardRef.current.querySelector('[data-idx="' + selected + '"]') as HTMLElement | null;
      if (el) el.focus();
    }
  }, [viaKeyboard, selected, boardRef]);
  useEffect(() => {
    if (feedback && explainRef.current) explainRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [feedback]);

  return { state, fenError, feedback, wrongFlash, interaction, interactive, explainRef };
}
