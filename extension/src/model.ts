// Pure logic: no DOM, no network, no host. Everything here runs in vitest's
// node environment. cascade(), plain() and texts() mirror the PHP class
// Values and are pinned to it by tests/fixtures/text-cases.json.
import currencyCodes from '../../data/currencies.json';
import { ApiError } from './api';
import type { EditorToken, HostContext } from './host';
import { durationText, groupLine, hoursLine, parseHours } from './controls';
import { dateWords } from './readback';
import { tagIdentity } from './tags';
import { set as setJson, value as readJson } from './custom/doc';
import { MODULE_IDS } from './custom/validate';
import {
  type Form,
  inSentence,
  type Lookup,
  type ShownImage,
  rowOf,
  resolve,
  sameValue,
  textOf,
} from './values';
import type {
  Action,
  AiOffReason,
  Edits,
  FactInfo,
  Identity,
  Measurer,
  Pending,
  Registry,
  Resolved,
  Robots,
  SchemaProp,
  Scope,
  SchemaType,
  SearchFeatures,
  SeoValues,
  ShareSample,
  SiteSettings,
  Source,
  State,
  StatePayload,
  SuggestField,
  Target,
  Tab,
  TagRow,
  Texts,
  Value,
  Verdict,
} from './types';

export type { ShownImage } from './values';

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a map is one value: typed text, a fact, a media item, a link or a composition. */
const isValue = (value: Obj) => {
  const keys = Object.keys(value);
  return keys.length === 1 && ['text', 'fact', 'media', 'source', 'parts'].includes(keys[0]);
};

// The type registry and the search features come with the state, in the
// dialog's language (ApiController::state()).

/** A registry type, or the web page for one the registry does not have. */
export const typeOf = (registry: Registry, id: string | undefined): SchemaType =>
  (id !== undefined && registry[id]) || registry.WebPage;

/** The type whose kind a type is: itself, or the one it is a variant of. */
export const kindOfType = (registry: Registry, id: string | undefined): string => {
  const type = id !== undefined && registry[id] ? id : 'WebPage';
  return registry[type].variant_of ?? type;
};

/** "Euro · EUR", in the dialog's language: a symbol can stand for several. */
export function currencyName(code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'currency' }).of(code) ?? code;
    return name === code ? code : `${name.charAt(0).toUpperCase()}${name.slice(1)} · ${code}`;
  } catch {
    return code;
  }
}

const currencyLists = new Map<string, (readonly [string, string])[]>();

/** Every currency a price may be in, by its name in the dialog's language. */
export function currencyOptions(locale: string): (readonly [string, string])[] {
  let list = currencyLists.get(locale);
  if (!list) {
    list = (currencyCodes as string[])
      .map((code) => [code, currencyName(code, locale)] as const)
      .sort((a, b) => a[1].localeCompare(b[1], locale));
    currencyLists.set(locale, list);
  }
  return list;
}

/**
 * The currencies to choose from: those in use here, then the most common,
 * then every other by name.
 */
export function currencyChoices(locale: string, inUse: (string | undefined)[]) {
  const all = currencyOptions(locale);
  const first = [...new Set([...inUse, 'EUR', 'USD', 'GBP'])];
  const common = first.flatMap((code) => all.filter(([one]) => one === code));
  return { common, rest: all.filter((one) => !common.includes(one)) };
}

/** The kinds, in their order; on a scope, those it offers. */
export const kinds = (registry: Registry, scope?: 'page' | 'template'): string[] =>
  Object.keys(registry)
    .filter((id) => registry[id].kind && !(scope && registry[id].scopes?.[scope]))
    .sort((a, b) => registry[a].kind!.order - registry[b].kind!.order);

/** Whether a type, or one of its details, is offered on a scope. As SchemaGraph::offered(). */
export function offered(registry: Registry, type: string, key: string | null, scope: 'page' | 'template'): boolean {
  const entry = registry[type];
  if (!entry || entry.scopes?.[scope]) {
    return false;
  }
  if (key === null) {
    return true;
  }
  const prop = entry.props?.find((one) => one.key === key);
  return !!prop && !prop.scopes?.[scope];
}

/** "Merchant listing", or the feature id when the rules have none. */
export const featureLabel = (rules: SearchFeatures, feature: string | null) =>
  feature === null ? '' : (rules.features[feature]?.label ?? feature);

/**
 * Where a description nobody typed comes from, in words: the site's
 * description on the home page, else the page's own text; undefined for a
 * typed one (seo-checks "The site's description on the home page").
 */
export const descriptionSource = (fact: Pick<FactInfo, 'derived' | 'site'> | undefined): string | undefined =>
  fact?.derived ? (fact.site ? "From the site's description" : "From the page's text") : undefined;

/**
 * The description is the one the module writes from the page's own text:
 * none is typed, nor linked to anything else. Not the editor's to shorten.
 */
export const derivedDescription = (fact: Pick<FactInfo, 'derived'> | undefined, value: Value | undefined): boolean =>
  !!fact?.derived && (!value || ('fact' in value && value.fact === 'description'));

/** The page's own breadcrumb trail, as it ships: its report node, found by its origin, never by its address. */
export const ownTrail = (report: Resolved['schema'] | null | undefined) =>
  report?.nodes.find((node) => node.origin === 'page' && node.type === 'BreadcrumbList' && node.at !== undefined);

/**
 * A breadcrumb verdict of a trail added by hand beside the page's own, as a
 * top-level item: not needed, and to remove (checks.ts `hand-trail`). A
 * trail inside another hand-added item keeps its verdict.
 */
export const secondTrail = (report: Resolved['schema'] | null | undefined, verdict: Pick<Verdict, 'feature' | 'node' | 'at'>) =>
  verdict.feature === 'breadcrumb' &&
  !!ownTrail(report) &&
  report!.nodes.some(
    (node) =>
      node.origin === 'hand' &&
      node.type === 'BreadcrumbList' &&
      (verdict.node !== null ? node.id === verdict.node : verdict.at !== undefined && node.at === verdict.at),
  );

/**
 * Nothing the editor set here is compared with the page: no detail, and no
 * hand-added item that ships but a breadcrumb trail, whose names are never
 * looked for (checks.ts `handTexts()`). The Schema view then claims no match.
 */
export const nothingCompared = (schema: SeoValues['schema'], report: Resolved['schema'] | null | undefined) =>
  !Object.keys(schema?.props ?? {}).length && !report?.nodes.some((node) => node.origin === 'hand' && node.at !== undefined && node.type !== 'BreadcrumbList');

/**
 * The stage's feature lines: the server's verdicts in their order, then,
 * when the main node has no feature of its own, "No search feature" last.
 * A verdict on the page node (a profile's) is the main node's. A trail
 * added by hand beside the page's own has no line: Checks asks to remove it.
 * At most four.
 */
export function stageVerdicts(report: Resolved['schema'] | undefined, main: string, page: string): Verdict[] {
  const features = (report?.features ?? []).filter((verdict) => !secondTrail(report, verdict));
  const none =
    !!report?.nodes.some((node) => node.origin === 'main') &&
    !features.some((one) => one.node === main || one.node === page) &&
    features[0]?.verdict !== 'none';
  return [...features, ...(none ? [{ feature: null, node: main, verdict: 'none' as const }] : [])].slice(0, 4);
}

