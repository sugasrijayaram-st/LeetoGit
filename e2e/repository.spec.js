import { test, expect } from './fixtures/connected.js';

test('repository settings display verified metadata', async ({
  connectedPopup,
  context,
  extensionId
}) => {
  const { popup } = connectedPopup;

  await popup.evaluate(async () => {
    await chrome.storage.local.set({
      leethub_username: 'mock-owner'
    });
  });

  const page = await context.newPage();

  await page.route(
    'https://api.github.com/repos/mock-owner/LeetoGit-Test',
    route => route.fulfill({
      status: 200,
      json: {
        private: false,
        default_branch: 'main'
      }
    })
  );

  await page.goto(
    `chrome-extension://${extensionId}/src/html/welcome.html`
  );

  await expect(page.locator('#repo-name'))
    .toHaveText('mock-owner/LeetoGit-Test');

  await expect(page.locator('#account'))
    .toHaveText('mock-owner');

  await expect(page.locator('#visibility'))
    .toHaveText('Public');

  await expect(page.locator('#branch'))
    .toHaveText('main');

  await expect(page.locator('#connection'))
    .toHaveText('Repository reachable');

  await expect(page.locator('#repo-link')).toBeVisible();

  await expect(page.locator('#repo-link')).toHaveAttribute(
    'href',
    'https://github.com/mock-owner/LeetoGit-Test'
  );

  await expect(page.locator('#status'))
    .toContainText('Verified 3 unique repository problems.');

  await expect(page.locator('#p_solved')).toHaveText('3');
  await expect(page.locator('#sync_counts')).toBeEnabled();
});

test('disconnected repository settings require authentication', async ({
  context,
  extensionId
}) => {
  const page = await context.newPage();

  await page.goto(
    `chrome-extension://${extensionId}/src/html/welcome.html`
  );

  await expect(page.locator('#connection'))
    .toHaveText('Not verified');

  await expect(page.locator('#status'))
    .toContainText('Reconnect GitHub first');

  await expect(page.locator('#repo-link')).toBeHidden();
  await expect(page.locator('#sync_counts')).toBeDisabled();
});

test('repository API failure prevents verification', async ({
  connectedPopup,
  context,
  extensionId
}) => {
  const page = await context.newPage();

  await page.route(
    'https://api.github.com/repos/mock-owner/LeetoGit-Test',
    route => route.fulfill({
      status: 403,
      json: {
        message: 'Forbidden'
      }
    })
  );

  await page.goto(
    `chrome-extension://${extensionId}/src/html/welcome.html`
  );

  await expect(page.locator('#connection'))
    .toHaveText('Not verified');

  await expect(page.locator('#status'))
    .toContainText('GitHub returned HTTP 403');

  await expect(page.locator('#repo-link')).toBeHidden();
  await expect(page.locator('#sync_counts')).toBeDisabled();
});
