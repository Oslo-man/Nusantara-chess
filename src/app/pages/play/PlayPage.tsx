import { useCallback, useEffect, useRef, useState } from "react";
import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useAuthGate, useSiteNav } from "../../lib/auth";
import { formatDate, getApi, useRuntime } from "../../lib/runtime";
import type { NcUser } from "../../lib/runtime";
import type { Outcome, PlayState, ServerMatch, TimeControl, ResumeData } from "../../lib/play/play-game";
import { isReplayable, loadSavedGames, saveGame } from "../../lib/play/saved-games";
import type { SavedGame } from "../../lib/play/saved-games";
import { REVIEW_TARGET, stashReviewHandoff } from "../../lib/review-handoff";
import { navigate } from "../../router/navigation";
import { DashboardPage } from "./DashboardPage";
import { DashboardSettingsModal } from "./DashboardSettingsModal";
import { GamePage } from "./GamePage";
import { GameResultOverlay } from "./GameResultOverlay";
import { MatchmakingPage } from "./MatchmakingPage";
import { OptionsMenuOverlay } from "./OptionsMenuOverlay";
import { ReplayPage } from "./ReplayPage";
import { SavedGamesPage } from "./SavedGamesPage";
import { copyPgn, sharePgn } from "./pgn-actions";
import { usePlayGame } from "./usePlayGame";

type View = "dashboard" | "matchmaking" | "saved" | "replay" | "game";
type ResumeInfo = { match: ServerMatch; timeControl: TimeControl };

const SEARCH_MIN_MS = 1200;
const SEARCH_SPREAD_MS = 1600;
const ENGINE_HINT =
  "\n\nPastikan minimal satu berkas mesin (mis. stockfish-18-lite-single.js dan .wasm pasangannya) ada di folder public/vendor/stockfish/ (lalu jalankan build ulang).";

const eloFieldFor = (category: string): "eloBullet" | "eloBlitz" | "eloRapid" => (category === "bullet" ? "eloBullet" : category === "blitz" ? "eloBlitz" : "eloRapid");

