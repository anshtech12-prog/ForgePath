const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String },
  googleId: { type: String },
  githubId: { type: String },
  avatar: { type: String },
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 0 },
  tier: { type: String, default: 'Novice' },
  streak: { type: Number, default: 0 },
  lastActiveAt: { type: Date },

  // Auth provider tracking
  provider: { type: String, enum: ['local', 'google', 'github'], default: 'local' },
  providerId: { type: String },

  // Brute-force protection
  failedAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date, default: null },

  badges: [{
    badgeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Badge' },
    earnedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

userSchema.pre('save', async function () {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) {
    return;
  }

  // Basic protection against hashing empty passwords (if handled elsewhere)
  if (!this.password) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.generateToken = function () {
  const jwt = require('jsonwebtoken');
  return jwt.sign({ id: this._id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// Check if account is currently locked (auto-clear expired locks)
userSchema.methods.isLocked = function () {
  if (this.lockUntil && this.lockUntil > new Date()) {
    return true;
  }
  // If lock has expired, reset it (will be saved by caller)
  if (this.lockUntil && this.lockUntil <= new Date()) {
    this.lockUntil = null;
    this.failedAttempts = 0;
  }
  return false;
};

// Increment failed login attempts and lock if threshold reached
userSchema.methods.incFailedAttempts = async function () {
  const MAX_ATTEMPTS = 5;
  const LOCK_TIME_MS = 30 * 1000; // 30 seconds

  const updates = { $inc: { failedAttempts: 1 } };

  // If current attempts + 1 hits the max, set lockUntil
  if (this.failedAttempts + 1 >= MAX_ATTEMPTS) {
    updates.$set = { lockUntil: new Date(Date.now() + LOCK_TIME_MS) };
  }

  await this.constructor.findByIdAndUpdate(this._id, updates);
};

// Reset failed attempts on successful login
userSchema.methods.resetFailedAttempts = async function () {
  await this.constructor.findByIdAndUpdate(this._id, {
    $set: { failedAttempts: 0, lockUntil: null }
  });
};

module.exports = mongoose.model('User', userSchema);
