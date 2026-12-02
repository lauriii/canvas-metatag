// The verdicts of a paste and the Services input. The browser's parser
// itself (DOMParser, inert documents, hostile markup) is exercised in the
// real editor: tests/e2e/tags.spec.ts.
import { describe, expect, it } from 'vitest';

import policyFile from '../../data/head-tag-policy.json';
import { PASTE_MAX, type PastedElement, codesAddedWords, newCodes, readCode, reviewElements, reviewPaste } from './paste';
import type { TagPolicy, TagRow } from './types';

const policy = policyFile as unknown as TagPolicy;
// Protocol names, from the one data file that holds them.
const [CODE_NAME, OTHER_CODE_NAME] = policy.verification;
const el = (tag: string, attributes: Record<string, string>): PastedElement => ({ tag, attributes });

describe('Paste a snippet', () => {
  it('gives the mixed snippet of seo-dialog one verdict per element', () => {
    const result = reviewElements(
      [
        el('meta', { name: 'dcterms.rights', content: '© Example Co' }),
        el('meta', { name: 'robots', content: 'noindex' }),
        el('meta', { name: CODE_NAME, content: 'abc' }),
        el('meta', { property: 'og:title', content: 'Hi' }),
        el('meta', { 'http-equiv': 'refresh', content: '0;url=https://example.com' }),
        el('script', { src: 'https://example.com/a.js' }),
      ],
      'page',
      policy,
      [],
    );
    expect(result.verdicts?.map((one) => one.verdict)).toEqual([
      'Will be added',
      'Set in Search › Advanced',
      'Verification codes belong to the whole site',
      'Set in Social › Title',
      'Not allowed: it acts like a server header and can redirect visitors',
      'Scripts belong in the theme',
    ]);
    expect(result.verdicts?.[1].show).toBe('advanced');
    expect(result.verdicts?.[2].site).toBe(true);
    expect(result.verdicts?.[3].show).toBe('social_title');
    expect(result.verdicts?.filter((one) => one.row).map((one) => one.row)).toEqual([
      { element: 'meta', attr: 'name', key: 'dcterms.rights', value: { text: '© Example Co' } },
    ]);
  });

  it('refuses a tag with an attribute rows do not have, and language links', () => {
    const result = reviewElements(
      [
        el('link', { rel: 'alternate', type: 'application/rss+xml', href: '/feed.xml', media: 'handheld' }),
        el('meta', { name: 'rating', content: 'adult', onload: 'alert(1)' }),
        el('link', { rel: 'alternate', hreflang: 'fr', href: 'https://example.com/fr' }),
        el('link', { rel: 'ALTERNATE', type: 'Application/RSS+XML', href: '/feed.xml' }),
      ],
      'template',
      policy,
      [],
    );
    expect(result.verdicts?.map((one) => one.verdict)).toEqual([
      'Not allowed: it has an attribute other than name, property, content, rel, href and type',
      'Not allowed: it has an attribute other than name, property, content, rel, href and type',
      "Language links come from the page's translations",
      'Will be added',
    ]);
    expect(result.verdicts?.[3].row).toEqual({ element: 'link', attr: 'rel', key: 'alternate', type: 'application/rss+xml', value: { text: '/feed.xml' } });
  });

  it('says what is here already, and what is too much', () => {
    const existing: TagRow[] = [{ element: 'meta', attr: 'name', key: 'rating', value: { text: 'adult' } }];
    const result = reviewElements([el('meta', { name: 'Rating', content: 'adult' }), el('meta', { name: 'rating', content: 'general' })], 'page', policy, existing);
    expect(result.verdicts?.map((one) => one.verdict)).toEqual(['Already here', 'Will be added']);
    const full = Array.from({ length: 20 }, (_, n): TagRow => ({ element: 'meta', attr: 'name', key: `x${n}`, value: { text: 'x' } }));
    expect(reviewElements([el('meta', { name: 'y', content: 'y' })], 'page', policy, full).verdicts?.[0].verdict).toBe('Use at most 20 tags here. Remove one first');
  });

  it('keeps hostile values as text and refuses script addresses', () => {
    const result = reviewElements([el('meta', { name: 'al:web:url', content: 'java\tscript:alert(1)' }), el('meta', { name: 'note', content: '"><script>alert(1)</script>' })], 'page', policy, []);
    expect(result.verdicts?.[0].verdict).toBe('Addresses starting with javascript: are not allowed');
    expect(result.verdicts?.[1].row?.value).toEqual({ text: '"><script>alert(1)</script>' });
    // The echoed tag is written as the tag would be: quotes escaped.
    expect(result.verdicts?.[1].tag).toBe('<meta name="note" content="&quot;><script>alert(1)</script>">');
  });

  it('says a link without a relation is no kind of link, and drops control characters', () => {
    const result = reviewElements([el('link', { rel: '', href: '/x' }), el('meta', { name: 'note', content: 'a\u202Eb\u0007c' })], 'page', policy, []);
    expect(result.verdicts?.[0].verdict).toBe('Only profile, author, license and feed links can be added');
    expect(result.verdicts?.[1].row?.value).toEqual({ text: 'abc' });
  });

  it('does not count a key turned off towards the 20 (Values::tags())', () => {
    const rows = Array.from({ length: 19 }, (_, n): TagRow => ({ element: 'meta', attr: 'name', key: `x${n}`, value: { text: 'x' } }));
    const off: TagRow = { element: 'meta', attr: 'name', key: 'theme-color', off: true };
    expect(reviewElements([el('meta', { name: 'y', content: 'y' })], 'page', policy, [...rows, off]).verdicts?.[0].row).toEqual({ element: 'meta', attr: 'name', key: 'y', value: { text: 'y' } });
    expect(reviewElements([el('meta', { name: 'y', content: 'y' }), el('meta', { name: 'z', content: 'z' })], 'page', policy, [...rows, off]).verdicts?.[1].row).toBeUndefined();
  });

  it('does not count a key turned off towards the ten of that key', () => {
    const off: TagRow = { element: 'meta', attr: 'name', key: 'note', off: true };
    const pasted = Array.from({ length: 11 }, (_, n) => el('meta', { name: 'note', content: `n${n}` }));
    const verdicts = reviewElements(pasted, 'page', policy, [off]).verdicts ?? [];
    expect(verdicts.filter((one) => one.row)).toHaveLength(10);
    expect(verdicts[10].verdict).toBe(policy.messages.per_key.replace('%key', 'note').replace(/\.$/, ''));
  });

  it('says when there is nothing to read, or too much', () => {
    expect(reviewElements([], 'page', policy, [])).toEqual({ error: 'No meta or link tag found. Paste the whole tag, starting with <meta or <link.' });
    expect(reviewElements([el('script', {})], 'page', policy, [])).toEqual({ error: 'No meta or link tag found. Paste the whole tag, starting with <meta or <link.' });
    expect(reviewPaste('x'.repeat(PASTE_MAX + 1), 'page', policy, [])).toEqual({ error: 'Paste at most 20,000 characters.' });
  });
});

