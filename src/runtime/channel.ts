import integrity from './integrity.json';
import {
  DEBUG_CAPACITY,
  type DebugCommand,
  type DebugOptions,
  INPUT_CAPACITY,
  projectPath,
  type RuntimeEvent,
} from './protocol';

export const RUNTIME_PROTOCOL = 1;
export const MAX_PROJECT_FILES = 100;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PROJECT_BYTES = 32 * 1024 * 1024;
export const MAX_RUNTIME_ASSET_BYTES = 128 * 1024 * 1024;
export const RUNTIME_INTEGRITY: Readonly<Record<string, string>> = Object.freeze(integrity);

export interface RuntimeAssetRequest {
  type: 'asset-request';
  id: number;
  epoch: number;
  url: string;
  integrity: string;
}

export type RuntimeAssetResponse = {
  type: 'asset-response';
  id: number;
  epoch: number;
  url: string;
} & (
  | { data: ArrayBuffer; contentType: string; error?: never }
  | { error: string; data?: never; contentType?: never }
);

export interface ExecutionProject {
  entry: string | null;
  files: Record<string, string>;
}

export interface DebugMailbox {
  command: DebugCommand;
  expression?: string;
  modify?: boolean;
  watches?: string[];
  cursor?: number;
  breakpoints?: number[];
}

export type ExecutionAction =
  | { type: 'run'; args: string[]; debug?: DebugOptions; stdin?: string }
  | { type: 'compile'; all: boolean }
  | { type: 'install'; packages: string[] }
  | { type: 'repl'; source: string };

export type RuntimeRequest =
  | { type: 'execute'; project: ExecutionProject; command: ExecutionAction }
  | { type: 'input'; value: string }
  | { type: 'debug'; command: DebugMailbox }
  | RuntimeAssetResponse
  | { type: 'stop' };

export type RuntimeReply =
  | RuntimeEvent
  | RuntimeAssetRequest
  | { type: 'connected'; isolated: boolean; build: string };

