// Auth helper for pages that include this script

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;

      try {
        const response = await api.post('/auth/login', { email, password });
        if (response.success) {
          localStorage.setItem('forgepath_token', response.data.token);
          localStorage.setItem('forgepath_user', JSON.stringify(response.data));
          window.location.href = '/dashboard';
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('name').value;
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;

      try {
        const response = await api.post('/auth/register', { name, email, password });
        if (response.success) {
          localStorage.setItem('forgepath_token', response.data.token);
          localStorage.setItem('forgepath_user', JSON.stringify(response.data));
          window.location.href = '/dashboard';
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // Handle OAuth error params in URL  
  const urlParams = new URLSearchParams(window.location.search);
  const error = urlParams.get('error');
  if (error) {
    const errorMessages = {
      'unavailable': 'Social login is currently unavailable.',
      'google_not_configured': 'Google login is not configured. Contact the administrator.',
      'github_not_configured': 'GitHub login is not configured. Contact the administrator.',
      'google_failed': 'Google authentication failed. Please try again.',
      'github_failed': 'GitHub authentication failed. Please try again.',
      'auth_failed': 'Authentication failed. Please try again.',
      'server_error': 'A server error occurred. Please try again later.'
    };
    
    const message = errorMessages[error] || 'An error occurred during login.';
    if (typeof showToast === 'function') {
      showToast(message, 'error');
    }
    
    // Clean URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }
});
