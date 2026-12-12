import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { taskApi } from '../api/endpoints';
import { applyServerErrors, parseApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { useToast } from '../context/ToastContext';
import { commentSchema } from '../utils/schemas';
import { ACTIVITY_LABELS, STATUS_TRANSITIONS } from '../utils/constants';
import { formatDate, formatDateTime, isOverdue, timeAgo } from '../utils/format';
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  LoadingState,
  PageHeader,
  PriorityBadge,
  SkeletonRows,
  StatusBadge,
  Textarea,
  UserChip,
} from '../components/ui';

function describeActivity(a) {
  const m = a.meta || {};
  switch (a.action) {
    case 'task.status_changed':
      return (
        <>
          moved status from <StatusBadge status={m.from} /> to <StatusBadge status={m.to} />
        </>
      );
    case 'task.priority_changed':
      return (
        <>
          changed priority from <PriorityBadge priority={m.from} /> to <PriorityBadge priority={m.to} />
        </>
      );
    case 'task.assigned':
      return m.to ? 'changed the assignee' : 'unassigned the task';
    case 'task.updated':
      return `edited ${(m.fields || []).join(', ')}`;
    case 'task.created':
      return 'created this task';
    case 'comment.added':
      return 'added a comment';
    default:
      return ACTIVITY_LABELS[a.action] || a.action;
  }
}

