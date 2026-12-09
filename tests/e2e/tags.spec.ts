import { readFileSync } from 'node:fs';

import AxeBuilder from '@axe-core/playwright';
import type { FrameLocator, Page, Request } from '@playwright/test';

import { NODES, PAGES, UI, USERS } from './constants';
import {
  SEO_IFRAME,
  button,
  expect,
  openPage,
  openSeo,
  openTemplate,
  outputRows,
  publishShown,
  readHead,
  scope,
  seoState,
  sheet,
  status,
  test,
  textbox,
} from './fixture';

/**
 * add-advanced-meta-tags in the real editor: the new Advanced rows, the stop
 * date, AI use, Site › Services and the Other tags sheet with its paste
 * review. One sandbox; the tests run in order and build on each other.
 */

test.describe.configure({ mode: 'serial' });

const pricing = PAGES.pricing;

/** Protocol names that services read, from the one data file that holds them. */
const policy = JSON.parse(readFileSync(new URL('../../data/head-tag-policy.json', import.meta.url), 'utf8')) as { verification: string[]; ai_use_crawler: string };
const [CODE_NAME, OTHER_CODE_NAME] = policy.verification;
const CRAWLER = policy.ai_use_crawler;

/** The draft writes a step sends, by the text they carry. */
function draftWrites(page: Page): { sent: string[]; stop(): void } {
  const sent: string[] = [];
  const seen = (request: Request) => {
    if (request.method() === 'PUT' && request.url().includes('/canvas-metatag/api/draft/')) sent.push(request.postData() ?? '');
  };
  page.on('request', seen);
  return { sent, stop: () => page.off('request', seen) };
}

/** Opens Advanced in the Search view, once. */
async function advanced(frame: FrameLocator): Promise<void> {
  const row = button(frame, 'Advanced');
  if ((await row.getAttribute('aria-expanded')) !== 'true') {
    await row.click();
  }
}

/** Picks an option of a select by its accessible name. */
async function choose(frame: FrameLocator, select: string | RegExp, option: string): Promise<void> {
  await frame.getByRole('combobox', { name: select }).click();
  await frame.getByRole('option', { name: option, exact: true }).click();
}

/** The dialog opened at Site, from a page. */
async function openSite(page: Page): Promise<FrameLocator> {
  await openPage(page, pricing.id);
  const frame = await openSeo(page);
  await scope(frame, UI.scope.site);
  return frame;
}

/** The Other tags sheet: the view behind it keeps its own fields. */
const inSheet = (frame: FrameLocator) => sheet(frame, 'Other tags');

/** A field of the row being edited in the sheet. */
const field = (frame: FrameLocator, name: string) => inSheet(frame).getByRole('textbox', { name, exact: true });

