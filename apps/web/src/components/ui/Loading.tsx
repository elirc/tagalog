/** Inline "Loading…" line for content that is on its way. */
export function Loading({ what = "" }: { what?: string }) {
  return (
    <p className="muted" role="status" aria-live="polite">
      Loading{what ? ` ${what}` : ""}…
    </p>
  );
}

/**
 * Grey placeholder blocks shaped like the course map (hero + a few unit
 * cards), shown while the index and first section chunk are in flight so the
 * page has structure from the first paint instead of a lone text line.
 */
export function CourseMapSkeleton() {
  return (
    <div className="skeleton-wrap" aria-hidden>
      <div className="skeleton hero-skeleton" />
      <div className="skeleton-row">
        <span className="skeleton tab-skeleton" />
        <span className="skeleton tab-skeleton" />
        <span className="skeleton tab-skeleton" />
      </div>
      <div className="skeleton card-skeleton" />
      <div className="skeleton card-skeleton" />
      <div className="skeleton card-skeleton" />
    </div>
  );
}

/** Placeholder for a lesson card while its chunk resolves. */
export function LessonSkeleton() {
  return (
    <div className="skeleton-wrap" aria-hidden>
      <div className="skeleton-row" style={{ marginBottom: 20 }}>
        <span className="skeleton" style={{ width: 24, height: 24, borderRadius: 6 }} />
        <span className="skeleton" style={{ flex: 1, height: 14, borderRadius: 999 }} />
        <span className="skeleton" style={{ width: 64, height: 18, borderRadius: 6 }} />
      </div>
      <div className="skeleton card-skeleton" style={{ height: 260 }} />
    </div>
  );
}
