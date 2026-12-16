/**
 * Who publishes the site, read back: the Site view's sentence and verdict
 * lines, the profiles and email the site links, and the legal name a
 * copyright line names (site-seo "The publisher reads back in one
 * sentence", "Site suggests profiles from the site's own links").
 *
 * Pure functions of the identity being edited and of what the server read
 * from the components that render with the front page (Publisher).
 */
import { itemVerdicts } from './features';
import { andList } from './model';
import type { Address, Identity, PublisherComponent, Registry, SearchFeatures, Verdict } from './types';

/** The kinds of local business a publisher may be: the kinds of place, without the venue. */
export const businessKinds = (registry: Registry): string[] =>
  (registry.LocalBusiness?.props?.find((prop) => prop.key === 'placeKind')?.options ?? []).filter((one) => one !== 'EventVenue');

/** Whether the publisher is a local business. */
export const isBusiness = (identity: Identity, registry: Registry): boolean =>
  identity.kind === 'organization' && businessKinds(registry).includes(identity.subtype ?? '');

/** An address with a street or a city, and a country: one that can be emitted. */
export const addressComplete = (address: Address | undefined): boolean =>
  !!address && address.country !== '' && (address.street !== '' || address.locality !== '');

/** A kind of business in words: "store", "café or coffee shop", "local business". */
export function kindName(registry: Registry, subtype: string): string {
  if (subtype === 'LocalBusiness') return 'local business';
  return registry.LocalBusiness?.props?.find((prop) => prop.key === 'placeKind')?.option_labels?.[subtype] ?? 'organization';
}

const article = (words: string) => `${/^[aeiou]/i.test(words) ? 'an' : 'a'} ${words}`;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** An address's host without "www.". */
export const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/**
 * The publisher in one sentence, who and where, from what its nodes carry:
 * "Humanify Studio, a store in Tampere, with profiles on two networks."
 * Contact details and hours are the fields' to say.
 */
export function publisherSentence(input: { name: string; identity: Identity; registry: Registry }): string {
  const { identity, registry } = input;
  const person = identity.kind === 'person';
  const business = isBusiness(identity, registry);
  let kind = person ? 'a person' : article(business ? kindName(registry, identity.subtype!) : 'organization');
  const address = identity.address;
  if (!person && addressComplete(address) && address!.locality) {
    kind += ` in ${address!.locality}`;
  }
  const networks = new Set(identity.same_as.map(hostOf)).size;
  const profiles = networks ? `, with ${networks === 1 ? 'a profile' : 'profiles'} on ${NUMBERS[networks] ?? networks} ${networks === 1 ? 'network' : 'networks'}` : '';
  return `${input.name}, ${kind}${profiles}.`;
}

/** An address on one line: "Mill Road 4, Tampere, Finland". */
export function addressLine(address: Address | undefined, ui: string): string {
  if (!address) return '';
  let country = address.country;
  try {
    country = (address.country && new Intl.DisplayNames([ui], { type: 'region' }).of(address.country)) || address.country;
  } catch {
    // An unknown code reads as itself.
  }
  return [address.street, address.locality, country].filter(Boolean).join(', ');
}

/**
 * The verdicts of the publisher's own features, as the home page earns them:
 * the site name always, the logo for an organization, business details for
 * a local business with an address.
 */
