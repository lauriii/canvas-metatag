import { readFileSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';
import type { FrameLocator, Page } from '@playwright/test';

import { PAGES, SITE_NAME, UI, USERS } from './constants';
import { SEO_IFRAME, button, details, expect, graphNode, openPage, openSeo, readHead, scope, sheet, status, tab, test, textbox, writeDraft } from './fixture';

/**
 * Who publishes the site (describe-the-publisher): Site reads it back in one
 * sentence with its verdicts, Profiles and Email follow the footer's links,
 * the legal name is proposed from its copyright line, a local business has
 * an address and hours, and Checks says when typed profiles drift from the
 * footer. The seed puts a footer of links on the home page.
 */

test.describe.configure({ mode: 'serial' });

/** The two profile addresses the seed's footer links, on hosts of the list. */
const hosts = (JSON.parse(readFileSync(new URL('../../data/profile-hosts.json', import.meta.url), 'utf8')) as { hosts: string[] }).hosts;
const PROFILES = [`https://${hosts[0]}/example`, `https://www.${hosts[1]}/example`];
const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');

test.beforeEach(async ({ drupal }) => {
  await drupal.login(USERS.admin);
});

/** Opens the dialog on Site from Canvas's start screen. */
async function openSite(page: Page): Promise<FrameLocator> {
  await page.goto('./canvas');
  await expect(page.getByTestId('canvas-side-menu')).toBeVisible({ timeout: 60_000 });
  return openSeo(page);
}

/** The Publisher stage. */
const stage = (frame: FrameLocator) => frame.locator('.seo-stage').filter({ hasText: 'Publisher' });

/** The Profiles field's control: a linked box while it follows the footer. */
const profiles = (frame: FrameLocator) => frame.locator('.seo-field[data-path="identity.same_as"] .seo-linked-box');

/** A verdict line of the stage, by its feature's name. */
const line = (frame: FrameLocator, name: string) => stage(frame).locator('.seo-feature').filter({ has: frame.locator('.seo-feature-name', { hasText: name }) });

test('Checks says when typed profiles differ from the footer, and links them', async ({ page }) => {
  await openPage(page, PAGES.pricing.id);
  const frame = await openSeo(page);
  await button(frame, /^Checks/).click();
  const row = frame.locator('.seo-check').filter({ hasText: "Match your footer's profiles" }).first();
  await expect(row).toBeVisible();
  // Only the profile links are compared: the partner agency is none.
  await expect(row).toContainText(`Your footer links ${short(PROFILES[0]).split('/')[0]} and ${short(PROFILES[1]).split('/')[0]}. Follow the footer so your profiles stay in step.`);
  // Show: Profiles keeps the row's sentence and its button under it.
  await row.getByRole('button', { name: /^Show/ }).click();
  const field = frame.locator('.seo-field[data-path="identity.same_as"]');
  await expect(field.locator('.seo-guide')).toContainText("Match your footer's profiles");
  await field.getByRole('button', { name: "Use the footer's profiles" }).click();
  // Profiles following the footer, focused; saved with Site.
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  await button(frame, UI.action.discard).click();
});

test('the publisher reads back in one sentence; Profiles follow the ticked footer links', async ({ page, visitor }) => {
  const frame = await openSite(page);
  // Nothing set: the name alone, the site's host under it, the site name
  // can show, the logo is asked for.
  await expect(stage(frame).locator('.seo-publisher-says')).toHaveText(`${SITE_NAME}, an organization.`);
  await expect(stage(frame).locator('small').first()).toHaveText(new URL(page.url()).host);
  await expect(line(frame, 'Site name')).toContainText('Can show');
  await expect(line(frame, 'Logo')).toContainText('Needs');
  // At rest, the business and contact details wait behind one row.
  await expect(button(frame, 'Business and contact')).toHaveAttribute('aria-expanded', 'false');
  await expect(frame.getByRole('combobox', { name: 'Kind' })).toBeHidden();
  await expect(textbox(frame, 'Legal name')).toBeHidden();
  // A line opens what it needs, as the home page's Schema does; the fact it
  // misses leads to the field that sets it.
  await line(frame, 'Logo').getByRole('button').click();
  await expect(frame.locator('.seo-proof')).toContainText('Not set');
  await frame.locator('.seo-proof').getByRole('button', { name: 'Choose logo' }).click();
  await expect(frame.getByRole('button', { name: 'Choose image for the logo' })).toBeFocused();

  // Ticks: the two profile links, never the partner's site; a page of this
  // site and the email link are not offered at all.
  await button(frame, 'Follow profile links').click();
  const menu = frame.getByRole('dialog', { name: 'Follow footer profiles' });
  await expect(menu.getByRole('checkbox')).toHaveCount(3);
  // Each tick is a tab stop of its own: Tab, Space reaches every link.
  await menu.getByRole('checkbox').first().focus();
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('checkbox').nth(1)).toBeFocused();
  for (const url of PROFILES) {
    await expect(menu.getByRole('checkbox', { name: short(url) })).toBeChecked();
  }
  await expect(menu.getByRole('checkbox', { name: 'partner-agency.example.net' })).not.toBeChecked();
  await expect(menu.getByText('/privacy')).toHaveCount(0);
  await expect(menu.getByText('mailto:')).toHaveCount(0);
  expect(await new AxeBuilder({ page }).include(SEO_IFRAME).analyze().then((result) => result.violations.map((one) => one.id))).toEqual([]);
  // The menu's buttons wear the dialog's focus ring from the keyboard.
  const follow = menu.getByRole('button', { name: 'Follow 2 links' });
  await follow.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(follow).toBeFocused();
  expect(await follow.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe('none');
  await page.keyboard.press('Enter');
  // The value it gave takes the focus: a linked box, as Schema draws one.
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toContainText('From the footer');
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  // Heard with where it comes from and what it gives.
  await expect(profiles(frame)).toHaveAccessibleDescription(new RegExp(`From the footer ${short(PROFILES[0]).replace(/[.]/g, '\\.')}, `));
  // One per line, as typed profiles.
  await expect(profiles(frame).locator('.seo-linked-value > span[aria-hidden="true"]')).toHaveCount(2);
  // Linked, the box alone opens the menu, and Escape gives it the focus back.
  await expect(button(frame, 'Follow profile links')).toHaveCount(0);
  await profiles(frame).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profiles(frame)).toBeFocused();
  // In a frame 350 px high the menu stays inside it, its note whole.
  await page.setViewportSize({ width: 1280, height: 350 });
  await profiles(frame).click();
  const box = (await menu.boundingBox())!;
  const iframe = (await page.locator(SEO_IFRAME).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(iframe.y + iframe.height + 1);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(stage(frame).locator('.seo-publisher-says')).toHaveText(`${SITE_NAME}, an organization, with profiles on two networks.`);
  // Unlink: the typed profiles come back, focused; following again.
  await button(frame, 'Unlink Profiles').click();
  await expect(frame.getByRole('textbox', { name: 'Profiles', exact: true })).toBeFocused();
  await button(frame, 'Follow profile links').click();
  await menu.getByRole('button', { name: 'Follow 2 links' }).click();
  await expect(profiles(frame)).toBeFocused();

  // The email follows the footer's email link.
  await details(frame);
  await button(frame, 'Follow an email link').click();
  await frame.getByRole('button', { name: 'Follow hello@example.com' }).click();
  const email = frame.locator('.seo-field[data-path="identity.email"] .seo-linked-box');
  await expect(email).toBeFocused();
  await expect(email).toContainText('hello@example.com');

  // The legal name: proposed from the copyright line, stored only once used.
  const legal = frame.locator('.seo-field[data-path="identity.legal_name"]');
  await expect(legal).toContainText('The footer says “Example Ventures Inc.”');
  await expect(textbox(frame, 'Legal name')).toHaveValue('');
  await legal.getByRole('button', { name: UI.action.useIt }).click();
  await expect(textbox(frame, 'Legal name')).toHaveValue('Example Ventures Inc.');
  await expect(textbox(frame, 'Legal name')).toBeFocused();

  // The save says where it goes live.
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });

  // Every page names the footer's profiles and email, and the legal name.
  const identity = graphNode((await readHead(visitor, PAGES.pricing.path)).jsonLd[0], '#identity');
  expect(identity).toMatchObject({ sameAs: PROFILES, email: 'hello@example.com', legalName: 'Example Ventures Inc.' });
});

