import { describe, expect, it } from 'vitest';

import { REGISTRY, RULES } from './data.test-helper';
import { addressLine, businessKinds, comparable, legalProposal, linksSentence, profilesDiffer, profilesOffer, publisherSentence, publisherVerdicts, siteEmail, siteProfiles, usable } from './publisher';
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

/** A profile page the server read. */
const profile = (url: string) => ({ url, profile: true, email: null });

/** A mailto: link the server read. */
const mail = (address: string) => ({ url: `mailto:${address}`, profile: false, email: address });

/** A component that renders with the front page: in a page region, or on the front page. */
const component = (source: PublisherComponent['source'], links: PublisherComponent['links'], legal: string | null = null): PublisherComponent => ({ source, links, legal });

const FOOTER = component('front_page', [profile('https://social.example.com/studio'), mail('studio@example.com')], 'Humanify Example Ventures Inc.');

const sentence = (identity: Partial<Identity>) => publisherSentence({ name: 'Humanify Studio', identity: { ...ORGANIZATION, ...identity }, registry: REGISTRY });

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

  it('counts the networks of the typed profiles only', () => {
    // Two addresses on one network are one network; what the site links
    // counts for nothing until it is typed.
    expect(sentence({ same_as: ['https://social.example.com/studio', 'https://www.social.example.com/humanify'] })).toBe('Humanify Studio, an organization, with a profile on one network.');
  });
});

describe('what the site links (site-seo "Site suggests profiles from the site\'s own links")', () => {
  it('compares addresses without scheme, www., a trailing slash or host capitals, the path as written', () => {
    expect(comparable('http://WWW.Social.Example.com/Example/')).toBe(comparable('https://social.example.com/Example'));
    expect(comparable('https://social.example.com/example')).not.toBe(comparable('https://social.example.com/Example'));
  });

  it('lists the profiles of every component in a region: a footer of two buttons', () => {
    const buttons = [component('region', [profile('https://social.example.com/humanify')]), component('region', [profile('https://videos.example.org/humanify')])];
    const found = siteProfiles(buttons);
    expect(found).toEqual([
      { url: 'https://social.example.com/humanify', source: 'region' },
      { url: 'https://videos.example.org/humanify', source: 'region' },
    ]);
    expect(`${linksSentence(found)}.`).toBe('Every page links social.example.com/humanify and videos.example.org/humanify.');
  });

  it("takes the regions' over the home page's: a video on the home page is no profile", () => {
    const video = component('front_page', [profile('https://videos.example.org/watch?v=launch')]);
    expect(siteProfiles([video, component('region', [profile('https://social.example.com/humanify')])]).map((one) => one.url)).toEqual(['https://social.example.com/humanify']);
    // With none in a region, the home page's, said to be there.
    expect(linksSentence(siteProfiles([FOOTER]))).toBe('Your home page links social.example.com/studio');
  });

  it('lists one address written two ways once, the first copy kept; a path in other capitals is another', () => {
    const header = component('region', [profile('https://social.example.com/Example')]);
    const footer = component('region', [profile('http://WWW.social.example.com/Example/'), profile('https://social.example.com/example')]);
    expect(siteProfiles([header, footer]).map((one) => one.url)).toEqual(['https://social.example.com/Example', 'https://social.example.com/example']);
  });

  it('never lists a partner, a network home page or an email as a profile', () => {
    // The server marks only profile pages; anything else it reads is mailto:.
    const footer = component('region', [profile('https://social.example.com/humanify'), { url: 'https://partner-agency.example.net/', profile: false, email: null }, mail('hello@example.com')]);
    expect(siteProfiles([footer]).map((one) => one.url)).toEqual(['https://social.example.com/humanify']);
  });

  it('suggests the email on its own terms: regions first, else the home page, wherever the profiles are', () => {
    const footer = component('region', [profile('https://social.example.com/humanify'), profile('https://videos.example.org/humanify')]);
    const home = component('front_page', [mail('hello@example.com')]);
    expect(siteEmail([home, footer])).toEqual({ url: 'hello@example.com', source: 'front_page' });
    expect(`${linksSentence([siteEmail([home, footer])!])}.`).toBe('Your home page links hello@example.com.');
    // An email and no profile anywhere: the email alone.
    const alone = [component('region', [mail('hello@example.com')]), component('front_page', [mail('home@example.com')])];
    expect(siteProfiles(alone)).toEqual([]);
    expect(siteEmail(alone)).toEqual({ url: 'hello@example.com', source: 'region' });
    expect(siteEmail([])).toBeNull();
  });

  it('offers at most ten: Profiles hold ten', () => {
    const eleven = Array.from({ length: 11 }, (_, at) => `https://social${at}.example.com/humanify`);
    const found = siteProfiles([component('region', eleven.map(profile))]);
    expect(found).toHaveLength(11);
    expect(usable(found)).toBeNull();
    expect(usable(found.slice(1))).toHaveLength(10);
  });

  it('says what empty Profiles offer: "Use these profiles", "Use this profile", or past ten no button', () => {
    const two = [component('region', [profile('https://social.example.com/humanify')]), component('region', [profile('https://www.videos.example.org/humanify/')])];
    expect(profilesOffer(two)).toEqual({
      sentence: 'Every page links social.example.com/humanify and videos.example.org/humanify.',
      fix: { label: 'Use these profiles', value: ['https://social.example.com/humanify', 'https://www.videos.example.org/humanify/'] },
    });
    expect(profilesOffer(two.slice(0, 1))).toEqual({
      sentence: 'Every page links social.example.com/humanify.',
      fix: { label: 'Use this profile', value: ['https://social.example.com/humanify'] },
    });
    const eleven = profilesOffer([component('region', Array.from({ length: 11 }, (_, at) => profile(`https://social${at}.example.com/humanify`)))]);
    expect(eleven?.sentence).toMatch(/^Every page links social0\.example\.com\/humanify, .* and social10\.example\.com\/humanify\. Profiles hold at most ten\.$/);
    expect(eleven?.fix).toBeNull();
    expect(profilesOffer([component('region', [mail('hello@example.com')])])).toBeNull();
  });
});

