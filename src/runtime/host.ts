import {
  parseRuntimeReply,
  parseRuntimeRequest,
  RUNTIME_PROTOCOL,
  type RuntimeReply,
  type RuntimeRequest,
  trustedEditorOrigin,
} from './channel';
import {
  DEBUG_CAPACITY,
  encodeMailbox,
  INPUT_CAPACITY,
  type SharedChannels,
  type WorkerCommand,
} from './protocol';

/** The relay owns shared memory; only ordinary messages cross to the editor. */
class RuntimeHost {
  private worker?: Worker;
  private shared?: SharedChannels;
  private control?: Int32Array;
  private ready = false;
  private running = false;
  private stopping = false;
  private epoch = 0;
  private scope?: string;
  private pending?: Extract<RuntimeRequest, { type: 'execute' }>;
  private readonly assets = new Set<number>();
  private stopTimer?: ReturnType<typeof setTimeout>;
  private disposed = false;

  constructor(
    private readonly port: MessagePort,
    private readonly session: string,
  ) {
    port.onmessage = ({ data }) => {
      if (data?.protocol !== RUNTIME_PROTOCOL || data.session !== session) return;
      const request = parseRuntimeRequest(data.request);
      if (!request) {
        this.fail('The editor sent an invalid runtime request.');
        return;
      }
      try {
        this.receive(request);
      } catch (error) {
        this.fail(error instanceof Error ? error.message : 'Runtime request failed.');
      }
    };
    port.start();
    this.emit({
      type: 'connected',
      isolated: this.isolated,
      build: new URL(import.meta.url).pathname,
    });
    void offlineReady.then(() => {
      if (!this.disposed) this.restart();
    });
  }

  private get isolated(): boolean {
    return crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined';
  }

  private emit(event: RuntimeReply): void {
    this.port.postMessage({ protocol: RUNTIME_PROTOCOL, session: this.session, event });
  }

  private restart(): void {
    clearTimeout(this.stopTimer);
    this.worker?.terminate();
    this.ready = false;
    this.running = false;
    this.stopping = false;
    this.assets.clear();
    this.epoch++;
    this.shared = this.isolated
      ? {
          control: new SharedArrayBuffer(16),
          stdin: new SharedArrayBuffer(INPUT_CAPACITY),
          debug: new SharedArrayBuffer(DEBUG_CAPACITY),
          interrupt: new SharedArrayBuffer(4),
        }
      : undefined;
    this.control = this.shared ? new Int32Array(this.shared.control) : undefined;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    this.emit({ type: 'status', status: 'loading', message: 'Loading Python…' });
    worker.onmessage = ({ data }) => {
      if (this.worker !== worker) return;
      const event = parseRuntimeReply(
        data?.type === 'asset-request' ? { ...data, epoch: this.epoch } : data,
      );
      if (!event || event.type === 'connected') {
        this.fail('Python sent an invalid runtime event.');
        return;
      }
      if (event.type === 'asset-request') {
        if (this.assets.size >= 32 || this.assets.has(event.id)) {
          this.fail('Too many runtime asset requests.');
          return;
        }
        this.assets.add(event.id);
        this.emit(event);
        return;
      }
      if (event.type === 'ready') {
        this.ready = true;
        this.emit(event);
        const request = this.pending;
        this.pending = undefined;
        if (request) this.execute(request);
        return;
      }
      if (event.type === 'complete' || event.type === 'compiled' || event.type === 'repl') {
        this.running = false;
        if (this.stopping) {
          this.stopped();
          return;
        }
      }
      if (event.type === 'status' && event.status === 'error') this.running = false;
      this.emit(event);
    };
    worker.onerror = (event) => {
      if (this.worker === worker) this.fail(event.message || 'Python worker failed to load.');
    };
    worker.postMessage({
      type: 'init',
      shared: this.shared,
      bridgeAssets: true,
      epoch: this.epoch,
    } satisfies WorkerCommand);
  }

