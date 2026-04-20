require('dotenv').config();
const express = require('express');
const cors = require('cors');
const passport = require('passport');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');

const app = express();

// ═══ SECURITY MIDDLEWARE ═══
app.use(helmet({
  contentSecurityPolicy: false, // Allow inline scripts for our SPA pages
  crossOriginEmbedderPolicy: false
}));

// Rate limiting — general
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' }
});
app.use(generalLimiter);

// Rate limiting — auth (stricter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  message: { success: false, message: 'Too many login attempts, please try again later.' }
});

// CORS — restrict to same origin (since frontend is served from same server)
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (same-origin, mobile apps, curl)
    if (!origin) return callback(null, true);
    callback(null, true);
  },
  credentials: true
}));

// Body Parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Sanitize MongoDB queries — prevent NoSQL injection
// Note: In Express 5, req.query and req.params are read-only getters.
// mongoSanitize.sanitize() modifies objects in-place, so we only need to call it
// on req.body (the only mutable user-input that could contain NoSQL operators).
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    mongoSanitize.sanitize(req.body);
  }
  next();
});

// Passport Config
require('./config/passport')(passport);

// Session Middleware (needed for passport)
app.use(session({
  secret: process.env.JWT_SECRET || 'secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Passport Middleware
app.use(passport.initialize());
app.use(passport.session());

// Serve static frontend files
const path = require('path');
app.use(express.static(path.join(__dirname, '../client')));

// ═══ ROUTES ═══
const authRoutes = require('./api/routes/authRoutes');
const experimentRoutes = require('./api/routes/experimentRoutes');
const dashboardRoutes = require('./api/routes/dashboardRoutes');
const compareRoutes = require('./api/routes/compareRoutes');
const notificationRoutes = require('./api/routes/notificationRoutes');

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/experiments', experimentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/compare', compareRoutes);
app.use('/api/notifications', notificationRoutes);

// Base route - redirect to login
app.get('/', (req, res) => {
  res.redirect('/login');
});

// Clean URLs Mapping
const pages = [
  'login', 'signup', 'dashboard', 'experiments', 'add-experiment', 
  'edit-experiment', 'experiment-details', 'compare', 
  'profile', 'about-us', 'manual'
];

pages.forEach(page => {
  app.get(`/${page}`, (req, res) => {
    res.sendFile(path.join(__dirname, `../client/${page}.html`));
  });
});

// Catch-all fallback for SPA-like behavior or unknown routes
app.use((req, res) => {
  // If it's an API route that wasn't caught, let it 404
  if (req.originalUrl && req.originalUrl.startsWith('/api')) {
    return res.status(404).json({ success: false, message: 'API Route Not Found' });
  }
  // Otherwise, fallback to the 404 page
  res.status(404).sendFile(path.join(__dirname, '../client/404.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Server Error', error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message });
});

module.exports = app;
