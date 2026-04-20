document.addEventListener('DOMContentLoaded', async () => {
  if (!checkAuth()) return;

  try {
    const [profileRes, statsRes] = await Promise.all([
      api.get('/auth/me'),
      api.get('/dashboard')
    ]);
    
    if (profileRes.success) {
      const user = profileRes.data;
      
      document.getElementById('profileName').textContent = user.name || 'User';
      document.getElementById('profileEmail').textContent = user.email || '';
      document.getElementById('profileTier').textContent = user.tier || 'Novice';
      document.getElementById('profileXp').textContent = `${user.xp || 0} XP`;
      
      if (user.name) {
        document.getElementById('avatarInitials').textContent = user.name.charAt(0).toUpperCase();
      }

      // Stats
      const pStatBadges = document.getElementById('pStatBadges');
      if (pStatBadges) pStatBadges.textContent = (user.badges || []).length;
      
      const pStatJoined = document.getElementById('pStatJoined');
      if (pStatJoined && user.createdAt) {
        const d = new Date(user.createdAt);
        pStatJoined.textContent = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      }

      // Badges
      const badgesContainer = document.getElementById('profileBadges');
      if (user.badges && user.badges.length > 0) {
        badgesContainer.innerHTML = user.badges.map(b => {
          const badge = b.badgeId;
          return `
            <div class="profile-badge-card">
              <span class="badge-emoji">${badge ? badge.iconUrl || '🎖️' : '🎖️'}</span>
              <strong>${escapeHtml(badge ? badge.name : 'Badge')}</strong>
              ${badge && badge.description ? `<span class="badge-date" title="${escapeHtml(badge.description)}">${escapeHtml(badge.description)}</span>` : ''}
              <span class="badge-date">Earned ${new Date(b.earnedAt).toLocaleDateString()}</span>
            </div>`;
        }).join('');
      } else {
        badgesContainer.innerHTML = `
          <div class="empty-state" style="padding:2rem 1rem;">
            <span class="empty-state-icon">🎖️</span>
            <h3>No badges yet</h3>
            <p>Start experimenting to unlock achievements!</p>
          </div>`;
      }
    }
    
    if (statsRes.success) {
      const pStatExp = document.getElementById('pStatExp');
      if (pStatExp) pStatExp.textContent = statsRes.data.totalExperiments || 0;
    }
  } catch (error) {
    console.error('Profile load error:', error);
    showToast('Failed to load profile data', 'error');
  }
});
