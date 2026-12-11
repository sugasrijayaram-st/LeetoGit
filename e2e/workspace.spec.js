import { test, expect } from './fixtures/connected.js';

test('workspace opens from popup and shows verified counts', async ({ connectedPopup, context, extensionId }) => {
  const { popup } = connectedPopup;
  const link = popup.locator('#open-workspace');
  await expect(link).toBeVisible();
  const [page] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await expect(page).toHaveURL(`chrome-extension://${extensionId}/src/html/dashboard.html`);
  await expect(page.getByRole('heading', {name:'Overview', exact:true})).toBeVisible();
  await expect(page.locator('#p_solved')).toHaveText('3');
  await expect(page.locator('#p_solved_easy')).toHaveText('1');
  await expect(page.locator('#p_solved_medium')).toHaveText('1');
  await expect(page.locator('#p_solved_hard')).toHaveText('1');
  await expect(page.locator('#recent-activity')).toContainText('No activity recorded yet');
});

test('workspace navigation and shared preferences work', async ({ connectedPopup, context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/src/html/dashboard.html`);
  await page.getByRole('button',{name:'Analytics',exact:true}).click();
  await expect(page.locator('#analytics')).toBeVisible();
  await expect(page.locator('#analyticsHeat .heat-cell')).toHaveCount(364);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('checkbox',{name:'Difficulty folders',exact:true}).check();
  await expect.poll(()=>page.evaluate(async()=> (await chrome.storage.local.get('useDifficultyFolder')).useDifficultyFolder)).toBe(true);
  await page.reload();
  await expect(page.getByRole('checkbox',{name:'Difficulty folders',exact:true})).toBeChecked();
});
