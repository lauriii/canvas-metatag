import { describe, expect, it } from 'vitest';

import { REGISTRY, RULES } from './data.test-helper';
import { addressLine, businessKinds, comparable, followProfiles, followedSource, legalProposal, placeWords, profileChoices, profileDrift, publisherSentence, publisherVerdicts, shipped, siteProfiles } from './publisher';
import type { Identity, PublisherComponent } from './types';

const ORGANIZATION: Identity = {
  kind: 'organization',
  name: 'Humanify Studio',
  separator: '|',
  logo: '',
  default_image: '',
  colour: '',
  share_fallback: 'card',
  same_as: ['https://social.example.com/humanify', 'https://www.videos.example.org/humanify'],
  email: 'hello@example.com',
};

const FOOTER: PublisherComponent = {
  source: 'front_page',
  uuid: 'c3ba66be-2b6b-4030-96d0-3a99b77471fe',
  label: 'Footer',
  links: [
    { prop: 'first', url: 'https://social.example.com/studio', profile: true, offered: true, email: null },
    { prop: 'partner', url: 'https://partner-agency.example.net/', profile: false, offered: true, email: null },
    { prop: 'email', url: 'mailto:studio@example.com', profile: false, offered: false, email: 'studio@example.com' },
  ],
  legal: 'Humanify Example Ventures Inc.',
};

const sentence = (identity: Partial<Identity>, components: PublisherComponent[] = []) =>
  publisherSentence({ name: 'Humanify Studio', identity: { ...ORGANIZATION, ...identity }, registry: REGISTRY, components });

const verdicts = (identity: Partial<Identity>, logo: { width: number; height: number } | null = { width: 512, height: 512 }, home = 'https://www.example.com/') =>
  Object.fromEntries(
    publisherVerdicts({ name: 'Humanify Studio', identity: { ...ORGANIZATION, ...identity }, registry: REGISTRY, rules: RULES, home, logo }).map((one) => [one.feature, one]),
  );

describe('the publisher in one sentence (site-seo "The publisher reads back in one sentence")', () => {
  it('reads an organization with two profiles: who, and where', () => {
    expect(sentence({})).toBe('Humanify Studio, an organization, with profiles on two networks.');
  });

  it('reads a person, a local business and nothing more', () => {
    expect(sentence({ kind: 'person', same_as: [] })).toBe('Humanify Studio, a person.');
    expect(sentence({ kind: 'person', same_as: ['https://social.example.com/jane'] })).toBe('Humanify Studio, a person, with a profile on one network.');
    // Contact details and hours are the fields' to say.
    const store = sentence({
      subtype: 'Store',
      telephone: '+1 555 0100',
      address: { street: 'Mill Road 4', postal_code: '', locality: 'Tampere', region: '', country: 'FI' },
      opening_hours: 'Mo-Fr 09:00-17:00',
      same_as: ['https://social.example.com/humanify'],
    });
    expect(store).toBe('Humanify Studio, a store in Tampere, with a profile on one network.');
    expect(sentence({ email: '', same_as: [] })).toBe('Humanify Studio, an organization.');
  });

  it('reads linked profiles and email as the footer gives them', () => {
    const ticks = [comparable('https://social.example.com/studio'), comparable('https://partner-agency.example.net/')];
    const linked = { links: { same_as: followProfiles([FOOTER], ticks), email: { source: 'front_page' as const, uuid: FOOTER.uuid, prop: 'email' } } };
    // The partner was ticked by hand: its host is kept with the ticks.
    expect(linked.links.same_as).toEqual({ links: [at(FOOTER, 'first'), at(FOOTER, 'partner')], hosts: ['partner-agency.example.net'] });
    expect(shipped({ ...ORGANIZATION, ...linked }, [FOOTER])).toEqual({
      same_as: ['https://social.example.com/studio', 'https://partner-agency.example.net/'],
      email: 'studio@example.com',
    });
    // A component that is gone gives nothing.
    expect(shipped({ ...ORGANIZATION, ...linked }, [])).toEqual({ same_as: [], email: '' });
  });

  it('drops a ticked link that moved to another site (design D2)', () => {
    const profiles = { links: { same_as: followProfiles([FOOTER], [comparable('https://social.example.com/studio')]) } };
    expect(profiles.links.same_as).toEqual({ links: [at(FOOTER, 'first')] });
    const moved: PublisherComponent = { ...FOOTER, links: [{ prop: 'first', url: 'https://partner-agency.example.net/', profile: false, offered: true, email: null }, ...FOOTER.links.slice(1)] };
    expect(shipped({ ...ORGANIZATION, ...profiles }, [moved]).same_as).toEqual([]);
    expect(sentence(profiles, [moved])).toBe('Humanify Studio, an organization.');
  });
});

