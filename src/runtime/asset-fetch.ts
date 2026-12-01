import { RUNTIME_INTEGRITY, type RuntimeAssetRequest, type RuntimeAssetResponse } from './channel';

export function createRuntimeAssetFetch(
  network: typeof fetch,
  emit: (request: Omit<RuntimeAssetRequest, 'epoch'>) => void,
): { fetch: typeof fetch; receive(response: RuntimeAssetResponse): void } {
  let nextId = 0;
  const pending = new Map<
    number,
    {
      url: string;
      resolve(response: Response): void;
      reject(error: unknown): void;
      cleanup(): void;
    }
  >();
  return {
    fetch: async (input, init) => {
      const request = new Request(input, init);
      if (
        request.method !== 'GET' ||
        request.mode === 'no-cors' ||
        request.credentials === 'include' ||
        request.headers.has('Range') ||
        !Object.hasOwn(RUNTIME_INTEGRITY, request.url)
      )
        return network(request);
      if (request.signal.aborted) throw request.signal.reason;
      if (pending.size >= 32) throw new Error('Too many pending runtime asset requests.');
      return new Promise<Response>((resolve, reject) => {
        const id = ++nextId;
        const cleanup = () => request.signal.removeEventListener('abort', aborted);
        const aborted = () => {
          pending.delete(id);
          cleanup();
          reject(request.signal.reason);
        };
        request.signal.addEventListener('abort', aborted, { once: true });
        pending.set(id, { url: request.url, resolve, reject, cleanup });
        try {
          emit({ type: 'asset-request', id, url: request.url, integrity: request.integrity });
        } catch (error) {
          pending.delete(id);
          cleanup();
          reject(error);
        }
      });
    },
    receive(response) {
      const request = pending.get(response.id);
      if (!request || request.url !== response.url) return;
      pending.delete(response.id);
      request.cleanup();
      if (response.error !== undefined) request.reject(new Error(response.error));
      else {
        try {
          request.resolve(
            new Response(response.data, {
              headers: {
                'Content-Type': response.contentType,
                'Content-Length': String(response.data.byteLength),
              },
            }),
          );
        } catch (error) {
          request.reject(error);
        }
      }
    },
  };
}