/** "In stock" for the option "InStock": its words, capitalized. */
export const optionText = (prop: SchemaProp, option: string) => {
  const words = prop.option_labels?.[option] ?? option;
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The details a change of kind removes, said with their values. */
export function removed(server: StatePayload, values: SeoValues, to: string, locale: string): string[] {
  // Added details keep everything but a type list that no longer fits.
  const stray = strayTypes(server, values, to, values.schema?.props ?? {});
  return [...removedProps(server, values, to, locale), ...(stray ? [`the added ${stray.types.length === 1 ? 'type' : 'types'} (${stray.types.join(', ')})`] : [])];
}

function removedProps(server: StatePayload, values: SeoValues, to: string, locale: string): string[] {
  const registry = server.registry;
  const from = typeOf(registry, values.schema?.type ?? String(inherited(server, 'target', 'schema.type')));
  const next = typeOf(registry, to).props ?? [];
  const props = values.schema?.props ?? {};
  // In the order the form shows them: the facts shown first, then the rest.
  const order = [...(from.main ?? []), ...(from.props ?? []).map((prop) => prop.key)];
  // A part of a group is where its group is.
  const at = (key: string) => {
    const found = [key, from.props?.find((one) => one.key === key)?.group].map((one) => (one ? order.indexOf(one) : -1)).filter((index) => index >= 0);
    return found.length ? Math.min(...found) : order.length;
  };
  const gone = Object.keys(props)
    // "Someone else" not named yet is said by its name, if any: never as an
    // empty value of its own.
    .filter((key) => !next.some((prop) => prop.key === key) && !(props[key] && 'text' in props[key] && props[key].text.trim() === ''))
    .sort((a, b) => at(a) - at(b));
  // A value as the dialog reads it: a country by its name.
  const words = (prop: SchemaProp | undefined, value: Value | undefined) => {
    if (!value || !('text' in value)) {
      return '';
    }
    if (prop?.codes === 'country') {
      const names = new Intl.DisplayNames([locale], { type: 'region' });
      return value.text.split(',').map((code) => { try { return names.of(code) ?? code; } catch { return code; } }).join(', ');
    }
    // A duration as its box reads it: "1 h 30 min".
    if (prop?.unit && /^\d+$/.test(value.text)) {
      return durationText(value.text);
    }
    return prop?.kind === 'enum' ? (prop.option_labels?.[value.text] ?? value.text) : value.text;
  };
  // A group is said once, as its box reads: "the address (Rantakatu 1, Helsinki, Finland)".
  const groups = new Set<string>();
  return gone
    .filter((key) => !(key === 'offers_priceCurrency' && gone.includes('offers_price')))
    .flatMap((key) => {
      const prop = from.props?.find((one) => one.key === key);
      const top = prop?.group;
      const group = top ? from.groups?.[top] : undefined;
      if (top && group && group.shape !== 'who') {
        if (groups.has(top)) {
          return [];
        }
        groups.add(top);
        const line = groupLine(top, group, (part) => words(from.props?.find((one) => one.key === part), props[part]), locale);
        return [`the ${(group.label ?? group.shape).toLowerCase()}${line ? ` (${line})` : ''}`];
      }
      return [key];
    })
    .map((key) => {
      if (key.startsWith('the ')) {
        return key;
      }
      const prop = from.props?.find((one) => one.key === key);
      const value = props[key];
      // A question is named by what it asks; a detail by its name.
      const label = NOUNS[key] ?? `the ${(prop?.label ?? key).toLowerCase()}`;
      if (!value || !('text' in value)) {
        return label;
      }
      const currency = props.offers_priceCurrency;
      const shown =
        // A draft that is not a number yet is said as typed.
        key === 'offers_price' && currency && 'text' in currency && value.text.trim() !== '' && Number.isFinite(Number(value.text))
          ? new Intl.NumberFormat(locale, { style: 'currency', currency: currency.text, minimumFractionDigits: 0 }).format(Number(value.text))
          : prop?.kind === 'enum' || prop?.unit
            ? words(prop, value)
            : prop?.kind === 'date'
              ? (dateWords(value.text, locale) ?? value.text)
              : prop?.kind === 'hours'
                ? (() => {
                    const week = parseHours(value.text);
                    return week ? hoursLine(week) : value.text;
                  })()
                : value.text;
      // Never parentheses in parentheses: "(a venue, not a business)".
      return `${label} (${shown.replace(/\s*\(([^()]*)\)/g, ', $1')})`;
    });
}

/**
 * "a, b and c". The copy is English, so the list is too, in the dialog's
 * date style: no comma before "and".
 */
export const andList = (items: string[]) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(items);

/** The kinds sheet's confirm: what a change of kind removes (removed()). */
export const changeKindText = (name: string, lost: string[]) =>
  lost.length
    ? `Changing to ${name} removes ${andList(lost)} you set. Undo brings ${lost.length === 1 ? 'it' : 'them'} back.`
    : `Change this page to ${name}.`;

/** The AI tray's confirm, for a proposed kind that removes details. */
export const proposalLossText = (lost: string[]) => `Using this removes ${andList(lost)} you set.`;

/** Details whose label is not a noun, as a sentence names them. */
const NOUNS: Record<string, string> = {
  billing: 'the billing',
  startDate: 'the start',
  endDate: 'the end',
  datePublished: 'the publication date',
  dateModified: 'the update date',
  sold_here: 'the answer to “Bought on this page”',
};

/**
 * The type the main thing is output with, as Values::nodeTypes() decides
 * it: a kind of place chosen, else the registry's.
 */
function primaryType(server: StatePayload, type: string, props: Record<string, Value | undefined>): string {
  const entry = typeOf(server.registry, type);
  let primary = entry.primary_type ?? 'Thing';
  for (const prop of entry.props ?? []) {
    const own = props[prop.key];
    const text = prop.emit === 'type' ? (own && 'text' in own ? own.text : prop.default && 'text' in prop.default ? prop.default.text : null) : null;
    if (typeof text === 'string' && prop.options?.includes(text)) primary = text;
  }
  return primary;
}

/**
 * Added details whose added @type list no longer keeps the main thing's
 * type: the details stay, the list goes (as the server reads them). Null
 * when nothing changes.
 */
function strayTypes(server: StatePayload, values: SeoValues, to: string, props: Record<string, Value | undefined>): { text: string; types: string[] } | null {
  const text = values.schema?.extend?.['#primary'];
  const data = text ? readJson(text) : undefined;
  if (!text || data === null || typeof data !== 'object' || Array.isArray(data)) return null;
  const types = (data as Record<string, unknown>)['@type'];
  const list = (Array.isArray(types) ? types : [types]).filter((one): one is string => typeof one === 'string');
  if (!list.length || list.includes(primaryType(server, to, props))) return null;
  return { text: setJson(text, ['@type'], undefined), types: list };
}

/** The values with another kind: the details the new one has are kept. */
export function withKind(server: StatePayload, values: SeoValues, to: string, errors: Record<string, string> = {}): SeoValues {
  const next = typeOf(server.registry, to).props ?? [];
  const schema = values.schema ?? {};
  // A value the server refused is not carried into the new kind.
  const props = Object.fromEntries(Object.entries(schema.props ?? {}).filter(([key]) => next.some((prop) => prop.key === key) && errors[`schema.props.${key}`] === undefined));
  const stray = strayTypes(server, values, to, props);
  return {
    ...values,
    schema: {
      ...schema,
      type: to,
      props,
      ...(stray && { extend: { ...schema.extend, '#primary': stray.text.trim() === '{}' ? undefined : stray.text } }),
    },
  };
}

/** The place in the custom JSON-LD of the item a report entry names: by its `@id`, else by its place and type; -1 when gone. */
function handIndex(list: unknown[], entry: { item?: number; id: string | null; type: string }, base: string): number {
  const written = (one: unknown) =>
    isObj(one) && typeof one['@id'] === 'string' ? (one['@id'].startsWith('#') ? base + one['@id'] : one['@id']) : null;
  return entry.id !== null
    ? list.findIndex((one) => written(one) === entry.id)
    : isObj(list[entry.item ?? -1]) && written(list[entry.item!]) === null && (list[entry.item!] as Record<string, unknown>)['@type'] === entry.type
      ? entry.item!
      : -1;
}

/**
 * Removes hand-added items the report names (handIndex()), keeping the rest
 * of the JSON-LD, as the sheet's "Remove item" does. NULL when it no longer
 * holds one of them.
 */
export function removeHand(values: SeoValues, entries: { item?: number; id: string | null; type: string }[], base: string): SeoValues | null {
  const text = values.schema?.custom ?? '';
  const data = readJson(text);
  const list = Array.isArray(data) ? data : [data];
  const items = entries.map((entry) => handIndex(list, entry, base));
  if (data === undefined || items.includes(-1)) {
    return null;
  }
  let next = text;
  for (const item of [...items].sort((a, b) => b - a)) {
    next = Array.isArray(data) ? setJson(next, [item], undefined) : '';
  }
  return { ...values, schema: { ...values.schema, custom: items.length === list.length ? '' : next } };
}

/**
 * Leaves out a hand-added item until it is on the page.
 *
 * The report's entry names the item: by its `@id` (`base` is the page's own
 * address, which a "#local" id is relative to), or, without one, by its
 * place and type. NULL when the JSON-LD no longer holds it, as after an
 * unsent edit. An item without an `@id` is given one first (`#‹type›`,
 * unique on the page), so that it can be listed: `given` names it.
 */
export function leaveOut(
  values: SeoValues,
  entry: { item?: number; id: string | null; type: string },
  base: string,
): { values: SeoValues; id: string; given: boolean } | null {
  let data: unknown;
  try {
    data = JSON.parse(values.schema?.custom ?? '');
  } catch {
    return null;
  }
  const list = Array.isArray(data) ? [...data] : [data];
  const item = handIndex(list, entry, base);
  const node = list[item];
  if (!isObj(node)) {
    return null;
  }
  let id = typeof node['@id'] === 'string' ? node['@id'] : '';
  const given = id === '';
  if (given) {
    const base = `#${String(node['@type'] ?? 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const taken = new Set(list.map((one) => (isObj(one) ? one['@id'] : null)));
    // Never one of the site's own ids, never one another item has.
    const reserved = MODULE_IDS.map((name) => `#${name}`);
    id = base;
    for (let n = 2; taken.has(id) || reserved.includes(id); n++) {
      id = `${base}-${n}`;
    }
    list[item] = { '@id': id, ...node };
  }
  const schema = values.schema ?? {};
  return {
    values: {
      ...values,
      schema: {
        ...schema,
        custom: given
          ? JSON.stringify(Array.isArray(data) ? list : list[0])
          : schema.custom,
        skip: [...new Set([...(schema.skip ?? []), id])],
      },
    },
    id,
    given,
  };
}

// Paths and canonical form.

/** A position in a list, as a path names it ("tags.2.value"). */
const INDEX = /^\d+$/;

export function getPath(values: unknown, path: string): unknown {
  let at = values;
  for (const key of path.split('.')) {
    if (Array.isArray(at) && INDEX.test(key)) {
      at = at[Number(key)];
      continue;
    }
    if (!isObj(at) || !Object.hasOwn(at, key)) {
      return undefined;
    }
    at = at[key];
  }
  return at;
}

/**
 * A copy with the leaf at `path` set; `undefined` removes it and the maps it
 * empties. A position in a list (other tags' rows) is set in a copy of the
 * list; the row itself stays.
 */
export function setPath<T>(values: T, path: string, value: unknown): T {
  const dot = path.indexOf('.');
  const key = dot < 0 ? path : path.slice(0, dot);
  if (Array.isArray(values) && INDEX.test(key)) {
    const list = [...values];
    list[Number(key)] = dot < 0 ? value : setPath(list[Number(key)], path.slice(dot + 1), value);
    return list as T;
  }
  const copy: Obj = { ...(isObj(values) ? values : {}) };
  const next = dot < 0 ? value : setPath(copy[key], path.slice(dot + 1), value);
  if (
    next === undefined ||
    (value === undefined && isObj(next) && Object.keys(next).length === 0)
  ) {
    delete copy[key];
  } else {
    copy[key] = next;
  }
  return copy as T;
}

function pruned(value: unknown, key?: string, sending = false): unknown {
  // The empty values that are stored: "No ending", and "Someone else" not
  // named yet (an organizer or author on a Canvas page; Values::canon()).
  if ((key === 'title_end' || key === 'organizer' || key === 'author') && isObj(value) && value.text === '' && Object.keys(value).length === 1) {
    return value;
  }
  // A composition is canonical as fold() leaves it: a space between two
  // fields is a part of its own (Values::canon()).
  if (key === 'parts' && Array.isArray(value) && value.length) {
    return value;
  }
  // An other tag being added, without a key or a value yet, is the working
  // copy's only: never sent, never compared with what was.
  if (sending && key === 'tags' && Array.isArray(value)) {
    value = value.filter(isSentRow);
  }
  if (Array.isArray(value)) {
    const list = (value as unknown[]).map((item) => pruned(item, undefined, sending)).filter((item) => item !== undefined);
    return list.length ? list : undefined;
  }
  if (isObj(value)) {
    const entries = Object.entries(value)
      .map(([name, item]) => [name, pruned(item, name, sending)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  if (typeof value === 'string') {
    return value.trim() === '' ? undefined : value;
  }
  return value ?? undefined;
}

/**
 * Drops empty maps, empty lists and strings that are empty or only
 * whitespace; keeps "No ending". `sending`: also other tags still being
 * added (what is sent and compared with the server).
 */
export const prune = <T>(values: T, sending = false): T => (pruned(values, undefined, sending) ?? {}) as T;

/** Whether an other tag is sent: it has a key, and a value or `off`. */
export function isSentRow(row: unknown): boolean {
  return isObj(row) && typeof row.key === 'string' && row.key.trim() !== '' && (row.off === true || pruned(row.value, 'value') !== undefined);
}

/** A scope's other tags that are in the head: sent, and not turning a key off. */
export const writtenRows = (values: SeoValues | undefined): TagRow[] => (values?.tags ?? []).filter((row) => !row.off && isSentRow(row));

/**
 * Error paths of a write as paths into the working copy. The server numbers
 * other tags as sent; rows still being added are not (isSentRow()), so
 * `tags.2.value` may be the working copy's fourth row.
 *
 * @param prefix
 *   Where the rows are in the working copy's paths ('values.' at Site).
 */
export function workingPaths<T>(fields: Record<string, T>, rows: unknown, prefix = ''): Record<string, T> {
  const sent = (Array.isArray(rows) ? rows : []).flatMap((row, index) => (isSentRow(row) ? [index] : []));
  return Object.fromEntries(
    Object.entries(fields).map(([path, message]) => {
      const match = /^tags\.(\d+)(\..*)?$/.exec(path);
      const at = match ? sent[Number(match[1])] : undefined;
      return [match && at !== undefined ? `${prefix}tags.${at}${match[2] ?? ''}` : `${prefix}${path}`, message];
    }),
  );
}

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : isObj(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, sorted(value[key])]),
        )
      : value;

/** Two values are equal when their canonical encodings are equal. */
export const canon = (values: unknown): string =>
  JSON.stringify(sorted(prune(values, true)));

// Layers.

/** Per-leaf replace: `over` wins, maps are merged. */
export function merge<T>(base: T, over: T): T {
  if (!isObj(base) || !isObj(over)) {
    return over === undefined ? base : over;
  }
  const out: Obj = { ...base };
  for (const [key, value] of Object.entries(over)) {
    out[key] = merge(out[key], value);
  }
  return out as T;
}

/**
 * The effective values. The site layer supplies the title ending and robots
 * directives only; everything else comes from the target.
 */
export function cascade(target: SeoValues, site: SeoValues): SeoValues {
  const out: SeoValues = { ...target };
  if (out.title_end === undefined && site.title_end !== undefined) {
    out.title_end = site.title_end;
  }
  const robots = { ...site.robots, ...target.robots };
  if (Object.keys(robots).length) {
    out.robots = robots;
  }
  return out;
}

/** Where the effective value of a leaf comes from. */
export function source(
  path: string,
  layers: { target: SeoValues; from_default: SeoValues; site: SeoValues },
): Source {
  if (getPath(layers.target, path) !== undefined) {
    return 'target';
  }
  if (getPath(layers.from_default, path) !== undefined) {
    return 'default';
  }
  // A directive and the title ending follow Site whether or not the site
  // stores them: the control there is what changes them.
  return path.startsWith('robots.') || path === 'title_end'
    ? 'site'
    : 'fallback';
}

// Text outputs.

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * The first `max` characters drawn as one, and "…" when there were more.
 */
export function clip(text: string, max: number): string {
  let out = '';
  let count = 0;
  for (const { segment } of graphemes.segment(text)) {
    if (count++ === max) {
      return `${out}…`;
    }
    out += segment;
  }
  return text;
}

/**
 * A text's direction from its first letter, as `dir="auto"` finds it. Engines
 * have no Bidi_Class escape, so the right-to-left scripts are listed.
 */
export const dirOf = (text: string): 'rtl' | 'ltr' =>
  /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}\p{Script=Hanifi_Rohingya}\p{Script=Mende_Kikakui}\p{Script=Imperial_Aramaic}\p{Script=Phoenician}\p{Script=Kharoshthi}\p{Script=Avestan}\p{Script=Old_Hungarian}]/u.test( // cspell:disable-line
    text,
  )
    ? 'rtl'
    : 'ltr';

export { inSentence };

/**
 * Output normalization: control and bidi characters removed, whitespace
 * collapsed, trimmed, cut to `max` code points, never inside a character drawn
 * as one (an emoji sequence, a flag, a letter with its marks).
 */
export function plain(text: string, max: number): string {
  const clean = text
    // C0 and C1 controls except tab, LF and CR (DEL too, as in PHP); bidi
    // overrides and isolates.
    .replace(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g,
      '',
    )
    .replace(/[ \t\n\r]+/g, ' ')
    .replace(/^ +| +$/g, '');
  const points = Array.from(clean);
  if (points.length <= max) {
    return clean;
  }
  // The cluster that holds the first code point past the limit goes whole.
  const clusters = Array.from(
    graphemes.segment(points.slice(0, max + 1).join('')),
    ({ segment }) => segment,
  );
  clusters.pop();
  return clusters.join('');
}

/**
 * A head text: plain(), ending at a word when one ends near the limit. A cut
 * inside a word backs up to the last space when that space is within the last
 * tenth of the limit.
 */
function cut(text: string, max: number): string {
  const full = plain(text, Infinity);
  const short = plain(full, max);
  if (short === full || short.endsWith(' ') || full[short.length] === ' ') {
    return short.replace(/ +$/, '');
  }
  const points = Array.from(short);
  const space = points.lastIndexOf(' ');
  return space >= 0 && space >= max - Math.floor(max / 10)
    ? points.slice(0, space).join('')
    : short;
}

/**
 * The title's main part in its room: whole words, then "…". As
 * Values::shorten(): words come off its end, with a short word or a separator
 * they would leave last, until it fits with the "…"; a text without a space in
 * the last tenth of the room is cut at the room, as cut() does.
 */
function shorten(text: string, room: number): string {
  const full = plain(text, Infinity);
  if (Array.from(full).length <= room) {
    return full;
  }
  const short = plain(full, room - 1);
  const space = full[short.length] === ' ';
  let words = space ? short : short.replace(/\s+\S*$/u, '');
  if ((!space && words === short) || Array.from(words).length < room - Math.floor(room / 10)) {
    return plain(full, room);
  }
  words = words.replace(/(?:\s+(?:\p{Ll}{1,3}|[^\p{L}\p{N}]+))+$/u, '');
  return words.replace(/[ ,;:]+$/, '') + '…';
}

/**
 * The four text outputs, and the two parts of the title. As Values::texts():
 * a value that is not set, or gives nothing for the item, gives its default.
 * `text` gives what a value gives for the item, '' for none.
 */
