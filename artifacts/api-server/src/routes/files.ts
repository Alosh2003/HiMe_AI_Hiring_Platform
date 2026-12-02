import { Router, type IRouter, type NextFunction, type Response } from "express";
import path from "path";
import { and, eq, like } from "drizzle-orm";
import { db } from "@workspace/db";
import { applicationsTable, candidatesTable, companiesTable, jobsTable } from "@workspace/db/schema";
import { verifyToken, type AuthRequest } from "../middleware/auth";
import { getFile } from "../services/file-storage";

const router: IRouter = Router();

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

/**
 * The browser opens a CV through a plain <a href>, which cannot send an
 * Authorization header. Accept the same JWT as `?token=` for this route only
 * (the header still wins when both are present).
 */
function fileAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const headerToken = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  const queryToken = typeof req.query.token === "string" ? req.query.token : undefined;
  const token = headerToken ?? queryToken;

  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }

  req.user = payload;
  next();
}

/**
 * Serves an uploaded file only to someone entitled to see it.
 *
 * The previous express.static mount exposed every CV to anyone with a URL.
 * Now: the owning seeker, an admin, or the company whose job the file was
 * submitted to (via the application's CV snapshot). Everyone else gets the
 * same 404 as a missing file, so the endpoint cannot be used to probe for
 * other people's documents.
 */
router.get(
  "/:name",
  fileAuth,
  async (req: AuthRequest, res) => {
    const raw = req.params.name as string;
    // Strip any directory components: only a bare file name is ever valid.
    const fileName = path.basename(raw);

    if (!fileName || fileName !== raw || fileName.includes("..")) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const ext = path.extname(fileName).toLowerCase();
    if (!CONTENT_TYPES[ext]) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    let allowed = req.user!.role === "admin";

    if (!allowed) {
      const owner = await db.query.candidatesTable.findFirst({
        where: eq(candidatesTable.userId, req.user!.userId),
        columns: { cvUrl: true },
      });
      allowed = !!owner?.cvUrl && owner.cvUrl.endsWith(`/${fileName}`);
    }

    if (!allowed && req.user!.role === "company") {
      const company = await db.query.companiesTable.findFirst({
        where: eq(companiesTable.userId, req.user!.userId),
        columns: { id: true },
      });
      if (company) {
        const submitted = await db
          .select({ id: applicationsTable.id })
          .from(applicationsTable)
          .innerJoin(jobsTable, eq(applicationsTable.jobId, jobsTable.id))
          .where(and(
            eq(jobsTable.companyId, company.id),
            like(applicationsTable.cvUrl, `%/${fileName}`),
          ))
          .limit(1);
        allowed = submitted.length > 0;
      }
    }

    if (!allowed) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    try {
      // Storage is local disk in development and Postgres on Vercel; the
      // ownership check above is what makes a file servable.
      const data = await getFile(fileName);
      res.setHeader("Content-Type", CONTENT_TYPES[ext] as string);
      res.setHeader("Content-Length", data.length);
      // Inline display; never let the browser sniff the type.
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(data);
    } catch {
      res.status(404).json({ error: "File not found" });
      return;
    }
  },
);

export default router;