  private receive(request: RuntimeRequest): void {
    if (request.type === 'asset-response') {
      if (request.epoch !== this.epoch || !this.assets.delete(request.id)) return;
      this.worker?.postMessage(request, request.data ? [request.data] : []);
    } else if (request.type === 'execute') {
      if (this.running)
        throw new Error('Stop the current program before starting another command.');
      const next = JSON.stringify([
        request.project.entry,
        Object.keys(request.project.files).sort(),
      ]);
      if (!this.worker || (this.scope !== undefined && this.scope !== next)) {
        this.pending = request;
        this.scope = next;
        this.restart();
      } else {
        this.scope = next;
        if (!this.ready) this.pending = request;
        else this.execute(request);
      }
    } else if (request.type === 'input') {
      if (!this.shared || !this.control) return;
      const bytes = new TextEncoder().encode(`${request.value}\n`);
      new Uint8Array(this.shared.stdin).set(bytes);
      Atomics.store(this.control, 1, bytes.length);
      Atomics.store(this.control, 0, 1);
      Atomics.notify(this.control, 0);
    } else if (request.type === 'debug') {
      if (!this.shared || !this.control || Atomics.load(this.control, 2) !== 0) return;
      const bytes = encodeMailbox(request.command, DEBUG_CAPACITY);
      new Uint8Array(this.shared.debug).set(bytes);
      Atomics.store(this.control, 3, bytes.length);
      Atomics.store(this.control, 2, 1);
      Atomics.notify(this.control, 2);
    } else {
      this.pending = undefined;
      this.stopping = true;
      if (!this.shared || !this.control) {
        this.stopped();
        return;
      }
      Atomics.store(new Int32Array(this.shared.interrupt), 0, 2);
      Atomics.store(this.control, 0, -1);
      Atomics.store(this.control, 2, -1);
      Atomics.notify(this.control, 0);
      Atomics.notify(this.control, 2);
      clearTimeout(this.stopTimer);
      this.stopTimer = setTimeout(() => this.stopped(), 1500);
    }
  }

  private stopped(): void {
    this.disposeWorker();
    this.emit({ type: 'complete', ok: false });
    this.emit({ type: 'status', status: 'ready', message: 'Program stopped with an error' });
  }

  private execute(request: Extract<RuntimeRequest, { type: 'execute' }>): void {
    const { project, command } = request;
    this.control?.fill(0);
    if (this.shared) new Int32Array(this.shared.interrupt).fill(0);
    this.running = true;
    let action: WorkerCommand;
    switch (command.type) {
      case 'run':
        if (project.entry === null) throw new Error('Choose a program to run.');
        if (command.debug && !this.shared)
          throw new Error('The debugger requires cross-origin isolation.');
        action = { ...command, files: project.files, filename: project.entry };
        break;
      case 'compile':
        if (project.entry === null) throw new Error('Choose a program to compile.');
        action = { ...command, files: project.files, filename: project.entry };
        break;
      default:
        action = { ...command, files: project.files };
    }
    this.worker?.postMessage(action);
  }

  private fail(message: string): void {
    this.disposeWorker();
    this.emit({ type: 'complete', ok: false });
    this.emit({ type: 'status', status: 'error', message: message.slice(0, 65536) });
  }

  private disposeWorker(): void {
    clearTimeout(this.stopTimer);
    this.worker?.terminate();
    this.worker = undefined;
    this.ready = false;
    this.running = false;
    this.pending = undefined;
    this.assets.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.disposeWorker();
    this.port.close();
  }
}

let host: RuntimeHost | undefined;
const offlineReady =
  import.meta.env.PROD && 'serviceWorker' in navigator
    ? new Promise<void>((resolve) => {
        // Offline caching is optional. An install failure must not hang Python.
        const timer = setTimeout(resolve, 15000);
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        void navigator.serviceWorker
          .register('/sw.js')
          .then((registration) => {
            const installing = registration.installing;
            installing?.addEventListener('statechange', () => {
              if (installing.state === 'redundant') done();
            });
            if (installing?.state === 'redundant') done();
            void navigator.serviceWorker.ready.then(done, done);
          })
          .catch(done);
      })
    : Promise.resolve();
const editor = new URLSearchParams(location.search).get('editor');
window.addEventListener('message', (event) => {
  if (
    host ||
    event.source !== parent ||
    event.origin !== editor ||
    !trustedEditorOrigin(event.origin, location.origin)
  )
    return;
  const data = event.data;
  if (
    data?.type !== 'connect' ||
    data.protocol !== RUNTIME_PROTOCOL ||
    typeof data.session !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(data.session) ||
    event.ports.length !== 1
  )
    return;
  host = new RuntimeHost(event.ports[0], data.session);
});
window.addEventListener('pagehide', () => host?.dispose());
if (parent === window) document.body.textContent = 'Open PyTurbo to use the editor.';