export function texts(
  effective: SeoValues,
  /**
   * What a value gives in a form (`line` for the title's main part and the
   * social title, `words` for the descriptions, `text` for the ending); a
   * composition its segments.
   */
  text: (value: Value, form: Form) => string | string[],
  separator: string,
  siteEnd?: Value,
  /**
   * The owned home page in its language: a vague name there is titled by
   * the site, and so is the social title that falls back to it (design D10);
   * with a title of its own, the social title falls back to that title.
   */
  home?: HomeTitle | null,
): Texts {
  const segments = (own: Value | undefined, fallback: Value | null, form: Form): string[] => {
    const out = own ? [text(own, form)].flat() : [];
    return plain(out.join(''), Infinity) !== '' || !fallback ? out : [text(fallback, form)].flat();
  };
  // A composition over its room loses whole fields from its end, with the
  // words that go with them, before words: none of its words dangle.
  const fit = (parts: string[], room: number) => {
    while (parts.length > 1 && Array.from(plain(parts.join(''), Infinity)).length > room) {
      parts = parts.slice(0, -1);
    }
    return parts.join('');
  };
  const value = (own: Value | undefined, fallback: Value | null, max: number, form: Form) =>
    cut(fit(segments(own, fallback, form), max), max);
  // The main part keeps its segments: a cut drops whole fields first.
  const parts = segments(effective.title, { fact: 'title' }, 'line');
  // Without an ending of its own, or with one that gives nothing for the
  // item, the site's; without one there, the site name. "No ending" is the
  // empty typed ending.
  const siteEnding = siteEnd ?? { fact: 'site' };
  const ending = effective.title_end ?? siteEnding;
  const end =
    'text' in ending && ending.text === '' ? '' : value(ending, siteEnding, 255, 'text');
  // Over 255 characters the main part loses whole fields from its end, then
  // words; the ending stays whole.
  const glue = ` ${plain(separator, 3)} `;
  const titleOf = (parts: string[], end: string) => {
    const full = plain(parts.join(''), Infinity);
    const room = end === '' || full === '' ? 255 : 255 - Array.from(glue).length - Array.from(end).length;
    const main = room > 0 ? shorten(fit(parts, room), Math.min(255, room)) : '';
    return { main, title: main === '' || end === '' ? main + end : main + glue + end };
  };
  const own = effective.title;
  const known = home ? [home.site, home.site_name ?? '', ...home.names] : [];
  const vagueName = !!home && vague([text({ fact: 'title' }, 'line')].flat().join(''), home.words, known);
  const named =
    vagueName && (!own || (Object.keys(own).length === 1 && 'fact' in own && own.fact === 'title'));
  const bySite = home ? titleOf([home.site], plain(home.slogan, 255)) : null;
  const slogan = named ? plain(home!.slogan, 255) : end;
  const { main, title } = named ? bySite! : titleOf(parts, end);
  // A vague name is never what links show: with a title of its own, its main
  // part, or the site's title when that is vague too.
  const sharedBySite = named || (vagueName && vague(main, home!.words, known));
  const shared: Value = sharedBySite ? { text: bySite!.title } : vagueName ? { text: main } : { fact: 'title' };
  const description = value(
    effective.description,
    { fact: 'description' },
    1000,
    'words',
  );
  return {
    title: title || value({ fact: 'site' }, null, 255, 'text'),
    description,
    social_title: value(effective.social?.title, shared, 255, 'line'),
    social_description:
      value(effective.social?.description, null, 1000, 'words') || description,
    title_main: main,
    title_end: slogan,
    ...(named && { home: true }),
    ...(sharedBySite && { shared_by_site: true }),
  };
}

/** What a home page is titled with when its name is vague (texts()). */
export interface HomeTitle {
  site: string;
  /** Drupal's own site name, default language (StatePayload `home.site_name`): it names the site too. */
  site_name?: string;
  slogan: string;
  /** The site's other names. */
  names: string[];
  /** The vague words of its language (StatePayload `home.words`). */
  words: string[];
}

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Whether a home page's name says nothing about the site: empty, the site's
 * name or another of its names, or a word of its language's list
 * (data/vague-words.json), in its own language only. As Values::vague().
 */
export function vague(name: string, list: string[], names: string[]): boolean {
  const mine = words(name);
  return mine === '' || [...names, ...list].some((one) => words(one) === mine);
}

/** What an empty description means on a headless site, everywhere the dialog says it. */
export const NO_DESCRIPTION_SENT = 'No description sent. The frontend decides what to show.';

/**
 * What the search preview, the link preview's card and the focused field
 * say for an empty description. On a headless site the frontend decides
 * what to show, so no place claims what search engines pick.
 */
export const emptyDescription = (place: 'search' | 'card' | 'field', headless: boolean): string =>
  headless
    ? NO_DESCRIPTION_SENT
    : { search: 'Search engines will pick text from the page.', card: '', field: 'Empty. Search engines will pick text from the page.' }[place];

// Meters and truncation.

/** Where search results cut text. Every number is an estimate. */
export const LIMITS = {
  title: {
    font: '20px sans-serif',
    desktop: { px: 580, lines: 1 },
    phone: { px: 340, lines: 2 },
    /** When text cannot be measured. */
    chars: 60,
  },
  description: {
    font: '14px sans-serif',
    desktop: { px: 920, lines: 1 },
    // A phone result wraps the description, as it wraps the title.
    phone: { px: 340, lines: 3 },
    chars: 160,
  },
} as const;

export function measure(
  text: string,
  font: string,
  measurer: Measurer,
): number | null {
  try {
    const width = measurer ? measurer(text, font) : null;
    return width !== null && Number.isFinite(width) ? width : null;
  } catch {
    return null;
  }
}

/** The longest start of `text` that fits `px` with `suffix`, cut after a word when one fits. */
function fitting(
  text: string,
  px: number,
  font: string,
  measurer: Measurer,
  suffix: string,
): string {
  const fits = (part: string) =>
    (measure(part.trimEnd() + suffix, font, measurer) ?? 0) <= px;
  let end = 0;
  for (
    let next = text.indexOf(' ');
    next >= 0;
    next = text.indexOf(' ', next + 1)
  ) {
    if (!fits(text.slice(0, next))) {
      break;
    }
    end = next;
  }
  if (end > 0) {
    return text.slice(0, end);
  }
  // Not even the first word fits: cut inside it, never inside a character
  // drawn as one.
  const clusters = Array.from(graphemes.segment(text), ({ segment }) => segment);
  let count = clusters.length;
  while (count > 0 && !fits(clusters.slice(0, count).join(''))) {
    count--;
  }
  return clusters.slice(0, count).join('');
}

/**
 * `text` as a result would show it in `lines` lines of `px`: unchanged when it
 * fits (or cannot be measured), else cut at a word boundary with an ellipsis.
 */
export function truncate(
  text: string,
  px: number,
  font: string,
  measurer: Measurer,
  lines = 1,
): string {
  if (measure(text, font, measurer) === null) {
    return text;
  }
  const out: string[] = [];
  let rest = text;
  for (let line = 1; line <= lines; line++) {
    if ((measure(rest, font, measurer) ?? 0) <= px) {
      return [...out, rest].join(' ');
    }
    const last = line === lines;
    const head = fitting(rest, px, font, measurer, last ? '…' : '');
    out.push(last ? `${head.trimEnd()}…` : head);
    rest = rest.slice(head.length).trimStart();
  }
  return out.join(' ');
}

export interface Meter {
  state: 'empty' | 'fits' | 'long' | 'unmeasured';
  /** Code points of the resolved text. */
  chars: number;
  /** Fill of the rail, 0 to 1. */
  ratio: number;
  /** Which limit is exceeded; null unless `long`. */
  where: 'desktop' | 'phones' | 'both' | null;
  /** The last words that fit, for "may be cut off after …". */
  after: string;
  /** How much of the text is shown, in UTF-16 code units; all of it unless `long`. */
  shown: number;
}

export function meter(
  kind: keyof typeof LIMITS,
  text: string,
  measurer: Measurer,
): Meter {
  const { font, desktop, phone } = LIMITS[kind];
  const chars = Array.from(text).length;
  const base = { chars, ratio: 0, where: null, after: '', shown: text.length };
  if (text === '') {
    return { ...base, state: 'empty' };
  }
  const width = measure(text, font, measurer);
  if (width === null) {
    return { ...base, state: 'unmeasured' };
  }
  const ratio = Math.min(
    1,
    Math.max(
      width / (desktop.px * desktop.lines),
      width / (phone.px * phone.lines),
    ),
  );
  const cuts = {
    desktop: truncate(text, desktop.px, font, measurer, desktop.lines),
    phones: truncate(text, phone.px, font, measurer, phone.lines),
  };
  const long = (['desktop', 'phones'] as const).filter(
    (name) => cuts[name] !== text,
  );
  if (long.length === 0) {
    return { ...base, ratio, state: 'fits' };
  }
  const where = long.length === 2 ? 'both' : long[0];
  const cut =
    where === 'both'
      ? [cuts.desktop, cuts.phones].sort((a, b) => a.length - b.length)[0]
      : cuts[where];
  const after = cut.replace(/…$/, '').trim().split(' ').slice(-3).join(' ');
  return {
    chars,
    ratio: 1,
    state: 'long',
    where,
    after,
    shown: cut.replace(/…$/, '').trimEnd().length,
  };
}

/**
 * The description field's meter. The one the module writes from the page's
 * own text is not measured, so it shows its length only: Checks never asks
 * to shorten it (`derivedDescription()`, as `description-long` reads it).
 */
export const descriptionMeter = (shown: Pick<View, 'facts' | 'effective'>, text: string, measurer: Measurer): Meter =>
  meter('description', text, derivedDescription(shown.facts.description, shown.effective.description) ? null : measurer);

/**
 * Preview text cut where the field says it may be cut: the shorter of the
 * desktop and the phone cut. By characters when text cannot be measured.
 */
