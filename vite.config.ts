import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { securityHeaders, securityPlugin } from './config/security.ts';

export default defineConfig(({ command, mode }) => {
  const origin = loadEnv(mode, process.cwd(), 'VITE_').VITE_RUNTIME_ORIGIN;
  let host = '/src/runtime/host.ts';
  if (command === 'build') {
    const manifest = JSON.parse(readFileSync('dist-runtime/build.json', 'utf8'));
    if (
      typeof manifest.host !== 'string' ||
      !/^\/assets\/[\w-]+\.js$/.test(manifest.host) ||
      !existsSync(resolve('dist-runtime', `.${manifest.host}`))
    )
      throw new Error('Build the separate runtime first with pnpm build.');
    host = manifest.host;
  }
  const headers = securityHeaders(false, origin, true);
  return {
    define: { __RUNTIME_HOST_ASSET__: JSON.stringify(host) },
    optimizeDeps: { entries: ['index.html'] },
    server: {
      watch: { ignored: ['**/.local/**', '**/dist-runtime/**'] },
      headers: {
        ...headers,
        'Content-Security-Policy': headers['Content-Security-Policy']
          .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
          .replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:*"),
      },
    },
    preview: { headers },
    worker: { format: 'es' },
    plugins: [
      securityPlugin(false, origin),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['fonts/*', 'icons/*'],
        manifest: {
          name: 'PyTurbo',
          short_name: 'PyTurbo',
          description: "Code Python like it's 1992.",
          theme_color: '#0000aa',
          background_color: '#000000',
          display: 'standalone',
          icons: [{ src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
        },
        workbox: {
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,woff,woff2,ttf,svg,py}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
      }),
    ],
  };
});
