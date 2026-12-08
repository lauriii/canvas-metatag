/**
 * Who publishes the site, read back: the Site view's sentence and verdict
 * lines, the site's profile links and the legal name a copyright line names
 * (site-seo "The publisher reads back in one sentence").
 *
 * Pure functions of the identity being edited and of what the server read
 * from the components that render with the front page (Publisher).
 */
import { itemVerdicts } from './features';
import type { Address, FollowedLink, Identity, IdentityLinks, PublisherComponent, Registry, SearchFeatures, Verdict } from './types';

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

/** The link a followed one names, as the server reads it now. */
const linkOf = (components: PublisherComponent[], link: FollowedLink) =>
  components.find((one) => one.source === link.source && one.uuid === link.uuid)?.links.find((one) => one.prop === link.prop);

/**
 * Whether a ticked link is still one of the publisher's profiles: a page on
 * a profile host, or a link on a host ticked by hand (Publisher::ships()).
 */
const ships = (link: PublisherComponent['links'][number], hosts: string[]) => {
  try {
    return link.profile || hosts.includes(new URL(link.url).hostname.toLowerCase());
  } catch {
    return false;
  }
};

/**
 * The profiles and email as they ship: typed, or what the followed links
 * give now. A followed link that is gone, or moved off its host, gives
 * nothing.
 */
export function shipped(identity: Identity, components: PublisherComponent[]): { same_as: string[]; email: string } {
  const links = identity.links ?? {};
  let sameAs = identity.same_as;
  let email = identity.email ?? '';
  if (links.same_as) {
    const hosts = links.same_as.hosts ?? [];
    const urls = links.same_as.links.flatMap((followed) => {
      const link = linkOf(components, followed);
      return link?.offered && ships(link, hosts) ? [link.url] : [];
    });
    // One address per profile, as the menu ticks them: the first copy's.
    sameAs = urls.filter((url, at) => urls.findIndex((other) => comparable(other) === comparable(url)) === at);
  }
  if (links.email) {
    email = linkOf(components, links.email)?.email ?? '';
  }
  return { same_as: [...new Set(sameAs)], email };
}

/**
 * An address as profiles are compared: without its scheme, a leading "www."
 * or a trailing slash, its host in lower case. The path stays as written:
 * some networks tell handles apart by case (Publisher::compute() alike).
 */
