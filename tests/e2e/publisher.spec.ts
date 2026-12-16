import { readFileSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';
import type { FrameLocator, Page } from '@playwright/test';

import { PAGES, SITE_NAME, UI, USERS } from './constants';
import { SEO_IFRAME, button, details, expect, graphNode, openPage, openSeo, readHead, scope, sheet, status, tab, test, textbox, writeDraft } from './fixture';

/**
 * Who publishes the site (describe-the-publisher): Site reads it back in one
 * sentence with its verdicts, suggests the profiles and email the footer
 * links and the legal name its copyright line names
 * (suggest-profiles-instead-of-following), a local business has an address
 * and hours, and Checks offers the site's profiles and says when typed ones
 * differ. The seed puts a footer of links on the home page.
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

/** The Profiles field, and its textarea. */
const profilesField = (frame: FrameLocator) => frame.locator('.seo-field[data-path="identity.same_as"]');
const profiles = (frame: FrameLocator) => frame.getByRole('textbox', { name: 'Profiles', exact: true });

/** What the home page's footer links, as Site says it. */
const SUGGESTED = `Your home page links ${short(PROFILES[0])} and ${short(PROFILES[1])}.`;

/** A verdict line of the stage, by its feature's name. */
const line = (frame: FrameLocator, name: string) => stage(frame).locator('.seo-feature').filter({ has: frame.locator('.seo-feature-name', { hasText: name }) });

test("Checks offers the site's profiles", async ({ page, visitor }) => {
  await openPage(page, PAGES.pricing.id);
  const frame = await openSeo(page);
  await button(frame, /^Checks/).click();
  // Nothing typed: good to know, never counted, naming the home page's two
  // profiles; the partner agency is none.
  const known = frame.getByRole('region', { name: 'Good to know' }).locator('.seo-check').filter({ hasText: 'no profile link' });
  await expect(known).toContainText(SUGGESTED);
  await expect(frame.locator('.seo-check').filter({ hasText: UI.publisher.match })).toHaveCount(0);
  await known.getByRole('button', { name: UI.publisher.useProfiles }).click();
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toHaveValue(PROFILES.join('\n'));
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  expect(graphNode((await readHead(visitor, PAGES.pricing.path)).jsonLd[0], '#identity')).toMatchObject({ sameAs: PROFILES });

  // One of them typed only: the row to improve names the other, and its fix
  // restores both.
  await profiles(frame).fill(PROFILES[0]);
  await profiles(frame).blur();
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  // Under Profiles, the same, described by its sentence alone.
  const differs = `Your home page links ${short(PROFILES[1])}, which Profiles don't list.`;
  const guide = profilesField(frame).locator('.seo-guide');
  await expect(guide).toContainText(differs);
  await expect(profiles(frame)).toHaveAccessibleDescription(differs);
  await expect(guide.getByRole('button', { name: UI.publisher.useProfiles })).toHaveAccessibleDescription(differs);
  // Erased, still focused: the site's profiles are offered, not the saved
  // one's difference, and Tab then Enter types them in.
  await profiles(frame).fill('');
  await expect(profiles(frame)).toBeFocused();
  await expect(guide).toHaveText(`${SUGGESTED} ${UI.publisher.useProfiles}`);
  await profiles(frame).press('Tab');
  await expect(guide.getByRole('button', { name: UI.publisher.useProfiles })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toHaveValue(PROFILES.join('\n'));
  // Typed and not saved: Checks, which read the saved Site, offer no fix
  // over it.
  await scope(frame, UI.scope.page);
  await button(frame, /^Checks/).click();
  const row = frame.locator('.seo-check').filter({ hasText: UI.publisher.match });
  await expect(row).toContainText(differs);
  await expect(row.getByRole('button', { name: UI.publisher.useProfiles })).toHaveCount(0);
  // Discarded, the fix is back: described by what it types in.
  await row.getByRole('button', { name: /^Show/ }).click();
  await button(frame, UI.action.discard).click();
  await expect(profiles(frame)).toHaveValue(PROFILES[0]);
  await scope(frame, UI.scope.page);
  await button(frame, /^Checks/).click();
  const fix = row.getByRole('button', { name: UI.publisher.useProfiles });
  await expect(fix).toHaveAccessibleDescription(`${UI.publisher.match} ${differs}`);
  await fix.click();
  await expect(profiles(frame)).toHaveValue(PROFILES.join('\n'));
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  // Back to none typed, for the next test.
  await profiles(frame).fill('');
  await profiles(frame).blur();
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
});

test('the publisher reads back in one sentence; Site suggests the profiles and email the home page links', async ({ page, visitor }) => {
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

  // Empty Profiles names the footer's two profiles, never the partner's
  // site, a page of this site or the email link, by where they are; no link
  // button sits by the label.
  const note = profilesField(frame).locator('.seo-guide');
  await expect(note).toHaveText(`${SUGGESTED} ${UI.publisher.useProfiles}`);
  await expect(profilesField(frame).locator('.seo-label-row').getByRole('button')).toHaveCount(0);
  // Typed text hides it at once, and stays once the field loses focus;
  // cleared, the suggestion comes back.
  const open = profilesField(frame).locator('.seo-guide-slot[data-open]');
  await profiles(frame).fill(PROFILES[0]);
  await expect(open).toHaveCount(0);
  await profiles(frame).blur();
  await expect(profiles(frame)).toHaveValue(PROFILES[0]);
  await expect(open).toHaveCount(0);
  await profiles(frame).fill('');
  await profiles(frame).blur();
  await expect(note).toContainText(SUGGESTED);
  // Its button is described by the sentence, as the textarea is.
  const useProfiles = note.getByRole('button', { name: UI.publisher.useProfiles });
  await expect(useProfiles).toHaveAccessibleDescription(SUGGESTED);
  // Used, then left without saving: nothing is stored.
  await useProfiles.click();
  await expect(profiles(frame)).toHaveValue(PROFILES.join('\n'));
  await button(frame, UI.action.discard).click();
  await expect(profiles(frame)).toHaveValue('');
  await expect(note).toContainText(SUGGESTED);
  expect(graphNode((await readHead(visitor, PAGES.pricing.path)).jsonLd[0], '#identity')).not.toHaveProperty('sameAs');

  // Email and the legal name say where their line is, never what component.
  await details(frame);
  const email = frame.locator('.seo-field[data-path="identity.email"]');
  await expect(email.locator('.seo-guide')).toContainText('Your home page links hello@example.com.');
  const legal = frame.locator('.seo-field[data-path="identity.legal_name"]');
  await expect(legal.locator('.seo-guide')).toHaveText(`A line on your home page says “Example Ventures Inc.”. ${UI.action.useIt}`);
  await expect(email.locator('.seo-label-row').getByRole('button')).toHaveCount(0);
  expect(await new AxeBuilder({ page }).include(SEO_IFRAME).analyze().then((result) => result.violations.map((one) => `${one.id}: ${one.nodes.map((node) => node.target.join(' ')).join(', ')}`))).toEqual([]);

  // Each is typed in and focused; nothing is stored until Site is saved.
  await note.getByRole('button', { name: UI.publisher.useProfiles }).click();
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toHaveValue(PROFILES.join('\n'));
  await expect(stage(frame).locator('.seo-publisher-says')).toHaveText(`${SITE_NAME}, an organization, with profiles on two networks.`);
  // Named by its words, described by its note.
  const useEmail = email.getByRole('button', { name: UI.action.useIt, exact: true });
  await expect(useEmail).toHaveAccessibleDescription('Your home page links hello@example.com.');
  await useEmail.click();
  await expect(textbox(frame, 'Email')).toBeFocused();
  await expect(textbox(frame, 'Email')).toHaveValue('hello@example.com');
  await expect(textbox(frame, 'Legal name')).toHaveValue('');
  const useLegal = legal.getByRole('button', { name: UI.action.useIt, exact: true });
  await expect(useLegal).toHaveAccessibleDescription('A line on your home page says “Example Ventures Inc.”.');
  await useLegal.click();
  await expect(textbox(frame, 'Legal name')).toHaveValue('Example Ventures Inc.');
  await expect(textbox(frame, 'Legal name')).toBeFocused();

  // The save says where it goes live.
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });

  // The home page, as every page, names both profiles, the email and the
  // legal name.
  const identity = graphNode((await readHead(visitor, PAGES.home.path)).jsonLd[0], '#identity');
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
