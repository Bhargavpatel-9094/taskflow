import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { formatDate, timeAgo } from '../utils/format';
import { ACTIVITY_LABELS, PRIORITIES, TASK_STATUSES } from '../utils/constants';
import { AsyncContent, Card, EmptyState, ErrorState, PageHeader, PriorityBadge, SkeletonRows, StatusBadge, Avatar } from '../components/ui';

function StatCard({ label, value, tone, to }) {
  const body = (
    <>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </>
  );
  return to ? (
    <Link to={to} className={`stat-card stat-${tone}`}>
      {body}
    </Link>
  ) : (
    <div className={`stat-card stat-${tone}`}>{body}</div>
  );
}

/** Simple horizontal bar breakdown – no chart library needed. */
function Breakdown({ title, counts, keys, kind }) {
  const total = keys.reduce((s, k) => s + (counts?.[k] || 0), 0);
  return (
    <Card title={title}>
      {total === 0 ? (
        <p className="muted">No tasks yet.</p>
      ) : (
        <ul className="breakdown">
          {keys.map((k) => {
            const value = counts?.[k] || 0;
            const pct = total ? Math.round((value / total) * 100) : 0;
            return (
              <li key={k}>
                <div className="breakdown-row">
                  {kind === 'status' ? <StatusBadge status={k} /> : <PriorityBadge priority={k} />}
                  <span className="breakdown-value">{value}</span>
                </div>
                <div className="bar">
                  <div className={`bar-fill fill-${kind}-${k.toLowerCase().replace(/\s+/g, '-')}`} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => dashboardApi.get(), []);
  useRealtime(['task:changed', 'task:assigned'], () => reload({ silent: true }));

  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <PageHeader title={`${greeting}, ${user?.name?.split(' ')[0] || ''}`} subtitle="Here is what is happening across your projects." />

      <div className="stat-grid">
        {loading || !data ? (
          Array.from({ length: 4 }, (_, i) => <div key={i} className="stat-card skeleton" />)
        ) : (
          <>
            <StatCard label="Total projects" value={data.cards.totalProjects} tone="indigo" to="/projects" />
            <StatCard label="Active projects" value={data.cards.activeProjects} tone="green" to="/projects?status=Active" />
            <StatCard label="My open tasks" value={data.cards.myOpenTasks} tone="amber" to="/my-tasks" />
            <StatCard label="My overdue tasks" value={data.cards.overdueTasks} tone="red" to="/my-tasks?overdue=true" />
          </>
        )}
      </div>

      <div className="grid-2">
        <Card title="Upcoming due (next 14 days)" actions={<Link to="/my-tasks">View all</Link>}>
          <AsyncContent
            loading={loading}
            error={null}
            isEmpty={!data?.upcoming?.length}
            skeleton={<SkeletonRows rows={4} />}
            empty={<EmptyState icon="🎉" title="Nothing due soon" message="You have no open tasks due in the next two weeks." />}
          >
            <ul className="list">
              {data?.upcoming?.map((t) => (
                <li key={t.id} className="list-item">
                  <div className="list-main">
                    <Link to={`/tasks/${t.id}`} className="list-title">
                      {t.title}
                    </Link>
                    <span className="muted small">{t.project?.name}</span>
                  </div>
                  <div className="list-meta">
                    <PriorityBadge priority={t.priority} />
                    <span className={`due ${t.overdue ? 'due-overdue' : ''}`}>{t.overdue ? 'Overdue · ' : ''}{formatDate(t.dueDate)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </AsyncContent>
        </Card>
        <Breakdown title="My tasks by status" counts={data?.mine?.byStatus} keys={TASK_STATUSES} kind="status" />
      </div>

      {data?.team && (
        <>
          <h2 className="section-title">Team overview</h2>
          <div className="stat-grid stat-grid-3">
            <StatCard label="Team open tasks" value={['Todo', 'In Progress', 'Review'].reduce((s, k) => s + (data.team.byStatus[k] || 0), 0)} tone="indigo" />
            <StatCard label="Team overdue" value={data.team.overdueTasks} tone="red" />
            <StatCard label="Completed" value={data.team.byStatus.Completed || 0} tone="green" />
          </div>
          <div className="grid-3">
            <Breakdown title="Team tasks by status" counts={data.team.byStatus} keys={TASK_STATUSES} kind="status" />
            <Breakdown title="Open tasks by priority" counts={data.team.byPriority} keys={PRIORITIES} kind="priority" />
            <Card title="Workload">
              {data.team.workload.length === 0 ? (
                <p className="muted">No assigned tasks yet.</p>
              ) : (
                <table className="table table-compact">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th className="num">Open</th>
                      <th className="num">Overdue</th>
                      <th className="num">Done</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.team.workload.map((w) => (
                      <tr key={w.user.id}>
                        <td>
                          <span className="user-chip">
                            <Avatar user={w.user} size={22} /> {w.user.name}
                          </span>
                        </td>
                        <td className="num">{w.open}</td>
                        <td className={`num ${w.overdue ? 'text-danger' : ''}`}>{w.overdue}</td>
                        <td className="num">{w.completed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
          <Card title="Recent activity">
            {data.team.recentActivity.length === 0 ? (
              <p className="muted">No activity yet.</p>
            ) : (
              <ul className="activity-list">
                {data.team.recentActivity.map((a) => (
                  <li key={a.id}>
                    <Avatar user={a.actor} size={26} />
                    <div>
                      <strong>{a.actor?.name}</strong> {ACTIVITY_LABELS[a.action] || a.action}{' '}
                      {a.task && a.action !== 'task.deleted' ? <Link to={`/tasks/${a.task}`}>{a.targetTitle}</Link> : <em>{a.targetTitle}</em>}
                      <div className="muted small">{timeAgo(a.createdAt)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}
