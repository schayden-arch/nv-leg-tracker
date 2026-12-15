import { Nav } from "@/components/nav";

export function Shell({
  name,
  simulated,
  children,
}: {
  name: string;
  simulated: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="mast">
        <div className="mast-row">
          <a className="brand" href="/">
            <span className="mark">84</span>
            <span>
              <strong>Nevada Legislature</strong>
              <em>84th Session desk</em>
            </span>
          </a>
          <div className="mast-meta">
            <span>Feb 1 – May 31, 2027</span>
            <span className="who">
              {name}
              {simulated ? <i> preview</i> : null}
            </span>
          </div>
        </div>
        <Nav />
      </header>
      <main className="page">{children}</main>
      <footer className="colophon">
        Private working copy for one lobbyist. Position, priority, and notes stay human. The daily scan writes through the ingest API only.
      </footer>
    </>
  );
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className="pill" data-status={status}>
      {status}
    </span>
  );
}
