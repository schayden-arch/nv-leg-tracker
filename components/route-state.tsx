"use client";

export function RouteSkeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading">
      <div className="sk-line lg" />
      <div className="sk-line" />
      <div className="sk-card" />
      <div className="sk-card" />
    </div>
  );
}

export function RouteError({ reset }: { error?: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="card">
      <h1>Something went wrong</h1>
      <p>This page did not load. Your notes and tasks are still saved.</p>
      <button className="btn btn-primary" type="button" onClick={() => reset()}>Retry</button>
    </section>
  );
}

export function RouteMissing() {
  return (
    <section className="card">
      <h1>Not found</h1>
      <p>That record is not on this desk.</p>
      <a className="btn" href="/desk">Back to the desk</a>
    </section>
  );
}
