// Other tags, AI use and the stop date: the dialog's side of the rules the
// server applies (Values::tagProblem(), tagValueProblem(), cascadeTags()).
// The sentences are the server's, from the policy in the state
// (data/head-tag-policy.json); only the floor is code here, as there.
import { dateWords } from './readback';
import type { Robots, TagPolicy, TagRow, Value } from './types';

/** The day one search engine starts reading AI use (design decision 9). */
export const AI_USE_FROM = '2027-02-01';

/** AI use directives in the tag, by stored key and value (Values::AI_USE). */
export const AI_USE: Record<'ai_answers' | 'ai_training', Record<string, string>> = {
  ai_answers: { own: 'ai-grounding:disallowextended', deny: 'ai-grounding:disallow' },
  ai_training: { deny: 'ai-training:disallow' },
};

/** At most this many rows per scope, and of one key. */
export const MAX_TAGS = 20;
export const MAX_PER_KEY = 10;
export const MAX_CODES = 10;

const KEY = /^[A-Za-z][A-Za-z0-9:._-]{0,63}$/;
const FLOOR_RELATIONS = ['me', 'author', 'license', 'alternate'];

/** A date, or a date and time, as the whole dialog writes one (readback dateWords()): "12 March 2027". */
export const dayWords = (date: string): string => dateWords(date, 'en') ?? date;

/** Now in the site's time zone, as YYYY-MM-DDTHH:MM. */
export function nowIn(zone = 'UTC', now = new Date()): string {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(now)
        .map((part) => [part.type, part.value]),
    );
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  } catch {
    return now.toISOString().slice(0, 16);
  }
}

/** Today in the site's time zone, as YYYY-MM-DD. */
export const today = (zone = 'UTC', now = new Date()): string => nowIn(zone, now).slice(0, 10);

/** Whether AI use is not read yet on a day (YYYY-MM-DD). */
export const aiUseNotYet = (day: string) => day < AI_USE_FROM;

/** A typed stop date: a calendar date, optionally with a time of day (Values::isStopDate()). */
export function isStopDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d)?$/.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * The stop date as shown, in the site's time zone: typed, or what the head
 * carries. YYYY-MM-DD, or YYYY-MM-DDTHH:MM when it has a time of day (the
 * end of a day the head carries is the day).
 */
