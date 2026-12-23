"use client";

import { useEffect, useRef, useState } from "react";
import type { TextStatus } from "@/lib/bill-text/auto";
import { BillTextFetch } from "@/components/bill-text-fetch";
import { BillReader, type ReaderMark, type ReaderVersion } from "@/components/bill-reader";
import { sentenceCase, versionPostedLabel } from "@/lib/format";

export type BillTextVersion = ReaderVersion & {
  versionN: number | null;
  byteSize: number;
};

type PdfViewport = { width: number; height: number };
type PdfPage = { getViewport: (params: { scale: number }) => PdfViewport; render: (params: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }) => { promise: Promise<void> } };
type PdfDocument = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy?: () => Promise<void> };
type PdfTask = { promise: Promise<PdfDocument>; destroy: () => Promise<void> };

function pageLabel(count: number | null): string {
  if (!count) return "PDF";
  return count === 1 ? "1 page" : `${count} pages`;
}

export function BillText({
  billId,
  name = "",
  versions,
  annotations,
  due,
  last,
  numbered,
  nelisUrl,
  query = "",
  initialView = "text",
}: {
  billId: string;
  name?: string;
  versions: BillTextVersion[];
  annotations: ReaderMark[];
  due: boolean;
  last: TextStatus | null;
  numbered: boolean;
  nelisUrl: string | null;
  query?: string;
  initialView?: "pdf" | "text";
}) {
  const [versionId, setVersionId] = useState(versions[0]?.id ?? "");
  const [mode, setMode] = useState<"pdf" | "text">(initialView === "pdf" ? "pdf" : "text");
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
        const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as typeof import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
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
        if (!cancel) setStatus("The PDF viewer did not load.");
      }
    })();
    return () => {
      cancel = true;
      void doc?.destroy?.();
      void task?.destroy?.();
      node.replaceChildren();
    };
  // The same PDF is not drawn again when the page refreshes around it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, current?.id]);

  if (!current) {
    return (
      <section className="card" id="bill-text">
        <h2>Bill text</h2>
        <BillTextFetch billId={billId} due={due} last={last} stored={false} numbered={numbered} nelisUrl={nelisUrl} />
      </section>
    );
  }

  return (
    <section className="card" id="bill-text">
      <h2>Bill text</h2>
      <BillTextFetch billId={billId} due={due} last={last} stored numbered={numbered} nelisUrl={nelisUrl} />
      <div className="bill-text-tools">
        <div className="segmented" role="group" aria-label="Bill text view">
          <button type="button" className={mode === "pdf" ? "on" : ""} onClick={() => setMode("pdf")}>PDF</button>
          <button type="button" className={mode === "text" ? "on" : ""} onClick={() => setMode("text")}>Text</button>
        </div>
        {mode === "pdf" ? (
          <button type="button" className="btn" aria-expanded={open} aria-controls="bill-text-versions" onClick={() => setOpen((value) => !value)}>
            {versionPostedLabel(current.label, current.sourceModified, current.fetchedAt)}
          </button>
        ) : null}
        <a className="btn" href={current.sourceUrl} target="_blank" rel="noreferrer">Open original</a>
      </div>
      {mode === "pdf" && open ? (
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
                {versionPostedLabel(version.label, version.sourceModified, version.fetchedAt)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="muted">{pageLabel(current.pageCount)} · {sentenceCase(current.kind)}</p>
      {mode === "text" ? (
        <BillReader billId={billId} versions={versions} annotations={annotations} query={query} name={name} embedded />
      ) : (
        <>
          {status ? <div className="row wrap"><p className="muted">{status}</p><a className="btn btn-sm" href={`/api/bill-text/${current.id}`} target="_blank" rel="noreferrer">Open the PDF in a new tab</a></div> : null}
          <div className="bill-pdf" ref={host} data-bill-pdf={current.id} />
        </>
      )}
    </section>
  );
}
