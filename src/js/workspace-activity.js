/* Local activity records. No tokens, source code, or private submission content are persisted here. */
(() => {
  'use strict';
  const kinds = new Set(['success','updated','unchanged','repaired','metadata','failure','rejected','unverified']);
  const validRepo = value => typeof value === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
  async function connection() {
    const data = await chrome.storage.local.get(['leethub_hook','leethub_token']);
    return validRepo(data.leethub_hook) && data.leethub_token ? {repo:data.leethub_hook.toLowerCase(),token:data.leethub_token} : null;
  }
  async function record(initial, kind, details) {
    if (!kinds.has(kind)) return;
    const start = await initial;
    if (!start) return;
    const current = await connection();
    if (!current || current.repo !== start.repo || current.token !== start.token) return;
    const at = new Date().toISOString();
    const clean = value => typeof value === 'string' ? value.slice(0,200) : '';
    const event = {repo:start.repo,at,kind,problem:clean(details.problem),language:clean(details.language),runtime:clean(details.runtime),submissionId:clean(details.submissionId)};
    await chrome.storage.local.set({[`leetogit_activity_v1:${crypto.randomUUID()}`]:event});
  }
  globalThis.LeetoGitWorkspaceActivity = Object.freeze({connection,record});
})();
