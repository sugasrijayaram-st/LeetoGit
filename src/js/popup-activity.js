(() => {
  'use strict';

  const success = new Set([
    'success', 'updated', 'unchanged',
    'repaired', 'metadata'
  ]);

  const dayKey = date =>
    `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

  let revision = 0;

  async function render() {
    const version = ++revision;
    const data = await chrome.storage.local.get(null);

    if (version !== revision) return;

    const repo = data.leethub_token
      ? data.leethub_hook?.toLowerCase()
      : null;

    const events = Object.entries(data)
      .filter(([key, event]) =>
        key.startsWith('leetogit_activity_v1:') &&
        repo &&
        event?.repo === repo &&
        success.has(event.kind) &&
        event.problem &&
        Number.isFinite(Date.parse(event.at))
      )
      .map(([, event]) => event)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

    const days = new Set(
      events.map(event => dayKey(new Date(event.at)))
    );

    const cursor = new Date();
    let streak = 0;

    if (!days.has(dayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }

    while (days.has(dayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    document.getElementById('popup-streak').textContent =
      `${streak} day${streak === 1 ? '' : 's'}`;

    const latest = events[0];

    document.getElementById('popup-latest-problem').textContent =
      latest
        ? latest.problem.replace(/-/g, ' ')
        : 'No recorded sync';

    document.getElementById('popup-latest-detail').textContent =
      latest
        ? [latest.language, latest.runtime]
            .filter(Boolean).join(' \u00b7 ') || 'Successfully synced'
        : 'Activity will appear here.';

    const repoLabel = document.getElementById('repo_url');

    if (repo && /^[\w.-]+\/[\w.-]+$/.test(repo)) {
      const link = document.createElement('a');
      link.href = `https://github.com/${repo}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = data.leethub_hook;
      repoLabel.replaceChildren(link);
    } else {
      repoLabel.textContent = 'No repository connected';
    }
  }

  function refresh() {
    render().catch(() => {
      document.getElementById('popup-streak').textContent = '--';
      document.getElementById('popup-latest-problem').textContent =
        'Activity unavailable';
      document.getElementById('popup-latest-detail').textContent =
        'Open workspace to review activity.';
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some(key =>
      key.startsWith('leetogit_activity_v1:') ||
      key === 'leethub_hook' ||
      key === 'leethub_token'
    )) refresh();
  });

  refresh();
})();
