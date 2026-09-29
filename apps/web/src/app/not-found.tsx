import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container" id="main">
      <div className="center-card">
        <p className="big-emoji">🧭</p>
        <h2>Page not found</h2>
        <p className="muted">That link doesn&apos;t go anywhere in Aral.</p>
        <Link href="/" className="btn btn-primary" style={{ marginTop: 16 }}>
          Back to course
        </Link>
      </div>
    </main>
  );
}
