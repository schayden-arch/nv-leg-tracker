"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main style={{ fontFamily: "sans-serif", padding: "2rem" }}>
          <h1>Something went wrong</h1>
          <p>This page did not load. Your notes and tasks are still saved.</p>
          <button type="button" onClick={() => reset()}>Retry</button>
        </main>
      </body>
    </html>
  );
}
