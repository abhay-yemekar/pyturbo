import { createRuntimeFetch } from './cache';
import {
  type ExecutionAction,
  type ExecutionProject,
  MAX_RUNTIME_ASSET_BYTES,
  parseRuntimeReply,
  parseRuntimeRequest,
  RUNTIME_INTEGRITY,
  RUNTIME_PROTOCOL,
  type RuntimeAssetRequest,
  type RuntimeAssetResponse,
  type RuntimeReply,
  type RuntimeRequest,
} from './channel';
import {
  type DebugCommand,
  type DebugOptions,
  INPUT_CAPACITY,
  type RuntimeEvent,
} from './protocol';

export * from './protocol';

declare const __RUNTIME_HOST_ASSET__: string | null;

/** Editor-side interface. Python and its shared buffers belong to another origin. */
export class PythonRuntime {
  private frame?: HTMLIFrameElement;
  private port?: MessagePort;
  private session = '';
  private ready = false;
  private busy = false;
  private connected = false;
  private sharedAvailable?: boolean;
  private pending?: Extract<RuntimeRequest, { type: 'execute' }>;
  private startupTimer?: ReturnType<typeof setTimeout>;
  private assetEpoch = 0;
  private readonly assetJobs = new Map<string, AbortController>();
  private readonly fetchAsset = createRuntimeFetch(
    globalThis.fetch.bind(globalThis),
    Promise.resolve()
      .then(() => globalThis.caches?.open('pyturbo-runtime-314.0.7-verified'))
      .catch(() => undefined),
    RUNTIME_INTEGRITY,
  );
  private output: { type: 'stdout' | 'stderr'; text: string }[] = [];
  private outputSize = 0;
  private outputFrame = 0;

  constructor(private readonly onEvent: (event: RuntimeEvent) => void) {}

  get isolated(): boolean {
    return (
      this.sharedAvailable ??
      (typeof SharedArrayBuffer !== 'undefined' && globalThis.crossOriginIsolated)
    );
  }

  get running(): boolean {
    return this.busy;
  }

  start(): void {
    if (this.frame) return;
    this.ready = false;
    this.onEvent({ type: 'status', status: 'loading', message: 'Loading Python…' });
    try {
      const configured = import.meta.env.VITE_RUNTIME_ORIGIN;
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      if (!configured && !loopback)
        throw new Error('The Python execution origin is not configured.');
      const runtime = new URL(configured || `http://${location.hostname}:4186`);
      if (
        runtime.pathname !== '/' ||
        runtime.search ||
        runtime.hash ||
        runtime.username ||
        runtime.password ||
        runtime.origin === location.origin
      )
        throw new Error('Python requires a separate execution origin.');
      if (
        runtime.protocol !== 'https:' &&
        !['localhost', '127.0.0.1', '[::1]'].includes(runtime.hostname)
      )
        throw new Error('The Python execution origin must use HTTPS.');
      const frame = document.createElement('iframe');
      const session = crypto.randomUUID();
      this.session = session;
      this.frame = frame;
      frame.hidden = true;
      frame.tabIndex = -1;
      frame.title = 'Python execution runtime';
      frame.setAttribute('aria-hidden', 'true');
      frame.allow = 'cross-origin-isolated';
      const source = new URL('/index.html', runtime);
      source.searchParams.set('editor', location.origin);
      if (__RUNTIME_HOST_ASSET__) source.searchParams.set('build', __RUNTIME_HOST_ASSET__);
      frame.src = source.href;
      frame.onload = () => {
        if (this.frame !== frame) return;
        this.port?.close();
        const channel = new MessageChannel();
        this.port = channel.port1;
        channel.port1.onmessage = ({ data }) => {
          if (
            this.frame !== frame ||
            this.session !== session ||
            data?.protocol !== RUNTIME_PROTOCOL ||
            data.session !== session
          )
            return;
          const reply = parseRuntimeReply(data.event);
          if (!reply) {
            this.fail('The execution runtime sent an invalid message.');
            return;
          }
          this.receive(reply);
        };
        channel.port1.start();
        frame.contentWindow?.postMessage(
          { type: 'connect', protocol: RUNTIME_PROTOCOL, session },
          runtime.origin,
          [channel.port2],
        );
      };
      this.startupTimer = setTimeout(
        () => this.fail('The Python execution runtime could not connect. Reset Python to retry.'),
        20000,
      );
      document.body.append(frame);
    } catch (error) {
      this.fail(error instanceof Error ? error.message : 'Python runtime failed to start.');
    }
  }

  run(
    files: Record<string, string>,
    filename: string,
    args: string[] = [],
    debug?: DebugOptions,
    stdin?: string,
  ): void {
    if (debug && !this.isolated) {
      this.onEvent({
        type: 'status',
        status: 'error',
        message:
          'The debugger requires cross-origin isolation. Use a server with COOP/COEP headers.',
      });
      return;
    }
    this.execute({ type: 'run', args, debug, stdin }, { files, entry: filename });
  }

  compile(files: Record<string, string>, filename: string, all = false): void {
    this.execute({ type: 'compile', all }, { files, entry: filename });
  }

  install(
    packages: string[],
    files: Record<string, string> = {},
    entry: string | null = null,
  ): void {
    if (packages.length) this.execute({ type: 'install', packages }, { files, entry });
  }

  repl(source: string, files: Record<string, string> = {}, entry: string | null = null): void {
    this.execute({ type: 'repl', source }, { files, entry });
  }

