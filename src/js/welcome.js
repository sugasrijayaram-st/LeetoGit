(() => {
  const el = id => document.getElementById(id);
  const button = el('sync_counts');
  const status = message => { el('status').textContent = message; };
  const show = stats => {
    for (const key of ['solved', 'easy', 'medium', 'hard']) {
      el(key === 'solved' ? 'p_solved' : `p_solved_${key}`).textContent = Number.isSafeInteger(stats?.[key]) ? stats[key] : '—';
    }
  };
  let running = false;
  let context;
  const read = () => chrome.storage.local.get(['leethub_token', 'leethub_hook', 'leethub_username', 'stats']);
  async function request(path, token) {
    const res = await fetch(`https://api.github.com${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`GitHub returned HTTP ${res.status}`);
    return res.json();
  }
  async function refresh() {
    if (running || !context) return;
    running = true; button.disabled = true; status('Reading repository solution folders…');
    try {
      const { token, repo, branch } = context;
      const tree = await request(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, token);
      if (tree.truncated || !Array.isArray(tree.tree)) throw new Error('Incomplete repository listing');
      const candidates = tree.tree.filter(item => item.type === 'blob' && /(?:^|\/)\d+-[^/]+\/README\.md$/i.test(item.path));
      const problems = new Map();
      for (const item of candidates) {
        const folder = item.path.split('/').slice(0, -1).join('/');
        const id = folder.split('/').pop().match(/^(\d+)-/)[1].replace(/^0+(?=\d)/, '');
        if (!tree.tree.some(file => file.type === 'blob' && file.path.startsWith(`${folder}/`) && !file.path.slice(folder.length + 1).includes('/') && /^\d+-.*\.[a-z0-9]+$/i.test(file.path.slice(folder.length + 1)) && !/\.md$/i.test(file.path))) continue;
        const blob = await request(`/repos/${repo}/git/blobs/${item.sha}`, token);
        if (blob.encoding !== 'base64') throw new Error('Unsupported README encoding');
        const content = atob(blob.content.replace(/\s/g, ''));
        const difficulty = content.match(/<h3>\s*(Easy|Medium|Hard)\s*<\/h3>/i)?.[1].toLowerCase();
        if (!difficulty) throw new Error(`Cannot identify difficulty for problem ${id}`);
        if (problems.has(id) && problems.get(id) !== difficulty) throw new Error(`Conflicting difficulty for problem ${id}`);
        problems.set(id, difficulty);
      }
      const latest = await read();
      if (latest.leethub_hook !== repo || latest.leethub_token !== token) throw new Error('Connection changed; reopen this page');
      const stats = { ...latest.stats, solved: problems.size, easy: 0, medium: 0, hard: 0 };
      for (const difficulty of problems.values()) stats[difficulty]++;
      // Do not overwrite the legacy sync SHA cache or concurrent submission changes.
      if (JSON.stringify(latest.stats) !== JSON.stringify(context.stats)) throw new Error('Statistics changed during refresh; reopen this page to retry');
      await chrome.storage.local.set({ stats }); context.stats = stats; show(stats);
      status(`Updated ${problems.size} unique repository problems.`);
    } catch (error) { status(`Refresh failed: ${error.message}. Previous counts retained.`); }
    finally { running = false; button.disabled = false; }
  }
  button.addEventListener('click', refresh);
  async function init() {
    try {
      const data = await read(); show(data.stats);
      el('account').textContent = data.leethub_username || '—';
      if (!data.leethub_token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(data.leethub_hook || '')) throw new Error('Reconnect GitHub first');
      el('repo-name').textContent = data.leethub_hook;
      const repo = await request(`/repos/${data.leethub_hook}`, data.leethub_token);
      el('visibility').textContent = repo.private ? 'Private' : 'Public';
      el('branch').textContent = repo.default_branch;
      el('connection').textContent = 'Repository reachable';
      el('repo-link').href = `https://github.com/${data.leethub_hook}`; el('repo-link').hidden = false;
      context = { token: data.leethub_token, repo: data.leethub_hook, branch: repo.default_branch, stats: data.stats };
      button.disabled = false; status('Ready to refresh counts.');
      // Refresh on first visit when no local statistics exist.
      if (!Number.isSafeInteger(data.stats?.solved)) await refresh();
    } catch (error) { el('connection').textContent = 'Not verified'; status(error.message); }
  }
  init();
})();
