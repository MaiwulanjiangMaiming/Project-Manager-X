import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import GlobalTaskView from '../webview/components/GlobalTaskView';
import type { Task } from '../types';

const makeTask = (id: string, status: Task['status']): Task => ({
  id,
  title: id,
  projectId: 'p',
  tags: [],
  status,
  category: 'feature',
  priority: 'high',
  createdAt: 1,
  updatedAt: 1,
});
const a = makeTask('A', 'todo');
const b = makeTask('B', 'blocked');
const setup = () => {
  const props = {
    projects: [],
    tasks: [a, b],
    onBack: vi.fn(),
    onCreateTask: vi.fn(),
    onUpdateTask: vi.fn(),
    onDeleteTask: vi.fn(),
    onBatchDeleteTasks: vi.fn(),
    onBatchUpdateTaskStatus: vi.fn(),
  };
  const { container, rerender } = render(<GlobalTaskView {...props} />);
  const el = (selector: string) => container.querySelector<HTMLElement>(selector)!;
  const click = (selector: string) => fireEvent.click(el(selector));
  click('.manage-toggle-btn');
  return { props, el, click, rerender };
};

describe('global task selection', () => {
  afterEach(cleanup);
  it('excludes hidden tasks from deletion and status updates after a filter change', () => {
    const { props, el, click } = setup();
    click('.global-task-item');
    click('.global-task-filters button:nth-child(3)');
    expect(el('.batch-delete-btn')).toBeDisabled();
    expect(el('.batch-status-btn')).toBeDisabled();
    click('.global-task-item');
    click('.batch-status-btn');
    click('.batch-status-option');
    expect(props.onBatchUpdateTaskStatus).toHaveBeenCalledWith(['B'], 'backlog');
    if (!el('.global-task-item.selected')) click('.global-task-item');
    click('.batch-delete-btn');
    expect(props.onBatchDeleteTasks).toHaveBeenCalledWith(['B']);
  });
  it('prevents acting on a task that leaves the filtered list after external sync', () => {
    const { props, click, el, rerender } = setup();
    click('.global-task-filters button:nth-child(3)');
    click('.global-task-item');
    rerender(<GlobalTaskView {...props} tasks={[a, makeTask('B', 'done')]} />);
    expect(el('.batch-delete-btn')).toBeDisabled();
    click('.batch-delete-btn');
    expect(props.onBatchDeleteTasks).not.toHaveBeenCalled();
  });
});
