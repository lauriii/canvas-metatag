// The Checks rules: facts about this dialog's settings and the page preview.
// No score. Rules fed by `resolved` describe the saved draft.
import type { PageFacts } from './host';
import {
  andList,
  article,
  derivedDescription,
  dimensions,
  fileSize,
  inSentence,
  kindOfType,
  largeCardNeeds,
  leaveOut,
  ownTrail,
  removeHand,
  secondTrail,
  homeNameSentence,
  leavingNameSentence,
  homeSentence,
  meter,
  NO_DESCRIPTION_SENT,
  offered,
  vague,
  SHARE_MAX_PIXELS,
  sizeKnown,
  typeOf,
} from './model';
import { durationText, partNoun, plainText } from './controls';
import { AI_USE_FROM, aiUseContents, aiUseNotYet, dayWords, nowIn, stopDay, stopPassed } from './tags';
import { dateLocale, dateWords, itemName, trailName } from './readback';
import { footerProfiles, hostOf, profileDrift, shipped } from './publisher';
import { detailLabel, shapeNeed } from './features';
import type {
  FeatureFact,
  GraphNode,
  Issue,
  Jump,
  Measurer,
  PublisherComponent,
  Registry,
  Resolved,
  SchemaType,
  SearchFeatures,
  SeoValues,
  ShareInfo,
  SiteSettings,
  SkippedPart,
  StatePayload,
  Source,
  Tab,
  Target,
  HomeInfo,
  Texts,
  Value,
  Verdict,
} from './types';
import { type Lookup, PROP_KINDS, addressGroupOf, brokenWhy, composed as composedText, composes, detailLookup, fieldsIn, formOf, kindOf, noItemHas, resolve, rowOf, sameValue, tagOf } from './values';

/**
 * What a group misses, said one way under its box, in its sheet and in
 * Checks: the parts the server left it and its nested groups out for (its
 * `incomplete` entries; without a report, `local`), then the parts a search
 * feature asks of it, in the type's order. `fors`: what the features need
 * them for ("event listings"), when they ask for more than the group needs
 * to be used.
 */
export function groupGap(
  type: SchemaType,
  key: string,
  report: Resolved['schema'] | null | undefined,
  rules: SearchFeatures,
  local: string[] = [],
): { missing: string[]; fors: string[] } {
  const props = type.props ?? [];
  // A nested group's own group.
  const ownerOf = (one: string) => {
    const { parent: owner } = type.groups?.[one] ?? {};
    return owner;
  };
  // A part of the group, at any depth, or one of its nested groups; never
  // its page reference.
  const within = (one: string) => {
    const prop = props.find((item) => item.key === one);
    return one !== key && (prop ? prop.group === key || prop.part === key : ownerOf(one) === key || one.startsWith(`${key}_`));
  };
  const left = report ? (report.incomplete ?? []).filter((one) => one.group === key || ownerOf(one.group) === key).flatMap((one) => one.missing) : local;
  const asked = (report?.type ? report.features ?? [] : [])
    .filter((verdict) => verdict.verdict === 'needs')
    .flatMap((verdict) => (verdict.missing ?? []).filter((fact) => fact.prop && within(fact.prop)).map((fact) => ({ key: fact.prop!, verdict })));
  const order = props.map((prop) => prop.key);
  const at = (one: string) => (order.includes(one) ? order.indexOf(one) : order.findIndex((other) => other.startsWith(`${one}_`)));
  const missing = [...new Set([...left, ...asked.map((one) => one.key)])].sort((a, b) => at(a) - at(b));
  const more = asked.filter((one) => !left.includes(one.key));
  const fors = more.length
    ? [...new Set(more.map((one) => rules.features[one.verdict.feature ?? '']?.for ?? '').filter(Boolean))]
    : [];
  return { missing, fors };
}

export interface ChecksInput {
  effective: SeoValues;
  sources(path: string): Source;
  texts: Texts;
  /** The facts (Canvas's live title and description laid over the server's) and the links. */
  lookup: Lookup;
  /** The separator between the title's parts. */
  separator: string;
  resolved: Resolved | null;
  site: SiteSettings;
  registry: Registry;
  /** The search features rules (data/search-features.json). */
  rules: SearchFeatures;
  /** The public base followed by "/": the site's own node ids start with it. */
  home: string;
  /** The previewed entity's own address: its node ids start with it. */
  url: string;
  /** The ids the module emits: what an item left out is never given. */
  moduleIds: string[];
  /** The dialog's language, for the prices and dates it names. */
  ui: string;
  facts: PageFacts | null;

  scope: 'page' | 'template';
  /** A headless frontend decides what to show where the head has nothing. */
  headless?: boolean;
  can: { target: boolean; site: boolean; site_config?: boolean };
  /** Administrators: what renders with the front page, with its links (Publisher). */
  publisher?: PublisherComponent[];
  langcode: string;
  /** AI suggestions are available. */
  ai: boolean;
  /** Canvas's Page data holds another translation: its description is not this one's. */
  foreign?: boolean;
  /** The target is published. */
  published: boolean;
  /** The content type's name at template scope ("Article"). */
  typeLabel: string;
  /** How many languages the site has: typed words in a composition are shared by all. */
  languages?: number;
  /** The name of the default language, for a setting inherited from it. */
  defaultLanguage: string;
  /** The robots settings are sent: `resolved`'s robots tag describes them. */
  robotsSettled: boolean;
  measurer: Measurer;
  /** A page translation: how many hand-added items its source version has. */
  source?: { language: string; count: number } | null;
  /** Hand-added JSON-LD stored before a rule: why an item of it is left out. */
  refused?: string | null;
  /** Hand-added JSON-LD left with a problem in the sheet, not sent. */
  unsaved?: boolean;
  /** How the site makes share images. */
  share?: ShareInfo;
  /** Now in the site's time zone (YYYY-MM-DDTHH:MM, or a day alone); absent: now. */
  today?: string;
  /** Administrators: the Metatag module's default image (StatePayload `metatag_image`). */
  metatagImage?: { url: string; media: string | null } | null;
  /** The target (a template's previewed node) is, becomes or stops being the home page. */
  front?: Target['front'];
  /** A template: the node of its type that is the home page. */
  governsFront?: Target['governs_front'];
  /** The site's home page (StatePayload `home`). */
  homeInfo?: HomeInfo;
  /** Where the public base comes from (StatePayload `origin`): what the home page sentences may claim. */
  origin?: { url: string; source: string };
  /** Canvas's live alias of a page. */
  alias?: string;
  /** Language names by langcode. */
  languageNames?: Record<string, string>;
}

const GENERIC = ['home', 'homepage', 'untitled', 'page', 'new page', 'welcome'];
const FORMATS = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/** Lower case, punctuation to spaces, whitespace collapsed. */
export const normal = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Letters a description holding the title must add to say more than it. */
const REPEAT_FLOOR = 20;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The title with the site name and the separators around it taken out. */
function withoutSite(title: string, site: string, sep: string): string {
  const rest = site
    ? title.replace(new RegExp(escape(site), 'gi'), ' ')
    : title;
  // A separator left with nothing on one side goes.
  const kept: string[] = [];
  for (const word of rest.split(' ').filter(Boolean)) {
    if (word !== sep || (kept.length > 0 && kept.at(-1) !== sep)) {
      kept.push(word);
    }
  }
  while (sep !== '' && kept.at(-1) === sep) {
    kept.pop();
  }
  return kept.join(' ');
}

/** Words that carry meaning: 4 or more letters in Latin script, 2 or more characters otherwise. */
function words(a: string, b: string): [string[], string[]] {
  const latin = !/[^\p{Script=Latin}\p{N}\s]/u.test(`${a}${b}`);
  const split = (text: string) =>
    text
      .split(' ')
      .filter((word) => Array.from(word).length >= (latin ? 4 : 2));
  return [split(a), split(b)];
}

/**
 * What is missing from the site identity, in words. Empty when complete.
 * `name` is the publisher's name as it ships (the identity's, else Drupal's
 * site name), never the website's own site name.
 */
export function identityGaps(
  site: SiteSettings,
  name: string,
  themeLogo = false,
  publisher?: PublisherComponent[],
): { field: string; text: string }[] {
  const { identity } = site;
  // An organization without a logo of its own ships the theme's.
  const logo = identity.logo || (themeLogo && identity.kind !== 'person');
  // Profiles that follow a component count by what they ship now; without
  // the components read, a link counts as profiles.
  const profiles = identity.links?.same_as && !publisher ? 1 : shipped(identity, publisher ?? []).same_as.length;
  return [
    !identity.name.trim() && !name.trim()
      ? { field: 'identity.name', text: 'no name' }
      : null,
    !logo ? { field: 'identity.logo', text: 'no logo' } : null,
    profiles === 0
      ? { field: 'identity.same_as', text: 'no profile link' }
      : null,
  ].filter((gap) => gap !== null);
}

/** The sentence of `identity-incomplete`; also the callout in Site › Identity. */
export const identitySentence = (gaps: { text: string }[]) =>
  `Search engines know little about who runs this site: ${gaps
    .map((gap) => gap.text)
    .join(', ')}.`;

/** The issues that count: the badge shows them, and nothing else. */
export const countIssues = (issues: Issue[]) =>
  issues.filter((issue) => issue.severity !== 'info').length;