export function previewText(
  kind: keyof typeof LIMITS,
  text: string,
  measurer: Measurer,
): string {
  const { font, desktop, phone, chars } = LIMITS[kind];
  if (measure(text, font, measurer) !== null) {
    const cuts = [truncate(text, desktop.px, font, measurer, desktop.lines), truncate(text, phone.px, font, measurer, phone.lines)];
    return cuts[1].length < cuts[0].length ? cuts[1] : cuts[0];
  }
  const points = Array.from(text);
  if (points.length <= chars) {
    return text;
  }
  const head = points.slice(0, chars).join('');
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).trimEnd()}…`;
}

// State.

const TABS: Record<Scope, Tab[]> = {
  target: ['search', 'social', 'schema', 'checks'],
  site: ['identity', 'defaults'],
};

const EMPTY_IDENTITY: Identity = {
  kind: 'organization',
  name: '',
  separator: '',
  logo: '',
  default_image: '',
  colour: '',
  share_fallback: 'card',
  same_as: [],
};

export const initialState = (ctx: HostContext): State => ({
  phase: 'loading',
  ctx,
  server: null,
  scope: 'target',
  tab: 'search',
  tabs: { target: 'search', site: 'identity' },
  edits: { target: {}, site: { identity: EMPTY_IDENTITY, values: {}, currency: '' } },
  effect: null,
  sent: null,
  siteDirty: false,
  save: { target: { phase: 'idle' }, site: { phase: 'idle' } },
  errors: { target: {}, site: {} },
  live: {},
  facts: null,
  readonly: 'no',
  offer: null,
  undo: null,
  flash: null,
});

/** What an absent directive means: the search engines' own defaults. */
const ABSENT: Record<string, unknown> = {
  'robots.noindex': false,
  'robots.nofollow': false,
  'robots.nosnippet': false,
  'robots.max_snippet': -1,
  'robots.max_image_preview': 'standard',
  'robots.max_video_preview': -1,
  'robots.noimageindex': false,
  'robots.ai_answers': 'allow',
  'robots.ai_training': 'allow',
  'schema.type': 'WebPage',
  // No ending of its own anywhere: the site name.
  title_end: { fact: 'site' },
};

/**
 * Leaves chosen with a toggle, a select, a picker or the ending's menu: an
 * override equal to the inherited value is not stored, so the control keeps
 * following its source. Other values are exempt: a link to a field's default
 * source is stored, and typed text is the editor's own.
 */
const FOLLOWS = Object.keys(ABSENT).concat('social.image');

/** Equal as stored values: maps compared whatever their key order. */
const same = (a: unknown, b: unknown) =>
  JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

/** The layers below the target's own values. */
const below = (server: StatePayload): SeoValues =>
  server.target ? cascade(server.target.from_default, server.site.values) : {};

/** What a path of SeoValues shows when the working copy holds nothing for it. */
export function inherited(
  server: StatePayload,
  scope: Scope,
  path: string,
): unknown {
  return (
    (scope === 'target' ? getPath(below(server), path) : undefined) ??
    ABSENT[path]
  );
}

/** Prunes, and removes every followed leaf that equals what it would inherit. */
function settle(server: StatePayload, scope: Scope, values: SeoValues) {
  return prune(
    FOLLOWS.reduce(
      (out, path) =>
        same(getPath(out, path), inherited(server, scope, path))
          ? setPath(out, path, undefined)
          : out,
      values,
    ),
  );
}

const without = (errors: Record<string, string>, paths: string[]) =>
  Object.fromEntries(
    Object.entries(errors).filter(
      ([key]) =>
        !paths.some((path) => key === path || key.startsWith(`${path}.`)),
    ),
  );

/**
 * A working copy as it may be stored: settled, and with every identity key.
 * The state-only country and time zone are always the server's: never an
 * edit, so never a change nor a pending one.
 */
function tidy<S extends Scope>(
  server: StatePayload,
  scope: S,
  copy: Edits[S],
): Edits[S] {
  if (scope === 'target') {
    return settle(server, scope, copy as SeoValues) as Edits[S];
  }
  const site = copy as SiteSettings;
  const { country, timezone } = server.site;
  return {
    identity: { ...EMPTY_IDENTITY, ...site.identity },
    values: settle(server, scope, site.values ?? {}),
    currency: site.currency ?? '',
    ...(country === undefined ? {} : { country }),
    ...(timezone === undefined ? {} : { timezone }),
  } as Edits[S];
}

/** Site settings as the working copy holds them, to compare like with like. */
export const tidySite = (server: StatePayload, site: SiteSettings): SiteSettings => tidy(server, 'site', site);

/** Puts a new working copy in place: the common end of edit, reset, apply and undo. */
function commit<S extends Scope>(
  state: State,
  scope: S,
  copy: Edits[S],
  undo: State['undo'],
): State {
  const server = state.server!;
  const changed = Object.keys(diff(state.edits[scope], copy));
  // The site's image completes the choice that needs it.
  if (changed.includes('identity.default_image')) {
    changed.push('identity.share_fallback');
  }
  const next: State = {
    ...state,
    // The same object when nothing changed, so effects do not fire.
    edits: changed.length ? { ...state.edits, [scope]: copy } : state.edits,
    undo,
    errors: { ...state.errors, [scope]: without(state.errors[scope], changed) },
  };
  if (scope === 'site') {
    next.siteDirty = canon(tidy(server, 'site', next.edits.site)) !== canon(tidySite(server, server.site));
    next.save = { ...state.save, site: { phase: 'idle' } };
  } else if (changed.length) {
    next.save = { ...state.save, target: { phase: 'pending' } };
  }
  return next;
}

const withValue = <S extends Scope>(
  state: State,
  scope: S,
  path: string,
  value: unknown,
): Edits[S] =>
  tidy(state.server!, scope, setPath(state.edits[scope], path, value));

/**
 * The Undo that stays when the target moves on (another previewed node, a
 * publish): one that would change the target's values goes.
 */
const undoKept = (state: State): State['undo'] =>
  state.undo && canon(state.undo.edits.target) !== canon(state.edits.target)
    ? null
    : state.undo;

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'loading':
      if (action.refresh) {
        // The same template: its values and the view stay. A save under way
        // is for the node being left, and is not waited for.
        return {
          ...state,
          phase: 'refreshing',
          ctx: action.ctx,
          save: { ...state.save, target: { phase: 'idle' } },
          undo: undoKept(state),
        };
      }
      return {
        ...state,
        phase: 'loading',
        ctx: action.ctx,
        edits: { ...state.edits, target: {} },
        sent: null,
        save: { ...state.save, target: { phase: 'idle' } },
        errors: { ...state.errors, target: {} },
        live: {},
        facts: null,
        readonly: 'no',
        offer: state.offer?.scope === 'site' ? state.offer : null,
        undo: null,
        flash: null,
      };

    case 'loaded': {
      const { payload } = action;
      // The target is selected first, also when arriving from a route without one.
      const scope: Scope = !payload.target
        ? 'site'
        : state.server?.target
          ? state.scope
          : 'target';
      // A change typed while another preview loaded is still to be sent.
      const kept = state.phase === 'refreshing' && unsent(state);
      return {
        ...state,
        phase: 'ready',
        ctx: action.ctx,
        server: payload,
        scope,
        tab: state.tabs[scope],
        edits: {
          target: kept ? state.edits.target : (payload.target?.values ?? {}),
          // Unsaved site edits survive the editor moving.
          site: state.siteDirty ? state.edits.site : payload.site,
        },
        sent: kept ? state.sent : null,
        save: {
          ...state.save,
          target: { phase: kept ? 'pending' : 'idle' },
        },
        readonly: action.readonly,
        flash: action.flash ?? null,
      };
    }

    case 'failed':
      return { ...state, phase: action.phase };

    case 'refreshed': {
      const { payload } = action;
      const mine = canon(state.edits.target);
      // The inputs follow the server only when nothing is unsent, and never
      // while a refused field holds text that exists nowhere else.
      const follow =
        Object.keys(state.errors.target).length === 0 &&
        (mine === state.sent ||
          mine === canon(state.server?.target?.values ?? {}));
      return {
        ...state,
        server: payload,
        // A conflict stays until the editor is reloaded.
        readonly: state.readonly === 'conflict' ? 'conflict' : action.readonly,
        edits: {
          target: follow ? (payload.target?.values ?? {}) : state.edits.target,
          site: state.siteDirty ? state.edits.site : payload.site,
        },
        sent: follow ? null : state.sent,
        // Published (or discarded) meanwhile: an Undo would change what is
        // now live.
        undo:
          state.server?.target?.has_draft && !payload.target?.has_draft
            ? undoKept(state)
            : state.undo,
      };
    }

    case 'confirmed':
      return { ...state, server: action.payload, sent: action.sent };

    // Only the head: the values stay unconfirmed until the read-back.
    case 'drawn':
      return state.server ? { ...state, server: { ...state.server, resolved: action.resolved } } : state;

    case 'edit': {
      if (!state.server) {
        return state;
      }
      const { scope, path } = action;
      const value =
        typeof action.value === 'string'
          ? wellFormed(action.value)
          : isObj(action.value) && typeof action.value.text === 'string'
            ? { text: wellFormed(action.value.text) }
            : action.value;
      return commit(state, scope, withValue(state, scope, path, value), null);
    }

    case 'reset':
      return state.server
        ? commit(
            state,
            action.scope,
            withValue(state, action.scope, action.path, undefined),
            { text: 'Reset', edits: state.edits, path: action.path },
          )
        : state;

    case 'apply':
      return state.server
        ? commit(
            state,
            action.scope,
            tidy(state.server, action.scope, action.values as Edits[Scope]),
            action.undo
              ? { text: action.undo, edits: state.edits, path: action.path }
              : null,
          )
        : state;

    case 'forgetUndo':
      return state.undo?.text === action.text ? { ...state, undo: null } : state;

    case 'undo': {
      if (!state.server || !state.undo) {
        return state;
      }
      const { target, site } = state.undo.edits;
      const undone = commit(commit(state, 'target', target, null), 'site', site, null);
      return state.undo.errors ? { ...undone, errors: { ...undone.errors, site: state.undo.errors } } : undone;
    }

    case 'discard':
      return state.server
        ? {
            ...state,
            edits: { ...state.edits, site: state.server.site },
            siteDirty: false,
            effect: null,
            errors: { ...state.errors, site: {} },
            save: { ...state.save, site: { phase: 'idle' } },
            undo: { text: 'Discarded', edits: state.edits, errors: state.errors.site },
          }
        : state;

    case 'effect':
      return { ...state, effect: action.effect };

    case 'siteSaved':
      return {
        ...state,
        server: action.payload,
        effect: null,
        // Saving never edits the fields; only edits made meanwhile are unsaved.
        siteDirty: canon(state.edits.site) !== action.sent,
        errors: { ...state.errors, site: {} },
        save: { ...state.save, site: { phase: 'saved' } },
        undo: null,
      };

    case 'scope':
      return action.scope === state.scope ||
        (action.scope === 'target' && !state.server?.target)
        ? state
        : {
            ...state,
            scope: action.scope,
            tab: state.tabs[action.scope],
            undo: null,
          };

    case 'tab':
      return TABS[state.scope].includes(action.tab)
        ? {
            ...state,
            tab: action.tab,
            tabs: { ...state.tabs, [state.scope]: action.tab },
          }
        : state;

    case 'save':
      return { ...state, save: { ...state.save, [action.scope]: action.save } };

    case 'errors':
      return {
        ...state,
        errors: {
          ...state.errors,
          [action.scope]: { ...state.errors[action.scope], ...action.fields },
        },
        ...(action.places && { places: { ...state.places, ...action.places } }),
      };

    case 'live': {
      // Page data of another translation than the target's (Canvas shows the
      // default language's form while a translation is edited): its title,
      // alias and description are not this translation's; the server's are.
      if (foreignForm(action.live.langcode, state.server)) {
        const { title: _title, alias: _alias, description: _description, ...rest } = action.live;
        return { ...state, live: rest };
      }
      return { ...state, live: action.live };
    }

    case 'facts':
      return { ...state, facts: action.facts };

    case 'readonly':
      return { ...state, readonly: action.readonly };

    case 'offer':
      return { ...state, offer: action.offer };

    case 'flash':
      return { ...state, flash: action.flash };
  }
}

/** Drupal's language-neutral langcodes: not specified, not applicable. */
const LOCKED = ['und', 'zxx'];

/**
 * Canvas's Page data holds another translation than the target's. A form
 * that names no language, or a language-neutral one (an alias for every
 * language), is the target's.
 */
export function foreignForm(langcode: string | undefined, server: StatePayload | null): boolean {
  return !!langcode && !LOCKED.includes(langcode) && !!server && langcode !== server.langcode;
}

/** Target edits the server has not confirmed. */
export const unsent = (state: State): boolean => {
  const mine = canon(state.edits.target);
  return (
    mine !== state.sent && mine !== canon(state.server?.target?.values ?? {})
  );
};

/**
 * The robots settings are not yet what the server's output describes; other
 * unsent fields leave its robots tag true, so typing elsewhere moves nothing.
 */
export const robotsUnsent = (state: State): boolean => {
  const robots = (values?: SeoValues | null) => canon(values?.robots ?? {});
  const mine = robots(state.edits.target);
  return (
    (state.sent === null || mine !== robots(JSON.parse(state.sent))) &&
    mine !== robots(state.server?.target?.values)
  );
};

// Derived values: computed with useMemo, never stored.

export interface View {
  /** The facts, with Canvas's live, not yet saved title and description laid over them. */
  facts: StatePayload['facts'];
  /** What values are resolved against. */
  lookup: Lookup;
  /** The text a value gives for the previewed item in a form; a composition's segments. */
  text(value: Value, form?: Form): string | string[];
  effective: SeoValues;
  texts: Texts;
  source(path: string): Source;
  /** noindex is effective, by our layers or by a configuration override. */
  hidden: boolean;
  /** `config`: only the server's output says so. */
  hiddenBy: Source | 'config' | null;
}

const serverTexts = (payload: StatePayload, own: Texts): Texts | null => {
  const head = payload.resolved?.head;
  if (!head) {
    return null;
  }
  const meta = (key: string, name: string) =>
    head.meta.find((row) => row[key] === name)?.content ?? '';
  return {
    title: head.title,
    description: meta('name', 'description'),
    social_title: meta('property', 'og:title'),
    social_description: meta('property', 'og:description'),
    // The parts are the dialog's own: the server's title is made of them.
    title_main: own.title_main,
    title_end: own.title_end,
    ...(own.home && { home: true as const }),
  };
};

/**
 * What the owned home page is titled with, or null elsewhere (texts()). A
 * page staged to stop being it is titled so until Canvas publishes, as its
 * published head is.
 */
export function homeTitle(server: StatePayload, facts: StatePayload['facts'] = server.facts): HomeTitle | null {
  return (server.target?.front === 'current' || server.target?.front === 'leaving') && server.home
    ? {
        site: facts.site?.value ?? '',
        site_name: server.home.site_name,
        slogan: server.home.slogan,
        names: server.site.identity.alternate_names ?? [],
        words: server.home.words,
      }
    : null;
}

/** The values the dialog resolves against, from a state. */
export function lookupOf(
  server: StatePayload,
  facts: StatePayload['facts'] = server.facts,
  picked: Record<string, ShownImage> = {},
): Lookup {
  return {
    facts,
    sources: server.sources,
    broken: server.broken,
    media: { ...server.media, ...picked },
    resolvable: !!server.preview,
  };
}

/** The target scope as the dialog shows it. Null until the first state. */
export function view(
  state: State,
  picked: Record<string, ShownImage> = {},
): View | null {
  const server = state.server;
  if (!server) {
    return null;
  }
  const facts = { ...server.facts };
  for (const name of ['title', 'description'] as const) {
    const live = state.live[name];
    // A page with no description typed is described by its own text; one
    // still named for a new page, by its first heading.
    const derived = name === 'description' ? facts.description?.derived && !live?.trim() : live === facts.title?.placeholder;
    if (facts[name] && live !== undefined && !derived) {
      // Renamed: no longer the name for a new page. Typed: no longer the
      // page's own text.
      facts[name] = { ...facts[name], value: live, placeholder: undefined, derived: undefined };
    }
  }
  const lookup = lookupOf(server, facts, picked);
  const text = textOf(lookup);
  const layers = {
    target: state.edits.target,
    from_default: server.target?.from_default ?? {},
    site: server.site.values,
  };
  const effective = cascade(
    merge(layers.from_default, layers.target),
    layers.site,
  );
  let shown = texts(
    effective,
    text,
    server.separator,
    server.site.values.title_end,
    homeTitle(server, facts),
  );
  // Once nothing is unsent and Canvas's inputs are what the server saw, the
  // server's text is the truth.
  const resolved = serverTexts(server, shown);
  const settled =
    !unsent(state) &&
    (['title', 'description'] as const).every(
      (name) => facts[name]?.value === server.facts[name]?.value,
    );
  if (resolved && settled) {
    if (
      process.env.NODE_ENV !== 'production' &&
      JSON.stringify(resolved) !== JSON.stringify(shown)
    ) {
      console.warn('canvas_metatag: client and server text differ', {
        client: shown,
        server: resolved,
      });
    }
    shown = resolved;
  }
  const robots = server.resolved?.head.meta.find(
    (row) => row.name === 'robots',
  )?.content;
  const noindex = effective.robots?.noindex === true;
  // The server's robots tag describes the working copy only once its robots
  // settings are sent.
  const byConfig =
    !noindex && !robotsUnsent(state) && /(^|,\s*)noindex\b/.test(robots ?? '');
  const from = (path: string) => source(path, layers);
  return {
    facts,
    lookup,
    text,
    effective,
    texts: shown,
    source: from,
    hidden: noindex || byConfig,
    hiddenBy: noindex ? from('robots.noindex') : byConfig ? 'config' : null,
  };
}

/** What a field's counter counts: the typed text while the server refuses it, else the text in use. */
export function counted(typed: Value | undefined, refused: boolean, used: string): string {
  return refused && typed && 'text' in typed ? typed.text : used;
}

/** The four texts as they would read with a suggested variant applied (Suggest's trial), as view() makes them. */
export function variantTexts(
  server: StatePayload,
  view: View,
  variant: Partial<Record<SuggestField, string>>,
): Texts {
  return texts(
    {
      ...view.effective,
      // A title variant is the main part: the ending stays.
      ...(variant.title !== undefined ? { title: { text: variant.title } } : {}),
      social: {
        ...view.effective.social,
        ...(variant['social.title'] !== undefined ? { title: { text: variant['social.title'] } } : {}),
        ...(variant['social.description'] !== undefined ? { description: { text: variant['social.description'] } } : {}),
      },
    },
    // A page's description is Canvas's own: its Description fact.
    (value, form) =>
      variant.description !== undefined && 'fact' in value && value.fact === 'description'
        ? variant.description
        : view.text(value, form),
    server.separator,
    server.site.values.title_end,
    homeTitle(server, view.facts),
  );
}

// The write procedure (one call at a time).

export interface DraftIO {
  /** The working copy, read fresh. */
  edits(): SeoValues;
  /** The last server-confirmed values, read fresh. */
  server(): SeoValues;
  /** Paths the server refused and the user has not edited since, read fresh. */
  refused(): string[];
  /** No layout request in flight. */
  whenIdle(): Promise<void>;
  /** Null: the editor cannot vouch for a write. */
  token(): EditorToken | null;
  /** Throws ApiError. A page's answer carries the stored draft's head. */
  put(values: SeoValues, token: EditorToken): Promise<{ values: SeoValues; resolved?: Resolved }>;
  /** The head of the draft just written: the previews follow it at once. */
  drawn(resolved: Resolved): void;
  /** No editor request ran for `ms`. */
  quiet(ms: number): Promise<void>;
  /** Throws ApiError. */
  getState(): Promise<StatePayload>;
  refuse(fields: Record<string, string>, places?: Record<string, { item: number; path: string }>): void;
  /** Our write is in the draft: replace the server truth, never the inputs. */
  confirmed(state: StatePayload, sent: string): void;
}

/**
 * `failed`: the change could not be stored in the draft after five tries.
 * `unchanged`: nothing was written, because what would be sent is what the
 * server holds (a row added and left empty).
 */
export type DraftResult = 'done' | 'unchanged' | 'readonly' | 'failed' | ApiError;

/**
 * What is sent: the working copy, with every refused path put back to its
 * last confirmed value. A refused field never deletes a saved one.
 */
export const draftPayload = (
  wanted: SeoValues,
  server: SeoValues,
  refused: string[],
): SeoValues => prune(restored(wanted, server, refused), true);

/**
 * What is wanted, with each refused field back at its last confirmed value.
 *
 * Other tags are numbered as edited, the stored ones as stored: once a row
 * was removed or added, the stored row at a refused row's place may be
 * another tag. A refused row takes the stored one's field only when that is
 * the same row (the same tag for a value, the same value for a key);
 * otherwise it is left out (an empty row in its place, which is never sent),
 * and no other row's value is ever put in it.
 */
const restored = (wanted: SeoValues, server: SeoValues, refused: string[]): SeoValues =>
  refused.reduce((values, path) => {
    const match = /^tags\.(\d+)(?:\.(key|value))?$/.exec(path);
    if (match) {
      const mine = values.tags?.[Number(match[1])];
      const stored = server.tags?.[Number(match[1])];
      const same =
        !!mine && !!stored && (match[2] === 'value' ? tagIdentity(mine) === tagIdentity(stored) : match[2] === 'key' && canon(mine.value ?? null) === canon(stored.value ?? null));
      if (!same) {
        return mine ? setPath(values, `tags.${match[1]}`, {} as TagRow) : values;
      }
    }
    return setPath(values, path, getPath(server, path));
  }, wanted);

const asApiError = (error: unknown) =>
  error instanceof ApiError
    ? error
    : new ApiError('network', 'The server did not answer.');

/**
 * The measured loss-free sequence: wait for the editor to be idle, write,
 * wait for quiet, read back, and go again when an editor save overwrote ours.
 */
export async function saveDraft(io: DraftIO): Promise<DraftResult> {
  // A refusal that names new paths is retried without counting as an attempt;
  // the cap only guards against a server that never stops naming new ones.
  let refusals = 0;
  let wrote = false;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const wanted = prune(io.edits());
    const payload = draftPayload(wanted, io.server(), io.refused());
    // Nothing to write: no refusal pending, and what would be sent is what
    // the server holds.
    if (io.refused().length === 0 && canon(payload) === canon(io.server())) {
      return wrote ? 'done' : 'unchanged';
    }
    wrote = true;
    await io.whenIdle();
    const token = io.token();
    if (!token) {
      return 'readonly';
    }
    let stored: { values: SeoValues; resolved?: Resolved };
    try {
      stored = await io.put(payload, token);
    } catch (error) {
      const known = io.refused();
      // The server's row numbers, as the working copy's.
      const fields = error instanceof ApiError ? workingPaths(error.fields, restored(wanted, io.server(), known).tags) : {};
      if (
        error instanceof ApiError &&
        error.code === 'invalid' &&
        Object.keys(fields).some((path) => !known.includes(path)) &&
        ++refusals <= 20
      ) {
        io.refuse(fields, error.places);
        attempt--;
        continue;
      }
      return asApiError(error);
    }
    // The previews need not wait for the read-back: within a second of the
    // last keystroke (share-images).
    if (stored.resolved) {
      io.drawn(stored.resolved);
    }
    await io.quiet(250);
    let state: StatePayload;
    try {
      state = await io.getState();
    } catch (error) {
      return asApiError(error);
    }
    if (canon(state.target?.values ?? {}) !== canon(stored.values)) {
      // An editor save overwrote ours.
      continue;
    }
    const sent = canon(wanted);
    io.confirmed(state, sent);
    if (canon(io.edits()) === sent) {
      return 'done';
    }
    // Newer edits arrived while saving: go again with them.
    attempt = 0;
  }
  return 'failed';
}

// Never losing typed text, without replaying stale text.

/** Leaf differences as dotted path => new value; null = removed. Lists are leaves. */
export function diff(
  base: unknown,
  now: unknown,
  prefix = '',
): Record<string, unknown> {
  const from = isObj(base) ? base : {};
  const to = isObj(now) ? now : {};
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const [a, b] = [pruned(from[key], key), pruned(to[key], key)];
    // A value (typed text, a fact, a media item, a link) is one leaf.
    if ((isObj(a) && !isValue(a)) || (isObj(b) && !isValue(b))) {
      Object.assign(out, diff(a, b, `${prefix}${key}.`));
    } else if (JSON.stringify(a) !== JSON.stringify(b)) {
      out[`${prefix}${key}`] = b ?? null;
    }
  }
  return out;
}

export const applyChanges = <T>(
  values: T,
  changes: Record<string, unknown>,
): T =>
  Object.entries(changes).reduce(
    (out, [path, value]) => setPath(out, path, value ?? undefined),
    values,
  );

export const pendingKey = (key: string) => `canvas_metatag:pending:${key}`;

/** A stored entry, or null when it is missing or not one of ours. */
export function readPending(raw: string | null): Pending | null {
  try {
    const entry = JSON.parse(raw ?? 'null');
    return typeof entry?.uid === 'string' &&
      typeof entry.base === 'string' &&
      isObj(JSON.parse(entry.base)) &&
      isObj(entry.changes)
      ? { uid: entry.uid, base: entry.base, changes: entry.changes }
      : null;
  } catch {
    return null;
  }
}

/**
 * The entry for a working copy: its changes against the server values they
 * were first made against. Null when there is nothing to keep. With `only`,
 * the entry is limited to those paths (after a confirmed write: the refused
 * ones) and to what was typed, which exists nowhere else: a refused link,
 * fact or image can be picked again, and kept it would be sent again on every
 * opening.
 */
export function pendingFor(
  previous: Pending | null,
  uid: string | null,
  server: unknown,
  edits: unknown,
  only?: string[],
): Pending | null {
  const base = previous?.base ?? canon(server);
  const changes = Object.fromEntries(
    Object.entries(diff(JSON.parse(base), edits)).filter(
      ([path, value]) =>
        !only ||
        (only.includes(path) &&
          // A link, fact or image can be picked again; typed words, alone or
          // in a composition, exist nowhere else.
          !(isObj(value) && isValue(value) && !('text' in value) && !('parts' in value))),
    ),
  );
  return Object.keys(changes).length
    ? { uid: previous?.uid ?? uid ?? '', base, changes }
    : null;
}

/**
 * What to do with an entry found on open: `drop` (the change is already
 * there), `restore` (same user, same values as it was made against) or
 * `offer` (anything else: write nothing, ask).
 */
export function openPending(
  entry: Pending,
  uid: string | null,
  server: unknown,
): 'drop' | 'restore' | 'offer' {
  if (canon(applyChanges(server, entry.changes)) === canon(server)) {
    return 'drop';
  }
  return uid !== null && entry.uid === uid && canon(server) === entry.base
    ? 'restore'
    : 'offer';
}

// Where fields live and what they are called.

/** The tab that holds a field, by its dotted path within the scope. */
export function tabOf(scope: Scope, path: string): Tab {
  if (scope === 'site') {
    return /^identity\.(kind|name|logo|same_as|site_name|legal_name|description|email|telephone|address|opening_hours|subtype|links)/.test(path)
      ? 'identity'
      : 'defaults';
  }
  return path.startsWith('social.')
    ? 'social'
    : path.startsWith('schema.')
      ? 'schema'
      : 'search';
}

const LABELS: [RegExp, string][] = [
  [/^title$/, 'Title'],
  [/^(values\.)?title_end$/, 'Title ending'],
  [/^description$/, 'Description'],
  [/^canonical$/, 'Canonical address'],
  [/^social\.title$/, 'Social title'],
  [/^social\.description$/, 'Social description'],
  [/^social\.image$/, 'Image'],
  [/^(values\.)?robots\./, 'Search visibility'],
  [/^schema\.type$/, 'Page type'],
  [/^schema\.custom$/, 'Your own JSON-LD'],
  [/^schema\./, 'Structured data'],
  [/^identity\.kind$/, 'This site represents'],
  [/^identity\.name$/, 'Name'],
  [/^identity\.separator$/, 'Title separator'],
  [/^identity\.logo$/, 'Logo'],
  [/^identity\.default_image$/, 'Default image'],
  [/^identity\.colour$/, 'Colour'],
  [/^identity\.share_fallback$/, 'When a page has no image'],
  [/^identity\.same_as/, 'Profiles elsewhere'],
  [/^identity\.site_name$/, 'Site name'],
  [/^identity\.legal_name$/, 'Legal name'],
  [/^identity\.description$/, 'About'],
  [/^identity\.email$/, 'Email'],
  [/^identity\.telephone$/, 'Phone'],
  [/^identity\.address/, 'Address'],
  [/^identity\.opening_hours$/, 'Opening hours'],
  [/^identity\.subtype$/, 'Kind'],
  [/^identity\.links\.email$/, 'Email'],
  [/^identity\.links/, 'Profiles elsewhere'],
];

/** The field names of a set of paths, for "An earlier change wasn't saved: Title, Image". */
export const fieldNames = (paths: string[]): string[] => [
  ...new Set(
    paths.map(
      (path) => LABELS.find(([pattern]) => pattern.test(path))?.[1] ?? path,
    ),
  ),
];

/** Error paths of PUT /site, as paths into the site working copy. */
export const sitePaths = <T,>(fields: Record<string, T>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(fields).map(([path, message]) => [
      path.startsWith('identity.') || path === 'currency' ? path : `values.${path}`,
      message,
    ]),
  );

/**
 * What a preview's caption adds after its name, and its ⓘ text, from what is
 * not published: the previewed node (template scope) or the target. One "not"
 * at a time in the caption: the node's, else the template's.
 */
export function previewNote(note: {
  template: boolean;
  /** The target, a page or a template, is published (in use). */
  published: boolean;
  /** At template scope, the previewed node is published. */
  node: boolean;
  label: string;
  /** Hidden from search: the caption says so too. */
  hidden?: boolean;
}): { suffix: string | null; unpublished: string; info: string } {
  const type = inSentence(note.label);
  const draftNode = note.template && !note.node;
  const unpublished = draftNode
    ? `This ${type} isn't published yet. Its fields are read with your access until visitors can see it.${
        note.published ? '' : ' The template is not in use yet.'
      }`
    : '';
  const estimate =
    'This preview is an estimate; search engines sometimes rewrite titles and descriptions.';
  // Whatever the caption adds is said here too: a narrow caption leaves it out.
  return {
    suffix:
      draftNode || !note.published
        ? note.template && !draftNode
          ? 'Template not in use yet'
          : 'Not published yet'
        : null,
    unpublished,
    info: [
      draftNode
        ? unpublished
        : note.published
          ? ''
          : note.template
            ? 'The template is not in use yet.'
            : "This page isn't published yet.",
      note.hidden ? 'It is hidden from search engines.' : '',
      estimate,
      note.template && !draftNode
        ? `Switch the previewed ${type} with the preview picker in the top bar.`
        : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/**
 * Why a home page's name says nothing, and where it is renamed: one sentence
 * for the Title field and Checks. `titled`: the site's name titles it;
 * `type`: null on a page, the node type's label at template scope.
 */
export function homeNameSentence(name: string, titled: boolean, type: string | null): string {
  const by = titled ? ', so your site name titles it' : '';
  return type === null
    ? `This page is called “${name}”${by}. Rename the page in Page data to say what the site offers.`
    : `This ${inSentence(type)}'s title is “${name}”${by}. Rename the ${inSentence(type)} to say what the site offers.`;
}

