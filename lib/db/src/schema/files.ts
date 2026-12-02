import { customType, pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

/**
 * Raw bytes for a `bytea` column.
 *
 * Vercel's filesystem is read-only apart from an ephemeral /tmp, so the
 * deployment cannot keep uploads on disk: a CV written by one function
 * instance is gone (or invisible) for the next request. Storing the bytes in
 * Postgres keeps avatars, cover photos and CVs durable without adding a
 * second service to the deployment.
 */
const bytea = customType<{ data: Buffer; notNull: true; default: false }>({
  dataType() {
    return "bytea";
  },
});

export const filesTable = pgTable("files", {
  id: text("id").primaryKey(),
  /** Bare file name as stored in URLs (`<uuid>.<ext>`). */
  fileName: text("file_name").notNull().unique(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type StoredFileRow = typeof filesTable.$inferSelect;
