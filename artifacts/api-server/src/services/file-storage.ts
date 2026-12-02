import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { filesTable } from "@workspace/db/schema";

const UPLOAD_DIR = process.env["UPLOAD_DIR"] || path.join(process.cwd(), "uploads");

/**
 * Vercel functions get a read-only filesystem plus an ephemeral /tmp. Uploads
 * have to survive across invocations, so on Vercel the bytes live in Postgres
 * (the `files` table) instead of the local disk. Set FILE_STORAGE=db to force
 * the same behaviour anywhere else.
 */
const USE_DB_STORAGE = process.env["VERCEL"] === "1" || process.env["FILE_STORAGE"] === "db";

// Ensure upload directory exists
async function ensureUploadDir(): Promise<void> {
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
  } catch {
    // Directory already exists
  }
}

export interface StoredFile {
  id: string;
  originalName: string;
  fileName: string;
  mimeType: string;
  size: number;
  path: string;
  url: string;
}

export async function saveFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
): Promise<StoredFile> {
  const id = crypto.randomUUID();
  const ext = path.extname(originalName) || "";
  const fileName = `${id}${ext}`;

  if (USE_DB_STORAGE) {
    await db.insert(filesTable).values({
      id,
      fileName,
      originalName,
      mimeType,
      size: buffer.length,
      data: buffer,
    });
  } else {
    await ensureUploadDir();
    await fs.writeFile(path.join(UPLOAD_DIR, fileName), buffer);
  }

  return {
    id,
    originalName,
    fileName,
    mimeType,
    size: buffer.length,
    path: USE_DB_STORAGE ? fileName : path.join(UPLOAD_DIR, fileName),
    // /api/files is routed to the API function on Vercel (and mounted in
    // app.ts), so the URL keeps working in every environment.
    url: `/api/files/${fileName}`,
  };
}

export async function getFile(fileName: string): Promise<Buffer> {
  if (USE_DB_STORAGE) {
    const row = await db.query.filesTable.findFirst({
      where: eq(filesTable.fileName, fileName),
      columns: { data: true },
    });
    if (!row) throw new Error("File not found");
    return row.data;
  }
  return fs.readFile(path.join(UPLOAD_DIR, fileName));
}

export async function deleteFile(fileName: string): Promise<void> {
  if (USE_DB_STORAGE) {
    try {
      await db.delete(filesTable).where(eq(filesTable.fileName, fileName));
    } catch {
      // Row doesn't exist
    }
    return;
  }
  try {
    await fs.unlink(path.join(UPLOAD_DIR, fileName));
  } catch {
    // File doesn't exist
  }
}

export { UPLOAD_DIR };