export function PlayPage() {
  const runtime = useRuntime(["stockfish"]);
  const gate = useAuthGate(runtime);
  const ready = gate.status === "ready";
  useSiteNav(ready, gate.user);

  const [user, setUser] = useState<NcUser | null>(null);
  useEffect(() => {
    if (gate.user) setUser(gate.user);
  }, [gate.user]);

  const [view, setView] = useState<View>("dashboard");
  const [timeControl, setTimeControl] = useState<TimeControl | null>(null);
  const [resume, setResume] = useState<ResumeInfo | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [saved, setSaved] = useState<SavedGame[]>([]);
  const [replayGame, setReplayGame] = useState<SavedGame | null>(null);

  const mounted = useRef(true);
  const resumeToken = useRef(0);
  const search = useRef<{ cancelled: boolean; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const { controller, state } = usePlayGame(handleGameOver);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (search.current) {
        search.current.cancelled = true;
        if (search.current.timer) clearTimeout(search.current.timer);
      }
    };
  }, []);

  /** Permainan aktif di server (kalau ada) -> banner "Lanjutkan". Jawaban usang (permainan sudah dimulai lagi) diabaikan. */
  const refreshResume = useCallback(async () => {
    const token = ++resumeToken.current;
    let next: ResumeInfo | null = null;
    try {
      const res = (await getApi().getActiveMatch()) as { match?: ServerMatch | null; timeControl?: TimeControl | null } | null;
      if (res && res.match && res.timeControl) next = { match: res.match, timeControl: res.timeControl };
    } catch {
      next = null;
    }
    if (mounted.current && token === resumeToken.current) setResume(next);
  }, []);

  function enterDashboard() {
    setView("dashboard");
    setTimeControl(null);
    refreshResume();
  }

  useEffect(() => {
    if (ready) refreshResume();
  }, [ready, refreshResume]);

  // Galat controller (Stockfish gagal dimuat, langkah ditolak server, dsb.) tampil sekali lalu dibersihkan.
  useEffect(() => {
    if (state.engineError) alert(state.engineError + ENGINE_HINT);
    else if (state.notice) alert(state.notice);
    else return;
    controller.clearNotice();
  }, [state.notice, state.engineError, controller]);

  function handleGameOver(outcome: Outcome, snap: PlayState) {
    resumeToken.current++;
    setResume(null);
    const owner = (outcome.user as NcUser | undefined) || user;
    if (outcome.user) setUser(outcome.user as NcUser);
    const guest = !!(outcome.guest || (owner && owner.isGuest));
    if (!guest) {
      saveGame(
        {
          userId: owner && owner.id !== undefined ? owner.id : null,
          username: owner && owner.username ? owner.username : "Pemain",
          playerColor: snap.playerColor,
          opponentName: snap.bot ? snap.bot.name : "Bot",
          opponentElo: snap.bot ? snap.bot.elo : null,
          eloBefore: outcome.eloBefore,
          eloAfter: outcome.eloAfter,
          eloChange: outcome.eloChange,
          timeControlCategory: snap.timeControl ? snap.timeControl.category : null,
          result: outcome.result,
          sanHistory: snap.sans.slice(),
          plySnapshots: snap.positions.map((p) => p.toFEN()),
          lastMoveSquaresPerPly: snap.lastMoves.slice(),
          pgn: controller.buildPgn(owner && owner.username ? owner.username : null),
          startedAt: snap.gameStartTime,
          endedAt: Date.now()
        },
        owner
      );
    }
    setResultOpen(true);
  }

  async function begin(match: ServerMatch, tc: TimeControl, resumeData?: ResumeData) {
    resumeToken.current++;
    setResume(null);
    setOptionsOpen(false);
    setResultOpen(false);
    setView("game");
    await controller.start(match, tc, resumeData);
  }

  function startMatchmaking(tc: TimeControl | null) {
    if (!tc) return enterDashboard();
    setView("matchmaking");
    const s: { cancelled: boolean; timer: ReturnType<typeof setTimeout> | null } = { cancelled: false, timer: null };
    search.current = s;
    s.timer = setTimeout(async () => {
      if (s.cancelled) return;
      try {
        const res = (await getApi().findMatch(tc.category, tc.custom ? { time: tc.time, inc: tc.inc } : null)) as { match: ServerMatch; timeControl: TimeControl };
        if (s.cancelled) {
          getApi().abortMatch(res.match.id).catch(() => undefined);
          return;
        }
        await begin(res.match, res.timeControl);
      } catch (err) {
        if (s.cancelled || !mounted.current) return;
        alert((err && (err as Error).message) || "Gagal mencari lawan. Coba lagi.");
        enterDashboard();
      }
    }, SEARCH_MIN_MS + Math.floor(Math.random() * SEARCH_SPREAD_MS));
  }

  function cancelSearch() {
    if (search.current) {
      search.current.cancelled = true;
      if (search.current.timer) clearTimeout(search.current.timer);
    }
    enterDashboard();
  }

  function resumeGame() {
    if (!resume) return;
    const m = resume.match as ServerMatch & ResumeData;
    begin(resume.match, resume.timeControl, { sanHistory: m.sanHistory, plySnapshots: m.plySnapshots, lastMoveSquaresPerPly: m.lastMoveSquaresPerPly });
  }

  async function resign() {
    if (!confirm("Yakin ingin menyerah?")) return;
    await controller.resign();
  }

  async function cancelGame() {
    if (!confirm("Batalkan pertandingan ini? Tidak ada perubahan rating.")) return;
    if (await controller.abort()) {
      setOptionsOpen(false);
      enterDashboard();
    }
  }

  const username = user && user.username ? user.username : null;

  function review() {
    const pgn = controller.buildPgn(username);
    const id = (state.outcome && state.outcome.savedGameId) || null;
    if (!id && !pgn) return;
    stashReviewHandoff({ pgn, playerColor: state.playerColor, source: "play", savedGameId: id });
    navigate(REVIEW_TARGET);
  }

  function playAgain() {
    setResultOpen(false);
    const tc = timeControl || state.timeControl;
    if (tc && tc.category) startMatchmaking(tc);
    else enterDashboard();
  }

  function openSaved() {
    setSaved(loadSavedGames(user));
    setView("saved");
  }

  function openReplay(g: SavedGame) {
    if (!isReplayable(g)) {
      alert("Data permainan ini tidak lengkap sehingga tidak bisa diputar ulang.");
      return;
    }
    setReplayGame(g);
    setView("replay");
  }

  const category = state.timeControl ? state.timeControl.category : "";
  const playerElo = user && category ? (user[eloFieldFor(category)] as number | undefined) : undefined;

  return (
    <>
      <AuthGateOverlay hidden={ready} status={gate.status === "offline" ? "offline" : "checking"} onRetry={gate.retry} />
      <DashboardPage
        active={view === "dashboard"}
        timeControl={timeControl}
        onTimeControlChange={setTimeControl}
        resume={resume ? resume.match : null}
        onResume={resumeGame}
        onFindMatch={() => startMatchmaking(timeControl)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSaved={openSaved}
      />
      <MatchmakingPage active={view === "matchmaking"} onCancel={cancelSearch} />
      <SavedGamesPage active={view === "saved"} games={saved} formatDate={formatDate} onBack={() => setView("dashboard")} onOpen={openReplay} />
      <ReplayPage active={view === "replay"} game={replayGame} onBack={() => setView("saved")} />
      <GamePage active={view === "game"} state={state} controller={controller} user={user} playerElo={playerElo} outcome={state.outcome} onResign={resign} onOpenOptions={() => setOptionsOpen(true)}>
        <OptionsMenuOverlay
          open={optionsOpen}
          gameActive={state.status === "playing"}
          canCancel={state.sans.length === 0}
          onClose={() => setOptionsOpen(false)}
          onCancel={cancelGame}
          onCopyPgn={() => {
            setOptionsOpen(false);
            copyPgn(controller.buildPgn(username));
          }}
          onSharePgn={() => {
            setOptionsOpen(false);
            sharePgn(controller.buildPgn(username));
          }}
        />
        <GameResultOverlay outcome={resultOpen ? state.outcome : null} onAgain={playAgain} onReview={review} onClose={() => setResultOpen(false)} />
      </GamePage>
      <DashboardSettingsModal open={settingsOpen} user={user} runtimeReady={runtime} onClose={() => setSettingsOpen(false)} onUserChange={setUser} />
    </>
  );
}
