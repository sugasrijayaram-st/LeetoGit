/* Repository changes are deliberately blocked while LeetCode tabs are open. */
(() => {
  'use strict';
  const valid = name => typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(name) && !['.','..'].includes(name.split('/')[1]);
  async function ensureIdle() {
    const tabs = await chrome.tabs.query({url:['https://leetcode.com/*','https://leetcode.cn/*']});
    if(tabs.length) throw Error('Finish uploads and close all LeetCode tabs before switching repositories.');
  }
  function destination(repo, previous) {
    if(!valid(repo)) throw Error('Invalid repository returned by GitHub');
    const recent = [repo,previous.leethub_hook,...(Array.isArray(previous.leetogit_recent_repositories)?previous.leetogit_recent_repositories:[])].filter(valid);
    const seen=new Set();
    const values={leethub_hook:repo,repo:`https://github.com/${repo}`,mode_type:'commit',isSync:true,leetogit_recent_repositories:recent.filter(r=>{const key=r.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;}).slice(0,12)};
    if(previous.leethub_hook?.toLowerCase()!==repo.toLowerCase()) Object.assign(values,{stats:{solved:0,easy:0,medium:0,hard:0,shas:{}},leetogit_registry_active:null});
    return values;
  }
  globalThis.LeetoGitRepositorySwitch=Object.freeze({valid,ensureIdle,destination});
})();
