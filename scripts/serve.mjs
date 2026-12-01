import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createServer, preview } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: 'string', default: '127.0.0.1' },
    port: { type: 'string' },
    strictPort: { type: 'boolean', default: false },
    outDir: { type: 'string' },
  },
});
if (positionals.length !== 1 || !['dev', 'preview'].includes(positionals[0]))
  throw new Error('Choose dev or preview.');
const development = positionals[0] === 'dev';
const servers = [];
async function close() {
  await Promise.allSettled(servers.map((server) => server.close()));
}
try {
  const runtimeConfig = { configFile: resolve('vite.runtime.config.ts') };
  const runtime = development ? await createServer(runtimeConfig) : await preview(runtimeConfig);
  servers.push(development ? runtime : runtime.httpServer);
  if (development) await runtime.listen();
  runtime.printUrls();
  const options = {
    host: values.host,
    ...(values.port ? { port: Number(values.port) } : {}),
    strictPort: values.strictPort,
  };
  const editorConfig = {
    configFile: resolve('vite.config.ts'),
    ...(values.outDir ? { build: { outDir: values.outDir } } : {}),
    [development ? 'server' : 'preview']: options,
  };
  const editor = development ? await createServer(editorConfig) : await preview(editorConfig);
  servers.push(development ? editor : editor.httpServer);
  if (development) await editor.listen();
  editor.printUrls();
} catch (error) {
  await close();
  throw error;
}
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    await close();
    process.exit(0);
  });
