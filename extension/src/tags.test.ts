// cspell:ignore scription
import { describe, expect, it } from 'vitest';

import policyFile from '../../data/head-tag-policy.json';
import textCases from '../../tests/fixtures/text-cases.json';
import { advancedSummary, aiUseNote, summaryWords, videoSeconds, videoSecondsSaid } from './components/SearchTab';
import { rows as outputRows, sourceWords } from './components/Output';
import { isSentRow, workingPaths, writtenRows } from './model';
import {
  aiUseContents,
  dayWords,
  emptyTagsWords,
  fullTagsWords,
  inheritedState,
  inheritedView,
  isPropertyKey,
  isStopDate,
  keyLabel,
  moduleTagsWords,
  nowIn,
  orphanOffs,
  stopCaption,
  stopDay,
  stopPassed,
  tagIdentity,
  tagLine,
  tagProblem,
  tagValueProblem,
  tagsFull,
  typedValueProblem,
  withOff,
  withoutShadowedOff,
} from './tags';
import { britishDates } from './data.test-helper';
import type { Head, StatePayload, TagPolicy, TagRow } from './types';

const policy = policyFile as unknown as TagPolicy;
// Protocol names, from the one data file that holds them.
const [CODE_NAME, OTHER_CODE_NAME] = policy.verification;
const meta = (key: string, text = 'x', attr: 'name' | 'property' = 'name'): TagRow => ({ element: 'meta', attr, key, value: { text } });

describe('typed rows, as the server judges them (tests/fixtures/text-cases.json, "tags"; ValuesTest::testTags)', () => {
  type Case = { name: string; scope: 'page' | 'template' | 'site'; row: { element: string; attr: string; key: string; type?: string; text: string }; pad?: { key?: number; text?: number }; expect: string | null; at?: 'key' | 'value' };
  it.each((textCases as unknown as { tags: Case[] }).tags.map((one) => [one.name, one] as const))('%s', (_name, one) => {
    const row = { ...one.row, key: one.row.key + 'a'.repeat(one.pad?.key ?? 0), text: one.row.text + 'a'.repeat(one.pad?.text ?? 0) };
    const key = tagProblem(row, one.scope, policy)?.message ?? null;
    const value = key ? null : tagValueProblem(row.text, row.element === 'meta', policy);
    expect(key ? { at: 'key', message: key } : value ? { at: 'value', message: value } : null).toEqual(one.expect === null ? null : { at: one.at ?? 'key', message: one.expect });
  });
});

describe('the tag policy, as the server applies it (ValuesTest::testTags)', () => {
  it('points keys the dialog sets at their control', () => {
    expect(tagProblem(meta('og:image'), 'page', policy)).toEqual({ message: 'og:image is set in Social › Image.', control: 'social_image' });
    expect(tagProblem(meta('OG:Title', 'x', 'property'), 'template', policy)?.message).toBe('og:title is set in Social › Title.');
    expect(tagProblem({ element: 'link', attr: 'rel', key: 'canonical' }, 'page', policy)?.message).toBe('The canonical address is set in Search › Advanced.');
    expect(tagProblem(meta('og:image:secure_url'), 'page', policy)?.control).toBe('social_image');
  });

  it('keeps verification names for the whole site', () => {
    expect(tagProblem(meta(CODE_NAME), 'page', policy)).toEqual({ message: 'Verification codes belong to the whole site.', reason: 'site_only' });
    expect(tagProblem(meta(OTHER_CODE_NAME), 'site', policy)?.message).toBe(`${OTHER_CODE_NAME} is set in Site › Services.`);
  });

  it('refuses dangerous and misplaced keys with a reason', () => {
    expect(tagProblem(meta('refresh'), 'page', policy)?.message).toBe('Not allowed: it acts like a server header and can redirect visitors.');
    expect(tagProblem(meta(policy.ai_use_crawler), 'site', policy)?.reason).toBe('crawler');
    expect(tagProblem(meta(policy.crawlers[0]), 'page', policy)?.reason).toBe('crawler');
    expect(tagProblem(meta('viewport'), 'page', policy)?.message).toBe('Set by the theme.');
    expect(tagProblem(meta('og:email', 'x', 'property'), 'page', policy)?.message).toBe('Not allowed: personal data does not belong in the page head.');
    expect(tagProblem(meta('my tag'), 'page', policy)?.message).toBe('Use letters, digits and : . _ - only, starting with a letter.');
    // "description" with a Cyrillic letter e.
    expect(tagProblem(meta('dеscription'), 'page', policy)?.message).toBe('Use letters, digits and : . _ - only, starting with a letter.');
    expect(tagProblem(meta('keywords'), 'page', policy)).toBeNull();
  });

  it('allows four relations', () => {
    expect(tagProblem({ element: 'link', attr: 'rel', key: 'stylesheet' }, 'page', policy)?.message).toBe('Only profile, author, license and feed links can be added.');
    expect(tagProblem({ element: 'link', attr: 'rel', key: 'alternate' }, 'page', policy)?.message).toBe('Only profile, author, license and feed links can be added.');
    expect(tagProblem({ element: 'link', attr: 'rel', key: 'alternate', type: 'application/rss+xml' }, 'page', policy)).toBeNull();
    expect(tagProblem({ element: 'link', attr: 'rel', key: 'me' }, 'page', policy)).toBeNull();
  });

  it('refuses script addresses, whitespace or not, and checks link addresses', () => {
    expect(tagValueProblem('JaVa\tScript:alert(1)', true, policy)).toBe('Addresses starting with javascript: are not allowed.');
    expect(tagValueProblem('example://open/pricing', true, policy)).toBeNull();
    expect(tagValueProblem('/journal/feed.xml', false, policy)).toBeNull();
    expect(tagValueProblem('https://example.com/feed.xml', false, policy)).toBeNull();
    expect(tagValueProblem('feed.xml', false, policy)).toBe('Enter a full address that starts with https://, or a path that starts with /.');
    expect(tagValueProblem('//example.com/x', false, policy)).toBe('Enter a full address that starts with https://, or a path that starts with /.');
    expect(tagValueProblem('a'.repeat(1001), true, policy)).toBe('Use at most 1000 characters.');
  });
});

