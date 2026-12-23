import { requirePage } from "@/lib/auth";
import { SpaceTile } from "@/components/space-tile";
import { Credit } from "@/components/hero";
import { IMAGES } from "@/lib/credits";
import { billDeskFacts, greeting, longToday, type Fact } from "@/lib/launcher";
import { PROJECTS } from "@/lib/suite";

/** One loader per project. A project without one shows its tile with no numbers. */
const FACTS: Record<string, () => Promise<Fact[]>> = { "bill-desk": billDeskFacts };

export default async function HomePage() {
  await requirePage();
  const tiles = await Promise.all(PROJECTS.map(async (project) => ({ project, facts: (await FACTS[project.id]?.()) ?? [] })));
  return (
    <div className="suite-home">
      <header className="suite-head">
        <div className="eyebrow">{longToday()}</div>
        <h1>{greeting()}</h1>
        <p>{PROJECTS.length === 1 ? "Open your project to pick up where you left off." : "Pick a project to open."}</p>
      </header>
      <div className={`space-grid ${tiles.length === 1 ? "single" : ""}`}>
        {tiles.map(({ project, facts }) => (
          <SpaceTile key={project.id} project={project} facts={facts} image={{ src: IMAGES[project.image].src, small: IMAGES[project.image].srcSmall }} />
        ))}
      </div>
      <footer className="suite-credit">
        {[...new Set(PROJECTS.map((project) => project.image))].map((key) => <Credit key={key} image={IMAGES[key]} />)}
      </footer>
    </div>
  );
}
