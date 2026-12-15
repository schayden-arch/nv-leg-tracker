import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { itemsToText, stripLineNumbers, type PdfTextItem } from "@/lib/bill-text/text";

const require = createRequire(import.meta.url);

function workerSrc(): string {
  return pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs")).href;
}

function standardFonts(): string {
  const license = pathToFileURL(require.resolve("pdfjs-dist/standard_fonts/LICENSE_LIBERATION")).href;
  return license.replace(/LICENSE_LIBERATION$/, "");
}

export async function extractPdf(bytes: Uint8Array): Promise<{ text: string; pageCount: number }> {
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
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(itemsToText(content.items as PdfTextItem[]));
    }
    return {
      text: stripLineNumbers(pages.filter((page) => page.trim()).join("\n\n")),
      pageCount: doc.numPages,
    };
  } finally {
    await doc.destroy?.();
  }
}
