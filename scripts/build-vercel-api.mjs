// Produces a Vercel Build Output API (v3) bundle in .vercel/output:
//   static/                      -> the Vite build (dist/)
//   functions/api/index.func/    -> the Express API as one self-contained Node function
//   config.json                  -> routing (static files, /api/* -> function, SPA fallback)
//
// Why: Vercel only detects functions in /api from files committed to the repo, so an
// api/index.mjs generated during the build was never deployed and every /api/* request
// (e.g. /api/auth/login) returned Vercel's own 404. The Build Output API is read after
// the build command runs, so a generated function is picked up reliably.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryPoint = path.join(rootDir, 'src', 'server', 'vercel-entry.ts');
const distDir = path.join(rootDir, 'dist');
const outputDir = path.join(rootDir, '.vercel', 'output');
const funcDir = path.join(outputDir, 'functions', 'api', 'index.func');

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html not found. Run "vite build" first.');
  }

  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(funcDir, { recursive: true });

  // 1. Static frontend
  fs.cpSync(distDir, path.join(outputDir, 'static'), { recursive: true });

  // 2. API function: bundle every dependency so the function needs no node_modules
  const esbuild = await import('esbuild');
  await esbuild.build({
    entryPoints: [entryPoint],
    outfile: path.join(funcDir, 'index.mjs'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    // Optional native add-ons that their packages load inside try/catch
    external: ['pg-native', 'bufferutil', 'utf-8-validate'],
    // Bundled CommonJS packages call require(); provide it in the ESM output
    banner: {
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
    sourcemap: false,
    logLevel: 'info',
  });

  fs.writeFileSync(
    path.join(funcDir, '.vc-config.json'),
    JSON.stringify(
      {
        runtime: 'nodejs22.x',
        handler: 'index.mjs',
        launcherType: 'Nodejs',
        shouldAddHelpers: false,
        maxDuration: 30,
      },
      null,
      2,
    ),
  );

  // 3. Routing
  fs.writeFileSync(
    path.join(outputDir, 'config.json'),
    JSON.stringify(
      {
        version: 3,
        routes: [
          // Original path is passed along so Express can route it (see vercel-entry.ts)
          { src: '^/api(/.*)?$', dest: '/api/index?__vpath=/api$1' },
          { handle: 'filesystem' },
          { src: '^/(?!api/).*', dest: '/index.html' },
        ],
      },
      null,
      2,
    ),
  );

  console.log('Vercel Build Output written to .vercel/output');
}

main().catch((err) => {
  console.error('Failed to build Vercel output:', err);
  process.exit(1);
});