/**
 * What a home page the site titles, staged to stop being it, is titled by
 * once Canvas publishes: its vague name. One sentence, at the Title field
 * and in Checks.
 */
export function leavingNameSentence(name: string, type: string | null): string {
  return type === null
    ? `This page stops being the home page when you publish, and its name, “${name}”, then titles it. Rename the page in Page data to say what it is.`
    : `This ${inSentence(type)} stops being the home page when you publish, and its title, “${name}”, then titles it. Rename the ${inSentence(type)} to say what it is.`;
}

/**
 * What the scope menu says under "This page" or "Every ‹Type›": the page's
 * name, or the node previewed, and "home page" when it is; a home page the
 * site's name titles (`titled`) is called "Your home page", once.
 */
export function scopeNote(
  target: Pick<Target, 'scope' | 'label' | 'front'>,
  preview: { label: string } | null | undefined,
  titled: boolean,
): string {
  const page = target.scope === 'page';
  if (page && target.front === 'current' && titled) {
    return 'Your home page';
  }
  const name = page ? target.label : preview ? `Previewing ${preview.label}` : `No ${inSentence(target.label)} yet`;
  return target.front === 'current' ? `${name} · home page` : name;
}

/** Site › Publisher's "About the public address": where it comes from, in plain words. */
export function originNote(source: StatePayload['origin']['source']): string {
  return {
    settings: "The public address is set in the site's settings file.",
    frontend:
      "The public address is the headless frontend the editor previews with. If visitors use another one, set it in the site's settings file.",
    request:
      "Pages use the address each visitor typed, so http and https, or two host names, count as different addresses. A developer can set one public address in the site's settings file.",
  }[source];
}

