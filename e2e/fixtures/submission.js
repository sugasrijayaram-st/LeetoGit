import { test as base, expect } from './extension.js';

const baseUrl = 'https://leetcode.com';
const problemUrl = `${baseUrl}/problems/two-sum/`;
const repository = 'mock-owner/LeetoGit-Test';

export const solutionPath =
  '0001-two-sum/0001-two-sum.js';

export const problemReadme =
  '0001-two-sum/README.md';

export const initialCode =
  'function twoSum(nums, target) { return [0, 1]; }';

export const test = base.extend({
  submissionApp: async ({
    context,
    extensionId
  }, use) => {
    const files = new Map();
    const writes = [];
    const queries = [];
    let submissionId = 100001;
    let statusCode = 10;
    let solutionCode = initialCode;
    let failFile = null;
    let failVerification = false;
    let revision = 0;

    const worker = context.serviceWorkers().find(
      worker => new URL(worker.url()).hostname === extensionId
    );

    expect(worker).toBeDefined();

    await worker.evaluate(async repository => {
      await chrome.storage.local.set({
        isSync: true,
        leethub_token: 'mock-test-token',
        leethub_hook: repository,
        leethub_username: 'mock-owner',
        mode_type: 'commit',
        useDifficultyFolder: false,
        useLanguageFolder: false,
        useTimestampFilename: false,
        dontShowToolTip: true,
        stats: {
          solved: 0,
          easy: 0,
          medium: 0,
          hard: 0,
          shas: {}
        }
      });

      // Registry refresh is tested separately.
      // Never allow this worker to contact real GitHub.
      globalThis.fetch = async () =>
        new Response('{}', { status: 503 });
    }, repository);

    const page = await context.newPage();

    await page.route(problemUrl, route =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
<html>
<head><title>Two Sum - LeetCode</title></head>
<body>
  <textarea id="editor"></textarea>
<textarea id="secondary-editor"></textarea>
  <button data-e2e-locator="console-submit-button">
    Submit
  </button>
  <div class="ml-auto">
    <span>Controls</span>
  </div>
  <div>
    <button class="ml-auto">
      <svg class="fa-bookmark"></svg>
    </button>
  </div>
  <div data-e2e-locator="submission-result">
    Result
  </div>
</body>
</html>`
      })
    );

    await page.route(`${problemUrl}submit/`, route =>
      route.fulfill({
        status: 200,
        json: { submission_id: submissionId }
      })
    );

    await page.route(`${baseUrl}/graphql/`, async route => {
      const body = route.request().postDataJSON();
      queries.push(body.operationName);

      if (failVerification) {
        return route.fulfill({
          status: 503,
          json: { message: 'Unavailable' }
        });
      }

      const question = {
        questionId: '1',
        questionFrontendId: '1',
        title: 'Two Sum',
        titleSlug: 'two-sum',
        content: '<p>Find two numbers that sum to target.</p>',
        difficulty: 'Easy'
      };

      if (body.operationName === 'submissionDetails') {
        return route.fulfill({
          status: 200,
          json: {
            data: {
              submissionDetails: {
                statusCode,
                code: solutionCode,
                runtimeDisplay: '1 ms',
                runtimePercentile: 95,
                memoryDisplay: '42 MB',
                memoryPercentile: 85,
                lang: {
                  name: 'javascript',
                  verboseName: 'JavaScript'
                },
                question
              }
            }
          }
        });
      }

      if (body.operationName === 'questionDetail') {
        return route.fulfill({
          status: 200,
          json: {
            data: {
              question: {
                ...question,
                topicTags: [
                  { name: 'Array', slug: 'array' }
                ]
              }
            }
          }
        });
      }

      return route.abort();
    });

    await page.route(
      `https://api.github.com/repos/${repository}/contents/**`,
      async route => {
        const request = route.request();

        const path = decodeURIComponent(
          new URL(request.url()).pathname.split('/contents/')[1]
        );

        const existing = files.get(path);

        if (request.method() === 'GET') {
          return route.fulfill({
            status: existing ? 200 : 404,
            json: existing || { message: 'Not Found' }
          });
        }

        if (request.method() !== 'PUT') {
          return route.abort();
        }

        const payload = request.postDataJSON();

        writes.push({
          path,
          content: payload.content,
          sha: payload.sha,
          message: payload.message
        });

        if (path === failFile) {
          return route.fulfill({
            status: 500,
            json: { message: 'Simulated write failure' }
          });
        }

        if (
          (existing && payload.sha !== existing.sha) ||
          (!existing && payload.sha)
        ) {
          return route.fulfill({
            status: 409,
            json: { message: 'SHA conflict' }
          });
        }

        const file = {
          type: 'file',
          encoding: 'base64',
          content: payload.content,
          sha: `mock-sha-${++revision}`
        };

        files.set(path, file);

        return route.fulfill({
          status: existing ? 200 : 201,
          json: { content: { sha: file.sha } }
        });
      }
    );

    await page.goto(problemUrl);

    // The application's MutationObserver starts after two seconds.
    // Repeated DOM mutations simulate LeetCode's dynamic rendering.
    await page.evaluate(() => {
      window.testRenderTimer = setInterval(() => {
        const marker = document.createElement('span');
        document.body.append(marker);
        marker.remove();

        if (document.getElementById('manualGitSubmit')) {
          clearInterval(window.testRenderTimer);
        }
      }, 100);
    });

    // A rendered manual push button confirms V2 initialization.
    await expect(page.locator('#manualGitSubmit'))
      .toBeAttached({ timeout: 10000 });

    const notice = page.locator('#leetogit-submission-notice');

    await use({
      page,
      worker,
      files,
      writes,
      queries,
      notice,

      configure(options = {}) {
        if (options.id !== undefined)
          submissionId = options.id;

        if (options.status !== undefined)
          statusCode = options.status;

        if (options.code !== undefined)
          solutionCode = options.code;

        if (options.failFile !== undefined)
          failFile = options.failFile;

        if (options.failVerification !== undefined)
          failVerification = options.failVerification;
      },

      async submit() {
        return page.evaluate(async () => {
          const response = await fetch(
            '/problems/two-sum/submit/',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ lang: 'javascript' })
            }
          );

          return response.json();
        });
      },

      async dismiss() {
        await notice.getByRole('button', {
          name: 'Dismiss LeetoGit notification'
        }).click();

        await expect(notice).toHaveCount(0);
      }
    });
  }
});

export { expect };

