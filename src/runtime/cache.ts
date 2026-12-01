export type RuntimeCache = Pick<Cache, 'match' | 'put' | 'delete'>;

export function createRuntimeFetch(
  fetcher: typeof fetch,
  cache: Promise<RuntimeCache | undefined>,
  hashes: Readonly<Record<string, string>>,
): typeof fetch {
  const available = cache.catch(() => undefined);
  const matches = async (response: Response, expected: string): Promise<boolean> => {
    if (response.status !== 200 || response.type === 'opaque') return false;
    try {
      const bytes = await response.clone().arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return (
        Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
          '',
        ) === expected
      );
    } catch {
      return false;
    }
  };
  return async (input, init) => {
    const request = new Request(input, init);
    request.signal.throwIfAborted();
    const expected = Object.hasOwn(hashes, request.url) ? hashes[request.url] : undefined;
    // Bootstrap scripts and all other URLs use the browser's HTTP fetch/cache.
    if (!expected || request.method !== 'GET' || request.headers.has('Range'))
      return fetcher(request);
    if (!/^[0-9a-f]{64}$/.test(expected)) throw new Error('Invalid runtime integrity manifest.');
    const digestBytes = Array.from({ length: 32 }, (_, index) =>
      Number.parseInt(expected.slice(index * 2, index * 2 + 2), 16),
    );
    const sri = `sha256-${btoa(String.fromCharCode(...digestBytes))}`;
    let storage = await available;
    // Native fetch must enforce any additional or different caller SRI policy.
    if (storage && (!request.integrity || request.integrity.trim() === sri)) {
      let cached: Response | undefined;
      try {
        cached = await storage.match(request.url);
      } catch {
        storage = undefined;
      }
      if (cached) {
        const valid = await matches(cached, expected);
        request.signal.throwIfAborted();
        if (valid) return cached;
        await cached.body?.cancel().catch(() => {});
        await storage?.delete(request.url).catch(() => {});
      }
    }
    request.signal.throwIfAborted();
    const response = await fetcher(request);
    if (!(await matches(response, expected))) {
      throw new Error(
        'Python runtime data failed integrity verification. Reconnect and reset Python.',
      );
    }
    request.signal.throwIfAborted();
    await storage?.put(request.url, response.clone()).catch(() => {});
    return response;
  };
}
