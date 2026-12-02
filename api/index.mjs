import app from "../artifacts/api-server/dist/vercel.mjs";

/**
 * Vercel serverless entry point for /api/*.
 *
 * Vercel invokes this function with the original request path, so the Express
 * app's /api routes (including /api/files, which reads uploads from Postgres
 * on Vercel) are served unchanged. The app is imported from the bundle built
 * by `pnpm --filter @workspace/api-server run build`, which resolves the
 * workspace's TypeScript and native dependencies the same way the container
 * build does.
 */
export default app;
