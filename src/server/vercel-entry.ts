import { createApiApp } from './app.ts';

// Source entry point compiled into api/index.mjs for Vercel Serverless Functions
const app = createApiApp();

export default app;
