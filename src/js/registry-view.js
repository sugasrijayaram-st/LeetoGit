/* Shared repository statistics UI. Only verified registry snapshots drive counts. */
(() => {
  const key = 'leetogit_registry_active';
  function create({ button, status, document = globalThis.document }) {
    let running = false;
    let started = false;
    let revision = 0;
    function show(counts) {
      for (const name of ['solved', 'easy', 'medium', 'hard']) {
        document.getElementById(name === 'solved' ? 'p_solved' : `p_solved_${name}`).textContent =
          Number.isSafeInteger(counts?.[name]) ? String(counts[name]) : '—';
      }
    }
    async function loadCached() {
      const version = ++revision;
      const data = await chrome.storage.local.get(['leethub_token', 'leethub_hook', key]);
      const snapshot = data[key];
      if (version !== revision) return null;
      const valid = data.leethub_token && typeof data.leethub_hook === 'string' &&
        snapshot?.repo === data.leethub_hook.toLowerCase() && snapshot?.counts;
      show(valid ? snapshot.counts : null);
      return valid ? snapshot : null;
    }
    async function refresh() {
      if (running || !started) return;
      running = true;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      status('Checking GitHub repository counts…');
      try {
        const response = await chrome.runtime.sendMessage({ action: 'leetogitRefreshRegistry' });
        if (!response?.ok) throw Error(response?.error || 'Registry refresh unavailable');
        const snapshot = await loadCached();
        if (snapshot) status(`Verified ${snapshot.counts.solved} unique repository problems.`);
        else status('Connection changed; refresh again.');
      } catch (error) {
        try { await loadCached(); } catch { /* Keep the last displayed values. */ }
        status(`Counts not refreshed: ${error.message}. Last verified counts shown if available.`);
      } finally {
        running = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
    function start() {
      if (started) return;
      started = true;
      button.disabled = false;
      return loadCached().catch(() => show(null)).then(refresh);
    }
    show(null);
    button.addEventListener('click', refresh);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (!started || area !== 'local' || !(changes[key] || changes.leethub_hook || changes.leethub_token)) return;
      if (changes.leethub_hook || changes.leethub_token) {
        show(null);
        status('Connection changed. Refresh repository counts.');
      }
      loadCached().then(snapshot => {
        if (!running && snapshot) status(`Last verified: ${snapshot.counts.solved} unique repository problems.`);
      }).catch(() => status('Could not read verified counts.'));
    });
    return Object.freeze({ start, refresh });
  }
  globalThis.LeetoGitRegistryView = Object.freeze({ create });
})();
