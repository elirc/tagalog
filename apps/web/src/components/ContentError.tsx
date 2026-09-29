import Link from "next/link";

/** Shared failure state for a content chunk that could not be fetched. */
export function ContentError({ what }: { what: string }) {
  return (
    <div className="center-card">
      <p className="big-emoji">📡</p>
      <h2>Couldn&apos;t load {what}</h2>
      <p style={{ color: "var(--text-muted)" }}>Check your connection and try again.</p>
      <Link href="/" className="btn btn-primary" style={{ marginTop: 16 }}>
        Back to course
      </Link>
    </div>
  );
}
