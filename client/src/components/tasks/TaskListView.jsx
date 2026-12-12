import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { taskApi } from '../../api/endpoints';
import { useAsync, useDebounce } from '../../hooks/useAsync';
import { useRealtime } from '../../hooks/useRealtime';
import { PRIORITIES, TASK_STATUSES } from '../../utils/constants';
import { formatDate, isOverdue } from '../../utils/format';
import { AsyncContent, Button, EmptyState, Pagination, PriorityBadge, Select, SkeletonRows, StatusBadge, UserChip } from '../ui';

const SORTS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'dueDate:asc', label: 'Due date (soonest)' },
  { value: 'priority:desc', label: 'Priority (highest)' },
  { value: 'status:asc', label: 'Status' },
  { value: 'title:asc', label: 'Title A–Z' },
  { value: 'updatedAt:desc', label: 'Recently updated' },
];

/**
 * Filterable, sortable, server-paginated task table. Filter state lives in the URL
 * so views are shareable and survive refresh.
 */
export default function TaskListView({ baseQuery = {}, showProject = false, members, showAssigneeFilter = true, projectId, emptyAction }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const debounced = useDebounce(search);

  const [sort, order] = (params.get('sort') || 'createdAt:desc').split(':');
  const query = {
    ...baseQuery,
    search: params.get('search') || '',
    status: params.get('status') || '',
    priority: params.get('priority') || '',
    assignedTo: baseQuery.assignedTo || params.get('assignedTo') || '',
    overdue: params.get('overdue') || '',
    sort,
    order,
    page: Number(params.get('page')) || 1,
    limit: 10,
  };

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (debounced !== query.search) update({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const key = JSON.stringify(query);
  const { data, loading, error, reload } = useAsync(() => taskApi.list(query), [key]);
  useRealtime(['task:changed'], () => reload({ silent: true }), projectId);

  const hasFilters = query.search || query.status || query.priority || query.overdue || (!baseQuery.assignedTo && query.assignedTo);

  return (
    <div className="task-list-view">
      <div className="toolbar">
        <input
          type="search"
          className="input toolbar-search"
          placeholder="Search title, description or label…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search tasks"
        />
        <Select aria-label="Status" value={query.status} onChange={(e) => update({ status: e.target.value })} placeholder="All statuses" options={TASK_STATUSES} />
        <Select aria-label="Priority" value={query.priority} onChange={(e) => update({ priority: e.target.value })} placeholder="All priorities" options={PRIORITIES} />
        {showAssigneeFilter && members && (
          <Select
            aria-label="Assignee"
            value={query.assignedTo}
            onChange={(e) => update({ assignedTo: e.target.value })}
            placeholder="Anyone"
            options={[{ value: 'me', label: 'Me' }, { value: 'unassigned', label: 'Unassigned' }, ...members.map((m) => ({ value: m.id, label: m.name }))]}
          />
        )}
        <Select aria-label="Sort" value={`${sort}:${order}`} onChange={(e) => update({ sort: e.target.value })} options={SORTS} />
        <label className="checkbox">
          <input type="checkbox" checked={query.overdue === 'true'} onChange={(e) => update({ overdue: e.target.checked ? 'true' : '' })} />
          Overdue only
        </label>
      </div>

      <AsyncContent
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!data?.items?.length}
        skeleton={<SkeletonRows rows={6} />}
        empty={
          <EmptyState
            title={hasFilters ? 'No tasks match these filters' : 'No tasks yet'}
            message={hasFilters ? 'Try clearing a filter or searching for something else.' : 'Tasks will appear here as they are created.'}
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={() => { setSearch(''); setParams(params.get('view') ? { view: params.get('view') } : {}); }}>
                  Clear filters
                </Button>
              ) : (
                emptyAction
              )
            }
          />
        }
      >
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead>
              <tr>
                <th>Task</th>
                {showProject && <th>Project</th>}
                <th>Assignee</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {data?.items?.map((t) => (
                <tr key={t.id}>
                  <td data-label="Task">
                    <Link to={`/tasks/${t.id}`} className="list-title">
                      {t.title}
                    </Link>
                    {t.labels?.length > 0 && (
                      <div className="labels">
                        {t.labels.map((l) => (
                          <span key={l} className="label">#{l}</span>
                        ))}
                      </div>
                    )}
                  </td>
                  {showProject && (
                    <td data-label="Project">
                      <Link to={`/projects/${t.projectId?.id}`}>{t.projectId?.name}</Link>
                    </td>
                  )}
                  <td data-label="Assignee">
                    <UserChip user={t.assignedTo} />
                  </td>
                  <td data-label="Priority">
                    <PriorityBadge priority={t.priority} />
                  </td>
                  <td data-label="Status">
                    <StatusBadge status={t.status} />
                  </td>
                  <td data-label="Due" className={isOverdue(t) ? 'text-danger' : ''}>
                    {formatDate(t.dueDate)}
                    {isOverdue(t) && <span className="sr-only"> (overdue)</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AsyncContent>
      <Pagination meta={data?.meta} onChange={(page) => update({ page: String(page) })} />
    </div>
  );
}
