import React, { useState } from 'react';
import type { Task } from '../../types';
import { dateInputValue, parseDueDate } from '../../utils/dueDate';
import { useT } from '../hooks/useT';

export function DueDateInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (date: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <label className="due-date-input">
      {t('webview.task.dueDate')}
      <input
        type="date"
        className="task-input"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function TaskDeadline({
  task,
  onUpdate,
  label,
}: {
  task: Task;
  onUpdate: (task: Task) => void;
  label?: string | null;
}) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const overdue =
    task.dueDate != null &&
    task.dueDate < Date.now() &&
    !['done', 'cancelled'].includes(task.status);
  if (draft === null) {
    const text =
      task.dueDate == null
        ? t('webview.task.setDueDate')
        : label || new Date(task.dueDate).toLocaleDateString();
    return (
      <button
        className={`task-deadline-btn${overdue ? ' overdue-text' : ''}`}
        aria-label={`${task.title} · ${t('webview.task.dueDate')} · ${text}`}
        onClick={() => setDraft(dateInputValue(task.dueDate))}
      >
        {text}
      </button>
    );
  }
  const apply = (date: string) => {
    onUpdate({ ...task, dueDate: parseDueDate(date) });
    setDraft(null);
  };
  return (
    <div className="task-deadline-editor">
      <DueDateInput value={draft} onChange={setDraft} />
      <button className="btn-primary btn-sm" disabled={!draft} onClick={() => apply(draft)}>
        {t('webview.detail.save')}
      </button>
      {task.dueDate != null && (
        <button className="btn-secondary btn-sm" onClick={() => apply('')}>
          {t('webview.task.clearDueDate')}
        </button>
      )}
      <button className="btn-secondary btn-sm" onClick={() => setDraft(null)}>
        {t('webview.detail.cancel')}
      </button>
    </div>
  );
}
