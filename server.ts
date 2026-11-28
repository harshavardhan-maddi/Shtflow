import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApiApp } from './src/server/app.ts';
import { realtimeHub } from './src/server/realtime.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_PROD = process.env.NODE_ENV === 'production';

function getCliArg(names: string[]): string | undefined {
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (names.includes(arg) && process.argv[i + 1]) {
      return process.argv[i + 1];
    }
    for (const name of names) {
      if (arg.startsWith(`${name}=`)) {
        return arg.slice(name.length + 1);
      }
    }
  }
  return undefined;
}

function resolvePort(): number {
  const cliPort = Number(getCliArg(['--port', '-p']));
  if (Number.isInteger(cliPort) && cliPort > 0) {
    return cliPort;
  }
  if (!IS_PROD) {
    const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isInteger(defaultAppPort) && defaultAppPort > 0) {
      return defaultAppPort;
    }
    return 3000;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0) {
    return envPort;
  }
  return 3000;
}

function resolveHost(): string {
  return getCliArg(['--host', '-h']) || '0.0.0.0';
}

const PORT = resolvePort();
const HOST = resolveHost();

async function startServer() {
  const app = createApiApp();

  const server = http.createServer(app);
  realtimeHub.attach(server);

  let viteServer: { close: () => Promise<void> } | null = null;

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`SHT Flow server running on http://${HOST}:${PORT}`);
  });

  const shutdown = async () => {
    try {
      await viteServer?.close();
    } catch {
      // ignore
    }
    server.close(() => process.exit(0));
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start SHT Flow server:', err);
  process.exit(1);
});
