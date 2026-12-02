import { useEffect, useRef, useState } from "react";
import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useAuthGate, useSiteNav } from "../../lib/auth";
import { flagEmoji, getApi, useRuntime } from "../../lib/runtime";
import { buildGamePgn, moveText } from "../../lib/bot/pgn";
import { normalizeCharacter } from "../../lib/bot/engine-files";
import type { PracticeMatch, Side } from "../../lib/bot/bot-game";
import { REVIEW_TARGET, stashReviewHandoff } from "../../lib/review-handoff";
import { preloadSounds } from "../../lib/sounds";
import { navigate } from "../../router/navigation";
import { BotGameArea } from "./BotGameArea";
import { BotGameOverModal } from "./BotGameOverModal";
import { BotSettingsModal } from "./BotSettingsModal";
import { OpponentSelectScreen } from "./OpponentSelectScreen";
import { opponentInfo } from "./bot-data";
import { useBotGame } from "./useBotGame";

type Mode = "friendly" | "challenge";
const DEFAULT_TIME_MS = 2000;
const LEVEL = 3; // level tunggal (lihat catatan sesi lama di legacy)
const CONFIRM_TEXT = "Apakah Anda yakin?";

export function BotPage() {
  const runtime = useRuntime([]);
  const gate = useAuthGate(runtime);
  const ready = gate.status === "ready";
  useSiteNav(ready, gate.user);

  const [view, setView] = useState<"select" | "game">("select");
  const [character, setCharacter] = useState("");
  const [mode, setMode] = useState<Mode>("challenge");
  const [playerColor, setPlayerColor] = useState<Side>("w");
  const [timeMs, setTimeMs] = useState(DEFAULT_TIME_MS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [overDialog, setOverDialog] = useState(false);
  const [resume, setResume] = useState<PracticeMatch | null>(null);

  const { controller, state } = useBotGame(timeMs);

  // Mode "challenge" menyembunyikan beberapa elemen lewat class body; dibersihkan saat meninggalkan halaman.
  useEffect(() => {
    document.body.classList.toggle("mode-challenge", mode === "challenge");
    return () => document.body.classList.remove("mode-challenge");
  }, [mode]);

  // Sesi latihan aktif dari server -> tombol Lanjutkan. Sesi tanpa satu langkah pun bukan
  // "permainan sebelumnya", jadi tidak ditawarkan.
  const resumeAlive = useRef(true);
  useEffect(() => {
    resumeAlive.current = true;
    return () => {
      resumeAlive.current = false;
    };
  }, []);
  function loadResume() {
    getApi()
      .getActivePractice()
      .then((data) => {
        const m = data && (data.match as PracticeMatch | null);
        if (!resumeAlive.current || !m || m.status !== "active") return;
        const hasMoves = (m.uciHistory && m.uciHistory.length > 0) || (m.sanHistory && m.sanHistory.length > 0);
        if (hasMoves) setResume(m);
      })
      .catch(() => undefined);
  }
  useEffect(() => {
    if (ready) loadResume();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Dialog game over muncul saat status berubah menjadi "over" dengan hasil dari server.
  useEffect(() => {
    if (state.status === "over" && state.result) setOverDialog(true);
    else setOverDialog(false);
  }, [state.status, state.result]);

  // Galat dari controller ditampilkan sekali lalu dibersihkan.
  const lastError = useRef<string | null>(null);
  useEffect(() => {
    if (state.error && state.error !== lastError.current) {
      lastError.current = state.error;
      alert(state.error);
      controller.clearError();
    }
    if (!state.error) lastError.current = null;
  }, [state.error, controller]);

  const info = opponentInfo(character);
  const user = gate.user;
  const playerName = user && user.username ? user.username : "Anda";
  const playerFlag = user ? flagEmoji(user.country) : "";
  const playerElo = !user || user.isGuest || user.eloRapid == null ? null : Number(user.eloRapid);
  const showTime = mode === "friendly" && normalizeCharacter(character) === "fahri";
  const live = state.positions[state.positions.length - 1];

  function begin(next: { character?: string; mode?: Mode; color?: Side } = {}) {
    const c = next.character ?? character;
    preloadSounds();
    controller.newGame({ character: c, playerColor: next.color ?? playerColor, mode: next.mode ?? mode, level: LEVEL });
  }

  function chooseCharacter(id: string) {
    setCharacter(id);
    if (normalizeCharacter(id) === "fahri") setTimeMs(DEFAULT_TIME_MS);
  }

  function start() {
    if (!character) return;
    setView("game");
    begin();
  }

  function resumeMatch() {
    if (!resume) return;
    if (controller.resume(resume)) {
      setCharacter(normalizeCharacter(resume.character));
      setPlayerColor(resume.playerColor === "w" ? "w" : "b");
      setMode(resume.mode === "challenge" ? "challenge" : "friendly");
      setResume(null);
      setView("game");
    }
  }

  // Tombol "Keluar" di Pengaturan: kembali ke layar Pilih Lawan. Sesi yang sudah punya langkah
  // tetap bisa dilanjutkan lewat tombol "Lanjutkan Permainan".
  function exitToSelect() {
    setSettingsOpen(false);
    setOverDialog(false);
    controller.leave();
    setResume(null);
    setView("select");
    // Tunggu langkah terakhir yang masih dikirim ke server sebelum menanyakan sesi aktif.
    let tries = 0;
    const refresh = () => {
      if (!resumeAlive.current) return;
      const s = controller.getState();
      if ((s.serverBusy || s.matchId === null) && tries++ < 40) {
        setTimeout(refresh, 100);
        return;
      }
      loadResume();
    };
    refresh();
  }

  function review() {
    const pgn = buildGamePgn({
      moves: state.moves,
      positions: state.positions,
      playerColor: state.playerColor,
      result: state.result,
      startFen: state.startFen,
      username: gate.user && gate.user.username ? gate.user.username : null,
      botName: info.shortName,
      date: new Date()
    });
    if (!pgn) {
      alert("Belum ada langkah untuk diulas.");
      return;
    }
    setOverDialog(false);
    stashReviewHandoff({ pgn, playerColor: state.playerColor, source: "bot" });
    navigate(REVIEW_TARGET);
  }

  async function resign() {
    if (state.status === "over") {
      begin();
      return;
    }
    if (!confirm(CONFIRM_TEXT)) return;
    await controller.resign();
    begin();
  }

  function changeMode(next: Mode) {
    if (next === mode) return;
    if (!confirm(CONFIRM_TEXT)) return;
    setMode(next);
    begin({ mode: next });
  }

  return (
    <>
      <AuthGateOverlay hidden={ready} status={gate.status === "offline" ? "offline" : "checking"} onRetry={gate.retry} />
      <OpponentSelectScreen
        hidden={view !== "select"}
        selected={character || null}
        onSelect={chooseCharacter}
        tools={mode === "friendly"}
        onToolsChange={(on) => setMode(on ? "friendly" : "challenge")}
        resume={view === "select" ? resume : null}
        onStart={start}
        onResume={resumeMatch}
      />
      <BotGameArea
        hidden={view !== "game"}
        state={state}
        controller={controller}
        tools={mode === "friendly"}
        playerPhoto={gate.user ? gate.user.profilePhoto : null}
        playerName={playerName}
        playerFlag={playerFlag}
        playerElo={playerElo}
        showReview={state.status === "over" && state.moves.length > 0}
        onOpenSettings={() => setSettingsOpen(true)}
        onReview={review}
        onResign={resign}
        onUndo={() => controller.undo()}
      />
      <BotSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        playerColor={playerColor}
        onColorChange={(c) => {
          setPlayerColor(c);
          begin({ color: c });
        }}
        mode={mode}
        onModeChange={changeMode}
        onExit={exitToSelect}
        timeMs={timeMs}
        onTimeChange={setTimeMs}
        showTime={showTime}
        fen={live ? live.toFEN() : ""}
        onFenApply={(fen) => {
          const err = controller.changeFen(fen);
          if (!err) setPlayerColor(controller.getState().playerColor);
          return err;
        }}
        engineInfo={state.info}
        pgn={moveText(state.moves, state.positions)}
      />
      <BotGameOverModal
        open={overDialog}
        result={state.result}
        opponent={info.shortName}
        onNewGame={() => {
          setOverDialog(false);
          begin();
        }}
        onReview={review}
        onWait={() => setOverDialog(false)}
      />
    </>
  );
}
