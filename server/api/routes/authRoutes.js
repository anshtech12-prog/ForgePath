const express = require('express');
const router = express.Router();
const passport = require('passport');
const { register, login, logout, getMe, oauthCallback } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

// ═══ Google OAuth ═══
// Checks if the Google strategy is registered before attempting auth
router.get('/google', (req, res, next) => {
  if (!passport._strategies.google) {
    return res.status(503).json({
      success: false,
      message: 'Google authentication is not configured. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your .env file.'
    });
  }
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

router.get('/google/callback', (req, res, next) => {
  if (!passport._strategies.google) {
    return res.redirect('/login?error=google_not_configured');
  }
  passport.authenticate('google', {
    failureRedirect: '/login?error=google_failed',
    session: false
  })(req, res, () => {
    oauthCallback(req, res);
  });
});

// ═══ GitHub OAuth ═══
router.get('/github', (req, res, next) => {
  if (!passport._strategies.github) {
    return res.status(503).json({
      success: false,
      message: 'GitHub authentication is not configured. Please add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to your .env file.'
    });
  }
  passport.authenticate('github', { scope: ['user:email'] })(req, res, next);
});

router.get('/github/callback', (req, res, next) => {
  if (!passport._strategies.github) {
    return res.redirect('/login?error=github_not_configured');
  }
  passport.authenticate('github', {
    failureRedirect: '/login?error=github_failed',
    session: false
  })(req, res, () => {
    oauthCallback(req, res);
  });
});

module.exports = router;
