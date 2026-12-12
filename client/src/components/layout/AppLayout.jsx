import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useRealtime } from '../../hooks/useRealtime';
import { Avatar, RoleBadge } from '../ui';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: '◧' },
  { to: '/projects', label: 'Projects', icon: '▤' },
  { to: '/my-tasks', label: 'My Tasks', icon: '✓' },
  { to: '/team', label: 'Team', icon: '◎', managerOnly: true },
  { to: '/profile', label: 'Profile', icon: '☺' },
];

export default function AppLayout() {
  const { user, isManager, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]);

  // Personal notifications pushed over Socket.IO.
  useRealtime(['task:assigned'], (p) => toast.info(`You were assigned: ${p.title}`));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className={`app-shell ${open ? 'nav-open' : ''}`}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">✓</span> TaskFlow
        </div>
        <nav>
          {NAV.filter((n) => !n.managerOnly || isManager).map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden="true">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <Avatar user={user} size={36} />
            <div className="sidebar-user-text">
              <strong>{user?.name}</strong>
              <RoleBadge role={user?.role} />
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </aside>
      <div className="backdrop" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setOpen((o) => !o)}>
            ☰
          </button>
          <span className="topbar-brand">TaskFlow</span>
          <div className="topbar-user">
            <Avatar user={user} size={30} />
          </div>
        </header>
        <main id="main" className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
