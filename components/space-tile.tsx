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
  const photo = useRef<HTMLSpanElement>(null);

  function open(event: React.MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const from = photo.current?.getBoundingClientRect();
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    const cover = document.createElement("div");
    cover.className = "space-open";
    cover.style.backgroundImage = `url("${image.src}")`;
    document.body.append(cover);
    const right = window.innerWidth - from.right;
    const bottom = window.innerHeight - from.bottom;
    const grow = cover.animate(
      [{ clipPath: `inset(${from.top}px ${right}px ${bottom}px ${from.left}px round 30px)` }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }],
      { duration: 460, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" },
    );
    router.push(project.href);
    void grow.finished.then(() => {
      const fade = cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 60, easing: "ease-out", fill: "forwards" });
      return fade.finished;
    }).finally(() => cover.remove());
  }

  return (
    <Link href={project.href} className="space-tile" onClick={open} data-tilt="">
      <span className="space-photo" ref={photo}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hero-img" src={image.src} srcSet={`${image.small} 800w, ${image.src} 1600w`} sizes="(max-width: 900px) 100vw, 1100px" alt="" />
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