const encoder = new TextEncoder();
function invalid(): never {
  throw new Error('Invalid runtime message.');
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown, maximum = 65536): string {
  if (typeof value !== 'string' || value.length > maximum) invalid();
  return value;
}
function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') invalid();
  return value;
}
function runtimeAssetURL(value: unknown): string {
  const url = text(value, 2048);
  if (!Object.hasOwn(RUNTIME_INTEGRITY, url)) invalid();
  return url;
}
function integer(value: unknown, minimum = 0): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > 2147483647
  )
    invalid();
  return value;
}
function list<T>(value: unknown, maximum: number, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > maximum) invalid();
  return Array.from(value, read);
}
function choice<T extends string>(value: unknown, options: readonly T[]): T {
  if (typeof value !== 'string' || !options.includes(value as T)) invalid();
  return value as T;
}
function filename(value: unknown): string {
  const name = text(value, 240);
  if (
    !name ||
    name.includes('\\') ||
    name.includes(':') ||
    Array.from(name).some(
      (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    ) ||
    name.split('/').includes('.')
  )
    invalid();
  projectPath(name);
  return name;
}
function project(value: unknown): ExecutionProject {
  const data = object(value);
  const entries = Object.entries(object(data.files));
  if (entries.length > MAX_PROJECT_FILES) invalid();
  let size = 0;
  const files = Object.fromEntries(
    entries.map(([name, content]) => {
      filename(name);
      const source = text(content, MAX_FILE_BYTES);
      const bytes = encoder.encode(source).length;
      size += bytes;
      if (bytes > MAX_FILE_BYTES || size > MAX_PROJECT_BYTES) invalid();
      return [name, source];
    }),
  );
  const entry = data.entry === null ? null : filename(data.entry);
  if (entry !== null && !Object.hasOwn(files, entry)) invalid();
  return { entry, files };
}
function debugOptions(value: unknown): DebugOptions {
  const data = object(value);
  return {
    mode: choice(data.mode, ['continue', 'into', 'over', 'cursor']),
    breakpoints: list(data.breakpoints, 10000, (value) => integer(value, 1)),
    ...(data.cursor === undefined ? {} : { cursor: integer(data.cursor, 1) }),
    ...(data.watches === undefined
      ? {}
      : { watches: list(data.watches, 1000, (value) => text(value, 4096)) }),
  };
}
function mailbox(value: unknown): DebugMailbox {
  const data = object(value);
  const command: DebugMailbox = {
    command: choice(data.command, ['continue', 'into', 'over', 'cursor', 'evaluate', 'watches']),
    ...(data.expression === undefined ? {} : { expression: text(data.expression) }),
    ...(data.modify === undefined ? {} : { modify: boolean(data.modify) }),
    ...(data.cursor === undefined ? {} : { cursor: integer(data.cursor, 1) }),
    ...(data.watches === undefined
      ? {}
      : { watches: list(data.watches, 1000, (value) => text(value, 4096)) }),
    ...(data.breakpoints === undefined
      ? {}
      : { breakpoints: list(data.breakpoints, 10000, (value) => integer(value, 1)) }),
  };
  if (encoder.encode(JSON.stringify(command)).length > DEBUG_CAPACITY) invalid();
  return command;
}

/** Read only the declared protocol; never forward arbitrary object properties. */
export function parseRuntimeRequest(value: unknown): RuntimeRequest | undefined {
  try {
    const data = object(value);
    if (data.type === 'asset-response') {
      const fields = {
        type: 'asset-response' as const,
        id: integer(data.id, 1),
        epoch: integer(data.epoch, 1),
        url: runtimeAssetURL(data.url),
      };
      if (data.error !== undefined) return { ...fields, error: text(data.error) };
      if (!(data.data instanceof ArrayBuffer) || data.data.byteLength > MAX_RUNTIME_ASSET_BYTES)
        invalid();
      return { ...fields, data: data.data, contentType: text(data.contentType, 256) };
    }
    if (data.type === 'stop') return { type: 'stop' };
    if (data.type === 'input') {
      const value = text(data.value, INPUT_CAPACITY);
      if (encoder.encode(`${value}\n`).length > INPUT_CAPACITY) invalid();
      return { type: 'input', value };
    }
    if (data.type === 'debug') return { type: 'debug', command: mailbox(data.command) };
    if (data.type !== 'execute') invalid();
    const selected = project(data.project);
    const action = object(data.command);
    let command: ExecutionAction;
    switch (action.type) {
      case 'run':
        if (selected.entry === null) invalid();
        command = {
          type: 'run',
          args: list(action.args, 1000, (value) => text(value, 4096)),
          ...(action.debug === undefined ? {} : { debug: debugOptions(action.debug) }),
          ...(action.stdin === undefined ? {} : { stdin: text(action.stdin, MAX_FILE_BYTES) }),
        };
        break;
      case 'compile':
        if (selected.entry === null) invalid();
        command = { type: 'compile', all: boolean(action.all) };
        break;
      case 'install':
        command = {
          type: 'install',
          packages: list(action.packages, 100, (value) => text(value, 4096)),
        };
        break;
      case 'repl':
        command = { type: 'repl', source: text(action.source, MAX_FILE_BYTES) };
        break;
      default:
        invalid();
    }
    return { type: 'execute', project: selected, command };
  } catch {
    return undefined;
  }
}

function stringRecord(value: unknown): Record<string, string> {
  const entries = Object.entries(object(value));
  if (entries.length > 1000) invalid();
  return Object.fromEntries(entries.map(([key, value]) => [text(key, 1024), text(value)]));
}
function runtimeError(value: unknown) {
  const error = object(value);
  return {
    filename: text(error.filename, 1024),
    line: integer(error.line, 1),
    column: integer(error.column, 1),
    message: text(error.message),
    severity: choice(error.severity, ['error', 'warning']),
  };
}

export function parseRuntimeReply(value: unknown): RuntimeReply | undefined {
  try {
    const data = object(value);
    switch (data.type) {
      case 'asset-request':
        return {
          type: 'asset-request',
          id: integer(data.id, 1),
          epoch: integer(data.epoch, 1),
          url: runtimeAssetURL(data.url),
          integrity: text(data.integrity, 2048),
        };
      case 'connected':
        return {
          type: 'connected',
          isolated: boolean(data.isolated),
          build: text(data.build, 1024),
        };
      case 'ready':
        return {
          type: 'ready',
          version: text(data.version, 64),
          pyodideVersion: text(data.pyodideVersion, 64),
          isolated: boolean(data.isolated),
        };
      case 'status':
        return {
          type: 'status',
          status: choice(data.status, [
            'loading',
            'ready',
            'running',
            'input',
            'paused',
            'installing',
            'error',
          ]),
          message: text(data.message),
        };
      case 'stdout':
      case 'stderr':
        return { type: data.type, text: text(data.text, 131072) };
      case 'input':
        return {
          type: 'input',
          ...(data.singleKey === undefined ? {} : { singleKey: boolean(data.singleKey) }),
        };
      case 'complete':
        return { type: 'complete', ok: boolean(data.ok) };
      case 'repl':
        return { type: 'repl', more: boolean(data.more) };
      case 'errors':
        return {
          type: 'errors',
          entries: list(data.entries, 1000, runtimeError),
          text: text(data.text, 2 * 1024 * 1024),
        };
      case 'compiled':
        return {
          type: 'compiled',
          ok: boolean(data.ok),
          lines: integer(data.lines),
          warnings: integer(data.warnings),
          entries: list(data.entries, 1000, runtimeError),
        };
      case 'paused':
        return {
          type: 'paused',
          filename: text(data.filename, 1024),
          line: integer(data.line, 1),
          locals: stringRecord(data.locals),
          watches: stringRecord(data.watches),
          stack: list(data.stack, 2048, (value) => {
            const frame = object(value);
            return {
              filename: text(frame.filename, 1024),
              line: integer(frame.line, 1),
              name: text(frame.name, 1024),
            };
          }),
        };
      case 'evaluated':
        return {
          type: 'evaluated',
          expression: text(data.expression),
          value: text(data.value, 131072),
        };
      case 'graphics':
        return {
          type: 'graphics',
          command: text(data.command, 32),
          args: list(data.args, 16, (value) => {
            if (typeof value === 'number' && Number.isFinite(value)) return value;
            return text(value);
          }),
        };
      case 'plot': {
        const image = text(data.data, 16 * 1024 * 1024);
        if (!/^data:image\/png;base64,[A-Za-z0-9+/=\r\n]+$/.test(image)) invalid();
        return { type: 'plot', data: image };
      }
      default:
        return undefined;
    }
  } catch {
    return undefined;
  }
}

export function trustedEditorOrigin(origin: string, runtimeOrigin: string): boolean {
  try {
    const editor = new URL(origin);
    const runtime = new URL(runtimeOrigin);
    if (editor.origin !== origin || editor.origin === runtime.origin) return false;
    const loopback = (host: string) => ['127.0.0.1', 'localhost', '[::1]'].includes(host);
    if (loopback(runtime.hostname))
      return loopback(editor.hostname) && ['http:', 'https:'].includes(editor.protocol);
    return (
      editor.protocol === 'https:' &&
      (editor.hostname === 'pyturbo.pages.dev' || editor.hostname.endsWith('.pyturbo.pages.dev'))
    );
  } catch {
    return false;
  }
}
