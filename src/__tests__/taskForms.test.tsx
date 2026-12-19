import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import App from '../webview/App';
import { rpc } from '../webview/rpc/webviewRPC';
import { useProjectStore } from '../webview/store/useProjectStore';
import { getTranslations } from '../core/i18n';
import { parseDueDate } from '../utils/dueDate';
import type { Task, Project } from '../types';

const project: Project = {
  id: 'p',
  name: 'App',
  path: '/app',
  tags: [],
  enabled: true,
  type: 'git',
  lifecycle: 'active',
};
const task: Task = {
  id: 'a',
  projectId: 'p',
  title: 'Write docs',
  status: 'todo',
  priority: 'medium',
  category: 'docs',
  createdAt: 0,
  updatedAt: 0,
  tags: [],
};

describe('project forms', () => {
  beforeEach(() => {
    useProjectStore.setState({
      projects: [project],
      tasks: [task],
      selectedProjectId: project.id,
      showGlobalTasks: false,
      i18n: getTranslations(),
    });
    vi.spyOn(rpc, 'call').mockResolvedValue(undefined);
    vi.spyOn(rpc, 'send').mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps an oversized or rejected note draft until its write succeeds', async () => {
    const { container, getByText, getByRole, findByRole, queryByRole } = render(<App />);
    fireEvent.click(getByText('Notes'));
    fireEvent.click(getByText('+ New Note'));
    fireEvent.change(container.querySelector('.note-input')!, { target: { value: 'Title' } });
    const input = container.querySelector('.note-textarea')!;
    const large = 'x'.repeat(10001);
    fireEvent.change(input, { target: { value: large } });
    fireEvent.click(getByText('Save'));
    expect(getByRole('alert')).toHaveTextContent('10000');
    expect(input).toHaveValue(large);
    expect(rpc.call).not.toHaveBeenCalled();
    vi.mocked(rpc.call).mockRejectedValueOnce(new Error('Disk full'));
    fireEvent.change(input, { target: { value: 'Try again' } });
    fireEvent.click(getByText('Save'));
    expect(await findByRole('alert')).toHaveTextContent('Disk full');
    expect(input).toHaveValue('Try again');
    fireEvent.click(getByText('Save'));
    await waitFor(() => expect(input).not.toBeInTheDocument());
    expect(queryByRole('alert')).toBeNull();
    expect(rpc.call).toHaveBeenCalledWith('createNote', {
      projectId: 'p',
      title: 'Title',
      content: 'Try again',
    });
  });

  it('sends the local due date and selected task IDs through the milestone form', async () => {
    const { container, getByText, getByLabelText } = render(<App />);
    fireEvent.click(getByText('Milestones'));
    fireEvent.click(getByText('+ New Milestone'));
    fireEvent.change(container.querySelector('input[type=text]')!, { target: { value: 'v1' } });
    fireEvent.change(getByLabelText('Due date'), { target: { value: '2027-01-04' } });
    fireEvent.click(getByLabelText('Write docs'));
    fireEvent.click(getByText('Create'));
    await waitFor(() => expect(container.querySelector('.add-milestone-form')).toBeNull());
    expect(rpc.call).toHaveBeenCalledWith(
      'createMilestone',
      expect.objectContaining({ taskIds: ['a'], title: 'v1', dueDate: parseDueDate('2027-01-04') })
    );
  });

  it('focuses a reminder target and allows its due date to be changed', async () => {
    const { container, getByText, getByLabelText } = render(<App />);
    fireEvent(
      window,
      new MessageEvent('message', {
        data: { type: 'focusTask', data: { projectId: 'p', taskId: 'a' } },
      })
    );
    await waitFor(() => expect(container.querySelector('.task-item')).toHaveFocus());
    fireEvent.click(getByText('Set due date'));
    fireEvent.change(getByLabelText('Due date'), { target: { value: '2027-03-14' } });
    fireEvent.click(getByText('Save'));
    expect(rpc.send).toHaveBeenCalledWith('updateTask', {
      task: { ...task, dueDate: parseDueDate('2027-03-14') },
    });
  });

  it('includes a due date when creating a task on the project tab', async () => {
    const { container, getByText, getByLabelText } = render(<App />);
    fireEvent.click(getByText('Tasks'));
    fireEvent.click(getByText('+ New Task'));
    fireEvent.change(container.querySelector('input[type=text]')!, { target: { value: 'Plan' } });
    fireEvent.change(getByLabelText('Due date'), { target: { value: '2027-01-04' } });
    fireEvent.click(getByText('Create'));
    await waitFor(() => expect(container.querySelector('.add-task-form')).toBeNull());
    expect(rpc.call).toHaveBeenCalledWith(
      'createTask',
      expect.objectContaining({ title: 'Plan', dueDate: parseDueDate('2027-01-04') })
    );
  });

  it('shows only local dates due today and rolls the filter forward at midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 8, 23, 59, 59, 990));
    useProjectStore.setState({
      showGlobalTasks: true,
      selectedProjectId: null,
      tasks: [
        { ...task, dueDate: parseDueDate('2026-03-08') },
        { ...task, id: 'b', title: 'Check release', dueDate: parseDueDate('2026-03-09') },
      ],
    });
    const { getByText, queryByText } = render(<App />);
    fireEvent.click(getByText('Today Due'));
    expect(queryByText('Check release')).toBeNull();
    expect(getByText('Write docs')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(getByText('Check release')).toBeInTheDocument();
    expect(queryByText('Write docs')).toBeNull();
  });
});
