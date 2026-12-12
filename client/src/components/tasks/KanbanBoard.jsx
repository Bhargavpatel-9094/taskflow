import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { taskApi } from '../../api/endpoints';
import { parseApiError } from '../../api/client';
import { useAsync } from '../../hooks/useAsync';
import { useRealtime } from '../../hooks/useRealtime';
import { useToast } from '../../context/ToastContext';
import { STATUS_TRANSITIONS, TASK_STATUSES } from '../../utils/constants';
import { formatDate, isOverdue } from '../../utils/format';
import { Avatar, ErrorState, PriorityBadge, SkeletonRows } from '../ui';

const byPosition = (a, b) => a.position - b.position;

/**
 * Drag-and-drop Kanban board. Moves are applied optimistically and rolled back if the
 * API rejects them (e.g. an invalid workflow transition or a completion rule failing).
 * Order inside a column is persisted via a fractional `position` value.
 */
export default function KanbanBoard({ projectId }) {
  const toast = useToast();
  const { data: tasks, loading, error, reload, setData } = useAsync(
    () => taskApi.list({ projectId, limit: 100, sort: 'position', order: 'asc' }).then((r) => r.items),
    [projectId]
  );
  const [dragging, setDragging] = useState(null);
  const [overColumn, setOverColumn] = useState(null);

  useRealtime(['task:changed'], () => !dragging && reload({ silent: true }), projectId);

  const columns = useMemo(() => {
    const map = Object.fromEntries(TASK_STATUSES.map((s) => [s, []]));
    (tasks || []).forEach((t) => map[t.status]?.push(t));
    Object.values(map).forEach((list) => list.sort(byPosition));
    return map;
  }, [tasks]);

  const canDropOn = (status) => dragging && (dragging.status === status || STATUS_TRANSITIONS[dragging.status]?.includes(status));

  /** Position between the neighbours where the card was dropped. */
  const computePosition = (status, beforeId, movingId) => {
    const list = columns[status].filter((t) => t.id !== movingId);
    if (!list.length) return 1000;
    const idx = beforeId ? list.findIndex((t) => t.id === beforeId) : -1;
    if (idx === -1) return list[list.length - 1].position + 1000;
    const prev = idx > 0 ? list[idx - 1].position : 0;
    return (prev + list[idx].position) / 2;
  };

  const move = async (task, status, beforeId = null) => {
    const position = computePosition(status, beforeId, task.id);
    if (task.status === status && task.position === position) return;
    if (task.status !== status && !STATUS_TRANSITIONS[task.status]?.includes(status)) {
      toast.error(`Can't move from ${task.status} to ${status}. Allowed: ${STATUS_TRANSITIONS[task.status].join(', ')}`);
      return;
    }

    const snapshot = tasks;
    setData((list) => list.map((t) => (t.id === task.id ? { ...t, status, position } : t))); // optimistic
    try {
      const saved = await taskApi.setStatus(task.id, { status, position });
      setData((list) => list.map((t) => (t.id === saved.id ? saved : t)));
    } catch (err) {
      setData(snapshot); // rollback
      const e = parseApiError(err);
      toast.error(e.details?.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e.message);
    }
  };

  if (loading) return <SkeletonRows rows={5} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="kanban" role="list" aria-label="Kanban board">
      {TASK_STATUSES.map((status) => {
        const droppable = canDropOn(status);
        return (
          <section
            key={status}
            role="listitem"
            aria-label={`${status} column`}
            className={`kanban-col ${dragging ? (droppable ? 'can-drop' : 'no-drop') : ''} ${overColumn === status ? 'is-over' : ''}`}
            onDragOver={(e) => {
              if (!droppable) return;
              e.preventDefault();
              setOverColumn(status);
            }}
            onDragLeave={() => setOverColumn((c) => (c === status ? null : c))}
            onDrop={(e) => {
              e.preventDefault();
              setOverColumn(null);
              if (dragging) move(dragging, status, null);
              setDragging(null);
            }}
          >
            <header className="kanban-col-header">
              <span className={`dot dot-${status.toLowerCase().replace(/\s+/g, '-')}`} />
              <h3>{status}</h3>
              <span className="count">{columns[status].length}</span>
            </header>
            <div className="kanban-cards">
              {columns[status].length === 0 && <p className="kanban-empty">Drop tasks here</p>}
              {columns[status].map((task) => (
                <article
                  key={task.id}
                  className={`kanban-card ${dragging?.id === task.id ? 'is-dragging' : ''}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', task.id);
                    setDragging(task);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOverColumn(null);
                  }}
                  onDragOver={(e) => droppable && e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOverColumn(null);
                    if (dragging && dragging.id !== task.id && droppable) move(dragging, status, task.id);
                    setDragging(null);
                  }}
                >
                  <Link to={`/tasks/${task.id}`} className="kanban-title">
                    {task.title}
                  </Link>
                  <div className="kanban-meta">
                    <PriorityBadge priority={task.priority} />
                    {task.dueDate && <span className={`small ${isOverdue(task) ? 'text-danger' : 'muted'}`}>{formatDate(task.dueDate)}</span>}
                    <Avatar user={task.assignedTo} size={22} />
                  </div>
                  {/* Keyboard/touch alternative to drag and drop */}
                  <select
                    className="kanban-move"
                    aria-label={`Move "${task.title}"`}
                    value=""
                    onChange={(e) => e.target.value && move(task, e.target.value)}
                  >
                    <option value="">Move to…</option>
                    {STATUS_TRANSITIONS[task.status].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
