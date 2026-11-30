import { describe, expect, it, vi } from 'vitest';
import { createRuntimeAssetFetch } from '../../src/runtime/asset-fetch';
import type { RuntimeAssetRequest } from '../../src/runtime/channel';

const url = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/pyodide.asm.wasm';

describe('runtime asset fetch adapter', () => {
  it('requests only the approved asset and reconstructs its transferred bytes', async () => {
    const emit = vi.fn<(request: Omit<RuntimeAssetRequest, 'epoch'>) => void>();
    const network = vi.fn<typeof fetch>();
    const adapter = createRuntimeAssetFetch(network, emit);
    const pending = adapter.fetch(url);
    expect(emit).toHaveBeenCalledTimes(1);
    const request = emit.mock.calls[0][0];
    expect(request.url).toBe(url);
    adapter.receive({
      type: 'asset-response',
      epoch: 1,
      id: request.id,
      url,
      contentType: 'application/wasm',
      data: new Uint8Array([0, 97, 115, 109]).buffer,
    });
    const response = await pending;
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0, 97, 115, 109]));
    expect(response.headers.get('Content-Type')).toBe('application/wasm');
    expect(network).not.toHaveBeenCalled();
  });

  it('ignores a mismatched reply and accepts the matching request', async () => {
    const emit = vi.fn<(request: Omit<RuntimeAssetRequest, 'epoch'>) => void>();
    const adapter = createRuntimeAssetFetch(vi.fn<typeof fetch>(), emit);
    const pending = adapter.fetch(url);
    expect(emit).toHaveBeenCalledTimes(1);
    const request = emit.mock.calls[0][0];
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    adapter.receive({
      type: 'asset-response',
      epoch: 1,
      id: request.id,
      url: 'https://example.test/other',
      error: 'wrong reply',
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    adapter.receive({
      type: 'asset-response',
      epoch: 1,
      id: request.id,
      url,
      contentType: 'application/wasm',
      data: new ArrayBuffer(0),
    });
    await pending;
  });

  it('surfaces cache/network errors and supports aborting a request', async () => {
    const emit = vi.fn<(request: Omit<RuntimeAssetRequest, 'epoch'>) => void>();
    const adapter = createRuntimeAssetFetch(vi.fn<typeof fetch>(), emit);
    const pending = adapter.fetch(url);
    expect(emit).toHaveBeenCalledTimes(1);
    const request = emit.mock.calls[0][0];
    adapter.receive({
      type: 'asset-response',
      epoch: 1,
      id: request.id,
      url,
      error: 'offline runtime asset unavailable',
    });
    await expect(pending).rejects.toThrow('offline runtime asset unavailable');
    const controller = new AbortController();
    const aborted = adapter.fetch(url, { signal: controller.signal });
    const assertion = expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await assertion;
  });

  it('leaves bootstrap, unknown URLs and non-GET requests on the native fetch path', async () => {
    const network = vi.fn<typeof fetch>().mockImplementation(async () => new Response('native'));
    const emit = vi.fn();
    const adapter = createRuntimeAssetFetch(network, emit);
    for (const resource of ['https://runtime.example/worker.js', 'https://example.test/file']) {
      expect(await (await adapter.fetch(resource)).text()).toBe('native');
    }
    await adapter.fetch(url, { method: 'POST' });
    expect(emit).not.toHaveBeenCalled();
    expect(network).toHaveBeenCalledTimes(3);
  });
});
