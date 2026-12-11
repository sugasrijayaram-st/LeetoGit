import { test as base, expect } from './extension.js';

export const test = base.extend({
  connectedPopup: async ({ popup, context, extensionId }, use) => {
    const worker = context.serviceWorkers().find(
      worker => new URL(worker.url()).hostname === extensionId
    );

    expect(worker).toBeDefined();

    await worker.evaluate(() => {
      globalThis.__testGitHubFailure = false;

      globalThis.fetch = async input => {
        const url = new URL(
          typeof input === 'string' ? input : input.url
        );

        const response = (body, status = 200) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' }
          });

        if (url.hostname !== 'api.github.com') {
          throw new Error('Unexpected network request');
        }

        if (globalThis.__testGitHubFailure) {
          return response({ message: 'Service unavailable' }, 503);
        }

        const repo = '/repos/mock-owner/LeetoGit-Test';

        if (url.pathname === repo) {
          return response({ default_branch: 'main' });
        }

        if (url.pathname === `${repo}/git/trees/main`) {
          return response({
            sha: 'mock-tree-sha',
            truncated: false,
            tree: [
              {
                path: '0001-two-sum/README.md',
                type: 'blob',
                sha: 'easy-readme'
              },
              {
                path: '0001-two-sum/0001-two-sum.js',
                type: 'blob',
                sha: 'easy-code'
              },
              {
                path: '0001-two-sum/0001-two-sum.py',
                type: 'blob',
                sha: 'duplicate-code'
              },
              {
                path: '0002-add-two-numbers/README.md',
                type: 'blob',
                sha: 'medium-readme'
              },
              {
                path: '0002-add-two-numbers/0002-add-two-numbers.js',
                type: 'blob',
                sha: 'medium-code'
              },
              {
                path: '0004-median/README.md',
                type: 'blob',
                sha: 'hard-readme'
              },
              {
                path: '0004-median/0004-median.js',
                type: 'blob',
                sha: 'hard-code'
              }
            ]
          });
        }

        const levels = {
          'easy-readme': 'Easy',
          'medium-readme': 'Medium',
          'hard-readme': 'Hard'
        };

        const sha = url.pathname.split('/').pop();

        if (
          url.pathname.startsWith(`${repo}/git/blobs/`) &&
          Object.hasOwn(levels, sha)
        ) {
          return response({
            encoding: 'base64',
            content: btoa(`<h3>${levels[sha]}</h3>`)
          });
        }

        throw new Error(`Unexpected GitHub URL: ${url.pathname}`);
      };
    });

    await popup.route('https://api.github.com/user', route =>
      route.fulfill({
        status: 200,
        json: {
          login: 'mock-owner',
          id: 12345
        }
      })
    );

    await popup.evaluate(async () => {
      await chrome.storage.local.set({
        leethub_token: 'mock-test-token',
        leethub_hook: 'mock-owner/LeetoGit-Test',
        mode_type: 'commit',
        stats: {
          solved: 999,
          easy: 999,
          medium: 999,
          hard: 999
        }
      });
    });

    await popup.reload();

    await expect(popup.locator('#commit_mode')).toBeVisible();

    await expect(popup.locator('#refresh-status'))
      .toContainText('Verified 3 unique repository problems.');

    await use({ popup, worker });
  }
});

export { expect };
