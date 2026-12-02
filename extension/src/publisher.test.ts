import { describe, expect, it } from 'vitest';

import { REGISTRY, RULES } from './data.test-helper';
import { addressLine, businessKinds, followProfiles, legalProposal, profileDrift, publisherSentence, publisherVerdicts, shipped, tickedProps } from './publisher';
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
    const linked = { links: { same_as: followProfiles(FOOTER, ['first', 'partner']), email: { source: 'front_page' as const, uuid: FOOTER.uuid, prop: 'email' } } };
    // The partner was ticked by hand: its host is kept with the ticks.
    expect(linked.links.same_as).toEqual({ source: 'front_page', uuid: FOOTER.uuid, props: ['first', 'partner'], hosts: ['partner-agency.example.net'] });
    expect(shipped({ ...ORGANIZATION, ...linked }, [FOOTER])).toEqual({
      same_as: ['https://social.example.com/studio', 'https://partner-agency.example.net/'],
      email: 'studio@example.com',
    });
    // A component that is gone gives nothing.
    expect(shipped({ ...ORGANIZATION, ...linked }, [])).toEqual({ same_as: [], email: '' });
  });

  it('drops a ticked link that moved to another site (design D2)', () => {
    const profiles = { links: { same_as: followProfiles(FOOTER, ['first']) } };
    expect(profiles.links.same_as).toEqual({ source: 'front_page', uuid: FOOTER.uuid, props: ['first'] });
    const moved: PublisherComponent = { ...FOOTER, links: [{ prop: 'first', url: 'https://partner-agency.example.net/', profile: false, offered: true, email: null }, ...FOOTER.links.slice(1)] };
    expect(shipped({ ...ORGANIZATION, ...profiles }, [moved]).same_as).toEqual([]);
    expect(sentence(profiles, [moved])).toBe('Humanify Studio, an organization.');
  });
});

describe('the follow menu', () => {
  it('ticks profile pages, else the stored ticks, and only links offered now', () => {
    expect(tickedProps(FOOTER, undefined)).toEqual(['first']);
    expect(tickedProps(FOOTER, { source: 'front_page', uuid: FOOTER.uuid, props: ['first', 'partner'], hosts: ['partner-agency.example.net'] })).toEqual(['first', 'partner']);
    // A ticked prop that became an email link is not counted.
    expect(tickedProps(FOOTER, { source: 'front_page', uuid: FOOTER.uuid, props: ['first', 'email'] })).toEqual(['first']);
    expect(tickedProps(FOOTER, undefined, ['partner', 'email'])).toEqual(['partner']);
    // Another component's ticks are not this one's.
    expect(tickedProps(FOOTER, { source: 'region', uuid: FOOTER.uuid, props: ['partner'] })).toEqual(['first']);
  });

  it('shows a moved link unticked, and confirming the menu never adds its host (design D2)', () => {
    // Profiles follows two profile links; an editor points the second at a
    // partner's page.
    const stored = { source: 'front_page' as const, uuid: FOOTER.uuid, props: ['first', 'second'] };
    const moved: PublisherComponent = {
      ...FOOTER,
      links: [FOOTER.links[0], { prop: 'second', url: 'https://partner-agency.example.net/work/humanify', profile: false, offered: true, email: null }],
    };
    expect(tickedProps(moved, stored)).toEqual(['first']);
    // Pressing Follow without touching a tick: the partner stays out, and
    // the moved link stays followed, unticked.
    const confirmed = followProfiles(moved, tickedProps(moved, stored), stored);
    expect(confirmed).toEqual({ source: 'front_page', uuid: FOOTER.uuid, props: ['first', 'second'] });
    expect(shipped({ ...ORGANIZATION, links: { same_as: confirmed } }, [moved]).same_as).toEqual(['https://social.example.com/studio']);
    // Pointed back at a profile, it ships again.
    const back: PublisherComponent = { ...moved, links: [FOOTER.links[0], { prop: 'second', url: 'https://social.example.com/studio-two', profile: true, offered: true, email: null }] };
    expect(shipped({ ...ORGANIZATION, links: { same_as: confirmed } }, [back]).same_as).toEqual(['https://social.example.com/studio', 'https://social.example.com/studio-two']);
    // A link not offered now (a network's home page) is kept the same way.
    const home: PublisherComponent = { ...moved, links: [FOOTER.links[0], { prop: 'second', url: 'https://social.example.com', profile: false, offered: false, email: null }] };
    expect(followProfiles(home, tickedProps(home, stored), stored).props).toEqual(['first', 'second']);
    // Unticking a shipping link drops it.
    expect(followProfiles(FOOTER, [], { source: 'front_page', uuid: FOOTER.uuid, props: ['first'] }).props).toEqual([]);
    // Ticked by hand, it is the administrator's choice: its host is kept.
    expect(followProfiles(moved, ['first', 'second']).hosts).toEqual(['partner-agency.example.net']);
  });

  it('never counts a network home page as a profile', () => {
    // The server never offers a network's own home page.
    const roots: PublisherComponent = {
      ...FOOTER,
      links: [{ prop: 'network', url: 'https://social.example.com', profile: false, offered: false, email: null }, ...FOOTER.links],
    };
    expect(tickedProps(roots, undefined)).toEqual(['first']);
    expect(tickedProps(roots, undefined, ['network', 'first'])).toEqual(['first']);
    expect(shipped({ ...ORGANIZATION, links: { same_as: { source: 'front_page', uuid: FOOTER.uuid, props: ['network'], hosts: ['social.example.com'] } } }, [roots]).same_as).toEqual([]);
    expect(profileDrift({ ...ORGANIZATION, same_as: ['https://social.example.com/studio'] }, [roots])).toBeNull();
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
    expect(legalProposal(ORGANIZATION, [FOOTER])).toEqual({ name: 'Humanify Example Ventures Inc.', where: 'Footer' });
    expect(legalProposal({ ...ORGANIZATION, legal_name: 'Humanify Oy' }, [FOOTER])).toBeNull();
    expect(legalProposal({ ...ORGANIZATION, kind: 'person' }, [FOOTER])).toBeNull();
  });
});
