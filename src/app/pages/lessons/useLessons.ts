import { useEffect, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { LessonDefinitions } from "../../lib/runtime";
import type { SsrPageData } from "../../ssr/types";

type LessonsData = Extract<SsrPageData, { kind: "lessons" }>;

export type LessonsStatus = "loading" | "ready" | "error";

const LOAD_ERROR = "Gagal memuat daftar lesson dari server. Periksa koneksi Anda lalu muat ulang halaman ini.";
const INVALID_ERROR = "Data lesson kosong/tidak valid dari server.";

function isValid(defs: LessonDefinitions | null | undefined): defs is LessonDefinitions {
  return !!defs && Array.isArray(defs.categories) && Array.isArray(defs.lessons) && defs.lessons.length > 0;
}

export function useLessons(ssr: LessonsData | undefined, enabled: boolean, loggedIn: boolean) {
  const [definitions, setDefinitions] = useState<LessonDefinitions | null>(ssr ? { categories: ssr.categories, lessons: ssr.lessons } : null);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState<ReadonlySet<string>>(() => new Set());
  const hasDefinitions = definitions !== null;

  useEffect(() => {
    if (!enabled || hasDefinitions) return;
    let alive = true;
    getApi()
      .getLessonDefinitions()
      .then(
        (defs) => {
          if (!alive) return;
          if (isValid(defs)) setDefinitions(defs);
          else setError(INVALID_ERROR);
        },
        () => alive && setError(LOAD_ERROR)
      );
    return () => {
      alive = false;
    };
  }, [enabled, hasDefinitions]);

  useEffect(() => {
    if (!enabled || !loggedIn) return;
    let alive = true;
    getApi()
      .getLessonProgress()
      .then(
        (ids) => alive && setCompleted(new Set(ids)),
        () => undefined // progres opsional: daftar lesson tetap tampil tanpa centang
      );
    return () => {
      alive = false;
    };
  }, [enabled, loggedIn]);

  const status: LessonsStatus = definitions ? "ready" : error ? "error" : "loading";
  return { definitions, status, error, completed };
}