export function checks(input: ChecksInput): Issue[] {
  const { effective, texts, lookup, resolved, facts, registry } = input;
  const issues: Issue[] = [];
  const onPage = input.scope === 'page';
  // At template scope the previewed node is "this article": the sheet names
  // it once, above the issues.
  const page = onPage ? 'this page' : `this ${inSentence(input.typeLabel)}`;
  const Page = page.charAt(0).toUpperCase() + page.slice(1);
  const jump = (tab: Tab, field: string): Jump => ({
    scope: 'target',
    tab,
    field,
  });
  const suggest = (field: string) =>
    input.ai && onPage ? { label: 'Suggest', suggest: field } : undefined;
  const set = (path: string, to: unknown) => (values: SeoValues) => {
    const [group, key] = path.split('.');
    return {
      ...values,
      [group]: { ...(values as Record<string, object>)[group], [key]: to },
    };
  };

  // At template scope a text that gives nothing comes from a field, or a
  // default, the previewed item has empty: a fact about the item, good to
  // know, not a problem of the template. (The title and the social texts
  // always fall back to one that is there.)
  const emptyHere = (path: 'description', detail: string, message?: string): boolean => {
    if (onPage) {
      return false;
    }
    const value = effective[path];
    issues.push({
      id: `value-empty:${path}`,
      severity: 'info',
      message: message ?? `${value && 'source' in value ? tagOf(value, lookup, path) : 'The description'} is empty for ${page}`,
      detail,
      jump: jump('search', path),
    });
    return true;
  };

  // Title.
  const site = lookup.facts.site?.value ?? '';
  const sep = input.separator;
  const bare = withoutSite(texts.title, site, sep);
  // The home page, or the page about to become it: site-wide signals are
  // read from it (front-page).
  const home = input.front === 'current' || input.front === 'staged';
  const info = input.homeInfo;
  const admin = !!input.can.site_config;
  if (texts.title === '') {
    issues.push({
      id: 'title-empty',
      severity: 'fix',
      message: 'Add a title',
      detail: `${Page} has no title for search results.`,
      jump: jump('search', 'title'),
    });
  } else if (
    !home &&
    input.langcode.startsWith('en') &&
    GENERIC.includes(normal(bare))
  ) {
    issues.push({
      id: 'title-generic',
      severity: 'improve',
      message: 'Make the title specific',
      detail: `"${bare}" says little about ${page}.`,
      jump: jump('search', 'title'),
    });
  }

  // A home page named for nothing ("Home", the site's name): its name, else
  // a social title of its own, else only the search title. Each points where
  // it is fixed; only a vague title of its own is fixed by a suggestion.
  const name = lookup.facts.title?.value ?? '';
  // The site's names: the identity's (else Drupal's), Drupal's own, the others.
  const names = [site, info?.site_name ?? '', ...(input.site.identity.alternate_names ?? [])];
  const isVague = (text: string) => vague(text, info?.words ?? [], names);
  const vagueName = isVague(name);
  const vagueShared = !vagueName && !!effective.social?.title && isVague(texts.social_title);
  if (home && (vagueName || vagueShared || isVague(bare))) {
    // A title set here that says nothing either: renaming the page leaves it.
    const typedToo = vagueName && !texts.home && isVague(bare);
    const brandOnly = vague(bare, [], names);
    const type = onPage ? null : input.typeLabel;
    issues.push({
      id: 'home-name',
      severity: 'improve',
      message: 'Say what the site offers',
      detail: typedToo
        ? `${type === null ? `This page is called “${name}”` : `This ${inSentence(type)}'s title is “${name}”`}, and ${
            brandOnly ? "the title set here is only your site's name" : `the title set here, “${bare}”, says nothing either`
          }. ${type === null ? 'Rename the page in Page data' : `Rename the ${inSentence(type)}`}, then rewrite or clear the title.`
        : vagueName
          ? homeNameSentence(name, !!texts.home, type)
          : vagueShared
            ? `Links to your home page show “${texts.social_title}”. Say in the social title what the site offers.`
            : brandOnly
              ? "The title is only your site's name. Say in it what the site offers."
              : `“${bare}” says nothing about the site. Say in the title what the site offers.`,
      // The page's name is renamed in Canvas, which the dialog can't lead
      // to: no field of its own to show then (the Title field says why).
      jump: vagueShared ? jump('social', 'social.title') : vagueName && !typedToo ? undefined : jump('search', 'title'),
      fix: vagueName ? undefined : suggest(vagueShared ? 'social.title' : 'title'),
    });
  }
  // Titled by the site until Canvas publishes another home page: then by
  // its vague name, as any page.
  if (input.front === 'leaving' && texts.home) {
    issues.push({
      id: 'leaving-name',
      severity: 'improve',
      message: `Rename the ${onPage ? 'page' : inSentence(input.typeLabel)} before you publish`,
      detail: leavingNameSentence(name, onPage ? null : input.typeLabel),
    });
  }

  // Links that cannot work for any item: broken ones to fix, hidden ones to
  // improve. A link that is only empty for this item says so at its field.
  const paths: [string, Tab][] = [
    ['title', 'search'],
    ['title_end', 'search'],
    ['description', 'search'],
    ['social.title', 'social'],
    ['social.description', 'social'],
    ['social.image', 'social'],
    ...Object.keys(effective.schema?.props ?? {}).map(
      (key) => [`schema.props.${key}`, 'schema'] as [string, Tab],
    ),
  ];
  const fieldName = (path: string) =>
    path === 'title_end'
      ? 'title ending'
      : path.startsWith('schema.props.')
        ? (registry[effective.schema?.type ?? 'WebPage']?.props?.find((one) => `schema.props.${one.key}` === path)?.label ?? 'detail').toLowerCase()
        : path.replace('social.', 'social ');
  // Whether a value has a default to fall back on, or is left out.
  const fallsBack = (path: string) =>
    !path.startsWith('schema.props.') ||
    !!registry[effective.schema?.type ?? 'WebPage']?.props?.find((one) => `schema.props.${one.key}` === path)?.default;
  // "title, street address and 2 more"
  const listed = (names: string[]) =>
    names.length <= 3
      ? names.join(', ').replace(/, ([^,]*)$/, ' and $1')
      : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
  const broken: string[] = [];
  // The issue of each address's links to one field that is gone.
  const brokenAddress = new Map<string, Issue>();
  const hidden: string[] = [];
  const composed: [string, Tab, NonNullable<Extract<Value, { parts: unknown }>['parts']>][] = [];
  // Hidden links, by what hides them: a reference whose item visitors may
  // not see for this item, or a field visitors may never see.
  // `parts`: compositions that leave out a field it hides, by the path of
  // the first such part.
  const hiddenBy = new Map<string, { paths: string[]; parts: Map<string, string>; tab: Tab; reference: boolean }>();
  for (const [path, tab] of onPage ? [] : paths) {
    const value = path.split('.').reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], effective) as Value | undefined;
    if (value && 'parts' in value) {
      composed.push([path, tab, value.parts]);
      value.parts.forEach((part, at) => {
        const row = rowOf(lookup, part);
        if (row && resolve(part, formOf(path), lookup).status === 'hidden') {
          const by = row.hop ? row.path[0] : row.label;
          const group = hiddenBy.get(by) ?? { paths: [] as string[], parts: new Map<string, string>(), tab, reference: row.hop };
          if (!group.parts.has(path)) {
            group.parts.set(path, `${path}.parts.${at}`);
          }
          hiddenBy.set(by, group);
          hidden.push(path);
        }
      });
      continue;
    }
    if (!value || !('source' in value)) {
      continue;
    }
    const kind = kindOf(path, registry[effective.schema?.type ?? 'WebPage']?.props);
    // Where text composes, a field reads as words: a date fits there.
    const place = registry[effective.schema?.type ?? 'WebPage']?.props?.find((one) => `schema.props.${one.key}` === path);
    const shown = resolve(value, kind === 'text' && composes(place, path, 'template') ? formOf(path) : kind, lookup);
    const what = fieldName(path);
    if (shown.status === 'broken') {
      broken.push(path);
      const why = brokenWhy(lookup.broken?.[path]?.reason, kind);
      // The parts of one address linked to a field that is gone: one issue,
      // on the first part, whose menu links them all again.
      const groups = registry[effective.schema?.type ?? 'WebPage']?.groups;
      const address = place ? addressGroupOf(place, groups) : null;
      const by = address ? `${address.group}:${tagOf(value, lookup, path)}:${why}` : '';
      const twin = brokenAddress.get(by);
      if (twin) {
        twin.message = `Link the ${(groups?.[address!.group]?.label ?? 'address').toLowerCase()} again`;
        twin.detail = `Its parts were linked to ${tagOf(value, lookup, path)}, which ${why}. Each ${inSentence(input.typeLabel)} uses their defaults until another field is linked.`;
        continue;
      }
      const issue: Issue = {
        id: `link-broken:${path}`,
        severity: 'fix',
        message: `Link the ${what} again`,
        detail: `It was linked to ${tagOf(value, lookup, path)}, which ${why}. Each ${inSentence(input.typeLabel)} uses its default until another field is linked.`,
        jump: jump(tab, path),
        fix: { label: 'Link another field', link: true },
      };
      issues.push(issue);
      if (address) {
        brokenAddress.set(by, issue);
      }
    } else if (shown.status === 'hidden' && rowOf(lookup, value)) {
      hidden.push(path);
      const row = rowOf(lookup, value)!;
      const by = row.hop ? row.path[0] : row.label;
      const group = hiddenBy.get(by) ?? { paths: [] as string[], parts: new Map<string, string>(), tab, reference: row.hop };
      group.paths.push(path);
      hiddenBy.set(by, group);
    }
  }
  const required = new Set(resolved?.schema.withheld?.missing.map((key) => `schema.props.${key}`) ?? []);
  for (const [by, group] of hiddenBy) {
    const left = group.paths.filter((path) => !fallsBack(path)).map(fieldName);
    const kept = group.paths.filter(fallsBack).map(fieldName);
    const withheld = group.paths.some((path) => required.has(path));
    const within = [...group.parts.keys()].map(fieldName);
    // What is left out, said once: the whole type's details when a required
    // one is among them, and the compositions that leave it out.
    const what = [
      withheld
        ? `${registry[effective.schema?.type ?? 'WebPage']?.label ?? 'Structured data'} details are left out for ${page}${
            group.reference ? `, because visitors can't see its ${by.toLowerCase()}` : ''
          }`
        : left.length && `${listed(left)} ${left.length === 1 ? 'is' : 'are'} left out`,
      kept.length && `${listed(kept)} ${kept.length === 1 ? 'uses its default' : 'use their defaults'}`,
      within.length && (group.reference
        ? `the ${listed(within)} ${within.length === 1 ? 'skips' : 'skip'} it and the words that go with it`
        : `it is left out of every ${inSentence(input.typeLabel)}'s ${listed(within)}`),
    ].filter(Boolean).join('; ');
    const first = group.paths[0] ?? [...group.parts.values()][0];
    issues.push({
      id: `link-hidden:${first}`,
      severity: 'improve',
      // A reference: only this item's is hidden; a field: every item's.
      message: group.reference ? `${by} is hidden from visitors for ${page}` : `${by} is hidden from visitors`,
      detail: `${!group.reference && !group.paths.length ? 'So ' : ''}${!group.reference && !group.paths.length ? what : `${what[0].toUpperCase()}${what.slice(1)}`}. ${
        group.reference
          ? `Publish the ${by.toLowerCase()} or preview another ${inSentence(input.typeLabel)}.`
          : group.paths.length ? 'Link a field visitors can see.' : 'Use a field visitors can see.'
      }`,
      jump: jump(group.tab, first),
    });
  }

  // Compositions: a broken field to replace, a hidden one to improve, what
  // gives nothing for this item to know, and what makes one read better.
  const type = inSentence(input.typeLabel);
  const props = registry[effective.schema?.type ?? 'WebPage']?.props ?? [];
  for (const [path, tab, parts] of composed) {
    const form = formOf(path);
    const what = fieldName(path);
    const fields = fieldsIn(parts);
    const at = (field: number) => parts.indexOf(fields[field]);
    const states = fields.map((part) => resolve(part, form, lookup));
    const name = (field: number) => tagOf(fields[field], lookup, `${path}.parts.${at(field)}`);
    fields.forEach((_, field) => {
      const partPath = `${path}.parts.${at(field)}`;
      if (states[field].status === 'broken') {
        broken.push(path);
        const machine = lookup.broken?.[partPath]?.field ?? name(field);
        issues.push({
          id: `link-broken:${partPath}`,
          severity: 'fix',
          message: `Replace ${machine} in the ${what}`,
          detail: `It ${brokenWhy(lookup.broken?.[partPath]?.reason, 'text')}, so each ${type}'s ${what} leaves it out.`,
          jump: jump(tab, partPath),
          fix: { label: 'Replace field', link: true },
        });
      }
      // A hidden part is said with the links its field or reference hides.
    });
    const empty = fields.map((_, field) => field).filter((field) => states[field].status === 'empty');
    const given = states.filter((one) => one.status === 'ok').length;
    if (lookup.resolvable && empty.length && !states.some((one) => one.status === 'broken')) {
      issues.push({
        id: `parts-empty:${path}`,
        severity: 'info',
        message: given
          ? `${andList(empty.map(name))} ${empty.length === 1 ? 'is' : 'are'} empty for ${page}`
          : `${andList(empty.map(name))} ${empty.length === 1 ? 'is' : 'are'} empty for ${page}, so the ${what} is its default`,
        detail: given
          ? `${page[0].toUpperCase()}${page.slice(1)}'s ${what} leaves ${empty.length === 1 ? 'it' : 'them'} out with the words that go with ${empty.length === 1 ? 'it' : 'them'}.`
          : `Other ${type}s that have ${empty.length === 1 ? 'it use it' : 'them use them'}.`,
        jump: jump(tab, path),
      });
    }
    // Typed words are shared by every language.
    const typed = parts.filter((part): part is { text: string } => 'text' in part).map((part) => part.text).join('');
    if ((input.languages ?? 1) > 1 && /\p{L}/u.test(typed)) {
      issues.push({
        id: `parts-language:${path}`,
        severity: 'info',
        message: `The words typed in the ${what} are the same in every language`,
        detail: `Translations of each ${type} keep these words.`,
        jump: jump(tab, path),
      });
    }
    // Steering toward a good composition.
    if (path === 'title' && /\p{L}/u.test(parts[0] && 'text' in parts[0] ? parts[0].text : '')) {
      issues.push({
        id: 'title-lead-in',
        severity: 'improve',
        message: `Start the title with what differs per ${type}`,
        detail: 'Words before the first field push what is particular to each item toward the end, where results cut titles.',
        jump: jump(tab, path),
      });
    }
    if ((path === 'description' || path === 'social.description') && lookup.resolvable) {
      const text = texts[path === 'description' ? 'description' : 'social_description'];
      const letters = (one: string) => (one.match(/\p{L}/gu) ?? []).length;
      // Only the typed words this item shows: words that go with an empty
      // field are left out with it.
      const shown = parts.filter((part): part is { text: string } => 'text' in part && normal(text).includes(normal(part.text))).map((part) => part.text).join('');
      if (text && letters(shown) * 2 > letters(text)) {
        issues.push({
          id: `parts-boilerplate:${path}`,
          severity: 'improve',
          message: `Most of this ${what} is the same on every ${type}`,
          detail: 'Search engines show text that describes each item; let fields give most of it.',
          jump: jump(tab, path),
        });
      }
    }
    const prop = path.startsWith('schema.props.') ? props.find((one) => `schema.props.${one.key}` === path) : undefined;
    // The item's own name or headline; an organizer's or a brand's name is
    // another thing's.
    if (prop && composes(prop, path, 'template') && /^(name|headline)$/.test(prop.key)) {
      const noun = prop.key;
      const dated = fields.find((part) => ('fact' in part && (part.fact === 'published' || part.fact === 'modified')) || rowOf(lookup, part)?.kinds.includes('date'));
      if (fields.some((part) => 'fact' in part && part.fact === 'site')) {
        issues.push({ id: `name-site:${path}`, severity: 'improve', message: `Keep the site name out of the ${type}'s ${noun}`, detail: 'The site is named as the publisher already.', jump: jump(tab, path) });
      } else if (dated && props.some((one) => one.kind === 'date' && one.key !== 'datePublished')) {
        issues.push({ id: `name-date:${path}`, severity: 'improve', message: `Keep the date out of the ${type}'s ${noun}`, detail: `${tagOf(dated, lookup)} already gives it.`, jump: jump(tab, path) });
      }
    }
  }

  if (site && texts.title.toLowerCase().split(site.toLowerCase()).length > 2) {
    // The certain fix: the target's own typed main part names the site, and
    // the ending is the site name: no ending. A main part linked to a field
    // would apply one item's text to every item, so it gets none.
    const main = input.sources('title') === 'target' ? effective.title : undefined;
    // Typed text, or a composition holding the Site name or typing it.
    const typed = !!main && (
      ('text' in main && new RegExp(escape(site), 'i').test(main.text)) ||
      ('parts' in main && main.parts.some((part) => ('fact' in part && part.fact === 'site') || ('text' in part && new RegExp(escape(site), 'i').test(part.text))))
    );
    const endsWithSite = normal(texts.title_end) === normal(site);
    issues.push({
      id: 'title-site-twice',
      severity: 'improve',
      message: 'Remove the repeated site name',
      detail: 'The site name appears twice in the title.',
      jump: jump('search', 'title'),
      fix:
        typed && endsWithSite
          ? {
              label: 'Remove the repeat',
              apply: (values) => ({ ...values, title_end: { text: '' } }),
            }
          : undefined,
    });
  }

  // A home page titled only by a name of the site, by the site or typed, is
  // not compared: "Say what the site offers" says what to fix.
  if (facts?.h1.length === 1 && !texts.home && !(home && vague(bare, [], names))) {
    const [title, heading] = [normal(texts.title), normal(facts.h1[0])];
    const [mine, theirs] = words(title, heading);
    if (
      title &&
      heading &&
      !title.includes(heading) &&
      !heading.includes(title) &&
      !mine.some((word) => theirs.includes(word))
    ) {
      issues.push({
        id: 'title-heading',
        severity: 'improve',
        message: 'Match the title to the main heading',
        detail: 'The title and the main heading say different things.',
        jump: jump('search', 'title'),
      });
    }
  }

  const cut = (kind: 'title' | 'description', text: string) => {
    const result = meter(kind, text, input.measurer);
    // The words' own closing mark would stand beside the sentence's stop
    // (the marks the server's plain text treats as an end).
    const after =
      result.after.replace(/[.!?…:;,。！？、，．：；｡؟۔।॥،؛]+$/u, '') ||
      result.after;
    return result.state === 'long' ? `May be cut off after “…${after}”.` : null;
  };
  const titleCut = cut('title', texts.title);
  if (titleCut) {
    // Cut after the main part, inside its ending: the ending is what is lost.
    const lost =
      texts.title_main !== '' &&
      texts.title_end !== '' &&
      meter('title', texts.title, input.measurer).shown >= texts.title_main.length;
    // A cut inside a composed main part: the field it falls in.
    const main = effective.title;
    let within = '';
    if (!lost && main && 'parts' in main && lookup.resolvable) {
      const shown = meter('title', texts.title, input.measurer).shown;
      const fields = fieldsIn(main.parts).filter((part) => resolve(part, 'line', lookup).value.trim() !== '');
      let end = 0;
      composedText(main, 'line', lookup).some((segment, at) => {
        end += segment.length;
        if (end > shown && fields[at]) {
          within = ` ${tagOf(fields[at], lookup)} is cut off.`;
          return true;
        }
        return false;
      });
    }
    issues.push({
      id: 'title-long',
      severity: 'info',
      message: 'Shorten the title',
      detail: lost
        ? `${titleCut} The ending “${texts.title_end}” is the part that gets lost.`
        : `${titleCut}${within}`,
      jump: jump('search', 'title'),
    });
  }

  // Description.
  const each = `${inSentence(input.typeLabel)} that has one shows its own.`;
  // Its default, on a type whose items can't have one: no item shows one.
  const description = effective.description;
  const noneHave = (!description || ('fact' in description && description.fact === 'description')) && noItemHas('description', lookup);
  if (
    texts.description === '' &&
    emptyHere(
      'description',
      noneHave
        ? input.headless ? NO_DESCRIPTION_SENT : 'Search engines pick text from the page.'
        : input.headless
          ? `${NO_DESCRIPTION_SENT} Each ${each}`
          : `Search engines pick text from the page for ${page}; each ${each}`,
      noneHave ? `No ${inSentence(input.typeLabel)} has a description` : undefined,
    )
  ) {
    // Said for the item.
  } else if (texts.description === '') {
    issues.push({
      id: 'description-missing',
      severity: 'improve',
      message: 'Add a description',
      detail: input.headless
        ? NO_DESCRIPTION_SENT
        : home
          ? "Describe the whole site: what it offers and who it's for. Without one, search engines pick text from the page."
          : 'Without one, search engines pick text from the page.',
      jump: jump('search', 'description'),
      fix: input.foreign ? undefined : suggest('description'),
    });
  } else {
    // Written by the module from the page's own text, cut at a sentence: not
    // the editor's to shorten.
    const derived = derivedDescription(lookup.facts.description, effective.description);
    const descriptionCut = derived ? null : cut('description', texts.description);
    if (descriptionCut) {
      issues.push({
        id: 'description-long',
        severity: 'info',
        message: 'Shorten the description',
        detail: descriptionCut,
        jump: jump('search', 'description'),
        fix: input.foreign ? undefined : suggest('description'),
      });
    }
    // The same text, or one holding the other and saying little more
    // ("‹Title› in ‹City›."). Naming the subject in a description that goes
    // on is good writing, never a repeat.
    const [description, title] = [normal(texts.description), normal(bare)];
    // Whole words only: "Art" is not in "Start your day".
    const holds = (text: string, part: string) => part.length > 0 && ` ${text} `.includes(` ${part} `);
    const letters = (text: string) => text.replace(/ /g, '').length;
    const little = Math.abs(letters(description) - letters(title)) < REPEAT_FLOOR;
    if (bare && (description === title || (little && (holds(description, title) || holds(title, description))))) {
      issues.push({
        id: 'description-title',
        severity: 'improve',
        message: 'Make the description say more',
        detail: 'It repeats the title.',
        jump: jump('search', 'description'),
      });
    }
  }

  // Visibility.
  const robots = effective.robots ?? {};
  const head = resolved?.head;
  const emitted =
    head?.meta.find((row) => row.name === 'robots')?.content ?? '';
  // Only the server's output says so, and only once it describes these values.
  const byConfig =
    input.robotsSettled && !robots.noindex && /(^|,\s*)noindex\b/.test(emitted);
  const noindex = robots.noindex === true || byConfig;
  const on = (path: string) => input.sources(path) === 'target';
  const from = byConfig ? 'config' : input.sources('robots.noindex');
  const setWhere = `Set ${
    {
      target: onPage ? 'on this page' : `for every ${input.typeLabel}`,
      default: `on the ${input.defaultLanguage} version`,
      site: 'for the whole site',
      config: 'in site configuration outside SEO',
      fallback: 'outside SEO',
    }[from]
  }.`;
  const hiddenJump: Jump | undefined =
    from === 'site' && input.can.site
      ? { scope: 'site', tab: 'defaults', field: 'values.robots.noindex' }
      : from === 'target'
        ? jump('search', 'robots.noindex')
        : undefined;
  const showFix = from === 'target' ? { label: 'Show in search results', apply: set('robots.noindex', false) } : undefined;
  // Site-wide facts are read from the home page: hiding it is to fix,
  // unless only this environment's configuration hides it.
  const readFrom = homeSentence(
    { origin: input.origin ?? { url: input.home, source: 'settings' }, headless: input.headless, home: input.homeInfo, site: input.site },
    'your home page',
  );
  if (noindex && home && (input.published || input.front === 'staged')) {
    issues.push({
      id: 'home-noindex',
      severity: from === 'config' ? 'improve' : 'fix',
      message: 'Show your home page in search',
      detail: [
        input.front === 'staged' && 'This page becomes your home page when you publish.',
        readFrom,
        from === 'config'
          ? 'Hidden by site configuration outside SEO: it applies to this environment only and does not travel with configuration.'
          : setWhere,
      ].filter(Boolean).join(' '),
      jump: hiddenJump,
      fix: showFix,
    });
  } else if (noindex && input.published) {
    issues.push({
      id: 'noindex',
      severity: 'improve',
      message: `Show ${page} in search`,
      detail: `Hidden from search engines. ${setWhere}`,
      jump: hiddenJump,
      fix: showFix,
    });
  }
  // A template that also renders the home page, previewed with another node.
  if (!onPage && !home && input.governsFront && robots.noindex === true) {
    issues.push({
      id: 'home-noindex',
      severity: 'fix',
      message: 'Show your home page in search',
      detail: `This also applies to your home page ${input.governsFront.label}. ${readFrom}`,
      jump: hiddenJump,
      fix: showFix,
    });
  }
  if (noindex && effective.canonical) {
    issues.push({
      id: 'noindex-canonical',
      severity: 'improve',
      message: `${Page} is hidden and also points search engines to another address. Use one or the other.`,
      jump: jump('search', 'canonical'),
    });
  }
  const canonical = head?.link.find((row) => row.rel === 'canonical')?.href;
  const own = lookup.facts.url?.value ?? '';
  if (home && canonical && own && canonical !== own) {
    // Exactly: an http address, or one without its slash, is another one.
    issues.push({
      id: 'home-canonical',
      severity: 'fix',
      message: 'Your home page sends search engines to another address',
      detail: `It asks them to show ${canonical} instead, and with it the site-wide facts read from the home page.`,
      jump: jump('search', 'canonical'),
      fix: on('canonical')
        ? {
            label: 'Remove',
            apply: (values) => {
              const { canonical: _, ...rest } = values;
              return rest;
            },
          }
        : undefined,
    });
  } else if (canonical && own && canonical !== own) {
    issues.push({
      id: 'canonical-elsewhere',
      severity: 'info',
      message: `Search engines are asked to show ${canonical} instead of ${page}.`,
      jump: jump('search', 'canonical'),
    });
  }
  if (robots.nosnippet === true || robots.max_snippet === 0) {
    const mine =
      (robots.nosnippet === true && on('robots.nosnippet')) ||
      (robots.max_snippet === 0 && on('robots.max_snippet'));
    issues.push({
      id: home ? 'home-snippet-off' : 'snippet-off',
      severity: home ? 'improve' : 'info',
      message: home ? 'Text previews are off on your home page' : 'Text previews are off',
      detail: home
        ? 'Searches for your site by name then show no description, and AI answers in search cannot quote the page.'
        : `Results show no description and answer engines cannot quote ${page}.`,
      jump: jump('search', 'robots.nosnippet'),
      fix: mine
        ? {
            label: 'Allow text previews',
            apply: (values) =>
              set(
                'robots.max_snippet',
                -1,
              )(set('robots.nosnippet', false)(values)),
          }
        : undefined,
    });
  }
  if (home && robots.nofollow === true) {
    issues.push({
      id: 'home-nofollow',
      severity: 'improve',
      message: "Search engines won't follow links from your home page",
      detail: 'Its links are how search engines find the rest of the site.',
      jump: jump('search', 'robots.nofollow'),
      fix: on('robots.nofollow') ? { label: 'Follow links', apply: set('robots.nofollow', false) } : undefined,
    });
  }
  issues.push(...homeRows(input, { home, onPage, page, jump, admin }));
  if ((robots.max_image_preview ?? 'standard') !== 'large') {
    issues.push({
      id: 'image-preview',
      severity: 'info',
      message: 'Large image previews are off',
      detail: 'Results show a standard-size image at most.',
      jump: jump('search', 'robots.max_image_preview'),
      fix: on('robots.max_image_preview')
        ? {
            label: 'Allow large previews',
            apply: set('robots.max_image_preview', 'large'),
          }
        : undefined,
    });
  }

  // Social image. `resolved` is null when there is no page to resolve for.
  // The source is judged, saying what the module does with it: a share
  // version cropped to 1200 × 630 or shown whole, the original file, or a
  // card made from the title.
  if (resolved) {
    const image = resolved.image;
    const made = resolved.share?.made;
    const at = jump('social', 'social.image');
    const fills = `An image of ${dimensions(1200, 630)} fills the card.`;
    // Pages whose rich results want a real photo.
    const kind = kindOfType(registry, resolved.schema.type);
    const photoKind = ['Article', 'Event', 'Product', 'Recipe'].includes(kind);
    // A chosen image over 24 megapixels is not shared at all.
    const picked = effective.social?.image;
    const huge = picked && 'media' in picked && image?.source !== 'override' ? lookup.media[picked.media] : undefined;
    if (huge && huge.width * huge.height > SHARE_MAX_PIXELS) {
      issues.push({
        id: 'image-large',
        severity: 'fix',
        message: 'Use a smaller social image',
        detail: `The chosen image is ${dimensions(huge.width, huge.height)}, over 24 megapixels: too large to share, so links show ${
          made === 'card' ? 'a card made from the title' : image ? 'another image' : 'no image'
        }.`,
        jump: at,
        fix: { label: 'Choose image', image: 'social.image' },
      });
    } else if (made === 'card') {
      // A found image passed over for its size, else a photo where one counts.
      const value = effective.social?.image;
      const linked = value && 'source' in value ? value : undefined;
      const found = resolve(linked ?? { fact: 'image' }, 'image', lookup).image;
      // At template scope an image chosen here is every item's: an item that
      // lacks one gets it in its own field.
      const field = onPage ? undefined : linked ? rowOf(lookup, linked)?.path[0] : !value ? lookup.facts.image?.via : undefined;
      const choose = field ? {} : { fix: { label: 'Choose image', image: 'social.image' } };
      if (found && sizeKnown(found) && (found.width < 600 || found.height < 315)) {
        issues.push({
          id: 'image-small',
          severity: 'improve',
          message: 'Use a larger social image',
          detail: `The image is ${dimensions(found.width, found.height)}, too small to share, so links show a card made from the title. ${fills}`,
          jump: at,
          ...choose,
        });
      } else if (photoKind) {
        const noun = onPage ? `this ${inSentence(registry[kind]?.label ?? kind)}` : page;
        issues.push({
          id: 'image-card',
          severity: 'improve',
          message: field ? `Add ${article(field)} ${field} to ${noun}` : `Add a photo of ${noun}`,
          detail: field
            ? 'Links show a card made from the title until then.'
            : `Links show a card made from the title. A photo of ${noun} usually gets more attention.`,
          jump: at,
          ...choose,
        });
      }
    } else if (!image) {
      issues.push({
        id: 'image-missing',
        severity: 'improve',
        message: 'Add a social image',
        detail: `Links to ${page} will show without one.`,
        jump: at,
      });
    } else {
      const { width, height } = image;
      const ratio = height > 0 ? width / height : 0;
      const small = width < 1200 || height < 630;
      if (!sizeKnown(image)) {
        // Drupal can't read its size (a BMP): no size rows; the format row
        // says what to change.
      } else if (made === 'frame') {
        issues.push({
          id: 'image-ratio',
          severity: 'info',
          message: 'The social image is shown whole',
          detail: `It is ${dimensions(width, height)}, so links show it whole on its own colours. ${fills}`,
          jump: at,
        });
      } else if (made === 'cover') {
        if (small) {
          issues.push({
            id: 'image-small',
            severity: 'info',
            message: 'The social image could be sharper',
            detail: `It is ${dimensions(width, height)} and shared cropped to ${dimensions(1200, 630)}. An image of ${dimensions(1200, 630)} looks sharper.`,
            jump: at,
          });
        } else if (ratio < 1.6 || ratio > 2.3) {
          // Only a crop that takes a noticeable part: over about 15%.
          issues.push({
            id: 'image-ratio',
            severity: 'info',
            message: 'The social image is cropped',
            detail: `It is ${dimensions(width, height)} and shared cropped to ${dimensions(1200, 630)} around its centre.`,
            jump: at,
          });
        }
      } else if (largeCardNeeds(width, height)) {
        // The original file, sent as it is: a chosen image too small to make
        // a share version of, or a site that makes none.
        const tiny = image.source === 'override' && (width < 200 || height < 200);
        issues.push({
          id: 'image-small',
          severity: tiny ? 'fix' : 'improve',
          message: 'Use a larger social image',
          detail: tiny
            ? `The social image is ${dimensions(width, height)}, too small to share large: links show it as a small thumbnail. ${fills}`
            : `The social image is ${dimensions(width, height)}. Most link previews show it as a small thumbnail; an image ${largeCardNeeds(width, height)} makes a large card, and ${dimensions(1200, 630)} is best.`,
          jump: at,
        });
      } else if (small) {
        issues.push({
          id: 'image-small',
          severity: 'info',
          message: 'The social image could be sharper',
          detail: `The social image is ${dimensions(width, height)}. It works as a large card${
            ratio < 1.85 || ratio > 2 ? ', cropped' : ''
          }; ${dimensions(1200, 630)} ${ratio < 1.85 || ratio > 2 ? 'fits best' : 'looks sharper'}.`,
          jump: at,
        });
      } else if (ratio < 1.85 || ratio > 2) {
        issues.push({
          id: 'image-ratio',
          severity: 'info',
          message: 'The social image will be cropped',
          detail: 'About 1.91:1 fits best.',
          jump: at,
        });
      }
      // A share version is under 300 KB, whatever the original weighs.
      if (image.bytes > 5 * 1048576 && made !== 'cover' && made !== 'frame') {
        issues.push({
          id: 'image-heavy',
          severity: 'info',
          message: `The social image is ${fileSize(image.bytes)}`,
          detail: 'Some services skip images over 5 MB.',
          jump: at,
        });
      }
      if (!FORMATS.includes(image.mime)) {
        // "image/x-ms-bmp" is a BMP, "image/svg+xml" an SVG.
        const type = image.mime
          .replace(/^image\/(x-(ms-)?)?|\+.*$/g, '')
          .toUpperCase();
        issues.push({
          id: 'image-format',
          severity: 'improve',
          message: 'Use JPEG, PNG or WebP',
          detail: `${type} images do not show on many services.`,
          jump: at,
        });
      }
      // What the head sends in its place: the media item's name, or the
      // site name for the site's image (Site › Sharing's own row says so).
      const sent = resolved.head.meta.find((row) => row.property === 'og:image:alt')?.content.trim() ?? '';
      if (!image.alt.trim() && !(sent && image.source === 'site')) {
        issues.push({
          id: 'image-alt',
          severity: 'info',
          message: 'The social image has no alt text',
          detail: sent
            ? `People who cannot see it get its name, “${sent}”, instead.`
            : 'People who cannot see it get no description.',
          jump: at,
        });
      }
    }
    // A shared link's preview is kept by the apps it was shared in.
    if (onPage && input.published && resolved.share_changed) {
      issues.push({
        id: 'share-changed',
        severity: 'info',
        message: 'Links already shared keep their old preview for a while',
        detail: 'Apps that showed a link to this page keep its old title and image until they read it again.',
      });
    }
  }

  // A page still called by Canvas's name for a new page shares under it.
  const placeholder = lookup.facts.title?.placeholder;
  if (onPage && placeholder) {
    issues.push({
      id: 'title-placeholder',
      severity: input.published ? 'fix' : 'improve',
      message: 'Name this page',
      detail: `It is still called “${placeholder}”${
        lookup.facts.title?.value !== placeholder ? ', so links use its first heading' : ''
      }. Give it a title in Page data.`,
    });
  }

  issues.push(...sharingRows(input, page));
  issues.push(...headRows(input, Page));

  // The page content, read from the live preview.
  if (!facts) {
    issues.push({
      id: 'content-unavailable',
      severity: 'info',
      message:
        'Content checks need the page preview, which cannot be read here.',
    });
  } else {
    if (facts.h1.length === 0) {
      issues.push({
        id: 'h1-missing',
        severity: 'improve',
        message: 'Add a main heading',
        detail: onPage
          ? 'Set one heading in the page to Heading 1. This is done in the page, not here.'
          : "Set one heading in the template's layout to Heading 1. SEO settings cannot set it.",
      });
    }
    const missing = facts.imagesWithoutAlt;
    if (missing.length) {
      issues.push({
        id: 'img-alt',
        severity: 'improve',
        message:
          missing.length === 1
            ? '1 image on the page has no alternative text.'
            : `${missing.length} images on the page have no alternative text.`,
        detail: `${missing.slice(0, 3).join(', ')}${
          missing.length > 3 ? ` and ${missing.length - 3} more` : ''
        }`,
      });
    }
  }

  // An item without the image a card stands in for is said by the social
  // row; its structured data's empty image is not said again.
  const carded = issues.some((issue) => issue.id === 'image-card');
  issues.push(...structured(input, { page, onPage, jump, hidden, broken }).filter((issue) => !(carded && issue.id === 'schema-empty:image')));

  // Who runs the site: never counted, and only for people who can fix it.
  const gaps = input.can.site ? identityGaps(input.site, lookup.facts.identity?.value ?? '', !!input.share?.theme_logo, input.publisher) : [];
  if (gaps.length) {
    issues.push({
      id: 'identity-incomplete',
      severity: 'info',
      message: identitySentence(gaps),
      jump: { scope: 'site', tab: 'identity', field: gaps[0].field },
    });
  }
  // Typed profiles that differ from the profile links of the last component
  // that has some (the footer, mostly): only links that would be ticked as
  // profiles are compared. Named by that component's own label.
  const drift = input.can.site ? profileDrift(input.site.identity, input.publisher ?? []) : null;
  if (drift) {
    const where = drift.footer.label.toLowerCase();
    issues.push({
      id: 'profile-drift',
      severity: 'improve',
      message: `Match your ${where}'s profiles`,
      detail: `Your ${where} links ${andWords(drift.profiles.map(hostOf))}. Follow the ${where} so your profiles stay in step.`,
      jump: { scope: 'site', tab: 'identity', field: 'identity.same_as' },
      // Only Profiles' link: Checks read the saved Site, and an unsaved Email
      // link or unlink stays.
      fix: { label: `Use the ${where}'s profiles`, site: { path: 'identity.links.same_as', value: footerProfiles(drift.footer) } },
    });
  }
  return issues;
}

