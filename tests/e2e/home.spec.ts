import type { FrameLocator, Page } from '@playwright/test';

import { PAGES, SITE_NAME, UI, USERS } from './constants';
import {
  button,
  closeSeo,
  expect,
  openPage,
  openSeo,
  sheet,
  status,
  tab,
  test,
  textbox,
} from './fixture';

/**
 * The home page (front-page): what the dialog says on it, what Checks asks
 * of it, and Site's "Home page" row. The seed's front page is the Canvas
 * page "Home", set by its permanent address.
 */

test.describe.configure({ mode: 'serial' });

const home = PAGES.home;
const canvasTitle = '[data-drupal-selector="edit-title-0-value"]';

async function open(page: Page, id: number): Promise<FrameLocator> {
  await openPage(page, id);
  return openSeo(page);
}

/** Opens the dialog from Canvas's start screen, where no page is in context. */
async function openSite(page: Page): Promise<FrameLocator> {
  await page.goto('./canvas');
  await expect(page.getByTestId('canvas-side-menu')).toBeVisible({ timeout: 60_000 });
  return openSeo(page);
}

test.beforeEach(async ({ drupal }) => {
  await drupal.login(USERS.admin);
});

test('the home page says so, and Checks asks it to say what the site offers', async ({ page }) => {
  const frame = await open(page, home.id);
  // The caption starts with "Home page"; the scope stays "This page".
  await expect(frame.getByRole('tabpanel', { name: UI.tab.search }).getByText('Home page', { exact: true })).toBeVisible();
  await expect(frame.getByRole('button', { name: UI.scope.page, exact: true })).toBeVisible();
  await frame.getByRole('button', { name: UI.scope.page, exact: true }).click();
  await expect(frame.getByRole('menuitemradio', { name: UI.scope.page })).toHaveAccessibleDescription('Your home page');
  await page.keyboard.press('Escape');

  // Named "Home": titled and shared by the site, and asked for a real name.
  await expect(frame.getByTestId('seo-search-preview')).toContainText(SITE_NAME);
  await expect(frame.getByRole('tabpanel', { name: UI.tab.search }).locator('.seo-stage-cap-l')).toHaveText(/^Home page\s*· Search result/);
  await tab(frame, UI.tab.social).click();
  await expect(frame.getByRole('tabpanel', { name: UI.tab.social }).locator('.seo-stage-cap-l')).toHaveText(/^Home page\s*· When shared/);
  await tab(frame, UI.tab.search).click();
  await button(frame, UI.tab.checks).click();
  const panel = sheet(frame, 'Checks');
  const row = panel.getByRole('listitem').filter({ hasText: 'Say what the site offers' });
  await expect(row).toContainText("This page is called “Home”, so your site name titles it. Rename the page in Page data to say what the site offers.");
  await expect(panel.getByText('Make the title specific')).toHaveCount(0);
  await frame.locator('body').screenshot({ path: test.info().outputPath('home-checks-before.png') });

  // Renamed in Canvas: the row goes, and links show the new name.
  await button(frame, 'Back').click();
  await closeSeo(page);
  await page.locator(canvasTitle).fill('Accounting software for small firms');
  const reopened = await openSeo(page);
  await button(reopened, UI.tab.checks).click();
  await expect(sheet(reopened, 'Checks').getByText('Say what the site offers')).toHaveCount(0);
  await reopened.locator('body').screenshot({ path: test.info().outputPath('home-checks-after.png') });
  await button(reopened, 'Back').click();
  await expect(reopened.getByTestId('seo-social-preview')).toContainText('Accounting software for small firms');
  // Back as the seed left it.
  await closeSeo(page);
  await page.locator(canvasTitle).fill(home.title);
});

test('another page is not the home page', async ({ page }) => {
  const frame = await open(page, PAGES.pricing.id);
  const preview = frame.getByTestId('seo-search-preview');
  await expect(preview).toBeVisible();
  // Its captions say nothing of the home page (Site, mounted hidden, has a "Home page" row).
  await expect(frame.getByRole('tabpanel', { name: UI.tab.search }).getByText('Home page', { exact: true })).toHaveCount(0);
  await button(frame, UI.tab.checks).click();
  await expect(sheet(frame, 'Checks').getByText('Say what the site offers')).toHaveCount(0);
});

test("Site's Home page row says what the home page is, and leads to it", async ({ page }) => {
  const frame = await openSite(page);
  const row = frame.getByRole('button', { name: 'Home page', exact: true });
  await expect(row).toHaveAccessibleDescription(`${home.title} (Canvas page)`);
  await row.click();
  const panel = sheet(frame, 'Home page');
  // The seed sets no verification codes: they are not named.
  await expect(panel).toContainText('Search engines read your site name and icon from your home page.');
  await expect(panel.getByRole('button', { name: 'Open page (opens in a new tab)', exact: true })).toBeVisible();
  // An SEO administrator who may not change site configuration is not led
  // to its form.
  await expect(panel.getByRole('button', { name: 'Open Basic site settings' })).toHaveCount(0);
  await frame.locator('body').screenshot({ path: test.info().outputPath('site-home-row.png') });
});

test('Site › Identity keeps other names in order and refuses a repeat', async ({ page }) => {
  let frame = await openSite(page);
  const names = textbox(frame, 'Other names');
  // Not the seed's site name, which names the identity.
  await names.fill('Example Co\nEC');
  await names.blur();
  const saved = page.waitForRequest((request) => request.method() === 'PUT' && /\/canvas-metatag\/api\/site(\?|$)/.test(request.url()) && !request.postDataJSON()?.dry_run);
  await button(frame, UI.action.save).click();
  expect((await saved).postDataJSON().identity.alternate_names).toEqual(['Example Co', 'EC']);
  await expect(status(frame)).toContainText(UI.footer.siteSaved);

  // Reordered.
  frame = await openSite(page);
  await expect(textbox(frame, 'Other names')).toHaveValue('Example Co\nEC');
  await textbox(frame, 'Other names').fill('EC\nExample Co');
  await textbox(frame, 'Other names').blur();
  await button(frame, UI.action.save).click();
  await expect(status(frame)).toContainText(UI.footer.siteSaved);

  // The identity's own name again: refused, at the field.
  frame = await openSite(page);
  await textbox(frame, UI.field.name).fill('Example Studio');
  await textbox(frame, 'Other names').fill('example studio');
  await textbox(frame, 'Other names').blur();
  await button(frame, UI.action.save).click();
  await expect(frame.getByText("This is already the site's name.")).toBeVisible();

  // Back as the seed left it, for the tests that follow.
  frame = await openSite(page);
  await textbox(frame, 'Other names').fill('');
  await textbox(frame, 'Other names').blur();
  await button(frame, UI.action.save).click();
  await expect(status(frame)).toContainText(UI.footer.siteSaved);
});
