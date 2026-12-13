const { OAuth2Client } = require('google-auth-library');
const ApiError = require('../utils/ApiError');

let cachedClient = null;
let cachedClientId = null;

const getOAuthClient = (clientId) => {
  if (!cachedClient || cachedClientId !== clientId) {
    cachedClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return cachedClient;
};

/**
 * Verifies either a Google ID token (credential) using google-auth-library
 * or a Google OAuth2 access token via Google's tokeninfo + userinfo endpoints.
 */
async function verifyGoogleToken({ credential, accessToken }) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new ApiError(
      503,
      'Google Sign-In is not configured on the server. Please set GOOGLE_CLIENT_ID.'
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
};