const andWords = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** Where the front page setting is changed: the site information form. */
export const SITE_INFORMATION = 'admin/config/system/site-information';

/**
 * The rows only the home page has: its address, its languages, what it is
 * typed as, what it shares and the one site name (front-page). Severity
 * follows the cost: `fix` where `/` or a language root stops opening.
 */
export function homeRows(
  input: ChecksInput,
  { home, onPage, page, jump, admin }: { home: boolean; onPage: boolean; page: string; jump: (tab: Tab, field: string) => Jump; admin: boolean },
): Issue[] {
  const issues: Issue[] = [];
  const info = input.homeInfo;
  const type = inSentence(input.typeLabel);
  // A template rendering the home page while another node is previewed.
  if (!onPage && input.governsFront) {
    issues.push({
      id: 'home-shared',
      severity: 'info',
      // The previewed node is named once, above the rows.
      message: home ? `This ${type} is your home page` : 'Your home page uses this template',
      // Quoted: a long title is no sentence's subject.
      detail: `${home ? 'Its' : `“${input.governsFront.label}” is your home page: its`} ${
        // Without one of its own, the home page's description is the site's.
        home && input.lookup.facts.description?.site ? `title follows every ${type}, and its description is the site's` : `title and description follow every ${type}`
      }. A Canvas page as the home page can have its own.`,
    });
  }
  if (!home || !info) {
    return issues;
  }
  // Who can fix the address: an administrator of site configuration.
  // Without one permanent address (a page per language), who and where.
  const steer = info.permanent
    ? admin
      ? ` Set the home page to its permanent address ${info.permanent} in Basic site settings.`
      : ` A site administrator can fix this by setting the home page to its permanent address ${info.permanent}.`
    : admin
      ? ' Fix it in Basic site settings.'
      : ' A site administrator can fix this in Basic site settings.';
  const toForm = admin ? { label: 'Open Basic site settings', href: SITE_INFORMATION } : undefined;
  // Canvas's live alias moved away from the stored one the setting names: a
  // cleared one moves too. An older alias the setting names stays when the
  // page gets a new one. Aliases are looked up ignoring case.
  const same = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();
  if (onPage && input.front === 'current' && info.alias && info.page_alias && same(info.page_alias, info.alias) && input.alias !== undefined && !same(input.alias, info.page_alias)) {
    issues.push({
      id: 'home-address',
      severity: 'fix',
      message: 'Your home page will show “Page not found”',
      detail: `The home page is set by its address ${info.alias}, and this page ${
        input.alias === '' ? 'may have no address of its own' : `will be at ${input.alias}`
      } once published.${steer}`,
      fix: toForm,
    });
  }
  if (input.front === 'current') {
    for (const root of info.missing) {
      issues.push({
        id: `home-language:${root.langcode}`,
        severity: 'fix',
        message: `${root.path} doesn't open your home page`,
        detail: `The home page is set by an address the ${input.languageNames?.[root.langcode] ?? root.langcode} version doesn't have, so ${root.path} shows “Page not found”.${steer}`,
        fix: toForm,
      });
    }
  }
  if (info.prefix) {
    issues.push({
      id: 'home-prefixed',
      severity: 'improve',
      message: 'Your home page has two addresses',
      detail: `/ and /${info.prefix} show the same page, while the site's structured data names / as the home page. Remove the prefix of the default language in language detection, or redirect / to /${info.prefix}.`,
    });
  }
  // One thing typed on a page that lists many. Not a node home page: its
  // type is set for every item of its kind, and it may be that one thing.
  const kind = kindOfType(input.registry, input.effective.schema?.type);
  if (onPage && (kind === 'Product' || kind === 'Article')) {
    issues.push({
      id: 'home-listing',
      severity: 'improve',
      message: kind === 'Product' ? 'Your home page shows many products' : 'Your home page lists articles',
      detail: `Describe each ${kind === 'Product' ? 'product' : 'article'} on its own page, and keep ${page} a web page.`,
      jump: jump('schema', 'schema.type'),
    });
  }
  // What links to the home page show, when the module made it for the site.
  const resolved = input.resolved;
  if (resolved?.share?.made === 'card' && input.texts.home) {
    issues.push({
      id: 'home-image',
      severity: 'info',
      message: 'Links to your home page show your logo and site name',
      detail: 'Choose a social image to show something else.',
      jump: jump('social', 'social.image'),
    });
  }
  // One site name, for who can set it.
  const identity = input.site.identity;
  const others = identity.alternate_names ?? [];
  // The name the website node carries: its own, else the identity's.
  const website = identity.site_name || identity.name;
  if (input.can.site && website && info.site_name && website.toLowerCase() !== info.site_name.toLowerCase()) {
    const listed = others.some((one) => one.toLowerCase() === info.site_name.toLowerCase());
    if (!listed) {
      issues.push({
        id: 'home-site-name',
        severity: 'info',
        message: 'Your site has two names',
        // Five other names are all there may be.
        detail: `Search engines use one site name: your structured data says “${website}” and the site is named “${info.site_name}”. ${
          others.length < 5 ? `Add “${info.site_name}” as another name, or use one name in both.` : 'Use one name in both.'
        }`,
        jump: { scope: 'site', tab: 'identity', field: 'identity.alternate_names' },
        fix: others.length < 5 ? { label: `Add “${info.site_name}”`, site: { path: 'identity.alternate_names', value: [...others, info.site_name] } } : undefined,
      });
    }
  } else if (input.can.site && !identity.name && info.names_differ) {
    issues.push({
      id: 'home-site-name',
      severity: 'info',
      message: 'Your site name is translated',
      detail: 'Search engines use one site name per site. Give your identity one name for every language.',
      jump: { scope: 'site', tab: 'identity', field: 'identity.name' },
    });
  }
  return issues;
}