function Comments({ taskId }) {
  const toast = useToast();
  const [limit, setLimit] = useState(10);
  const { data, loading, error, reload } = useAsync(() => taskApi.comments(taskId, { limit }), [taskId, limit]);
  useRealtime(['comment:added'], (p) => p.taskId === taskId && reload({ silent: true }));
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(commentSchema), defaultValues: { body: '' } });

  const onSubmit = async ({ body }) => {
    try {
      await taskApi.addComment(taskId, body);
      reset();
      reload({ silent: true });
    } catch (err) {
      if (!applyServerErrors(err, setError)) toast.error(parseApiError(err).message);
    }
  };

  return (
    <Card title={`Comments${data?.meta ? ` (${data.meta.total})` : ''}`}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="comment-form">
        <Textarea label="Add a comment" rows={3} placeholder="Share an update…" error={errors.body?.message} {...register('body')} />
        <div className="form-actions">
          <Button type="submit" size="sm" loading={isSubmitting}>
            Comment
          </Button>
        </div>
      </form>
      {loading && !data ? (
        <SkeletonRows rows={2} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.items.length === 0 ? (
        <p className="muted">No comments yet. Start the conversation.</p>
      ) : (
        <ul className="comment-list">
          {data.items.map((c) => (
            <li key={c.id} className="comment">
              <Avatar user={c.author} size={30} />
              <div className="comment-body">
                <div>
                  <strong>{c.author?.name}</strong>{' '}
                  <span className="muted small" title={formatDateTime(c.createdAt)}>
                    {timeAgo(c.createdAt)}
                  </span>
                </div>
                <p>{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data?.meta && data.meta.total > data.items.length && (
        <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 10)}>
          Show older comments
        </Button>
      )}
    </Card>
  );
}

function ActivityTimeline({ taskId, version }) {
  const { data, loading, error, reload } = useAsync(() => taskApi.activity(taskId, { limit: 50 }), [taskId, version]);
  return (
    <Card title="Activity">
      {loading && !data ? (
        <SkeletonRows rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.items.length === 0 ? (
        <p className="muted">No activity recorded.</p>
      ) : (
        <ol className="timeline">
          {data.items.map((a) => (
            <li key={a.id}>
              <Avatar user={a.actor} size={24} />
              <div>
                <strong>{a.actor?.name}</strong> {describeActivity(a)}
                <div className="muted small" title={formatDateTime(a.createdAt)}>
                  {timeAgo(a.createdAt)}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function TaskDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: task, loading, error, reload, setData } = useAsync(() => taskApi.get(id), [id]);
  const [busyStatus, setBusyStatus] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [version, setVersion] = useState(0);

  useRealtime(
    ['task:changed'],
    (p) => {
      if (p.taskId !== id) return;
      if (p.type === 'deleted') {
        toast.info('This task was deleted');
        navigate('/my-tasks');
      } else {
        reload({ silent: true });
        setVersion((v) => v + 1);
      }
    },
    task?.projectId?.id
  );

  if (loading) return <LoadingState label="Loading task…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const perms = task.permissions || {};

  const changeStatus = async (status) => {
    setBusyStatus(status);
    const previous = task;
    setData({ ...task, status }); // optimistic
    try {
      const saved = await taskApi.setStatus(id, { status });
      setData(saved);
      setVersion((v) => v + 1);
      toast.success(`Moved to ${status}`);
    } catch (err) {
      setData(previous); // rollback
      const e = parseApiError(err);
      toast.error(e.details?.length ? e.details.map((d) => d.message).join('. ') : e.message);
    } finally {
      setBusyStatus(null);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await taskApi.remove(id);
      toast.success('Task deleted');
      navigate(`/projects/${task.projectId.id}`, { replace: true });
    } catch (err) {
      toast.error(parseApiError(err).message);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumb={
          <>
            <Link to="/projects">Projects</Link> / <Link to={`/projects/${task.projectId?.id}`}>{task.projectId?.name}</Link>
          </>
        }
        title={task.title}
        actions={
          <>
            {perms.canEdit && (
              <Link to={`/tasks/${id}/edit`} className="btn btn-secondary btn-md">
                Edit
              </Link>
            )}
            {perms.canDelete && (
              <Button variant="danger-ghost" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
          </>
        }
      />

      <div className="detail-layout">
        <div className="detail-main">
          <Card>
            <div className="badges-row">
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {isOverdue(task) && <span className="badge badge-overdue">Overdue</span>}
            </div>
            {perms.canChangeStatus && STATUS_TRANSITIONS[task.status]?.length > 0 && (
              <div className="status-actions">
                <span className="muted small">Move to:</span>
                {STATUS_TRANSITIONS[task.status].map((s) => (
                  <Button key={s} size="sm" variant={s === 'Completed' ? 'success' : s === 'Cancelled' ? 'ghost' : 'secondary'} loading={busyStatus === s} disabled={Boolean(busyStatus)} onClick={() => changeStatus(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            )}
            <h2 className="subheading">Description</h2>
            <p className="prewrap">{task.description || <span className="muted">No description provided.</span>}</p>
          </Card>
          <Comments taskId={id} />
        </div>

        <aside className="detail-side">
          <Card title="Details">
            <dl className="detail-list">
              <dt>Assignee</dt>
              <dd>
                <UserChip user={task.assignedTo} />
              </dd>
              <dt>Created by</dt>
              <dd>
                <UserChip user={task.createdBy} />
              </dd>
              <dt>Due date</dt>
              <dd className={isOverdue(task) ? 'text-danger' : ''}>{formatDate(task.dueDate)}</dd>
              <dt>Labels</dt>
              <dd>
                {task.labels?.length ? (
                  <div className="labels">
                    {task.labels.map((l) => (
                      <span key={l} className="label">#{l}</span>
                    ))}
                  </div>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Created</dt>
              <dd>{formatDateTime(task.createdAt)}</dd>
              <dt>Updated</dt>
              <dd>{formatDateTime(task.updatedAt)}</dd>
              {task.completedAt && (
                <>
                  <dt>Completed</dt>
                  <dd>{formatDateTime(task.completedAt)}</dd>
                </>
              )}
            </dl>
          </Card>
          <ActivityTimeline taskId={id} version={version} />
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Delete task?"
        message={`"${task.title}" and its comments will be permanently deleted.`}
        confirmLabel="Delete task"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
