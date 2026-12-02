import app from "./app";

/**
 * Serverless entry point. Built by build.mjs into dist/vercel.mjs; the root
 * api/[...path].mjs function re-exports it for Vercel. Keeping the Express app
 * out of the function entry means Vercel's Node builder never has to
 * type-check the workspace's NodeNext-style imports.
 */
export default app;