/** A component that links one address, as a component library's button does. */
const button = (uuid: string, url: string, source: PublisherComponent['source'] = 'region', profile = true): PublisherComponent => ({
  source,
  uuid,
  label: 'Button',
  links: [{ prop: 'href', url, profile, offered: true, email: null }],
  legal: null,
});

/** A followed link: a component's prop. */
const at = (component: PublisherComponent, prop = 'href') => ({ source: component.source, uuid: component.uuid, prop });

const SOCIAL = button('ef9cee08-77b9-4a71-8c6b-b20a4aea8685', 'https://social.example.com/halla');
const VIDEOS = button('cdf131bb-a73c-4084-84e1-9a72334c9ce6', 'https://videos.example.org/halla');
const PARTNER = button('8b1d2c3e-0000-4000-8000-000000000003', 'https://partner-agency.example.net/', 'region', false);

/** The ticks the menu shows. */
const ticked = (components: PublisherComponent[], current?: Parameters<typeof profileChoices>[1]) =>
  profileChoices(components, current)
    .filter((one) => one.ticked)
    .map((one) => one.url);

/** Presses Follow with the ticks the menu shows, plus or minus some. */
const confirm = (components: PublisherComponent[], current?: Parameters<typeof profileChoices>[1], change: { add?: string[]; remove?: string[] } = {}) =>
  followProfiles(
    components,
    [...ticked(components, current).filter((url) => !change.remove?.includes(url)), ...(change.add ?? [])].map(comparable),
    current,
  );