export function publisherVerdicts(input: {
  name: string;
  identity: Identity;
  registry: Registry;
  rules: SearchFeatures;
  home: string;
  logo: { width: number; height: number } | null;
}): Verdict[] {
  const { identity, rules } = input;
  const person = identity.kind === 'person';
  const business = isBusiness(identity, input.registry);
  const address = identity.address;
  const identityNode: Record<string, unknown> = {
    '@type': person ? 'Person' : business ? identity.subtype : 'Organization',
    '@id': `${input.home}#identity`,
    name: input.name,
    url: input.home,
    ...(input.logo && { [person ? 'image' : 'logo']: { '@type': 'ImageObject', width: input.logo.width || undefined, height: input.logo.height || undefined } }),
    ...(!person && addressComplete(address) && { address: { '@type': 'PostalAddress', addressCountry: address!.country } }),
    ...(!person && identity.telephone && { telephone: identity.telephone }),
    ...(business && identity.opening_hours && { openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification' }] }),
  };
  const website = { '@type': 'WebSite', '@id': `${input.home}#website`, name: identity.site_name || input.name, url: input.home };
  const graph = [identityNode, website];
  // Site names are shown for a whole domain or subdomain only.
  const inFolder = !/^[a-z]+:\/\/[^/]+\/?$/i.test(input.home);
  const siteName = itemVerdicts(website, graph, rules, false, 'website').map((verdict) => {
    const folder = rules.features[verdict.feature!]?.not_for?.find((one) => one.id === 'subdirectory');
    return inFolder && folder ? { feature: verdict.feature, node: verdict.node, verdict: 'not_fit' as const, reason: folder.id } : verdict;
  });
  // A local business without an address: "Business details · Needs an
  // address", as a logo that is missing reads. In the order the home page's
  // Schema stage lists them, which follows the graph: the identity first.
  return [...itemVerdicts(identityNode, graph, rules, false, 'identity'), ...siteName];
}

/** An address as Site shows it: no scheme, no "www.", no trailing slash. */
export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/**
 * An address as profiles are compared: without its scheme, a leading "www."
 * or a trailing slash, its host in lower case. The path stays as written:
 * some networks tell handles apart by case.
 */
export const comparable = (url: string) => {
  const bare = url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const cut = bare.search(/[/?#]|$/);
  return (bare.slice(0, cut).toLowerCase().replace(/^www\./, '') + bare.slice(cut)).replace(/\/+$/, '');
};

/** Where links are, in words: "Every page" for a page region or variant, else "Your home page". */
const placeWords = (source: PublisherComponent['source']) => (source === 'region' ? 'Every page' : 'Your home page');

/** A profile or an email the site links, and where. */
interface SiteLink {
  url: string;
  source: PublisherComponent['source'];
}

/** What the site links, in words: "Every page links a.example/x and b.example/y". */
export const linksSentence = (found: SiteLink[]) => `${placeWords(found[0].source)} links ${andList(found.map((one) => shortUrl(one.url)))}`;

/**
 * The profiles the site links: the profile pages in the page regions (the
 * header and footer, in practice), or the front page's while no region has
 * one, so a video on the home page is never one. Each address once, the
 * first copy's.
 */
export function siteProfiles(components: PublisherComponent[]): SiteLink[] {
  const of = (source: PublisherComponent['source']) =>
    components.filter((one) => one.source === source).flatMap((one) => one.links.filter((link) => link.profile).map((link) => ({ url: link.url, source })));
  const found = of('region').length ? of('region') : of('front_page');
  return found.filter((one, at) => found.findIndex((other) => comparable(other.url) === comparable(one.url)) === at);
}

/**
 * The email the site links: the first mailto: address in the page regions,
 * else on the front page, wherever the profiles are. `url` is the address.
 */
export function siteEmail(components: PublisherComponent[]): SiteLink | null {
  const of = (source: PublisherComponent['source']) =>
    components.filter((one) => one.source === source).flatMap((one) => one.links.flatMap((link) => (link.email ? [{ url: link.email, source }] : [])))[0];
  return of('region') ?? of('front_page') ?? null;
}

/** A list of profiles while Profiles hold it (at most ten), else null. */
export const usable = <T>(list: T[]): T[] | null => (list.length <= 10 ? list : null);

/**
 * What Site offers for empty Profiles, in the field's note and the identity
 * row: "Every page links a.example/x and b.example/y." with "Use these
 * profiles" ("Use this profile" for one) and the addresses, or, past the ten
 * Profiles hold, "Profiles hold at most ten." and no fix. Null while the
 * site links no profile.
 */
export function profilesOffer(components: PublisherComponent[]): { sentence: string; fix: { label: string; value: string[] } | null } | null {
  const found = siteProfiles(components);
  if (!found.length) return null;
  const use = usable(found);
  return use
    ? { sentence: `${linksSentence(found)}.`, fix: { label: use.length === 1 ? 'Use this profile' : 'Use these profiles', value: use.map((one) => one.url) } }
    : { sentence: `${linksSentence(found)}. Profiles hold at most ten.`, fix: null };
}

/** An address's host, as profiles are compared. */
const hostKey = (url: string) => comparable(url).split(/[/?#]/)[0];

/**
 * How the typed profiles differ from the site's, while Profiles hold one;
 * else null. `missing`: the site's that no typed one matches. `unlinked`:
 * typed ones on a host the site links a profile on, at an address it
 * doesn't (a changed handle); typed ones on other hosts (a knowledge base
 * entry) never are. `fixed`: the typed ones in order, each unlinked one
 * replaced by a missing one on its host (the changed handle in its place),
 * then the other missing ones; null past the ten Profiles hold.
 */
export function profilesDiffer(typed: string[], components: PublisherComponent[]): { missing: SiteLink[]; unlinked: string[]; fixed: string[] | null } | null {
  const site = siteProfiles(components);
  const keys = new Set(site.map((one) => comparable(one.url)));
  const hosts = new Set(site.map((one) => hostKey(one.url)));
  const have = new Set(typed.map(comparable));
  const missing = site.filter((one) => !have.has(comparable(one.url)));
  const unlinked = typed.filter((url) => hosts.has(hostKey(url)) && !keys.has(comparable(url)));
  if (!typed.length || (!missing.length && !unlinked.length)) return null;
  const left = missing.map((one) => one.url);
  const fixed = typed.flatMap((url) => {
    if (!unlinked.includes(url)) return [url];
    const at = left.findIndex((one) => hostKey(one) === hostKey(url));
    return at < 0 ? [] : left.splice(at, 1);
  });
  return { missing, unlinked, fixed: usable([...fixed, ...left]) };
}

/** The legal name a copyright line names, while the identity has none, and where the line is: "every page". */
export function legalProposal(identity: Identity, components: PublisherComponent[]): { name: string; where: string } | null {
  if (identity.kind === 'person' || (identity.legal_name ?? '') !== '') return null;
  const found = [...components].reverse().find((one) => one.legal);
  return found ? { name: found.legal!, where: placeWords(found.source).toLowerCase() } : null;
}
