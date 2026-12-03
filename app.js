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

  function showLogin() {
    overlay.hidden = false;
    document.body.classList.remove('authenticated');
    document.getElementById('logoutButton')?.remove();
  }

  function showApp() {
    overlay.hidden = true;
    document.body.classList.add('authenticated');

    if (!document.getElementById('logoutButton')) {
      const button = document.createElement('button');
      button.id = 'logoutButton';
      button.textContent = 'Выйти';
      button.type = 'button';

      button.addEventListener('click', async () => {
        button.disabled = true;
        const { error } = await client.auth.signOut();

        if (error) {
          alert('Не удалось выйти: ' + error.message);
          button.disabled = false;
        }
      });

      document.body.appendChild(button);
    }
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
