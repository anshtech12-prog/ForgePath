const mongoose = require('mongoose');

const experimentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  technology: { type: String, required: true, index: true },
  framework: { type: String },
  category: { type: String },
  setupDetails: { type: String },
  stepsPerformed: { type: String },
  expectedResult: { type: String },
  observedOutcome: { type: String },
  issuesFaced: { type: String },
  solutionNotes: { type: String },
  tags: [{ type: String }],
  difficulty: { type: String },
  status: { type: String, index: true },
  visibility: { type: String, default: 'private' },
  isFavorite: { type: Boolean, default: false },
  rating: { type: Number, min: 1, max: 5 }
}, {
  timestamps: true // Automatically adds createdAt and updatedAt
});

// Compound index for common queries
experimentSchema.index({ userId: 1, createdAt: -1 });
experimentSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model('Experiment', experimentSchema);
