import type { WebviewView } from 'vscode';
import type { ExtensionToWebview } from '../types';

/** A recreated webview must finish its own ready handshake before receiving state. */
export class MessageQueue {
  private queue: ExtensionToWebview[] = [];
  private ready = false;
  private view?: WebviewView;

  setView(view: WebviewView): void {
    this.view = view;
    this.ready = false;
    this.queue = [];
  }

  clearView(view: WebviewView): void {
    if (this.view !== view) return;
    this.view = undefined;
    this.ready = false;
    this.queue = [];
  }

  enqueue(message: ExtensionToWebview): void {
    if (!this.view) return;
    if (this.ready) {
      void this.view.webview.postMessage(message);
      return;
    }
    // Only the latest state is useful during startup; keep RPC responses intact.
    if (message.type !== 'rpc:response') {
      this.queue = this.queue.filter((pending) => pending.type !== message.type);
    }
    this.queue.push(message);
  }

  flush(): void {
    if (!this.view) return;
    this.ready = true;
    for (const message of this.queue.splice(0)) {
      void this.view.webview.postMessage(message);
    }
  }
}