/**
 * The writing system of a title the bundled fonts can't draw, by name, or
 * '' when it is none of the usual ones. The fonts draw Latin, Greek,
 * Cyrillic, Arabic and Hebrew.
 */
function scriptOf(title: string): string {
  const scripts: [RegExp, string][] = [
    [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'Japanese'],
    [/\p{Script=Hangul}/u, 'Korean'],
    [/\p{Script=Han}/u, 'Chinese'],
    [/\p{Script=Thai}/u, 'Thai'],
    [/\p{Script=Devanagari}/u, 'Devanagari'],
    [/\p{Script=Bengali}/u, 'Bengali'],
    [/\p{Script=Tamil}/u, 'Tamil'],
    [/\p{Script=Armenian}/u, 'Armenian'],
    [/\p{Script=Georgian}/u, 'Georgian'],
    [/\p{Script=Ethiopic}/u, 'Ethiopic'],
  ];
  return scripts.find(([pattern]) => pattern.test(title))?.[1] ?? '';
}

/**
 * The stop date, AI use before its date, tags from the Metatag module, codes
 * the home page lacks and the Metatag module's image (seo-checks). Only a
 * passed stop date is counted.
 */
export function headRows(input: ChecksInput, Page: string): Issue[] {
  const { effective, resolved, site } = input;
  const rows: Issue[] = [];
  // Now, in the site's time zone (a day alone in tests).
  const now = input.today ?? nowIn(site.timezone);
  const day = now.slice(0, 10);
  const robots = resolved?.head.meta.find((row) => row.name === 'robots')?.content;
  // A linked date is the previewed item's, as the head carries it; a date
  // and time passes at that minute, a date at the end of its day.
  const stop = stopDay(effective.expires, robots);
  const passed = stop !== null && stopPassed(stop, now);
  // A stop date that follows a field passes item by item, as the type asks:
  // good to know for the previewed item, never a fix for the whole type.
  const linked = !!effective.expires && !('text' in effective.expires);
  if (stop && input.published && passed && linked) {
    rows.push({
      id: 'stop-passed-linked',
      severity: 'info',
      message: `Stopped showing after ${dayWords(stop)}`,
      detail: `The stop date follows a field, so each item leaves search after its own date. ${Page} has passed its date.`,
      jump: { scope: 'target', tab: 'search', field: 'expires' },
    });
  } else if (stop && input.published && passed) {
    rows.push({
      id: 'stop-passed',
      severity: 'fix',
      message: 'Remove the stop date',
      detail: `${Page} stopped showing in search after ${dayWords(stop)}.`,
      jump: { scope: 'target', tab: 'search', field: 'expires' },
      fix: { label: 'Remove the stop date', apply: (values) => ({ ...values, expires: undefined }) },
    });
  } else if (stop && !passed) {
    rows.push({
      id: 'stop-ahead',
      severity: 'info',
      message: `Stops showing after ${dayWords(stop)}`,
      detail: `After that, search engines are asked to stop showing ${Page.toLowerCase()}.`,
      jump: { scope: 'target', tab: 'search', field: 'expires' },
    });
  }
  if (aiUseNotYet(day) && aiUseContents(effective.robots).length) {
    rows.push({
      id: 'ai-use-not-yet',
      severity: 'info',
      message: `AI use is read from ${dayWords(AI_USE_FROM)}`,
      detail: 'Until then no search engine reads these settings.',
      jump: { scope: 'target', tab: 'search', field: effective.robots?.ai_answers && effective.robots.ai_answers !== 'allow' ? 'robots.ai_answers' : 'robots.ai_training' },
    });
  }
  const metatag = (resolved?.sources ?? []).filter((one) => one.source === 'metatag').map((one) => resolved!.head[one.list][one.index]);
  if (metatag.length) {
    const keys = metatag.map((row) => row.name ?? row.property ?? row.rel ?? '');
    rows.push({
      id: 'metatag-tags',
      severity: 'info',
      message: metatag.length === 1 ? '1 tag comes from the Metatag module' : `${metatag.length} tags come from the Metatag module`,
      detail: `${andList(keys)}. Turn ${metatag.length === 1 ? 'it' : 'any of them'} off in Other tags, or change ${metatag.length === 1 ? 'it' : 'them'} in the Metatag module.`,
      fix: { label: 'View output', output: true },
    });
  }
  if (input.can.site && (site.identity.verification ?? []).length && input.share && !input.share.home) {
    rows.push({
      id: 'verification-home',
      severity: 'info',
      message: 'Verification codes are not on the home page',
      detail: 'The home page is not a Canvas page or content shown through a content template, so SEO does not make its head. Services that check the home page will not find the codes.',
      jump: { scope: 'site', tab: 'identity', field: 'identity.verification' },
    });
  }
  // Not once the site has an image of its own for pages without one.
  const image = input.can.site && !(site.identity.share_fallback === 'image' && site.identity.default_image !== '') ? input.metatagImage : null;
  if (image) {
    rows.push({
      id: 'metatag-image',
      severity: 'info',
      message: "Pages no longer share the Metatag module's image",
      detail: 'SEO shares its own images. Use the Metatag image for pages without one.',
      jump: { scope: 'site', tab: 'identity', field: 'identity.share_fallback' },
      // A media item is chosen with it; an address that is none leads to
      // "Use this image", to choose it there.
      fix: {
        label: 'Use it for pages without an image',
        site: { path: 'identity.share_fallback', value: 'image', ...(image.media ? { also: { path: 'identity.default_image', value: image.media } } : {}) },
      },
    });
  }
  return rows;
}

/**
 * What site administrators learn about shared images: why none can be made,
 * an address visitors can't reach, an SVG logo, titles that can't be drawn,
 * one image for every page, a site image without alt text. Never counted.
 */
function sharingRows(input: ChecksInput, page: string): Issue[] {
  const { resolved, site } = input;
  const share = input.share;
  if (!input.can.site || !share) {
    return [];
  }
  const rows: Issue[] = [];
  const identity = site.identity;
  const at = (field: string): Jump => ({ scope: 'site', tab: 'identity', field });
  const siteImage = identity.share_fallback !== 'none' && identity.default_image !== '';
  if (share.missing) {
    rows.push({
      id: 'share-unmade',
      severity: 'info',
      message: "Shared images can't be made on this server",
      detail: `${
        share.missing === 'fonts' ? 'Its image library has no font support' : 'Its public files are not on its own disk'
      }, so links use ${siteImage ? "the site's image" : 'no image'}.`,
    });
  }
  if (share.host) {
    rows.push({
      id: 'share-host',
      severity: 'info',
      message: "Visitors' apps can't reach shared images",
      detail: `They are addressed at ${share.host}, where the frontend fetches Drupal. Have it fetch Drupal at its public address, or set Drupal's reverse proxy settings in settings.php.`,
    });
  }
  if (!share.missing && share.svg && (identity.logo !== '' || share.theme_logo)) {
    rows.push({
      id: 'share-svg',
      severity: 'info',
      message: 'Shared images show your initial because your logo is an SVG',
      detail: 'Choose a PNG version of the logo.',
      jump: at('identity.logo'),
    });
  }
  // The card was asked for and none could be drawn: its letters have no font.
  const own = resolved?.image && resolved.image.source !== 'site';
  if (!share.missing && resolved && identity.share_fallback === 'card' && !own && resolved.share?.made !== 'card' && input.texts.social_title) {
    // Not always a script: a title of emoji the fonts don't have is another.
    const script = scriptOf(input.texts.social_title);
    rows.push({
      id: 'share-script',
      severity: 'info',
      message: `Shared images can't be made for ${script ? `${script} titles` : 'this title'} yet`,
      detail: `Links to ${page} use ${resolved.image ? "the site's image" : 'no image'}.`,
    });
  }
  if (identity.share_fallback === 'image') {
    rows.push({
      id: 'share-one-picture',
      severity: 'info',
      message: 'Pages without an image share the same image',
      detail: 'A card made from each page\'s title tells links apart.',
      jump: at('identity.share_fallback'),
      fix: { label: 'Make one from the title', site: { path: 'identity.share_fallback', value: 'card' } },
    });
    if (identity.default_image && !share.site_alt.trim()) {
      rows.push({
        id: 'share-site-alt',
        severity: 'info',
        message: "The site's image has no alt text",
        detail: 'People who cannot see it get the site name instead. Add alt text to it in the media library.',
        jump: at('identity.default_image'),
      });
    }
  }
  return rows;
}

// Structured data: the verdicts' own words (search-features), what is left
// out and why, the rules of hand-added items, and what is not on the page.

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A short key for a text, the same for the same text. */
const hashOf = (text: string) => {
  let hash = 5381;
  for (let at = 0; at < text.length; at++) hash = (hash * 33 + text.charCodeAt(at)) | 0;
  return (hash >>> 0).toString(36);
};

/** "an image", or the label in lower case when the rules have no words for it. */
/**
 * What a missing fact is asked for as: "a country". A detail whose label
 * on this type differs from the fact's (a job's Description, not a
 * Summary) is asked for by its own label: "a description".
 */
export const needOf = (rules: SearchFeatures, path: string, label: string, own?: string) => {
  // A group is asked for by its name: the employer, the venue.
  const fact = rules.facts[path] ?? rules.facts[`${path}.name`] ?? rules.facts[path.split('.').pop()!];
  const a = (words: string) => (/s$/i.test(words) ? words.toLowerCase() : `${/^[aeiou]/i.test(words) ? 'an' : 'a'} ${words.toLowerCase()}`);
  if (own && fact && fact.label.toLowerCase() !== own.toLowerCase()) {
    return a(own);
  }
  return fact?.need ?? a(label);
};

/**
 * The sentence's last words while a kind chosen is withheld, asking for what
 * Checks asks for: "Not a job posting yet: it needs a description and an
 * employer."
 */
