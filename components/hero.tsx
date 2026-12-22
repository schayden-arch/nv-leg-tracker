import { IMAGES, type ImageCredit } from "@/lib/credits";
import { MotionIcon } from "@/components/motion-icons";

export function Credit({ image }: { image: ImageCredit }) {
  return (
    <span className="credit">
      {image.title}. Photo{" "}
      <a href={image.source} target="_blank" rel="noreferrer">{image.author}</a>
      {", "}
      {image.licenseUrl ? <a href={image.licenseUrl} target="_blank" rel="noreferrer">{image.license}</a> : image.license}
      {", resized"}
    </span>
  );
}

export function Hero({
  image,
  eyebrow,
  title,
  lead,
  compact,
  desk,
  children,
  aside,
}: {
  image: ImageCredit["key"];
  eyebrow?: string;
  title: string;
  lead?: React.ReactNode;
  compact?: boolean;
  desk?: boolean;
  children?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const meta = IMAGES[image];
  const photo = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hero-img" src={meta.src} srcSet={`${meta.srcSmall} 800w, ${meta.src} 1600w`} sizes="(max-width: 900px) 100vw, 1200px" alt="" fetchPriority="high" />
      <div className="hero-inner">
        <div className="hero-copy">
          {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
          <h1><MotionIcon name="layout" active />{title}</h1>
          {lead ? <p className="lead">{lead}</p> : null}
          {children}
        </div>
        {aside}
      </div>
    </>
  );
  if (desk) {
    return (
      <section className="hero desk">
        <div className="hero-frame">{photo}</div>
        <Credit image={meta} />
      </section>
    );
  }
  return (
    <section className={`hero ${compact ? "compact" : ""}`}>
      {photo}
      <Credit image={meta} />
    </section>
  );
}