describe('row helpers', () => {
  it('names a row by its key, a name and a property alike', () => {
    expect(tagIdentity(meta('DCTerms.Rights'))).toBe(tagIdentity(meta('dcterms.rights', 'y', 'property')));
    expect(tagIdentity({ element: 'link', key: 'alternate', type: 'application/rss+xml' })).toBe('link:alternate:application/rss+xml');
  });

  it('says what became of an inherited row, as the head has it (Values::cascadeTags())', () => {
    const me = (href: string): TagRow => ({ element: 'link', attr: 'rel', key: 'me', value: { text: href } });
    const off = (key: string): TagRow => ({ element: 'meta', attr: 'name', key, off: true });
    const site = [meta('dcterms.rights', 'Site'), me('https://a.example.com'), meta('rating', 'general')];
    const page = [me('https://c.example.com'), off('theme-color'), off('dcterms.rights')];
    // The site's rows at a page: the page's own row for the key replaces
    // both of the site's, an off row turns its key off.
    expect(inheritedState(site[0], 'site', page, site, [])).toBe('off');
    expect(inheritedState(site[1], 'site', page, site, [])).toBe('here');
    expect(inheritedState(site[2], 'site', page, site, [])).toBe('applies');
    // Metatag's rows: a key the site sets (a row, or a verification code)
    // is the site's, whatever the page turns off.
    expect(inheritedState(meta('theme-color'), 'metatag', page, site, [])).toBe('off');
    expect(inheritedState(meta('rating'), 'metatag', page, site, [])).toBe('site');
    expect(inheritedState(meta('dcterms.rights'), 'metatag', page, site, [])).toBe('site');
    expect(inheritedState(meta(CODE_NAME), 'metatag', [], [], [CODE_NAME])).toBe('site');
    expect(inheritedState(meta(CODE_NAME), 'metatag', [], [], [])).toBe('applies');
    // At Site: the site's own row replaces Metatag's.
    expect(inheritedState(meta('rating'), 'metatag', site, [], [])).toBe('here');
    // A row being added, with no key yet, replaces nothing.
    expect(inheritedState(meta('rating'), 'metatag', [{ element: 'meta', attr: 'name', key: '' }], [], [])).toBe('applies');
  });

  it("drops a key's off row once a row of its own sets it", () => {
    const rows: TagRow[] = [{ element: 'meta', attr: 'name', key: 'theme-color', off: true }, meta('rating', 'general')];
    expect(withoutShadowedOff(rows)).toEqual(rows);
    expect(withoutShadowedOff([...rows, meta('Theme-Color', '#000')])).toEqual([meta('rating', 'general'), meta('Theme-Color', '#000')]);
  });

  it('counts only rows that are sent, and numbers errors as the working copy does', () => {
    const adding: TagRow = { element: 'meta', attr: 'property', key: '' };
    const keyOnly: TagRow = { element: 'meta', attr: 'name', key: 'rating' };
    const rows = [meta('a'), adding, keyOnly, { element: 'meta', attr: 'name', key: 'theme-color', off: true } as TagRow, meta('b')];
    expect(rows.map(isSentRow)).toEqual([true, false, false, true, true]);
    expect(writtenRows({ tags: rows }).map((row) => row.key)).toEqual(['a', 'b']);
    // The server's third row is the working copy's fifth.
    expect(workingPaths({ 'tags.2.value': 'x', 'tags.0': 'y', title: 'z' }, rows)).toEqual({ 'tags.4.value': 'x', 'tags.0': 'y', title: 'z' });
    expect(workingPaths({ 'tags.2.key': 'x' }, rows, 'values.')).toEqual({ 'values.tags.4.key': 'x' });
  });

  it('writes Open Graph and article keys as properties', () => {
    expect(isPropertyKey('og:audio')).toBe(true);
    expect(isPropertyKey('Article:Section')).toBe(true);
    expect(isPropertyKey('al:ios:url')).toBe(true);
    expect(isPropertyKey('fediverse:creator')).toBe(false);
    expect(isPropertyKey('ogre')).toBe(false);
  });

  it('turns an inherited key off and back on', () => {
    const rows = withOff([meta('rating', 'general')], meta('dcterms.rights'), true);
    expect(rows).toEqual([meta('rating', 'general'), { element: 'meta', attr: 'name', key: 'dcterms.rights', off: true }]);
    expect(withOff(rows, meta('dcterms.rights'), false)).toEqual([meta('rating', 'general')]);
  });

  it('shows the tag a row gives', () => {
    expect(tagLine(meta('fediverse:creator'), '@ada@example.com')).toBe('<meta name="fediverse:creator" content="@ada@example.com">');
    expect(tagLine({ element: 'link', attr: 'rel', key: 'alternate', type: 'application/rss+xml' }, '/feed"x')).toBe('<link rel="alternate" type="application/rss+xml" href="/feed&quot;x">');
  });
});