describe('typed profiles that differ from the site\'s (seo-checks "Profiles that differ from the site\'s links are reported")', () => {
  const footer = component('region', [profile('https://social.example.com/example'), profile('https://videos.example.org/example')]);

  it('names the profile Profiles miss, and adds it after the typed ones', () => {
    expect(profilesDiffer(['https://social.example.com/example'], [footer])).toEqual({
      missing: [{ url: 'https://videos.example.org/example', source: 'region' }],
      unlinked: [],
      fixed: ['https://social.example.com/example', 'https://videos.example.org/example'],
    });
  });

  it('reports a changed handle as missing and unlinked, and replaces it in its place', () => {
    const changed = component('region', [profile('https://social.example.com/@new'), profile('https://videos.example.org/example')]);
    expect(profilesDiffer(['https://social.example.com/@old', 'https://kb.example.org/wiki/Example'], [changed])).toEqual({
      missing: [
        { url: 'https://social.example.com/@new', source: 'region' },
        { url: 'https://videos.example.org/example', source: 'region' },
      ],
      unlinked: ['https://social.example.com/@old'],
      // The new handle where the old one was; a profile with no such place last.
      fixed: ['https://social.example.com/@new', 'https://kb.example.org/wiki/Example', 'https://videos.example.org/example'],
    });
    // The new handle typed already: the old one only goes.
    expect(profilesDiffer(['https://social.example.com/@old', 'https://social.example.com/@new', 'https://videos.example.org/example'], [changed])?.fixed).toEqual([
      'https://social.example.com/@new',
      'https://videos.example.org/example',
    ]);
  });

  it('never reports a knowledge base entry, the same profile written differently, or nothing typed', () => {
    expect(profilesDiffer(['https://kb.example.org/wiki/Example', 'https://social.example.com/example', 'https://videos.example.org/example'], [footer])).toBeNull();
    expect(profilesDiffer(['http://WWW.social.example.com/example/', 'https://videos.example.org/example'], [footer])).toBeNull();
    // A path in other capitals is another profile.
    expect(profilesDiffer(['https://social.example.com/Example', 'https://videos.example.org/example'], [footer])?.unlinked).toEqual(['https://social.example.com/Example']);
    expect(profilesDiffer([], [footer])).toBeNull();
  });

  it('offers no fix past the ten Profiles hold', () => {
    const nine = Array.from({ length: 9 }, (_, at) => `https://kb${at}.example.org/wiki/Example`);
    expect(profilesDiffer(nine, [footer])).toMatchObject({ missing: [{}, {}], fixed: null });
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
    // Where the line is, never its component's type.
    expect(legalProposal(ORGANIZATION, [FOOTER])).toEqual({ name: 'Humanify Example Ventures Inc.', where: 'your home page' });
    expect(legalProposal(ORGANIZATION, [{ ...FOOTER, source: 'region' }])).toEqual({ name: 'Humanify Example Ventures Inc.', where: 'every page' });
    expect(legalProposal({ ...ORGANIZATION, legal_name: 'Humanify Oy' }, [FOOTER])).toBeNull();
    expect(legalProposal({ ...ORGANIZATION, kind: 'person' }, [FOOTER])).toBeNull();
  });
});
