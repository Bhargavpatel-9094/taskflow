import { useState } from 'react';
import { userApi } from '../../api/endpoints';
import { useAsync, useDebounce } from '../../hooks/useAsync';
import { Avatar, RoleBadge, Spinner } from '../ui';

/**
 * Searchable multi-select of active users. `value` is an array of user ids;
 * `selectedUsers` lets us show chips for users not on the current search page.
 */
export default function MemberPicker({ value = [], onChange, selectedUsers = [], lockedIds = [] }) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const [known, setKnown] = useState(() => new Map(selectedUsers.map((u) => [u.id, u])));
  const { data, loading, error } = useAsync(
    () => userApi.list({ search: debounced, isActive: true, limit: 8, sort: 'name', order: 'asc' }),
    [debounced]
  );

  const toggle = (user) => {
    if (lockedIds.includes(user.id)) return;
    setKnown((m) => new Map(m).set(user.id, user));
    onChange(value.includes(user.id) ? value.filter((id) => id !== user.id) : [...value, user.id]);
  };

  return (
    <div className="member-picker">
      <div className="chips">
        {value.length === 0 && <span className="muted small">No members selected</span>}
        {value.map((id) => {
          const u = known.get(id);
          return (
            <span key={id} className="chip">
              <Avatar user={u} size={20} /> {u?.name || 'Member'}
              {!lockedIds.includes(id) && (
                <button type="button" aria-label={`Remove ${u?.name || 'member'}`} onClick={() => toggle(u || { id })}>
                  ×
                </button>
              )}
            </span>
          );
        })}
      </div>
      <input
        className="input"
        type="search"
        placeholder="Search people by name or email…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search people"
      />
      <div className="picker-results">
        {loading && <Spinner size="sm" />}
        {error && <p className="field-error">{error.message}</p>}
        {!loading && data?.items?.length === 0 && <p className="muted small">No people found.</p>}
        {data?.items?.map((u) => (
          <label key={u.id} className="picker-row">
            <input type="checkbox" checked={value.includes(u.id)} onChange={() => toggle(u)} disabled={lockedIds.includes(u.id)} />
            <Avatar user={u} size={26} />
            <span className="picker-name">
              {u.name}
              <span className="muted small"> {u.email}</span>
            </span>
            <RoleBadge role={u.role} />
          </label>
        ))}
      </div>
    </div>
  );
}