describe('AI use and the stop date', () => {
  britishDates();

  it('emits one directive per choice that is not Allowed', () => {
    expect(aiUseContents({ ai_answers: 'own', ai_training: 'deny' })).toEqual(['ai-grounding:disallowextended', 'ai-training:disallow']);
    expect(aiUseContents({ ai_answers: 'allow', ai_training: 'allow' })).toEqual([]);
    expect(aiUseContents(undefined)).toEqual([]);
  });

  it('says who reads AI use, and from when only until that day; the rest on demand', () => {
    expect(aiUseNote('2026-11-13').text).toBe('One search engine reads these, from 1 February 2027.');
    expect(aiUseNote('2027-02-01').text).toBe('One search engine reads these.');
    expect(aiUseNote('2026-11-13').more).toMatch(/^Turning text previews off .* belongs in robots\.txt\.$/);
  });

  it('reads typed and emitted stop dates', () => {
    expect(isStopDate('2027-03-12')).toBe(true);
    expect(isStopDate('2027-03-12T09:30')).toBe(true);
    expect(isStopDate('2027-02-30')).toBe(false);
    expect(isStopDate('next week')).toBe(false);
    expect(stopDay({ text: '2027-03-12T09:30' }, undefined)).toBe('2027-03-12T09:30');
    // A linked date is what the head carries for the previewed item; the end
    // of a day is the day.
    expect(stopDay({ fact: 'modified' }, 'noindex, unavailable_after:2027-05-01T18:00:00+00:00')).toBe('2027-05-01T18:00');
    expect(stopDay({ fact: 'modified' }, 'unavailable_after:2027-05-01T23:59:59+03:00')).toBe('2027-05-01');
    expect(stopDay(undefined, 'unavailable_after:2027-05-01T18:00:00+00:00')).toBeNull();
    // One format across the dialog (readback dateWords()).
    expect(dayWords('2027-03-12')).toBe('12 March 2027');
    expect(dayWords('2027-03-12T09:30')).toBe('12 March 2027, 09:30');
  });

  it('puts the stop date in the search preview caption', () => {
    expect(stopCaption('2027-03-12', '2026-11-13T10:00')).toBe('Stops showing after 12 March 2027');
    expect(stopCaption('2027-03-12', '2027-03-12T23:00')).toBe('Stops showing after 12 March 2027');
    expect(stopCaption('2026-03-01', '2026-11-13T10:00')).toBe('Past its stop date');
    expect(stopCaption(null, '2026-11-13T10:00')).toBeNull();
  });

  it('passes a stop date with a time at that minute, a date at the end of its day', () => {
    // Earlier today, now 15:00: passed, though the day is today.
    expect(stopPassed('2026-11-13T09:00', '2026-11-13T15:00')).toBe(true);
    expect(stopCaption('2026-11-13T09:00', '2026-11-13T15:00')).toBe('Past its stop date');
    expect(stopPassed('2026-11-13T18:00', '2026-11-13T15:00')).toBe(false);
    expect(stopPassed('2026-11-13', '2026-11-13T15:00')).toBe(false);
    expect(stopPassed('2026-11-12', '2026-11-13T00:10')).toBe(true);
    // Now in the site's time zone.
    expect(nowIn('Europe/Helsinki', new Date('2026-11-13T22:30:00Z'))).toBe('2026-11-14T00:30');
    expect(nowIn('UTC', new Date('2026-11-13T22:30:00Z'))).toBe('2026-11-13T22:30');
  });
});

