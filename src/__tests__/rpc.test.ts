import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const postMessageMock = vi.fn<(message: unknown) => void>();

function sentRequest() {
  const message = postMessageMock.mock.calls[0][0];
  if (
    !message ||
    typeof message !== 'object' ||
    !('id' in message) ||
    typeof message.id !== 'string' ||
    !('type' in message) ||
    !('data' in message)
  ) {
    throw new Error('Expected an RPC request with a string id');
  }
  return { id: message.id, type: message.type, data: message.data };
}

beforeEach(() => {
  postMessageMock.mockReset();
  globalThis.acquireVsCodeApi = vi.fn(() => ({
    postMessage: postMessageMock,
    getState: vi.fn(),
    setState: vi.fn(),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Helper to reload the module so it picks up the fresh global mock
async function loadRpc() {
  vi.resetModules();
  const module = await import('../webview/rpc/webviewRPC');
  return module.rpc;
}

describe('WebviewRPC', () => {
  it('send should call postMessage with type and data', async () => {
    const rpc = await loadRpc();
    rpc.send('openProject', { projectId: 'p1' });
    expect(postMessageMock).toHaveBeenCalledWith({
      type: 'openProject',
      data: { projectId: 'p1' },
    });
  });

  it('call should send message with id', async () => {
    const rpc = await loadRpc();
    const promise = rpc.call('getLatestSnapshot', { projectId: 'p1' });
    expect(postMessageMock).toHaveBeenCalledOnce();
    const sent = sentRequest();
    expect(sent.type).toBe('getLatestSnapshot');
    expect(sent.data).toEqual({ projectId: 'p1' });
    expect(typeof sent.id).toBe('string');
    // resolve to avoid unhandled promise
    rpc.handleResponse(sent.id, 'ok');
    await expect(promise).resolves.toBe('ok');
  });

  it('call should resolve when response is received', async () => {
    const rpc = await loadRpc();
    const promise = rpc.call('getLatestSnapshot', { projectId: 'p1' });
    const sent = sentRequest();
    rpc.handleResponse(sent.id, { result: 'success' });
    await expect(promise).resolves.toEqual({ result: 'success' });
  });

  it('call should reject when error response is received', async () => {
    const rpc = await loadRpc();
    const promise = rpc.call('getLatestSnapshot', { projectId: 'missing' });
    const sent = sentRequest();
    rpc.handleResponse(sent.id, undefined, {
      code: 'UNKNOWN',
      message: 'Something went wrong',
    });
    await expect(promise).rejects.toThrow('Something went wrong');
  });

  it('call should reject after timeout', async () => {
    vi.useFakeTimers();
    const rpc = await loadRpc();
    const promise = rpc.call('refreshProjects', undefined, 3000);
    expect(postMessageMock).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(3000);
    await expect(promise).rejects.toThrow('Operation "refreshProjects" timed out');
    vi.useRealTimers();
  });

  it('decodes the extension success envelope and clears the timeout', async () => {
    vi.useFakeTimers();
    try {
      const rpc = await loadRpc();
      const promise = rpc.call('getLatestSnapshot', { projectId: 'p1' });
      const request = sentRequest();
      rpc.handleMessage({
        type: 'rpc:response',
        id: request.id,
        data: { _rpcSuccess: true, data: { projectId: 'p1' } },
      });
      await expect(promise).resolves.toEqual({ projectId: 'p1' });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('decodes the extension error envelope', async () => {
    const rpc = await loadRpc();
    const promise = rpc.call('getLatestSnapshot', { projectId: 'missing' });
    const request = sentRequest();
    rpc.handleMessage({
      type: 'rpc:response',
      id: request.id,
      data: { _rpcError: true, error: { code: 'NOT_FOUND', message: 'Missing project' } },
    });
    await expect(promise).rejects.toThrow('Missing project');
  });

  it('handleResponse should not throw for unknown id', async () => {
    const rpc = await loadRpc();
    expect(() => rpc.handleResponse('non-existent-id', 'data')).not.toThrow();
  });
});
