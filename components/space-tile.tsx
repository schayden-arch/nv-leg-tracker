"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import type { Fact } from "@/lib/launcher";
import type { SuiteProject } from "@/lib/suite";

/** A project on the home screen. Opening it grows the photo to fill the window, the way an app opens on a phone. */
export function SpaceTile({ project, facts, image }: { project: SuiteProject; facts: Fact[]; image: { src: string; small: string } }) {
  const router = useRouter();
  const photo = useRef<HTMLImageElement>(null);

  function open(event: React.MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const from = photo.current?.getBoundingClientRect();
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    const cover = document.createElement("div");
    cover.className = "space-open";
    cover.style.backgroundImage = `url("${photo.current?.currentSrc || image.src}")`; // Already decoded.
    cover.style.transformOrigin = `${from.left + from.width / 2}px ${from.top + from.height / 2}px`;
    document.body.append(cover);
    // Opacity and transform only, so it keeps moving while the next page is being built.
    const grow = cover.animate(
      [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }],
      { duration: 480, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" },
    );
    router.push(project.href);
    // Hold until the page behind is really there, then clear.
    const ready = new Promise<void>((resolve) => {
      const limit = performance.now() + 4000;
      const look = () => (!document.querySelector(".suite, .skeleton") || performance.now() > limit ? resolve() : window.setTimeout(look, 60));
      look();
    });
    void Promise.all([grow.finished, ready])
      .then(() => cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: "ease-out", fill: "forwards" }).finished)
      .finally(() => cover.remove());
  }

  return (
    <Link href={project.href} prefetch className="space-tile" onClick={open} data-tilt="">
      <span className="space-photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={photo} className="hero-img" src={image.src} srcSet={`${image.small} 800w, ${image.src} 1600w`} sizes="(max-width: 900px) 100vw, 1100px" alt="" />
      </span>
      <span className="space-panel lg-glass">
        <span className="space-title">
          <span className="brand-mark">{project.mark}</span>
          <span className="space-name"><strong>{project.name}</strong><small>{project.tagline}</small></span>
          <span className="space-go" aria-hidden="true"><ArrowRight /></span>
        </span>
        <span className="space-summary">{project.summary}</span>
        {facts.length ? (
          <span className="space-facts">
            {facts.map((fact) => <span key={fact.label}><small>{fact.label}</small><b>{fact.value}</b></span>)}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
