import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/endpoints';
import { SESSION_EXPIRED_EVENT } from '../api/client';
import { ROLES } from '../utils/constants';
import { disconnectSocket } from '../api/socket';

const AuthContext = createContext(null);

/**
 * Holds the current user in memory only. The session itself is the httpOnly cookie,
 * so a page reload re-fetches /auth/me rather than trusting anything in storage.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous

  const setSession = useCallback((nextUser) => {
    setUser(nextUser);
    setStatus(nextUser ? 'authenticated' : 'anonymous');
  }, []);

  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then(({ user: me }) => !cancelled && setSession(me))
      .catch(() => !cancelled && setSession(null));
    const onExpired = () => {
      disconnectSocket();
      setSession(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => {
      cancelled = true;
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    };
  }, [setSession]);

  const login = useCallback(async (credentials) => setSession((await authApi.login(credentials)).user), [setSession]);
  const register = useCallback(async (body) => setSession((await authApi.register(body)).user), [setSession]);
  const loginWithGoogle = useCallback(async (credential) => setSession((await authApi.google(credential)).user), [setSession]);
  const loginWithFacebook = useCallback(async (token) => setSession((await authApi.facebook(token)).user), [setSession]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      disconnectSocket();
      setSession(null);
    }
  }, [setSession]);

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === 'authenticated',
      isAdmin: user?.role === ROLES.ADMIN,
      isManager: user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER,
      hasRole: (...roles) => Boolean(user && roles.includes(user.role)),
      setUser,
      login,
      register,
      loginWithGoogle,
      loginWithFacebook,
      logout,
    }),
    [user, status, login, register, loginWithGoogle, loginWithFacebook, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};
