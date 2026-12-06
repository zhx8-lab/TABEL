(() => {
  'use strict';
  const SUPABASE_URL = 'https://qroideogccdulbhgcoho.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_MDVxT8l2Jfj-njDRCVD4Xg_r7Ng4NtX';

  const client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  const overlay = document.getElementById('authOverlay');
  const form = document.getElementById('authForm');
  const emailInput = document.getElementById('authEmail');
  const passwordInput = document.getElementById('authPassword');
  const message = document.getElementById('authMessage');

  const profileToggle = document.getElementById('profileMenuToggle');
  const profileMenu = document.getElementById('profileMenu');
  const logoutButton = document.getElementById('logoutButton');

  function closeProfileMenu() {
    if (!profileMenu || !profileToggle) return;
    profileMenu.hidden = true;
    profileToggle.setAttribute('aria-expanded', 'false');
  }

  function showLogin() {
    overlay.hidden = false;
    document.body.classList.remove('authenticated');
    closeProfileMenu();
  }

  function showApp() {
    overlay.hidden = true;
    document.body.classList.add('authenticated');
  }

  if (profileToggle && profileMenu) {
    profileToggle.addEventListener('click', () => {
      const willOpen = profileMenu.hidden;
      profileMenu.hidden = !willOpen;
      profileToggle.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.profile-menu-wrap')) closeProfileMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeProfileMenu();
    });
  }

  if (logoutButton && !logoutButton.dataset.bound) {
    logoutButton.dataset.bound = '1';
    logoutButton.addEventListener('click', async () => {
      logoutButton.disabled = true;
      const { error } = await client.auth.signOut();
      if (error) {
        alert('Не удалось выйти: ' + error.message);
        logoutButton.disabled = false;
      }
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    message.textContent = 'Проверяем данные…';

    const { error } = await client.auth.signInWithPassword({
      email: emailInput.value.trim(),
      password: passwordInput.value
    });

    if (error) {
      message.textContent = 'Ошибка входа. Проверь email и пароль.';
      return;
    }

    passwordInput.value = '';
    message.textContent = '';
  });

  client.auth.onAuthStateChange((event, session) => {
    if (session) {
      showApp();
    } else {
      showLogin();
    }
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error || !data.session) {
      showLogin();
    } else {
      showApp();
    }
  });

  window.tabelSupabase = client;
})();
