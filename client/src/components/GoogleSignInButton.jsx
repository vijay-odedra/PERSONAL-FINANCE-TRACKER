import { useEffect, useRef, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { firebaseAuth, googleProvider, isFirebaseConfigured } from '../config/firebase';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gisLoadPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', () => {
        gisLoadPromise = null;
        reject(new Error('Unable to load Google Sign-In script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
      } else {
        gisLoadPromise = null;
        reject(new Error('Google Identity Services failed to initialize.'));
      }
    };
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Unable to reach Google Sign-In servers. Check your connection.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function mapFirebaseAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup blocked by your browser. Please allow popups for Google Sign-In.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized in Firebase Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.';
  }
  if (code === 'auth/invalid-api-key') {
    return 'Invalid Firebase API key. Please check VITE_FIREBASE_API_KEY.';
  }
  return err?.response?.data?.message || err?.message || 'Google sign-in failed. Please try again.';
}

function GoogleLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function GoogleSignInButton({
  disabled = false,
  currency = 'INR',
  onSuccess,
  onError,
}) {
  const { loginWithGoogle } = useAuth();
  const [processing, setProcessing] = useState(false);
  const mountedRef = useRef(true);

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

  useEffect(() => {
    mountedRef.current = true;
    if (!isFirebaseConfigured && googleClientId) {
      loadGoogleIdentityScript().catch(() => {
        // Retried on click
      });
    }
    return () => {
      mountedRef.current = false;
    };
  }, [googleClientId]);

  const handleClick = async () => {
    if (processing || disabled) return;

    // 1. Primary flow: Firebase Authentication Google Sign-In (finpulse-5cae1)
    if (isFirebaseConfigured && firebaseAuth && googleProvider) {
      setProcessing(true);
      try {
        const result = await signInWithPopup(firebaseAuth, googleProvider);
        const firebaseIdToken = await result.user.getIdToken();
        const data = await loginWithGoogle({ firebaseIdToken, currency });
        if (mountedRef.current) {
          setProcessing(false);
          onSuccess?.(data);
        }
      } catch (err) {
        if (mountedRef.current) {
          setProcessing(false);
          onError?.(mapFirebaseAuthError(err));
        }
      }
      return;
    }

    // 2. Fallback flow: Direct Google Identity Services OAuth Client ID
    if (!googleClientId) {
      onError?.(
        'Google Sign-In is not configured yet. Please add VITE_FIREBASE_API_KEY (from Firebase project finpulse-5cae1) in client/.env.'
      );
      return;
    }

    setProcessing(true);
    try {
      const googleObj = await loadGoogleIdentityScript();
      const tokenClient = googleObj.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (!mountedRef.current) return;

          if (tokenResponse?.error) {
            setProcessing(false);
            onError?.(
              tokenResponse.error === 'access_denied'
                ? 'Google sign-in was cancelled.'
                : 'Google sign-in failed. Please try again.'
            );
            return;
          }

          if (!tokenResponse?.access_token) {
            setProcessing(false);
            onError?.('No access token returned by Google.');
            return;
          }

          try {
            const data = await loginWithGoogle({
              accessToken: tokenResponse.access_token,
              currency,
            });
            if (mountedRef.current) {
              setProcessing(false);
              onSuccess?.(data);
            }
          } catch (err) {
            if (mountedRef.current) {
              setProcessing(false);
              onError?.(
                err.response?.data?.message ||
                  'Unable to verify your Google account. Please try again.'
              );
            }
          }
        },
        error_callback: (err) => {
          if (!mountedRef.current) return;
          setProcessing(false);
          if (err?.type === 'popup_closed') {
            onError?.('Google sign-in popup was closed before completing.');
          } else if (err?.type === 'popup_failed_to_open') {
            onError?.('Popup blocked by browser. Please allow popups for Google Sign-In.');
          } else {
            onError?.('Google authentication was cancelled or failed.');
          }
        },
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      if (mountedRef.current) {
        setProcessing(false);
        onError?.(err?.message || 'Unable to launch Google Sign-In.');
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={processing || disabled}
      className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
    >
      {processing ? (
        <Loader2 className="h-4 w-4 animate-spin text-[#1D6FEB]" />
      ) : (
        <GoogleLogo />
      )}
      <span>{processing ? 'Connecting to Google...' : 'Continue with Google'}</span>
    </button>
  );
}
