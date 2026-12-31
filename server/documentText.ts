/** Turns an uploaded .txt / .md / .pdf / .docx into plain text on this PC (no AI provider or API key needed). */
import path from "path";
import { readZipEntries } from "./skillsLibrary.ts";

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 1000;

export class DocumentError extends Error {
  constructor(message: string, public code: "invalid" | "no_text" | "unavailable" = "invalid") {
    super(message);
    this.name = "DocumentError";
  }
}

export type DocumentKind = "text" | "pdf" | "docx";

export function documentKind(fileName: string, mimeType = ""): DocumentKind {
  const ext = path.extname(fileName || "").toLowerCase();
  if (ext === ".pdf" || mimeType === "application/pdf") return "pdf";
  if (ext === ".docx" || mimeType.includes("wordprocessingml")) return "docx";
  if (ext === ".doc") {
    throw new DocumentError("Old Word .doc files are not supported. Open it in Word, use Save As > .docx, then upload that.");
  }
  return "text";
}

function decodeText(buf: Buffer): string {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString("utf16le");
  if (buf.subarray(0, 1024).includes(0)) throw new DocumentError("Invalid text file. Binary content detected.");
  return buf.toString("utf8").replace(/^\uFEFF/, "");
}

function decodeXml(s: string): string {
  const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (all, e: string) => {
    if (e[0] !== "#") return named[e.toLowerCase()] ?? all;
    const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

export function extractDocxText(buf: Buffer): string {
  let entries;
  try {
    // only the main text part is unpacked, so large pictures inside the document don't matter
    entries = readZipEntries(buf, { only: (n) => n === "word/document.xml", maxFileBytes: MAX_DOCUMENT_BYTES });
  } catch (err: any) {
    throw new DocumentError(`Could not open this Word file: ${err?.message || "damaged file"}`);
  }
  if (!entries.length) throw new DocumentError("This is not a Word .docx file.");
  // text boxes are stored twice (modern + fallback copy); keep one
  const xml = entries[0].data.toString("utf8").replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, "");
  let out = "";
  const token = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\b[^>]*\/>|<w:cr\/>|<\/w:p>/g;
  for (const m of xml.matchAll(token)) {
    if (m[1] !== undefined) out += decodeXml(m[1]);
    else out += m[0] === "<w:tab/>" ? "\t" : "\n";
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractPdfText(buf: Buffer): Promise<string> {
  if (!buf.subarray(0, 1024).includes("%PDF")) throw new DocumentError("Invalid PDF file (missing %PDF header).");
  let pdfjs: any;
  try {
    // a variable path keeps the type check independent of the library's type files
    const library: string = "pdfjs-dist/legacy/build/pdf.mjs";
    pdfjs = await import(library);
  } catch {
    throw new DocumentError("The PDF reader is not installed. Close the app, run \"npm install\" in the app folder, then start it again.", "unavailable");
  }
  let doc: any;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true, verbosity: 0 }).promise;
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PDF_PAGES); n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push(content.items.map((i: any) => (i.str ?? "") + (i.hasEOL ? "\n" : "")).join("").trim());
    }
    return pages.filter(Boolean).join("\n\n");
  } catch (err: any) {
    if (err?.name === "PasswordException") throw new DocumentError("This PDF is password protected. Remove the password and upload it again.");
    throw new DocumentError(`Could not read this PDF: ${err?.message || "damaged file"}`);
  } finally {
    await doc?.destroy?.();
  }
}

export async function extractDocumentText(buf: Buffer, fileName: string, mimeType = ""): Promise<string> {
  const kind = documentKind(fileName, mimeType);
  const text = kind === "pdf" ? await extractPdfText(buf) : kind === "docx" ? extractDocxText(buf) : decodeText(buf);
  if (!text.trim()) {
    throw new DocumentError(
      kind === "pdf" ? "No selectable text found. This PDF is probably a scan (pictures of pages)." : "The file contains no text.",
      "no_text"
    );
  }
  return text;
}
