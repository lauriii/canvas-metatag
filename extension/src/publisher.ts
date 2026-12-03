/**
 * Who publishes the site, read back: the Site view's sentence and verdict
 * lines, the footer's profiles and the legal name a copyright line names
 * (site-seo "The publisher reads back in one sentence").
 *
 * Pure functions of the identity being edited and of what the server read
 * from the components that render with the front page (Publisher).
 */
import { itemVerdicts } from './features';
import type { Address, Identity, IdentityLinks, PublisherComponent, Registry, SearchFeatures, Verdict } from './types';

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

/** A component, by where it is and its instance. */
const componentOf = (components: PublisherComponent[], link: { source: string; uuid: string } | undefined) =>
  link ? (components.find((one) => one.source === link.source && one.uuid === link.uuid) ?? null) : null;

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
 * The profiles and email as they ship: typed, or what the linked component
 * gives now. A linked link that is gone, or moved off its host, gives
 * nothing.
 */
export function shipped(identity: Identity, components: PublisherComponent[]): { same_as: string[]; email: string } {
  const links = identity.links ?? {};
  let sameAs = identity.same_as;
  let email = identity.email ?? '';
  if (links.same_as) {
    const found = componentOf(components, links.same_as);
    const hosts = links.same_as.hosts ?? [];
    sameAs = links.same_as.props.flatMap((prop) => found?.links.filter((one) => one.prop === prop && one.offered && ships(one, hosts)).map((one) => one.url) ?? []);
  }
  if (links.email) {
    const found = componentOf(components, links.email);
    email = found?.links.find((one) => one.prop === links.email!.prop)?.email ?? '';
  }
  return { same_as: [...new Set(sameAs)], email };
}

/**
 * Profiles that follow some of a component's links: the ticked props that
 * are offered now, with the hosts of those ticked by hand, off the profile
 * list (so a partner's link that later takes a ticked prop never ships).
 * A stored prop the menu did not show ticked (its link moved off a profile,
 * or is not offered now) stays stored and unticked: it ships again once its
 * link points at a profile again. Only unticking a shipping one drops it.
 */
export function followProfiles(component: PublisherComponent, props: string[], current?: IdentityLinks['same_as'] | IdentityLinks['email']): NonNullable<IdentityLinks['same_as']> {
  const ticked = component.links.filter((link) => link.offered && props.includes(link.prop));
  const hosts = [...new Set(ticked.filter((link) => !link.profile).map((link) => new URL(link.url).hostname.toLowerCase()))];
  const stored = current && 'props' in current && current.uuid === component.uuid && current.source === component.source ? current.props : [];
  const shown = tickedProps(component, current);
  const kept = stored.filter((prop) => !props.includes(prop) && !shown.includes(prop));
  return { source: component.source, uuid: component.uuid, props: [...ticked.map((link) => link.prop), ...kept], ...(hosts.length ? { hosts } : {}) };
}

/**
 * The props ticked in the follow menu for a component: the editor's ticks,
 * else the stored ones that still ship while Profiles follows it, else its
 * profile pages. Only links offered now count: a ticked prop that became an
 * email link, or a link on this site, is not; nor is a stored tick whose
 * link moved to a host nobody ticked, so confirming the menu never adds it.
 */
export function tickedProps(component: PublisherComponent, current: IdentityLinks['same_as'] | IdentityLinks['email'], ticks?: string[]): string[] {
  const offered = component.links.filter((link) => link.offered).map((link) => link.prop);
  const stored = current && 'props' in current && current.uuid === component.uuid && current.source === component.source ? current : null;
  const shipping = stored && component.links.filter((link) => stored.props.includes(link.prop) && ships(link, stored.hosts ?? [])).map((link) => link.prop);
  return (ticks ?? shipping ?? component.links.filter((link) => link.profile).map((link) => link.prop)).filter((prop) => offered.includes(prop));
}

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

/** The footer: the last component whose links include a profile. */
export function footerOf(components: PublisherComponent[]): PublisherComponent | null {
  return [...components].reverse().find((one) => one.links.some((link) => link.profile)) ?? null;
}

/** Profiles linked to the footer's profile links. */
export const footerProfiles = (footer: PublisherComponent): NonNullable<IdentityLinks['same_as']> => ({
  source: footer.source,
  uuid: footer.uuid,
  props: footer.links.filter((link) => link.profile).map((link) => link.prop),
});

const comparable = (url: string) => url.trim().replace(/\/+$/, '').toLowerCase();

/**
 * Typed profiles that differ from the footer's profile links: the footer
 * and its profiles, or null. Only links that would be ticked count.
 */
export function profileDrift(identity: Identity, components: PublisherComponent[]): { footer: PublisherComponent; profiles: string[] } | null {
  if (identity.links?.same_as) return null;
  const footer = footerOf(components);
  if (!footer) return null;
  const profiles = footer.links.filter((link) => link.profile).map((link) => link.url);
  const typed = new Set(identity.same_as.map(comparable));
  const same = typed.size === new Set(profiles.map(comparable)).size && profiles.every((url) => typed.has(comparable(url)));
  return same ? null : { footer, profiles };
}

/** The legal name a copyright line names, while the identity has none. */
export function legalProposal(identity: Identity, components: PublisherComponent[]): { name: string; where: string } | null {
  if (identity.kind === 'person' || (identity.legal_name ?? '') !== '') return null;
  const found = [...components].reverse().find((one) => one.legal);
  return found ? { name: found.legal!, where: found.label } : null;
}