export const comparable = (url: string) => {
  const bare = url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const cut = bare.search(/[/?#]|$/);
  return (bare.slice(0, cut).toLowerCase().replace(/^www\./, '') + bare.slice(cut)).replace(/\/+$/, '');
};

/** Where links are, in words: "Every page", "Your home page", or "Your site" for both. */
export function placeWords(sources: PublisherComponent['source'][]): string {
  const found = new Set(sources);
  return found.size !== 1 ? 'Your site' : found.has('region') ? 'Every page' : 'Your home page';
}

/** Where a followed value's links are: "From links on every page". */
export const followedSource = (link: NonNullable<IdentityLinks['same_as'] | IdentityLinks['email']>) =>
  'links' in link ? `From links on ${placeWords(link.links.map((one) => one.source)).toLowerCase()}` : `From a link on ${placeWords([link.source]).toLowerCase()}`;

/**
 * The site's profile links: the profile pages in the page regions (the
 * header and footer, in practice), or the front page's while no region has
 * one. A video on the home page is never one. Each address once.
 */
export function siteProfiles(components: PublisherComponent[]): { key: string; url: string; source: PublisherComponent['source'] }[] {
  const of = (source: PublisherComponent['source']) =>
    components.filter((one) => one.source === source).flatMap((one) => one.links.filter((link) => link.profile).map((link) => ({ key: comparable(link.url), url: link.url, source })));
  const found = of('region').length ? of('region') : of('front_page');
  return found.filter((one, at) => found.findIndex((other) => other.key === one.key) === at);
}

/** One tick of the follow menu: a profile address, and every copy of it. */
export interface ProfileChoice {
  key: string;
  /** The first copy's address. */
  url: string;
  /** "region" when any copy is in a page region. */
  source: PublisherComponent['source'];
  copies: (FollowedLink & { url: string; profile: boolean })[];
  ticked: boolean;
}

const idOf = (link: FollowedLink) => `${link.source}:${link.uuid}:${link.prop}`;

/**
 * The follow menu's ticks: one per address among the offered links, in the
 * order the server lists them. While Profiles follow nothing, the site's
 * profile links come ticked; once they do, only an address with a followed
 * copy that still ships, so a link unticked on purpose stays unticked.
 */
export function profileChoices(components: PublisherComponent[], current?: IdentityLinks['same_as']): ProfileChoice[] {
  const site = new Set(siteProfiles(components).map((one) => one.key));
  const stored = new Set((current?.links ?? []).map(idOf));
  const choices = new Map<string, ProfileChoice>();
  for (const component of components) {
    for (const link of component.links.filter((one) => one.offered)) {
      const key = comparable(link.url);
      const choice = choices.get(key) ?? { key, url: link.url, source: component.source, copies: [], ticked: !current && site.has(key) };
      const copy = { source: component.source, uuid: component.uuid, prop: link.prop, url: link.url, profile: link.profile };
      choice.copies.push(copy);
      choice.source = choice.source === 'region' ? 'region' : component.source;
      choice.ticked ||= !!current && stored.has(idOf(copy)) && ships(link, current.hosts ?? []);
      choices.set(key, choice);
    }
  }
  return [...choices.values()];
}

/**
 * Profiles that follow the ticked addresses: every copy of each, with the
 * hosts of those off the profile list (so a partner's link that later takes
 * a ticked prop never ships). A followed link the menu did not show ticked
 * (it moved off a profile, or is not offered now) stays followed while its
 * component is read: it ships again once it points at a profile again. Only
 * unticking a shipping one drops it, and links of components that are gone
 * are dropped. With no component read (an unpublished front page) the menu
 * offers only Unlink, so the stored links stay until then.
 */
export function followProfiles(components: PublisherComponent[], ticked: string[], current?: IdentityLinks['same_as']): NonNullable<IdentityLinks['same_as']> {
  const choices = profileChoices(components, current);
  const chosen = choices.filter((one) => ticked.includes(one.key));
  const shown = new Set(choices.filter((one) => one.ticked).flatMap((one) => one.copies.map(idOf)));
  const kept = (current?.links ?? []).filter(
    (link) => !shown.has(idOf(link)) && components.some((one) => one.source === link.source && one.uuid === link.uuid),
  );
  const links = new Map([...chosen.flatMap((one) => one.copies.map(({ source, uuid, prop }) => ({ source, uuid, prop }))), ...kept].map((link) => [idOf(link), link]));
  const hosts = [...new Set(chosen.flatMap((one) => one.copies.filter((copy) => !copy.profile).map((copy) => new URL(copy.url).hostname.toLowerCase())))];
  return { links: [...links.values()], ...(hosts.length ? { hosts } : {}) };
}

/** Profiles that follow the site's profile links, every copy of each. */
export const followSiteProfiles = (components: PublisherComponent[]) =>
  followProfiles(
    components,
    siteProfiles(components).map((one) => one.key),
  );

/**
 * The publisher in one sentence, who and where, from what its nodes carry:
 * "Humanify Studio, a store in Tampere, with profiles on two networks."
 * Contact details and hours are the fields' to say.
 */
export function publisherSentence(input: { name: string; identity: Identity; registry: Registry; components: PublisherComponent[] }): string {
  const { identity, registry } = input;
  const person = identity.kind === 'person';
  const business = isBusiness(identity, registry);
  let kind = person ? 'a person' : article(business ? kindName(registry, identity.subtype!) : 'organization');
  const address = identity.address;
  if (!person && addressComplete(address) && address!.locality) {
    kind += ` in ${address!.locality}`;
  }
  const networks = new Set(shipped(identity, input.components).same_as.map(hostOf)).size;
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

/**
 * The site's profile links the typed profiles miss, or null: none is
 * missing, or Profiles follow links. A typed profile the site does not link
 * is fine.
 */
export function profileDrift(identity: Identity, components: PublisherComponent[]): ReturnType<typeof siteProfiles> | null {
  if (identity.links?.same_as) return null;
  const typed = new Set(identity.same_as.map(comparable));
  const missing = siteProfiles(components).filter((one) => !typed.has(one.key));
  return missing.length ? missing : null;
}

/** The legal name a copyright line names, while the identity has none, and where the line is. */
export function legalProposal(identity: Identity, components: PublisherComponent[]): { name: string; where: string } | null {
  if (identity.kind === 'person' || (identity.legal_name ?? '') !== '') return null;
  const found = [...components].reverse().find((one) => one.legal);
  return found ? { name: found.legal!, where: placeWords([found.source]).toLowerCase() } : null;
}
