import { describe, expect, it } from 'vitest';
import {
  parseRuntimeReply,
  parseRuntimeRequest,
  trustedEditorOrigin,
} from '../../src/runtime/channel';

const project = { entry: 'main.py', files: { 'main.py': 'print("Hello")\n' } };

describe('runtime channel', () => {
  it('allows only pinned public runtime assets through the editor fetch adapter', () => {
    const request = {
      type: 'asset-request',
      id: 1,
      epoch: 2,
      url: 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/pyodide.asm.wasm',
      integrity: '',
    };
    expect(parseRuntimeReply(request)).toEqual(request);
    for (const url of [
      'https://pyturbo.pages.dev/private',
      'https://evil.test/runtime.wasm',
      `${request.url}?extra=1`,
    ]) {
      expect(parseRuntimeReply({ ...request, url })).toBeUndefined();
    }
    const response = {
      type: 'asset-response',
      id: 1,
      epoch: 2,
      url: request.url,
      contentType: 'application/wasm',
      data: new ArrayBuffer(8),
    };
    expect(parseRuntimeRequest(response)).toEqual(response);
    expect(parseRuntimeRequest({ ...response, data: new SharedArrayBuffer(8) })).toBeUndefined();
  });
  it('accepts a bounded execution snapshot without unrelated capabilities', () => {
    const request = { type: 'execute', project, command: { type: 'run', args: [] } };
    expect(parseRuntimeRequest(request)).toEqual(request);
    expect(parseRuntimeRequest({ ...request, command: { type: 'init' } })).toBeUndefined();
    expect(parseRuntimeRequest({ type: 'save-file', name: 'private.py' })).toBeUndefined();
    expect(
      parseRuntimeRequest({ ...request, project: { ...project, entry: 'absent.py' } }),
    ).toBeUndefined();
  });

  it('rejects unsafe filenames and keeps valid Unicode filenames', () => {
    for (const name of [
      '../private.py',
      '/private.py',
      'lib/./secret.py',
      'C:\\secret.py',
      'x\0.py',
    ]) {
      expect(
        parseRuntimeRequest({
          type: 'execute',
          project: { entry: name, files: { [name]: '' } },
          command: { type: 'run', args: [] },
        }),
      ).toBeUndefined();
    }
    const entry = 'lib/東京.py';
    expect(
      parseRuntimeRequest({
        type: 'execute',
        project: { entry, files: { [entry]: 'print("你好")' } },
        command: { type: 'compile', all: true },
      }),
    ).toBeDefined();
  });

  it('validates input and debugger commands before they reach a shared mailbox', () => {
    expect(parseRuntimeRequest({ type: 'input', value: 'Zoë' })).toEqual({
      type: 'input',
      value: 'Zoë',
    });
    expect(parseRuntimeRequest({ type: 'input', value: 'é'.repeat(65536) })).toBeUndefined();
    expect(
      parseRuntimeRequest({
        type: 'debug',
        command: { command: 'evaluate', expression: 'total', modify: false },
      }),
    ).toBeDefined();
    expect(
      parseRuntimeRequest({ type: 'debug', command: { command: 'cursor', cursor: -1 } }),
    ).toBeUndefined();
  });

  it('accepts valid status/output while rejecting malformed or privileged messages', () => {
    expect(parseRuntimeReply({ type: 'stdout', text: 'Hello\n' })).toEqual({
      type: 'stdout',
      text: 'Hello\n',
    });
    expect(parseRuntimeReply({ type: 'complete', ok: true })).toEqual({
      type: 'complete',
      ok: true,
    });
    expect(
      parseRuntimeReply({ type: 'connected', isolated: true, build: '/assets/host-test.js' }),
    ).toBeDefined();
    for (const value of [
      null,
      [],
      { type: 'save-file' },
      { type: 'complete', ok: 'yes' },
      { type: 'stdout', text: 'x'.repeat(131073) },
      { type: 'graphics', command: 'line', args: [NaN] },
    ]) {
      expect(parseRuntimeReply(value)).toBeUndefined();
    }
  });

  it('accepts PNG plots and refuses active content in a plot event', () => {
    expect(
      parseRuntimeReply({ type: 'plot', data: 'data:image/png;base64,iVBORw==' }),
    ).toBeDefined();
    expect(
      parseRuntimeReply({ type: 'plot', data: 'data:image/svg+xml,<svg onload="alert(1)"/>' }),
    ).toBeUndefined();
    expect(parseRuntimeReply({ type: 'plot', data: 'javascript:alert(1)' })).toBeUndefined();
  });

  it('allows the editor and its previews while rejecting same-origin and lookalike parents', () => {
    const runtime = 'https://pyturbo-runtime.pages.dev';
    expect(trustedEditorOrigin('https://pyturbo.pages.dev', runtime)).toBe(true);
    expect(trustedEditorOrigin('https://preview-123.pyturbo.pages.dev', runtime)).toBe(true);
    expect(trustedEditorOrigin('http://127.0.0.1:4185', 'http://127.0.0.1:4186')).toBe(true);
    for (const value of [
      runtime,
      'null',
      '*',
      'https://pyturbo.pages.dev.evil.test',
      'http://pyturbo.pages.dev',
      'https://evil.test',
    ]) {
      expect(trustedEditorOrigin(value, runtime)).toBe(false);
    }
  });
});
