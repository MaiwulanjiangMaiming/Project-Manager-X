import { describe, it, expect, vi } from 'vitest';
import type { WebviewView } from 'vscode';
import { MessageQueue } from '../core/messageQueue';

function view() {
  return { webview: { postMessage: vi.fn() } } as unknown as WebviewView;
}

describe('webview lifecycle', () => {
  it('waits for a fresh ready handshake when the view is recreated', () => {
    const queue = new MessageQueue();
    const first = view();
    queue.setView(first);
    queue.flush();
    const second = view();
    queue.setView(second);
    queue.enqueue({ type: 'stateUpdated', data: 'latest' });
    expect(second.webview.postMessage).not.toHaveBeenCalled();
    queue.flush();
    expect(second.webview.postMessage).toHaveBeenCalledWith({
      type: 'stateUpdated',
      data: 'latest',
    });
  });

  it('coalesces state before readiness and ignores disposal of an older view', () => {
    const queue = new MessageQueue();
    const old = view();
    const current = view();
    queue.setView(old);
    queue.setView(current);
    queue.clearView(old);
    queue.enqueue({ type: 'stateUpdated', data: 'old' });
    queue.enqueue({ type: 'stateUpdated', data: 'new' });
    queue.flush();
    expect(current.webview.postMessage).toHaveBeenCalledTimes(1);
    expect(current.webview.postMessage).toHaveBeenCalledWith({ type: 'stateUpdated', data: 'new' });
    queue.clearView(current);
    queue.enqueue({ type: 'themeChange' });
    queue.flush();
    expect(current.webview.postMessage).toHaveBeenCalledTimes(1);
  });
});

it('delivers a reminder after initial state even when the sidebar was closed', () => {
  const queue = new MessageQueue();
  const current = view();
  queue.enqueue({ type: 'focusTask', data: { taskId: 't' } });
  queue.setView(current);
  queue.enqueue({ type: 'stateUpdated', data: 'ready' });
  queue.flush();
  expect(current.webview.postMessage).toHaveBeenNthCalledWith(1, {
    type: 'stateUpdated',
    data: 'ready',
  });
  expect(current.webview.postMessage).toHaveBeenNthCalledWith(2, {
    type: 'focusTask',
    data: { taskId: 't' },
  });
  queue.flush();
  expect(current.webview.postMessage).toHaveBeenCalledTimes(2);
});
