const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const generateToken = require('../utils/generateToken');
const googleAuthService = require('../services/googleAuthService');

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  currency: user.currency,
  profilePicture: user.profilePicture || '',
  authProvider: user.authProvider || 'local',
  hasGoogleLinked: Boolean(user.googleId),
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
});

/**
 * POST /api/auth/register
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password, currency } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(new ApiError(409, 'An account with this email already exists.'));
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      authProvider: 'local',
      lastLoginAt: new Date(),
      ...(currency ? { currency } : {}),
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/login
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return next(new ApiError(401, 'Invalid email or password.'));
    }

    if (user.authProvider === 'google' && !user.password) {
      return next(
        new ApiError(
          401,
          'This account uses Google Sign-In. Please click "Continue with Google" to log in.'
        )
      );
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return next(new ApiError(401, 'Invalid email or password.'));
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/google
 * Verifies Google ID token or OAuth2 access token, links or creates user, and returns JWT.
 */
const googleAuth = async (req, res, next) => {
  try {
    const { firebaseIdToken, credential, accessToken, currency } = req.body;

    if (!firebaseIdToken && !credential && !accessToken) {
      return next(
        new ApiError(
          400,
          'Google authentication credential, access token, or Firebase ID token is required.'
        )
      );
    }

    const verifiedProfile = await googleAuthService.verifyGoogleToken({
      firebaseIdToken,
      credential,
      accessToken,
    });

    const { googleId, email, name, picture } = verifiedProfile;

    let user = await User.findOne({
      $or: [{ googleId }, { email }],
    }).select('+password');

    let isNewUser = false;

    if (user) {
      if (user.googleId && user.googleId !== googleId) {
        return next(
          new ApiError(409, 'This email is already linked to a different Google account.')
        );
      }

      if (!user.googleId) {
        user.googleId = googleId;
      }

      // Preserve existing user's customized name/profile; fill only if missing or Google-managed
      if (!user.name && name) {
        user.name = name.slice(0, 80);
      }
      if (picture && (!user.profilePicture || user.authProvider === 'google')) {
        user.profilePicture = picture;
      }

      user.authProvider = user.password ? 'both' : 'google';
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      isNewUser = true;
      const safeName = (name && name.length >= 2 ? name : email.split('@')[0]).slice(0, 80);
      user = await User.create({
        name: safeName.length >= 2 ? safeName : 'FinPulse User',
        email,
        googleId,
        profilePicture: picture || '',
        authProvider: 'google',
        lastLoginAt: new Date(),
        ...(currency && ['INR', 'USD', 'EUR', 'GBP'].includes(currency) ? { currency } : {}),
      });
    }

    const token = generateToken(user._id);

    return res.status(isNewUser ? 201 : 200).json({
      success: true,
      message: isNewUser
        ? 'Google account registered successfully'
        : 'Signed in with Google successfully',
      token,
      user: sanitizeUser(user),
      isNewUser,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/forgot-password
 */
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      return next(new ApiError(400, 'Please enter a valid email address.'));
    }

    // Security: always return a neutral response without leaking account existence or tokens.
    return res.status(200).json({
      success: true,
      message:
        'If an account exists for this email, recovery guidance applies. Google-linked accounts can sign in directly using "Continue with Google".',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/auth/profile
 */
const getProfile = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      user: sanitizeUser(req.user),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/auth/profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const { name, currency } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return next(new ApiError(404, 'User not found'));
    }

    if (typeof name === 'string' && name.trim().length >= 2) {
      user.name = name.trim();
    }
    if (currency && ['INR', 'USD', 'EUR', 'GBP'].includes(currency)) {
      user.currency = currency;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  register,
  login,
  googleAuth,
  forgotPassword,
  getProfile,
  updateProfile,
};
