import { test, expect } from './fixtures/extension.js';

test('authenticated user without repository sees setup screen', async ({
  popup
}) => {
  let requests = 0;

  await popup.route('https://api.github.com/user', async route => {
    requests++;

    await route.fulfill({
      status: 200,
      json: {
        login: 'leetogit-test-user',
        id: 12345
      }
    });
  });

  await popup.evaluate(async () => {
    await chrome.storage.local.set({
      leethub_token: 'mock-test-token',
      mode_type: 'hook'
    });
  });

  await popup.reload();

  await expect(popup.locator('#hook_mode')).toBeVisible();
  await expect(popup.locator('#auth_mode')).toBeHidden();
  await expect(popup.locator('#commit_mode')).toBeHidden();

  await expect(
    popup.getByRole('link', { name: 'Set up repository' })
  ).toBeVisible();

  expect(requests).toBe(1);
});

test('invalid GitHub token is cleared and authentication is required', async ({
  popup
}) => {
  let requests = 0;

  await popup.route('https://api.github.com/user', async route => {
    requests++;

    await route.fulfill({
      status: 401,
      json: {
        message: 'Bad credentials'
      }
    });
  });

  await popup.evaluate(async () => {
    await chrome.storage.local.set({
      leethub_token: 'invalid-mock-token'
    });
  });

  await popup.reload();

  await expect(popup.locator('#auth_mode')).toBeVisible();
  await expect(popup.locator('#hook_mode')).toBeHidden();
  await expect(popup.locator('#commit_mode')).toBeHidden();

  const stored = await popup.evaluate(async () => {
    return chrome.storage.local.get('leethub_token');
  });

  expect(stored.leethub_token).toBeNull();
  expect(requests).toBe(1);
});
