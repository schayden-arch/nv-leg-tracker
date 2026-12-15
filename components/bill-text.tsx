"use client";

import { useEffect, useRef, useState } from "react";
import { highlightQuery } from "@/components/snippet";

export type BillTextVersion = {
  id: string;
  label: string;
  kind: string;
  versionN: number | null;
  sourceUrl: string;
  fetchedAt: string;
  sourceModified: string | null;
  byteSize: number;
  pageCount: number | null;
  body: string;
};

type PdfViewport = { width: number; height: number };
type PdfPage = { getViewport: (params: { scale: number }) => PdfViewport; render: (params: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }) => { promise: Promise<void> } };
type PdfDocument = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy?: () => Promise<void> };
type PdfTask = { promise: Promise<PdfDocument>; destroy: () => Promise<void> };

function versionDate(iso: string | null): string {
  if (!iso) return "Date not posted";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date not posted";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function pageLabel(count: number | null): string {
  if (!count) return "PDF";
  return count === 1 ? "1 page" : `${count} pages`;
}

export function BillText({
  versions,
  textPosted,
  query = "",
  initialView = "pdf",
}: {
  versions: BillTextVersion[];
  textPosted: boolean;
  query?: string;
  initialView?: "pdf" | "text";
}) {
  const [versionId, setVersionId] = useState(versions[0]?.id ?? "");
  const [mode, setMode] = useState<"pdf" | "text">(initialView === "text" ? "text" : "pdf");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const current = versions.find((version) => version.id === versionId) ?? versions[0];

  useEffect(() => {
    if (mode !== "pdf" || !current) return;
    const node = host.current;
    if (!node) return;
    let cancel = false;
    let task: PdfTask | null = null;
    let doc: PdfDocument | null = null;
    setStatus("");
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/api/pdf-worker";
        const response = await fetch(`/api/bill-text/${current.id}`, { credentials: "same-origin" });
        if (!response.ok) throw new Error("load failed");
        const data = new Uint8Array(await response.arrayBuffer());
        if (cancel) return;
        task = pdfjs.getDocument({ data }) as unknown as PdfTask;
        doc = await task.promise;
        if (cancel || !host.current || !doc) return;
        host.current.replaceChildren();
        for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
          if (cancel || !host.current || !doc) return;
          const page = await doc.getPage(pageNumber);
          const base = page.getViewport({ scale: 1 });
          const width = host.current.clientWidth || 320;
          const viewport = page.getViewport({ scale: width / base.width });
          const canvas = document.createElement("canvas");
          canvas.className = "bill-pdf-page";
          const context = canvas.getContext("2d");
          if (!context) continue;
          const ratio = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.floor(viewport.width * ratio);
          canvas.height = Math.floor(viewport.height * ratio);
          context.setTransform(ratio, 0, 0, ratio, 0, 0);
          await page.render({ canvasContext: context, viewport: viewport as PdfViewport }).promise;
          if (cancel || !host.current) return;
          host.current.appendChild(canvas);
        }
      } catch {
        if (!cancel) setStatus("The PDF could not be shown. Open the original or switch to Text.");
      }
    })();
    return () => {
      cancel = true;
      void doc?.destroy?.();
      void task?.destroy?.();
      node.replaceChildren();
    };
  }, [mode, current]);

  if (!current) {
    return (
      <section className="card" id="bill-text">
        <h2>Bill text</h2>
        <p className="muted">{textPosted ? "NELIS lists text for this bill, but no PDF is stored yet." : "No text posted on NELIS yet."}</p>
      </section>
    );
  }

  const when = versionDate(current.sourceModified || current.fetchedAt);
  return (
    <section className="card" id="bill-text">
      <h2>Bill text</h2>
      <div className="bill-text-tools">
        <div className="segmented" role="group" aria-label="Bill text view">
          <button type="button" className={mode === "pdf" ? "on" : ""} onClick={() => setMode("pdf")}>PDF</button>
          <button type="button" className={mode === "text" ? "on" : ""} onClick={() => setMode("text")}>Text</button>
        </div>
        <button type="button" className="btn" aria-expanded={open} aria-controls="bill-text-versions" onClick={() => setOpen((value) => !value)}>
          {current.label} · {when}
        </button>
        <a className="btn" href={current.sourceUrl} target="_blank" rel="noreferrer">Open original</a>
      </div>
      {open ? (
        <ul className="bill-version-list" id="bill-text-versions">
          {versions.map((version) => (
            <li key={version.id}>
              <button
                type="button"
                className={version.id === current.id ? "btn on" : "btn"}
                onClick={() => {
                  setVersionId(version.id);
                  setOpen(false);
                }}
              >
                {version.label} · {versionDate(version.sourceModified || version.fetchedAt)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="muted">{pageLabel(current.pageCount)} · {current.kind}</p>
      {mode === "text" ? (
        current.body ? <pre className="bill-text-body">{highlightQuery(current.body, query)}</pre> : <p className="muted">No text could be extracted from this PDF.</p>
      ) : (
        <>
          {status ? <p className="muted">{status}</p> : null}
          <div className="bill-pdf" ref={host} data-bill-pdf={current.id} />
        </>
      )}
    </section>
  );
}