/** What a caption says of the home page, or null (front-page). */
export function homeCaption(front: Target['front']): string | null {
  const words: Record<string, string> = {
    current: 'Home page',
    staged: 'Becomes the home page when you publish',
    leaving: 'Stops being the home page when you publish',
  };
  return words[front ?? ''] ?? null;
}

/**
 * What search engines read from the home page, true for the site's setup:
 * the site name and icon only from a host root, and only on condition
 * where a headless frontend serves the site. `page` names the home page:
 * "this page" on it, "your home page" anywhere else.
 */
export function homeSentence(
  server: {
    origin: { url: string; source: string };
    headless?: boolean;
    home?: { at_root: boolean } | null;
    /** Verification codes are named only when some are set. */
    site?: { identity: { verification?: unknown[] } };
  },
  page: 'this page' | 'your home page' = 'this page',
): string {
  let root = '';
  try {
    root = new URL('/', server.origin.url).href;
  } catch {
    // No public address: nothing to name.
  }
  const codes = !!server.site?.identity.verification?.length;
  const read = server.home?.at_root === false
    ? `Search engines read site names and icons from ${root}, which this site does not control.${codes ? ` They read verification codes from ${page}.` : ''}`
    : codes
      ? `Search engines read your site name from ${page}, with its icon and verification codes.`
      : `Search engines read your site name and icon from ${page}.`;
  return server.headless && server.origin.source === 'frontend'
    ? `If your frontend serves ${page} at its home address, ${read.charAt(0).toLowerCase()}${read.slice(1)}`
    : read;
}

/**
 * Site's "Home page" row: what the home page is, at rest, and what this
 * module does there, on demand. Read-only: the front page setting is site
 * configuration, changed in Basic site settings by who may (design D13).
 */
export function homeRow(server: Pick<StatePayload, 'home' | 'langcode' | 'languages' | 'origin' | 'headless' | 'can' | 'site'>): {
  value: string;
  /** Sentences; an address in them is set off with backticks (`/home`). */
  lines: string[];
  /** Drupal paths without their leading slash, opened in a new tab. */
  open: { label: string; href: string } | null;
  /** The permanent address to copy, for who may set it. */
  permanent: string | null;
  settings: boolean;
} {
  const home = server.home;
  const pages = home?.pages ?? {};
  const page = pages[server.langcode] ?? Object.values(pages)[0];
  const admin = !!server.can.site_config;
  const lines: string[] = [];
  const value = page?.owned
    ? `${page.label} (${page.entity_type === 'canvas_page' ? 'Canvas page' : page.type ?? 'content'})`
    : page ? page.label : 'A listing or another page';
  let open: { label: string; href: string } | null = null;
  // Canvas's staged "Set as homepage": said first. Canvas sets the home page
  // to that page's permanent address when it publishes.
  if (home?.staged) {
    lines.push(`“${home.staged}” becomes the home page when you publish.`);
  }
  if (page?.owned) {
    lines.push(homeSentence(server, 'your home page'));
    open = page.entity_type === 'canvas_page'
      ? { label: 'Open page', href: `canvas/editor/canvas_page/${page.id}` }
      : page.template
        ? { label: `Open Every ${page.type ?? 'item'}`, href: `canvas/template/node/${page.template.split('.')[1]}/full/${page.id}` }
        : null;
  } else {
    lines.push(
      "SEO doesn't publish the home page's title, description or site markup, so search engines won't find your site name there, and the verification codes set in SEO aren't on it.",
    );
  }
  // A page per language: each is named, and only the alias gives each
  // language its own (the server then has no single permanent address).
  const own = Object.entries(pages);
  const several = new Set(own.map(([, one]) => `${one.entity_type}:${one.id}`)).size > 1;
  if (several) {
    lines.push(`Each language has its own home page: ${own.map(([langcode, one]) => `${server.languages[langcode] ?? langcode} “${one.label}”`).join(', ')}.`);
  }
  if (home?.alias) {
    lines.push(
      several
        ? `Set by its address \`${home.alias}\`, which leads to each language's own page: changing that address stops the home page from opening.`
        : `Set by its address \`${home.alias}\`: changing that address stops the home page from opening.`,
    );
  }
  for (const root of home?.missing ?? []) {
    lines.push(`\`${root.path}\` doesn't open a page: the ${server.languages[root.langcode] ?? root.langcode} version has no home page.`);
  }
  if ((home?.alias || home?.missing.length) && !admin) {
    lines.push('A site administrator can change which page is the home page.');
  }
  return {
    value,
    lines,
    open,
    permanent: admin && home?.alias && !home.staged ? home.permanent : null,
    settings: admin,
  };
}

// Footer and strips: what the shell says, as data.

/**
 * The smallest image most link previews show as a large card: 600 px wide,
 * and as tall as the card hint's own minimum. The head's card hint uses the
 * same rule (Resolver::LARGE_CARD).
 */
const LARGE_CARD = { width: 600, height: 157 } as const;

/** What an image is short of for a large card ("600 px wide"); '' if nothing. */
const shortOf = (width: number, height: number) =>
  width < LARGE_CARD.width
    ? `${LARGE_CARD.width} px wide`
    : height < LARGE_CARD.height
      ? `${LARGE_CARD.height} px tall`
      : '';

/** Why the link preview draws a small card; '' for a large one. */
export function smallCard(image: { width: number; height: number } | null) {
  if (!image) {
    return 'Small card: no image';
  }
  const short = shortOf(image.width, image.height);
  return short && `Small card: image under ${short}`;
}

/** The least an image needs for a large card ("at least 600 px wide"); '' when it has it. */
export function largeCardNeeds(width: number, height: number) {
  const short = shortOf(width, height);
  return short && `at least ${short}`;
}

/**
 * A file size as the 5 MB rule counts it (1 MB = 1024 × 1024 bytes):
 * "10.2 MB", "840 KB".
 */
export function fileSize(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb < 1024
    ? `${kb} KB`
    : `${(bytes / 1048576).toFixed(1).replace(/\.0$/, '')} MB`;
}

/** Half of a character drawn with two UTF-16 units. */
const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * Text cut inside a character (half an emoji pasted) cannot be sent as JSON:
 * the half becomes the replacement character, which can.
 */
export const wellFormed = (text: string) =>
  text.replace(LONE_SURROGATE, '\uFFFD');

/** "1200 × 630", never broken across lines. */
export const dimensions = (width: number, height: number) =>
  `${width} × ${height}`;

/** Drupal knows the image's size: an image it can't read (a BMP) is 0 × 0. */
export const sizeKnown = (image: { width: number; height: number }) => image.width > 0 && image.height > 0;

/** "1200 × 630", or "Size unknown" for an image whose size Drupal doesn't know. */
export const sizeText = (image: { width: number; height: number }) =>
  sizeKnown(image) ? dimensions(image.width, image.height) : 'Size unknown';

/** "1770 × 996 · 249 KB", the weight when the server knows it. */
export const imageSize = (image: {
  width: number;
  height: number;
  bytes?: number;
}) => `${sizeText(image)}${image.bytes ? ` · ${fileSize(image.bytes)}` : ''}`;

/**
 * A change is on its way to the server, or its output is being read back:
 * what the server resolved is about to change.
 */
export const catchingUp = (state: State) =>
  state.save.target.phase === 'pending' ||
  state.save.target.phase === 'saving' ||
  state.save.site.phase === 'saving';

export type FooterAction =
  'output' | 'undo' | 'goto' | 'retry' | 'discard' | 'save' | 'hide';

export interface Footer {
  dot: 'gray' | 'blue' | 'spinner' | 'ok' | 'error' | 'info' | 'warn';
  text: string;
  actions: FooterAction[];
  /** A button's own label, in place of its usual one. */
  labels?: Partial<Record<FooterAction, string>>;
}

/** "Oak desk lamp, Membership and 2 more" */
export const placesText = (effect: { count: number; places: string[] }) => {
  const named = effect.places.slice(0, 25);
  const more = effect.count - named.length;
  return more > 0
    ? `${named.join(', ')} and ${more} more`
    : named.join(', ').replace(/, ([^,]*)$/, ' and $1');
};

const attention = (count: number) =>
  `${count} ${count === 1 ? 'field needs' : 'fields need'} attention`;

export function footer(state: State): Footer {
  const server = state.server;
  if (state.phase !== 'ready' || !server) {
    return { dot: 'gray', text: '', actions: [] };
  }
  if (state.flash) {
    // A jump that came with an edit (a Checks fix of Site) keeps the bar's
    // buttons: the focused field says where it went.
    const rest = state.flash.startsWith('Moved to ') ? footer({ ...state, flash: null }) : null;
    return rest?.actions.some((action) => action !== 'output') ? rest : { dot: 'info', text: state.flash, actions: [] };
  }
  const save = state.save[state.scope];
  // Fields, not lines: two bad lines of Profiles are one field to fix.
  const refused = new Set(Object.keys(state.errors[state.scope]).map((key) => key.replace(/\.\d+$/, ''))).size;
  // Reset shows its own Undo, in the field's source line.
  const undo = state.undo && state.undo.text !== 'Reset' ? state.undo : null;

  if (state.scope === 'site') {
    const dirty: FooterAction[] = state.siteDirty ? ['discard', 'save'] : [];
    if (save.phase === 'saving') {
      return { dot: 'spinner', text: 'Saving…', actions: [] };
    }
    if (refused) {
      return {
        dot: 'error',
        text: attention(refused),
        actions: ['goto', ...dirty],
        ...(state.siteDirty && { labels: { save: 'Save and apply' } }),
      };
    }
    if (save.phase === 'error') {
      return { dot: 'error', text: save.message ?? '', actions: ['retry'] };
    }
    if (state.siteDirty && state.effect && state.effect.count > 0) {
      // Where the save changes structured data, said before it does; the
      // Currency field names the places.
      const where = state.effect.count === 1 ? state.effect.places[0] : `${state.effect.count} places`;
      return {
        dot: 'blue',
        text: `Also changes ${where}.`,
        actions: dirty,
        labels: { save: `Save and update ${where}` },
      };
    }
    // The site hidden from search is said first: it is the bigger change.
    if (state.siteDirty && state.edits.site.values.robots?.noindex === true && server.site.values.robots?.noindex !== true) {
      return {
        dot: 'warn',
        text: 'This asks search engines to drop every page.',
        actions: ['discard', 'hide'],
      };
    }
    // A saved code that goes may end the site's link with that service.
    const kept = new Set((state.edits.site.identity.verification ?? []).map((row) => `${row.name}\n${row.code}`));
    if (state.siteDirty && (server.site.identity.verification ?? []).some((row) => !kept.has(`${row.name}\n${row.code}`))) {
      return { dot: 'warn', text: 'Removing a code can disconnect the site from that service.', actions: dirty, labels: { save: 'Save and apply' } };
    }
    // Every Site setting applies to every page: where the save goes live is
    // said, and the button says it applies.
    if (state.siteDirty) {
      return {
        dot: 'blue',
        text: 'Live on every page when saved',
        actions: dirty,
        labels: { save: 'Save and apply' },
      };
    }
    if (undo) {
      return { dot: 'gray', text: undo.text, actions: ['undo'] };
    }
    return save.phase === 'saved'
      ? { dot: 'ok', text: 'Saved · live now', actions: [] }
      : { dot: 'gray', text: 'Live site settings', actions: [] };
  }

  const target = server.target;
  if (!target) {
    return { dot: 'gray', text: '', actions: [] };
  }
  const what = target.scope === 'page' ? 'page' : 'template';
  if (save.phase === 'pending' || save.phase === 'saving') {
    return { dot: 'spinner', text: 'Saving…', actions: [] };
  }
  if (refused) {
    return {
      dot: 'error',
      // Refused again for the same fields: that write stored nothing.
      text: `${attention(refused)} · ${
        save.phase === 'error' ? 'other changes not saved' : 'other changes saved'
      }`,
      actions: ['goto'],
    };
  }
  if (save.phase === 'error') {
    return { dot: 'error', text: save.message ?? '', actions: ['retry'] };
  }
  if (undo) {
    return { dot: 'ok', text: undo.text, actions: ['undo'] };
  }
  if (save.phase === 'saved') {
    return { dot: 'ok', text: 'Saved to draft', actions: [] };
  }
  if (state.readonly !== 'no') {
    return {
      dot: 'gray',
      text: 'Read-only',
      actions: state.readonly === 'empty' ? [] : ['output'],
    };
  }
  if (target.has_draft) {
    const name = (langcode: string) => server.languages[langcode] ?? langcode;
    return {
      dot: 'blue',
      text:
        target.default_langcode && target.default_langcode !== server.langcode
          ? `Draft of the ${name(server.langcode)} version · goes live with the ${name(target.default_langcode)} version`
          : target.scope === 'template' && target.canvas_label
            ? // The dash of Canvas's label never starts a line.
              `Draft · listed under Unpublished changes as “${target.canvas_label.replace(/ (?=[—–])/gu, '\u00a0')}”`
            : `Draft · goes live when you publish the ${what}`,
      actions: ['output'],
    };
  }
  return {
    dot: 'gray',
    text: target.published
      ? `Matches the published ${what}`
      : what === 'page'
        ? "Not published yet · search engines can't see this page"
        : 'Template not published yet · not in use',
    actions: ['output'],
  };
}

