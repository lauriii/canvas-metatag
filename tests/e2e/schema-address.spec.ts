import { COMPLEX, UI, USERS } from './constants';
import { button, expect, graphNode, openSeo, openTemplate, previewNode, publishShown, readHead, seoState, sheet, status, tab, test, writeDraft } from './fixture';

// cspell:ignore Mannerheimintie
/**
 * A place set up on a content type with an Address field
 * (read-address-fields): its address follows the field by default, follows
 * it again in one step by mouse and by keyboard, reads as linked when every
 * part is, and is what visitors' heads carry. An event's venue links to the
 * venue's Address field in one step. The sandbox is the complex fixture with
 * the Address module, when the codebase has it (project `schema-templates`):
 * Venue then has `field_address`, a Venue template not published yet, and a
 * venue with no address.
 */

test.describe.configure({ mode: 'serial' });

const { venue, venueEmpty, event } = COMPLEX;
const READING = /Mannerheimintie 13e, 00100 Helsinki, Finland$/;
const PARTS = ['Street address', 'Postal code', 'City', 'Region', 'Country'];

test.beforeEach(async ({ drupal, page }) => {
  await drupal.login(USERS.editor);
  const state = (await seoState(page, `entity_type=content_template&id=node.venue.full&preview=${venue.id}`)) as unknown as { sources: { address?: string }[] };
  test.skip(!state.sources.some((row) => row.address), 'The Address module (drupal/address) is not installed in this codebase.');
});

/** The draft's structured data of the Venue template, as stored. */
const venueDraft = async (page: Parameters<typeof seoState>[0]) =>
  JSON.stringify((await seoState(page, `entity_type=content_template&id=node.venue.full&preview=${venue.id}`)).target?.values.schema ?? null);