describe('the Services input', () => {
  const read = (found: PastedElement[]) => () => found;
  it('reads a whole tag, a bare code and refuses the rest', () => {
    expect(readCode(`<meta name="${CODE_NAME}" content="abc_DEF-123=">`, policy, read([el('meta', { name: CODE_NAME, content: 'abc_DEF-123=' })]))).toEqual({
      kind: 'tags',
      codes: [{ name: CODE_NAME, code: 'abc_DEF-123=' }],
      other: 0,
    });
    expect(readCode('  0123456789ABCDEF ', policy)).toEqual({ kind: 'bare', code: '0123456789ABCDEF' });
    expect(readCode('not a code!', policy)).toEqual({ kind: 'error', error: "This doesn't look like a code. Paste the code or the whole tag." });
    expect(readCode('<meta name="theme-color" content="#000">', policy, read([el('meta', { name: 'theme-color', content: '#000' })]))).toEqual({ kind: 'error', error: "This isn't a verification tag. Paste it in Other tags to see whether it can be added." });
    expect(readCode(`<meta name="${OTHER_CODE_NAME}" content="<b>">`, policy, read([el('meta', { name: OTHER_CODE_NAME, content: '<b>' })]))).toEqual({ kind: 'error', error: "This doesn't look like a code. Paste the code or the whole tag." });
  });

  it('takes every verification tag of a snippet and counts the other tags, links too', () => {
    const found = [
      el('meta', { property: 'og:title', content: 'Hi' }),
      el('meta', { name: OTHER_CODE_NAME, content: 'first' }),
      el('link', { rel: 'me', href: 'https://example.com/@a' }),
      el('meta', { name: CODE_NAME, content: 'second' }),
    ];
    expect(readCode('<meta …>', policy, read(found))).toEqual({
      kind: 'tags',
      codes: [
        { name: OTHER_CODE_NAME, code: 'first' },
        { name: CODE_NAME, code: 'second' },
      ],
      other: 2,
    });
  });

  it('adds a code once, and says what was already here in a quiet line', () => {
    const listed = [{ name: CODE_NAME, code: 'abc' }];
    expect(newCodes(listed, [{ name: CODE_NAME, code: 'abc' }, { name: CODE_NAME, code: 'def' }, { name: CODE_NAME, code: 'def' }])).toEqual({
      fresh: [{ name: CODE_NAME, code: 'def' }],
      already: 2,
    });
    expect(codesAddedWords(0, 1, 0)).toBe('Already here.');
    expect(codesAddedWords(1, 0, 0)).toBeNull();
    expect(codesAddedWords(1, 1, 0)).toBe('Added 1 code. 1 was already here.');
    expect(codesAddedWords(2, 0, 6)).toBe("Added 2 codes. The other tags aren't verification codes; paste them in Other tags to see what can be added.");
  });
});