/**
 * The message for a load that edits something else: another page or another
 * language, also under the same title, never another node in a template's
 * preview (the caption names that one). Identity is the draft's key.
 */
export function nowEditing(
  was: StatePayload['target'] | undefined,
  next: StatePayload['target'],
): string | undefined {
  if (!next || next.auto_save_key === was?.auto_save_key) {
    return undefined;
  }
  return `Now editing ${next.scope === 'page' ? next.label : `Every ${next.label}`}`;
}

/**
 * Whether no other read-only state has been seen since the last load: a
 * 'store' state still fresh came with the load, one reached later (on a
 * save) did not.
 */
export const freshStore = (
  fresh: boolean,
  phase: State['phase'],
  readonly: State['readonly'],
): boolean => (phase !== 'ready' ? true : readonly !== 'store' ? false : fresh);

/**
 * Whether the editor's 'store' state is a draft on its way, which the dialog
 * holds back for up to 2 s: one that came with the load, never a language
 * mismatch between the editor and the server, which is known at load.
 */
export const holdsStore = (
  phase: State['phase'],
  readonly: State['readonly'],
  fresh: boolean,
  mismatch: boolean,
): boolean => phase === 'ready' && readonly === 'store' && fresh && !mismatch;

/**
 * The Site view's line for site administrators when AI suggestions are off.
 * The SEO settings permission does not open the status report, which names
 * what is missing and links to where to fix it.
 */
export const aiOffText = (reason: AiOffReason | null): string =>
  `AI suggestions are off: ${
    {
      not_usable: "the AI provider isn't ready to use.",
      no_prompt: 'a suggestion prompt is empty or missing.',
      no_provider: 'no AI provider is set up.',
    }[reason ?? 'no_provider']
  } Site administrators can see how to fix it in the status report.`;

/** Said by every control that asks for a suggestion. */
export const AI_SENDS = "Sends this page's text to the AI service.";

const ADMIN = 'Ask a site administrator.';
const AI_ERRORS: Record<string, string> = {
  ai_not_configured: "AI suggestions aren't set up on this site yet.",
  quota_exceeded: `The site's AI allowance is used up. ${ADMIN}`,
  rate_limited: 'The AI service is busy. Wait a minute, then try again.',
  invalid_response: "The AI answer couldn't be used.",
  // Drupal's own access check: an expired session or a lost permission.
  forbidden:
    'Your session or permissions changed. Reload the editor and try again.',
};
const BLOCKED = "The site's AI rules stopped this request.";

/**
 * The suggestion tray's sentence for a failed request, by error code, and
 * whether asking again can help. A guardrail stop can be steered round only
 * by other Refine text: the page text is not changed in the tray.
 */
export const aiError = (
  code: string | null,
  refined = false,
): { text: string; retry: boolean } =>
  code === 'blocked'
    ? {
        text: refined
          ? `${BLOCKED} Try different wording in Refine, or ask a site administrator.`
          : `${BLOCKED} ${ADMIN}`,
        retry: refined,
      }
    : {
        text:
          (code !== null && AI_ERRORS[code]) ||
          "The AI service didn't answer.",
        retry: !['ai_not_configured', 'quota_exceeded', 'forbidden'].includes(
          code ?? '',
        ),
      };

export const MESSAGES = {
  failed: "Couldn't save · your changes are kept here",
  unstored: 'This change could not be stored in the draft',
  signedOut:
    "You've been signed out. Sign in again in another tab, then try again.",
  restored: "Restored a change that hadn't been saved",
} as const;

export interface Strip {
  id: 'conflict' | 'store' | 'hidden' | 'offer';
  tone: 'amber' | 'blue';
  /** Strips that need action interrupt; the others are polite. */
  role: 'alert' | 'status';
  text: string;
  actions: ('reload' | 'show' | 'drop' | 'use')[];
}

/**
 * The exceptional states between the tabs and the scroll area: at most two,
 * in priority order. `mismatch`: the editor and the server name different
 * languages.
 */
export function strips(
  state: State,
  shown: View | null,
  mismatch: boolean,
): Strip[] {
  const target = state.server?.target;
  const out: Strip[] = [];
  if (state.phase !== 'ready' || !state.server) {
    return out;
  }
  if (state.scope === 'target' && target) {
    const what = target.scope === 'page' ? 'page' : 'template';
    if (state.readonly === 'conflict') {
      out.push({
        id: 'conflict',
        tone: 'amber',
        role: 'alert',
        text: `This ${what} was changed somewhere else. What you typed is kept.`,
        actions: ['reload'],
      });
    }
    if (state.readonly === 'store') {
      out.push({
        id: 'store',
        tone: 'amber',
        role: 'alert',
        text: `SEO can't save to this ${what} right now. Site settings still work.${
          mismatch
            ? ' The editor and the server disagree about the language being edited.'
            : ''
        }`,
        actions: ['reload'],
      });
    }
    if (shown?.hidden) {
      const name = state.server.languages[target.default_langcode ?? ''];
      const by = {
        target:
          what === 'page'
            ? 'set on this page'
            : `set for every ${target.label}`,
        default: `set on the ${name ?? 'default-language'} version`,
        site: 'set for the whole site',
        config: 'set in site configuration outside SEO',
        fallback: '',
      }[shown.hiddenBy ?? 'fallback'];
      out.push({
        id: 'hidden',
        tone: 'amber',
        role: 'status',
        text: `Hidden from search engines${by && ` · ${by}`}`,
        actions:
          shown.hiddenBy === 'target' && state.readonly === 'no'
            ? ['show']
            : [],
      });
    }
  }
  if (state.offer?.scope === state.scope) {
    out.push({
      id: 'offer',
      tone: 'blue',
      role: 'status',
      text: `An earlier change wasn't saved: ${fieldNames(
        Object.keys(state.offer.pending.changes),
      ).join(', ')}`,
      actions: ['drop', 'use'],
    });
  }
  return out.slice(0, 2);
}

// What the previews and rows say.

/**
 * A public address as a result shows it, part by part: host, segment,
 * segment; with the page's breadcrumb trail, the host and its crumbs, less
 * the first when it is the home page (the host says it).
 */
export function breadcrumb(url: string, trail: string[] = [], fromHome = false): string[] {
  try {
    const { host, pathname } = new URL(url);
    if (trail.length > 1) {
      return [host, ...trail.slice(fromHome ? 1 : 0)];
    }
    const parts = pathname.split('/').filter(Boolean);
    return [
      host,
      ...parts.map((part) => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      }),
    ];
  } catch {
    return url ? [url] : [];
  }
}

/**
 * The addresses the previews show: the page's public address (Canvas's live
 * path while it differs from the saved one), the canonical search engines
 * are asked to show instead, and the link card's host. None at all while the
 * head carries no address (on a host visitors can't reach): Checks says why.
 */
export function shownAddresses(
  server: StatePayload,
  shown: Pick<View, 'facts' | 'effective'>,
  /** Canvas's live alias of a page. */
  alias: string | undefined,
): { address: string; elsewhere: string; host: string } {
  if (server.resolved?.schema.unaddressed) {
    return { address: '', elsewhere: '', host: '' };
  }
  const base = server.origin.url;
  const saved = shown.facts.url?.value || server.preview?.url || '';
  let path = '';
  try {
    path = new URL(saved).pathname;
  } catch {
    // No saved address: the live path is all there is.
  }
  let address: string;
  // The home page is its home address (the state says which page is), with
  // its language prefix, whatever its alias; an unchanged alias keeps the
  // saved address with its language prefix.
  // A page staged to stop being the home page is still there until Canvas
  // publishes: its published head says so.
  if (!alias?.startsWith('/') || server.target?.front === 'current' || server.target?.front === 'leaving' || path.endsWith(alias)) {
    address = saved || (alias?.startsWith('/') ? base + alias : '');
  } else {
    const target = server.target;
    const prefix =
      target?.default_langcode &&
      server.langcode !== target.default_langcode &&
      path.startsWith(`/${server.langcode}/`)
        ? `/${server.langcode}`
        : '';
    address = base + prefix + alias;
  }
  // A canonical set here shows at once; a path is put on the public address.
  const canonical = shown.effective.canonical?.trim() ?? '';
  const elsewhere = canonical.startsWith('/') ? base + canonical : canonical;
  let host = '';
  try {
    host = new URL(base).host;
  } catch {
    // No public address: the card shows none.
  }
  return { address, elsewhere: elsewhere === address ? '' : elsewhere, host };
}

/** The search result's description, and whether it is a note rather than the text. */
export function resultDescription(
  description: string,
  robots: Robots | undefined,
  headless: boolean,
  measurer: Measurer,
): { text: string; muted: boolean } {
  if (robots?.nosnippet === true || robots?.max_snippet === 0) {
    return { text: 'No description: text previews are off', muted: true };
  }
  return description
    ? { text: previewText('description', description, measurer), muted: false }
    : { text: emptyDescription('search', headless), muted: true };
}

/**
 * What the Structured data view says in place of its read-back, '' for
 * nothing: while the head carries no address, no structured data is sent,
 * so there is nothing to read back and no search feature to earn.
 */
export const unsentSchema = (report: { unaddressed?: boolean } | undefined): string =>
  report?.unaddressed ? 'No structured data is sent: page addresses are left out.' : '';

/**
 * The search result preview's accessible name: what it shows, its
 * description or the sentence in its place ("Search engines will pick text
 * from the page."), as the link preview's name does.
 */
export function resultName(shown: {
  hidden: boolean;
  site: string;
  /** breadcrumb() of the address; none when the head has none. */
  crumbs: string[];
  title: string;
  description: { text: string; muted: boolean };
}): string {
  const where = [shown.site, shown.crumbs.join(', ')].filter(Boolean).join(', ');
  const { text, muted } = shown.description;
  const said = muted ? text.replace(/([^.!?])$/u, '$1.') : `Description: ${text}`;
  return `${shown.hidden ? 'Not shown in search results. ' : ''}Search result preview, estimate. ${where ? `${where}. ` : ''}Title: ${shown.title}. ${said}`;
}

/**
 * Beside the site's title example: the example is the site's pattern, and
 * the previewed item may end its title its own way ("Every Article sets its
 * own ending."); '' when it follows the site.
 */
export const ownEndingNote = (target: StatePayload['target'], source: Source): string =>
  !target || (source !== 'target' && source !== 'default')
    ? ''
    : target.scope === 'template'
      ? `Every ${target.label} sets its own ending.`
      : 'This page sets its own ending.';

/** An ISO date or date-time in words, as written: the time is the site's own. */
export const dateText = (value: string): string => dateWords(value, 'en') ?? value;

/** "a" or "an" for a type's label. */
export const article = (label: string) =>
  /^[aeiou]/i.test(label) ? 'an' : 'a'; // cspell:disable-line

/**
 * The social image as the working copy has it, without waiting for the
 * server: the image, the words for where it comes from, and the state of a
 * link that gives nothing for the previewed item.
 */
