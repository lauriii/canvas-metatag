import { readFileSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';
import type { FrameLocator, Page } from '@playwright/test';

import { PAGES, SITE_NAME, UI, USERS } from './constants';
import { SEO_IFRAME, button, details, expect, graphNode, openPage, openSeo, readHead, scope, sheet, status, tab, test, textbox, writeDraft } from './fixture';

/**
 * Who publishes the site (describe-the-publisher, follow-every-profile-link):
 * Site reads it back in one sentence with its verdicts, Profiles follow the
 * site's profile links and Email its email link, the legal name is proposed
 * from the copyright line, a local business has an address and hours, and
 * Checks names the site's profile links that Profiles miss. The seed puts a
 * footer of two components in a page region, and a video link on the home
 * page.
 */

test.describe.configure({ mode: 'serial' });

/** The two profile addresses the seed's footer links, on hosts of the list. */
const hosts = (JSON.parse(readFileSync(new URL('../../data/profile-hosts.json', import.meta.url), 'utf8')) as { hosts: string[] }).hosts;
const PROFILES = [`https://${hosts[0]}/example`, `https://www.${hosts[1]}/example`];
const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');
const host = (url: string) => short(url).split('/')[0];
/** The video the home page's content links, on a third host of the list. */
const VIDEO = `https://${hosts[2]}/example/watch`;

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

/** The Profiles field's control: a linked box while it follows links. */
const profiles = (frame: FrameLocator) => frame.locator('.seo-field[data-path="identity.same_as"] .seo-linked-box');

/** What the Checks button counts, from its name ("Checks, 1 to fix, 2 to improve"). */
const counted = async (frame: FrameLocator) =>
  [...((await frame.locator('.seo-checks-btn').getAttribute('aria-label')) ?? '').matchAll(/(\d+) to/g)].reduce((sum, m) => sum + Number(m[1]), 0);

/** A verdict line of the stage, by its feature's name. */
const line = (frame: FrameLocator, name: string) => stage(frame).locator('.seo-feature').filter({ has: frame.locator('.seo-feature-name', { hasText: name }) });

test("with nothing set up, Checks counts no profile row and offers the site's profile links; typed ones that miss one are reported", async ({ page }) => {
  await openPage(page, PAGES.pricing.id);
  let frame = await openSeo(page);
  await button(frame, /^Checks/).click();
  const every = `Every page links ${host(PROFILES[0])} and ${host(PROFILES[1])}.`;
  // Nothing to improve about profiles: the identity row, good to know,
  // names the two profiles of the page region, never the video.
  const known = frame.locator('.seo-checks-group').filter({ has: frame.getByRole('heading', { name: 'Good to know' }) });
  const row = known.locator('.seo-check').filter({ hasText: 'no profile link' });
  await expect(row).toContainText(every);
  await expect(frame.locator('.seo-check').filter({ hasText: 'Match the profiles' })).toHaveCount(0);
  // What the badge counts now: once a profile is typed, one more.
  const before = await counted(frame);
  await row.screenshot({ path: test.info().outputPath('identity-row.png') });
  // "Use these profiles" lands on Profiles, following both; saved with Site.
  await row.getByRole('button', { name: 'Use these profiles' }).click();
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  await button(frame, UI.action.discard).click();
  // Discarded: Site › Profiles says what the row says, with the same button.
  const field = frame.locator('.seo-field[data-path="identity.same_as"]');
  await expect(field.locator('.seo-guide')).toContainText(every);
  await expect(field.locator('.seo-guide').getByRole('button', { name: 'Use these profiles' })).toBeVisible();

  // Typed, the line under the field goes as the text is typed: it names
  // what was saved. (Its slot keeps the last text while it closes.)
  await textbox(frame, UI.field.profiles).fill(PROFILES[1]);
  await expect(textbox(frame, UI.field.profiles)).toBeFocused();
  await expect(field.locator('.seo-guide-slot[data-open]')).toHaveCount(0);
  await textbox(frame, UI.field.profiles).blur();
  await expect(field.locator('.seo-guide-slot[data-open]')).toHaveCount(0);

  // One profile typed and saved: the other is reported, to improve, and
  // counted. Its fix, pressed by keyboard straight after the save, in the
  // same dialog, follows both.
  await textbox(frame, UI.field.profiles).fill(PROFILES[0]);
  await textbox(frame, UI.field.profiles).blur();
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  // Under Site › Profiles: which host is missing, with the same fix.
  await expect(field.locator('.seo-guide')).toContainText(`Every page links ${host(PROFILES[1])}, which Profiles don't list.`);
  await scope(frame, UI.scope.page);
  await button(frame, /^Checks/).click();
  const drift = frame.locator('.seo-check').filter({ hasText: 'Match the profiles your site links' });
  await expect(drift).toContainText(`Every page links ${host(PROFILES[1])}, which Profiles don't list.`);
  expect(await counted(frame)).toBe(before + 1);
  await drift.getByRole('button', { name: 'Use these profiles' }).focus();
  await page.keyboard.press('Enter');
  await expect(profiles(frame)).toBeFocused();
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  // Still applied once the save's own refresh has come and gone.
  await page.waitForTimeout(3000);
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  await button(frame, UI.action.discard).click();
  // Nine other profiles typed: adding the two would pass the 10, so there is
  // no fix, but Profiles still say what they miss.
  await scope(frame, UI.scope.site);
  await textbox(frame, UI.field.profiles).fill(Array.from({ length: 9 }, (_, at) => `https://example.org/profile-${at + 1}`).join('\n'));
  await textbox(frame, UI.field.profiles).blur();
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  await expect(field.locator('.seo-guide')).toContainText(`Every page links ${host(PROFILES[0])} and ${host(PROFILES[1])}, which Profiles don't list.`);
  await expect(field.locator('.seo-guide').getByRole('button')).toHaveCount(0);
  // Typed profiles cleared again, for the next test.
  await textbox(frame, UI.field.profiles).fill('');
  await textbox(frame, UI.field.profiles).blur();
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
});

test('the publisher reads back in one sentence; Profiles follow the ticked links of the site', async ({ page, visitor }) => {
  let frame = await openSite(page);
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
  const menu = frame.getByRole('dialog', { name: 'Follow profiles on your site' });
  await expect(menu.getByRole('checkbox')).toHaveCount(4);
  // Each tick is a tab stop of its own: Tab, Space reaches every link.
  await menu.getByRole('checkbox').first().focus();
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('checkbox').nth(1)).toBeFocused();
  // Grouped by where the links are: the page region's two profiles ticked,
  // its partner's site not; the home page's video not.
  const everyPage = menu.getByRole('group', { name: 'On every page' });
  for (const url of PROFILES) {
    await expect(everyPage.getByRole('checkbox', { name: short(url) })).toBeChecked();
  }
  await expect(everyPage.getByRole('checkbox', { name: 'partner-agency.example.net' })).not.toBeChecked();
  await expect(menu.getByRole('group', { name: 'On your home page' }).getByRole('checkbox', { name: short(VIDEO) })).not.toBeChecked();
  await expect(menu.getByRole('button', { name: /^Follow/ })).toHaveCount(1);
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
  await expect(profiles(frame)).toContainText('From links on every page');
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  // Heard with where it comes from and what it gives.
  await expect(profiles(frame)).toHaveAccessibleDescription(new RegExp(`^From links on every page ${short(PROFILES[0]).replace(/[.]/g, '\\.')}, `));
  // One per line, as typed profiles.
  await expect(profiles(frame).locator('.seo-linked-value > span[aria-hidden="true"]')).toHaveCount(2);
  // Linked, the box alone opens the menu, and Escape gives it the focus back.
  await expect(button(frame, 'Follow profile links')).toHaveCount(0);
  await profiles(frame).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profiles(frame)).toBeFocused();
  // A profile unticked on purpose stays unticked, though it is a component
  // of its own; ticked again, both are followed.
  await profiles(frame).click();
  await everyPage.getByRole('checkbox', { name: short(PROFILES[1]) }).click();
  await menu.getByRole('button', { name: 'Follow 1 link' }).click();
  await expect(profiles(frame)).not.toContainText(short(PROFILES[1]));
  await profiles(frame).click();
  await expect(everyPage.getByRole('checkbox', { name: short(PROFILES[1]) })).not.toBeChecked();
  await expect(everyPage.getByRole('checkbox', { name: short(PROFILES[0]) })).toBeChecked();
  await everyPage.getByRole('checkbox', { name: short(PROFILES[1]) }).click();
  await menu.getByRole('button', { name: 'Follow 2 links' }).click();
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
  // In a window 350 px high the menu stays inside the dialog, and its
  // Follow button is whole as it opens: only the ticks scroll.
  await page.setViewportSize({ width: 1280, height: 350 });
  await profiles(frame).click();
  const box = (await menu.boundingBox())!;
  const iframe = (await page.locator(SEO_IFRAME).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(iframe.y + iframe.height + 1);
  const inside = async (control: ReturnType<FrameLocator['locator']>, within: ReturnType<FrameLocator['locator']>) => {
    // The control with its 4 px ring, inside the box it scrolls in (a
    // scroll position is whole pixels: 1 px to spare).
    // How far it sticks out, above and below, once any scroll has settled.
    await expect
      .poll(async () => {
        const [one, room] = [(await control.boundingBox())!, (await within.boundingBox())!];
        return [room.y - (one.y - 4), one.y + one.height + 4 - (room.y + room.height)].map((out) => out > 1);
      })
      .toEqual([false, false]);
  };
  await inside(menu.getByRole('button', { name: 'Follow 2 links' }), menu);
  await page.keyboard.press('Escape');
  // The dialog's own frame 350 px high (a 440 px window): tabbed through,
  // each tick scrolls into view with its ring, then Follow.
  await page.setViewportSize({ width: 1280, height: 440 });
  await profiles(frame).click();
  const ticks = menu.getByRole('checkbox');
  await ticks.first().focus();
  for (let at = 1; at < (await ticks.count()); at++) {
    await page.keyboard.press('Tab');
    await expect(ticks.nth(at)).toBeFocused();
    await inside(ticks.nth(at), menu.locator('.seo-follow-body'));
  }
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('button', { name: 'Follow 2 links' })).toBeFocused();
  await inside(menu.getByRole('button', { name: 'Follow 2 links' }), menu);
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
  // Grouped by where the link is, as the profiles are.
  await frame.getByRole('dialog', { name: 'Follow an email on your site' }).getByRole('group', { name: 'On every page' }).getByRole('button', { name: 'Follow hello@example.com' }).click();
  const email = frame.locator('.seo-field[data-path="identity.email"] .seo-linked-box');
  await expect(email).toBeFocused();
  await expect(email).toContainText('hello@example.com');
  await expect(email).toContainText('From a link on every page');

  // The legal name: proposed from the copyright line, stored only once used.
  const legal = frame.locator('.seo-field[data-path="identity.legal_name"]');
  await expect(legal).toContainText('A line on every page says “Example Ventures Inc.”');
  await expect(textbox(frame, 'Legal name')).toHaveValue('');
  await legal.getByRole('button', { name: UI.action.useIt }).click();
  await expect(textbox(frame, 'Legal name')).toHaveValue('Example Ventures Inc.');
  await expect(textbox(frame, 'Legal name')).toBeFocused();

  // The save says where it goes live.
  await expect(status(frame)).toContainText(UI.footer.publisherUnsaved);
  await button(frame, UI.action.saveAndApply).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });

  // Every page names both profiles and the email, and the legal name.
  const identity = graphNode((await readHead(visitor, PAGES.pricing.path)).jsonLd[0], '#identity');
  expect(identity).toMatchObject({ sameAs: PROFILES, email: 'hello@example.com', legalName: 'Example Ventures Inc.' });

  // Nothing to follow now: the site links only a network's home page (the
  // server's read, stood in for here). The box opens a menu that says why,
  // with the way out.
  const STATE = '**/canvas-metatag/api/state**';
  await page.route(STATE, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const home = { prop: 'first', url: `https://${hosts[0]}/`, profile: false, offered: false, email: null };
    await route.fulfill({ response, json: { ...body, publisher: body.publisher.map((one: object) => ({ ...one, links: [home] })) } });
  });
  frame = await openSite(page);
  await expect(profiles(frame)).toContainText('No ticked link is there now');
  await profiles(frame).click();
  const none = frame.getByRole('dialog', { name: 'Nothing to follow on your site' });
  await expect(none).toContainText("None of your site's links can be a profile now: links to this site, a network's home page and email links never are.");
  await expect(none.getByRole('button', { name: 'Unlink Profiles' })).toBeVisible();
  await page.keyboard.press('Escape');
  await details(frame);
  await email.click();
  await expect(frame.getByRole('dialog', { name: 'Nothing to follow on your site' })).toContainText('Your site has no email link now.');
  await page.keyboard.press('Escape');
  await page.unroute(STATE);

  // An unpublished front page: nothing is read. The menu says so and
  // offers only the way out; the followed links stay stored.
  await page.route(STATE, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), publisher: [] } });
  });
  frame = await openSite(page);
  await expect(profiles(frame)).toContainText('No ticked link is there now');
  await profiles(frame).click();
  await expect(none).toContainText('Visitors see no links on your site now: your home page may be unpublished.');
  await expect(none.getByRole('button')).toHaveText(['Unlink Profiles']);
  await expect(none.getByRole('checkbox')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(status(frame)).toContainText(UI.footer.siteLive);
  await page.unroute(STATE);
  frame = await openSite(page);
  await expect(profiles(frame)).toContainText(PROFILES.map(short).join(', '));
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
