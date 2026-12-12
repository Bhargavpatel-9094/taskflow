import { useEffect, useRef, useState } from 'react';
import { authApi } from '../../api/endpoints';
import { parseApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const loadScript = (src, id) =>
  new Promise((resolve, reject) => {
    if (document.getElementById(id)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.id = id;
    s.async = true;
    s.defer = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });

/**
 * "Continue with Google" uses Google Identity Services: Google returns a signed ID token
 * which the API verifies. "Continue with Facebook" uses the FB JS SDK to obtain a user
 * access token which the API validates against our App ID via the Graph API.
 */
export default function SocialButtons({ onSuccess }) {
  const { loginWithGoogle, loginWithFacebook } = useAuth();
  const toast = useToast();
  const googleRef = useRef(null);
  const [providers, setProviders] = useState(null);
  const [busy, setBusy] = useState(null);
  const [fbReady, setFbReady] = useState(false);

  useEffect(() => {
    authApi.providers().then(setProviders).catch(() => setProviders({ google: {}, facebook: {} }));
  }, []);

  // Google button
  useEffect(() => {
    const clientId = providers?.google?.clientId;
    if (!clientId) return;
    let cancelled = false;
    loadScript('https://accounts.google.com/gsi/client', 'google-gsi')
      .then(() => {
        if (cancelled || !window.google || !googleRef.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async ({ credential }) => {
            setBusy('google');
            try {
              await loginWithGoogle(credential);
              onSuccess?.();
            } catch (err) {
              toast.error(parseApiError(err).message);
            } finally {
              setBusy(null);
            }
          },
        });
        window.google.accounts.id.renderButton(googleRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: Math.min(googleRef.current.offsetWidth || 360, 400),
        });
      })
      .catch(() => toast.error('Could not load Google sign-in'));
    return () => {
      cancelled = true;
    };
  }, [providers, loginWithGoogle, onSuccess, toast]);

  // Facebook SDK
  useEffect(() => {
    const appId = providers?.facebook?.appId;
    if (!appId || !providers.facebook.enabled) return;
    window.fbAsyncInit = () => {
      window.FB.init({ appId, cookie: false, xfbml: false, version: 'v19.0' });
      setFbReady(true);
    };
    loadScript('https://connect.facebook.net/en_US/sdk.js', 'facebook-jssdk').catch(() =>
      toast.error('Could not load Facebook sign-in')
    );
    if (window.FB) window.fbAsyncInit();
  }, [providers, toast]);

  const handleFacebook = () => {
    if (!window.FB) return;
    window.FB.login(
      (response) => {
        const token = response?.authResponse?.accessToken;
        if (!token) {
          toast.info('Facebook sign-in was cancelled');
          return;
        }
        setBusy('facebook');
        loginWithFacebook(token)
          .then(() => onSuccess?.())
          .catch((err) => toast.error(parseApiError(err).message))
          .finally(() => setBusy(null));
      },
      { scope: 'public_profile,email' }
    );
  };

  const googleEnabled = Boolean(providers?.google?.enabled);
  const facebookEnabled = Boolean(providers?.facebook?.enabled);

  return (
    <div className="social-buttons">
      {googleEnabled ? (
        <div className={`google-slot ${busy === 'google' ? 'is-busy' : ''}`} ref={googleRef} />
      ) : (
        <button type="button" className="btn btn-social btn-google" disabled title="Set GOOGLE_CLIENT_ID on the API to enable">
          <GoogleIcon /> Continue with Google
        </button>
      )}
      <button
        type="button"
        className="btn btn-social btn-facebook"
        onClick={handleFacebook}
        disabled={!facebookEnabled || !fbReady || busy === 'facebook'}
        title={facebookEnabled ? undefined : 'Set FACEBOOK_APP_ID and FACEBOOK_APP_SECRET on the API to enable'}
      >
        <FacebookIcon /> {busy === 'facebook' ? 'Signing in…' : 'Continue with Facebook'}
      </button>
      {providers && (!googleEnabled || !facebookEnabled) && (
        <p className="field-hint center">Social sign-in buttons activate once their keys are configured on the server.</p>
      )}
    </div>
  );
}

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

const FacebookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07" />
  </svg>
);
