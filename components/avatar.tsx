"use client";

import { useState } from "react";
import { initials } from "@/lib/palette";

export function Avatar({
  id,
  name,
  party,
  hasPhoto,
  size = "",
}: {
  id?: string | null;
  name: string | null | undefined;
  party?: string | null;
  hasPhoto?: boolean;
  size?: "" | "xs" | "sm" | "lg" | "xl";
}) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(id && hasPhoto && !failed);
  return (
    <span className={`avatar ${size} ${party ? `party-${party}` : ""}`} title={name || undefined}>
      <span aria-hidden={show}>{initials(name)}</span>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/photos/${id}`} alt={name ? `Official photo of ${name}` : ""} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : null}
    </span>
  );
}

export function PersonPhoto({ id, name, hasPhoto, priority }: { id: string; name: string; hasPhoto: boolean; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = hasPhoto && !failed;
  return (
    <>
      {!show || !loaded ? <span className="initials" aria-hidden>{initials(name)}</span> : null}
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/photos/${id}`}
          alt={`Official photo of ${name}`}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          style={{ opacity: loaded ? 1 : 0, transition: "opacity 240ms ease" }}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </>
  );
}