describe('the follow menu (site-seo "Profiles and email can follow the site\'s components")', () => {
  it('ticks the profile links of two one-link components, and following keeps both', () => {
    const components = [SOCIAL, VIDEOS, PARTNER];
    const choices = profileChoices(components);
    expect(choices.map((one) => [one.url, one.source, one.ticked])).toEqual([
      ['https://social.example.com/halla', 'region', true],
      ['https://videos.example.org/halla', 'region', true],
      ['https://partner-agency.example.net/', 'region', false],
    ]);
    const both = confirm(components);
    expect(both).toEqual({ links: [at(SOCIAL), at(VIDEOS)] });
    expect(shipped({ ...ORGANIZATION, links: { same_as: both } }, components).same_as).toEqual(['https://social.example.com/halla', 'https://videos.example.org/halla']);
    // Following a link in the second keeps the one followed in the first.
    const first = confirm(components, undefined, { remove: [VIDEOS.links[0].url] });
    expect(first).toEqual({ links: [at(SOCIAL)] });
    expect(confirm(components, first, { add: [VIDEOS.links[0].url] })).toEqual({ links: [at(SOCIAL), at(VIDEOS)] });
  });

  it('shows a moved link unticked, and confirming the menu never adds its host (design D2)', () => {
    // Profiles follows two profile links; an editor points the second at a
    // partner's page.
    const stored = { links: [at(SOCIAL), at(VIDEOS)] };
    const moved = button(VIDEOS.uuid, 'https://partner-agency.example.net/work/halla', 'region', false);
    expect(ticked([SOCIAL, moved], stored)).toEqual([SOCIAL.links[0].url]);
    // Pressing Follow without touching a tick: the partner stays out, and
    // the moved link stays followed, unticked.
    const confirmed = confirm([SOCIAL, moved], stored);
    expect(confirmed).toEqual({ links: [at(SOCIAL), at(VIDEOS)] });
    expect(shipped({ ...ORGANIZATION, links: { same_as: confirmed } }, [SOCIAL, moved]).same_as).toEqual([SOCIAL.links[0].url]);
    // Pointed back at a profile, it ships again.
    expect(shipped({ ...ORGANIZATION, links: { same_as: confirmed } }, [SOCIAL, VIDEOS]).same_as).toEqual([SOCIAL.links[0].url, VIDEOS.links[0].url]);
    // A link not offered now (a network's home page) is kept the same way.
    const home: PublisherComponent = { ...VIDEOS, links: [{ prop: 'href', url: 'https://videos.example.org', profile: false, offered: false, email: null }] };
    expect(confirm([SOCIAL, home], stored)).toEqual({ links: [at(SOCIAL), at(VIDEOS)] });
    // Unticking a shipping link drops it.
    expect(confirm([SOCIAL, VIDEOS], stored, { remove: [SOCIAL.links[0].url] })).toEqual({ links: [at(VIDEOS)] });
    // Ticked by hand, it is the administrator's choice: its host is kept.
    expect(confirm([SOCIAL, moved], stored, { add: [moved.links[0].url] })).toEqual({ links: [at(SOCIAL), at(VIDEOS)], hosts: ['partner-agency.example.net'] });
  });

  it('brings a profile link added after following unticked', () => {
    const stored = confirm([SOCIAL]);
    expect(ticked([SOCIAL, VIDEOS], stored)).toEqual([SOCIAL.links[0].url]);
    expect(shipped({ ...ORGANIZATION, links: { same_as: stored } }, [SOCIAL, VIDEOS]).same_as).toEqual([SOCIAL.links[0].url]);
  });

  it('keeps a link unticked in a component of its own unticked', () => {
    const once = confirm([SOCIAL, VIDEOS], undefined, { remove: [VIDEOS.links[0].url] });
    expect(ticked([SOCIAL, VIDEOS], once)).toEqual([SOCIAL.links[0].url]);
    // Follow again, ticks untouched: still only the first.
    const again = confirm([SOCIAL, VIDEOS], once);
    expect(again).toEqual({ links: [at(SOCIAL)] });
    expect(ticked([SOCIAL, VIDEOS], again)).toEqual([SOCIAL.links[0].url]);
  });

  it('gives one tick to a profile the header and the footer both link, and follows both copies', () => {
    const header = button('11111111-0000-4000-8000-000000000001', 'http://www.social.example.com/halla/');
    const choices = profileChoices([header, SOCIAL]);
    expect(choices).toHaveLength(1);
    expect(choices[0]).toMatchObject({ url: header.links[0].url, source: 'region', ticked: true });
    const both = confirm([header, SOCIAL]);
    expect(both).toEqual({ links: [at(header), at(SOCIAL)] });
    // Either copy removed, it still ships.
    expect(shipped({ ...ORGANIZATION, same_as: [], links: { same_as: both } }, [SOCIAL]).same_as).toEqual([SOCIAL.links[0].url]);
    expect(shipped({ ...ORGANIZATION, same_as: [], links: { same_as: both } }, [header]).same_as).toEqual([header.links[0].url]);
    // Both copies read: one address ships, the first copy's.
    expect(shipped({ ...ORGANIZATION, same_as: [], links: { same_as: both } }, [header, SOCIAL]).same_as).toEqual([header.links[0].url]);
    // A copy on the home page joins the region's tick, which stays "on every page".
    expect(profileChoices([button('22222222-0000-4000-8000-000000000002', SOCIAL.links[0].url, 'front_page'), SOCIAL])[0]).toMatchObject({ source: 'region' });
    // A path in other capitals is another profile: its own tick, and it ships.
    const other = button('77777777-0000-4000-8000-000000000007', 'https://social.example.com/HALLA');
    expect(profileChoices([SOCIAL, other])).toHaveLength(2);
    expect(shipped({ ...ORGANIZATION, same_as: [], links: { same_as: confirm([SOCIAL, other]) } }, [SOCIAL, other]).same_as).toEqual([SOCIAL.links[0].url, other.links[0].url]);
  });

  it('drops links of components that are gone', () => {
    const stored = confirm([SOCIAL, VIDEOS]);
    // Replaced by new buttons with the same links: only the new ones.
    const social = button('33333333-0000-4000-8000-000000000003', SOCIAL.links[0].url);
    const videos = button('44444444-0000-4000-8000-000000000004', VIDEOS.links[0].url);
    expect(ticked([social, videos], stored)).toEqual([]);
    expect(confirm([social, videos], stored, { add: [social.links[0].url, videos.links[0].url] })).toEqual({ links: [at(social), at(videos)] });
  });

  it('never counts a network home page as a profile', () => {
    // The server never offers a network's own home page.
    const roots: PublisherComponent = {
      ...FOOTER,
      links: [{ prop: 'network', url: 'https://social.example.com', profile: false, offered: false, email: null }, ...FOOTER.links],
    };
    expect(ticked([roots])).toEqual(['https://social.example.com/studio']);
    expect(followProfiles([roots], [comparable('https://social.example.com'), comparable('https://social.example.com/studio')])).toEqual({ links: [at(FOOTER, 'first')] });
    expect(shipped({ ...ORGANIZATION, links: { same_as: { links: [at(FOOTER, 'network')], hosts: ['social.example.com'] } } }, [roots]).same_as).toEqual([]);
    expect(profileDrift({ ...ORGANIZATION, same_as: ['https://social.example.com/studio'] }, [roots])).toBeNull();
  });
});