describe('Advanced in a summary', () => {
  it('is Defaults when nothing is set', () => {
    expect(advancedSummary({ max_image_preview: 'large', max_video_preview: -1, ai_answers: 'allow', ai_training: 'allow' })).toEqual([]);
  });

  it('names the new settings in their rows’ order', () => {
    expect(advancedSummary({ max_image_preview: 'large', max_video_preview: 30, noimageindex: true, ai_training: 'deny' }).join(', ')).toBe('Video up to 30 s, Hidden from image search, No AI training');
    expect(advancedSummary({ max_image_preview: 'large', max_video_preview: 0, ai_answers: 'own' }, { stop: '2027-03-12', tags: 2 })).toEqual(['Video: still image', 'Stop date set', 'AI answers in search results only', '2 other tags']);
  });

  it('says two parts, then how many more', () => {
    expect(summaryWords([])).toBe('Defaults');
    expect(summaryWords(['Video up to 45 s', 'Hidden from image search'])).toBe('Video up to 45 s, Hidden from image search');
    expect(summaryWords(['Video up to 45 s', 'Hidden from image search', 'Stop date set', 'No AI training'])).toBe('Video up to 45 s, Hidden from image search, 2 more');
  });

  it('keeps video seconds whole and in range, and says so', () => {
    expect([videoSeconds(4000), videoSeconds(-5), videoSeconds(0), videoSeconds(2.5), videoSeconds(45)]).toEqual([3600, 1, 1, 3, 45]);
    expect(videoSecondsSaid(4000, 3600)).toBe('Video previews: 3600 seconds, the most');
    expect(videoSecondsSaid(0, 1)).toBe('Video previews: 1 second, the least');
    expect(videoSecondsSaid(2.5, 3)).toBe('Video previews: 3 seconds');
  });
});

describe('Output lists the head as it is emitted', () => {
  it('title, meta tags, then links, each link named as the sheet names it', () => {
    const head: Head = {
      title: 'Pricing',
      meta: [{ name: 'description', content: 'D' }, { name: 'robots', content: 'max-image-preview:large' }, { name: policy.ai_use_crawler, content: 'ai-training:disallow' }, { property: 'og:title', content: 'T' }],
      link: [{ rel: 'canonical', href: 'https://example.com/p' }, { rel: 'me', href: 'https://social.example.com/@a' }, { rel: 'alternate', type: 'application/rss+xml', href: '/feed.xml' }, { rel: 'alternate', hreflang: 'fr', href: '/fr' }],
      script: [],
    };
    expect(outputRows(head, () => '', policy.feeds).map((row) => row.name)).toEqual([
      'title',
      'description',
      'robots',
      policy.ai_use_crawler,
      'og:title',
      'canonical',
      'link · me',
      'RSS feed',
      'link · alternate (fr)',
    ]);
  });
});

describe('Output says where an added tag comes from', () => {
  const server = (scope: 'page' | 'template', robots = {}) => ({ target: { scope, label: 'Article', values: { robots }, from_default: {} }, resolved: { modules: { example_manifest: 'Example manifest' } } }) as unknown as StatePayload;
  it('in words', () => {
    expect(sourceWords('verification', server('page'), {})).toBe('Site · Verification');
    expect(sourceWords('metatag', server('page'), {})).toBe('Metatag module');
    // The module by its name, as the module list shows it.
    expect(sourceWords('module:example_manifest', server('page'), {})).toBe('Added by Example manifest');
    expect(sourceWords('target', server('template'), {})).toBe('Every Article');
    expect(sourceWords('site', server('page'), {})).toBe('Site');
    expect(sourceWords('ai_use', server('page', { ai_answers: 'own' }), { content: 'ai-grounding:disallowextended' })).toBe('This page · AI use');
    expect(sourceWords('ai_use', server('page', { ai_answers: 'own' }), { content: 'ai-training:disallow' })).toBe('Site · AI use');
  });
});

