import { LineIcon } from "../../components/LineIcon";
import { Link } from "../../components/Link";
import type { LessonFull } from "../../lib/runtime";
import type { SsrPageData } from "../../ssr/types";
import { LessonBoard } from "./LessonBoard";
import { useLessonBoard } from "./useLessonBoard";
import type { LessonProblem } from "./useLessonDetail";

type LessonData = Extract<SsrPageData, { kind: "lesson" }>;

interface NavLinks {
  prevHref: string;
  prevText: string;
  nextHref: string;
  nextText: string;
}

function navFor(prevId: string | null, nextId: string | null): NavLinks {
  return {
    prevHref: prevId ? "/lessons/" + encodeURIComponent(prevId) : "/lessons",
    prevText: prevId ? "← Sebelumnya" : "← Semua Lesson",
    nextHref: nextId ? "/lessons/" + encodeURIComponent(nextId) : "/lessons",
    nextText: nextId ? "Berikutnya →" : "Selesai — Semua Lesson"
  };
}

function navLinks(data: LessonData | undefined, lesson: LessonFull | null, all: LessonFull[]): NavLinks {
  if (lesson) {
    const i = all.findIndex((l) => l.id === lesson.id);
    return navFor(i > 0 ? all[i - 1].id : null, i < all.length - 1 ? all[i + 1].id : null);
  }
  if (!data) return { prevHref: "#", prevText: "← Sebelumnya", nextHref: "#", nextText: "Berikutnya →" };
  return navFor(data.prevId, data.nextId);
}

/** Pesan galat/tidak ditemukan; dipakai SSR (id tidak ada) dan klien (data bermasalah). */
export function LessonMessage({ heading, detail }: LessonProblem) {
  return (
    <main className="lesson-detail-page">
      <div style={{ padding: "24px", textAlign: "center" }}>
        <p style={{ color: "var(--text-primary)", fontWeight: 700, marginBottom: "8px" }}>{heading}</p>
        <p style={{ color: "var(--text-muted)", fontSize: "0.8125rem", marginBottom: "16px" }}>{detail}</p>
        <Link href="/lessons" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>← Kembali ke Lesson</Link>
      </div>
    </main>
  );
}

export function LessonNotFoundMain({ id }: { id: string }) {
  return <LessonMessage heading={"Lesson \"" + id + "\" tidak ditemukan"} detail="Pilih salah satu lesson dari daftar." />;
}

interface LessonDetailMainProps {
  data?: LessonData;
  lesson: LessonFull | null;
  all: LessonFull[];
  signedIn: boolean;
  path: string;
}

export function LessonDetailMain({ data, lesson, all, signedIn, path }: LessonDetailMainProps) {
  const board = useLessonBoard(lesson, signedIn);
  const nav = navLinks(data, lesson, all);
  const { feedback, state, fenError } = board;
  const title = lesson ? lesson.title : data ? data.lesson.title : null;
  const learn = lesson ? lesson.learn : data ? data.lesson.learn : null;
  const caption = lesson ? lesson.fenCaption || "" : data ? data.lesson.fenCaption : null;
  const side = lesson ? (lesson.fen.split(" ")[1] === "b" ? "Hitam" : "Putih") : data ? data.lesson.side : null;

  if (fenError) return <LessonMessage heading="Posisi lesson tidak dapat dimuat" detail="FEN lesson ini tidak valid. Laporkan ke pengembang." />;

  return (
    <main className="lesson-detail-page">
      <Link href="/lessons" className="lesson-detail-back">
        <LineIcon aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </LineIcon>
        Kembali ke Lesson
      </Link>
      <h1 className="lesson-detail-title" id="lessonTitle">{title}</h1>
      <section className="lesson-step-learn" aria-labelledby="learnLabel">
        <p className="lesson-step-label" id="learnLabel">Learn</p>
        <p id="lessonLearnText">{learn}</p>
      </section>
      <section className="lesson-board-wrap" aria-labelledby="positionLabel">
        <p className="lesson-step-label" id="positionLabel">Position</p>
        <LessonBoard board={board} />
        <p className="lesson-board-caption" id="lessonFenCaption">{caption}</p>
      </section>
      <section className="lesson-step-choose" aria-labelledby="chooseLabel">
        <p className="lesson-step-label" id="chooseLabel">Choose Move</p>
        <p className="lesson-move-hint" id="lessonMoveHint">
          {state && state.solved ? (
            <>
              Jawaban benar — lesson selesai.
              {!signedIn && (
                <>
                  {" "}
                  <Link href={"/?next=" + encodeURIComponent(path)} className="lesson-login-prompt">Masuk untuk menyimpan progres.</Link>
                </>
              )}
            </>
          ) : side ? (
            "Giliran " + side + " — gerakkan bidak di papan untuk menjawab."
          ) : null}
        </p>
      </section>
      <section
        ref={board.explainRef}
        className={"lesson-step-explain" + (feedback ? " is-visible " + (feedback.correct ? "correct" : "wrong") : "")}
        id="lessonExplainBox"
        aria-live="polite"
      >
        <p className="lesson-explain-heading" id="lessonExplainHeading">{feedback ? feedback.heading : null}</p>
        <p id="lessonExplainText" hidden={!feedback || !feedback.text}>{feedback ? feedback.text : null}</p>
      </section>
      <div className="lesson-detail-nav-row">
        <Link className="lesson-nav-btn secondary" id="lessonPrevBtn" href={nav.prevHref}>{nav.prevText}</Link>
        <Link className="lesson-nav-btn primary" id="lessonNextBtn" href={nav.nextHref}>{nav.nextText}</Link>
      </div>
    </main>
  );
}