  input(value: string): void {
    if (new TextEncoder().encode(`${value}\n`).length > INPUT_CAPACITY) {
      this.onEvent({
        type: 'status',
        status: 'input',
        message: 'Input line is too long (maximum 64 KiB).',
      });
      return;
    }
    this.post({ type: 'input', value });
  }

  debugCommand(command: DebugCommand, payload: Record<string, unknown> = {}): void {
    const request = parseRuntimeRequest({ type: 'debug', command: { command, ...payload } });
    if (request) this.post(request);
    else
      this.onEvent({
        type: 'status',
        status: 'paused',
        message: 'Debugger command exceeds its supported limits.',
      });
  }

  stop(): void {
    this.pending = undefined;
    this.post({ type: 'stop' });
  }

  reset(): void {
    this.dispose();
    this.flushOutput();
    this.onEvent({ type: 'complete', ok: false });
    this.start();
  }

  private execute(command: ExecutionAction, project: ExecutionProject): void {
    if (this.busy) return;
    const request = parseRuntimeRequest({ type: 'execute', command, project });
    if (request?.type !== 'execute') {
      this.fail(
        'Invalid execution project. Use relative names, at most 100 files, 5 MiB per file and 32 MiB total.',
      );
      return;
    }
    this.busy = true;
    this.pending = request;
    this.start();
    if (this.ready) {
      this.pending = undefined;
      this.post(request);
    }
  }

  private post(request: RuntimeRequest, transfer: Transferable[] = []): void {
    if (!this.port || !this.connected) return;
    this.port.postMessage({ protocol: RUNTIME_PROTOCOL, session: this.session, request }, transfer);
  }

  private receive(event: RuntimeReply): void {
    if (event.type === 'connected') {
      if (__RUNTIME_HOST_ASSET__ && event.build !== __RUNTIME_HOST_ASSET__) {
        this.fail(
          'The editor and Python runtime versions differ. Save and reload the app to update.',
        );
        return;
      }
      clearTimeout(this.startupTimer);
      this.connected = true;
      this.sharedAvailable = event.isolated;
      return;
    }
    if (event.type === 'asset-request') {
      void this.asset(event);
      return;
    }
    if (event.type === 'stdout' || event.type === 'stderr') {
      this.queueOutput(event);
      return;
    }
    this.flushOutput();
    if (event.type === 'ready') {
      this.ready = true;
      const pending = this.pending;
      this.pending = undefined;
      if (pending) this.post(pending);
    }
    if (event.type === 'complete' || event.type === 'compiled' || event.type === 'repl')
      this.busy = false;
    if (event.type === 'status' && event.status === 'loading') this.ready = false;
    if (event.type === 'status' && event.status === 'error') {
      this.dispose();
    }
    this.onEvent(event);
  }

  private async asset(request: RuntimeAssetRequest): Promise<void> {
    if (request.epoch < this.assetEpoch) return;
    if (request.epoch > this.assetEpoch) {
      this.abortAssets();
      this.assetEpoch = request.epoch;
    }
    const key = `${this.session}:${request.epoch}:${request.id}`;
    if (this.assetJobs.size >= 32 || this.assetJobs.has(key)) {
      this.fail('Too many runtime downloads. Reset Python to retry.');
      return;
    }
    const controller = new AbortController();
    const session = this.session;
    this.assetJobs.set(key, controller);
    const timer = setTimeout(() => controller.abort(), 120000);
    try {
      const response = await this.fetchAsset(request.url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        integrity: request.integrity || undefined,
        signal: controller.signal,
      });
      const data = await response.arrayBuffer();
      if (data.byteLength > MAX_RUNTIME_ASSET_BYTES)
        throw new Error('Runtime asset exceeds the supported transfer size.');
      if (session !== this.session || request.epoch !== this.assetEpoch) return;
      const reply: RuntimeAssetResponse = {
        type: 'asset-response',
        id: request.id,
        epoch: request.epoch,
        url: request.url,
        data,
        contentType: response.headers.get('Content-Type') || 'application/octet-stream',
      };
      this.post(reply, [data]);
    } catch (error) {
      if (session === this.session && request.epoch === this.assetEpoch)
        this.post({
          type: 'asset-response',
          id: request.id,
          epoch: request.epoch,
          url: request.url,
          error: String(error).slice(0, 65536),
        });
    } finally {
      clearTimeout(timer);
      this.assetJobs.delete(key);
    }
  }

  private abortAssets(): void {
    for (const controller of this.assetJobs.values()) controller.abort();
    this.assetJobs.clear();
  }

  private dispose(): void {
    clearTimeout(this.startupTimer);
    this.abortAssets();
    this.port?.close();
    this.port = undefined;
    this.frame?.remove();
    this.frame = undefined;
    this.session = '';
    this.ready = false;
    this.connected = false;
    this.sharedAvailable = undefined;
    this.busy = false;
    this.pending = undefined;
    this.assetEpoch = 0;
  }

  private fail(message: string): void {
    this.dispose();
    this.flushOutput();
    this.onEvent({ type: 'complete', ok: false });
    this.onEvent({ type: 'status', status: 'error', message });
  }

  private queueOutput(event: { type: 'stdout' | 'stderr'; text: string }): void {
    this.output.push(event);
    this.outputSize += event.text.length;
    while (this.outputSize > 131072 && this.output.length > 1)
      this.outputSize -= this.output.shift()?.text.length ?? 0;
    if (!this.outputFrame) this.outputFrame = requestAnimationFrame(() => this.flushOutput());
  }

  private flushOutput(): void {
    cancelAnimationFrame(this.outputFrame);
    this.outputFrame = 0;
    for (const event of this.output) this.onEvent(event);
    this.output = [];
    this.outputSize = 0;
  }
}
