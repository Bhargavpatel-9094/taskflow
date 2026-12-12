import axios from 'axios';

/**
 * Axios instance. Auth tokens live in httpOnly cookies set by the API,
 * so nothing sensitive is ever stored in localStorage or JS memory.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 15000,
});

export const SESSION_EXPIRED_EVENT = 'taskflow:session-expired';

let refreshPromise = null;
const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/google', '/auth/facebook', '/auth/logout'];

// On 401, try one silent refresh (shared by concurrent requests), then retry the original call.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const skip = !original || original._retry || NO_REFRESH.some((p) => original.url?.startsWith(p));

    if (status === 401 && !skip) {
      original._retry = true;
      try {
        refreshPromise = refreshPromise || api.post('/auth/refresh').finally(() => (refreshPromise = null));
        await refreshPromise;
        return api(original);
      } catch (refreshError) {
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

/** Normalise any error into { message, status, details } for the UI. */
export function parseApiError(error) {
  if (error?.response) {
    const { status, data } = error.response;
    return {
      status,
      code: data?.error?.code,
      message: data?.error?.message || `Request failed (${status})`,
      details: data?.error?.details || [],
    };
  }
  if (error?.code === 'ECONNABORTED') return { status: 0, message: 'The request timed out. Please try again.', details: [] };
  if (error?.request) return { status: 0, message: 'Cannot reach the server. Check your connection.', details: [] };
  return { status: 0, message: error?.message || 'Something went wrong', details: [] };
}

/** Push server-side field errors into react-hook-form. Returns true if any were applied. */
export function applyServerErrors(error, setError) {
  const { details } = parseApiError(error);
  let applied = false;
  details.forEach((d) => {
    if (d.field && d.field !== 'body') {
      setError(d.field.split('.')[0], { type: 'server', message: d.message });
      applied = true;
    }
  });
  return applied;
}

export default api;
