// "Paste a snippet" and the Services paste input: a pasted snippet is read
// for its meta and link elements only, in an inert document that is never
// adopted into the dialog, and each element gets the server's verdict in
// words. The pasted text is never sent or stored: only the rows that are
// added are, and the server checks them again. The only file that may use
// DOMParser (check-patterns.mjs).
import { MAX_PER_KEY, MAX_TAGS, tagIdentity, tagProblem, tagValueProblem } from './tags';
import type { TagPolicy, TagRow } from './types';

/** The most a paste may hold. */
export const PASTE_MAX = 20000;

/** One element found in a paste, and what becomes of it. */
export interface PasteVerdict {
  /** The element as markup, for its row in the list. */
  tag: string;
  /** The verdict in words. */
  verdict: string;
  /** The row it adds, when it may be added. */
  row?: TagRow;
  /** The control that sets its key: Show leads there. */
  show?: string;
  /** It belongs to the whole site: Go to Site. */
  site?: boolean;
}

/** What a paste gave: the verdicts, or a sentence when nothing can be read. */
export type PasteResult = { verdicts: PasteVerdict[]; error?: undefined } | { error: string; verdicts?: undefined };

const ROW_ATTRIBUTES = { meta: ['name', 'property', 'content'], link: ['rel', 'href', 'type'] };

/** An element of a paste: its name and its attributes, as the browser read them. */
export interface PastedElement {
  tag: string;
  attributes: Record<string, string>;
}

/**
 * The meta, link, script, style and base elements of a snippet, in document
 * order. The document is inert: nothing in it loads or runs, and it is never
 * adopted into the dialog.
 */
export function readElements(text: string): PastedElement[] {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  return [...doc.querySelectorAll('meta, link, script, style, base')].map((element) => {
    const attributes: Record<string, string> = {};
    for (const attribute of element.attributes) attributes[attribute.name.toLowerCase()] = attribute.value;
    return { tag: element.localName, attributes };
  });
}

