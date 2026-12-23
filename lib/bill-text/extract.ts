import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { bodyFromLines, linesFromItems, type BillLine, type PdfTextItem } from "@/lib/bill-text/text";

function packageFile(...parts: string[]): string {
  return join(process.cwd(), "node_modules", "pdfjs-dist", ...parts);
}

function workerSrc(): string {
  return pathToFileURL(packageFile("legacy", "build", "pdf.worker.min.mjs")).href;
}

function standardFonts(): string {
  return `${pathToFileURL(packageFile("standard_fonts")).href}/`;
}

export async function extractPdf(bytes: Uint8Array): Promise<{ text: string; pageCount: number; lines: BillLine[] }> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as typeof import("pdfjs-dist");
  // Handing over the worker module, not a path, means the published copy always carries it.
  const shared = globalThis as { pdfjsWorker?: unknown };
  shared.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs" as string).catch(() => undefined);
  if (!shared.pdfjsWorker) pdfjs.GlobalWorkerOptions.workerSrc = workerSrc();
  const data = new Uint8Array(bytes.byteLength);
  data.set(bytes);
  const task = pdfjs.getDocument({
    data,
    standardFontDataUrl: standardFonts(),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: 0,
  });
  const doc = await task.promise;
  try {
    const lines: BillLine[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      lines.push(...linesFromItems(content.items as PdfTextItem[], pageNumber));
    }
    return { text: bodyFromLines(lines), pageCount: doc.numPages, lines };
  } finally {
    await doc.destroy?.();
  }
}