test('every venue as a place: its address follows the Address field, and follows it again in one step', async ({ page, visitor }) => {
  await openTemplate(page, venue.id, 'venue');
  const frame = await openSeo(page);
  await tab(frame, UI.tab.schema).click();
  await button(frame, UI.schema.kind).click();
  await frame.getByRole('radio', { name: 'A place' }).check();
  await button(frame, 'Change to a place').click();

  // With no setting at all, the address is the Address field's, said so in
  // gray (a field named as its group is said to be a field), and the stage
  // names the field the city comes from.
  const group = frame.locator('.seo-group[data-path="schema.props.address"]');
  const box = group.locator('.seo-group-box');
  const tag = group.locator('.seo-linked-tag');
  await expect(box).toHaveAccessibleName(READING);
  await expect(tag).toHaveText('Default · Address field');
  const stage = frame.getByRole('region', { name: UI.schema.stage });
  await expect(stage).toContainText('Can show');
  await expect(stage.getByRole('button', { name: /Helsinki, from Address › City$/ })).toHaveCount(1);
  await box.click();
  const address = sheet(frame, 'Address');
  const part = (name: string) => address.getByRole('combobox', { name, exact: true });
  // The field every part reads is said once, under what the address reads
  // as; each part's tag then says only that it follows its default.
  const readsFrom = address.locator('.seo-reads-from');
  await expect(readsFrom).toHaveText('Follows the Address field');
  await expect(part('City').locator('.seo-linked-tag')).toHaveText('Default');
  // Said as the box shows it, never lowercased into a sentence.
  await expect(part('City')).toHaveAccessibleDescription(/^Follows the default: Address › City\. /);
  await expect(part('Country')).toContainText('Finland');
  // Clearing would change nothing: no button for it.
  await expect(address.getByRole('button', { name: /^(Unlink all|Clear|Back to default)$/ })).toHaveCount(0);

  // What it already follows is not offered again; a country row reads as
  // the Country box does.
  await address.getByRole('button', { name: 'Change the link for City' }).click();
  let menu = frame.getByRole('dialog', { name: 'Link City' });
  await expect(menu.getByRole('option', { name: /^(Link all parts to|Follow) / })).toHaveCount(0);
  await expect(menu.getByRole('option', { name: /^Address › Country, Finland/ })).toHaveCount(1);
  // The City field instead: one part set by hand.
  await menu.getByRole('option', { name: /^City, Helsinki/ }).click();
  await expect(part('City')).not.toContainText('Address ›');
  await expect(tag).toHaveCount(0);
  // The parts read two fields now: each names its own again, and the
  // sheet no field.
  await expect(readsFrom).toHaveCount(0);
  await expect(part('Street address')).toContainText('Default · Address › Street address');

  // By mouse: every part follows Address again in one step, its second
  // line the address the field holds; never copies of the default.
  await address.getByRole('button', { name: 'Change the link for City' }).click();
  menu = frame.getByRole('dialog', { name: 'Link City' });
  await expect(menu.getByRole('option', { name: /^Link all parts to / })).toHaveCount(0);
  await menu.getByRole('option', { name: 'Follow Address again, Mannerheimintie 13e, 00100 Helsinki, Finland' }).click();
  const bar = frame.locator('.seo-bar');
  await expect(bar).toContainText('All parts follow Address');
  await expect(readsFrom).toHaveText('Follows the Address field');
  for (const name of PARTS) {
    await expect(part(name).locator('.seo-linked-tag')).toHaveText('Default');
  }
  // Region, empty in Finland, says so in its box and nothing under it.
  const region = address.locator('[data-path="schema.props.address_addressRegion"]');
  await expect(part('Region')).toContainText('Empty for this venue');
  await expect(region).not.toContainText('left out');
  await page.screenshot({ path: test.info().outputPath('every-venue-follows.png') });
  // Undo puts back what was there: City on its field, the rest following
  // the Address field.
  await bar.getByRole('button', { name: UI.action.undo, exact: true }).click();
  await expect(part('City')).not.toContainText('Address ›');
  for (const name of PARTS.filter((one) => one !== 'City')) {
    await expect(part(name)).toContainText(`Default · Address › ${name}`);
  }

  // At 200 % zoom, in a narrow frame: a path gives way before its "›",
  // flush against it, and the part it ends at stays whole. A menu row
  // keeps the field it ends at the same way ("… › Street address line 2").
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 1600, height: 1000 });
  await frame.locator('html').evaluate((html) => {
    html.style.zoom = '2';
  });
  const streetTag = part('Street address').locator('.seo-linked-tag');
  await expect(streetTag.locator('.seo-linked-leaf')).toHaveText('› Street address');
  const cut = streetTag.locator('.seo-linked-path');
  await expect.poll(() => cut.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  // The room before the "›" of a cut path is that of a whole one (Postal
  // code's), and at most what the ellipsis leaves of a letter: no space.
  const gap = (tag: typeof streetTag) =>
    tag.evaluate((element) => {
      const path = element.querySelector('.seo-linked-path')!.getBoundingClientRect();
      const sep = element.querySelector('.seo-linked-sep')!.getBoundingClientRect();
      return sep.left - path.right;
    });
  const whole = await gap(part('Postal code').locator('.seo-linked-tag'));
  expect(await gap(streetTag)).toBeLessThanOrEqual(whole + 8);
  expect(whole).toBeLessThanOrEqual(8);
  await page.screenshot({ path: test.info().outputPath('every-venue-zoom.png') });
  await address.getByRole('button', { name: 'Change the link for Postal code' }).click();
  menu = frame.getByRole('dialog', { name: 'Link Postal code' });
  await page.keyboard.type('line 2');
  const line2 = menu.getByRole('option', { name: /^Address › Street address line 2/ }).locator('.seo-menu-leaf');
  await expect(line2).toHaveText('› Street address line 2');
  expect(await line2.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await frame.locator('html').evaluate((html) => {
    html.style.zoom = '';
  });
  await page.setViewportSize(viewport);

  // A country chosen by hand over its default: its list stays open until
  // one is picked, by keyboard, then by mouse.
  await address.getByRole('button', { name: 'Change the link for Country' }).click();
  menu = frame.getByRole('dialog', { name: 'Link Country' });
  await menu.getByRole('option', { name: /^Choose an option for every Venue/ }).click();
  // The step is choosing one: the list opens at once, its filter focused.
  const find = frame.getByRole('searchbox', { name: 'Find a country' });
  await expect(find).toBeFocused();
  await expect(part('Country')).toContainText('Not set');
  await find.fill('Sweden');
  await page.keyboard.press('Enter');
  await expect(part('Country')).toContainText('Sweden');
  const readsAs = address.getByRole('status').filter({ hasText: /^Reads as:/ });
  await expect(readsAs).toContainText('Helsinki, Sweden');
  // The box has focus back once the list has gone; the pick is saved.
  await expect(part('Country')).toBeFocused();
  await expect.poll(async () => (await venueDraft(page)).includes('"SE"'), { timeout: 30_000 }).toBe(true);
  await part('Country').click();
  await expect(find).toBeFocused();
  await find.fill('Afg');
  const list = frame.getByRole('listbox', { name: 'Country' });
  await expect(list).toBeVisible();
  await list.getByRole('option', { name: 'Afghanistan', exact: true }).click();
  await expect(list).toHaveCount(0);
  await expect(part('Country')).toContainText('Afghanistan');
  await expect(readsAs).toContainText('Helsinki, Afghanistan');

  // By keyboard, from Street address, which nobody set, while City is
  // linked to the City field: the menu opens on the step, Enter away.
  await part('Street address').focus();
  await page.keyboard.press('Alt+ArrowDown');
  menu = frame.getByRole('dialog', { name: 'Link Street address' });
  await expect(menu.getByRole('option').first()).toHaveAccessibleName(/^Follow Address again,/);
  await expect(menu.getByRole('option').first()).toHaveAttribute('data-active');
  // Found by its own words too.
  await page.keyboard.type('Follow');
  await expect(menu.getByRole('option')).toHaveCount(1);
  await expect(menu.getByRole('option').first()).toHaveAttribute('data-active');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(part('Street address')).toBeFocused();
  // Clear of the bar that offers Undo.
  await expect.poll(async () => (await part('Street address').boundingBox())!.y + (await part('Street address').boundingBox())!.height <= (await bar.boundingBox())!.y).toBe(true);
  // Said in the part's own status.
  await expect(address.locator('[data-path="schema.props.address_streetAddress"]').getByRole('status')).toHaveText(
    'Street address, postal code, city, region and country follow Address.',
  );
  for (const name of PARTS) {
    await expect(part(name).locator('.seo-linked-tag')).toHaveText('Default');
  }
  await expect(part('Country')).toContainText('Finland');
  await address.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(tag).toHaveText('Default · Address field');
  // Undo: City on its field and the country chosen by hand again, the rest
  // following the Address field.
  await bar.getByRole('button', { name: UI.action.undo, exact: true }).click();
  await expect(tag).toHaveCount(0);
  await expect(box).toHaveAccessibleName(/Mannerheimintie 13e, 00100 Helsinki, Afghanistan$/);

  // Published once the last write is in the draft, visitors get the place
  // with the parts set by hand and the rest from the Address field.
  await expect
    .poll(async () => {
      const draft = await venueDraft(page);
      return draft.includes('field_locality') && draft.includes('"AF"');
    }, { timeout: 30_000 })
    .toBe(true);
  await expect(status(frame)).toContainText(UI.footer.draftTemplate, { timeout: 30_000 });
  await publishShown(page);
  const head = await readHead(visitor, venue.path);
  const place = graphNode(head.jsonLd[0], '#primary');
  expect(place.address).toEqual({
    '@type': 'PostalAddress',
    streetAddress: 'Mannerheimintie 13e',
    postalCode: '00100',
    addressLocality: 'Helsinki',
    addressCountry: 'AF',
  });
});

