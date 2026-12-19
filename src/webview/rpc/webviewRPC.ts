/* global crypto */

import { RpcError } from './RpcError';
import { WebviewMessage } from '../../types';

type WebviewMessagePayload<T extends WebviewMessage['type']> =
  Extract<WebviewMessage, { type: T }> extends { data: infer D } ? D : never;

interface PendingRequest<T = unknown> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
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
    // Allow a contended save to finish its six-second lock wait and disk I/O.
    timeout = 15000
  ): Promise<R> {
    const id = crypto.randomUUID();
    return new Promise<R>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(RpcError.timeout(type));
      }, timeout);
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
      try {
        this.vscode.postMessage({ type, data, id });
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(RpcError.unknown(String(error)));
      }
    });
  }

  handleMessage(message: { type: string; id?: string; data?: unknown }): void {
    if (message.type !== 'rpc:response' || !message.id) return;
    const response = message.data as
      | {
          _rpcSuccess?: boolean;
          _rpcError?: boolean;
          data?: unknown;
          error?: { code: string; message: string; details?: Record<string, unknown> };
        }
      | undefined;
    if (response?._rpcError && response.error) {
      this.handleResponse(message.id, undefined, response.error);
    } else if (response?._rpcSuccess) {
      this.handleResponse(message.id, response.data);
    }
  }

  handleResponse(
    id: string,
    result?: unknown,
    error?: { code: string; message: string; details?: Record<string, unknown> }
  ): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    clearTimeout(pending.timer);
    if (error) {
      pending.reject(new RpcError(error.code, error.message, error.details));
    } else {
      pending.resolve(result);
    }
  }
}

const vscode = acquireVsCodeApi();

export const rpc = new WebviewRPC(vscode);