export function socialImage(
  state: State,
  shown: View,
): {
  image: ShownImage | null;
  from: string;
  state?: 'empty' | 'hidden' | 'broken';
  passed?: ShownImage;
  unshown?: true;
  hidden?: true;
  /** The chosen image the server does not share (unshown). */
  chosen?: ShownImage;
  /** The linked field whose image the server passed over, by its label. */
  field?: string;
} {
  const server = state.server!;
  const value = shown.effective.social?.image;
  const resolved = server.resolved?.image ?? null;
  // The server's answer describes the working copy once nothing is unsent.
  const settled = !unsent(state);
  const site =
    settled && resolved?.source === 'site'
      ? resolved
      : (shown.lookup.media[server.site.identity.default_image] ?? null);
  // The rest of the chain: the Image fact, a Canvas page's first component
  // image (the server's word), then the site's choice for pages without an
  // image: a card made from the title, the site's image or none. A card that
  // can't be made gives the site's image.
  const fallback = (): { image: ShownImage | null; from: string; passed?: ShownImage; hidden?: true } => {
    const own = resolve({ fact: 'image' }, 'image', shown.lookup);
    // The server passed over it: too small, or of a kind links can't show.
    const passed = own.image && settled && server.resolved && server.resolved.image?.source !== 'entity' ? own.image : undefined;
    if (own.image && !passed) {
      return { image: own.image, from: 'Image' };
    }
    // The page's Image field holds one visitors can't see: said why.
    const hidden = !own.image && shown.facts.image?.hidden ? { hidden: true as const } : {};
    return { ...rest(), ...(passed ? { passed } : {}), ...hidden };
  };
  const rest = (): { image: ShownImage | null; from: string } => {
    if (settled && resolved?.source === 'component') {
      return { image: resolved, from: 'Component' };
    }
    const choice = server.site.identity.share_fallback ?? (site ? 'image' : 'card');
    const card = settled && server.resolved ? server.resolved.share?.made === 'card' : !server.share?.missing;
    if (choice === 'card' && card) {
      return { image: null, from: 'Card' };
    }
    return choice !== 'none' && site
      ? { image: site, from: 'Site default image' }
      : { image: null, from: 'No image' };
  };
  if (value && 'media' in value) {
    if (settled && server.resolved && resolved?.source !== 'override') {
      // Chosen, but the server cannot emit it (not public, unpublished,
      // gone, too large): what is shared instead, in the words of rest().
      const chosen = shown.lookup.media[value.media];
      return {
        ...(chosen ? { chosen } : {}),
        image: resolved,
        from:
          resolved?.source === 'site'
            ? 'Site default image'
            : resolved?.source === 'component'
              ? 'Component'
              : resolved
                ? 'Image'
                : server.resolved.share?.made === 'card'
                  ? 'Card'
                  : 'No image',
        unshown: true,
      };
    }
    return {
      image:
        settled && resolved?.source === 'override'
          ? resolved
          : (shown.lookup.media[value.media] ?? null),
      from:
        shown.source('social.image') === 'default'
          ? `From the ${
              server.languages[server.target?.default_langcode ?? ''] ??
              'default-language'
            } version`
          : 'Chosen here',
    };
  }
  if (value && 'source' in value) {
    const link = resolve(value, 'image', shown.lookup);
    const label = rowOf(shown.lookup, value)?.label ?? '';
    // The server passed over the item's image (too small, too large, of a
    // kind links can't show): what it shares instead, and why.
    if (link.image && settled && server.resolved && (resolved?.source !== 'entity' || (!!link.image.url && resolved.url !== link.image.url))) {
      return { ...fallback(), passed: link.image, field: label.split(' › ')[0] };
    }
    if (link.image) {
      return { image: link.image, from: label };
    }
    // Empty, hidden or broken for this item: the default is used.
    const instead = fallback();
    return {
      ...instead,
      state: link.status === 'hidden' || link.status === 'broken' ? link.status : 'empty',
    };
  }
  return fallback();
}

/**
 * The image the link preview shows, and its size: the server's own bytes for
 * the draft (a card, a share version or the original file) while the image
 * is what the server saw; a newly chosen image until the server has it.
 */
export function sharedImage(
  state: State,
  shown: View,
): { src: string; width: number; height: number } | null {
  const server = state.server!;
  const resolved = server.resolved;
  const saw = JSON.stringify(server.target?.values?.social?.image ?? null);
  if (resolved && JSON.stringify(state.edits.target.social?.image ?? null) === saw) {
    const share = resolved.share;
    if (share?.made && share.url && share.made !== 'original') {
      return { src: share.url, width: 1200, height: 630 };
    }
    return share?.url && resolved.image ? { src: share.url, width: resolved.image.width, height: resolved.image.height } : null;
  }
  const { image } = socialImage(state, shown);
  return image ? { src: image.url ?? image.thumb, width: image.width, height: image.height } : null;
}

/**
 * Where the social image comes from, in the image field's words. `from` is
 * socialImage()'s.
 */
export function imageSource(from: string, siteCard = false): string {
  const words: Record<string, string> = {
    Image: 'From the Image field',
    Component: "From the page's first image",
    // A home page titled by the site shares the site card (design D10).
    Card: siteCard ? 'Your logo and site name' : 'Made from the title',
    'Site default image': "The site's image",
  };
  return words[from] ?? from;
}

/**
 * Why a page's image field names what is shared instead of its image, once:
 * a chosen image or the Image field's image visitors can't see, or one the
 * server passed over. `via` names the field.
 */
export function imageNote(
  found: { passed?: ShownImage; unshown?: true; hidden?: true; chosen?: ShownImage },
  via = 'Image',
): string | undefined {
  if (found.unshown) {
    return found.chosen && found.chosen.width * found.chosen.height > SHARE_MAX_PIXELS
      ? 'The chosen image is too large to share (over 24 megapixels)'
      : "The chosen image can't be shown publicly";
  }
  if (found.passed) {
    return found.passed.width < 600 || found.passed.height < 315
      ? `The ${via} field's image is too small to share (${dimensions(found.passed.width, found.passed.height)})`
      : `Links can't show the ${via} field's image`;
  }
  return found.hidden ? `The ${via} field's image can't be shown publicly` : undefined;
}

/**
 * Where a page's title comes from while nothing is typed for it: its name,
 * or, while it still has the name Canvas gives a new page ("Name this page"
 * in Checks), its first heading.
 */
export function pageTitleSource(facts: View['facts']): string {
  return fromHeading(facts) ? "From the page's first heading" : 'From the page title';
}

/** Whether a page still named for a new page is titled by its first heading. */
export function fromHeading(facts: View['facts']): boolean {
  const title = facts.title;
  return !!title?.placeholder && title.value !== title.placeholder;
}

/**
 * At template scope, why the previewed item shares something else than its
 * image, as the missing-image case says it: "This article's Image is too
 * small to share (500 × 300), so it shares a card made from its title."
 * `field` names the field passed over, `from` is socialImage()'s and `via`
 * the field an Image fact it shares instead comes from.
 */
export function passedNote(passed: ShownImage, field: string, typeLabel: string, from: string, via?: string): string {
  const why = !sizeKnown(passed)
    ? "can't be shared"
    : passed.width < 600 || passed.height < 315
      ? `is too small to share (${dimensions(passed.width, passed.height)})`
      : passed.width * passed.height > SHARE_MAX_PIXELS
        ? 'is too large to share (over 24 megapixels)'
        : "can't be shared";
  const shares =
    from === 'Card'
      ? 'a card made from its title'
      : from === 'Site default image'
        ? "the site's image"
        : from === 'Image'
          ? `its ${via ?? 'Image'} field's image`
          : 'no image';
  return `This ${inSentence(typeLabel)}'s ${field} ${why}, so it shares ${shares}.`;
}

/**
 * What items of a type without an image share, by the site's choice: "Each
 * event without one shares a card made from its title." For a type whose
 * image follows a field its row already names, only what an item without it
 * shares: "An event without one shares a card made from its title."
 */
export function withoutImage(state: State, typeLabel: string, field?: boolean): string {
  const server = state.server!;
  const { share_fallback: choice, default_image } = server.site.identity;
  const shares =
    choice === 'card' && !server.share?.missing
      ? 'a card made from its title'
      : choice !== 'none' && default_image
        ? "the site's image"
        : 'no image';
  const type = inSentence(typeLabel);
  return field
    ? `${article(type) === 'an' ? 'An' : 'A'} ${type} without one shares ${shares}.`
    : `Each ${type} without one shares ${shares}.`;
}

/** Site › Sharing's samples: the home page only when the module makes its head. */
export function shareSamples(home: boolean | undefined): Array<'home' | 'page'> {
  return home ? ['home', 'page'] : ['page'];
}

/** The most pixels an image links share may have (ShareImage::MAX_PIXELS). */
export const SHARE_MAX_PIXELS = 24_000_000;

/**
 * What a picker tile warns of for an image links share, '' when it is used:
 * one under 200 pixels on either side is sent as a small thumbnail, one over
 * 24 megapixels is not shared. Anything else is shared, whole or cropped.
 */
export function shareWarning(item: { width: number; height: number }): string {
  // An unknown size (0 × 0) is no warning: the format is what matters then.
  if (!sizeKnown(item)) {
    return '';
  }
  return item.width < 200 || item.height < 200 ? 'Too small' : item.width * item.height > SHARE_MAX_PIXELS ? 'Too large' : '';
}

/** The short, typical title of a page sample away from a page. Mirrored in ApiController (SAMPLE_TITLE). */
export const SAMPLE_TITLE = 'About us';

/**
 * The page sample's title: the page in the editor at page scope; elsewhere,
 * and in the colour's sheet (a card it can always draw), a short, typical
 * one. Never longer than a title the server draws.
 */
export function sampleTitle(scope: string | undefined, title: string | undefined, colourSheet = false, titledBySite = false): string {
  // A home page the site's name titles shares the site card, never a card
  // of its name: the sample is another page's.
  return ((!colourSheet && !titledBySite && scope === 'page' && title) || SAMPLE_TITLE).slice(0, 255);
}

/** The largest side of a logo cards are drawn with (ShareCard::LOGO_MAX). */
export const LOGO_MAX = 4096;

/**
 * What the Logo row says under it: add one, or why shared images show the
 * initial instead (an SVG first: a smaller SVG would not help).
 */
export function logoNote(logo: { own: boolean; theme: boolean; svg: boolean; size: { width: number; height: number } | null; person?: boolean }): string | undefined {
  if (!logo.own && !logo.theme) {
    return 'Add your logo. It goes on shared images and your site icon.';
  }
  // A person's image is never the theme's logo (structured-data).
  if (!logo.own && logo.person) {
    return "Your theme's logo signs shared images only. Choose an image to show you in structured data.";
  }
  if (logo.svg) {
    return 'Shared images show your initial because your logo is an SVG. Choose a PNG version.';
  }
  if (logo.own && logo.size && Math.max(logo.size.width, logo.size.height) > LOGO_MAX) {
    return `Shared images show your initial because your logo is over ${LOGO_MAX} pixels. Choose a smaller version.`;
  }
  return undefined;
}

/** Where the cards' colour comes from, in words: no code, no contrast. */
export function colourWords(colour: string, drawn: ShareSample | null): string {
  return colour ? 'Your colour' : drawn?.picked ? 'Picked from your logo' : 'Neutral';
}

/** The colour sheet's contrast, measured on the card: "White text on #1A358D reads at 9.1:1." */
export function contrastText(drawn: ShareSample, typed = ''): string {
  if (!drawn.contrast) {
    return '';
  }
  const ink = drawn.text === '#FFFFFF' ? 'white' : 'dark';
  const contrast = `${drawn.contrast.toFixed(1)}:1`;
  // A colour of the user's own that the card shaded: said as theirs.
  if (typed && drawn.colour && typed.toUpperCase() !== drawn.colour.toUpperCase()) {
    return `Your ${typed.toUpperCase()} is shaded to ${drawn.colour} so ${ink} text reaches ${contrast}.`;
  }
  return `${ink === 'white' ? 'White' : 'Dark'} text on ${drawn.colour} reads at ${contrast}.`;
}

/** The Site working copy resolved for the page in context: what "Becomes:" shows there. */
export function siteTexts(state: State, shown: View, title?: string): Texts {
  const { identity, values } = state.edits.site;
  const name = identity.name.trim();
  return texts(
    cascade({}, values),
    (value, form) =>
      name && 'fact' in value && value.fact === 'site'
        ? identity.name
        : title !== undefined && 'fact' in value && value.fact === 'title'
          ? title
          : shown.text(value, form),
    // As the server stores it.
    identity.separator.trim(),
    values.title_end,
  );
}

export { sameValue };

/** The most parts a group shows in place; one with more is a box that opens a sheet. */
export const IN_PLACE_PARTS = 3;

/**
 * The sheet a detail's field is in, when it is a part of a group shown as a
 * box: a jump to it opens that sheet, on the part. A nested group ("the
 * venue's address") is focused at its first part. Null for a detail shown
 * in place.
 */
export function sheetOf(registry: Registry, typeId: string, key: string, scope: 'page' | 'template'): { group: string; focus?: string } | null {
  const type = registry[typeId];
  const prop = type?.props?.find((one) => one.key === key);
  const nested = type?.groups?.[key];
  const { parent: owner } = nested ?? {};
  const group = prop?.group ?? owner ?? (nested ? key : undefined);
  if (!type || !group || type.groups?.[group]?.shape === 'who') {
    return null;
  }
  const parts = (type.props ?? []).filter((one) => one.group === group && offered(registry, typeId, one.key, scope));
  if (parts.length <= IN_PLACE_PARTS) {
    return null;
  }
  const focus = prop ? key : nested?.parts.find((part) => parts.some((one) => one.key === part));
  return { group, ...(focus && focus !== group && { focus }) };
}
