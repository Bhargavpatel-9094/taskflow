import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="full-page-center">
      <div className="not-found">
        <span className="not-found-code">404</span>
        <h1>Page not found</h1>
        <p className="muted">The page you are looking for does not exist or has been moved.</p>
        <Link to="/dashboard" className="btn btn-primary btn-md">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
