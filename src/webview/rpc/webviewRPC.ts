/* global crypto */

import { RpcError } from './RpcError';
import { WebviewMessage } from '../../types';

type WebviewMessagePayload<T extends WebviewMessage['type']> =
  Extract<WebviewMessage, { type: T }> extends { data: infer D } ? D : never;

interface PendingRequest<T = unknown> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
}

class WebviewRPC {
  private pending = new Map<string, PendingRequest>();
  private vscode: { postMessage: (msg: unknown) => void };

  constructor(vscodeApi: { postMessage: (msg: unknown) => void }) {
    this.vscode = vscodeApi;
  }

  send<T extends WebviewMessage['type']>(type: T, data?: WebviewMessagePayload<T>): void {
    this.vscode.postMessage({ type, data });
  }

  async call<T extends WebviewMessage['type'], R = unknown>(
    type: T,
    data?: WebviewMessagePayload<T>,
    timeout = 5000
  ): Promise<R> {
    const id = crypto.randomUUID();
    return new Promise<R>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      this.vscode.postMessage({ type, data, _rpcId: id });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(RpcError.timeout(type));
        }
      }, timeout);
    });
  }

  handleResponse(
    id: string,
    result?: unknown,
    error?: { code: string; message: string; details?: Record<string, unknown> }
  ): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    if (error) {
      pending.reject(new RpcError(error.code, error.message, error.details));
    } else {
      pending.resolve(result);
    }
  }
}

const vscode = acquireVsCodeApi();

export const rpc = new WebviewRPC(vscode);
