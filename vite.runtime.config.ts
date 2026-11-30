import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { securityHeaders, securityPlugin } from './config/security.ts';

export default defineConfig({
  root: fileURLToPath(new URL('./runtime', import.meta.url)),
  publicDir: false,
  resolve: {
    alias: [
      { find: /^\/src\//, replacement: `${fileURLToPath(new URL('./src', import.meta.url))}/` },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 4186,
    strictPort: true,
    watch: { ignored: ['**/.local/**', '**/dist/**', '**/dist-runtime/**'] },
    headers: securityHeaders(true, undefined, true),
    fs: {
      allow: ['src', 'runtime', 'node_modules'].map((path) =>
        fileURLToPath(new URL(`./${path}`, import.meta.url)),
      ),
    },
  },
  preview: { host: '127.0.0.1', port: 4186, strictPort: true },
  build: {
    outDir: fileURLToPath(new URL('./dist-runtime', import.meta.url)),
    emptyOutDir: true,
  },
  worker: { format: 'es' },
  plugins: [securityPlugin(true)],
});
