import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createRuntimeFetch, type RuntimeCache } from '../../src/runtime/cache';

const url = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/python_stdlib.zip';
const source = 'synthetic trusted runtime bytes';
const hashes = { [url]: createHash('sha256').update(source).digest('hex') };

function memoryCache() {
  const values = new Map<string, Response>();
  const key = (request: RequestInfo | URL) =>
    typeof request === 'string' ? request : request instanceof URL ? request.href : request.url;
  const cache: RuntimeCache = {
    match: vi.fn(async (request) => values.get(key(request))?.clone()),
    put: vi.fn(async (request, response) => {
      values.set(key(request), response.clone());
    }),
    delete: vi.fn(async (request) => values.delete(key(request))),
  };
  return { values, cache };
}

describe('verified runtime data cache', () => {
  it('rejects a cancelled download even when verified bytes are already cached', async () => {
    const { values, cache } = memoryCache();
    values.set(url, new Response(source));
    const controller = new AbortController();
    controller.abort();
    const cachedFetch = createRuntimeFetch(fetch, Promise.resolve(cache), hashes);
    await expect(cachedFetch(url, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('uses a verified cached response offline without contacting the network', async () => {
    const { values, cache } = memoryCache();
    values.set(url, new Response(source));
    const network = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    const cachedFetch = createRuntimeFetch(network, Promise.resolve(cache), hashes);
    expect(await (await cachedFetch(url)).text()).toBe(source);
    expect(network).not.toHaveBeenCalled();
  });

  it('populates the cache only after checking the downloaded bytes', async () => {
    const { cache } = memoryCache();
    const network = vi.fn<typeof fetch>().mockImplementation(async () => new Response(source));
    const cachedFetch = createRuntimeFetch(network, Promise.resolve(cache), hashes);
    expect(await (await cachedFetch(url)).text()).toBe(source);
    expect(await (await cachedFetch(url)).text()).toBe(source);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('repairs poisoned data from verified network bytes', async () => {
    const { values, cache } = memoryCache();
    values.set(url, new Response('synthetic corrupt cached bytes'));
    const network = vi.fn<typeof fetch>().mockImplementation(async () => new Response(source));
    const cachedFetch = createRuntimeFetch(network, Promise.resolve(cache), hashes);
    expect(await (await cachedFetch(url)).text()).toBe(source);
    expect(await values.get(url)?.clone().text()).toBe(source);
  });

  it('rejects poisoned offline data and mismatched network data', async () => {
    const { values, cache } = memoryCache();
    values.set(url, new Response('synthetic corrupt cached bytes'));
    const offline = createRuntimeFetch(
      vi.fn<typeof fetch>().mockRejectedValue(new Error('offline')),
      Promise.resolve(cache),
      hashes,
    );
    await expect(offline(url)).rejects.toThrow('offline');
    const corrupt = createRuntimeFetch(
      vi.fn<typeof fetch>().mockResolvedValue(new Response('wrong downloaded bytes')),
      Promise.resolve(undefined),
      hashes,
    );
    await expect(corrupt(url)).rejects.toThrow(/integrity/i);
  });

  it('never serves bootstrap or unrelated URLs from execution-writable cache storage', async () => {
    const { cache } = memoryCache();
    const network = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => new Response('network only'));
    const cachedFetch = createRuntimeFetch(network, Promise.resolve(cache), hashes);
    expect(await (await cachedFetch('https://runtime.example/worker.js')).text()).toBe(
      'network only',
    );
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('continues online when storage is unavailable or a cache write fails', async () => {
    const network = vi.fn<typeof fetch>().mockImplementation(async () => new Response(source));
    const unavailable = createRuntimeFetch(
      network,
      Promise.reject(new Error('storage blocked')),
      hashes,
    );
    expect(await (await unavailable(url)).text()).toBe(source);
    const { cache } = memoryCache();
    vi.mocked(cache.put).mockRejectedValue(new Error('quota'));
    const full = createRuntimeFetch(network, Promise.resolve(cache), hashes);
    expect(await (await full(url)).text()).toBe(source);
  });

  it('preserves a caller integrity requirement instead of bypassing it with a cached body', async () => {
    const { values, cache } = memoryCache();
    values.set(url, new Response(source));
    const network = vi.fn<typeof fetch>().mockRejectedValue(new Error('caller integrity mismatch'));
    const cachedFetch = createRuntimeFetch(network, Promise.resolve(cache), hashes);
    await expect(
      cachedFetch(new Request(url, { integrity: 'sha512-deliberately-different' })),
    ).rejects.toThrow('caller integrity mismatch');
  });
});
