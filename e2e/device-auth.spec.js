import { test, expect } from './fixtures/extension.js';

const repoName = 'mock-user/my-solutions';

async function openAuth(context, extensionId, options = {}) {
  const page = await context.newPage();
  const requests = [];

  await page.route('https://github.com/login/device/code',
    async route => {
      requests.push('device');

      await route.fulfill({
        status: options.deviceFailure ? 500 : 200,
        json: options.deviceFailure
          ? { error: 'server_error' }
          : {
              device_code: 'mock-device-code',
              user_code: 'TEST-1234',
              expires_in: 900,
              interval: 5
            }
      });
    }
  );

  await page.route('https://github.com/login/oauth/access_token',
    async route => {
      requests.push('token');

      await route.fulfill({
        status: 200,
        json: options.denied
          ? { error: 'access_denied' }
          : {
              access_token: 'mock-access-token',
              expires_in: 28800
            }
      });
    }
  );

  await page.route('https://api.github.com/user',
    async route => {
      requests.push('user');

      await route.fulfill({
        status: 200,
        json: {
          login: 'mock-user',
          id: 12345
        }
      });
    }
  );

  await page.route(`https://api.github.com/repos/${repoName}`,
    async route => {
      requests.push('repo');

      await route.fulfill({
        status: options.repoFailure ? 403 : 200,
        json: options.repoFailure
          ? { message: 'Forbidden' }
          : {
              full_name: repoName,
              html_url: `https://github.com/${repoName}`,
              default_branch: 'main',
              private: false,
              archived: false,
              permissions: {
                push: !options.readOnly
              }
            }
      });
    }
  );

  await page.goto(
    `chrome-extension://${extensionId}/src/html/device-auth.html`
  );

  await page.locator('#repository-name').fill(repoName);

  return { page, requests };
}

test('device authentication page renders', async ({
  context,
  extensionId
}) => {
  const { page } = await openAuth(context, extensionId);

  await expect(page.getByRole('heading', {
    name: 'Connect your GitHub account'
  })).toBeVisible();

  await expect(page.locator('#start-auth')).toBeEnabled();
  await expect(page.locator('#device-info')).toBeHidden();
});

test('successful device authorization connects repository', async ({
  context,
  extensionId
}) => {
  const { page, requests } = await openAuth(
    context,
    extensionId
  );

  await page.locator('#start-auth').click();

  await expect(page.locator('#user-code'))
    .toHaveText('TEST-1234');

  await expect(page.locator('#device-info')).toBeVisible();

  await expect(page.locator('#status')).toHaveText(
    'Successfully connected as mock-user!',
    { timeout: 15000 }
  );

  await expect(page.locator('#start-auth'))
    .toHaveText('Connected');

  await expect(page.locator('#continue-workspace'))
    .toBeVisible();

  await expect(page.locator('#continue-workspace'))
    .toHaveAttribute('href', 'dashboard.html');

  await expect(page.locator('#device-info')).toBeHidden();

  const stored = await page.evaluate(async () =>
    chrome.storage.local.get([
      'leethub_token',
      'leethub_username',
      'leethub_hook',
      'mode_type',
      'leetogit_token_expires_at'
    ])
  );

  expect(stored.leethub_token).toBe('mock-access-token');
  expect(stored.leethub_username).toBe('mock-user');
  expect(stored.leethub_hook).toBe(repoName);
  expect(stored.mode_type).toBe('commit');
  expect(stored.leetogit_token_expires_at)
    .toBeGreaterThan(Date.now());

  expect(requests).toEqual([
    'device', 'token', 'user', 'repo'
  ]);
});

test('denied authorization does not save token', async ({
  context,
  extensionId
}) => {
  const { page, requests } = await openAuth(
    context,
    extensionId,
    { denied: true }
  );

  await page.locator('#start-auth').click();

  await expect(page.locator('#status')).toContainText(
    'access_denied',
    { timeout: 15000 }
  );

  await expect(page.locator('#start-auth')).toBeEnabled();
  await expect(page.locator('#device-info')).toBeHidden();

  const stored = await page.evaluate(async () =>
    chrome.storage.local.get('leethub_token')
  );

  expect(stored.leethub_token).toBeUndefined();
  expect(requests).toEqual(['device', 'token']);
});

test('device code request failure permits retry', async ({
  context,
  extensionId
}) => {
  const { page, requests } = await openAuth(
    context,
    extensionId,
    { deviceFailure: true }
  );

  await page.locator('#start-auth').click();

  await expect(page.locator('#status'))
    .toContainText('Authentication failed');

  await expect(page.locator('#start-auth')).toBeEnabled();
  await expect(page.locator('#device-info')).toBeHidden();

  const stored = await page.evaluate(async () =>
    chrome.storage.local.get('leethub_token')
  );

  expect(stored.leethub_token).toBeUndefined();
  expect(requests).toEqual(['device']);
});

test('repository access failure prevents connection', async ({
  context,
  extensionId
}) => {
  const { page, requests } = await openAuth(
    context,
    extensionId,
    { repoFailure: true }
  );

  await page.locator('#start-auth').click();

  await expect(page.locator('#status')).toContainText(
    'GitHub HTTP 403',
    { timeout: 15000 }
  );

  await expect(page.locator('#start-auth')).toBeEnabled();

  const stored = await page.evaluate(async () =>
    chrome.storage.local.get([
      'leethub_token',
      'leethub_hook',
      'mode_type'
    ])
  );

  expect(stored.leethub_token).toBeUndefined();
  expect(stored.leethub_hook).toBeUndefined();
  expect(stored.mode_type).toBeUndefined();

  expect(requests).toEqual([
    'device', 'token', 'user', 'repo'
  ]);
});


test('invalid repository name prevents authentication', async ({
  context,
  extensionId
}) => {
  const { page, requests } = await openAuth(
    context,
    extensionId
  );

  await page.locator('#repository-name')
    .fill('invalid-repository');

  await page.locator('#start-auth').click();

  await expect(page.locator('#status'))
    .toContainText('Enter a valid GitHub repository');

  expect(requests).toHaveLength(0);

  await expect(page.locator('#start-auth'))
    .toBeEnabled();
});

test('read-only repository cannot be connected', async ({
  context,
  extensionId
}) => {
  const { page } = await openAuth(
    context,
    extensionId,
    { readOnly: true }
  );

  await page.locator('#start-auth').click();

  await expect(page.locator('#status')).toContainText(
    'Write permission is required',
    { timeout: 15000 }
  );

  const stored = await page.evaluate(async () =>
    chrome.storage.local.get([
      'leethub_token',
      'leethub_hook'
    ])
  );

  expect(stored.leethub_token).toBeUndefined();
  expect(stored.leethub_hook).toBeUndefined();

  await expect(page.locator('#repository-name'))
    .toBeEnabled();

  await expect(page.locator('#start-auth'))
    .toBeEnabled();
});
