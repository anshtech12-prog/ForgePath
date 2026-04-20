const Experiment = require('../../models/Experiment');
const { updateGamification } = require('../services/gamification');

// Whitelist of allowed fields for experiment creation/update
const ALLOWED_FIELDS = [
  'title', 'technology', 'framework', 'category', 'setupDetails',
  'stepsPerformed', 'expectedResult', 'observedOutcome', 'issuesFaced',
  'solutionNotes', 'tags', 'difficulty', 'status', 'visibility', 'isFavorite'
];

function sanitizeBody(body) {
  const clean = {};
  ALLOWED_FIELDS.forEach(field => {
    if (body[field] !== undefined) {
      // Trim strings
      clean[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
    }
  });
  return clean;
}

exports.createExperiment = async (req, res) => {
  try {
    const data = sanitizeBody(req.body);

    if (!data.title || !data.technology) {
      return res.status(400).json({ success: false, message: 'Title and Technology are required' });
    }

    const experiment = new Experiment({ ...data, userId: req.user._id });
    await experiment.save();

    // Trigger Gamification — now returns updated stats
    const gamificationResult = await updateGamification(req.user._id, { action: 'add_experiment' });

    res.status(201).json({
      success: true,
      message: 'Experiment created',
      data: experiment,
      gamification: gamificationResult || { xp: 0, level: 0, tier: 'Novice', xpGain: 0, newBadges: [] }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getExperiments = async (req, res) => {
  try {
    const filters = { userId: req.user._id };
    if (req.query.technology) filters.technology = new RegExp(req.query.technology, 'i');
    if (req.query.status) filters.status = req.query.status;

    let sortOption = { createdAt: -1 };
    if (req.query.sort === 'oldest') sortOption = { createdAt: 1 };

    const experiments = await Experiment.find(filters).sort(sortOption).lean();
    res.json({ success: true, message: 'Experiments fetched', data: experiments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getExperimentById = async (req, res) => {
  try {
    const experiment = await Experiment.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!experiment) return res.status(404).json({ success: false, message: 'Experiment not found' });
    res.json({ success: true, message: 'Experiment fetched', data: experiment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateExperiment = async (req, res) => {
  try {
    const data = sanitizeBody(req.body);
    const experiment = await Experiment.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      data,
      { new: true, runValidators: true }
    );
    if (!experiment) return res.status(404).json({ success: false, message: 'Experiment not found' });

    // Trigger Gamification
    const gamificationResult = await updateGamification(req.user._id, { action: 'update_experiment' });

    res.json({
      success: true,
      message: 'Experiment updated',
      data: experiment,
      gamification: gamificationResult
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteExperiment = async (req, res) => {
  try {
    const experiment = await Experiment.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!experiment) return res.status(404).json({ success: false, message: 'Experiment not found' });
    res.json({ success: true, message: 'Experiment deleted', data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
