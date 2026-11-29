import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from './app.ts';

// Source entry point bundled into .vercel/output/functions/api/index.func by
// scripts/build-vercel-api.mjs for the Vercel Serverless Function.
const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Every /api/* request is routed to this one function as /api/index?__vpath=<original path>.
  // If the platform hands us the rewritten URL, restore the original so Express routes it.
  const url = new URL(req.url ?? '/', 'http://localhost');
  const originalPath = url.searchParams.get('__vpath');
  if (originalPath) {
    url.searchParams.delete('__vpath');
    const pathname = url.pathname === '/api/index' ? originalPath : url.pathname;
    req.url = pathname + url.search;
  }
  return app(req as never, res as never);
}
