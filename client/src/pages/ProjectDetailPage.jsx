import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { projectApi } from '../api/endpoints';
import { parseApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/format';
import { Avatar, Badge, Button, Card, ConfirmDialog, ErrorState, LoadingState, PageHeader, ProgressBar, RoleBadge } from '../components/ui';
import KanbanBoard from '../components/tasks/KanbanBoard';
import TaskListView from '../components/tasks/TaskListView';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') || 'board';
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: project, loading, error, reload } = useAsync(() => projectApi.get(id), [id]);
  useRealtime(['project:updated', 'task:changed'], () => reload({ silent: true }), id);
  useRealtime(['project:deleted'], () => {
    toast.info('This project was deleted');
    navigate('/projects');
  }, id);

  if (loading) return <LoadingState label="Loading project…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const canManage = project.permissions?.canManage;
  const writable = !['Archived', 'Completed'].includes(project.status);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await projectApi.remove(id);
      toast.success(`Project deleted along with ${res.deletedTasks} task(s)`);
      navigate('/projects', { replace: true });
    } catch (err) {
      toast.error(parseApiError(err).message);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumb={<Link to="/projects">Projects</Link>}
        title={project.name}
        subtitle={project.description}
        actions={
          <>
            {writable && (
              <Link to={`/tasks/new?projectId=${id}`} className="btn btn-primary btn-md">
                + New task
              </Link>
            )}
            {canManage && (
              <Link to={`/projects/${id}/edit`} className="btn btn-secondary btn-md">
                Edit
              </Link>
            )}
            {canManage && (
              <Button variant="danger-ghost" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
          </>
        }
      />

      <div className="project-summary">
        <Card className="project-meta">
          <dl className="meta-grid">
            <div>
              <dt>Status</dt>
              <dd>
                <Badge tone={`project-${project.status.toLowerCase().replace(/\s+/g, '-')}`}>{project.status}</Badge>
              </dd>
            </div>
            <div>
              <dt>Owner</dt>
              <dd>{project.owner?.name}</dd>
            </div>
            <div>
              <dt>Start</dt>
              <dd>{formatDate(project.startDate)}</dd>
            </div>
            <div>
              <dt>Due</dt>
              <dd>{formatDate(project.dueDate)}</dd>
            </div>
          </dl>
          <div className="small muted">
            {project.taskStats.completed} of {project.taskStats.total} tasks completed · {project.taskStats.open} open
          </div>
          <ProgressBar value={project.taskStats.progress} />
          {!writable && <p className="alert alert-info">This project is {project.status}. Tasks are read-only.</p>}
        </Card>
        <Card title={`Members (${project.members.length})`} actions={canManage && <Link to={`/projects/${id}/edit`}>Manage</Link>}>
          <ul className="member-list">
            {project.members.map((m) => (
              <li key={m.id}>
                <Avatar user={m} size={28} />
                <span className="member-name">
                  {m.name}
                  {m.id === project.owner?.id && <span className="muted small"> · owner</span>}
                </span>
                <RoleBadge role={m.role} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="tabs" role="tablist">
        {['board', 'list'].map((v) => (
          <button
            key={v}
            role="tab"
            type="button"
            aria-selected={view === v}
            className={`tab ${view === v ? 'active' : ''}`}
            onClick={() => setParams(v === 'board' ? {} : { view: v })}
          >
            {v === 'board' ? 'Board' : 'List'}
          </button>
        ))}
      </div>

      {view === 'board' ? (
        <KanbanBoard projectId={id} />
      ) : (
        <TaskListView baseQuery={{ projectId: id }} members={project.members} projectId={id} />
      )}

      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Delete project?"
        message={`"${project.name}" and all ${project.taskStats.total} of its tasks and comments will be permanently deleted. Activity history is kept for auditing.`}
        confirmLabel="Delete project"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
