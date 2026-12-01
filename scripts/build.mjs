import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';

const { values } = parseArgs({ options: { outDir: { type: 'string' } } });

// Pair editor previews with the runtime built from the same Git branch.
// A manual origin takes precedence for a pinned deployment or self-hosting.
const { CF_PAGES, CF_PAGES_BRANCH, CF_PAGES_URL, VITE_RUNTIME_ORIGIN } = process.env;
if (CF_PAGES === '1' && CF_PAGES_URL && !VITE_RUNTIME_ORIGIN) {
  const host = new URL(CF_PAGES_URL).hostname;
  if (host === 'pyturbo.pages.dev' || host.endsWith('.pyturbo.pages.dev')) {
    if (!CF_PAGES_BRANCH) throw new Error('Cloudflare Pages did not report the build branch.');
    // Pages truncates Git branch aliases to 28 characters in these projects.
    const alias = CF_PAGES_BRANCH.toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .slice(0, 28)
      .replace(/-+$/, '');
    if (!/^[a-z0-9]/.test(alias))
      throw new Error('Set VITE_RUNTIME_ORIGIN explicitly for this Pages branch.');
    process.env.VITE_RUNTIME_ORIGIN =
      CF_PAGES_BRANCH === 'main'
        ? 'https://pyturbo-runtime.pages.dev'
        : `https://${alias}.pyturbo-runtime.pages.dev`;
  }
}

await build({ configFile: resolve('vite.runtime.config.ts') });
const html = await readFile('dist-runtime/index.html', 'utf8');
const host = html.match(/<script\b[^>]*\bsrc="(\/assets\/[^"?]+\.js)"/)?.[1];
if (!host) throw new Error('The runtime build has no versioned host entry.');
await writeFile('dist-runtime/build.json', `${JSON.stringify({ host })}\n`);
const assets = {};
for (const file of [
  'index.html',
  ...(await readdir('dist-runtime/assets')).map((name) => `assets/${name}`),
]) {
  // Pages serves index.html at the root URL. Cache the response without a redirect.
  const pathname = file === 'index.html' ? '/' : `/${file}`;
  assets[pathname] = createHash('sha256')
    .update(await readFile(`dist-runtime/${file}`))
    .digest('hex');
}
const integrity = JSON.parse(await readFile('src/runtime/integrity.json', 'utf8'));
for (const file of ['pyodide.mjs', 'pyodide.asm.mjs']) {
  const url = `https://cdn.jsdelivr.net/pyodide/v314.0.7/full/${file}`;
  assets[url] = integrity[url];
}
const revision = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 16);
await build({
  configFile: false,
  publicDir: false,
  define: {
    __BOOTSTRAP_ASSETS__: JSON.stringify(assets),
    __BOOTSTRAP_CACHE__: JSON.stringify(`pyturbo-bootstrap-${revision}`),
  },
  build: {
    outDir: 'dist-runtime',
    emptyOutDir: false,
    lib: {
      entry: resolve('src/runtime/offline.ts'),
      name: 'PyTurboOffline',
      formats: ['iife'],
      fileName: () => 'sw.js',
    },
  },
});
await build({
  configFile: resolve('vite.config.ts'),
  ...(values.outDir ? { build: { outDir: values.outDir } } : {}),
});
