const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const ApiError = require('../utils/ApiError');

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedClient = null;
let cachedClientId = null;

let cachedCerts = null;
let certsExpiresAt = 0;

const getOAuthClient = (clientId) => {
  if (!cachedClient || cachedClientId !== clientId) {
    cachedClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return cachedClient;
};

const fetchFirebasePublicCerts = async (forceRefresh = false) => {
  if (!forceRefresh && cachedCerts && Date.now() < certsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public certificates.');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  cachedCerts = await res.json();
  certsExpiresAt = Date.now() + maxAgeMs;
  return cachedCerts;
};

/**
 * Verifies a Firebase Auth ID token issued by the configured Firebase project (e.g. finpulse-5cae1).
 */
async function verifyFirebaseIdToken(firebaseIdToken) {
  const projectId = (process.env.FIREBASE_PROJECT_ID || 'finpulse-5cae1').trim();
  if (!projectId) {
    throw new ApiError(503, 'Firebase project ID is not configured on the server.');
  }

  const decoded = jwt.decode(firebaseIdToken, { complete: true });
  if (!decoded || !decoded.header || decoded.header.alg !== 'RS256' || !decoded.header.kid) {
    throw new ApiError(401, 'Invalid Firebase authentication token format.');
  }

  let certs;
  try {
    certs = await fetchFirebasePublicCerts(false);
    if (!certs[decoded.header.kid]) {
      certs = await fetchFirebasePublicCerts(true);
    }
  } catch {
    throw new ApiError(503, 'Unable to reach Google certificate servers to verify login.');
  }

  const publicKey = certs[decoded.header.kid];
  if (!publicKey) {
    throw new ApiError(401, 'Unrecognized Firebase token signing key.');
  }

  let payload;
  try {
    payload = jwt.verify(firebaseIdToken, publicKey, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
    });
  } catch {
    throw new ApiError(401, 'Invalid or expired Firebase authentication token. Please try again.');
  }

  if (!payload || !payload.sub || !payload.email) {
    throw new ApiError(401, 'Incomplete profile information returned by Firebase Google Sign-In.');
  }
  if (payload.email_verified !== true) {
    throw new ApiError(401, 'Your Google account email must be verified to sign in.');
  }

  const googleSub = payload.firebase?.identities?.['google.com']?.[0] || payload.sub;

  return {
    googleId: String(googleSub),
    firebaseUid: String(payload.sub),
    email: String(payload.email).trim().toLowerCase(),
    name: String(payload.name || payload.email.split('@')[0]).trim(),
    picture: String(payload.picture || ''),
  };
}

/**
 * Verifies either a Firebase ID token, a Google ID token (credential),
 * or a Google OAuth2 access token.
 */
async function verifyGoogleToken({ firebaseIdToken, credential, accessToken }) {
  if (firebaseIdToken) {
    return verifyFirebaseIdToken(firebaseIdToken);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new ApiError(
      503,
      'Google Sign-In is not configured on the server. Please set GOOGLE_CLIENT_ID or use Firebase Auth.'
    );
  }

  if (credential) {
    let ticket;
    try {
      const client = getOAuthClient(clientId);
      ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
    } catch {
      throw new ApiError(401, 'Invalid or expired Google credential. Please try again.');
    }

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new ApiError(401, 'Incomplete profile information returned by Google.');
    }
    if (payload.email_verified !== true) {
      throw new ApiError(401, 'Your Google account email must be verified to sign in.');
    }
    if (payload.aud !== clientId) {
      throw new ApiError(401, 'Google token client ID mismatch.');
    }

    return {
      googleId: String(payload.sub),
      email: String(payload.email).trim().toLowerCase(),
      name: String(payload.name || payload.email.split('@')[0]).trim(),
      picture: String(payload.picture || ''),
    };
  }

  if (accessToken) {
    let tokenInfo;
    try {
      const tokenInfoRes = await fetch(
        `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(
          accessToken
        )}`
      );
      if (!tokenInfoRes.ok) {
        throw new Error('Tokeninfo rejected');
      }
      tokenInfo = await tokenInfoRes.json();
    } catch {
      throw new ApiError(401, 'Invalid or expired Google access token. Please try again.');
    }

    const tokenAudience = tokenInfo.aud || tokenInfo.azp;
    if (tokenAudience !== clientId) {
      throw new ApiError(401, 'Google token client ID mismatch.');
    }
    if (Number(tokenInfo.expires_in) <= 0) {
      throw new ApiError(401, 'Google authentication session expired. Please try again.');
    }

    let userInfo;
    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!userInfoRes.ok) {
        throw new Error('Userinfo failed');
      }
      userInfo = await userInfoRes.json();
    } catch {
      throw new ApiError(401, 'Unable to verify Google account profile. Please try again.');
    }

    if (!userInfo || !userInfo.sub || !userInfo.email) {
      throw new ApiError(401, 'Incomplete profile information returned by Google.');
    }
    if (userInfo.email_verified !== true) {
      throw new ApiError(401, 'Your Google account email must be verified to sign in.');
    }

    return {
      googleId: String(userInfo.sub),
      email: String(userInfo.email).trim().toLowerCase(),
      name: String(userInfo.name || userInfo.email.split('@')[0]).trim(),
      picture: String(userInfo.picture || ''),
    };
  }

  throw new ApiError(400, 'Google authentication token is required.');
}

module.exports = {
  verifyGoogleToken,
  verifyFirebaseIdToken,
};