describe('the Other tags sheet', () => {
  const here = 'on this page';
  const view = (over: Partial<Parameters<typeof inheritedView>[0]>) =>
    inheritedView({ status: 'applies', from: 'site', scope: 'target', here, shown: '© Example Co', first: true, refused: false, readOnly: false, ...over });

  it('gives an inherited row its value, or a sentence about it, and one switch per key', () => {
    expect(view({})).toEqual({ words: '© Example Co', state: false, note: null, switchable: true });
    expect(view({ status: 'off' })).toMatchObject({ words: 'Off on this page', state: true, switchable: true });
    expect(view({ status: 'here' })).toMatchObject({ words: 'Replaced on this page', state: true, switchable: false });
    expect(view({ first: false }).switchable).toBe(false);
    expect(view({ readOnly: true }).switchable).toBe(false);
  });

  it("never offers a switch for Metatag's verification row; at Site it says where it is changed", () => {
    // A verification name a page may not hold: no switch on the page.
    expect(view({ from: 'metatag', refused: true }).switchable).toBe(false);
    // At Site: the words and the note, never a switch.
    expect(view({ from: 'metatag', scope: 'site', shown: 'abc' })).toEqual({ words: 'abc', state: false, note: 'Changed in the Metatag module.', switchable: false });
    expect(view({ from: 'metatag', scope: 'site', status: 'site' })).toMatchObject({ words: 'Replaced by the site', state: true, note: 'Changed in the Metatag module.' });
  });

  it('keeps a key turned off in sight once nothing inherited sets it', () => {
    const off = (key: string): TagRow => ({ element: 'meta', attr: 'name', key, off: true });
    const rows = [meta('rating', 'general'), off('theme-color'), off('dcterms.rights')];
    expect(orphanOffs(rows, [meta('dcterms.rights')])).toEqual([1]);
    expect(orphanOffs(rows, [meta('theme-color'), meta('dcterms.rights')])).toEqual([]);
  });

  it('names rows plainly: a link says it is one, a feed its format', () => {
    expect(keyLabel(meta('rating'), policy.feeds)).toBe('rating');
    expect(keyLabel({ element: 'link', key: 'me' }, policy.feeds)).toBe('link · me');
    expect(keyLabel({ element: 'link', key: 'alternate', type: 'application/rss+xml' }, policy.feeds)).toBe('RSS feed');
    expect(keyLabel({ element: 'link', key: 'alternate', type: 'application/atom+xml' }, policy.feeds)).toBe('Atom feed');
  });

  it('offers no further row at 20, keys turned off and rows never written aside, and says why', () => {
    const twenty = Array.from({ length: 20 }, (_, n) => meta(`x:${n}`));
    expect(tagsFull(twenty)).toBe(true);
    expect(tagsFull(twenty.slice(1))).toBe(false);
    expect(tagsFull([...twenty.slice(1), { element: 'meta', attr: 'name', key: 'off', off: true }, { element: 'meta', attr: 'name', key: '' }])).toBe(false);
    expect(fullTagsWords('page')).toBe('20 tags is the most a page can have. Remove one to add another.');
  });

  it('counts the rows a module adds in code', () => {
    expect(moduleTagsWords(1)).toBe('1 tag is added by a module in code.');
    expect(moduleTagsWords(3)).toBe('3 tags are added by modules in code.');
  });

  it("checks a type's typed text before it is sent, whole or the first typed part", () => {
    expect(typedValueProblem({ text: 'javascript:x' }, true, policy)).toBe('Addresses starting with javascript: are not allowed.');
    expect(typedValueProblem({ text: 'feed.xml' }, false, policy)).toBe('Enter a full address that starts with https://, or a path that starts with /.');
    expect(typedValueProblem({ parts: [{ text: 'javascript:' }, { fact: 'title' }] }, true, policy)).toBe('Addresses starting with javascript: are not allowed.');
    expect(typedValueProblem({ parts: [{ fact: 'title' }, { text: ' – ' }] }, true, policy)).toBeNull();
    expect(typedValueProblem({ fact: 'title' }, true, policy)).toBeNull();
  });

  it('says most sites, or most pages, need none', () => {
    expect(emptyTagsWords('site', true)).toBe('No other tags. Most sites need none.');
    expect(emptyTagsWords('page', false)).toBe('No other tags yet. Most pages need none. When a service gives you a tag, paste it here and it becomes a row.');
  });
});