/** No serious or critical violation in the dialog. */
async function axe(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).include({ fromFrames: [SEO_IFRAME, 'body'] }).analyze();
  expect(
    violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

test('Advanced lists the new rows in order and the published head carries them', async ({ page, drupal, visitor }) => {
  await drupal.login(USERS.editor);
  await openPage(page, pricing.id);
  const frame = await openSeo(page);
  await advanced(frame);
  const labels = await frame.getByRole('tabpanel', { name: UI.tab.search }).locator('.seo-disclosure-body :is(.seo-row-label label, .seo-row-field .seo-label-row label, .seo-row-group, button.seo-row .seo-row-label)').allTextContents();
  expect(labels.map((label) => label.trim()).filter((label) => label !== 'AI use')).toEqual([
    'Follow links',
    'Text previews',
    'Image previews',
    'Video previews',
    'Show images in image search',
    'Stop showing after',
    'Canonical address',
    'AI answers',
    'AI training',
    'Other tags',
  ]);
  // Who reads AI use, and from when, until that day.
  await expect(frame.getByText(/^One search engine reads these/).filter({ visible: true })).toBeVisible();

  await choose(frame, 'Video previews', 'Up to…');
  await frame.getByRole('spinbutton', { name: 'Seconds' }).fill('30');
  await frame.getByRole('spinbutton', { name: 'Seconds' }).press('Enter');
  await frame.getByRole('switch', { name: 'Show images in image search' }).click();
  await choose(frame, /AI answers$/, 'Search results only');
  await choose(frame, /AI training$/, 'Not allowed');
  await expect(frame.getByText('ai-training:disallow', { exact: true }).filter({ visible: true })).toBeVisible();
  // A page's stop date is typed: nothing to link it to.
  await expect(button(frame, UI.action.link('Stop showing after'))).toHaveCount(0);
  // The time of day is offered once there is a day.
  await expect(frame.getByLabel('Stop showing after, time', { exact: true })).toHaveCount(0);
  await frame.getByLabel('Stop showing after', { exact: true }).fill('2027-03-12');
  await frame.getByLabel('Stop showing after, time', { exact: true }).fill('14:30');
  // The summary names two of what is set, then how many more; the caption
  // says when the page stops.
  const summary = button(frame, 'Advanced');
  await expect(summary.locator('.seo-row-value')).toHaveText('Video up to 30 s, Hidden from image search, 3 more');
  // The row stays one line (a label broken in two makes it 64 px).
  expect((await summary.boundingBox())?.height).toBe(44);
  await expect(frame.getByText(/^· Stops showing after (12 March 2027|March 12, 2027), 14:30$/).filter({ visible: true })).toBeVisible();
  await expect(status(frame)).toContainText(UI.footer.draftPage, { timeout: 30_000 });

  await publishShown(page);
  const head = await readHead(visitor, pricing.path);
  expect(head.meta.robots?.[0]).toMatch(/max-video-preview:30, noimageindex, unavailable_after:2027-03-12T14:30:00[+-]\d\d:\d\d$/);
  expect(head.meta[CRAWLER]).toEqual(['ai-grounding:disallowextended', 'ai-training:disallow']);
});

test('the site sets AI training, and a page turns it back to Allowed', async ({ page, drupal, visitor }) => {
  await drupal.login(USERS.admin);
  const frame = await openSite(page);
  await advanced(frame);
  // Site › Visibility: the robots rows and AI use, never a stop date, a
  // canonical address or other tags (those are in Services).
  const visibility = frame.locator('.seo-disclosure', { has: button(frame, 'Advanced') });
  const labels = await visibility.locator('.seo-disclosure-body :is(.seo-row-label label, .seo-row-field .seo-label-row label, button.seo-row .seo-row-label)').allTextContents();
  expect(labels.map((label) => label.trim())).toEqual(['Follow links', 'Text previews', 'Image previews', 'Video previews', 'Show images in image search', 'AI answers', 'AI training']);
  await choose(frame, /AI answers$/, 'Search results only');
  await expect(frame.getByText('ai-grounding:disallowextended', { exact: true }).filter({ visible: true })).toBeVisible();
  await button(frame, UI.action.save).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  // The page's own training choice stays; answers come from the site.
  let head = await readHead(visitor, pricing.path);
  expect(head.meta[CRAWLER]).toEqual(['ai-grounding:disallowextended', 'ai-training:disallow']);

  await scope(frame, UI.scope.page);
  await advanced(frame);
  await choose(frame, /AI training$/, 'Allowed');
  await expect(status(frame)).toContainText(UI.footer.draftPage, { timeout: 30_000 });
  await publishShown(page);
  head = await readHead(visitor, pricing.path);
  expect(head.meta[CRAWLER]).toEqual(['ai-grounding:disallowextended']);
});

test('Site › Services: a pasted tag is saved and on every page; removing asks first', async ({ page, drupal, visitor }) => {
  await drupal.login(USERS.admin);
  const frame = await openSite(page);
  const input = textbox(frame, 'Paste a verification tag or code');
  const paste = (text: string) =>
    input.evaluate((element, pasted) => {
      const data = new DataTransfer();
      data.setData('text', pasted);
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, text);
  // A whole tag, typed: read on Enter.
  await input.fill(`<meta name="${OTHER_CODE_NAME}" content="0123456789ABCDEF">`);
  await input.press('Enter');
  await expect(input).toHaveValue('');
  await expect(frame.getByRole('list', { name: 'Verification codes' })).toContainText(OTHER_CODE_NAME);
  await expect(status(frame)).toContainText(UI.footer.siteUnsaved);
  // A bare code, pasted: asks at once which tag it is for, in sight.
  await input.focus();
  await paste('abc_DEF-123=');
  const picker = frame.getByRole('combobox', { name: 'Which tag is this code for?' });
  await expect(picker).toBeInViewport();
  await choose(frame, 'Which tag is this code for?', CODE_NAME);
  await button(frame, UI.action.save).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  const head = await readHead(visitor, PAGES.about.path);
  expect(head.meta[OTHER_CODE_NAME]).toEqual(['0123456789ABCDEF']);
  expect(head.meta[CODE_NAME]).toEqual(['abc_DEF-123=']);

  // Removed by keyboard: focus goes to the next code's Remove, or to the
  // input when none is after it.
  await button(frame, `Remove ${OTHER_CODE_NAME} code 0123456789ABCDEF`).focus();
  await page.keyboard.press('Enter');
  await expect(button(frame, `Remove ${CODE_NAME} code abc_DEF-123=`)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await expect(status(frame)).toContainText('Removing a code can disconnect the site from that service.');
  await button(frame, UI.action.discard).click();
  await button(frame, `Remove ${CODE_NAME} code abc_DEF-123=`).click();
  await button(frame, UI.action.save).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  const identity = (await seoState(page, '')).site.identity as unknown as { verification: { name: string }[] };
  expect(identity.verification.map((one) => one.name)).toEqual([OTHER_CODE_NAME]);

  // A bare code's question goes with the code; several tags pasted at once
  // are each added, and what was not a code is said.
  await input.focus();
  await paste('zz_bare-1');
  await expect(picker).toBeVisible();
  await input.fill('');
  await expect(picker).toHaveCount(0);
  await paste(`<meta name="${CODE_NAME}" content="two_a"><meta name="${OTHER_CODE_NAME}" content="two_b"><meta property="og:title" content="Hi">`);
  const codes = frame.getByRole('list', { name: 'Verification codes' });
  await expect(codes).toContainText('two_a');
  await expect(codes).toContainText('two_b');
  // Said quietly under the input, not as an error; gone once discarded.
  const note = frame.getByText("Added 2 codes. The other tags aren't verification codes; paste them in Other tags to see what can be added.");
  await expect(note).toBeVisible();
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  // The same snippet again: nothing is listed twice.
  await paste(`<meta name="${CODE_NAME}" content="two_a">`);
  await expect(frame.getByText('Already here.')).toBeVisible();
  await expect(codes.getByText('two_a')).toHaveCount(1);
  await button(frame, UI.action.discard).click();
  await expect(frame.getByText('Already here.').filter({ visible: true })).toHaveCount(0);
});

test('an editor sees the codes without Remove and cannot add any', async ({ page, drupal }) => {
  await drupal.login(USERS.editor);
  const frame = await openSite(page);
  await expect(frame.getByRole('list', { name: 'Verification codes' })).toContainText(OTHER_CODE_NAME);
  await expect(frame.getByRole('button', { name: /^Remove / })).toHaveCount(0);
  await expect(frame.getByText('Only people who administer SEO site settings can add codes.')).toBeVisible();
});

test('a site row reaches a page, which turns it off and publishes', async ({ page, drupal, visitor }) => {
  await drupal.login(USERS.admin);
  let frame = await openSite(page);
  await button(frame, 'Other tags').click();
  const tags = sheet(frame, 'Other tags');
  await expect(tags).toContainText('No other tags yet. Most sites need none.');
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill('dcterms.rights');
  await field(frame, 'Name').press('Tab');
  await field(frame, 'Content').fill('© Example Co');
  await field(frame, 'Content').press('Tab');
  await inSheet(frame).getByRole('button', { name: 'Done', exact: true }).click();
  await expect(tags.getByRole('button', { name: /^dcterms\.rights\s*:\s*© Example Co$/ })).toBeVisible();
  await button(frame, UI.action.back).click();
  await button(frame, UI.action.save).click();
  await expect(status(frame)).toContainText(UI.footer.siteLive, { timeout: 30_000 });
  expect((await readHead(visitor, PAGES.about.path)).meta['dcterms.rights']).toEqual(['© Example Co']);

  await drupal.logout();
  await drupal.login(USERS.editor);
  // At Site an editor reads the rows as text, under one sentence, with no
  // way to change them.
  frame = await openSite(page);
  await button(frame, 'Other tags').click();
  const readOnly = sheet(frame, 'Other tags');
  await expect(readOnly.getByText('Only people who administer SEO site settings can change these.')).toBeVisible();
  await expect(readOnly).toContainText('dcterms.rights');
  await expect(readOnly.getByRole('button', { name: /dcterms\.rights/ })).toHaveCount(0);
  await expect(readOnly.getByRole('button', { name: 'Add tag', exact: true })).toHaveCount(0);
  await expect(readOnly.getByRole('button', { name: 'Paste a snippet', exact: true })).toHaveCount(0);
  await button(frame, UI.action.back).click();

  await openPage(page, pricing.id);
  frame = await openSeo(page);
  await advanced(frame);
  await button(frame, 'Other tags').click();
  const use = frame.getByRole('switch', { name: 'Use dcterms.rights on this page' });
  await expect(use).toBeChecked();
  await use.click();
  await expect(sheet(frame, 'Other tags')).toContainText('Off on this page');
  await button(frame, UI.action.back).click();
  await expect(status(frame)).toContainText(UI.footer.draftPage, { timeout: 30_000 });
  await publishShown(page);
  expect((await readHead(visitor, pricing.path)).meta['dcterms.rights']).toBeUndefined();
  expect((await readHead(visitor, PAGES.about.path)).meta['dcterms.rights']).toEqual(['© Example Co']);

  // A row of the page's own, typed for the key it turned off, takes the key
  // back: once it is done, the draft keeps no key turned off.
  await openPage(page, pricing.id);
  frame = await openSeo(page);
  await advanced(frame);
  await button(frame, 'Other tags').click();
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill('dcterms.rights');
  await field(frame, 'Name').press('Tab');
  await field(frame, 'Content').fill('© This page');
  await field(frame, 'Content').press('Tab');
  await inSheet(frame).getByRole('button', { name: 'Done', exact: true }).click();
  await expect(sheet(frame, 'Other tags')).toContainText('Replaced on this page');
  const query = `entity_type=canvas_page&id=${pricing.id}&langcode=en`;
  type Row = { key: string; off?: boolean };
  const rows = async () => ((await seoState(page, query)).target?.values.tags ?? []) as unknown as Row[];
  await expect.poll(async () => (await rows()).map((row) => `${row.key}${row.off ? ' off' : ''}`), { timeout: 30_000 }).toEqual(['dcterms.rights']);
  // Back as it was: the own row gone, the site's key off again.
  await inSheet(frame).getByRole('button', { name: /^dcterms\.rights\s*:/ }).click();
  await inSheet(frame).getByRole('button', { name: 'Remove', exact: true }).click();
  await frame.getByRole('switch', { name: 'Use dcterms.rights on this page' }).click();
  await expect.poll(async () => (await rows()).map((row) => `${row.key}${row.off ? ' off' : ''}`), { timeout: 30_000 }).toEqual(['dcterms.rights off']);
});

test('Paste a snippet gives one verdict per tag; a refused key says where it is set', async ({ page, drupal }) => {
  await drupal.login(USERS.editor);
  await openPage(page, pricing.id);
  const frame = await openSeo(page);
  await advanced(frame);
  await button(frame, 'Other tags').click();
  await button(frame, 'Paste a snippet').click();
  const snippet = textbox(frame, 'Snippet');
  await snippet.fill([
    '<meta name="rating" content="general">',
    '<meta name="robots" content="noindex">',
    `<meta name="${CODE_NAME}" content="abc">`,
    '<meta property="og:title" content="Hi">',
    '<meta http-equiv="refresh" content="0;url=https://example.com">',
    '<link rel="alternate" type="application/rss+xml" href="/feed.xml" media="handheld">',
    '<script>window.parent.pasted = true</script><img src="x" onerror="window.parent.pasted = true">',
  ].join('\n'));
  const review = frame.getByRole('group', { name: 'What the snippet holds' });
  await expect(review.getByRole('listitem')).toHaveCount(7);
  // The outcome and its one action first; what will be added, then what is
  // skipped and why.
  await expect(frame.getByRole('status').filter({ hasText: '1 will be added · 6 skipped' })).toBeVisible();
  await expect(review.getByRole('heading')).toHaveText(['Will be added', 'Skipped']);
  await expect(review).toContainText('Set in Search › Advanced');
  await expect(review).toContainText('Verification codes belong to the whole site');
  await expect(review).toContainText('Set in Social › Title');
  await expect(review).toContainText('Not allowed: it acts like a server header and can redirect visitors');
  // One of seven is added: each verdict says which, with its cue. A key the
  // dialog sets offers Show; the editor is offered no Go to Site.
  await expect(review.locator('li[data-added]')).toHaveCount(1);
  await expect(review.getByRole('button', { name: 'Show', exact: true })).toHaveCount(2);
  await expect(review.getByRole('button', { name: 'Go to Site', exact: true })).toHaveCount(0);
  await expect(review).toContainText('Scripts belong in the theme');
  // The pasted markup is read inert: nothing in it ran.
  expect(await page.evaluate(() => (window as unknown as { pasted?: boolean }).pasted)).toBeUndefined();
  // Escape goes up one level, onto the button that opened the panel.
  await snippet.press('Escape');
  await expect(sheet(frame, 'Other tags')).toBeVisible();
  await expect(button(frame, 'Paste a snippet')).toBeFocused();
  await button(frame, 'Paste a snippet').click();
  await textbox(frame, 'Snippet').fill('<meta name="rating" content="general">');
  await button(frame, 'Add 1 tag').click();
  await expect(sheet(frame, 'Other tags').getByRole('button', { name: /^rating\s*:\s*general$/ })).toBeVisible();

  await expect(status(frame)).toContainText(UI.footer.draftPage, { timeout: 30_000 });

  // A refused value stays typed and is never sent.
  const writes = draftWrites(page);
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill('note');
  await field(frame, 'Name').press('Tab');
  await field(frame, 'Content').fill('javascript:x');
  await field(frame, 'Content').press('Tab');
  await expect(frame.getByText('Addresses starting with javascript: are not allowed.')).toBeVisible();
  await expect(field(frame, 'Content')).toHaveValue('javascript:x');
  // Refused: the tag line says it is not added.
  await expect(frame.locator('.seo-tag-line')).toHaveText('Not added');
  // Remove moves focus to the row before, and can be undone.
  await inSheet(frame).getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(inSheet(frame).getByRole('button', { name: /^rating\s*:\s*general$/ })).toBeFocused();
  await expect(status(frame)).toContainText('Removed note');

  // A key the dialog sets: its sentence, and Show leads to its control.
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill('og:title');
  await field(frame, 'Name').press('Tab');
  await expect(frame.getByRole('alert').filter({ hasText: 'og:title is set in Social › Title.' })).toBeVisible();
  await axe(page);
  await button(frame, 'Show').click();
  await expect(frame.getByRole('tab', { name: UI.tab.social, selected: true })).toBeVisible();
  await expect(textbox(frame, UI.field.socialTitle)).toBeFocused();
  // The row that never got a key is gone: not listed, not counted.
  await frame.getByRole('tab', { name: UI.tab.search }).click();
  await advanced(frame);
  await expect(button(frame, 'Other tags').locator('.seo-row-value')).toHaveText('1');
  await button(frame, 'Other tags').click();
  await expect(inSheet(frame).getByRole('button', { name: /^New tag/ })).toHaveCount(0);
  await button(frame, UI.action.back).click();
  expect(writes.sent.filter((body) => body.includes('javascript:') || body.includes('og:title'))).toEqual([]);
  writes.stop();

  await frame.getByRole('button', { name: UI.action.output }).first().click();
  expect((await outputRows(frame)).rating).toBe('generalThis page');
});

test('the sheet by keyboard alone, and at 200 % zoom', async ({ page, drupal }) => {
  await drupal.login(USERS.editor);
  await openPage(page, pricing.id);
  const frame = await openSeo(page);
  await advanced(frame);
  const row = button(frame, 'Other tags');
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('heading', { name: 'Other tags', level: 2 })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(frame, 'Paste a snippet')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(frame, 'Add tag')).toBeFocused();
  // A new row left empty is gone; focus is back on Add tag.
  await page.keyboard.press('Enter');
  await expect(field(frame, 'Name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(inSheet(frame).getByRole('button', { name: /^New tag/ })).toHaveCount(0);
  await expect(button(frame, 'Add tag')).toBeFocused();
  // A row: Escape closes it onto its own button, as Done does.
  const rating = inSheet(frame).getByRole('button', { name: /^rating\s*:\s*general$/ });
  await page.keyboard.press('Tab');
  await expect(rating).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field(frame, 'Name')).toBeFocused();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(field(frame, 'Name')).toHaveCount(0);
  await expect(rating).toBeFocused();
  await page.keyboard.press('Enter');
  await inSheet(frame).getByRole('button', { name: 'Done', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(rating).toBeFocused();
  // The paste panel closes first, onto its button; then the sheet, onto
  // the row that opened it.
  await button(frame, 'Paste a snippet').focus();
  await page.keyboard.press('Enter');
  await expect(textbox(frame, 'Snippet')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(frame, 'Paste a snippet')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet(frame, 'Other tags')).toHaveCount(0);
  await expect(row).toBeFocused();

  // 200 % zoom: the frame keeps its size, half the width; nothing scrolls sideways.
  await page.locator(SEO_IFRAME).evaluate((element) => {
    (element as HTMLElement).style.width = '50%';
  });
  await row.click();
  await button(frame, 'Paste a snippet').click();
  await textbox(frame, 'Snippet').fill('<meta name="rating" content="general"><meta property="og:title" content="Hi">');
  const sideways = await frame.locator('.seo-sheet .seo-body').evaluate((body) => body.scrollWidth > body.clientWidth + 1);
  expect(sideways).toBe(false);
  await axe(page);

  // Back in Advanced at 200 %: no row's label runs under its control, and
  // the stop date's day and time stack, each whole.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(sheet(frame, 'Other tags')).toHaveCount(0);
  const under = await frame.locator('.seo-row').evaluateAll((rows) =>
    rows.flatMap((one) => {
      const label = one.querySelector('.seo-row-head > label')?.getBoundingClientRect();
      const end = one.querySelector('.seo-row-end')?.getBoundingClientRect();
      const meets = !!label && !!end && label.width > 0 && end.width > 0 && label.right > end.left + 0.5 && label.bottom > end.top && label.top < end.bottom;
      return meets ? [one.querySelector('.seo-row-head > label')?.textContent ?? ''] : [];
    }),
  );
  expect(under).toEqual([]);
  const day = await frame.getByLabel('Stop showing after', { exact: true }).boundingBox();
  const time = await frame.getByLabel('Stop showing after, time', { exact: true }).boundingBox();
  expect(time!.y).toBeGreaterThanOrEqual(day!.y + day!.height);
  expect(day!.width).toBeGreaterThan(140);
});

test('a type links its stop date to a date and its rows to fields', async ({ page, drupal, visitor }) => {
  await drupal.login(USERS.editor);
  await openTemplate(page, NODES.article.id);
  const frame = await openSeo(page);
  await advanced(frame);
  // Only date fields are offered, never when an item was made or changed
  // (always past): the sandbox's Article has none, so the stop date is
  // typed only, with no link button to a menu with nothing in it.
  await expect(frame.getByLabel('Stop showing after', { exact: true })).toBeVisible();
  await expect(frame.getByRole('button', { name: UI.action.link('Stop showing after') })).toHaveCount(0);

  await button(frame, 'Other tags').click();
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill('fediverse:creator');
  await field(frame, 'Name').press('Tab');
  // A key without a value is not sent: nothing is written yet.
  await expect(status(frame)).toContainText('Matches the published template', { timeout: 30_000 });
  await inSheet(frame).getByRole('button', { name: 'Done', exact: true }).click();
  // The row exists: its content links to a field.
  await frame.getByRole('button', { name: /^fediverse:creator/ }).click();
  await button(frame, UI.action.link('Content')).click();
  await frame.getByRole('listbox').getByRole('option', { name: /^Byline/ }).click();
  await expect(frame.locator('.seo-tag-line')).toContainText(`<meta name="fediverse:creator" content="${NODES.article.byline}">`);
  await inSheet(frame).getByRole('button', { name: 'Done', exact: true }).click();
  // At rest the row shows the field it follows, as a chip, never only the
  // previewed article's text.
  await expect(frame.getByRole('button', { name: /^fediverse:creator/ }).locator('.seo-field-chip')).toHaveText('Byline');

  // A word typed into a new row's content, whole: focus stays in it as the
  // field becomes a composer. An Open Graph key is written as a property.
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill('article:section');
  await expect(inSheet(frame).getByRole('combobox', { name: 'Attribute' })).toHaveText('property');
  await field(frame, 'Name').press('Tab');
  await field(frame, 'Content').focus();
  await page.keyboard.type('Insights');
  await expect(frame.locator('.seo-tag-line')).toContainText('<meta property="article:section" content="Insights">');
  await inSheet(frame).getByRole('button', { name: 'Done', exact: true }).click();

  // The rows reach the template's draft once they have a value: one linked
  // to its field, one typed.
  const query = `entity_type=content_template&id=node.article.full&preview=${NODES.article.id}`;
  type Row = { key: string; attr: string; value?: { source?: unknown; text?: string } };
  const rows = async () => ((await seoState(page, query)).target?.values.tags ?? []) as unknown as Row[];
  await expect.poll(async () => (await rows()).map((row) => row.key), { timeout: 30_000 }).toEqual(['fediverse:creator', 'article:section']);
  const [creator, section] = await rows();
  expect(creator.value?.source).toBeTruthy();
  expect(section).toMatchObject({ attr: 'property', value: { text: 'Insights' } });

  await publishShown(page);
  const head = await readHead(visitor, NODES.article.path);
  expect(head.meta['fediverse:creator']).toEqual([NODES.article.byline]);
  expect(head.meta['article:section']).toEqual(['Insights']);
});

test('an administrator typing a verification name on a page is led to Site › Services', async ({ page, drupal }) => {
  await drupal.login(USERS.admin);
  await openPage(page, pricing.id);
  const frame = await openSeo(page);
  await advanced(frame);
  await button(frame, 'Other tags').click();
  await button(frame, 'Add tag').click();
  await field(frame, 'Name').fill(CODE_NAME);
  await field(frame, 'Name').press('Tab');
  await expect(frame.getByRole('alert').filter({ hasText: 'Verification codes belong to the whole site.' })).toBeVisible();
  await expect(frame.locator('.seo-tag-line')).toHaveText('Not added');
  await button(frame, 'Go to Site').click();
  await expect(textbox(frame, 'Paste a verification tag or code')).toBeInViewport();
  await expect(frame.getByRole('region', { name: 'Other tags', exact: true })).toHaveCount(0);
});