export function notYetText(registry: Registry, rules: SearchFeatures, typeId: string, keys: string[]): string {
  if (!keys.length) {
    return '';
  }
  const type = typeOf(registry, typeId);
  const own = (key: string) => type.props?.find((one) => one.key === key)?.label;
  const label = (key: string) => type.groups?.[key]?.label ?? own(key) ?? key;
  const name = registry[kindOfType(registry, typeId)]?.kind?.name ?? 'that';
  return `Not ${name} yet: it needs ${andList(keys.map((key) => needOf(rules, pathOf(rules, key), label(key), own(key))))}.`;
}

/** The words of a verdict the dialog shows in gray: it asks nothing of the editor here. */
export const QUIET = ['not_fit', 'not_here', 'retired', 'none', 'closed', 'elsewhere'];

/** The path a registry detail has in a node: "offers_price" is offers.price. */
const pathOf = (rules: SearchFeatures, key: string) =>
  rules.facts[key.replace(/_/g, '.')]
    ? key.replace(/_/g, '.')
    : (Object.entries(rules.props).find(([path, prop]) => prop === key && rules.facts[path])?.[0] ?? key.replace(/_/g, '.'));

/** What a value that does not fit must be, as the sentence that asks for it. */
const FITS: Record<string, string> = {
  currency: 'Use a currency code from the list, such as EUR',
  number: 'Use a number such as 49.90',
  date: 'Use a date',
  url: 'Use a full address that starts with https://',
  enum: 'Use one of the listed options',
};

/** Symbols that stand for a currency next to a price. */
const SYMBOLS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP', '¥': 'JPY' };

/** A number as written on a page: "2,500", "2.500,00", "49.90" or "49,9". */
function amountOf(text: string): number {
  const digits = text.replace(/\s/g, '');
  const last = Math.max(digits.lastIndexOf(','), digits.lastIndexOf('.'));
  // A separator followed by one or two digits is the decimal one.
  const decimal = last >= 0 && digits.length - last - 1 <= 2;
  const whole = decimal ? digits.slice(0, last) : digits;
  return Number(`${whole.replace(/[.,]/g, '')}${decimal ? `.${digits.slice(last + 1)}` : ''}`);
}

/** Every price the page shows: a number next to a currency, and its period. */
export function pagePrices(text: string): { amount: number; currency: string; period: 'month' | 'year' | null; shown: string }[] {
  const number = '\\d(?:[\\d.,\\s]*\\d)?';
  const money = '[€$£¥]|\\b[A-Z]{3}\\b';
  const found = [];
  for (const m of text.matchAll(new RegExp(`(${money})\\s?(${number})|(${number})\\s?(${money})`, 'gu'))) {
    const sign = m[1] ?? m[4];
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 16);
    const period = after.match(/^\s*(?:\/|per\b|a\b|each\b)\s*(month|mo\b|year|yr\b|annum)/i)?.[1].toLowerCase();
    found.push({
      amount: amountOf(m[2] ?? m[3]),
      currency: SYMBOLS[sign] ?? sign,
      period: period === undefined ? null : period.startsWith('m') ? ('month' as const) : ('year' as const),
      shown: m[0] + (period === undefined ? '' : ` a ${period.startsWith('m') ? 'month' : 'year'}`),
    });
  }
  return found;
}

/** Each locale's month names, one month each, the words its long dates join parts with ("de"), and its weekday names. */
const monthWords = new Map<string, { months: string[][]; connectors: string[]; weekdays: string[] }>();

function wordsOf(locale: string) {
  let words = monthWords.get(locale);
  if (!words) {
    const names: string[][] = Array.from({ length: 12 }, () => []);
    const connectors = new Set<string>();
    const weekdays = new Set<string>();
    try {
      const base = { calendar: 'gregory', numberingSystem: 'latn', timeZone: 'UTC' } as const;
      for (const style of [{ month: 'long' }, { month: 'short' }, { month: 'long', day: 'numeric' }, { month: 'short', day: 'numeric' }] as const) {
        const format = new Intl.DateTimeFormat(locale, { ...base, ...style });
        names.forEach((list, month) => list.push(...format.formatToParts(Date.UTC(2027, month, 12)).filter((part) => part.type === 'month').map((part) => normal(part.value))));
      }
      for (const part of new Intl.DateTimeFormat(locale, { ...base, dateStyle: 'long' }).formatToParts(Date.UTC(2027, 1, 12))) {
        if (part.type === 'literal' && /^[\p{L} ]+$/u.test(normal(part.value))) {
          connectors.add(normal(part.value));
        }
      }
      for (const weekday of ['long', 'short'] as const) {
        const format = new Intl.DateTimeFormat(locale, { ...base, weekday });
        for (let at = 0; at < 7; at++) {
          weekdays.add(normal(format.format(Date.UTC(2027, 1, 7 + at))));
        }
      }
    } catch {
      // A locale Intl refuses adds nothing.
    }
    // English adds what Intl never writes: "Sept", and "the 12th of February".
    if (locale.split(/[-_]/)[0].toLowerCase() === 'en') {
      names[8].push('sept');
      connectors.add('of');
    }
    // A name two months share names neither; "tháng 2" keeps its digit.
    const owners = (name: string) => names.filter((list) => list.includes(name)).length;
    const months = names.map((list) => [...new Set(list)].filter((name) => /\p{L}/u.test(name) && owners(name) === 1));
    // A weekday of two words stays (Portuguese). One that is also a month's
    // name stays too (Spanish "mar"): it is read only before a later day.
    // One with a digit (Vietnamese "th 2") goes: a number is never a weekday.
    words = { months, connectors: [...connectors], weekdays: [...weekdays].filter((name) => /^[\p{L} ]+$/u.test(name)) };
    monthWords.set(locale, words);
  }
  return words;
}

/** The compiled rule for a day and locales. */
const dateRules = new Map<string, RegExp>();

/** normal(), with a time of day as one word ("18:30" → "18h30"): its digits are never a day. */
export const normalDates = (text: string) => normal(text.replace(/(?<![\p{L}\p{N}.])(\d{1,2})[:.]([0-5]\d)(?!\.?\d|\.\s\d\d)/gu, '$1h$2'));

/**
 * Whether the page's text, already `normalDates()`ed, shows the day `value`
 * names (its first ten characters), as whole words, however the page writes
 * it: the month in words before or after the day, with a weekday, an
 * ordinal, a connector or the year (never another year), either end of a
 * range, in words or digits, with weekdays in it or not, year first, or
 * digits in either order. The time of day is never compared.
 */
export function dateOnPage(value: string, text: string, locales: string[]): boolean {
  const m = value.match(/^(\d{4})-(\d\d)-(\d\d)/);
  if (!m) {
    return false;
  }
  const key = `${m[0]} ${locales.join(' ')}`;
  let rule = dateRules.get(key);
  if (!rule) {
    const [year, month, day] = [m[1], +m[2], +m[3]];
    const either = (list: string[]) => `(?:${[...new Set(list)].map(escape).join('|')})`;
    const words = locales.map(wordsOf);
    const names = words.flatMap((one) => one.months[month - 1]);
    const connectors = words.flatMap((one) => one.connectors);
    const ord = '(?:st|nd|rd|th|er)?';
    const D = `0?${day}${ord}`;
    // One later day may stand before the month, after its weekday or not:
    // "12–14 February", "Friday 12 – Saturday 13 February", "12.–13.2.2027".
    const weekdays = words.flatMap((one) => one.weekdays);
    const W = weekdays.length ? `(?: ${either(weekdays)})?` : '';
    const later = day < 31 ? `(?:${W} 0?${either(Array.from({ length: 31 - day }, (_, at) => String(day + 1 + at)))}${ord})?` : '';
    const C = connectors.length ? `(?: ${either(connectors)})?` : '';
    // No other year in the next few words, also after a range end, a list
    // or a time: "February 12–14, 2026", "12 February, 18:00, 2026".
    const noOther = `(?!(?: \\S+){0,3}${C} (?!${year}(?: |$))\\d{4}(?: |$))`;
    // The year, or no year: never another one.
    const year4 = `(?:${C} ${year}|${noOther})`;
    // A month-first day followed by am or pm is a time.
    const dayEnd = '(?= |$)(?! (?:am|pm)(?: |$))';
    const M = names.length ? either(names) : null;
    // A month that follows a day belongs to it: "12 February 18:00" never
    // names the 18th. Unless that day has a month of its own ("Jan 30 – Feb
    // 12", "February 5, February 12"), or a year follows.
    // Only a day number is a day: the "00" of "19:00" is not.
    const own = `(?<!(?<!(?:^| )${either(words.flatMap((one) => one.months.flat()))})(?:^| )(?:0?[1-9]|[12]\\d|3[01])${ord}${C} )`;
    const forms = [
      ...(M
        ? [
            `${D}${later}${C} ${M}${year4}`,
            `${M} ${D}${dayEnd}${C} ${year}`,
            `${own}${M} ${D}${dayEnd}${noOther}`,
            // The end of a range written month first, with its year.
            `${M} \\d{1,2}${ord} ${D}${C} ${year}`,
            `${year}${C} ${M}${C} ${D}${dayEnd}`,
          ]
        : []),
      // ISO, also with its time: "2027-02-12T18:00".
      `${year} 0?${month} 0?${day}(?:t\\d\\d)?`,
      `0?${day}${later} 0?${month} (?:${year}|${year.slice(2)})`,
      `0?${month} 0?${day} (?:${year}|${year.slice(2)})`,
    ];
    rule = new RegExp(`(?:^| )(?:${forms.join('|')})(?= |$)`, 'u');
    dateRules.set(key, rule);
  }
  return rule.test(text);
}

const DATETIME = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/;

/** Minutes east of UTC. */
const offsetMinutes = (offset: string) => (offset === 'Z' ? 0 : (offset[0] === '-' ? -1 : 1) * (+offset.slice(1, 3) * 60 + +offset.slice(-2)));

/**
 * Whether one of the page's `time` elements names the day `value` names. A
 * time with an offset is moved to the value's own offset first, or, for a
 * value with none, to the site's time zone, where the head prints it.
 */
export function timeOnPage(value: string, times: string[], zone?: string): boolean {
  const own = value.match(/T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/)?.[1];
  return times.some((time) => {
    const m = time.trim().match(DATETIME);
    if (!m) {
      return false;
    }
    if (!m[6] || !(own || zone)) {
      return `${m[1]}-${m[2]}-${m[3]}` === value.slice(0, 10);
    }
    const at = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + (offsetMinutes(own ?? 'Z') - offsetMinutes(m[6])) * 60000);
    return (own ? at.toISOString() : nowIn(zone, at)).slice(0, 10) === value.slice(0, 10);
  });
}

/**
 * A file's own name: the part after the last slash, lower case. An image
 * style that converts the file adds its own extension: it is left out.
 */