describe("the site's profile links", () => {
  const urls = (found: ReturnType<typeof profileDrift>) => found?.map((one) => one.url) ?? null;

  it("are the page regions' profile links, each once, never a partner's", () => {
    const footer: PublisherComponent = { ...FOOTER, source: 'region', links: [...FOOTER.links, { prop: 'second', url: 'https://videos.example.org/studio', profile: true, offered: true, email: null }] };
    expect(siteProfiles([footer]).map((one) => one.url)).toEqual(['https://social.example.com/studio', 'https://videos.example.org/studio']);
    expect(siteProfiles([SOCIAL, VIDEOS, PARTNER, button('55555555-0000-4000-8000-000000000005', 'https://www.social.example.com/halla/')]).map((one) => one.url)).toEqual([
      SOCIAL.links[0].url,
      VIDEOS.links[0].url,
    ]);
  });

  it("leave out a video on the home page while the regions have profiles, else are the home page's", () => {
    const video = button('66666666-0000-4000-8000-000000000006', 'https://videos.example.org/watch/roasting', 'front_page');
    expect(siteProfiles([video, SOCIAL, VIDEOS]).map((one) => one.url)).toEqual([SOCIAL.links[0].url, VIDEOS.links[0].url]);
    expect(urls(profileDrift({ ...ORGANIZATION, same_as: [SOCIAL.links[0].url, VIDEOS.links[0].url] }, [video, SOCIAL, VIDEOS]))).toBeNull();
    // Offered all the same, unticked, on the home page.
    expect(profileChoices([video, SOCIAL, VIDEOS]).map((one) => [one.source, one.ticked])).toEqual([
      ['front_page', false],
      ['region', true],
      ['region', true],
    ]);
    // No region has one: the front page's.
    expect(siteProfiles([video, PARTNER])).toEqual([{ key: 'videos.example.org/watch/roasting', url: video.links[0].url, source: 'front_page' }]);
  });

  it('are missing from typed profiles only when no typed one is the same address', () => {
    const typed = (same_as: string[]) => urls(profileDrift({ ...ORGANIZATION, same_as }, [SOCIAL, VIDEOS, PARTNER]));
    expect(typed([])).toEqual([SOCIAL.links[0].url, VIDEOS.links[0].url]);
    expect(typed(['https://social.example.com/halla'])).toEqual([VIDEOS.links[0].url]);
    // The same profile written with http://www. and a trailing slash.
    expect(typed(['http://www.social.example.com/halla/', 'HTTPS://Videos.Example.org/halla'])).toBeNull();
    // A path in other capitals is another handle on some networks.
    expect(typed(['https://social.example.com/Halla', VIDEOS.links[0].url])).toEqual([SOCIAL.links[0].url]);
    expect(comparable(' HTTP://WWW.Social.Example.com/Halla/?a=B ')).toBe('social.example.com/Halla/?a=B');
    expect(comparable('https://www.social.example.com')).toBe('social.example.com');
    // A typed profile the site does not link is fine.
    expect(typed([SOCIAL.links[0].url, VIDEOS.links[0].url, 'https://knowledge.example.org/wiki/Halla'])).toBeNull();
    // Following, nothing is compared.
    expect(profileDrift({ ...ORGANIZATION, same_as: [], links: { same_as: { links: [] } } }, [SOCIAL])).toBeNull();
  });

  it('are named by where they are', () => {
    expect(placeWords(['region'])).toBe('Every page');
    expect(placeWords(['front_page', 'front_page'])).toBe('Your home page');
    expect(placeWords(['region', 'front_page'])).toBe('Your site');
    // The linked box's tag: where the followed links are.
    const link = (source: 'region' | 'front_page') => ({ source, uuid: '11111111-0000-4000-8000-000000000001', prop: 'href' });
    expect(followedSource({ links: [link('region'), link('region')] })).toBe('From links on every page');
    expect(followedSource({ links: [link('front_page')] })).toBe('From links on your home page');
    expect(followedSource({ links: [link('region'), link('front_page')] })).toBe('From links on your site');
    expect(followedSource(link('region'))).toBe('From a link on every page');
    expect(followedSource(link('front_page'))).toBe('From a link on your home page');
  });
});

