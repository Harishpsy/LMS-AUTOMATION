/**
 * Theme Module
 * Manages Dark / Light mode switching and localStorage persistence
 */

const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIconSun = document.getElementById('themeIconSun');
const themeIconMoon = document.getElementById('themeIconMoon');
const themeToggleLabel = document.getElementById('themeToggleLabel');

/**
 * Apply theme to document root and update UI icons
 * @param {'dark'|'light'} theme
 */
export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('lms_theme', theme);

  if (theme === 'light') {
    if (themeIconSun) themeIconSun.classList.remove('hidden');
    if (themeIconMoon) themeIconMoon.classList.add('hidden');
    if (themeToggleLabel) themeToggleLabel.textContent = 'Dark Mode';
  } else {
    if (themeIconSun) themeIconSun.classList.add('hidden');
    if (themeIconMoon) themeIconMoon.classList.remove('hidden');
    if (themeToggleLabel) themeToggleLabel.textContent = 'Light Mode';
  }
}

/**
 * Initialize theme from localStorage or default to dark
 */
export function initTheme() {
  const savedTheme = localStorage.getItem('lms_theme') || 'dark';
  applyTheme(savedTheme);

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      const newTheme = currentTheme === 'light' ? 'dark' : 'light';
      applyTheme(newTheme);
    });
  }

  const btnRestartServer = document.getElementById('btnRestartServer');
  if (btnRestartServer && !btnRestartServer.dataset.bound) {
    btnRestartServer.dataset.bound = '1';
    btnRestartServer.addEventListener('click', onRestartServer);
  }
}

async function onRestartServer() {
  const btn = document.getElementById('btnRestartServer');
  if (btn) {
    btn.disabled = true;
    btn.innerText = '⏳ Restarting...';
  }

  try {
    await fetch('/api/server/restart', { method: 'POST' });
  } catch {
    // Connection may close immediately as the server exits
  }

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 500));
    try {
      const ping = await fetch('/api/pdf-gen/daily-banners', { cache: 'no-store' });
      if (ping.ok) {
        window.location.reload();
        return;
      }
    } catch {
      // Still restarting
    }
  }

  alert('Server did not respond within 15 seconds. Please check the terminal.');
  if (btn) {
    btn.disabled = false;
    btn.innerText = '🔁 Restart Server';
  }
}

