/* LeetoGit - Background Service Worker */
importScripts('problem-registry.js');

// Serialize registry refreshes across extension pages. Existing stats/SHA cache is untouched.
let registryQueue = Promise.resolve();
async function refreshProblemRegistry() {
  const { leethub_token: token, leethub_hook: repo } = await chrome.storage.local.get(['leethub_token', 'leethub_hook']);
  if (!token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo || '')) throw Error('Reconnect GitHub first');
  async function request(path) {
    const response = await fetch(`https://api.github.com${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error(`GitHub returned HTTP ${response.status}`);
    return response.json();
  }
  const info = await request(`/repos/${repo}`);
  const branch = info.default_branch;
  const key = LeetoGitRegistry.storageKey(repo, branch);
  const tree = await request(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const previous = (await chrome.storage.local.get([key]))[key];
  const registry = await LeetoGitRegistry.buildRegistry(
    tree, sha => request(`/repos/${repo}/git/blobs/${encodeURIComponent(sha)}`),
    previous?.readmeDifficulties || {},
  );
  const latest = await chrome.storage.local.get(['leethub_token', 'leethub_hook']);
  if (latest.leethub_token !== token || latest.leethub_hook !== repo) throw Error('Connection changed during registry refresh');
  const snapshot = { ...registry, repo: repo.toLowerCase(), branch, refreshedAt: new Date().toISOString() };
  // Publish the verified count independently from legacy SHA bookkeeping.
  const active = { repo: snapshot.repo, branch, counts: snapshot.counts, refreshedAt: snapshot.refreshedAt };
  await chrome.storage.local.set({ [key]: snapshot, leetogit_registry_active: active });
  return snapshot;
}

const handleMessage = (request, sender, sendResponse) => {
  if (!request) return;
  if (request.action === 'customCommitMessageUpdated') {
    chrome.storage.local.set({ custom_commit_message: request.message });
  }
  if (request.action === 'leetogitRefreshRegistry' && sender?.id === chrome.runtime.id) {
    const pending = registryQueue.then(refreshProblemRegistry);
    registryQueue = pending.catch(() => {});
    pending.then(registry => sendResponse({ ok: true, registry }), error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
};

chrome.runtime.onMessage.addListener(handleMessage);
