const Experiment = require('../../models/Experiment');
const User = require('../../models/User');
const Activity = require('../../models/Activity');

exports.getDashboardStats = async (req, res) => {
  try {
    const experiments = await Experiment.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    
    const totalExperiments = experiments.length;
    const successful = experiments.filter(e => e.status && e.status.toLowerCase() === 'success').length;
    const failed = experiments.filter(e => e.status && e.status.toLowerCase() === 'failed').length;
    const inProgress = experiments.filter(e => e.status && e.status.toLowerCase() === 'in progress').length;
    const successRate = totalExperiments === 0 ? 0 : Math.round((successful / totalExperiments) * 100);
    
    // Get fully populated user with badges
    const user = await User.findById(req.user._id).populate('badges.badgeId').lean();

    // Compute level from XP (in case it hasn't been updated)
    const xp = user.xp || 0;
    const level = Math.floor(xp / 100);

    // Compute tier thresholds for progress bar
    const TIERS = [
      { name: 'Master', xp: 1000 },
      { name: 'Expert', xp: 600 },
      { name: 'Adept', xp: 300 },
      { name: 'Apprentice', xp: 100 },
      { name: 'Novice', xp: 0 }
    ];

    const currentTierIdx = TIERS.findIndex(t => xp >= t.xp);
    const currentTier = TIERS[currentTierIdx] || TIERS[TIERS.length - 1];
    const nextTier = TIERS[currentTierIdx - 1] || null;

    // Technology distribution
    const techMap = {};
    experiments.forEach(exp => {
      const tech = exp.technology || 'Other';
      techMap[tech] = (techMap[tech] || 0) + 1;
    });
    const techDistribution = Object.entries(techMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Category distribution
    const catMap = {};
    experiments.forEach(exp => {
      const cat = exp.category || 'Uncategorized';
      catMap[cat] = (catMap[cat] || 0) + 1;
    });
    const categoryDistribution = Object.entries(catMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Weekly trend (last 4 weeks)
    const weeklyTrend = [];
    for (let i = 3; i >= 0; i--) {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - (i * 7 + weekStart.getDay()));
      weekStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      
      const count = experiments.filter(exp => {
        const d = new Date(exp.createdAt);
        return d >= weekStart && d < weekEnd;
      }).length;
      
      weeklyTrend.push({
        week: `W${4 - i}`,
        count,
        startDate: weekStart.toISOString().split('T')[0]
      });
    }

    res.json({
      success: true,
      message: 'Dashboard stats fetched',
      data: {
        totalExperiments,
        successRate,
        successful,
        failed,
        inProgress,
        xp,
        level,
        tier: user.tier || 'Novice',
        nextTierName: nextTier ? nextTier.name : null,
        nextTierXp: nextTier ? nextTier.xp : null,
        currentTierXp: currentTier.xp,
        badges: user.badges || [],
        userName: user.name,
        streak: user.streak || 0,
        recentExperiments: experiments.slice(0, 5),
        techDistribution,
        categoryDistribution,
        weeklyTrend
      }
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getActivityData = async (req, res) => {
  try {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    
    const activities = await Activity.find({
      userId: req.user._id,
      date: { $gte: oneYearAgo.toISOString().split('T')[0] }
    }).sort({ date: -1 }).lean();

    // Format for heatmap: { "YYYY-MM-DD": count }
    const activityMap = {};
    activities.forEach(a => {
      activityMap[a.date] = a.activity_count;
    });

    // Calculate Streaks
    let currentStreak = 0;
    let longestStreak = 0;

    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    // Check if streak is still active (today or yesterday)
    let hasRecentActivity = activityMap[today] || activityMap[yesterdayStr];
    
    if (hasRecentActivity) {
      let checkDate = new Date();
      if (!activityMap[today] && activityMap[yesterdayStr]) {
          checkDate.setDate(checkDate.getDate() - 1);
      }
      
      while (true) {
        const dateStr = checkDate.toISOString().split('T')[0];
        if (activityMap[dateStr]) {
          currentStreak++;
          checkDate.setDate(checkDate.getDate() - 1);
        } else {
          break;
        }
      }
    }

    // Longest Streak
    const sortedDates = Object.keys(activityMap).sort();
    if (sortedDates.length > 0) {
      let streak = 1;
      for (let i = 1; i < sortedDates.length; i++) {
        const d1 = new Date(sortedDates[i-1]);
        const d2 = new Date(sortedDates[i]);
        const diffTime = Math.abs(d2 - d1);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
          streak++;
        } else {
          longestStreak = Math.max(longestStreak, streak);
          streak = 1;
        }
      }
      longestStreak = Math.max(longestStreak, streak);
    }
    
    longestStreak = Math.max(longestStreak, currentStreak);

    // Total contributions this year
    const totalContributions = Object.values(activityMap).reduce((sum, c) => sum + c, 0);

    res.json({
      success: true,
      data: {
        activity: activityMap,
        currentStreak,
        longestStreak,
        totalContributions
      }
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
