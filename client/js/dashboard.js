document.addEventListener('DOMContentLoaded', async () => {
  if (!checkAuth()) return;

  try {
    // Fetch dashboard stats and activity data in parallel
    const [statsRes, activityRes] = await Promise.all([
      api.get('/dashboard'),
      api.get('/dashboard/activity')
    ]);

    if (statsRes.success) {
      const stats = statsRes.data;
      updateBasicStats(stats);
      updateGamificationUI(stats);
      updateRecentExperiments(stats);
      renderTechDistribution(stats.techDistribution || []);
      renderWeeklyChart(stats.weeklyTrend || []);
    }

    if (activityRes.success) {
      const actData = activityRes.data;
      renderActivityHeatmap(actData.activity || {});
      animateValue('currentStreak', actData.currentStreak || 0);
      animateValue('longestStreak', actData.longestStreak || 0);
      animateValue('totalContributions', actData.totalContributions || 0);
    }
  } catch (error) {
    console.error('Dashboard load error:', error);
    showToast('Failed to load dashboard data', 'error');
  }
});

// ═══ BASIC STATS ═══
function updateBasicStats(stats) {
  animateValue('totalExp', stats.totalExperiments || 0);
  animateValue('successRate', stats.successRate || 0, '%');
  animateValue('recentCount', (stats.recentExperiments || []).length);
  animateValue('badgeCount', (stats.badges || []).length);

  if (stats.userName) {
    const greetEl = document.getElementById('userGreeting');
    if (greetEl) greetEl.textContent = `Hi, ${stats.userName}`;
  }
}

// ═══ GAMIFICATION ═══
function updateGamificationUI(stats) {
  const tierEl = document.getElementById('userTier');
  const levelEl = document.getElementById('userLevel');
  const xpEl = document.getElementById('userXp');
  const xpBar = document.getElementById('xpBar');
  const badgesList = document.getElementById('badgesList');
  const currentTierLabel = document.getElementById('currentTierLabel');
  const nextTierLabel = document.getElementById('nextTierLabel');

  const xp = stats.xp || 0;
  const level = stats.level || Math.floor(xp / 100);
  const tier = stats.tier || 'Novice';

  if (tierEl) tierEl.textContent = tier;
  if (levelEl) levelEl.textContent = `Level ${level}`;
  
  // Animate XP value counting up
  if (xpEl) {
    animateXpCounter(xpEl, xp);
  }
  
  // XP Progress bar — map to tiers
  const tiers = [
    { name: 'Master', xp: 1000 },
    { name: 'Expert', xp: 600 },
    { name: 'Adept', xp: 300 },
    { name: 'Apprentice', xp: 100 },
    { name: 'Novice', xp: 0 }
  ];
  
  const currentTierIdx = tiers.findIndex(t => xp >= t.xp);
  const currentTier = tiers[currentTierIdx] || tiers[tiers.length - 1];
  const nextTier = tiers[currentTierIdx - 1];
  
  let progress = 100;
  if (nextTier) {
    const range = nextTier.xp - currentTier.xp;
    const earned = xp - currentTier.xp;
    progress = Math.min(100, Math.round((earned / range) * 100));
  }
  
  if (xpBar) {
    setTimeout(() => { xpBar.style.width = `${progress}%`; }, 300);
  }

  // Update tier labels
  if (currentTierLabel) {
    currentTierLabel.textContent = `${currentTier.name} (${currentTier.xp} XP)`;
  }
  if (nextTierLabel) {
    if (nextTier) {
      nextTierLabel.textContent = `Next: ${nextTier.name} (${nextTier.xp} XP)`;
    } else {
      nextTierLabel.textContent = '🎉 Max Tier Reached!';
    }
  }

  if (badgesList) {
    badgesList.innerHTML = '';
    const badges = stats.badges || [];
    if (badges.length === 0) {
      badgesList.innerHTML = '<p class="text-secondary text-sm">No badges earned yet. Start experimenting!</p>';
    } else {
      badges.forEach(b => {
        const badge = b.badgeId;
        const item = document.createElement('span');
        item.className = 'badge-item';
        item.textContent = badge ? `${badge.iconUrl || '🎖️'} ${badge.name}` : '🎖️ Badge';
        item.title = badge ? badge.description : '';
        badgesList.appendChild(item);
      });
    }
  }
}