export function stopDay(expires: Value | undefined, robots: string | undefined): string | null {
  if (expires && 'text' in expires && isStopDate(expires.text)) {
    return expires.text;
  }
  const emitted = /unavailable_after:(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(robots ?? '');
  return expires && emitted ? (emitted[2] === '23:59' ? emitted[1] : `${emitted[1]}T${emitted[2]}`) : null;
}

/**
 * Whether a stop date has passed at a moment (both in the site's time
 * zone): a date at the end of its day, a date and time at that minute.
 */
export const stopPassed = (stop: string, now: string): boolean => (stop.includes('T') ? stop < now : stop < now.slice(0, 10));

/** The AI use tag contents a set of directives gives, answers first. */
export function aiUseContents(robots: Robots | undefined): string[] {
  return (['ai_answers', 'ai_training'] as const)
    .map((key) => AI_USE[key][robots?.[key] ?? 'allow'])
    .filter((content): content is string => !!content);
}

/** The identity of a row: what the nearest scope wins and turns off. */
export function tagIdentity(row: Pick<TagRow, 'element' | 'key'> & { type?: string }): string {
  const key = row.key.toLowerCase();
  return row.element === 'link' ? `link:${key}${row.type ? `:${row.type.toLowerCase()}` : ''}` : `meta:${key}`;
}

/** Why a row's element and key are refused, with the control or reason it comes from. */
export interface TagProblem {
  message: string;
  control?: string;
  reason?: string;
}

/** Values::tagProblem(), over the server's policy. */
export function tagProblem(
  row: { element: string; attr?: string; key: string; type?: string },
  scope: 'page' | 'template' | 'site',
  policy: TagPolicy,
): TagProblem | null {
  const { messages } = policy;
  if (row.element !== 'meta' && row.element !== 'link') return { message: messages.element };
  if (!KEY.test(row.key)) return { message: messages.key };
  const lower = row.key.toLowerCase();
  const owned = (id: string, shown: string, control: string): TagProblem => ({
    message: messages.owned.replace('%key', policy.names[id] ?? shown).replace('%where', policy.controls[control]?.where ?? ''),
    control,
  });
  if (row.element === 'link') {
    if (policy.owned[`link:${lower}`]) return owned(`link:${lower}`, lower, policy.owned[`link:${lower}`]);
    const relations = policy.relations.filter((relation) => FLOOR_RELATIONS.includes(relation));
    const feed = !!row.type && !!policy.feeds[row.type.toLowerCase()];
    if (!relations.includes(lower) || (lower === 'alternate' ? !feed : !!row.type)) return { message: messages.relation };
    return null;
  }
  if (policy.verification.includes(lower)) {
    return scope === 'site' ? owned(lower, lower, 'services') : { message: messages.site_only, reason: 'site_only' };
  }
  // Another service's ownership proof, by the shape of its name: the site's too.
  if (scope !== 'site' && (policy.verification_suffixes ?? []).some((suffix) => lower.endsWith(suffix))) {
    return { message: messages.site_only, reason: 'site_only' };
  }
  if ([...policy.crawlers, policy.ai_use_crawler].includes(lower)) return { message: policy.reasons.crawler, reason: 'crawler' };
  if (policy.denied[lower]) return { message: policy.reasons[policy.denied[lower]], reason: policy.denied[lower] };
  if (policy.owned[lower]) return owned(lower, lower, policy.owned[lower]);
  const prefix = Object.keys(policy.owned_prefixes).find((one) => lower.startsWith(one));
  return prefix ? owned(lower, lower, policy.owned_prefixes[prefix]) : null;
}

/**
 * The script, data or file scheme text starts with (Values::scheme()):
 * tabs and line breaks before the colon do not hide one.
 */
export function schemeOf(text: string): string | null {
  const colon = text.indexOf(':');
  if (colon < 0) return null;
  // eslint-disable-next-line no-control-regex
  const probe = text.slice(0, colon).replace(/[\t\n\r]/g, '') + text.slice(colon);
  // eslint-disable-next-line no-control-regex
  const script = /^[ \x00-\x1F]*(javascript|vbscript)[ \t\n\x0B\f\r]*:/i.exec(probe);
  // eslint-disable-next-line no-control-regex
  const data = /^[ \x00-\x1F]*(data|file):[\t\n\r]*(?=[^ \t\n\x0B\f\r])/i.exec(probe);
  return (script ?? data)?.[1].toLowerCase() ?? null;
}

const HTTP = /^https?:\/\/[^/\s?#@]+(?:[/?#]\S*)?$/i;
/** A path on the public base (Values::PATH): RFC 3986 characters and non-ASCII text that is no control, format or space. */
const PATH = /^\/(?!\/)(?:[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#]|[^\x00-\x7F\p{C}\p{Z}])*$/u;

/** Values::tagValueProblem() for typed text, with the server's length sentences (Values::value()). */
export function tagValueProblem(text: string, meta: boolean, policy: TagPolicy): string | null {
  if (meta && text.length > 1000) return policy.messages.content;
  if (!meta && text.length > 2048) return 'Use at most 2048 characters.';
  const scheme = schemeOf(text);
  if (scheme) return policy.messages.scheme.replace('%scheme', scheme);
  if (!meta && !(HTTP.test(text) || PATH.test(text))) return policy.messages.address;
  return null;
}

/**
 * Why a type's row value, as the composer left it, is refused: its typed
 * text, or a composition's first typed part (Values::tagValueProblem()).
 */
export function typedValueProblem(value: Value | undefined, meta: boolean, policy: TagPolicy): string | null {
  if (value && 'text' in value) return value.text.trim() === '' ? null : tagValueProblem(value.text, meta, policy);
  const first = value && 'parts' in value ? value.parts.find((part): part is { text: string } => 'text' in part) : undefined;
  const scheme = first ? schemeOf(first.text) : null;
  return scheme ? policy.messages.scheme.replace('%scheme', scheme) : null;
}

/**
 * The rows of a scope whose value the server would refuse, by path: held
 * back from a write as its own refusals are (model.ts draftPayload()), so
 * nothing refused is sent while the text stays typed.
 */
export function refusedRows(rows: TagRow[] | undefined, policy: TagPolicy | undefined): Record<string, string> {
  if (!policy) return {};
  return Object.fromEntries(
    (rows ?? []).flatMap((row, index) => {
      const problem = row.off ? null : typedValueProblem(row.value, row.element === 'meta', policy);
      return problem ? [[`tags.${index}.value`, problem]] : [];
    }),
  );
}

/**
 * What became of an inherited row where it is shown (Values::cascadeTags():
 * per key, the nearest layer that has it wins with all its rows).
 *
 * - `applies`: it is in the head.
 * - `off`: this scope turns its key off.
 * - `here`: this scope has a row of its own for the key.
 * - `site`: a Metatag row whose key the site sets, with a row or a
 *   verification code.
 *
 * @param near
 *   The rows of the scope the sheet is for, as edited.
 * @param site
 *   At page or template scope, the site's rows; [] at site scope.
 * @param codes
 *   The site's verification names.
 */
export function inheritedState(row: TagRow, from: 'site' | 'metatag', near: TagRow[], site: TagRow[], codes: string[]): 'applies' | 'off' | 'here' | 'site' {
  const identity = tagIdentity(row);
  const has = (rows: TagRow[]) => rows.some((one) => !one.off && one.key.trim() !== '' && tagIdentity(one) === identity);
  if (has(near)) return 'here';
  if (from === 'metatag' && (has(site) || (row.element === 'meta' && codes.includes(row.key.toLowerCase())))) return 'site';
  return near.some((one) => one.off && tagIdentity(one) === identity) ? 'off' : 'applies';
}

/**
 * How the sheet shows an inherited row: its words (a value, or a sentence
 * about the row), the Metatag note at Site, and whether it has a switch.
 *
 * One switch per key, on its first row, at page or type scope only; never
 * for a key this scope may not hold (a verification name), nor read-only.
 */
export function inheritedView(input: {
  status: ReturnType<typeof inheritedState>;
  from: 'site' | 'metatag';
  scope: 'site' | 'target';
  /** "on this page", "for every Article". */
  here: string;
  /** The row's value as visitors get it. */
  shown: string;
  first: boolean;
  refused: boolean;
  readOnly: boolean;
}): { words: string; state: boolean; note: string | null; switchable: boolean } {
  const { status, from, scope, here } = input;
  const words =
    status === 'off' ? `Off ${here}` : status === 'here' ? (scope === 'site' ? 'Replaced by the site' : `Replaced ${here}`) : status === 'site' ? 'Replaced by the site' : input.shown;
  return {
    words,
    state: status !== 'applies',
    note: from === 'metatag' && scope === 'site' ? 'Changed in the Metatag module.' : null,
    switchable: scope === 'target' && !input.readOnly && input.first && (status === 'applies' || status === 'off') && !input.refused,
  };
}

/**
 * A scope's keys turned off that nothing it inherits sets any more: shown
 * apart, so stored state is never out of sight.
 *
 * @return
 *   Their indexes in the scope's rows.
 */
export function orphanOffs(rows: TagRow[], inherited: TagRow[]): number[] {
  const known = new Set(inherited.map(tagIdentity));
  return rows.flatMap((row, index) => (row.off && !known.has(tagIdentity(row)) ? [index] : []));
}

/** The empty sheet's words, for the scope. */
export const emptyTagsWords = (kind: 'page' | 'template' | 'site', readOnly: boolean): string => {
  const most = kind === 'site' ? 'Most sites need none.' : 'Most pages need none.';
  return readOnly ? `No other tags. ${most}` : `No other tags yet. ${most} When a service gives you a tag, paste it here and it becomes a row.`;
};

/** A row that was never given a key or a value: the working copy's only. */
export const unwritten = (row: TagRow): boolean => !row.off && !row.value && !row.key.trim();

/** Whether a scope holds as many rows as the server takes: a key turned off is not a row. */
export const tagsFull = (rows: TagRow[]): boolean => rows.filter((row) => !row.off && !unwritten(row)).length >= MAX_TAGS;

/** The sheet's line about rows a module adds in code, with "View output". */
export const moduleTagsWords = (count: number): string =>
  count === 1 ? '1 tag is added by a module in code.' : `${count} tags are added by modules in code.`;

/** Why Add tag is off: the scope holds as many rows as the server takes. */
export const fullTagsWords = (kind: 'page' | 'template' | 'site'): string =>
  `${MAX_TAGS} tags is the most ${kind === 'site' ? 'the site' : kind === 'page' ? 'a page' : 'a content type'} can have. Remove one to add another.`;

/** A scope's rows without a key turned off that one of its own rows now sets. */
export const withoutShadowedOff = (rows: TagRow[]): TagRow[] =>
  rows.filter((row) => !row.off || !rows.some((one) => !one.off && one.key.trim() !== '' && tagIdentity(one) === tagIdentity(row)));

/** A scope's rows with an inherited key turned off or back on. */
export function withOff(rows: TagRow[], from: TagRow, off: boolean): TagRow[] {
  const identity = tagIdentity(from);
  const rest = rows.filter((row) => !(row.off && tagIdentity(row) === identity));
  if (!off) return rest;
  const { element, attr, key } = from;
  const type = from.element === 'link' ? from.type : undefined;
  return [...rest, { element, attr, key, ...(type ? { type } : {}), off: true } as TagRow];
}

/**
 * A row's key as the sheet and Output show it: a link says it is one
 * ("link · me"), a feed its format ("RSS feed").
 */
export const keyLabel = (row: { element: string; key: string; type?: string }, feeds: Record<string, string> = {}): string =>
  row.element !== 'link' ? row.key : row.key === 'alternate' && row.type && feeds[row.type] ? `${feeds[row.type]} feed` : `link · ${row.key}`;

/** The tag a row gives, as markup in words: the row's preview line. */
export function tagLine(row: TagRow, value: string): string {
  const escape = (text: string) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
  return row.element === 'meta'
    ? `<meta ${row.attr}="${escape(row.key)}" content="${escape(value)}">`
    : `<link rel="${escape(row.key)}"${row.type ? ` type="${escape(row.type)}"` : ''} href="${escape(value)}">`;
}

/** Whether a key reads as an Open Graph or article property, which uses `property`. */
export const isPropertyKey = (key: string) => /^(og|article|book|profile|music|video|al):/i.test(key);

/** The kinds of link a row may be, in words. */
export const LINK_KINDS: { rel: string; label: string }[] = [
  { rel: 'me', label: 'Profile' },
  { rel: 'author', label: 'Author' },
  { rel: 'license', label: 'License' },
  { rel: 'alternate', label: 'Feed' },
];

/** The search preview's caption suffix for a stop date (seo-dialog). */
export const stopCaption = (stop: string | null, now: string): string | null =>
  stop === null ? null : stopPassed(stop, now) ? 'Past its stop date' : `Stops showing after ${dayWords(stop)}`;
