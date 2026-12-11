/* global oAuth2 */

let action = false;

$('#authenticate').on('click', () => {
  if (action) {
    oAuth2.begin();
  }
});

$('#welcome_URL').attr('href', chrome.runtime.getURL('src/html/welcome.html'));

$('#hook_URL').attr('href', chrome.runtime.getURL('src/html/welcome.html'));

$('#collapsible-commit-message-icon').click(() => {
  $('#collapsible-commit-message-icon').toggleClass('open');
  $('#collapsible-commit-message-container').toggle();
  chrome.storage.local.get(['custom_commit_message'], data => {
    console.log('data after toggling', data);
    let commitMessage = data.custom_commit_message;

    // if null, undefined, or an empty string, set default placeholder
    if (!commitMessage) {
      $('#custom-commit-msg').attr('placeholder', 'Time: {time}, Space: {space} - LeetHub');
    } else {
      $('#custom-commit-msg').attr('placeholder', commitMessage);
      $('#custom-commit-msg').val(commitMessage);
    }
  });
});

// Toggle difficulty folder section
$('#collapsible-difficulty-icon').click(() => {
  $('#collapsible-difficulty-icon').toggleClass('open');
  $('#collapsible-difficulty-container').toggle();

  // Load from storage: use default value 'false' if not set
  chrome.storage.local.get({ useDifficultyFolder: false }, data => {
    $('#use-difficulty-folder').prop('checked', data.useDifficultyFolder);
  });
});

// Store Switch State
$('#use-difficulty-folder').change(function () {
  const isChecked = $(this).is(':checked');
  chrome.storage.local.set({ useDifficultyFolder: isChecked });
});

// Toggle language folder section
$('#collapsible-language-icon').click(() => {
  $('#collapsible-language-icon').toggleClass('open');
  $('#collapsible-language-container').toggle();

  // Load from storage: use default value 'false' if not set
  chrome.storage.local.get({ useLanguageFolder: false }, data => {
    $('#use-language-folder').prop('checked', data.useLanguageFolder);
  });
});

// Store Switch State
$('#use-language-folder').change(function () {
  const isChecked = $(this).is(':checked');
  chrome.storage.local.set({ useLanguageFolder: isChecked });
});

// Toggle timestamped filenames section
$('#collapsible-timestamp-icon').click(() => {
  $('#collapsible-timestamp-icon').toggleClass('open');
  $('#collapsible-timestamp-container').toggle();

  // Load stored toggle state
  chrome.storage.local.get({ useTimestampFilename: false }, data => {
    $('#use-timestamp-filename').prop('checked', data.useTimestampFilename);
  });
});

// Save toggle state when checkbox changes
$('#use-timestamp-filename').change(function () {
  const isChecked = $(this).is(':checked');
  chrome.storage.local.set({ useTimestampFilename: isChecked });
});

// Toggle solution post section
$('#collapsible-solution-post-icon').click(() => {
  $('#collapsible-solution-post-icon').toggleClass('open');
  $('#collapsible-solution-post-container').toggle();

  // Load from storage: use default value 'true' if not set (default enabled)
  chrome.storage.local.get({ autoCommitSolutionPost: true }, data => {
    $('#auto-commit-solution-post').prop('checked', data.autoCommitSolutionPost);
  });
});

// Store Switch State
$('#auto-commit-solution-post').change(function () {
  const isChecked = $(this).is(':checked');
  chrome.storage.local.set({ autoCommitSolutionPost: isChecked });
});

$('#msg-save-btn').click(() => {
  const commitMessage = $('#custom-commit-msg').val();
  chrome.runtime.sendMessage({
    action: 'customCommitMessageUpdated',
    message: commitMessage.trim(),
  });

  const successMessage = $('#success-message');
  successMessage.show();
  setTimeout(() => {
    successMessage.hide();
  }, 3000);
});

$('#msg-reset-btn').click(() => {
  $('#custom-commit-msg').val('');
  $('#custom-commit-msg').attr('placeholder', 'Time: {time}, Space: {space} - LeetHub'); // reset to default
  chrome.runtime.sendMessage({ action: 'customCommitMessageUpdated', message: null });
});

