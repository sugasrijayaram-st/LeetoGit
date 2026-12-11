/* LeetoGit - Background Service Worker */
importScripts('problem-registry.js', 'repository-switch.js');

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

// Serialize destination changes with registry refreshes.
async function switchWorkspaceRepository(name) {
  const helper=LeetoGitRepositorySwitch;
  if(!helper.valid(name))throw Error('Enter a valid owner/repository name.');
  const keys=['leethub_hook','leethub_token','leetogit_recent_repositories','leetogit_token_expires_at'];
  const before=await chrome.storage.local.get(keys);
  if(!before.leethub_token || (before.leetogit_token_expires_at && before.leetogit_token_expires_at<=Date.now()))throw Error('Reconnect GitHub first.');
  await helper.ensureIdle();
  const res=await fetch(`https://api.github.com/repos/${name}`,{headers:{Authorization:`Bearer ${before.leethub_token}`,Accept:'application/vnd.github+json'},cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error(`Repository verification failed (HTTP ${res.status}). Check access or reconnect GitHub.`);
  const repo=await res.json();
  if(!helper.valid(repo.full_name)||repo.permissions?.push!==true||repo.archived||repo.disabled)throw Error('An accessible, writable, non-archived repository is required.');
  const after=await chrome.storage.local.get(keys);
  if(before.leethub_token!==after.leethub_token||before.leethub_hook!==after.leethub_hook)throw Error('Connection changed. Retry repository selection.');
  await helper.ensureIdle();
  const changed=before.leethub_hook?.toLowerCase()!==repo.full_name.toLowerCase();
  await chrome.storage.local.set(helper.destination(repo.full_name,after));
  return {ok:true,repository:repo.full_name,changed};
}
chrome.runtime.onMessage.addListener((request,sender,sendResponse)=>{
  if(request?.action!=='leetogitSwitchRepository'||sender?.id!==chrome.runtime.id||sender?.url!==chrome.runtime.getURL('src/html/dashboard.html')&& !sender?.url?.startsWith(chrome.runtime.getURL('src/html/dashboard.html')+'#'))return;
  const pending=registryQueue.then(()=>switchWorkspaceRepository(request.repository));
  registryQueue=pending.catch(()=>{});
  pending.then(sendResponse,error=>sendResponse({ok:false,error:error.message}));
  return true;
});


/* First-install onboarding */
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason !== 'install') return;

  chrome.tabs.create({
    url: chrome.runtime.getURL('src/html/onboarding.html'),
    active: true
  }).catch(error => {
    console.warn('[LeetoGit] Could not open onboarding:', error.message);
  });
});
