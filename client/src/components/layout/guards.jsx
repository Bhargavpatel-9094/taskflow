import { Component } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, ErrorState, LoadingState } from '../ui';

/** Redirect unauthenticated users to /login, remembering where they wanted to go. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <LoadingState label="Checking your session…" />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Keep logged-in users away from login/register. */
export function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <LoadingState label="Loading…" />;
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname || '/dashboard'} replace />;
  return <Outlet />;
}

/** UI-level role gate. The API enforces the same rule independently. */
export function RoleRoute({ roles }) {
  const { hasRole } = useAuth();
  if (!hasRole(...roles)) {
    return <ErrorState error={{ status: 403, message: 'Your role does not have access to this page.' }} />;
  }
  return <Outlet />;
}

/** Global error boundary for unexpected render errors. */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI error', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="full-page-center">
          <ErrorState error={{ message: 'An unexpected error occurred while rendering this page.' }} />
          <Button
            onClick={() => {
              this.setState({ error: null });
              window.location.assign('/dashboard');
            }}
          >
            Back to dashboard
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