test('a local business with an address and hours: Business details, and a place can copy the hours', async ({ page }) => {
  let frame = await openSite(page);
  await details(frame);
  await frame.getByRole('combobox', { name: 'Kind' }).click();
  await frame.getByRole('option', { name: 'Store', exact: true }).click();
  // No address yet: the line asks for one and leads to it; the address
  // says why.
  await expect(line(frame, 'Business details')).toContainText('Needs');
  await expect(frame.getByText('A local business shows its details with the address customers visit.')).toBeVisible();
  await expect(line(frame, 'Business details')).toContainText('Needs an address');
  await line(frame, 'Business details').getByRole('button').click();
  await frame.locator('.seo-proof').getByRole('button', { name: 'Add address' }).click();
  await expect(textbox(frame, 'Street address')).toBeFocused();
  await textbox(frame, 'Street address').fill('Mill Road 4');
  await textbox(frame, 'City').fill('Tampere');
  // The country is found by its name, as a place's is.
  await frame.getByRole('combobox', { name: 'Country' }).scrollIntoViewIfNeeded();
  await frame.getByRole('combobox', { name: 'Country' }).click();
  await frame.getByRole('searchbox', { name: 'Find a country' }).fill('Finland');
  await frame.getByRole('listbox').getByRole('option', { name: /^Finland/ }).click();
  await expect(frame.getByRole('combobox', { name: 'Country' })).toHaveText(/Finland/);
  await expect(line(frame, 'Business details')).toContainText('Can show');
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });

  // At rest again, the row stays closed and says what it holds.
  await page.reload();
  frame = await openSite(page);
  await expect(button(frame, /^Business and contact/)).toHaveAttribute('aria-expanded', 'false');
  await expect(button(frame, /^Business and contact/)).toContainText('Store');
  await expect(button(frame, /^Business and contact/)).toContainText('Tampere');

  // The home page's Schema judges the store: without hours, its proof says
  // they would help (search-features "A store with an address").
  await openPage(page, PAGES.home.id);
  frame = await openSeo(page);
  await scope(frame, UI.scope.page);
  await tab(frame, UI.tab.schema).click();
  await frame.getByRole('button', { name: /^Business details/ }).click();
  const proof = frame.locator('.seo-proof');
  await expect(proof).toContainText('Also helps');
  await expect(proof).toContainText('Opening hours');
  await page.keyboard.press('Escape');

  // Hours in their sheet, by keyboard.
  frame = await openSite(page);
  await details(frame);
  await frame.getByRole('button', { name: /^Opening hours/ }).click();
  const week = sheet(frame, 'Opening hours');
  await week.getByRole('combobox', { name: 'Monday status' }).click();
  await frame.getByRole('option', { name: 'Open', exact: true }).click();
  // Opened: its first time takes the focus, though it comes before the status.
  await expect(week.locator('input[aria-label="Monday, opens"]')).toBeFocused();
  const times = week.locator('input[type="time"]');
  await times.nth(0).fill('09:00');
  await times.nth(1).fill('17:00');
  await week.getByRole('button', { name: 'Use for Tue–Fri' }).click();
  await expect(week.locator('.seo-reads-as')).toHaveText('Reads as: Mon–Fri 09:00–17:00');
  await button(frame, UI.action.back).click();
  await expect(stage(frame).locator('.seo-publisher-says')).toContainText('a store in Tampere');
  await expect(frame.getByRole('button', { name: /^Opening hours/ })).toContainText('Mon–Fri 09:00–17:00');

  // 350 px high: the stage and the save bar still fit, nothing is cut off.
  await page.setViewportSize({ width: 1280, height: 350 });
  await expect(button(frame, UI.action.saveAndApply)).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 900 });
  // At 200% zoom (the frame keeps its size: half its width to lay out in)
  // nothing on Site scrolls sideways.
  await page.locator(SEO_IFRAME).evaluate((element) => {
    (element as HTMLElement).style.width = '50%';
  });
  await frame.locator('.seo-body').first().evaluate((body) => body.scrollTo(0, 0));
  expect(await frame.locator('.seo-body').first().evaluate((body) => [body, ...body.querySelectorAll('*')].filter((one) => one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).overflowX !== 'visible' && getComputedStyle(one).overflowX !== 'hidden').map((one) => one.className))).toEqual([]);
  await page.locator(SEO_IFRAME).evaluate((element) => {
    (element as HTMLElement).style.width = '';
  });
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });

  // A place's hours sheet offers the publisher's week.
  await page.goto('./');
  await writeDraft(page, `canvas_page/${PAGES.about.id}`, `layout/canvas_page/${PAGES.about.id}`, { schema: { type: 'LocalBusiness' } });
  await openPage(page, PAGES.about.id);
  frame = await openSeo(page);
  await scope(frame, UI.scope.page);
  await tab(frame, UI.tab.schema).click();
  await frame.getByRole('button', { name: /^Opening hours/ }).click();
  await sheet(frame, 'Opening hours').getByRole('button', { name: `Same as ${SITE_NAME}` }).click();
  await expect(sheet(frame, 'Opening hours').locator('.seo-reads-as')).toHaveText('Reads as: Mon–Fri 09:00–17:00');
  // The button goes with the copy: focus goes to the week it set.
  await expect(sheet(frame, 'Opening hours').locator('input[aria-label="Monday, opens"]')).toBeFocused();
});