export const fileName = (url: string) => {
  const path = url.split(/[?#]/)[0];
  let name = path.slice(path.lastIndexOf('/') + 1);
  try {
    name = decodeURIComponent(name);
  } catch {
    // Kept as written.
  }
  return name.toLowerCase().replace(/^(.+\.\w{3,4})\.(?:webp|avif|png|jpe?g)$/, '$1');
};

/** The library's images, the page's own first, then those picked in this session. */
export function rankImages<T extends { uuid: string; thumb: string }>(items: T[], pageImages: string[], picked: string[]): T[] {
  const onPage = new Set(pageImages.map(fileName));
  const rank = (item: T) => (onPage.has(fileName(item.thumb)) ? 2 : 0) + (picked.includes(item.uuid) ? 1 : 0);
  return [...items].sort((a, b) => rank(b) - rank(a));
}

/** The texts of a hand-added item that visitors should see, with what they are. */
function handTexts(node: unknown, out: { text: string; question: boolean }[] = [], depth = 0) {
  if (Array.isArray(node)) {
    node.forEach((item) => handTexts(item, out, depth));
  } else if (isNode(node)) {
    // A breadcrumb trail is the page's place in the site, which need not
    // show on it (decisions.md, item 18): its names are not looked for.
    if (([] as unknown[]).concat(node['@type']).includes('BreadcrumbList')) {
      return out;
    }
    const type = typeof node['@type'] === 'string' ? node['@type'] : '';
    // A page's own name is its title, not text on it.
    const page = depth === 0 && /Page$/.test(type);
    for (const key of page ? ['text'] : ['name', 'text', 'headline', 'description', 'reviewBody']) {
      const value = node[key];
      // A question's answer is often formatted: its words are what count.
      if (typeof value === 'string' && value.trim().length >= 3 && !/^https?:\/\//.test(value)) {
        out.push({ text: value.replace(/<[^>]*>/g, ' ').trim(), question: type === 'Question' && key === 'name' });
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (!key.startsWith('@') && typeof value === 'object') {
        handTexts(value, out, depth + 1);
      }
    }
  }
  return out;
}

/** The rating values and counts of a hand-added item. */
function ratings(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((item) => ratings(item, out));
  } else if (isNode(node)) {
    if (([] as unknown[]).concat(node['@type']).some((type) => typeof type === 'string' && /Rating$/.test(type))) {
      for (const key of ['ratingValue', 'reviewCount', 'ratingCount']) {
        if (typeof node[key] === 'string' || typeof node[key] === 'number') {
          out.push(String(node[key]));
        }
      }
    }
    Object.entries(node).forEach(([key, value]) => !key.startsWith('@') && ratings(value, out));
  }
  return out;
}

function structured(
  input: ChecksInput,
  at: { page: string; onPage: boolean; jump(tab: Tab, field: string): Jump; hidden: string[]; broken: string[] },
): Issue[] {
  const { effective, resolved, facts, registry, rules } = input;
  // A detail's Description is the head's description, as the dialog shows it.
  const lookup = detailLookup(input.lookup, input.texts.description, effective.description);
  const { page, onPage, hidden, broken } = at;
  const Page = page.charAt(0).toUpperCase() + page.slice(1);
  const issues: Issue[] = [];
  const schema = effective.schema ?? {};
  const type = typeOf(registry, schema.type);
  const typeId = schema.type && registry[schema.type] ? schema.type : 'WebPage';
  const props = type.props ?? [];
  // A group is named by its label ("Venue"), a detail by its own.
  const label = (key: string) => type.groups?.[key]?.label ?? props.find((prop) => prop.key === key)?.label ?? type.groups?.[key]?.shape ?? key;
  const prop = (key: string) => at.jump('schema', `schema.props.${key}`);
  const custom = at.jump('schema', 'schema.custom');
  const kind = registry[kindOfType(registry, typeId)].kind;
  // "The event", for a sentence.
  const The = `The ${(kind?.name ?? 'web page').replace(/^(a|an) /, '')}`;
  // The report describes the saved draft: it speaks for the type it was built as.
  const report = resolved?.schema.type === typeId ? resolved.schema : null;
  const graph = resolved?.head.script.find((script) => script.type === 'application/ld+json')?.textContent as { '@graph'?: Node[] } | undefined;
  const nodes = graph?.['@graph'] ?? [];
  const main = nodes.find((node) => node['@id'] === `${input.url}#primary`);
  const linkedEmpty = (key: string) => {
    const stored = schema.props?.[key];
    const path = `schema.props.${key}`;
    return !onPage && !!stored && 'source' in stored && !broken.includes(path) && !hidden.includes(path) &&
      resolve(stored, PROP_KINDS[props.find((item) => item.key === key)?.kind ?? 'text'], lookup).status !== 'ok';
  };
  const said = new Set<string>();

  if (report?.unknown_type) {
    issues.push({
      id: 'schema-unknown',
      severity: 'improve',
      message: 'Choose what this page is',
      detail: `It was described as “${report.unknown_type}”, which this site no longer knows. Search engines get a plain web page.`,
      jump: at.jump('schema', 'schema.type'),
    });
  }

  // Groups left out: what they miss, with what a feature asks of them, in
  // one row. A part asked for here is not asked for again by a verdict; a
  // part whose value does not fit is said where it is dropped.
  const droppedKeys = new Set((report?.dropped ?? []).map((one) => one.key));
  for (const { group, missing: left } of report?.incomplete ?? []) {
    const whole = type.groups?.[group];
    // An address in another group is that group's: "the venue's address".
    const { parent: owner } = whole ?? {};
    const gap = groupGap(type, group, { ...report!, incomplete: [{ group, missing: left }] }, rules);
    gap.missing.forEach((key) => said.add(key));
    const missing = gap.missing.filter((key) => !droppedKeys.has(key));
    if (!missing.length) {
      continue;
    }
    const to = missing.every((key) => !partNoun(props.find((one) => one.key === key), '').startsWith('the ')) ? '' : ` to the ${owner ? `${label(owner).toLowerCase()}'s address` : label(group).toLowerCase()}`;
    issues.push({
      id: `schema-incomplete:${group}`,
      severity: 'improve',
      message: `Add ${andList(missing.map((key) => partNoun(props.find((one) => one.key === key), label(key))))}${to}`,
      detail: gap.fors.length
        ? `Needed for ${andList(gap.fors)}.`
        : whole?.shape === 'address'
          ? 'An address needs a street or city, and a country.'
          : `${label(group)} is left out until then.`,
      jump: prop(missing[0]),
    });
  }
  // List items left out.
  for (const { key, count, reason } of report?.dropped_items ?? []) {
    const items = `${count} ${count === 1 ? 'item' : 'items'}`;
    issues.push({
      id: `schema-items:${key}:${reason}`,
      severity: reason === 'max' ? 'info' : 'improve',
      message:
        reason === 'max'
          ? `${label(key)}: ${items} over the limit left out`
          : reason === 'private'
            ? `${label(key)}: ${items} in private files left out`
            : reason === 'hidden'
              ? `${label(key)}: ${items} visitors may not see left out`
              : `${label(key)}: ${items} that ${count === 1 ? 'does' : 'do'} not fit left out`,
      detail: reason === 'hidden' ? 'A page visitors may not see is never named.' : 'The rest are used, in order.',
      jump: prop(key),
    });
  }
  // References that name a page instead of pointing at it.
  for (const { key, name } of report?.refs_inline ?? []) {
    issues.push({
      id: `schema-ref-name:${key}:${name}`,
      severity: 'info',
      message: `${label(key)}: “${name}” is named, not linked`,
      detail: `Its page is not described as one the ${label(key).toLowerCase()} can be. Describe it in its own SEO settings to link it.`,
      jump: prop(key),
    });
  }
  // The publisher by a Canvas page's default.
  for (const key of report?.defaults ?? []) {
    issues.push({
      id: `schema-default-site:${key}`,
      severity: 'info',
      message: `The ${label(key).toLowerCase()} is ${input.site.identity.name ? `${input.site.identity.name} (this site)` : 'this site'}`,
      detail: 'Nobody set it, so it is the site. Change it if someone else is.',
      jump: prop(key),
    });
  }
  // A time without its pair.
  for (const key of report?.unpaired ?? []) {
    const other = props.find((one) => one.key === key)?.pair;
    issues.push({
      id: `schema-unpaired:${key}`,
      severity: 'improve',
      message: `Add the ${label(other ?? key).toLowerCase()}, or give a total time instead`,
      detail: `${label(key)} is used only with the ${label(other ?? key).toLowerCase()}.`,
      jump: prop(other ?? key),
    });
  }
  // A linked time read as more than a day: its field may count in the
  // other unit.
  for (const one of props.filter((item) => item.unit && (item.units?.length ?? 0) > 1)) {
    const stored = schema.props?.[one.key];
    if (!stored || !('source' in stored)) {
      continue;
    }
    const found = resolve(stored, 'number', lookup);
    const unit = stored.unit ?? one.unit!;
    const minutes = Number(found.text) * (unit === 'hour' ? 60 : 1);
    const other = one.units!.find((item) => item !== unit);
    if (found.status === 'ok' && minutes > 24 * 60 && other) {
      issues.push({
        id: `schema-unit:${one.key}`,
        severity: 'improve',
        message: `Is ${one.label} in hours or minutes?`,
        detail: `It reads as ${durationText(String(Math.round(minutes)))}, more than a day.`,
        jump: prop(one.key),
        fix: {
          label: 'Change the unit',
          apply: (values) => ({
            ...values,
            schema: { ...values.schema, props: { ...values.schema?.props, [one.key]: { ...stored, unit: other } } },
          }),
          undo: () => `${one.label} in ${other}s`,
        },
      });
    }
  }
  if (report?.pay_order) {
    issues.push({
      id: 'schema-pay-order',
      severity: 'fix',
      message: 'Pay: From is more than Up to',
      detail: 'The pay is left out until From is no more than Up to.',
      jump: prop('baseSalary'),
    });
  }
  // A byline that may name several people.
  const author = schema.props?.author_name ?? schema.props?.author;
  const byline = author ? resolve(author, 'text', lookup) : null;
  if (byline?.status === 'ok' && author && 'source' in author && /\s(and|&)\s|,/.test(byline.text)) {
    issues.push({
      id: 'schema-byline',
      severity: 'info',
      message: 'The author may be several people',
      detail: 'If this names several people, link a field with one person per value.',
      jump: prop('author'),
    });
  }

  // Values that do not fit their kind: the field says why.
  for (const dropped of report?.dropped ?? []) {
    const item = props.find((one) => one.key === dropped.key);
    const stored = schema.props?.[dropped.key];
    const field = stored && 'source' in stored ? rowOf(lookup, stored)?.label : undefined;
    const withholds = !!report?.withheld?.dropped.includes(dropped.key);
    said.add(dropped.key);
    issues.push({
      id: `schema-dropped:${dropped.key}`,
      severity: withholds ? 'fix' : 'improve',
      message: `${item?.codes === 'country' ? 'Choose the country from the list' : (FITS[dropped.kind] ?? 'Use another value')}: ${field ? `the ${field} field` : label(dropped.key)} gives “${dropped.value}”.`,
      detail: withholds ? `${The} is left out until it is fixed.` : `${item?.label ?? dropped.key} is left out until then.`,
      jump: prop(dropped.key),
    });
  }

  // What withholds the main node.
  for (const key of report?.withheld?.missing ?? []) {
    const path = `schema.props.${key}`;
    said.add(key);
    // Linked: hidden for this item is said with its reference, empty is
    // said for this item. Nothing is missing from the template.
    if (hidden.includes(path)) {
      continue;
    }
    const stored = schema.props?.[key];
    const empty = !onPage && !!stored && 'source' in stored && !broken.includes(path);
    issues.push({
      id: `schema-required:${key}`,
      severity: 'fix',
      message: empty ? `${label(key)} is empty for ${page}` : `Add ${needOf(rules, pathOf(rules, key), label(key), props.find((one) => one.key === key)?.label)}`,
      detail: empty ? `${The} is left out for ${page}.` : `${The} is left out until it is filled in.`,
      jump: prop(key),
    });
  }

  // Asked for by a row above: itself, or the group it is part of.
  const groupOf = (key: string) => props.find((one) => one.key === key)?.group;
  const asked = (key: string) => said.has(key) || said.has(groupOf(key) ?? '') || (report?.incomplete ?? []).some((one) => one.group === groupOf(key));
  // A part of a group that is set, by its own name: "the venue's name".
  const helpName = (key: string) => {
    const part = props.find((one) => one.key === key);
    const set = !!part?.group && part.key !== part.group && Object.keys(schema.props ?? {}).some((one) => one === part.group || one.startsWith(`${part.group}_`));
    return set && part?.short ? `the ${label(part.group!).toLowerCase()}'s ${part.short.toLowerCase()}` : label(key);
  };

  // The verdicts. The page's own breadcrumb trail has two crumbs or more
  // (Resolver::breadcrumb()), so it never needs anything here.
  const verdicts = report?.features ?? [];
  const needs = new Map<string, { fact: FeatureFact; fors: string[]; feature: string | null; node?: string | null; at?: number }>();
  for (const verdict of verdicts) {
    // A trail added by hand beside the page's own is to remove, not to
    // complete (hand-trail below).
    if (secondTrail(report, verdict)) {
      continue;
    }
    const feature = verdict.feature === null ? undefined : rules.features[verdict.feature];
    const name = feature?.label ?? '';
    // What also helps, said once per feature, never counted.
    // In the form's order: the facts shown first, then the rest.
    const order = [...(type.main ?? []), ...props.map((one) => one.key)];
    const at = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
    const helps = (verdict.helps ?? [])
      // Only what this scope can fill, and never what a row above asks for
      // (an incomplete group's part).
      .filter((fact) => fact.prop && !linkedEmpty(fact.prop) && !asked(fact.prop) && offered(registry, typeId, fact.prop, input.scope) !== false)
      .sort((a, b) => at(a.prop!) - at(b.prop!));
    if (helps.length) {
      const named = helps.map((fact) => helpName(fact.prop!));
      issues.push({
        id: `feature-helps:${verdict.feature}`,
        severity: 'info',
        message: `Also helps the ${name.toLowerCase()}: ${named.join(', ')}.`,
        detail: `Adding ${named.length === 1 ? 'it' : 'them'} gives the ${name.toLowerCase()} more to show.`,
        jump: prop(helps[0].prop!),
      });
    }
    if (feature?.list && verdict.verdict === 'needs') {
      // A list page: what counts is how many of its pages are complete.
      const noun = registry[feature.list.of]?.label.toLowerCase() ?? 'item';
      issues.push({
        id: `feature-list:${verdict.feature}`,
        severity: 'improve',
        message: `${name}: ${verdict.count ?? 0} of the ${verdict.of ?? 0} linked pages ${verdict.count === 1 ? 'is a complete' : 'are complete'} ${verdict.count === 1 ? noun : `${noun}s`}`,
        detail: `It needs at least ${feature.list.min}: pages described as ${registry[feature.list.of]?.kind?.name ?? noun}, each with a summary.`,
        jump: prop(type.props?.find((one) => one.item === 'ListItem')?.key ?? 'items'),
      });
    } else if (verdict.verdict === 'needs') {
      for (const fact of verdict.missing ?? []) {
        const key = fact.prop ?? fact.site ?? `${verdict.node ?? verdict.at}:${fact.path}`;
        const entry = needs.get(key) ?? { fact, fors: [], feature: verdict.feature, node: verdict.node, at: verdict.at };
        entry.fors.push(feature?.for ?? name.toLowerCase());
        needs.set(key, entry);
      }
    } else if (verdict.verdict === 'not_fit') {
      const not = feature?.not_for?.find((one) => one.id === verdict.reason);
      issues.push({ id: `feature-not-fit:${verdict.feature}`, severity: 'info', message: `${name} doesn't fit: ${not?.reason ?? verdict.reason}`, detail: not?.why });
    } else if (verdict.verdict === 'closed') {
      // Still shipped; said once, where the date is changed.
      const not = feature?.not_for?.find((one) => one.id === 'closed');
      issues.push({
        id: `feature-closed:${verdict.feature}`,
        severity: 'info',
        message: `${name}: not shown, ${not?.reason ?? 'closed'} ${dateWords(verdict.date ?? '', input.ui) ?? verdict.date}`,
        detail: not?.why,
        jump: prop('validThrough'),
      });
    } else if (verdict.verdict === 'unanswered') {
      issues.push({
        id: `feature-unanswered:${verdict.feature}`,
        severity: 'info',
        message: `${name}: only if people buy it here`,
        detail: `Answer “${label('sold_here')}”.`,
        jump: prop('sold_here'),
      });
    } else if (verdict.verdict === 'retired') {
      issues.push({
        id: `feature-retired:${verdict.feature}:${verdict.node}`,
        severity: 'info',
        message: `${name}: ${retiredText(feature?.since, input.ui)}`,
        detail: 'Search engines no longer show it, whatever the page says.',
        jump: custom,
      });
    } else if (verdict.verdict === 'none' && type.primary_type && !report?.unaddressed) {
      // While the head carries no address, nothing tells search engines
      // anything: "Page addresses are left out" says so.
      issues.push({ id: 'feature-none', severity: 'info', message: `No search feature for ${kind?.name ?? 'this page'}`, detail: 'It still tells search engines what the page is about.' });
    }
  }
  for (const [key, { fact, fors, feature, node, at: place }] of needs) {
    // A part of a group withheld or incomplete is asked for by that row.
    if (fact.prop && (asked(fact.prop) || linkedEmpty(fact.prop) || hidden.includes(`schema.props.${fact.prop}`) || broken.includes(`schema.props.${fact.prop}`))) {
      continue;
    }
    // A site setting is for those who may change it.
    if (fact.site && !input.can.site) {
      continue;
    }
    // The rule's index is within its own feature's rules.
    const rule = fact.rule === undefined || feature === null ? undefined : rules.features[feature]?.rules?.[fact.rule];
    const need = rule?.need ?? needOf(rules, fact.path, fact.prop ? label(fact.prop) : fact.path, props.find((one) => one.key === fact.prop)?.label);
    const image = fact.prop && props.find((one) => one.key === fact.prop)?.kind === 'image';
    // A rule's need is no missing value: "a second named item" is for the
    // item as a whole, said for the item added by hand. So is a trail's:
    // a trail without named items needs them, as one of one item needs a
    // second. An item without an @id is found by its place in @graph.
    const handNode = node ? nodes.find((one): one is Record<string, unknown> => isNode(one) && one['@id'] === node) : place === undefined ? undefined : nodes[place];
    const handKind = isNode(handNode) && typeof handNode['@type'] === 'string' ? rules.labels?.[handNode['@type']]?.toLowerCase() : undefined;
    const trail = feature === 'breadcrumb' && !rule;
    const handRule = !fact.prop && !fact.site && (rule || trail) && handKind;
    issues.push({
      id: `feature-needs:${key}`,
      severity: 'improve',
      message: handRule ? `Add ${trail ? 'named items' : need} to your ${handKind}` : `Add ${need} for ${[...new Set(fors)].join(' and ')}`,
      detail: fact.prop || fact.site ? undefined : handRule ? `You added this ${handKind} by hand. It can show in results once it has ${trail ? 'two' : 'one'}.` : 'It is missing from an item you added by hand.',
      jump: fact.prop ? prop(fact.prop) : fact.site ? { scope: 'site', tab: 'identity', field: fact.site } : custom,
      fix: image ? { label: 'Choose an image', image: `schema.props.${fact.prop}` } : undefined,
    });
  }

  // A detail linked to a field the previewed item has empty: said for the
  // item, good to know, once.
  for (const verdict of verdicts) {
    for (const fact of [...(verdict.missing ?? []), ...(verdict.helps ?? [])]) {
      if (fact.prop && linkedEmpty(fact.prop) && !said.has(fact.prop) && !hidden.includes(`schema.props.${fact.prop}`)) {
        said.add(fact.prop);
        issues.push({
          id: `schema-empty:${fact.prop}`,
          severity: 'info',
          message: `${label(fact.prop)} is empty for ${page}`,
          detail: `It is left out for ${page}, and filled in wherever another ${inSentence(input.typeLabel)} has one.`,
          jump: prop(fact.prop),
        });
      }
    }
  }

  // Dates as linked values give them for this item, else their defaults.
  const date = (key: string) => {
    const own = resolve(schema.props?.[key], 'date', lookup);
    const fallback = props.find((item) => item.key === key)?.default;
    const value = own.status === 'ok' ? own.value : fallback ? resolve(fallback, 'date', lookup).value : '';
    return value === '' ? NaN : Date.parse(value);
  };
  for (const [later, earlier] of [
    ['dateModified', 'datePublished'],
    ['endDate', 'startDate'],
  ]) {
    if (date(later) < date(earlier)) {
      issues.push({
        id: `schema-dates:${later}`,
        severity: 'improve',
        message: `Move “${label(later)}” after “${label(earlier)}”`,
        detail: `“${label(later)}” is before “${label(earlier)}”.`,
        jump: prop(later),
      });
    }
  }

  // A product or a service named after the page.
  const title = lookup.facts.title?.value ?? '';
  if (input.scope === 'page' && ['Product', 'Service'].includes(typeId) && typeof main?.name === 'string' && title && normal(main.name) === normal(title)) {
    issues.push({
      id: 'schema-name-title',
      severity: 'improve',
      message: typeId === 'Product' ? 'Give the product its own name' : 'Give the service its own name',
      detail: 'The name is the page title.',
      jump: prop('name'),
    });
  }

  // The hand-added items.
  const home = input.home;
  // A review by its author, else the item by its name: two rows are told apart.
  const itemOf = (item: number) => {
    const entry = report?.nodes.find((one) => one.origin === 'hand' && one.item === item);
    const node = entry?.at === undefined ? undefined : nodes[entry.at];
    if (!isNode(node)) {
      return 'This item';
    }
    const author = isNode(node.author) && typeof node.author.name === 'string' ? node.author.name : '';
    const name = author ? `The review by ${author}` : itemName(node, input.rules);
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  for (const hit of report?.rules ?? []) {
    const shown = hit.value?.startsWith(`${input.url}#`) ? hit.value.slice(input.url.length) : hit.value;
    // Item -1: a module node with added details, told apart by its id and
    // opened in its Add details sheet.
    const short = hit.item < 0 && hit.node ? `#${hit.node.split('#').pop()}` : null;
    const at = short ? `${hit.item}:${short}` : String(hit.item);
    const whose = short ? (short === '#identity' ? "Your site's organization" : short === '#webpage' ? 'This page' : `This page's ${inSentence(input.typeLabel) || 'main thing'}`) : itemOf(hit.item);
    const jump = short ? extendJump(short) : custom;
    issues.push(
      hit.rule === 'own_reviews'
        ? { id: `hand-reviews:${at}`, severity: 'fix', message: 'No review stars for reviews of your own organization.', detail: `${whose}: search engines do not show review stars for reviews an organization publishes of itself. Ratings of other companies are fine.`, jump }
        : hit.rule === 'second_identity'
          ? { id: `hand-identity:${at}`, severity: 'improve', message: "Point to your site's organization instead", detail: `This is your site's organization. Point to it with “@id”: “${home}#identity” instead.`, jump }
          : hit.rule === 'dangling'
            ? { id: `hand-dangling:${at}:${shown}`, severity: 'improve', message: `Points to ${shown}, which isn't on this page`, detail: 'Add the item it points to, or point to one that is here.', jump }
            : { id: `hand-relative:${at}:${shown}`, severity: 'improve', message: `Use a full address for “${shown}”`, detail: 'Addresses in structured data start with https://.', jump },
    );
  }

  // The page's own trail and one added by hand compete: the own one stays.
  // Several are told apart by their crumbs.
  const handTrails = ownTrail(report)
    ? (report?.nodes ?? []).filter((entry) => entry.origin === 'hand' && entry.at !== undefined && isNode(nodes[entry.at]) && ([] as unknown[]).concat(nodes[entry.at]['@type']).includes('BreadcrumbList'))
    : [];
  // Each row keyed by the trail, not its place: when one goes, the next
  // keeps its row and the focus on it.
  const trailKeys = new Map<string, number>();
  for (const entry of handTrails) {
    const crumbs = trailName(nodes[entry.at!]);
    const key = entry.id ?? hashOf(JSON.stringify(nodes[entry.at!]));
    const seen = (trailKeys.get(key) ?? 0) + 1;
    trailKeys.set(key, seen);
    const removal = (values: SeoValues) => removeHand(values, [entry], input.url);
    issues.push({
      id: `hand-trail:${key}${seen > 1 ? `:${seen}` : ''}`,
      severity: 'improve',
      message: handTrails.length > 1 && crumbs ? `Remove the breadcrumb trail “${crumbs}” added by hand` : 'Remove the breadcrumb trail added by hand',
      detail: `${Page} already describes its trail, from where it sits in your site.`,
      jump: custom,
      // Only while the JSON-LD still holds the trail the report named.
      ...(removal(effective) && {
        fix: { label: 'Remove it', apply: (values: SeoValues) => removal(values) ?? values, undo: () => 'Removed the breadcrumb trail added by hand' },
      }),
    });
  }
  issues.push(...handReport(input, report, label, custom));
  // Components that were not read: told to those who build the site, as
  // something to know (nothing in this dialog changes them). Personalized
  // content gives its default case by design: not a row.
  if (input.can.site) {
    issues.push(
      ...skippedRows(
        (resolved?.schema.skipped_parts ?? []).filter((part) => part.reason !== 'personalized'),
        (owner) => (owner === 'template' ? `in the ${input.typeLabel} template` : `on ${page}`),
        Page,
      ),
    );
  }

  // What is not on the page. Never codes or identifiers; never defaults.
  if (!facts) {
    return issues;
  }
  const text = normal(facts.text);
  const onThePage = (value: string) => text.includes(normal(value));
  // A day, in the words of the dialog's dates, the item's and the site's
  // languages, and English; or in a time element.
  const locales = [...new Set([dateLocale(input.ui), input.langcode, ...Object.keys(input.languageNames ?? {}), 'en'])];
  const dates = normalDates(facts.text);
  const dateShown = (value: string) => dateOnPage(value, dates, locales) || timeOnPage(value, facts.times ?? [], input.site.timezone);
  // A value from a component is compared like a typed one: a component can
  // hold a value it does not show.
  for (const [key, { label: from, value }] of Object.entries(report?.from_components ?? {})) {
    if (normal(value) && !onThePage(value)) {
      issues.push({
        id: `schema-component-not-on-page:${key}`,
        severity: 'improve',
        message: `Couldn't find “${value.length > 60 ? `${value.slice(0, 60).trimEnd()}…` : value}” on this page`,
        detail: `It comes from the ${from} component. Put it on the page, or change the text in the component. Structured data should describe what visitors see.`,
        // Leads to the detail it fills, where this kind has one.
        jump: props.some((one) => one.key === key) ? prop(key) : undefined,
      });
    }
  }
  // The addresses with a part set here, by group: each is looked for once,
  // as a whole (below).
  const addresses = new Map<string, string[]>();
  for (const item of props) {
    const stored = schema.props?.[item.key];
    // A stored value: typed, linked or a fact named here; never a default.
    // Nor a part of an address linked to the very field part it follows by
    // default: judged as that default is, so the recommended step never
    // adds an issue. Any other link is judged as every link is.
    if (!stored || (item.default && 'source' in item.default && sameValue(stored, item.default))) {
      continue;
    }
    const address = addressGroupOf(item, type.groups);
    if (address) {
      addresses.set(address.group, [...(addresses.get(address.group) ?? []), address.part]);
      continue;
    }
    const shown = resolve(stored, PROP_KINDS[item.kind], lookup);
    if (shown.status !== 'ok') {
      continue;
    }
    const linked = 'source' in stored ? rowOf(lookup, stored)?.label : 'fact' in stored ? lookup.facts[stored.fact]?.label : undefined;
    const notFound = (what: string) => ({
      id: `schema-not-on-page:${item.key}`,
      severity: 'improve' as const,
      message: `Couldn't find ${what} on this page`,
      detail: `${linked ? `It comes from ${linked}. ` : ''}Structured data should describe what visitors see.`,
      jump: prop(item.key),
    });
    // Joined text is never on the page as it is: each field of a composition
    // is looked for on its own, typed words never, and the missing ones are
    // named with their values.
    if ('parts' in stored) {
      const form = formOf(`schema.props.${item.key}`);
      const missing = fieldsIn(stored.parts).flatMap((part) => {
        const one = resolve(part, form, lookup);
        // A field another detail holds whole is said there, once.
        const elsewhere = Object.entries(schema.props ?? {}).some(
          ([key, other]) => key !== item.key && !!other && sameValue(other, part as Value),
        );
        if (one.status !== 'ok' || elsewhere) {
          return [];
        }
        const row = 'source' in part ? rowOf(lookup, part) : undefined;
        const raw = 'fact' in part ? (lookup.facts[part.fact]?.value ?? '') : (row?.value ?? '');
        const dated = 'fact' in part ? part.fact === 'published' || part.fact === 'modified' : !!row?.kinds.includes('date') && !row.kinds.includes('text');
        const found =
          onThePage(one.text) ||
          // A field of several values: its first item, as the page lists them.
          (!!row?.many && !!raw && onThePage(raw)) ||
          (dated && !!raw && dateShown(raw));
        // A date is named by its day, as the dialog writes every date.
        const value = (dated && dateWords(raw.slice(0, 10), input.ui)) || (one.text.length > 40 ? `${one.text.slice(0, 40).trimEnd()}…` : one.text);
        return found ? [] : [`${tagOf(part, lookup)} (${value})`];
      });
      if (missing.length) {
        issues.push({ ...notFound(andList(missing)), detail: 'Structured data should describe what visitors see.' });
      }
      continue;
    }
    // Formatted text is compared, and quoted, as its words; a long value is
    // quoted by its start.
    const words = item.html ? plainText(shown.value) : shown.value;
    if (item.kind === 'text' && !item.pattern && normal(words) && !onThePage(words)) {
      issues.push(notFound(`“${words.length > 60 ? `${words.slice(0, 60).trimEnd()}…` : words}”`));
    } else if (item.kind === 'date' && !dateShown(shown.value)) {
      // The day looked for, as the dialog writes every date.
      issues.push(notFound(`the date ${dateWords(shown.value.slice(0, 10), input.ui) ?? shown.value}`));
    } else if (item.kind === 'image' && shown.image && facts.images && !facts.images.map(fileName).includes(fileName(shown.image.url ?? shown.image.thumb))) {
      issues.push(notFound(`the image “${shown.image.name}”`));
    } else if (item.key === 'offers_price' && Number.isFinite(Number(shown.value))) {
      // Only a number is compared: a draft that is not one ("Euro89") is the field's to say.
      const amount = Number(shown.value);
      const offers = isNode(main?.offers) ? main.offers : {};
      const currency = typeof offers.priceCurrency === 'string' ? offers.priceCurrency : '';
      const billing = isNode(offers.priceSpecification) ? offers.priceSpecification.billingDuration : undefined;
      const period = billing === 'P1M' ? 'month' : billing === 'P1Y' ? 'year' : null;
      const all = pagePrices(facts.text).filter((one) => one.amount === amount);
      const prices = all.filter((one) => !currency || one.currency === currency);
      if (!prices.some((one) => one.period === period)) {
        const price = currency ? new Intl.NumberFormat(input.ui, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount) : String(amount);
        const as = period === null ? 'a one-time price' : `a price a ${period}`;
        // Shown with a period the price does not have: Billed says it.
        const billed = prices.length > 0 && prices[0].period !== null && props.some((one) => one.key === 'billing');
        // The same amount in another currency: Currency says it.
        const other = prices.length === 0 ? all[0] : undefined;
        issues.push({
          ...notFound(price),
          message: prices.length
            ? `Couldn't find ${price} as ${as} on this page: it says ${prices[0].shown}.`
            : other
              ? `Couldn't find ${price} on this page: it says ${other.shown}.`
              : `Couldn't find ${price} on this page`,
          ...(billed && { detail: `If it is paid every month or year, say so in ${label('billing')}.`, jump: prop('billing') }),
          ...(other && { detail: `If the price is in another currency, choose it in ${label('offers_priceCurrency')}.`, jump: prop('offers_priceCurrency') }),
        });
      }
    }
  }
  // An address is on the page when its street or its city is: a page rarely
  // prints a postal code or a country, and they alone are never looked for.
  // One issue per address, on the first of its street and city set here.
  for (const [group, set] of addresses) {
    const judged = (['streetAddress', 'addressLocality'] as const).filter((part) => set.includes(part));
    if (!judged.length) {
      continue;
    }
    // A composed street ("{line 1}, {line 2}") is looked for by its fields.
    const texts = (value: Value | undefined) =>
      !value
        ? []
        : ('parts' in value ? fieldsIn(value.parts) : [value]).map((piece) => resolve(piece as Value, 'text', lookup)).filter((one) => one.status === 'ok' && normal(one.text)).map((one) => one.text);
    // Each as the head reads it: set here, else (unset, or linked to a field
    // that is empty) the field it follows.
    const words = (['streetAddress', 'addressLocality'] as const).flatMap((part) => {
      const item = props.find((one) => one.key === `${group}_${part}`);
      if (!item) {
        return [];
      }
      const stored = texts(schema.props?.[`${group}_${part}`]);
      return stored.length ? stored : texts(item.default);
    });
    if (!words.length || words.some(onThePage)) {
      continue;
    }
    const { parent: owner, label: own } = type.groups?.[group] ?? {};
    issues.push({
      id: `schema-not-on-page:${group}`,
      severity: 'improve',
      message: `Couldn't find ${owner ? `the ${label(owner).toLowerCase()}'s address` : `the ${(own ?? 'address').toLowerCase()}`} on this page`,
      detail: 'Neither its street nor its city is on the page. Structured data should describe what visitors see.',
      jump: prop(`${group}_${judged[0]}`),
    });
  }
  /** Where a value is in an item, dotted: the row a jump opens on. */
  const valuePath = (value: unknown, wanted: string, at: string[] = []): string | null => {
    if (Array.isArray(value)) {
      for (const one of value) {
        const found = valuePath(one, wanted, at);
        if (found !== null) return found;
      }
    } else if (isNode(value)) {
      for (const [key, one] of Object.entries(value)) {
        const found = key.startsWith('@') ? null : valuePath(one, wanted, [...at, key]);
        if (found !== null) return found;
      }
    } else if ((typeof value === 'string' || typeof value === 'number') && String(value).trim() === wanted.trim()) {
      return at.join('.');
    }
    return null;
  };
  const rowJump = (item: number | undefined, node: unknown, value: string): Jump => {
    const path = item === undefined ? null : valuePath(node, value);
    return path === null ? custom : { ...custom, at: { item: item!, path } };
  };
  for (const entry of report?.nodes ?? []) {
    const node = entry.origin === 'hand' && entry.at !== undefined ? nodes[entry.at] : undefined;
    if (!node) {
      continue;
    }
    // A field or media name kept as text (inside other text) is never on the page as written.
    const lost = handTexts(node).filter((one) => normal(one.text) && !/\{(field|media)\.[^}]+\}/.test(one.text) && !onThePage(one.text));
    if (lost.length) {
      const first = lost[0];
      issues.push({
        id: `hand-hidden:${entry.item}`,
        severity: 'fix',
        message: `Couldn't find ${first.question ? 'the question ' : ''}“${first.text.length > 80 ? `${first.text.slice(0, 80)}…` : first.text}” on this page`,
        detail: `Search engines ask that structured data only describes what visitors can see, and pages that break this can lose their search features.${lost.length > 1 ? ` ${lost.length === 2 ? "One more isn't" : `${lost.length - 1} more aren't`} on the page either.` : ''}`,
        jump: rowJump(entry.item, node, first.text),
        // Only while the JSON-LD still holds the item the report named.
        ...(leaveOut(effective, entry, input.url, input.moduleIds) && {
          fix: {
            label: "Leave it out until it's on the page",
            apply: (values) => leaveOut(values, entry, input.url, input.moduleIds)?.values ?? values,
            undo: (values) => leftOutText(leaveOut(values, entry, input.url, input.moduleIds)),
          },
        }),
        recheck: 'Check again',
      });
    }
    for (const value of ratings(node)) {
      if (!new RegExp(`(^|[^\\d.,])${escape(value.trim()).replace(/\\\./g, '[.,]')}($|[^\\d])`).test(facts.text)) {
        issues.push({
          id: `hand-rating:${entry.item}:${value}`,
          severity: 'improve',
          message: `Couldn't find the rating ${value} on this page`,
          detail: 'Show the rating on the page, or leave it out.',
          jump: rowJump(entry.item, node, value),
        });
        break;
      }
    }
  }
  return issues;
}

/** "Not shown since 7 May 2026", or without a dated changelog entry, "No longer shown". */
export const retiredText = (since: string | undefined, ui: string) =>
  since ? `Not shown since ${dateWords(since, ui)}` : 'No longer shown';

/**
 * What became of hand-added JSON-LD and added details: clashes, names inside
 * text, links that gave nothing, structured data left out, a main thing not
 * used, a translation without the source's items, text not saved.
 */
/** A jump to a module node's added details: the sheet opens on the row. */
const extendJump = (node: string, path?: string): Jump => ({
  ...(node === '#identity' ? { scope: 'site' as const, field: 'schema.extend.#identity' } : { scope: 'target' as const, field: `schema.extend.${node}` }),
  tab: 'schema',
  ...(path !== undefined && { at: { item: 0, path } }),
});

/** A prop's name as words: "monthlyPrice" reads "Monthly price". */
const propWords = (prop = '') => {
  const words = prop.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/**
 * The components that were not read, for those who build the site: never
 * counted. Copies of one component skipped for one reason in one place are
 * one row that says how many: a row per copy would say the same thing again.
 * Every row is one statement, what is left out (or couldn't be read) and
 * where; its detail says why and, where there is one, the remedy.
 *
 * `where` words an owner: "on this page", "in the Article template".
 */
export function skippedRows(parts: SkippedPart[], where: (owner: SkippedPart['owner']) => string, Page = 'This page'): Issue[] {
  const groups = new Map<string, SkippedPart[]>();
  for (const part of parts) {
    // The version stays out: a hash means nothing to read.
    const key = `${part.component}:${part.reason}:${part.prop ?? ''}:${part.owner ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }
  return [...groups].map(([key, [part, ...more]]) => {
    const name = part.label || part.component || 'component';
    const one = more.length === 0;
    const times = one ? '' : ` in ${more.length + 1} places`;
    const place = where(part.owner);
    const prop = propWords(part.prop);
    const id = `component-skipped:${key}`;
    switch (part.reason) {
      case 'prop-missing':
        return {
          id,
          severity: 'info',
          message: `The ${name}'s ${prop.toLowerCase()} ${place} is left out${times}`,
          detail: `${one ? 'The component is an older version' : 'The components are older versions'} without “${prop}”. Replace ${one ? 'it' : 'them'} with the current version.`,
        };
      case 'access':
        return {
          id,
          severity: 'info',
          message: `The ${name}'s ${prop.toLowerCase()} ${place} is left out${times}`,
          detail: "Visitors can't see it.",
        };
      case 'cacheability':
        return {
          id,
          severity: 'info',
          // The trail is no component (Resolver::trail()).
          message: !part.uuid && part.component === 'breadcrumb' ? `${Page}'s breadcrumb trail is left out` : `The ${name} ${place} is left out${times}`,
          detail: 'What it shows changes for each visitor, or over time.',
        };
      default:
        return {
          id,
          severity: 'info',
          message: part.uuid
            ? `The ${name} ${place} couldn't be read${times}`
            : // The trail is no component (Resolver::trail()).
              part.component === 'breadcrumb'
              ? `${Page}'s breadcrumb trail couldn't be read`
              : `${Page}'s components couldn't be read`,
          detail: 'Details are in the site log. The rest of the page is described as usual.',
        };
    }
  });
}

