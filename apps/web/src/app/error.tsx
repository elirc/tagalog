"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Route-level error boundary. Progress is event-sourced in localStorage, so
 * a render crash never loses work — reassure the learner and offer a retry.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="container" id="main">
      <div className="center-card">
        <p className="big-emoji">😵</p>
        <h2>Something went wrong</h2>
        <p className="muted">Your progress is safe. Try again, or head back to the course.</p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={reset}>
            Try again
          </button>
          <Link href="/" className="btn btn-ghost">
            Back to course
          </Link>
        </div>
      </div>
    </main>
  );
}
