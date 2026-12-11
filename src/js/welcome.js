(() => {
  const el = id => document.getElementById(id);
  const button = el('sync_counts');
  const status = message => { el('status').textContent = message; };
  const view = LeetoGitRegistryView.create({ button, status });
  const read = () => chrome.storage.local.get(['leethub_token', 'leethub_hook', 'leethub_username']);
  async function request(path, token) {
    const res = await fetch(`https://api.github.com${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`GitHub returned HTTP ${res.status}`);
    return res.json();
  }
  async function init() {
    try {
      const data = await read();
      el('account').textContent = data.leethub_username || '—';
      if (!data.leethub_token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(data.leethub_hook || '')) throw new Error('Reconnect GitHub first');
      el('repo-name').textContent = data.leethub_hook;
      const repo = await request(`/repos/${data.leethub_hook}`, data.leethub_token);
      el('visibility').textContent = repo.private ? 'Private' : 'Public';
      el('branch').textContent = repo.default_branch;
      el('connection').textContent = 'Repository reachable';
      el('repo-link').href = `https://github.com/${data.leethub_hook}`; el('repo-link').hidden = false;
      await view.start();
    } catch (error) { el('connection').textContent = 'Not verified'; status(error.message); }
  }
  init();
})();
