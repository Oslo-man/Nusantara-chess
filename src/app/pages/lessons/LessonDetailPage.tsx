import { useCurrentUser, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import { useNav } from "../../lib/useNav";
import type { PageProps } from "../../ssr/types";
import { LessonDetailMain, LessonMessage, LessonNotFoundMain } from "./LessonDetailMain";
import { lessonIdFromPath, useLessonDetail } from "./useLessonDetail";

export function LessonDetailPage({ ssr }: PageProps) {
  const runtime = useRuntime([]);
  const { user, ready } = useCurrentUser(runtime);
  const { path } = useNav();
  useSiteNav(ready, user);
  const detail = useLessonDetail(ready && !(ssr && ssr.kind === "lesson-not-found"), lessonIdFromPath(path));

  if (ssr && ssr.kind === "lesson-not-found") return <LessonNotFoundMain id={ssr.id} />;
  if (detail.status === "error") return <LessonMessage heading={detail.problem.heading} detail={detail.problem.detail} />;
  return (
    <LessonDetailMain
      data={ssr && ssr.kind === "lesson" ? ssr : undefined}
      lesson={detail.status === "ready" ? detail.lesson : null}
      all={detail.status === "ready" ? detail.all : []}
      signedIn={!!user}
      path={path}
    />
  );
}
