const User = require('../../models/User');
const Badge = require('../../models/Badge');
const Experiment = require('../../models/Experiment');
const Activity = require('../../models/Activity');
const Notification = require('../../models/Notification');

const TIERS = [
  { name: 'Master', xpRequired: 1000 },
  { name: 'Expert', xpRequired: 600 },
  { name: 'Adept', xpRequired: 300 },
  { name: 'Apprentice', xpRequired: 100 },
  { name: 'Novice', xpRequired: 0 }
];

const XP_REWARDS = {
  add_experiment: 10,
  compare: 10
};

const checkAndAwardBadges = async (user, actionData) => {
  const experimentCount = await Experiment.countDocuments({ userId: user._id });
  let newBadgesEarned = [];

  const awardBadge = async (milestone) => {
    const badge = await Badge.findOne({ milestoneTrigger: milestone });
    if (badge) {
      const alreadyHas = user.badges.find(b => b.badgeId.toString() === badge._id.toString());
      if (!alreadyHas) {
        user.badges.push({ badgeId: badge._id });
        newBadgesEarned.push(badge);
      }
    }
  };

  if (experimentCount === 1) await awardBadge('First Experiment');
  if (experimentCount >= 5) await awardBadge('5 Experiments');
  if (experimentCount >= 10) await awardBadge('10 Experiments');
  if (actionData && actionData.action === 'compare') await awardBadge('Comparator');

  return newBadgesEarned;
};

/**
 * Update gamification stats for a user using atomic operations.
 * Returns { xp, level, tier, newBadges } on success, or null on failure.
 */
const updateGamification = async (userId, actionData = null) => {
  try {
    const action = actionData?.action;
    const xpGain = XP_REWARDS[action] || 0;

    // ── Step 1: Atomically increment XP and get updated user ──
    let user;
    if (xpGain > 0) {
      user = await User.findByIdAndUpdate(
        userId,
        {
          $inc: { xp: xpGain },
          $set: { lastActiveAt: new Date() }
        },
        { new: true }
      );
    } else {
      user = await User.findByIdAndUpdate(
        userId,
        { $set: { lastActiveAt: new Date() } },
        { new: true }
      );
    }

    if (!user) return null;

    // ── Step 2: Compute level from updated XP ──
    const newLevel = Math.floor(user.xp / 100);
    if (newLevel !== user.level) {
      user.level = newLevel;
    }

    // ── Step 3: Check tier upgrade ──
    const oldTier = user.tier || 'Novice';
    const currentTier = TIERS.find(t => user.xp >= t.xpRequired);
    if (currentTier && currentTier.name !== oldTier) {
      user.tier = currentTier.name;

      // Create tier-up notification
      try {
        await Notification.create({
          userId,
          type: 'tier_up',
          title: `Tier Up: ${currentTier.name}!`,
          message: `Congratulations! You've advanced from ${oldTier} to ${currentTier.name}. Keep experimenting!`,
          icon: '🏅'
        });
      } catch (e) { console.error('Notification error:', e.message); }
    }

    // ── Step 4: Check badges ──
    const newBadges = await checkAndAwardBadges(user, actionData);
    if (newBadges.length > 0) {
      for (const badge of newBadges) {
        try {
          await Notification.create({
            userId,
            type: 'badge_earned',
            title: `Badge Earned: ${badge.name}`,
            message: badge.description || `You've unlocked the ${badge.name} badge!`,
            icon: badge.iconUrl || '🎖️'
          });
        } catch (e) { console.error('Notification error:', e.message); }
      }
    }

    // ── Step 5: Save level/tier/badge changes ──
    await user.save();

    // ── Step 6: Track daily activity ──
    const today = new Date().toISOString().split('T')[0];
    await Activity.findOneAndUpdate(
      { userId, date: today },
      { $inc: { activity_count: 1 } },
      { upsert: true, new: true }
    );

    console.log(`[Gamification] User ${userId}: +${xpGain} XP → Total: ${user.xp} XP | Level ${user.level} | Tier: ${user.tier}`);

    // Return updated stats for API response
    return {
      xp: user.xp,
      level: user.level,
      tier: user.tier,
      xpGain,
      newBadges: newBadges.map(b => ({ name: b.name, icon: b.iconUrl || '🎖️' }))
    };
  } catch (err) {
    console.error('Error updating gamification:', err);
    return null;
  }
};

module.exports = { updateGamification };