/* when variable is clicked, add to custom commit message text area*/
$('.commit-variable').on('click', function () {
  var variableName = $(this).attr('id');
  $('#custom-commit-msg').val(function (index, currentValue) {
    return currentValue + `{${variableName}} `;
  });
});

chrome.storage.local.get('leethub_token', data => {
  const token = data.leethub_token;
  if (token === null || token === undefined) {
    action = true;
    $('#auth_mode').show();
  } else {
    // To validate user, load user object from GitHub.
    const AUTHENTICATION_URL = 'https://api.github.com/user';

    const xhr = new XMLHttpRequest();
    xhr.addEventListener('readystatechange', function () {
      if (xhr.readyState === 4) {
        if (xhr.status === 200) {
          /* Show MAIN FEATURES */
          chrome.storage.local.get('mode_type', data2 => {
            if (data2 && data2.mode_type === 'commit') {
              $('#commit_mode').show();
              /* Get problem stats and repo link */
              chrome.storage.local.get(['stats', 'leethub_hook'], data3 => {
                const { stats } = data3;
                if (stats && stats.solved) {
                  $('#p_solved').text(stats.solved);
                  $('#p_solved_easy').text(stats.easy);
                  $('#p_solved_medium').text(stats.medium);
                  $('#p_solved_hard').text(stats.hard);
                }
                const leethubHook = data3.leethub_hook;
                if (leethubHook) {
                  $('#repo_url').html(
                    `<a target="blank" style="color: cadetblue !important; font-size:0.8em;" href="https://github.com/${leethubHook}">${leethubHook}</a>`,
                  );
                }
              });
            } else {
              $('#hook_mode').show();
            }
          });
        } else if (xhr.status === 401) {
          // bad oAuth: reset token and redirect to authorization process again!
          chrome.storage.local.set({ leethub_token: null }, () => {
            console.log('BAD oAuth!!! Redirecting back to oAuth process');
            action = true;
            $('#auth_mode').show();
          });
        }
      }
    });
    xhr.open('GET', AUTHENTICATION_URL, true);
    xhr.setRequestHeader('Authorization', `token ${token}`);
    xhr.send();
  }
});

/* Manual repository count refresh */
(() => {
  const el=id=>document.getElementById(id);
  const button=el('refresh-counts');
  const status=message=>{const node=el('refresh-status');node.hidden=false;node.textContent=message;};
  const show=stats=>{for(const key of ['solved','easy','medium','hard'])el(key==='solved'?'p_solved':'p_solved_'+key).textContent=Number.isSafeInteger(stats?.[key])?stats[key]:'—';};
  let running=false, context;
  const read=()=>chrome.storage.local.get(['leethub_token','leethub_hook','stats']);
  async function request(path, token) {
    const res = await fetch(`https://api.github.com${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`GitHub returned HTTP ${res.status}`);
    return res.json();
  }
  async function refresh() {
    if (running) return;
    running = true; button.disabled = true; button.setAttribute('aria-busy','true'); status('Reading repository solution folders…');
    try {
      const data = await read();
      if (!data.leethub_token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(data.leethub_hook || '')) throw new Error('Reconnect GitHub first');
      const info = await request('/repos/'+data.leethub_hook, data.leethub_token);
      context = { token:data.leethub_token, repo:data.leethub_hook, branch:info.default_branch, stats:data.stats };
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
      if (latest.leethub_hook !== repo || latest.leethub_token !== token) throw new Error('Connection changed; reopen the popup');
      const stats = { ...latest.stats, shas: latest.stats?.shas ?? {}, solved: problems.size, easy: 0, medium: 0, hard: 0 };
      for (const difficulty of problems.values()) stats[difficulty]++;
      // Do not overwrite the legacy sync SHA cache or concurrent submission changes.
      if (JSON.stringify(latest.stats) !== JSON.stringify(context.stats)) throw new Error('Statistics changed during refresh; retry the refresh');
      await chrome.storage.local.set({ stats }); context.stats = stats; show(stats);
      status(`Updated ${problems.size} unique repository problems.`);
    } catch (error) { status(`Refresh failed: ${error.message}. Previous counts retained.`); }
    finally { running = false; button.disabled = false; button.removeAttribute('aria-busy'); }
  }

  button.addEventListener('click',refresh);
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.stats)show(changes.stats.newValue);});
})();
