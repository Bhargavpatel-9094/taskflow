import { forwardRef, useEffect, useId, useRef } from 'react';
import { initials, slugClass } from '../../utils/format';

/* ---------------------------------------------------------------- Buttons */

export function Button({ variant = 'primary', size = 'md', loading = false, icon, children, className = '', ...props }) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} ${className}`}
      disabled={loading || props.disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner size="sm" /> : icon}
      {children && <span>{children}</span>}
    </button>
  );
}

/* ---------------------------------------------------------------- Form fields */

/** Label + control + field-level error message, wired up for screen readers. */
export function Field({ label, error, hint, required, children, id: idProp }) {
  const autoId = useId();
  const id = idProp || autoId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      {label && (
        <label htmlFor={id} className="field-label">
          {label}
          {required && <span className="required" aria-hidden="true"> *</span>}
        </label>
      )}
      {children({ id, 'aria-invalid': Boolean(error) || undefined, 'aria-describedby': describedBy })}
      {error ? (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="field-hint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, error, hint, required, className = '', ...props }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} id={props.id}>
      {(a11y) => <input ref={ref} className={`input ${className}`} {...a11y} {...props} />}
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, error, hint, required, rows = 4, ...props }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} id={props.id}>
      {(a11y) => <textarea ref={ref} rows={rows} className="input textarea" {...a11y} {...props} />}
    </Field>
  );
});

export const Select = forwardRef(function Select({ label, error, hint, required, options = [], placeholder, ...props }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} id={props.id}>
      {(a11y) => (
        <select ref={ref} className="input select" {...a11y} {...props}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const opt = typeof o === 'string' ? { value: o, label: o } : o;
            return (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            );
          })}
        </select>
      )}
    </Field>
  );
});

/* ---------------------------------------------------------------- Display */

export function Badge({ children, tone }) {
  return <span className={`badge badge-${tone || slugClass(String(children))}`}>{children}</span>;
}

export const StatusBadge = ({ status }) => <Badge tone={`status-${slugClass(status)}`}>{status}</Badge>;
export const PriorityBadge = ({ priority }) => <Badge tone={`priority-${slugClass(priority)}`}>{priority}</Badge>;
export const RoleBadge = ({ role }) => <Badge tone={`role-${slugClass(role)}`}>{role}</Badge>;

export function Avatar({ user, size = 32 }) {
  if (!user) return <span className="avatar avatar-empty" style={{ width: size, height: size }} title="Unassigned" />;
  return user.avatar ? (
    <img className="avatar" src={user.avatar} alt="" width={size} height={size} referrerPolicy="no-referrer" title={user.name} />
  ) : (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }} title={user.name} aria-hidden="true">
      {initials(user.name)}
    </span>
  );
}

export function UserChip({ user, fallback = 'Unassigned' }) {
  return (
    <span className="user-chip">
      <Avatar user={user} size={24} />
      <span>{user?.name || fallback}</span>
    </span>
  );
}

export function Card({ title, actions, children, className = '', padded = true }) {
  return (
    <section className={`card ${padded ? 'card-padded' : ''} ${className}`}>
      {(title || actions) && (
        <header className="card-header">
          {title && <h2 className="card-title">{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, breadcrumb }) {
  return (
    <div className="page-header">
      <div>
        {breadcrumb && <div className="breadcrumb">{breadcrumb}</div>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function ProgressBar({ value }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${value}%` }} />
    </div>
  );
}

/* ---------------------------------------------------------------- States */

export function Spinner({ size = 'md', label }) {
  return (
    <span className={`spinner spinner-${size}`} role={label ? 'status' : undefined}>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="state state-loading">
      <Spinner size="lg" label={label} />
      <p className="muted">{label}</p>
    </div>
  );
}

export function SkeletonRows({ rows = 4 }) {
  return (
    <div className="skeleton-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', message, action, icon = '📭' }) {
  return (
    <div className="state state-empty">
      <div className="state-icon" aria-hidden="true">{icon}</div>
      <h3>{title}</h3>
      {message && <p className="muted">{message}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'Something went wrong' }) {
  return (
    <div className="state state-error" role="alert">
      <div className="state-icon" aria-hidden="true">⚠️</div>
      <h3>{error?.status === 403 ? 'Access denied' : error?.status === 404 ? 'Not found' : title}</h3>
      <p className="muted">{error?.message || 'Please try again.'}</p>
      {onRetry && error?.status !== 403 && error?.status !== 404 && (
        <Button variant="secondary" onClick={() => onRetry()}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Renders loading / error / empty / content for a useAsync result. */
export function AsyncContent({ loading, error, isEmpty, onRetry, empty, skeleton, children }) {
  if (loading) return skeleton || <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (isEmpty) return empty || <EmptyState />;
  return children;
}

/* ---------------------------------------------------------------- Pagination */

export function Pagination({ meta, onChange }) {
  if (!meta || meta.totalPages <= 1) {
    return meta ? <p className="pagination-info muted">{meta.total} result{meta.total === 1 ? '' : 's'}</p> : null;
  }
  const { page, totalPages, total, limit } = meta;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted">
        {from}–{to} of {total}
      </span>
      <div className="pagination-buttons">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          ‹ Prev
        </Button>
        <span className="pagination-page">
          Page {page} / {totalPages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          Next ›
        </Button>
      </div>
    </nav>
  );
}

/* ---------------------------------------------------------------- Dialogs */

export function Modal({ open, title, onClose, children, footer, size = 'md' }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    dialogRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={dialogRef}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title = 'Are you sure?', message, confirmLabel = 'Confirm', danger, loading, onConfirm, onCancel }) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p>{message}</p>
    </Modal>
  );
}
