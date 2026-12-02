import { useEffect, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { LessonFull, NcApiError } from "../../lib/runtime";

export interface LessonProblem {
  heading: string;
  detail: string;
}

export type LessonDetailState =
  | { status: "loading" }
  | { status: "error"; problem: LessonProblem }
  | { status: "ready"; lesson: LessonFull; all: LessonFull[] };

export function lessonIdFromPath(path: string): string | null {
  const m = path.match(/^\/lessons\/([^/]+)\/?$/);
  if (!m) return null;
  let id = m[1];
  try {
    id = decodeURIComponent(id);
  } catch {
    /* pakai apa adanya */
  }
  return id.trim() || null;
}

const REQUIRED: Array<keyof LessonFull> = ["title", "learn", "fen", "correctSan", "explanation"];

export function useLessonDetail(enabled: boolean, lessonId: string | null): LessonDetailState {
  const [state, setState] = useState<LessonDetailState>({ status: "loading" });

  useEffect(() => {
    if (!enabled) return;
    if (!lessonId) {
      setState({
        status: "error",
        problem: {
          heading: "Tautan lesson tidak lengkap",
          detail: "URL ini tidak membawa id lesson yang valid. Kembali ke daftar lesson dan pilih salah satu dari sana."
        }
      });
      return;
    }
    let alive = true;
    const fail = (heading: string, detail: string) => alive && setState({ status: "error", problem: { heading, detail } });
    getApi()
      .getLessonDefinitions()
      .then(
        (defs) => {
          if (!alive) return;
          const all = (defs && Array.isArray(defs.lessons) ? defs.lessons : []) as LessonFull[];
          if (all.length === 0) return fail("Data lesson kosong dari server", "Coba muat ulang halaman ini beberapa saat lagi.");
          const lesson = all.find((l) => l.id === lessonId);
          if (!lesson) return fail('Lesson "' + lessonId + '" tidak ditemukan', "ID lesson yang tersedia: " + all.map((l) => l.id).join(", "));
          const missing = REQUIRED.filter((f) => !lesson[f]);
          if (missing.length > 0)
            return fail('Data lesson "' + lesson.id + '" tidak lengkap', "Field yang hilang: " + missing.join(", ") + ". Laporkan ini ke pengembang.");
          setState({ status: "ready", lesson, all });
        },
        (err: NcApiError) =>
          fail("Gagal memuat data lesson dari server", "Periksa koneksi Anda, lalu muat ulang halaman ini. (" + (err.message || "kesalahan tidak diketahui") + ")")
      );
    return () => {
      alive = false;
    };
  }, [enabled, lessonId]);

  return state;
}
