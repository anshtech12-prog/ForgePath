const User = require('../../models/User');
const jwt = require('jsonwebtoken');
const { updateGamification } = require('../services/gamification');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Input validation
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide name, email, and password' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    // Basic email format check
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists with this email' });
    }

    const user = await User.create({ name, email, password, provider: 'local' });

    if (!user) {
      return res.status(500).json({ success: false, message: 'Failed to create user account' });
    }

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        xp: user.xp,
        level: user.level,
        tier: user.tier,
        token: generateToken(user._id)
      }
    });
  } catch (error) {
    console.error('Registration Error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error during registration', error: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Input validation
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // ── Brute-force protection: check if account is locked ──
    if (user.isLocked()) {
      const lockRemaining = Math.ceil((user.lockUntil - Date.now()) / 1000);
      return res.status(429).json({
        success: false,
        message: `Too many failed attempts. Try again in ${lockRemaining} seconds.`,
        lockRemaining
      });
    }

    // If lock was auto-cleared by isLocked(), persist the reset
    if (user.isModified('failedAttempts') || user.isModified('lockUntil')) {
      await user.save({ validateBeforeSave: false });
    }

    // ── Verify password ──
    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      // Increment failed attempts (and auto-lock at threshold)
      await user.incFailedAttempts();

      const updatedUser = await User.findById(user._id);
      const attemptsLeft = Math.max(0, 5 - updatedUser.failedAttempts);

      if (attemptsLeft === 0) {
        return res.status(429).json({
          success: false,
          message: 'Too many failed attempts. Try again in 30 seconds.',
          lockRemaining: 30
        });
      }

      return res.status(401).json({
        success: false,
        message: `Invalid email or password. ${attemptsLeft} attempt${attemptsLeft !== 1 ? 's' : ''} remaining.`
      });
    }

    // ── Successful login ──
    // Reset failed attempts
    await user.resetFailedAttempts();

    // Fetch user data (no XP on login)
    const freshUser = await User.findById(user._id).select('-password');

    return res.json({
      success: true,
      message: 'Login successful',
      data: {
        _id: freshUser._id,
        name: freshUser.name,
        email: freshUser.email,
        xp: freshUser.xp,
        level: freshUser.level,
        tier: freshUser.tier,
        token: generateToken(freshUser._id)
      }
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({ success: false, message: 'Login failed. Please try again.' });
  }
};

exports.logout = (req, res) => {
  res.json({ success: true, message: 'Logged out successfully', data: {} });
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password').populate('badges.badgeId');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, message: 'User profile fetched', data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── OAuth callback handler ──
// Called after Passport authenticates the user via Google/GitHub
exports.oauthCallback = (req, res) => {
  try {
    if (!req.user) {
      return res.redirect('/login?error=auth_failed');
    }
    const token = generateToken(req.user._id);
    res.redirect(`/login?token=${token}`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.redirect('/login?error=server_error');
  }
};
