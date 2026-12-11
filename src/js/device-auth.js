
/* LeetoGit - GitHub Device Authentication */

const CLIENT_ID = 'Iv23li9urhwPsNJxdmGG';

const DEVICE_URL =
  'https://github.com/login/device/code';

const TOKEN_URL =
  'https://github.com/login/oauth/access_token';

const API_URL = 'https://api.github.com';

const repositoryInput =
  document.getElementById('repository-name');

const startButton =
  document.getElementById('start-auth');

const statusText =
  document.getElementById('status');

const deviceInfo =
  document.getElementById('device-info');

const userCode =
  document.getElementById('user-code');

const verificationLink =
  document.getElementById('verification-link');

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function postRequest(url, params) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type':
        'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params),
  });

  const data = await response.json();

  if (!response.ok && !data.error) {
    throw new Error(`HTTP ${response.status}`);
  }

  return data;
}

async function pollForToken(device) {
  let interval = Math.max(device.interval || 5, 5);
  const deadline =
    Date.now() + device.expires_in * 1000;

  while (Date.now() < deadline) {
    await sleep(interval * 1000);

    if (Date.now() >= deadline) break;

    const data = await postRequest(TOKEN_URL, {
      client_id: CLIENT_ID,
      device_code: device.device_code,
      grant_type:
        'urn:ietf:params:oauth:grant-type:device_code',
    });

    if (data.access_token) {
      return data;
    }

    if (data.error === 'authorization_pending') {
      continue;
    }

    if (data.error === 'slow_down') {
      interval = Math.max(
        interval + 5,
        data.interval || 0
      );
      continue;
    }

    throw new Error(
      data.error || 'Authentication failed'
    );
  }

  throw new Error(
    'Device code expired. Please try again.'
  );
}

async function githubRequest(path, token) {
  const response = await fetch(
    `${API_URL}${path}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    }
  );

  if (!response.ok) {
    throw new Error(`GitHub HTTP ${response.status}`);
  }

  return response.json();
}

async function startAuthentication() {
  const repository = repositoryInput.value.trim();

  if (
    !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repository) ||
    ['.', '..'].includes(repository.split('/')[1])
  ) {
    statusText.textContent =
      'Enter a valid GitHub repository: owner/repository.';
    repositoryInput.focus();
    return;
  }

  repositoryInput.disabled = true;
  startButton.disabled = true;
  deviceInfo.hidden = true;

  try {
    statusText.textContent =
      'Requesting device code...';

    const device = await postRequest(DEVICE_URL, {
      client_id: CLIENT_ID,
      scope: 'offline_access',
    });

    if (
      !device.device_code ||
      !device.user_code ||
      !device.expires_in
    ) {
      throw new Error(
        device.error || 'Unable to obtain device code'
      );
    }

    userCode.textContent = device.user_code;

    verificationLink.href =
      'https://github.com/login/device';

    deviceInfo.hidden = false;

    statusText.textContent =
      'Complete authorization on GitHub.';

    const auth = await pollForToken(device);

    const user = await githubRequest(
      '/user',
      auth.access_token
    );

    statusText.textContent =
      'Verifying repository access...';

    const repo = await githubRequest(
      `/repos/${repository}`,
      auth.access_token
    );

    if (repo.permissions?.push !== true) {
      throw new Error(
        'Write permission is required for this repository.'
      );
    }

    if (repo.archived || repo.disabled) {
      throw new Error(
        'This repository cannot accept updates.'
      );
    }

    const previous = await chrome.storage.local.get(['leethub_hook','leetogit_recent_repositories']);
    await LeetoGitRepositorySwitch.ensureIdle();
    await chrome.storage.local.set({
      ...LeetoGitRepositorySwitch.destination(repo.full_name, previous),
      leethub_token: auth.access_token,
      leethub_username: user.login,
      leethub_hook: repo.full_name,
      repo: repo.html_url,
      mode_type: 'commit',
      pipe_leethub: false,
      leetogit_token_expires_at:
        Date.now() + (auth.expires_in || 28800) * 1000,
    });

    deviceInfo.hidden = true;

    statusText.textContent =
      `Successfully connected as ${user.login}!`;

    startButton.textContent = 'Connected';
    document.getElementById('continue-workspace').hidden = false;
    document.getElementById('continue-workspace').hidden = false;

  } catch (error) {
    statusText.textContent =
      `Authentication failed: ${error.message}`;

    deviceInfo.hidden = true;
    repositoryInput.disabled = false;
    startButton.disabled = false;
  }
}

startButton.addEventListener(
  'click',
  startAuthentication
);
