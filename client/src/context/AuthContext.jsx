import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/endpoints';
import { parseApiError, SESSION_EXPIRED_EVENT } from '../api/client';
import { ROLES } from '../utils/constants';
import { disconnectSocket } from '../api/socket';
import { getGoogleRedirectIdToken } from '../firebase';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

/**
 * Holds the current user in memory only. The session itself is the httpOnly cookie,
 * so a reload consumes any Firebase redirect result, then fetches /auth/me.
 */
export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous

  const setSession = useCallback((nextUser) => {
    setUser(nextUser);
    setStatus(nextUser ? 'authenticated' : 'anonymous');
  }, []);

  useEffect(() => {
    let cancelled = false;
    const onExpired = () => {
      disconnectSocket();
      setSession(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);

    const restoreSession = async () => {
      let googleIdToken = null;
      try {
        const providers = await authApi.providers();
        if (providers.google?.enabled && providers.google.firebaseConfig) {
          googleIdToken = await getGoogleRedirectIdToken(providers.google.firebaseConfig);
        }
      } catch (error) {
        if (!cancelled) toast.error(parseApiError(error).message);
      }

      if (cancelled) return;
      if (googleIdToken) {
        try {
          const { user: googleUser } = await authApi.google(googleIdToken);
          if (!cancelled) {
            setSession(googleUser);
            return;
          }
        } catch (error) {
          if (!cancelled) toast.error(parseApiError(error).message);
        }
      }

      try {
        const { user: me } = await authApi.me();
        if (!cancelled) setSession(me);
      } catch {
        if (!cancelled) setSession(null);
      }
    };
    restoreSession();

    return () => {
      cancelled = true;
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    };
  }, [setSession, toast]);

  const login = useCallback(async (credentials) => setSession((await authApi.login(credentials)).user), [setSession]);
  const register = useCallback(async (body) => setSession((await authApi.register(body)).user), [setSession]);
  const loginWithGoogle = useCallback(async (idToken) => setSession((await authApi.google(idToken)).user), [setSession]);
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
