import { createRuntimeFetch } from './cache';

declare const __BOOTSTRAP_ASSETS__: Record<string, string>;
declare const __BOOTSTRAP_CACHE__: string;

interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  request: Request;
  respondWith(response: Promise<Response>): void;
}
const worker = globalThis as unknown as {
  location: Location;
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', handler: (event: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', handler: (event: FetchEvent) => void): void;
};
const assets = Object.fromEntries(
  Object.entries(__BOOTSTRAP_ASSETS__).map(([path, hash]) => [
    new URL(path, worker.location.origin).href,
    hash,
  ]),
);
const verifiedFetch = createRuntimeFetch(
  fetch.bind(globalThis),
  caches.open(__BOOTSTRAP_CACHE__),
  assets,
);

worker.addEventListener('install', (event) => {
  // Only immutable, build-pinned startup code lives here. Project data never does.
  event.waitUntil(
    Promise.all(Object.keys(assets).map((url) => verifiedFetch(url, { credentials: 'omit' }))).then(
      () => worker.skipWaiting(),
    ),
  );
});
worker.addEventListener('activate', (event) => {
  event.waitUntil(worker.clients.claim());
});
worker.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (
    url.origin === worker.location.origin &&
    (url.pathname === '/' || url.pathname === '/index.html')
  ) {
    url.pathname = '/index.html';
    url.search = '';
  }
  if (!Object.hasOwn(assets, url.href)) return;
  // Hash every cache hit too: Python can access this origin's Cache Storage.
  event.respondWith(verifiedFetch(url.href, { credentials: 'omit' }));
});
