import { useCurrentUser, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import type { PageProps } from "../../ssr/types";
import { LessonsMain } from "./LessonsMain";
import { useLessons } from "./useLessons";

export function LessonsPage({ ssr }: PageProps) {
  const runtime = useRuntime([]);
  const { user, ready } = useCurrentUser(runtime);
  useSiteNav(ready, user);
  const lessons = useLessons(ssr && ssr.kind === "lessons" ? ssr : undefined, ready, !!user);
  return <LessonsMain definitions={lessons.definitions} status={lessons.status} error={lessons.error} completed={lessons.completed} />;
}
