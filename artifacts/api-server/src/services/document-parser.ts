import path from "path";
import mammoth from "mammoth";
import { extractText } from "unpdf";

/**
 * Extract text from a PDF using unpdf's serverless pdf.js build.
 *
 * The previous pdf-parse/pdfjs-dist stack polyfilled DOMMatrix from the
 * native @napi-rs/canvas package, which Vercel's file tracer does not ship
 * into the function — PDF uploads failed there with "DOMMatrix is not
 * defined". unpdf bundles a canvas-free build, so text extraction runs the
 * same on Windows, Linux and Vercel.
 */
async function parsePdf(buffer: Buffer): Promise<string> {
  try {
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    return text || "";
  } catch (error) {
    console.error("PDF parsing error:", error);
    return "";
  }
}

async function parseDocx(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || "";
  } catch (error) {
    console.error("DOCX parsing error:", error);
    return "";
  }
}

async function parseDoc(buffer: Buffer): Promise<string> {
  // .doc files are harder to parse — try as text or return empty
  return "";
}

export async function parseDocument(
  buffer: Buffer,
  mimeType: string,
): Promise<string> {
  switch (mimeType) {
    case "application/pdf":
      return parsePdf(buffer);
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return parseDocx(buffer);
    case "application/msword":
      return parseDoc(buffer);
    case "text/plain":
    case "text/markdown":
      return buffer.toString("utf-8");
    default:
      return "";
  }
}

export function getExtension(fileName: string): string {
  return path.extname(fileName).toLowerCase();
}