describe('an address on one line', () => {
  it('reads the street, the city and the country', () => {
    expect(addressLine({ street: 'Mill Road 4', postal_code: '33100', locality: 'Tampere', region: '', country: 'FI' }, 'en')).toBe('Mill Road 4, Tampere, Finland');
    expect(addressLine(undefined, 'en')).toBe('');
  });
});

describe('the publisher verdicts', () => {
  it('gives Site name and Logo for an organization, no logo line for a person', () => {
    const lines = verdicts({});
    expect(Object.keys(lines)).toEqual(['organization-logo', 'site-name']);
    expect(lines['site-name'].verdict).toBe('ready');
    expect(lines['organization-logo'].verdict).toBe('ready');
    expect(verdicts({}, null)['organization-logo']).toMatchObject({ verdict: 'needs', missing: [{ path: 'logo' }] });
    expect(verdicts({}, { width: 64, height: 64 })['organization-logo'].verdict).toBe('needs');
    expect(Object.keys(verdicts({ kind: 'person' }))).toEqual(['site-name']);
    // A site in a folder has no site name of its own.
    expect(verdicts({}, null, 'https://www.example.com/shop/')['site-name']).toMatchObject({ verdict: 'not_fit', reason: 'subdirectory' });
  });

  it('gives Business details for a local business, which needs an address', () => {
    const address = { street: 'Mill Road 4', postal_code: '', locality: 'Tampere', region: '', country: 'FI' };
    // Without one it says so, as a missing logo does.
    expect(verdicts({ subtype: 'Store' })['business-details']).toMatchObject({ verdict: 'needs', missing: [{ path: 'address' }] });
    const store = verdicts({ subtype: 'Store', address });
    // In the order the home page's Schema lists them.
    expect(Object.keys(store)).toEqual(['organization-logo', 'business-details', 'site-name']);
    expect(store['business-details']).toMatchObject({ verdict: 'ready', helps: [{ path: 'telephone' }, { path: 'openingHoursSpecification' }] });
    // A store is an organization: its logo is judged.
    expect(store['organization-logo'].verdict).toBe('ready');
    expect(verdicts({ subtype: 'Store', address, telephone: '+1 555 0100', opening_hours: 'Mo-Fr 09:00-17:00' })['business-details']).toEqual({
      feature: 'business-details',
      node: 'https://www.example.com/#identity',
      verdict: 'ready',
    });
    expect(verdicts({ address })['business-details']).toBeUndefined();
  });

  it('lists the kinds of business, never the venue', () => {
    expect(businessKinds(REGISTRY)).toContain('Store');
    expect(businessKinds(REGISTRY)).not.toContain('EventVenue');
  });
});

describe('the legal name proposal', () => {
  it('is the copyright line, while none is set', () => {
    // Said by where the line is, never by its component's type.
    expect(legalProposal(ORGANIZATION, [FOOTER])).toEqual({ name: 'Humanify Example Ventures Inc.', where: 'your home page' });
    expect(legalProposal(ORGANIZATION, [FOOTER, { ...FOOTER, source: 'region', legal: 'Humanify Oy' }])).toEqual({ name: 'Humanify Oy', where: 'every page' });
    expect(legalProposal({ ...ORGANIZATION, legal_name: 'Humanify Oy' }, [FOOTER])).toBeNull();
    expect(legalProposal({ ...ORGANIZATION, kind: 'person' }, [FOOTER])).toBeNull();
  });
});
