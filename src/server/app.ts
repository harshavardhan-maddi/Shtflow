import 'dotenv/config';
import express from 'express';
import authRoutes from './routes/auth.ts';
import orgRoutes from './routes/org.ts';
import operationsRoutes from './routes/operations.ts';
import { dbProvider } from '../db/index.ts';

/**
 * Shared Express application mounting all SHT Flow REST API endpoints.
 * Reused by both the long-running Node server (server.ts) and the Vercel Serverless Function (api/index.ts).
 */
export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Ensure API responses are never served from stale CDN or browser caches
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Health probe (no DB probe on startup)
  app.get('/api/health', (_req, res) => {
    const configured = Boolean(
      process.env.SUPABASE_DB_URL?.trim() ||
        process.env.DATABASE_URL?.trim() ||
        process.env.SQL_HOST?.trim(),
    );
    res.json({
      ok: true,
      service: 'sht-workspace',
      timezone: 'Asia/Kolkata',
      database: dbProvider,
      configured,
    });
  });

  // Mount REST API routes
  app.use('/api/auth', authRoutes);
  app.use('/api', orgRoutes);
  app.use('/api', operationsRoutes);

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Never fall through to HTML error pages on /api/*
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled API error:', err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'Unexpected server error. Please try again.' });
  });

  return app;
}
