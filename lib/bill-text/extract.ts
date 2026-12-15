import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { bodyFromLines, linesFromItems, type BillLine, type PdfTextItem } from "@/lib/bill-text/text";

const require = createRequire(import.meta.url);

function workerSrc(): string {
  return pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs")).href;
}

function standardFonts(): string {
  const license = pathToFileURL(require.resolve("pdfjs-dist/standard_fonts/LICENSE_LIBERATION")).href;
  return license.replace(/LICENSE_LIBERATION$/, "");
}

export async function extractPdf(bytes: Uint8Array): Promise<{ text: string; pageCount: number; lines: BillLine[] }> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as typeof import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc();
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
