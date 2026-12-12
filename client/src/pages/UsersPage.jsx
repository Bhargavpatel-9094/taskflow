import { useState } from 'react';
import { userApi } from '../api/endpoints';
import { parseApiError } from '../api/client';
import { useAsync, useDebounce } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ROLE_LIST } from '../utils/constants';
import { formatDate } from '../utils/format';
import { AsyncContent, Avatar, Badge, Button, ConfirmDialog, EmptyState, PageHeader, Pagination, RoleBadge, Select, SkeletonRows } from '../components/ui';

export default function UsersPage() {
  const { user: me, isAdmin } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState(null); // { user, patch, label }
  const [saving, setSaving] = useState(false);
  const debounced = useDebounce(search);

  const { data, loading, error, reload, setData } = useAsync(
    () => userApi.list({ search: debounced, role, page, limit: 10, sort: 'name', order: 'asc' }),
    [debounced, role, page]
  );

  const apply = async () => {
    setSaving(true);
    try {
      const updated = await userApi.update(pending.user.id, pending.patch);
      setData((d) => ({ ...d, items: d.items.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)) }));
      toast.success(`${updated.name} updated`);
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setSaving(false);
      setPending(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Team members"
        subtitle={isAdmin ? 'Manage roles and account access.' : 'People you can add to your projects.'}
      />
      <div className="toolbar">
        <input
          type="search"
          className="input toolbar-search"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          aria-label="Search users"
        />
        <Select aria-label="Role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} placeholder="All roles" options={ROLE_LIST} />
      </div>

      <AsyncContent
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!data?.items?.length}
        skeleton={<SkeletonRows rows={6} />}
        empty={<EmptyState title="No people found" message="Try a different search." />}
      >
        <div className="table-wrap">
          <table className="table table-responsive">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th className="num">Open tasks</th>
                <th>Sign-in</th>
                <th>Status</th>
                <th>Joined</th>
                {isAdmin && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {data?.items?.map((u) => {
                const self = u.id === me.id;
                return (
                  <tr key={u.id}>
                    <td data-label="Name">
                      <div className="user-cell">
                        <Avatar user={u} size={32} />
                        <div>
                          <strong>{u.name}</strong>
                          {self && <span className="muted small"> (you)</span>}
                          <div className="muted small">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td data-label="Role">
                      {isAdmin && !self ? (
                        <select
                          className="input input-sm"
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          onChange={(e) => setPending({ user: u, patch: { role: e.target.value }, label: `Change ${u.name}'s role to ${e.target.value}?` })}
                        >
                          {ROLE_LIST.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      ) : (
                        <RoleBadge role={u.role} />
                      )}
                    </td>
                    <td data-label="Open tasks" className="num">
                      {u.openTasks}
                    </td>
                    <td data-label="Sign-in" className="small muted">
                      {(u.providers || []).join(', ') || '—'}
                    </td>
                    <td data-label="Status">
                      <Badge tone={u.isActive ? 'active' : 'inactive'}>{u.isActive ? 'Active' : 'Disabled'}</Badge>
                    </td>
                    <td data-label="Joined">{formatDate(u.createdAt)}</td>
                    {isAdmin && (
                      <td data-label="">
                        {!self && (
                          <Button
                            size="sm"
                            variant={u.isActive ? 'danger-ghost' : 'secondary'}
                            onClick={() =>
                              setPending({
                                user: u,
                                patch: { isActive: !u.isActive },
                                label: u.isActive
                                  ? `Disable ${u.name}? They will be signed out and unable to log in.`
                                  : `Re-enable ${u.name}'s account?`,
                              })
                            }
                          >
                            {u.isActive ? 'Disable' : 'Enable'}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </AsyncContent>
      <Pagination meta={data?.meta} onChange={setPage} />

      <ConfirmDialog
        open={Boolean(pending)}
        title="Confirm change"
        message={pending?.label}
        danger={pending?.patch?.isActive === false}
        loading={saving}
        onConfirm={apply}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