function handReport(input: ChecksInput, report: Resolved['schema'] | null, label: (key: string) => string, custom: Jump): Issue[] {
  const issues: Issue[] = [];
  const schema = input.effective.schema ?? {};
  const itemJump = (item: number | undefined, path: string): Jump => (item === undefined ? custom : { ...custom, at: { item, path } });
  for (const clash of report?.clashes ?? []) {
    const from = clash.prop ? `the ${label(clash.prop)} field` : clash.node === '#identity' ? 'the site settings' : 'the page';
    issues.push({ id: `extend-clash:${clash.node}:${clash.path}`, severity: 'improve', message: `“${clash.path}” comes from ${from}, so the added value isn't used`, detail: 'Remove it from the added details, or change it where it comes from.', jump: extendJump(clash.node, clash.path) });
  }
  // A field or media name inside other text is kept as text.
  const texts: [string, string | undefined, Jump][] = [['custom', schema.custom, custom], ...Object.entries(schema.extend ?? {}).map(([node, text]) => [node, text, extendJump(node)] as [string, string | undefined, Jump])];
  for (const [where, text, jump] of texts) {
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      continue;
    }
    const walk = (value: unknown, at: string[]) => {
      if (Array.isArray(value)) value.forEach((one, index) => walk(one, Array.isArray(data) && at.length === 0 ? [] : [...at, String(index)]));
      else if (isNode(value)) Object.entries(value).forEach(([key, one]) => walk(one, [...at, key]));
      else if (typeof value === 'string' && /\{(field|media)\.[^}]+\}/.test(value) && !/^\{(field|media)\.[^}]+\}$/.test(value)) {
        issues.push({ id: `hand-inside:${where}:${at.join('.')}`, severity: 'improve', message: 'This name is only filled when it is the whole value.', detail: `“${at.filter((one) => !/^\d+$/.test(one)).join(' › ')}”: ${value}`, jump });
      }
    };
    walk(data, []);
  }
  const thing = input.scope === 'page' ? 'page' : inSentence(input.typeLabel);
  // The module's nodes by their short id, in words: "the product".
  const node = (short: string) => (short === '#identity' ? "the site's organization" : short === '#webpage' ? 'the page' : short === '#primary' ? `the ${inSentence(input.typeLabel) || 'main thing'}` : short === '#logo' ? 'the logo' : 'the item it points to');
  for (const entry of report?.empty ?? []) {
    const field = input.lookup.sources.find((row) => row.field === linkedField(entry.name) && row.path.length === 1)?.label ?? linkedField(entry.name);
    issues.push({
      id: `hand-empty:${entry.extend ?? entry.item ?? ''}:${entry.path}`,
      severity: 'improve',
      message: emptyWords(entry, { field: () => field, thing, rules: input.rules, node }),
      detail: entry.status === 'absent' ? `“${entry.path}” points to ${node(`#${entry.name.split('#').pop()}`)}.` : `“${entry.path}” is linked to ${/^media\./.test(entry.name) ? 'an image' : field}.`,
      jump: entry.extend ? extendJump(entry.extend, entry.path) : itemJump(entry.item, entry.path),
    });
  }
  if (report?.over) {
    issues.push({ id: 'hand-over', severity: 'fix', message: 'Your own JSON-LD was left out: the structured data would be over 256 KB.', detail: 'The other tags are still output. Link fewer long values, or add fewer items.', jump: custom });
  }
  if (report?.unencodable) {
    issues.push({
      id: 'schema-unencodable',
      severity: 'fix',
      message: "The structured data was left out: it can't be written out.",
      detail: `The other tags are still output.${schema.custom || schema.extend ? ' Check your own JSON-LD and added details.' : ''}`,
      jump: custom,
    });
  }
  if (report?.unaddressed) {
    issues.push({
      id: 'unaddressed',
      severity: 'fix',
      // Said to editors, who can't fix it: the setting is named only in the
      // status report row.
      message: 'Page addresses are left out',
      detail:
        "Visitors can't reach the site's public address, so links to this page, share links, language links and structured data are left out. An administrator can fix this; the status report says how.",
    });
  }
  if (report?.main?.ignored) {
    issues.push(
      report.main.ignored === 'kind'
        ? { id: 'hand-main-kind', severity: 'info', message: "Your own main thing isn't used", detail: 'Only a plain web page can have a hand-added main thing.', jump: custom }
        : { id: 'hand-main-absent', severity: 'improve', message: "The main thing you marked isn't on this page", detail: 'Mark another item, or put it back.', jump: custom },
    );
  }
  if (input.source && input.source.count > 0 && !schema.custom) {
    issues.push({
      id: 'hand-translation',
      severity: 'info',
      message: `The ${input.source.language} version has ${input.source.count} hand-added ${input.source.count === 1 ? 'item' : 'items'} this translation doesn't.`,
      detail: 'Copy them in Add your own JSON-LD, then translate their text.',
      jump: custom,
    });
  }
  if (input.refused) {
    issues.push({ id: 'hand-refused', severity: 'fix', message: 'An item of your own JSON-LD is left out: it has a problem', detail: input.refused, jump: custom });
  }
  if (input.unsaved) {
    issues.push({ id: 'hand-unsaved', severity: 'fix', message: 'Not saved: your own JSON-LD has a problem', detail: 'Open it to fix the problem, or discard the change.', jump: custom });
  }
  return issues;
}