/** An element as markup, for its row in the list: quotes in a value escaped, as the tag is written. */
const markupOf = ({ tag, attributes }: PastedElement) => {
  const escape = (text: string) => text.replace(/[&"]/g, (char) => (char === '&' ? '&amp;' : '&quot;'));
  const shown = Object.entries(attributes).map(([name, value]) => `${name}="${escape(value)}"`).join(' ');
  return `<${tag}${shown ? ` ${shown}` : ''}>`;
};

/** Every verdict a fragment, as "Will be added" is. */
const fragment = (text: string) => text.replace(/\.$/, '');

/** Control and bidi characters, which the server leaves out of a value (Values::strip()). */
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Each meta and link element of a paste with its verdict, for a scope.
 *
 * @param existing
 *   The scope's own rows: an equal one is "Already here".
 */
export function reviewPaste(text: string, scope: 'page' | 'template' | 'site', policy: TagPolicy, existing: TagRow[]): PasteResult {
  return text.length > PASTE_MAX ? { error: policy.messages.too_long } : reviewElements(readElements(text), scope, policy, existing);
}

/** The verdicts of the elements a paste holds (reviewPaste()). */
export function reviewElements(found: PastedElement[], scope: 'page' | 'template' | 'site', policy: TagPolicy, existing: TagRow[]): PasteResult {
  const { messages } = policy;
  if (!found.some((one) => one.tag === 'meta' || one.tag === 'link')) return { error: messages.nothing };
  const have = new Set(existing.filter((row) => !row.off).map((row) => `${tagIdentity(row)}\n${row.value && 'text' in row.value ? row.value.text : ''}`));
  const counted = new Map<string, number>();
  // A key turned off goes once a row of that key is added (withoutShadowedOff()).
  for (const row of existing.filter((one) => !one.off)) counted.set(tagIdentity(row), (counted.get(tagIdentity(row)) ?? 0) + 1);
  // A key turned off is not one of the rows (Values::tags()).
  let room = MAX_TAGS - existing.filter((row) => !row.off).length;
  return {
    verdicts: found.map((element): PasteVerdict => {
      const { tag, attributes } = element;
      const markup = markupOf(element);
      const named = (verdict: string, more: Partial<PasteVerdict> = {}): PasteVerdict => ({ tag: markup, verdict: fragment(verdict), ...more });
      if (tag === 'script') return named(messages.script);
      if (tag !== 'meta' && tag !== 'link') return named(messages.element);
      if (tag === 'meta' && attributes['http-equiv'] !== undefined) {
        const key = attributes['http-equiv'].toLowerCase();
        return named(policy.reasons[policy.denied[key] ?? 'header'] ?? policy.reasons.header);
      }
      if (tag === 'meta' && attributes.charset !== undefined) return named(policy.reasons.theme);
      if (tag === 'link' && attributes.hreflang !== undefined) return named(messages.language_link);
      const extra = Object.keys(attributes).filter((name) => !ROW_ATTRIBUTES[tag].includes(name));
      if (extra.length || (tag === 'meta' && attributes.name !== undefined && attributes.property !== undefined)) return named(messages.attribute);
      const attr = tag === 'link' ? 'rel' : attributes.property !== undefined ? 'property' : 'name';
      const key = attributes[attr] ?? '';
      // An empty relation is no kind of link the sheet adds.
      if (tag === 'link' && key.trim() === '') return named(messages.relation);
      // The row holds what the head will: no control or bidi characters.
      const value = (tag === 'meta' ? (attributes.content ?? '') : (attributes.href ?? '')).replace(UNSAFE, '');
      const row = (tag === 'meta'
        ? { element: 'meta', attr, key, value: { text: value } }
        : { element: 'link', attr: 'rel', key: key.toLowerCase(), ...(attributes.type ? { type: attributes.type.toLowerCase() } : {}), value: { text: value } }) as TagRow;
      const problem = tagProblem(row, scope, policy);
      if (problem?.control) return named(`Set in ${policy.controls[problem.control]?.where ?? ''}`, { show: problem.control });
      if (problem?.reason === 'site_only') return named(problem.message, { site: true });
      if (problem) return named(problem.message);
      const bad = value.trim() === '' ? messages.nothing : tagValueProblem(value, tag === 'meta', policy);
      if (bad) return named(bad);
      const identity = tagIdentity(row);
      if (have.has(`${identity}\n${value}`)) return named(messages.already);
      if ((counted.get(identity) ?? 0) >= MAX_PER_KEY) return named(messages.per_key.replace('%key', row.key));
      if (room <= 0) return named(messages.rows);
      room--;
      have.add(`${identity}\n${value}`);
      counted.set(identity, (counted.get(identity) ?? 0) + 1);
      return named(messages.added, { row });
    }),
  };
}

/**
 * What the Services input made of a paste: every verification tag in it (and
 * how many other tags it held), a bare code, or nothing usable.
 */
export type CodePaste =
  | { kind: 'tags'; codes: { name: string; code: string }[]; other: number }
  | { kind: 'bare'; code: string }
  | { kind: 'error'; error: string };

const CODE = /^[A-Za-z0-9_.=-]{1,128}$/;
const BAD_CODE = "This doesn't look like a code. Paste the code or the whole tag.";
const NOT_A_CODE = "This isn't a verification tag. Paste it in Other tags to see whether it can be added.";

/** Reads verification tags or a bare code (site-seo "Verification codes are part of the identity"). */
export function readCode(text: string, policy: TagPolicy, read: (text: string) => PastedElement[] = readElements): CodePaste {
  const trimmed = text.trim();
  if (!trimmed.startsWith('<')) {
    return CODE.test(trimmed) ? { kind: 'bare', code: trimmed } : { kind: 'error', error: BAD_CODE };
  }
  // Meta and link tags alike count as the paste's other tags.
  const tags = read(trimmed.slice(0, PASTE_MAX)).filter((one) => one.tag === 'meta' || one.tag === 'link');
  const named = tags.filter((one) => one.tag === 'meta' && policy.verification.includes(one.attributes.name?.toLowerCase() ?? ''));
  const codes = named
    .map((one) => ({ name: one.attributes.name!.toLowerCase(), code: one.attributes.content?.trim() ?? '' }))
    .filter((one) => CODE.test(one.code));
  if (codes.length === 0) {
    return { kind: 'error', error: tags.length && !named.length ? NOT_A_CODE : BAD_CODE };
  }
  return { kind: 'tags', codes, other: tags.length - named.length };
}

type Code = { name: string; code: string };

/** Pasted codes not listed yet, each once; and how many were. */
export function newCodes(listed: Code[], found: Code[]): { fresh: Code[]; already: number } {
  const seen = new Set(listed.map((one) => `${one.name}\n${one.code}`));
  const fresh = found.filter((one) => {
    const id = `${one.name}\n${one.code}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return { fresh, already: found.length - fresh.length };
}

/** What a paste into Services added, in a quiet line; null when nothing more is to be said. */
export function codesAddedWords(added: number, already: number, other: number): string | null {
  const parts = [
    added === 0 && already > 0 ? 'Already here.' : added > 0 && (already > 0 || other > 0) ? `Added ${added} ${added === 1 ? 'code' : 'codes'}.` : null,
    added > 0 && already > 0 ? `${already} ${already === 1 ? 'was' : 'were'} already here.` : null,
    other > 0 ? "The other tags aren't verification codes; paste them in Other tags to see what can be added." : null,
  ].filter((part): part is string => !!part);
  return parts.length ? parts.join(' ') : null;
}
