import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function enableBrowserCoverage(context) {
  const pages = [];
  const originalNewPage = context.newPage.bind(context);

  context.newPage = async (...args) => {
    const page = await originalNewPage(...args);

    await page.coverage.startJSCoverage({
      resetOnNavigation: false
    });

    pages.push(page);

    return page;
  };

  return async () => {
    const entries = [];

    for (const page of pages) {
      if (page.isClosed()) {
        throw new Error('Coverage page closed before collection');
      }

      const coverage = await page.coverage.stopJSCoverage();

      for (const entry of coverage) {
        if (
          !entry.url.startsWith('chrome-extension://') ||
          !entry.url.includes('/src/js/') ||
          entry.url.includes('/static/')
        ) {
          continue;
        }

        const sourcePath = new URL(entry.url).pathname.slice(1);

        entries.push({
          ...entry,
          url: pathToFileURL(resolve(sourcePath)).href
        });
      }
    }

    if (entries.length) {
      await mkdir('coverage-data', { recursive: true });

      await writeFile(
        `coverage-data/${randomUUID()}.json`,
        JSON.stringify(entries)
      );
    }
  };
}
