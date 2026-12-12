import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { projectApi } from '../api/endpoints';
import { useAsync, useDebounce } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { PROJECT_STATUSES } from '../utils/constants';
import { AsyncContent, Button, EmptyState, PageHeader, Pagination, Select } from '../components/ui';
import ProjectCard from '../components/projects/ProjectCard';

export default function ProjectsPage() {
  const { isManager } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const debounced = useDebounce(search);

  const query = {
    search: params.get('search') || '',
    status: params.get('status') || '',
    sort: params.get('sort') || 'updatedAt',
    order: params.get('order') || 'desc',
    page: Number(params.get('page')) || 1,
    limit: 9,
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

  const { data, loading, error, reload } = useAsync(() => projectApi.list(query), [params.toString()]);
  const filtered = query.search || query.status;

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={isManager ? 'All projects you own or belong to.' : 'Projects you are a member of.'}
        actions={
          isManager && (
            <Link to="/projects/new" className="btn btn-primary btn-md">
              + New project
            </Link>
          )
        }
      />

      <div className="toolbar">
        <input
          type="search"
          className="input toolbar-search"
          placeholder="Search projects…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search projects"
        />
        <Select
          aria-label="Filter by status"
          value={query.status}
          onChange={(e) => update({ status: e.target.value })}
          placeholder="All statuses"
          options={PROJECT_STATUSES}
        />
        <Select
          aria-label="Sort projects"
          value={`${query.sort}:${query.order}`}
          onChange={(e) => {
            const [sort, order] = e.target.value.split(':');
            update({ sort, order });
          }}
          options={[
            { value: 'updatedAt:desc', label: 'Recently updated' },
            { value: 'createdAt:desc', label: 'Newest' },
            { value: 'name:asc', label: 'Name A–Z' },
            { value: 'dueDate:asc', label: 'Due date (soonest)' },
          ]}
        />
      </div>

      <AsyncContent
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!data?.items?.length}
        skeleton={
          <div className="card-grid">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="card skeleton skeleton-card" />
            ))}
          </div>
        }
        empty={
          <EmptyState
            title={filtered ? 'No matching projects' : 'No projects yet'}
            message={
              filtered
                ? 'Try a different search or filter.'
                : isManager
                ? 'Create your first project to start organising tasks.'
                : 'You will see projects here once a Manager adds you to one.'
            }
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => { setSearch(''); setParams({}); }}>
                  Clear filters
                </Button>
              ) : (
                isManager && (
                  <Link to="/projects/new" className="btn btn-primary btn-md">
                    Create project
                  </Link>
                )
              )
            }
          />
        }
      >
        <div className="card-grid">
          {data?.items?.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      </AsyncContent>
      <Pagination meta={data?.meta} onChange={(page) => update({ page: String(page) })} />
    </>
  );
}
