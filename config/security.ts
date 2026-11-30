import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const template = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const base = Object.fromEntries(
  template
    .split('/assets/')[0]
    .split('\n')
    .filter((line) => line.startsWith('  '))
    .map((line) => {
      const colon = line.indexOf(':');
      return [line.slice(2, colon), line.slice(colon + 1).trim()];
    }),
);
const loopback = 'http://127.0.0.1:* http://localhost:*';

export function securityHeaders(runtime: boolean, origin?: string, local = false) {
  const headers = { ...base };
  let policy = headers['Content-Security-Policy'];
  if (runtime) {
    headers['Cross-Origin-Resource-Policy'] = 'cross-origin';
    policy = policy.replace(
      "frame-ancestors 'none'",
      `frame-ancestors https://pyturbo.pages.dev https://*.pyturbo.pages.dev${local ? ` ${loopback}` : ''}`,
    );
    policy += "; frame-src 'none'";
  } else {
    const frames = origin ? new URL(origin).origin : local ? loopback : "'none'";
    policy += `; frame-src ${frames}`;
  }
  headers['Content-Security-Policy'] = policy;
  return headers;
}

export function securityPlugin(runtime: boolean, origin?: string): Plugin {
  const local = securityHeaders(runtime, origin, true);
  let output = '';
  const middleware = (
    _request: unknown,
    response: { setHeader: (k: string, v: string) => void },
    next: () => void,
  ) => {
    for (const [name, value] of Object.entries(local)) response.setHeader(name, value);
    next();
  };
  return {
    name: 'security-headers',
    configResolved(config) {
      output = resolve(config.root, config.build.outDir);
    },
    configurePreviewServer(server) {
      // Apply headers before conditional static responses, including 304.
      server.middlewares.use(middleware);
    },
    writeBundle() {
      const headers = securityHeaders(runtime, origin);
      writeFileSync(
        resolve(output, '_headers'),
        `/*\n${Object.entries(headers)
          .map(([name, value]) => `  ${name}: ${value}`)
          .join('\n')}\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
      );
    },
  };
}
