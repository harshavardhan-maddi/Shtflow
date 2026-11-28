import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryPoint = path.join(rootDir, 'src', 'server', 'vercel-entry.ts');
const outFile = path.join(rootDir, 'api', 'index.mjs');

async function main() {
  const esbuild = await import('esbuild');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });

  await esbuild.build({
    entryPoints: [entryPoint],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    packages: 'external',
    sourcemap: false,
    logLevel: 'info',
  });
}

main().catch((err) => {
  console.error('Failed to bundle Vercel API serverless function:', err);
  process.exit(1);
});