// ═══ ANIMATED XP COUNTER (smooth increment effect) ═══
function animateXpCounter(el, target) {
  const duration = 1500;
  const startTime = performance.now();
  const startVal = 0;

  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // Ease out expo for dramatic feel
    const eased = 1 - Math.pow(2, -10 * progress);
    const current = Math.round(startVal + (target - startVal) * eased);
    el.textContent = current;

    if (progress < 1) {
      requestAnimationFrame(update);
    } else {
      el.textContent = target;
    }
  }

  requestAnimationFrame(update);
}

// ═══ RECENT EXPERIMENTS ═══
function updateRecentExperiments(stats) {
  const container = document.getElementById('recentExperimentsList');
  const experiments = stats.recentExperiments || [];
  
  if (!container) return;
  
  if (experiments.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-state-icon">🧪</span>
        <h3>No experiments yet</h3>
        <p>Start documenting your research journey</p>
        <a href="/add-experiment" class="btn btn-primary">Create Your First Experiment</a>
      </div>`;
    return;
  }
  
  container.innerHTML = experiments.map(exp => `
    <div class="experiment-item" onclick="window.location.href='/experiment-details?id=${exp._id}'" role="button" tabindex="0">
      <div>
        <h4 style="margin:0;font-size:0.95rem">${escapeHtml(exp.title)}</h4>
        <p class="text-sm text-secondary" style="margin-top:0.2rem">${escapeHtml(exp.technology)}</p>
      </div>
      <span class="badge ${exp.status === 'Success' ? 'badge-success' : exp.status === 'Failed' ? 'badge-danger' : 'badge-primary'}">${escapeHtml(exp.status || 'Draft')}</span>
    </div>
  `).join('');
}

// ═══ TECHNOLOGY DISTRIBUTION ═══
function renderTechDistribution(techData) {
  const container = document.getElementById('techDistChart');
  if (!container) return;

  if (techData.length === 0) {
    container.innerHTML = '<p class="text-secondary text-sm">No data yet</p>';
    return;
  }

  const maxCount = Math.max(...techData.map(t => t.count));
  const colors = ['#3b82f6', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#f97316'];

  container.innerHTML = techData.map((tech, i) => {
    const pct = Math.round((tech.count / maxCount) * 100);
    const color = colors[i % colors.length];
    return `
      <div class="tech-item">
        <span class="tech-name">${escapeHtml(tech.name)}</span>
        <div class="tech-bar-bg">
          <div class="tech-bar-fill" style="width:0%;background:${color};" data-width="${pct}%"></div>
        </div>
        <span class="tech-count">${tech.count}</span>
      </div>`;
  }).join('');

  // Animate bars
  setTimeout(() => {
    container.querySelectorAll('.tech-bar-fill').forEach(bar => {
      bar.style.width = bar.dataset.width;
    });
  }, 200);
}

// ═══ WEEKLY TREND CHART (Canvas) ═══
function renderWeeklyChart(weeklyData) {
  const canvas = document.getElementById('weeklyChart');
  if (!canvas || weeklyData.length === 0) return;

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const padding = { top: 20, right: 20, bottom: 40, left: 40 };
  const chartW = W - padding.left - padding.right;
  const chartH = H - padding.top - padding.bottom;
  
  const maxVal = Math.max(...weeklyData.map(w => w.count), 1);
  const barWidth = chartW / weeklyData.length * 0.6;
  const gap = chartW / weeklyData.length;

  // Grid lines
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + chartH - (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(W - padding.right, y);
    ctx.stroke();
  }

  // Bars with gradient
  weeklyData.forEach((week, i) => {
    const x = padding.left + i * gap + (gap - barWidth) / 2;
    const barH = (week.count / maxVal) * chartH;
    const y = padding.top + chartH - barH;

    const gradient = ctx.createLinearGradient(x, y, x, padding.top + chartH);
    gradient.addColorStop(0, 'rgba(59, 130, 246, 0.9)');
    gradient.addColorStop(1, 'rgba(59, 130, 246, 0.2)');

    // Rounded rect
    ctx.fillStyle = gradient;
    ctx.beginPath();
    const r = 4;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + barWidth - r, y);
    ctx.quadraticCurveTo(x + barWidth, y, x + barWidth, y + r);
    ctx.lineTo(x + barWidth, padding.top + chartH);
    ctx.lineTo(x, padding.top + chartH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.fill();

    // Value on top
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(week.count, x + barWidth / 2, y - 6);

    // Week label
    ctx.fillStyle = '#64748b';
    ctx.font = '500 11px "Inter", sans-serif';
    ctx.fillText(week.week, x + barWidth / 2, padding.top + chartH + 20);
  });
}

// ═══ ACTIVITY HEATMAP ═══
function renderActivityHeatmap(activityMap) {
  const grid = document.getElementById('heatmapGrid');
  const monthsRow = document.getElementById('heatmapMonths');
  const labelsCol = document.getElementById('heatmapLabels');
  const tooltip = document.getElementById('heatmapTooltip');
  
  if (!grid) return;

  const today = new Date();
  const weeks = [];
  const dayNames = ['Sun', '', 'Tue', '', 'Thu', '', 'Sat'];
  
  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - startDate.getDay());
  startDate.setDate(startDate.getDate() - (51 * 7));
  
  let currentDate = new Date(startDate);
  
  for (let w = 0; w < 52; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = activityMap[dateStr] || 0;
      const isFuture = currentDate > today;
      week.push({ date: dateStr, count, isFuture, dayOfWeek: d });
      currentDate.setDate(currentDate.getDate() + 1);
    }
    weeks.push(week);
  }

  if (labelsCol) {
    labelsCol.innerHTML = dayNames.map(name => 
      `<span>${name}</span>`
    ).join('');
  }

  if (monthsRow) {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    let lastMonth = -1;
    let monthHtml = '';
    
    weeks.forEach(week => {
      const firstDay = new Date(week[0].date);
      const month = firstDay.getMonth();
      if (month !== lastMonth) {
        monthHtml += `<span>${months[month]}</span>`;
        lastMonth = month;
      } else {
        monthHtml += `<span></span>`;
      }
    });
    
    monthsRow.innerHTML = monthHtml;
  }

  grid.innerHTML = '';
  
  weeks.forEach(week => {
    const col = document.createElement('div');
    col.className = 'heatmap-col';
    
    week.forEach(day => {
      const cell = document.createElement('div');
      cell.className = `heatmap-cell level-${getHeatLevel(day.count)}`;
      
      if (day.isFuture) {
        cell.style.opacity = '0.15';
        cell.style.cursor = 'default';
      }
      
      cell.dataset.date = day.date;
      cell.dataset.count = day.count;
      
      cell.addEventListener('mouseenter', (e) => {
        if (day.isFuture) return;
        const d = new Date(day.date + 'T12:00:00');
        const formatted = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        const countText = day.count === 0 ? 'No activity' : `${day.count} contribution${day.count > 1 ? 's' : ''}`;
        tooltip.textContent = `${countText} on ${formatted}`;
        tooltip.style.display = 'block';
        
        const rect = cell.getBoundingClientRect();
        tooltip.style.left = `${rect.left + rect.width / 2 - tooltip.offsetWidth / 2}px`;
        tooltip.style.top = `${rect.top - tooltip.offsetHeight - 8}px`;
      });
      
      cell.addEventListener('mouseleave', () => {
        tooltip.style.display = 'none';
      });
      
      col.appendChild(cell);
    });
    
    grid.appendChild(col);
  });
}

function getHeatLevel(count) {
  if (count === 0) return 0;
  if (count <= 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

// ═══ ANIMATED COUNTER ═══
function animateValue(elementId, target, suffix = '') {
  const el = document.getElementById(elementId);
  if (!el) return;
  
  const duration = 1200;
  const start = 0;
  const startTime = performance.now();
  
  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Ease out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(start + (target - start) * eased);
    
    el.textContent = current + suffix;
    
    if (progress < 1) {
      requestAnimationFrame(update);
    }
  }
  
  requestAnimationFrame(update);
}