/** What the bar says once a hand-added item is left out. */
export const leftOutText = (done: { id: string; given: boolean } | null) =>
  !done ? '' : done.given ? `Gave the item the id ${done.id} so it can be left out.` : 'Left out until it is on the page';

/** The field a link names: "field.field_score.value" is "field_score". */
const linkedField = (name: string): string => name.replace(/^field\./, '').split('.')[0];

/**
 * A hand-added value its link left empty for the item checked: "Byline
 * is hidden for this book review, so its author is left out." `field` names
 * a field by its machine name; `node` a node of the module's by its short
 * id ("the product"), for a reference to one that is not output.
 */
export function emptyWords(entry: { path: string; name: string; status: string }, ctx: { field(name: string): string; thing: string; rules: SearchFeatures; node?(short: string): string }): string {
  const parts = entry.path.split('.').filter((part) => !/^\d+$/.test(part));
  // What goes: the object the value was in ("its rating"), else the value
  // itself ("its item reviewed").
  const what = parts.length > 1 ? detailLabel(parts[parts.length - 2], ctx.rules).toLowerCase().split(' ').pop()! : detailLabel(parts[0] ?? 'value', ctx.rules).toLowerCase();
  if (entry.status === 'absent') {
    const short = `#${entry.name.split('#').pop()}`;
    const named = ctx.node?.(short) ?? 'The item it points to';
    return `${named.charAt(0).toUpperCase()}${named.slice(1)} isn't output here, so its ${what} is left out.`;
  }
  const field = /^media\./.test(entry.name) ? 'The image' : ctx.field(linkedField(entry.name));
  switch (entry.status) {
    case 'hidden':
      return `${field} is hidden for this ${ctx.thing}, so its ${what} is left out.`;
    case 'gone':
      return `${field} is gone, so its ${what} is left out.`;
    case 'broken':
      return `${field} can't be read for this ${ctx.thing}, so its ${what} is left out.`;
    default:
      return `No ${field} for this ${ctx.thing}, so its ${what} is left out.`;
  }
}

/**
 * The stage's one line about the page: the most serious issue of a fact
 * that could not be found on the page.
 */
export const stageMatch = (issues: Issue[]) => {
  const found = issues.filter((issue) => /^(schema-not-on-page|hand-hidden|hand-rating):/.test(issue.id));
  return found.find((issue) => issue.severity === 'fix') ?? found[0];
};

/** The words of a verdict: "Needs an image", "Doesn't fit: a recurring price". */
/** "page", or the previewed node's kind in a template's view ("article"). */
export const scopeNoun = (server: Pick<StatePayload, 'target'>) => (server.target?.scope === 'template' ? inSentence(server.target.label) : 'page');

/**
 * A proof's words in the scope's noun: where its feature shows, and, for the
 * page's own trail, that it moves with the page (seo-checks "The trail's
 * proof").
 */
export function proofWords(server: Pick<StatePayload, 'target'>, where: string): { where: string; trail: string } {
  const noun = scopeNoun(server);
  return { where: where.replace(/\bthe page\b/, `the ${noun}`), trail: `It changes when the ${noun} moves.` };
}

export function verdictText(server: StatePayload, verdict: Verdict, emptyFor?: (prop: string) => string | null): string {
  const rules = server.search_features;
  const feature = verdict.feature ? rules.features[verdict.feature] : undefined;
  switch (verdict.verdict) {
    case 'ready':
      return feature?.list && verdict.count !== undefined ? `Can show: ${verdict.count} ${server.registry[feature.list.of]?.label.toLowerCase() ?? 'item'}${verdict.count === 1 ? '' : 's'}` : 'Can show';
    case 'complete':
      return 'Complete';
    case 'unanswered':
      return 'Only if people buy it here';
    case 'not_fit':
      return `Doesn't fit: ${feature?.not_for?.find((one) => one.id === verdict.reason)?.reason ?? verdict.reason}`;
    case 'not_here':
      return 'Not shown here';
    case 'retired':
      return retiredText(feature?.since, server.ui);
    case 'none':
      return 'No search feature';
    case 'not_needed':
      // A trail added by hand beside the page's own (secondTrail()).
      return `Not needed: the ${scopeNoun(server)} already describes its trail`;
    case 'closed':
      // Still shipped: shown again once the closing date moves.
      return `Not shown: ${feature?.not_for?.find((one) => one.id === 'closed')?.reason ?? 'closed'} ${dateWords(verdict.date ?? '', server.ui) ?? verdict.date}`;
    case 'elsewhere':
      // Shown only from a list page: nothing to add here.
      return `Needs ${feature?.elsewhere ?? 'a list page'}`;
    default: {
      const first = verdict.missing?.[0];
      // A list: how many of the pages it links count.
      if (feature?.list && verdict.count !== undefined) {
        const noun = server.registry[feature.list.of]?.label.toLowerCase() ?? 'item';
        const many = (count: number) => `${count} ${noun}${count === 1 ? '' : 's'}`;
        // Nothing linked yet: the need alone.
        if (!verdict.of) return `Needs at least ${many(feature.list.min)}`;
        return `Needs at least ${many(feature.list.min)}: ${verdict.count} of the ${verdict.of} linked pages ${verdict.count === 1 ? 'is a complete' : 'are complete'} ${verdict.count === 1 ? noun : `${noun}s`}`;
      }
      if (!first) {
        return 'Needs more';
      }
      // A value of another shape: "Needs item reviewed as an organization".
      const shaped = shapeNeed(verdict, rules);
      if (shaped) {
        return shaped;
      }
      // A linked detail the previewed item has empty: said for the item.
      const empty = first.prop ? emptyFor?.(first.prop) : null;
      if (empty) {
        return `Needs ${empty}`;
      }
      const rule = first.rule === undefined ? undefined : feature?.rules?.[first.rule];
      // A part of a group is worded by its own name: "a country"; a detail
      // by its label on this type: "a description".
      const own = first.prop ? server.registry[server.resolved?.schema.type ?? '']?.props?.find((one) => one.key === first.prop)?.label : undefined;
      const need = rule?.need ?? needOf(rules, first.path, first.path, own);
      // A rule on a fact already asked for is the same need: "items with a
      // name", never "and 1 more".
      const more = new Set((verdict.missing ?? [first]).map((fact) => fact.path)).size - 1;
      // Set, but not one of the list's ("Finland" for a country): chosen.
      const listed = !!first.prop && !!server.resolved?.schema.dropped?.some((one) => one.key === first.prop);
      return `Needs ${need}${listed ? ' from the list' : ''}${more ? ` and ${more} more` : ''}`;
    }
  }
}

/** A feature line in words: "Merchant listing doesn't fit: a recurring price". */
export const lineName = (label: string, words: string) =>
  words.startsWith("Doesn't fit") ? `${label} doesn't fit${words.slice(11)}` : `${label}: ${words}`;

/**
 * Whether a verdict's node is one of the module's own, by its full id: a
 * hand-added item may end in the same fragment ("…/other#breadcrumb").
 */
export const isOwnNode = (nodes: GraphNode[] | undefined, id: string | null | undefined) =>
  !!id && !!nodes?.some((node) => node.id === id && node.origin !== 'hand');