test('every venue linked part by part reads as linked, goes back to its default, and says what an empty venue gives', async ({ page }) => {
  // Each part linked to its counterpart, as an older draft may hold them.
  const link = (property: string) => ({ source: { sourceType: 'entity-field', expression: `ℹ︎␜entity:node:venue␝field_address␞␟${property}` } });
  await writeDraft(page, 'content_template/node.venue.full', `layout-content-template/node.venue.full/${venue.id}`, {
    schema: {
      type: 'LocalBusiness',
      props: {
        address_streetAddress: link('address_line1'),
        address_postalCode: link('postal_code'),
        address_addressLocality: link('locality'),
        address_addressRegion: link('administrative_area'),
        address_addressCountry: link('country_code'),
      },
    },
  });
  await openTemplate(page, venue.id, 'venue');
  const frame = await openSeo(page);
  await tab(frame, UI.tab.schema).click();
  const group = frame.locator('.seo-group[data-path="schema.props.address"]');
  const box = group.locator('.seo-group-box');
  const tag = group.locator('.seo-linked-tag');

  // At rest the group reads as linked to the field, shown as "Address
  // field" with the link icon, said "Linked to the Address field"; each part
  // isolated.
  await expect(tag).toHaveText('Linked to the Address field');
  await expect(tag.locator('.seo-linked-leaf')).toHaveText('Address field');
  await expect(tag.locator('svg')).toHaveCount(1);
  await expect(box).toHaveAccessibleName(new RegExp(`Linked to the Address field ${READING.source}`));
  await expect(box.locator('bdi')).toHaveCount(4);
  await page.screenshot({ path: test.info().outputPath('every-venue-linked.png') });

  // Every part set to what it follows anyway: back to the default, not
  // "Unlink all". The field is said once; each part's tag names the part.
  await box.click();
  const address = sheet(frame, 'Address');
  const part = (name: string) => address.getByRole('combobox', { name, exact: true });
  const readsFrom = address.locator('.seo-reads-from');
  await expect(readsFrom).toHaveText('Linked to the Address field');
  await expect(part('City').locator('.seo-linked-tag')).toHaveText('City');
  // Region, linked to the very part it follows and empty in Finland: its
  // box says so, and nothing under it says what is used instead.
  const region = address.locator('[data-path="schema.props.address_addressRegion"]');
  await expect(part('Region')).toContainText('Empty for this venue');
  await expect(region).not.toContainText('so its');
  await expect(region).not.toContainText('left out');
  await address.getByRole('button', { name: 'Back to default' }).click();
  await expect(frame.locator('.seo-bar')).toContainText('Address back to its default');
  await expect(readsFrom).toHaveText('Follows the Address field');
  for (const name of PARTS) {
    await expect(part(name).locator('.seo-linked-tag')).toHaveText('Default');
  }
  await address.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(tag).toHaveText('Default · Address field');
  await expect.poll(async () => (await venueDraft(page)).includes('field_address'), { timeout: 30_000 }).toBe(false);

  // A venue with no address: the box says the default and that it is empty.
  await previewNode(page, 'venue', venueEmpty);
  await expect(frame.getByText(/^Previewing/)).toContainText(venueEmpty.title);
  await expect(tag).toHaveText('Default · Address field');
  await expect(box).toContainText('Empty for this venue');
  // Shown whole, as wide as the box, though what it reads is shorter.
  expect(await tag.locator('.seo-linked-leaf').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  // City linked to the City field, which this venue has empty: the box
  // says so, and what is used instead, the Address field's city.
  await box.click();
  await address.getByRole('button', { name: 'Change the link for City' }).click();
  await frame.getByRole('dialog', { name: 'Link City' }).getByRole('option', { name: /^City,/ }).click();
  await expect(part('City')).toContainText('Empty for this venue');
  await expect(address.locator('[data-path="schema.props.address_addressLocality"]')).toContainText('This venue has no City, so its Address › City is used.');
  await page.screenshot({ path: test.info().outputPath('every-venue-empty.png') });
  // The step back to the Address field says this venue's is empty.
  await address.getByRole('button', { name: 'Change the link for City' }).click();
  const menu = frame.getByRole('dialog', { name: 'Link City' });
  await expect(menu.getByRole('option', { name: 'Follow Address again, Empty for this venue' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test("every event: its venue's address links to Venue › Address by keyboard, from a part linked through Venue", async ({ page }) => {
  await openTemplate(page, event.id, 'event');
  const frame = await openSeo(page);
  await tab(frame, UI.tab.schema).click();
  const group = frame.locator('.seo-group[data-path="schema.props.location"]');
  const checksButton = button(frame, UI.tab.checks);
  // Every issue the header counts, from its name ("Checks, 1 to fix, 5 to improve").
  const count = async () => [...((await checksButton.getAttribute('aria-label')) ?? '').matchAll(/(\d+) to/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  await expect.poll(count).toBeGreaterThan(0);
  const issuesBefore = await count();
  // The guidance's "Add City", on a template where the venue's Address
  // field gives the whole address: City's link menu, on that step.
  await group.getByRole('button', { name: 'Add City' }).click();
  const venueSheet = sheet(frame, 'Venue');
  const addMenu = frame.getByRole('dialog', { name: 'Link City' });
  await expect(addMenu.getByRole('option', { name: /^Link all parts to Venue › Address,/ })).toHaveAttribute('data-active');
  await page.keyboard.press('Escape');
  await expect(addMenu).toHaveCount(0);
  const part = (name: string) => venueSheet.getByRole('combobox', { name, exact: true });
  const street = part('Street address');
  await expect(street).toContainText('Venue › Street address');
  const shown = ['Street address', 'Postal code', 'City', 'Country'];
  // Each part's field as it reads: linked, typed or empty.
  const keys = ['streetAddress', 'postalCode', 'addressLocality', 'addressRegion', 'addressCountry'];
  const field = (key: string) => venueSheet.locator(`[data-path="schema.props.location_address_${key}"]`);
  const control = (key: string) => field(key).locator('.seo-control');
  const before = await Promise.all(keys.map((key) => control(key).innerText()));

  // An empty part: its menu opens on the step for the whole address, whose
  // second line is what the venue's field holds.
  await field('addressLocality').getByRole('textbox', { name: 'City', exact: true }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  let menu = frame.getByRole('dialog', { name: 'Link City' });
  const step = menu.getByRole('option', { name: 'Link all parts to Venue › Address, Mannerheimintie 13e, 00100 Helsinki, Finland' });
  await expect(step).toHaveAttribute('data-active');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // In the short frame of a small window too: the menu opens at its top
  // level, where the step is, though the part is linked through Venue.
  await page.setViewportSize({ width: 1280, height: 480 });
  await street.focus();
  await page.keyboard.press('Alt+ArrowDown');
  menu = frame.getByRole('dialog', { name: 'Link Street address' });
  await expect(menu.getByRole('option').first()).toHaveAccessibleName(/^Link all parts to Venue › Address,/);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(street).toBeFocused();
  // Said once for the sheet; each part's tag names its part.
  await expect(venueSheet.locator('.seo-reads-from')).toHaveText('Its address is linked to Venue › Address');
  for (const name of shown) {
    await expect(part(name).locator('.seo-linked-tag')).toHaveText(name);
  }
  await expect(venueSheet.locator('[data-path="schema.props.location_address_streetAddress"]').getByRole('status')).toHaveText(
    'Street address, postal code, city, region and country linked to Venue › Address.',
  );
  // The sheet confirms the whole reading: the street the step kept too.
  await expect(venueSheet.getByRole('status').filter({ hasText: /^Reads as:/ })).toContainText('Lakeside Concert Hall, Mannerheimintie 13e, 00100 Helsinki, Finland');
  // The focused box is clear of the bar that offers Undo, whose words fit
  // on its one line.
  const bar = frame.locator('.seo-bar');
  await expect(bar).toContainText('Linked to Venue › Address');
  await expect.poll(async () => (await street.boundingBox())!.y + (await street.boundingBox())!.height <= (await bar.boundingBox())!.y).toBe(true);
  expect(await bar.locator('.seo-bar-text').evaluate((element) => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight + 1)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('every-event-linked.png') });
  // The step the guidance asked for raises no issue: the event page shows
  // the venue's street, and its postal code or country alone is never
  // looked for.
  await expect.poll(count, { timeout: 30_000 }).toBeLessThanOrEqual(issuesBefore);

  // Undo: every part as it was.
  await bar.getByRole('button', { name: UI.action.undo, exact: true }).click();
  await expect(street).toContainText('Venue › Street address');
  await expect(street).not.toContainText('Venue › Address ›');
  for (const [at, key] of keys.entries()) {
    await expect.poll(() => control(key).innerText()).toBe(before[at]);
  }
  // The venue's box holds its name too: no tag claims the whole of it.
  await venueSheet.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(group.locator('.seo-linked-tag')).toHaveCount(0);
});
