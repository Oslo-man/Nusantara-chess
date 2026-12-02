import { LineIcon } from "../../components/LineIcon";
import { Link } from "../../components/Link";
import type { LessonDefinitions } from "../../lib/runtime";
import type { LessonsStatus } from "./useLessons";

interface LessonsMainProps {
  definitions: LessonDefinitions | null;
  status: LessonsStatus;
  error: string;
  completed: ReadonlySet<string>;
}

export function LessonsMain({ definitions, status, error, completed }: LessonsMainProps) {
  return (
    <main className="lessons-page">
      <h1 className="lessons-title">Lesson</h1>
      <div id="lessonCategories" className="lessons-categories">
        {status === "loading" && <p className="lessons-status-text">Memuat lesson…</p>}
        {status === "error" && <p className="lessons-status-text lessons-status-error">{error}</p>}
        {definitions &&
          definitions.categories.map((cat) => (
            <section className="lesson-category-block" aria-labelledby={"cat-" + cat.id} key={cat.id}>
              <div className="lesson-category-header">
                <span className="lesson-category-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dangerouslySetInnerHTML={{ __html: cat.icon }}
                  />
                </span>
                <div>
                  <h2 id={"cat-" + cat.id}>{cat.title}</h2>
                </div>
              </div>
              <div className="lesson-card-grid">
                {definitions.lessons
                  .filter((lesson) => lesson.category === cat.id)
                  .map((lesson) => {
                    const done = completed.has(lesson.id);
                    return (
                      <Link className="lesson-card" href={"/lessons/" + encodeURIComponent(lesson.id)} key={lesson.id}>
                        <span className={"lesson-card-status" + (done ? " completed" : "")} aria-hidden="true">
                          {done && (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                          )}
                        </span>
                        <span className="lesson-card-body">
                          <span className="lesson-card-title">{lesson.title}</span>
                        </span>
                        <span className="lesson-card-chevron">
                          <LineIcon aria-hidden="true">
                            <path d="m9 18 6-6-6-6" />
                          </LineIcon>
                        </span>
                      </Link>
                    );
                  })}
              </div>
            </section>
          ))}
      </div>
    </main>
  );
}
