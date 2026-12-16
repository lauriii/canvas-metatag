import { describe, expect, it } from 'vitest';

import textCases from '../../tests/fixtures/text-cases.json';
import vagueFile from '../../data/vague-words.json';
import { ApiError } from './api';
import { EMPTY_SCHEMA, REGISTRY, RULES, britishDates } from './data.test-helper';
import type { EditorToken } from './host';
import {
  type HomeTitle,
  descriptionSource,
  homeCaption,
  homeNameSentence,
  originNote,
  scopeNote,
  homeRow,
  homeSentence,
  homeTitle,
  leavingNameSentence,
  vague,
  emptyDescription,
  type DraftIO,
  LIMITS,
  MESSAGES,
  aiError,
  aiOffText,
  applyChanges,
  article,
  breadcrumb,
  canon,
  cascade,
  clip,
  counted,
  currencyName,
  currencyOptions,
  currencyChoices,
  dateText,
  diff,
  dirOf,
  draftPayload,
  fieldNames,
  footer,
  foreignForm,
  getPath,
  inSentence,
  inherited,
  initialState,
  kindOfType,
  kinds,
  offered,
  leaveOut,
  nothingCompared,
  ownTrail,
  removeHand,
  secondTrail,
  changeKindText,
  proposalLossText,
  removed,
  stageVerdicts,
  typeOf,
  withKind,
  fileSize,
  imageSize,
  largeCardNeeds,
  nowEditing,
  smallCard,
  freshStore,
  holdsStore,
  measure,
  merge,
  meter,
  openPending,
  pendingFor,
  placesText,
  plain,
  previewNote,
  previewText,
  descriptionMeter,
  prune,
  resultDescription,
  resultName,
  shownAddresses,
  ownEndingNote,
  readPending,
  robotsUnsent,
  reducer,
  saveDraft,
  sheetOf,
  setPath,
  sitePaths,
  siteTexts,
  socialImage,
  sharedImage,
  colourWords,
  shareSamples,
  contrastText,
  logoNote,
  sampleTitle,
  shareWarning,
  dimensions,
  imageNote,
  imageSource,
  pageTitleSource,
  passedNote,
  withoutImage,
  source,
  strips,
  tabOf,
  texts,
  tidySite,
  truncate,
  unsent,
  unsentSchema,
  variantTexts,
  view,
  workingPaths,
} from './model';
import type {
  Action,
  Fact,
  Measurer,
  Part,
  Resolved,
  Robots,
  SeoValues,
  SourceRow,
  State,
  StatePayload,
  TagRow,
  Target,
  Value,
  Verdict,
} from './types';
import { compose } from './values';

// Fixtures.

const SITE = {
  identity: {
    kind: 'organization' as const,
    name: '',
    separator: '|',
    logo: '',
    default_image: '',
    colour: '',
    share_fallback: 'card' as const,
same_as: [],
  },
  values: {
    robots: { max_image_preview: 'large' as const },
  },
  currency: '',
};

/** Typed text. */
const t = (text: string) => ({ text });

const target = (over: Partial<Target> = {}): Target => ({
  scope: 'page',
  entity_type: 'canvas_page',
  id: '8',
  label: 'Pricing',
  auto_save_key: 'canvas_page:8:en',
  translatable: true,
  default_langcode: 'en',
  published: true,
  has_draft: false,
  values: {},
  from_default: {},
  ...over,
});

const payload = (over: Partial<StatePayload> = {}): StatePayload => ({
  ui: 'en',
  registry: REGISTRY,
  search_features: RULES,
  langcode: 'en',
  languages: { en: 'English' },
  origin: { url: 'https://www.example.com', source: 'request' },
  headless: false,
  can: { target: true, site: true },
  capabilities: { ai: null },
  site: SITE,
  target: target(),
  preview: {
    entity_type: 'canvas_page',
    id: '8',
    label: 'Pricing',
    url: 'https://www.example.com/pricing',
    published: true,
  },
  facts: {
    title: { label: 'Title', kind: 'text', value: 'Pricing' },
    description: { label: 'Description', kind: 'text', value: 'Plans.' },
    site: { label: 'Site name', kind: 'text', value: 'Example' },
    url: { label: 'Page address', kind: 'address', value: 'https://www.example.com/pricing' },
    author: { label: 'Author', kind: 'text', value: 'Ada' },
    published: { label: 'First published', kind: 'date', value: '2026-03-02T09:00:00+02:00' },
    modified: { label: 'Last updated', kind: 'date', value: '2026-03-04T09:00:00+02:00' },
    image: { label: 'Image', kind: 'image', value: '', image: null },
    identity: { label: 'This site', kind: 'ref', value: 'Example' },
  },
  separator: '|',
  sources: [],
  broken: {},
  media: {},
  resolved: null,
  ...over,
});

const PAGE = { kind: 'page', id: '8' } as const;

const ready = (over: Partial<StatePayload> = {}): State =>
  reducer(initialState(PAGE), {
    type: 'loaded',
    ctx: PAGE,
    payload: payload(over),
    readonly: 'no',
  });

const run = (state: State, ...actions: Action[]) =>
  actions.reduce(reducer, state);

const edit = (
  path: string,
  value: unknown,
  scope: 'target' | 'site' = 'target',
) => ({ type: 'edit', scope, path, value }) as const;

// Text outputs, shared with PHP.

describe('text outputs (tests/fixtures/text-cases.json)', () => {
  const file = textCases as unknown as {
    facts: Record<string, string>;
    separator: string;
    site: SeoValues;
    cases: {
      name: string;
      target?: SeoValues;
      site?: SeoValues;
      facts?: Record<string, string>;
      links?: Record<string, string>;
      separator?: string;
      expect: Record<string, string>;
      /** As Values::texts() takes it: the language, not its words. */
      home?: Omit<HomeTitle, 'words'> & { langcode: string };
    }[];
  };
  it.each(file.cases.map((row) => [row.name, row] as const))('%s', (_, row) => {
    const facts = { ...file.facts, ...row.facts };
    const read = (value: Value | Part): string =>
      'text' in value
        ? value.text
        : 'fact' in value
          ? (facts[value.fact] ?? '')
          : 'source' in value
            ? (row.links?.[value.source.expression] ?? '')
            : '';
    const text = (value: Value) => ('parts' in value ? compose(value.parts, read) : read(value));
    const site = row.site ?? file.site;
    const out = texts(
      cascade(row.target ?? {}, site),
      text,
      row.separator ?? file.separator,
      site.title_end,
      row.home && { ...row.home, words: (vagueFile as unknown as Record<string, string[]>)[row.home.langcode] ?? [] },
    );
    expect(
      Object.fromEntries(
        Object.keys(row.expect).map((key) => [
          key,
          out[key as keyof typeof out],
        ]),
      ),
    ).toEqual(row.expect);
  });

  it('plain() cuts in code points and removes DEL like PHP', () => {
    expect(plain('👨‍👩 team', 3)).toBe('👨‍👩');
    expect(plain('a\u007Fb\u0085c', 10)).toBe('abc');
    // A no-break space is not one of the four collapsed characters.
    const nbsp = String.fromCharCode(0xa0);
    expect(plain(`a${nbsp} b`, 10)).toBe(`a${nbsp} b`);
  });
});

// Layers.

describe('layers', () => {
  it('merge() replaces per leaf', () => {
    expect(
      merge<SeoValues>(
        { robots: { noindex: true, nofollow: true }, social: { image: { media: 'a' } } },
        { robots: { noindex: false }, title: t('T') },
      ),
    ).toEqual({
      robots: { noindex: false, nofollow: true },
      social: { image: { media: 'a' } },
      title: t('T'),
    });
  });

  it('cascade() takes the title ending and robots from the site, and nothing else', () => {
    expect(
      cascade({ robots: { noindex: true } }, {
        title: t('ignored'),
        title_end: t('S'),
        description: t('ignored'),
        robots: { noindex: false, max_image_preview: 'large' },
      }),
    ).toEqual({
      title_end: t('S'),
      robots: { noindex: true, max_image_preview: 'large' },
    });
    expect(cascade({ title: t('T'), title_end: t('') }, { title_end: t('S') })).toEqual({ title: t('T'), title_end: t('') });
  });

  it('cascade() merges every robots directive of the shared fixture one by one', () => {
    for (const row of (textCases as unknown as { robots: { name: string; site: Robots; target: Robots; expect: Robots }[] }).robots) {
      expect(cascade({ robots: row.target }, { robots: row.site }).robots, row.name).toEqual(row.expect);
    }
  });

  it('keeps an other tag being added in the working copy, never in what is sent', () => {
    const adding: SeoValues = { tags: [{ element: 'meta', attr: 'name', key: 'rating', value: t('general') }, { element: 'meta', attr: 'name', key: '' }, { element: 'meta', attr: 'name', key: 'note' }] };
    expect(prune(adding).tags).toHaveLength(3);
    expect(prune(adding, true).tags).toEqual([{ element: 'meta', attr: 'name', key: 'rating', value: t('general') }]);
    expect(canon(adding)).toBe(canon({ tags: [{ element: 'meta', attr: 'name', key: 'rating', value: t('general') }] }));
    expect(draftPayload(adding, {}, []).tags).toHaveLength(1);
    // A key turned off has no value of its own.
    expect(prune({ tags: [{ element: 'meta', attr: 'name', key: 'rating', off: true }] }, true).tags).toHaveLength(1);
  });

  it('never puts another row\'s value in a refused row, once rows moved', () => {
    const row = (key: string, text: string): TagRow => ({ element: 'meta', attr: 'name', key, value: t(text) });
    const server: SeoValues = { tags: [row('x', 'X'), row('y', 'Y')] };
    // X removed and B added before the write: the server refuses B's value
    // at the working copy's tags.1, where it stores Y.
    const payload = draftPayload({ tags: [row('y', 'Y'), row('b', 'B')] }, server, ['tags.1.value']);
    expect(payload.tags).toEqual([row('y', 'Y')]);
    expect(JSON.stringify(payload)).not.toContain('"b"');
    // Edited in place: the stored value comes back, as for any field.
    expect(draftPayload({ tags: [row('x', 'bad'), row('y', 'Y')] }, server, ['tags.0.value']).tags).toEqual(server.tags);
    // A refused key keeps the stored key only for the same value.
    expect(draftPayload({ tags: [{ ...row('x', 'X'), key: 'x[1]' }] }, server, ['tags.0.key']).tags).toEqual([row('x', 'X')]);
    expect(draftPayload({ tags: [row('z[1]', 'Z')] }, server, ['tags.0.key']).tags).toBeUndefined();
    // The server's numbers still map to the working copy's rows.
    expect(workingPaths({ 'tags.1.value': 'Bad.' }, [row('y', 'Y'), {}, row('c', 'C')])).toEqual({ 'tags.2.value': 'Bad.' });
  });

  it('getPath() and setPath() reach a row of a list', () => {
    const values: SeoValues = { tags: [{ element: 'meta', attr: 'name', key: 'a', value: t('1') }, { element: 'meta', attr: 'name', key: 'b', value: t('2') }] };
    expect(getPath(values, 'tags.1.value')).toEqual(t('2'));
    const next = setPath(values, 'tags.1.value', t('3'));
    expect(Array.isArray(next.tags)).toBe(true);
    expect(next.tags?.[1]).toEqual({ element: 'meta', attr: 'name', key: 'b', value: t('3') });
    expect(values.tags?.[1].value).toEqual(t('2'));
  });

  it('source() walks target, default-language version, site, fallback', () => {
    const layers: { target: SeoValues; from_default: SeoValues; site: SeoValues } = {
      target: { title: t('T'), robots: { nofollow: true } },
      from_default: {
        robots: { noindex: true },
        social: { image: { media: 'uuid' } },
        schema: { type: 'Article' },
      },
      site: { title_end: t('S'), robots: { max_image_preview: 'large' as const } },
    };
    expect(source('title', layers)).toBe('target');
    expect(source('robots.nofollow', layers)).toBe('target');
    expect(source('robots.noindex', layers)).toBe('default');
    expect(source('social.image', layers)).toBe('default');
    expect(source('schema.type', layers)).toBe('default');
    expect(source('robots.max_image_preview', layers)).toBe('site');
    // A directive follows Site › Defaults even where the site stores none.
    expect(source('robots.nosnippet', layers)).toBe('site');
    expect(source('social.title', layers)).toBe('fallback');
    // The ending follows Site whether or not the site stores one.
    expect(source('title_end', layers)).toBe('site');
    expect(source('title_end', { ...layers, site: {} })).toBe('site');
    expect(source('title', { ...layers, target: {} })).toBe('fallback');
    // The site layer cannot supply anything but the ending and robots.
    expect(
      source('description', {
        target: {},
        from_default: {},
        site: { description: t('x') },
      }),
    ).toBe('fallback');
  });
});

describe('prune() and canon()', () => {
  it('drops empty maps, empty lists and blank strings, keeps false and 0', () => {
    expect(
      prune({
        title: '  ',
        description: '',
        canonical: undefined,
        social: { title: '\n\t', image: '' },
        robots: { noindex: false, max_snippet: 0 },
        schema: { props: {}, custom: ' x ' },
        list: [],
      }),
    ).toEqual({
      robots: { noindex: false, max_snippet: 0 },
      schema: { custom: ' x ' },
    });
    expect(prune({})).toEqual({});
    // "No ending" is kept, and "Someone else" not named yet.
    expect(prune({ title_end: { text: '' }, title: { text: ' ' } })).toEqual({ title_end: { text: '' } });
    expect(prune({ schema: { props: { organizer: { text: '' }, organizer_name: { text: '' } } } })).toEqual({ schema: { props: { organizer: { text: '' } } } });
  });

  it('canon() is independent of key order and keeps list order', () => {
    const a = { title: 'T', robots: { nofollow: true, noindex: true } };
    const b = { robots: { noindex: true, nofollow: true }, title: 'T' };
    expect(canon(a)).toBe(canon(b));
    expect(canon(a)).toBe(
      '{"robots":{"nofollow":true,"noindex":true},"title":"T"}',
    );
    expect(canon({ a: ['x', 'y'] })).not.toBe(canon({ a: ['y', 'x'] }));
    expect(canon({ title: ' ' })).toBe('{}');
  });

  it('setPath() and getPath()', () => {
    const values = setPath<SeoValues>({}, 'schema.props.headline', t('H'));
    expect(values).toEqual({ schema: { props: { headline: t('H') } } });
    expect(getPath(values, 'schema.props.headline')).toEqual(t('H'));
    expect(getPath(values, 'schema.props.constructor')).toBeUndefined();
    expect(setPath(values, 'schema.props.headline', undefined)).toEqual({});
    expect(setPath({ title: 'T' }, 'social.image', undefined)).toEqual({
      title: 'T',
    });
  });
});

// Typed text and links.

describe('values in the reducer', () => {
  const templateCtx = {
    kind: 'template',
    id: 'node.article.full',
    bundle: 'article',
    previewId: '11',
  } as const;
  const loaded = (over: Partial<StatePayload> = {}) =>
    reducer(initialState(templateCtx), {
      type: 'loaded',
      ctx: templateCtx,
      payload: payload({ target: target({ scope: 'template', label: 'Article' }), ...over }),
      readonly: 'no',
    });

  it('half of a character, as a cut paste leaves it, becomes the replacement character', () => {
    const typed = run(
      ready(),
      edit('social.description', t('Cut \uD83D here, whole \uD83D\uDE00, end \uDE00')),
    );
    expect(typed.edits.target.social?.description).toEqual(
      t('Cut \uFFFD here, whole \uD83D\uDE00, end \uFFFD'),
    );
  });

  it("a page's title holds only the editor's words", () => {
    const typed = run(ready(), edit('title', t('Pricing plans')));
    expect(typed.edits.target).toEqual({ title: t('Pricing plans') });
    expect(view(typed)!.texts.title).toBe('Pricing plans | Example');
    expect(run(typed, edit('title', t(' '))).edits.target).toEqual({});
  });

  it("choosing the site's ending stores nothing; another ending and No ending are stored", () => {
    expect(run(ready(), edit('title_end', { fact: 'site' })).edits.target).toEqual({});
    expect(run(ready(), edit('title_end', t(''))).edits.target).toEqual({ title_end: t('') });
    const site = { ...SITE, values: { ...SITE.values, title_end: t('Example Co') } };
    // Over a typed site ending, the site name is an ending of its own.
    expect(run(ready({ site }), edit('title_end', { fact: 'site' })).edits.target).toEqual({ title_end: { fact: 'site' } });
    expect(run(ready({ site }), edit('title_end', t('Example Co'))).edits.target).toEqual({});
  });

  it('a link to the default source is stored at template scope', () => {
    const state = run(loaded(), edit('title', { fact: 'title' }));
    expect(state.edits.target).toEqual({ title: { fact: 'title' } });
  });

  it('a linked value resolves through the sources, and gives its default when empty', () => {
    const summary = {
      source: { sourceType: 'entity-field', expression: 'ℹ︎␜entity:node:article␝field_summary␞␟value' },
      label: 'Summary',
      path: ['Summary'],
      field: 'field_summary',
      hop: false,
      kinds: ['text'],
      status: 'ok',
      value: 'A short summary.',
    } satisfies SourceRow;
    const linked = run(loaded({ sources: [summary] }), edit('description', { source: summary.source }));
    expect(view(linked)!.texts.description).toBe('A short summary.');
    const empty = run(loaded({ sources: [{ ...summary, status: 'empty', value: '' }] }), edit('description', { source: summary.source }));
    expect(view(empty)!.texts.description).toBe('Plans.');
    // A link the type no longer offers is broken: the default too.
    const broken = run(loaded(), edit('description', { source: summary.source }));
    expect(view(broken)!.texts.description).toBe('Plans.');
  });
});

// Meters.

describe('an empty description', () => {
  it('says the frontend decides on a headless site, in every place', () => {
    const sent = 'No description sent. The frontend decides what to show.';
    expect(emptyDescription('search', true)).toBe(sent);
    expect(emptyDescription('card', true)).toBe(sent);
    expect(emptyDescription('field', true)).toBe(sent);
  });

  it('keeps the coupled sentences, and an empty card stays empty', () => {
    expect(emptyDescription('search', false)).toBe('Search engines will pick text from the page.');
    expect(emptyDescription('card', false)).toBe('');
    expect(emptyDescription('field', false)).toBe('Empty. Search engines will pick text from the page.');
  });
});

describe('what the previews show of addresses', () => {
  const addressed = payload();
  const shown = { facts: addressed.facts, effective: { canonical: '/plans' } };
  const unaddressed = payload({
    resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, unaddressed: true } },
  });

  it('shows the page address, the canonical elsewhere and the card host', () => {
    expect(shownAddresses(addressed, shown, undefined)).toEqual({
      address: 'https://www.example.com/pricing',
      elsewhere: 'https://www.example.com/plans',
      host: 'www.example.com',
    });
    // Canvas's live alias, before it is saved.
    expect(shownAddresses(addressed, shown, '/plans-2026').address).toBe('https://www.example.com/plans-2026');
    // A canonical equal to the address is not "elsewhere".
    expect(shownAddresses(addressed, { ...shown, effective: { canonical: '/pricing' } }, undefined).elsewhere).toBe('');
  });

  it('shows none while the head carries no address', () => {
    expect(shownAddresses(unaddressed, shown, '/plans-2026')).toEqual({ address: '', elsewhere: '', host: '' });
  });
});

describe("the site's title example", () => {
  it('says when the previewed item ends its title its own way', () => {
    expect(ownEndingNote(target({ scope: 'template', label: 'Article' }), 'target')).toBe('Every Article sets its own ending.');
    expect(ownEndingNote(target(), 'default')).toBe('This page sets its own ending.');
    expect(ownEndingNote(target(), 'site')).toBe('');
    expect(ownEndingNote(null, 'target')).toBe('');
  });
});

describe("the search result's description", () => {
  const fake: Measurer = (text) => Array.from(text).length * 10;

  it('says text previews are off before anything else, headless too', () => {
    const off = { text: 'No description: text previews are off', muted: true };
    expect(resultDescription('', { nosnippet: true }, true, fake)).toEqual(off);
    expect(resultDescription('Plans.', { max_snippet: 0 }, false, fake)).toEqual(off);
  });

  it('shows the description, else what an empty one means', () => {
    expect(resultDescription('Plans.', {}, true, fake)).toEqual({ text: 'Plans.', muted: false });
    expect(resultDescription('', undefined, true, fake)).toEqual({ text: 'No description sent. The frontend decides what to show.', muted: true });
    expect(resultDescription('', undefined, false, fake)).toEqual({ text: 'Search engines will pick text from the page.', muted: true });
  });
});

describe("the search result preview's name", () => {
  const fake: Measurer = (text) => Array.from(text).length * 10;
  const name = (description: string, robots: Robots | undefined, headless: boolean, crumbs = ['example.com', 'careers']) =>
    resultName({ hidden: false, site: 'Example', crumbs, title: 'Careers | Example', description: resultDescription(description, robots, headless, fake) });

  it('ends with the description, or the sentence shown in its place', () => {
    expect(name('Join us.', undefined, false)).toBe('Search result preview, estimate. Example, example.com, careers. Title: Careers | Example. Description: Join us.');
    expect(name('', undefined, false)).toBe('Search result preview, estimate. Example, example.com, careers. Title: Careers | Example. Search engines will pick text from the page.');
    expect(name('', undefined, true)).toMatch(/Title: Careers \| Example\. No description sent\. The frontend decides what to show\.$/);
    expect(name('Join us.', { nosnippet: true }, false)).toMatch(/Title: Careers \| Example\. No description: text previews are off\.$/);
  });

  it('leaves out an address the head does not carry', () => {
    expect(name('Join us.', undefined, false, [])).toBe('Search result preview, estimate. Example. Title: Careers | Example. Description: Join us.');
  });
});

describe("the Structured data view's read-back", () => {
  it('says no structured data is sent while the head carries no address', () => {
    expect(unsentSchema({ ...EMPTY_SCHEMA, unaddressed: true })).toBe('No structured data is sent: page addresses are left out.');
    expect(unsentSchema(EMPTY_SCHEMA)).toBe('');
    expect(unsentSchema(undefined)).toBe('');
  });
});

describe('measure, truncate and the meter', () => {
  // Every character is 10 px wide.
  const fake: Measurer = (text) => Array.from(text).length * 10;

  it('measure() gives null without a measurer or when it throws', () => {
    expect(measure('abc', '14px sans-serif', fake)).toBe(30);
    expect(measure('abc', '14px sans-serif', null)).toBeNull();
    expect(
      measure('abc', '14px sans-serif', () => {
        throw new Error('no canvas');
      }),
    ).toBeNull();
  });

  it('truncate() cuts at a word boundary with an ellipsis', () => {
    expect(truncate('one two three', 200, 'f', fake)).toBe('one two three');
    // "one two…" is 80 px, "one two three" is 130.
    expect(truncate('one two three', 100, 'f', fake)).toBe('one two…');
    expect(truncate('abcdefghijkl', 50, 'f', fake)).toBe('abcd…');
    expect(truncate('one two three', 100, 'f', null)).toBe('one two three');
  });

  it('dirOf() finds the direction dir="auto" gives', () => {
    // cspell:ignore مرحبا שלום
    expect(dirOf('مرحبا')).toBe('rtl');
    // Digits and punctuation are skipped, as dir="auto" skips them.
    expect(dirOf('2026: שלום')).toBe('rtl');
    expect(dirOf('\u{1E900}')).toBe('rtl');
    expect(dirOf('Hello مرحبا')).toBe('ltr');
    expect(dirOf('')).toBe('ltr');
  });

  it('previewNote(): one "not" in the caption, both in the ⓘ', () => {
    const note = (template: boolean, published: boolean, node = true) =>
      previewNote({ template, published, node, label: 'Event' });
    const estimate =
      'This preview is an estimate; search engines sometimes rewrite titles and descriptions.';
    const node =
      "This event isn't published yet. Its fields are read with your access until visitors can see it.";
    expect(note(false, true)).toEqual({ suffix: null, unpublished: '', info: estimate });
    // What the caption adds is in the ⓘ too: a narrow caption leaves it out.
    expect(note(false, false)).toEqual({
      suffix: 'Not published yet',
      unpublished: '',
      info: `This page isn't published yet. ${estimate}`,
    });
    expect(
      previewNote({ template: false, published: true, node: true, label: 'Page', hidden: true }).info,
    ).toBe(`It is hidden from search engines. ${estimate}`);
    expect(note(true, true)).toEqual({
      suffix: null,
      unpublished: '',
      info: `${estimate} Switch the previewed event with the preview picker in the top bar.`,
    });
    expect(note(true, false)).toEqual({
      suffix: 'Template not in use yet',
      unpublished: '',
      info: `The template is not in use yet. ${estimate} Switch the previewed event with the preview picker in the top bar.`,
    });
    expect(note(true, true, false)).toEqual({
      suffix: 'Not published yet',
      unpublished: node,
      info: `${node} ${estimate}`,
    });
    // An unpublished node under a template not in use: the node's state in
    // the caption, both in the ⓘ.
    expect(note(true, false, false)).toEqual({
      suffix: 'Not published yet',
      unpublished: `${node} The template is not in use yet.`,
      info: `${node} The template is not in use yet. ${estimate}`,
    });
  });

  it('inSentence() keeps an abbreviation', () => {
    expect(inSentence('Event')).toBe('event');
    expect(inSentence('Basic page')).toBe('basic page');
    expect(inSentence('FAQ')).toBe('FAQ');
    expect(inSentence('FAQ page')).toBe('FAQ page');
  });

  it('truncate() never cuts inside a character drawn as one', () => {
    // The family is five code points, 50 px; only one cluster fits.
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    expect(truncate(`ab${family}cd`, 60, 'f', fake)).toBe('ab…');
    expect(truncate(`ab${family}cd`, 85, 'f', fake)).toBe(`ab${family}…`);
  });

  it('truncate() wraps before it cuts when there are more lines', () => {
    // Two lines of 80 px: "one two" / "three…".
    expect(truncate('one two three four', 80, 'f', fake, 2)).toBe(
      'one two three…',
    );
    expect(truncate('one two three', 80, 'f', fake, 2)).toBe('one two three');
  });

  it('meter states', () => {
    expect(meter('title', '', fake)).toMatchObject({ state: 'empty', chars: 0 });
    expect(meter('description', '', fake)).toMatchObject({ state: 'empty', chars: 0 });
    expect(meter('title', 'Pricing | Example', fake)).toMatchObject({
      state: 'fits',
      chars: 17,
      where: null,
    });
    expect(meter('title', 'a', fake)).toMatchObject({ state: 'fits', chars: 1 });
    expect(meter('title', 'Pricing | Example', null)).toMatchObject({
      state: 'unmeasured',
      chars: 17,
    });

    // 60 characters: over one desktop line of 580 px, inside two phone lines of 340.
    const desktop = meter('title', `${'word '.repeat(11)}words`, fake);
    expect(desktop).toMatchObject({
      state: 'long',
      where: 'desktop',
      ratio: 1,
    });
    expect(desktop.after).toBe('word word word');

    // 80 characters: over both title limits.
    const both = meter('title', `${'word '.repeat(15)}words`, fake);
    expect(both).toMatchObject({ state: 'long', where: 'both' });
    expect(both.chars).toBe(80);

    // 70 characters: one desktop line, and wrapped over phone lines.
    expect(meter('description', `${'word '.repeat(13)}words`, fake)).toMatchObject({ state: 'fits', where: null });
    // 95 characters: past one desktop line of 920 px, within three wrapped
    // phone lines of 340.
    expect(meter('description', `${'word '.repeat(18)}words`, fake)).toMatchObject({ state: 'long', where: 'desktop' });
    // 150 characters: past both.
    expect(meter('description', `${'word '.repeat(29)}words`, fake)).toMatchObject({ state: 'long', where: 'both' });
  });

  it("the module's own description shows its length only, as Checks reads it", () => {
    // 158 characters, written from the page's text.
    const text = `${'word '.repeat(31)}wor`;
    const facts = { ...payload().facts, description: { label: 'Description', kind: 'text' as const, value: text, derived: true } };
    const count = { state: 'unmeasured', chars: 158, after: '', where: null };
    const measured = { state: 'long', where: 'both' };
    // A page: its count only, until the editor types one.
    const page = run(ready({ facts }), { type: 'live', live: { title: 'Pricing', description: '' } });
    expect(descriptionMeter(view(page)!, view(page)!.texts.description, fake)).toMatchObject(count);
    const typed = run(page, { type: 'live', live: { title: 'Pricing', description: text } });
    expect(descriptionMeter(view(typed)!, text, fake)).toMatchObject(measured);
    // A template following the default: its count only. Typed: measured.
    const template = ready({ facts, target: target({ scope: 'template', label: 'Article' }) });
    expect(descriptionMeter(view(template)!, view(template)!.texts.description, fake)).toMatchObject(count);
    expect(descriptionMeter(view(run(template, edit('description', t(text))))!, text, fake)).toMatchObject(measured);
    expect(descriptionMeter(view(template)!, '', fake).state).toBe('empty');
  });

  it('the preview cuts where the field says, or by characters', () => {
    // A title over both limits: the shorter cut, the desktop one.
    const long = `${'word '.repeat(15)}words`;
    expect(previewText('title', long, fake)).toBe(
      truncate(long, LIMITS.title.desktop.px, LIMITS.title.font, fake),
    );
    // A title past 580 px, within two phone lines of 340: cut where the
    // field says.
    const title = `${'word '.repeat(11)}words`;
    expect(previewText('title', title, fake)).toBe(`${'word '.repeat(10)}word…`);
    expect(previewText('title', title, fake).length).toBe(meter('title', title, fake).shown + 1);
    // A description of 90 characters: whole.
    const whole = `${'word '.repeat(17)}words`;
    expect(previewText('description', whole, fake)).toBe(whole);
    // Past one desktop line, within three phone lines: ends with the
    // field's last words that fit, and "…".
    const wide = `${'word '.repeat(18)}words`;
    const wideCut = previewText('description', wide, fake);
    expect(wideCut.endsWith(`${meter('description', wide, fake).after}…`)).toBe(true);
    expect(wideCut.length).toBe(meter('description', wide, fake).shown + 1);
    const cut = previewText('title', long, null);
    expect(cut.endsWith('…')).toBe(true);
    expect(Array.from(cut).length).toBeLessThanOrEqual(LIMITS.title.chars + 1);
    expect(previewText('title', 'Short', null)).toBe('Short');
  });
});

// Reducer.

describe('reducer', () => {
  it('load: the target is selected first, working copies are the server values', () => {
    const state = ready({
      target: target({ values: { title: t('Plans') } }),
    });
    expect(state).toMatchObject({
      phase: 'ready',
      scope: 'target',
      tab: 'search',
      edits: { target: { title: t('Plans') }, site: SITE },
      sent: null,
      siteDirty: false,
      readonly: 'no',
    });
    expect(unsent(state)).toBe(false);
  });

  it("live: Canvas's Page data of another translation lends no title, alias or description", () => {
    // Canvas shows the default language's form while the Finnish version is edited.
    const fi = ready({ langcode: 'fi', facts: { ...payload().facts, description: { label: 'Description', kind: 'text', value: 'Hinnat.' } } });
    const live = { title: 'Home', alias: '/home', description: 'Plans.', langcode: 'en' };
    const foreign = run(fi, { type: 'live', live });
    expect(foreign.live).toEqual({ langcode: 'en' });
    expect(foreignForm(foreign.live.langcode, foreign.server)).toBe(true);
    // The Finnish description is shown and judged, never the English one.
    expect(view(foreign)!.facts.description?.value).toBe('Hinnat.');
    expect(foreignForm('fi', fi.server)).toBe(false);
    expect(foreignForm('und', fi.server)).toBe(false);
    expect(foreignForm(undefined, fi.server)).toBe(false);
    // The form of the translation being edited: all of it.
    expect(run(ready(), { type: 'live', live }).live).toEqual(live);
    // A language-neutral alias names no translation: the title is kept.
    const neutral = { title: 'Start', alias: '/start', langcode: 'und' };
    expect(run(fi, { type: 'live', live: neutral }).live).toEqual(neutral);
    expect(run(fi, { type: 'live', live: { ...neutral, langcode: 'zxx' } }).live.title).toBe('Start');
    // No stored alias, no language widget: nothing names another one.
    expect(run(fi, { type: 'live', live: { title: 'Start' } }).live).toEqual({ title: 'Start' });
  });

  it('load: opened from the configure page, Site comes first once', () => {
    const loaded = (state: State, ctx: { kind: 'page'; id: string }) =>
      reducer(state, { type: 'loaded', ctx, payload: payload(), readonly: 'no' });
    const site = loaded(initialState(PAGE, 'site'), PAGE);
    expect(site).toMatchObject({ scope: 'site', tab: 'identity' });
    expect(run(site, { type: 'scope', scope: 'target' }).scope).toBe('target');
    // Another page keeps the scope shown, as any other move does.
    const nine = { kind: 'page', id: '9' } as const;
    expect(loaded(run(site, { type: 'loading', ctx: nine }), nine).scope).toBe('site');
    expect(loaded(run(site, { type: 'scope', scope: 'target' }, { type: 'loading', ctx: nine }), nine).scope).toBe('target');
    expect(loaded(initialState(PAGE, null), PAGE).scope).toBe('target');
    // The first load uses it up, with or without a target: a page opened
    // after the start screen shows the page first, as it does today.
    const none = { kind: 'none', template: false } as const;
    const start = (state: State) =>
      reducer(run(state, { type: 'loading', ctx: none }), {
        type: 'loaded',
        ctx: none,
        payload: payload({ target: null }),
        readonly: 'no',
      });
    expect(loaded(run(start(initialState(PAGE, 'site')), { type: 'loading', ctx: PAGE }), PAGE).scope).toBe('target');
    expect(loaded(run(start(site), { type: 'loading', ctx: PAGE }), PAGE).scope).toBe('target');
  });

  it('load without a target shows Site', () => {
    const none = { kind: 'none', template: false } as const;
    const state = reducer(initialState(none), {
      type: 'loaded',
      ctx: none,
      payload: payload({ target: null }),
      readonly: 'no',
    });
    expect(state).toMatchObject({ scope: 'site', tab: 'identity' });
    expect(run(state, { type: 'scope', scope: 'target' }).scope).toBe('site');
  });

  it('edit: sets a leaf, marks the save pending, clears the error and undo', () => {
    const state = run(
      ready(),
      {
        type: 'errors',
        scope: 'target',
        fields: { canonical: 'Bad.', title: 'Bad.' },
      },
      { type: 'reset', scope: 'target', path: 'title' },
      edit('canonical', '/pricing'),
    );
    expect(state.edits.target).toEqual({ canonical: '/pricing' });
    expect(state.save.target.phase).toBe('pending');
    expect(state.errors.target).toEqual({ title: 'Bad.' });
    expect(state.undo).toBeNull();
    expect(unsent(state)).toBe(true);
  });

  it('edit: undefined, empty and whitespace-only values remove the override', () => {
    const set = run(ready(), edit('social.title', t('Hello')));
    for (const value of [undefined, t(''), t('  \n')]) {
      expect(run(set, edit('social.title', value)).edits.target).toEqual({});
    }
    // A trailing space is what the user typed.
    expect(run(set, edit('social.title', t('Hello '))).edits.target).toEqual({
      social: { title: t('Hello ') },
    });
  });

  it('inherit-equal rule: a toggle switched off and on again stores nothing', () => {
    const on = run(ready(), edit('robots.noindex', true));
    expect(on.edits.target).toEqual({ robots: { noindex: true } });
    expect(run(on, edit('robots.noindex', false)).edits.target).toEqual({});
  });

  it('inherit-equal rule: selects follow the site layer, then the constants', () => {
    const state = ready();
    // The site says large.
    expect(inherited(state.server!, 'target', 'robots.max_image_preview')).toBe(
      'large',
    );
    expect(
      run(state, edit('robots.max_image_preview', 'large')).edits.target,
    ).toEqual({});
    expect(
      run(state, edit('robots.max_image_preview', 'standard')).edits.target,
    ).toEqual({ robots: { max_image_preview: 'standard' } });
    // Absent everywhere: the search engines' own defaults.
    expect(run(state, edit('robots.max_snippet', -1)).edits.target).toEqual({});
    expect(run(state, edit('robots.max_snippet', 0)).edits.target).toEqual({
      robots: { max_snippet: 0 },
    });
    expect(run(state, edit('schema.type', 'WebPage')).edits.target).toEqual({});
    expect(run(state, edit('schema.type', 'Article')).edits.target).toEqual({
      schema: { type: 'Article' },
    });
  });

  it('inherit-equal rule: false overrides an inherited true, and the default-language version is a source', () => {
    const state = ready({
      langcode: 'fi',
      languages: { en: 'English', fi: 'Finnish' },
      target: target({
        auto_save_key: 'canvas_page:8:fi',
        from_default: {
          robots: { noindex: true },
          social: { image: { media: 'aaaaaaaa-0000-4000-8000-000000000000' } },
          schema: { type: 'Article' },
        },
      }),
    });
    expect(run(state, edit('robots.noindex', true)).edits.target).toEqual({});
    expect(run(state, edit('robots.noindex', false)).edits.target).toEqual({
      robots: { noindex: false },
    });
    expect(run(state, edit('schema.type', 'Article')).edits.target).toEqual({});
    expect(run(state, edit('schema.type', 'WebPage')).edits.target).toEqual({
      schema: { type: 'WebPage' },
    });
    expect(
      run(state, edit('social.image', { media: 'aaaaaaaa-0000-4000-8000-000000000000' }))
        .edits.target,
    ).toEqual({});
    expect(view(state)!.source('robots.noindex')).toBe('default');
    expect(view(state)!.hidden).toBe(true);
  });

  it('inherit-equal rule at Site scope: nothing below but the constants', () => {
    const state = run(
      ready(),
      edit('values.robots.max_image_preview', 'standard', 'site'),
    );
    expect(state.edits.site.values).toEqual({});
    expect(state.siteDirty).toBe(true);
    const back = run(
      state,
      edit('values.robots.max_image_preview', 'large', 'site'),
    );
    expect(back.edits.site).toEqual(SITE);
    expect(back.siteDirty).toBe(false);
    // Identity keys are never removed.
    const named = run(
      ready(),
      edit('identity.name', 'Example Inc', 'site'),
      edit('identity.name', '', 'site'),
    );
    expect(named.edits.site.identity.name).toBe('');
    expect(named.siteDirty).toBe(false);
  });

  it('a choice made and taken back leaves Site unchanged, state-only keys and all', () => {
    // The server's site has the state-only country and time zone, and an
    // identity without a key the working copy always has.
    const { same_as: _, ...identity } = SITE.identity;
    const site = { ...SITE, identity: identity as typeof SITE.identity, country: 'FI', timezone: 'Europe/Helsinki' };
    const start = ready({ site });
    const there = run(start, edit('identity.share_fallback', 'image', 'site'));
    expect(there.siteDirty).toBe(true);
    const back = run(there, edit('identity.share_fallback', 'card', 'site'));
    expect(back.siteDirty).toBe(false);
    // The working copy keeps the server's time zone: nothing pending.
    expect(back.edits.site.timezone).toBe('Europe/Helsinki');
    expect(pendingFor(null, 'u1', tidySite(back.server!, back.server!.site), back.edits.site)).toBeNull();
    expect(Object.keys(pendingFor(null, 'u1', tidySite(there.server!, there.server!.site), there.edits.site)!.changes)).toEqual([
      'identity.share_fallback',
    ]);
  });

  it('reset and undo', () => {
    const set = run(
      ready(),
      edit('schema.custom', '{"@type":"Thing"}'),
      edit('title', t('T')),
    );
    const reset = run(set, {
      type: 'reset',
      scope: 'target',
      path: 'schema.custom',
    });
    expect(reset.edits.target).toEqual({ title: t('T') });
    expect(reset.undo).toMatchObject({ text: 'Reset', path: 'schema.custom' });
    const undone = run(reset, { type: 'undo' });
    expect(undone.edits.target).toEqual(set.edits.target);
    expect(undone.undo).toBeNull();
    // Undo is cleared by the next edit and by a scope change.
    expect(run(reset, edit('title', t('U'))).undo).toBeNull();
    expect(run(reset, { type: 'scope', scope: 'site' }).undo).toBeNull();
  });

  it("linking Profiles keeps an unsaved Email link (the footer's profiles fix)", () => {
    const email = { source: 'front_page', uuid: 'f1', prop: 'mail' };
    const sameAs = { source: 'front_page', uuid: 'f1', props: ['first'] };
    const state = run(
      ready(),
      { type: 'scope', scope: 'site' },
      edit('identity.links', { email }, 'site'),
      edit('identity.links.same_as', sameAs, 'site'),
    );
    expect(state.edits.site.identity.links).toEqual({ email, same_as: sameAs });
  });

  it('Site discard keeps the working copy for Undo', () => {
    const dirty = run(
      ready(),
      { type: 'scope', scope: 'site' },
      edit('identity.name', 'Example Inc', 'site'),
    );
    const discarded = run(dirty, { type: 'discard' });
    expect(discarded).toMatchObject({
      siteDirty: false,
      edits: { site: SITE },
    });
    expect(footer(discarded)).toEqual({
      dot: 'gray',
      text: 'Discarded',
      actions: ['undo'],
    });
    const undone = run(discarded, { type: 'undo' });
    expect(undone.edits.site.identity.name).toBe('Example Inc');
    expect(undone.siteDirty).toBe(true);
    // A refused value comes back with its reason.
    const refused = run(dirty, { type: 'errors', scope: 'site', fields: { 'identity.name': 'Use at most 255 characters.' } });
    const back = run(refused, { type: 'discard' }, { type: 'undo' });
    expect(back.errors.site).toEqual({ 'identity.name': 'Use at most 255 characters.' });
    expect(footer(back).text).toBe('1 field needs attention');
  });

  it('Undo after Format restores the text as it was written; a sheet left forgets its Undo', () => {
    const written = '[{"@type": "Rating", "ratingValue": 4.50}]';
    const typed = run(ready({ target: target({ values: { schema: { custom: written } } }) }));
    const formatted = run(typed, { type: 'apply', scope: 'target', values: { schema: { custom: '[\n  {\n    "@type": "Rating",\n    "ratingValue": 4.50\n  }\n]' } }, undo: 'Formatted' });
    expect(formatted.undo?.text).toBe('Formatted');
    expect(run(formatted, { type: 'undo' }).edits.target.schema?.custom).toBe(written);
    // Leaving the sheet forgets its own Undo, never another's.
    expect(run(formatted, { type: 'forgetUndo', text: 'Removed image' }).undo?.text).toBe('Formatted');
    expect(run(formatted, { type: 'forgetUndo', text: 'Formatted' }).undo).toBeNull();
  });

  it('a site currency names where it goes live before it is saved', () => {
    const dirty = run(
      ready(),
      { type: 'scope', scope: 'site' },
      edit('currency', 'EUR', 'site'),
    );
    const names = Array.from({ length: 25 }, (_, at) => `Lamp ${at + 1}`);
    const many = run(dirty, { type: 'effect', effect: { count: 30, places: names } });
    expect(footer(many)).toMatchObject({
      dot: 'blue',
      text: 'Also changes 30 places.',
      actions: ['discard', 'save'],
      labels: { save: 'Save and update 30 places' },
    });
    // The Currency field names 25 of them and counts the rest.
    expect(placesText({ count: 30, places: names })).toBe(`${names.join(', ')} and 5 more`);
    expect(placesText({ count: 3, places: ['Oak desk lamp', 'Membership', 'Every Product'] })).toBe('Oak desk lamp, Membership and Every Product');
    // One place, by its name.
    const one = run(dirty, { type: 'effect', effect: { count: 1, places: ['Every Product'] } });
    expect(footer(one)).toMatchObject({
      text: 'Also changes Every Product.',
      labels: { save: 'Save and update Every Product' },
    });
    // Nowhere: the usual words.
    expect(footer(run(dirty, { type: 'effect', effect: { count: 0, places: [] } })).text).toBe('Live on every page when saved');
  });

  it('apply: a fix edits the working copy exactly as typing would', () => {
    const hidden = run(ready(), edit('robots.noindex', true));
    const fixed = run(hidden, {
      type: 'apply',
      scope: 'target',
      values: { ...hidden.edits.target, robots: { noindex: false } },
    });
    expect(fixed.edits.target).toEqual({});
    expect(fixed.save.target.phase).toBe('pending');
    const restored = run(ready(), {
      type: 'apply',
      scope: 'target',
      values: { title: t('T') },
      undo: MESSAGES.restored,
    });
    expect(restored.undo).toMatchObject({
      text: MESSAGES.restored,
      edits: { target: {} },
    });
    expect(
      footer({
        ...restored,
        save: { ...restored.save, target: { phase: 'idle' } },
      }),
    ).toMatchObject({
      text: "Restored a change that hadn't been saved",
      actions: ['undo'],
    });
  });

  it('context change: the target copy goes, unsaved site edits and the tab stay', () => {
    const state = run(
      ready(),
      { type: 'tab', tab: 'social' },
      edit('title', t('T')),
      edit('identity.name', 'Example Inc', 'site'),
      { type: 'errors', scope: 'target', fields: { title: 'Bad.' } },
    );
    const next = { kind: 'page', id: '9' } as const;
    const loading = run(state, { type: 'loading', ctx: next });
    expect(loading).toMatchObject({
      phase: 'loading',
      ctx: next,
      edits: { target: {} },
      errors: { target: {} },
      siteDirty: true,
    });
    const loaded = run(loading, {
      type: 'loaded',
      ctx: next,
      payload: payload({
        target: target({
          id: '9',
          label: 'About us',
          values: { title_end: t('About') },
        }),
        site: {
          ...SITE,
          identity: { ...SITE.identity, name: 'Changed elsewhere' },
        },
      }),
      readonly: 'no',
      flash: 'Now editing: About us',
    });
    expect(loaded).toMatchObject({
      phase: 'ready',
      scope: 'target',
      tab: 'social',
      edits: { target: { title_end: t('About') } },
      flash: 'Now editing: About us',
    });
    expect(loaded.edits.site.identity.name).toBe('Example Inc');
    expect(footer(loaded)).toMatchObject({
      dot: 'info',
      text: 'Now editing: About us',
    });
  });

  it('another preview of the same template keeps the view, and a change typed meanwhile', () => {
    const template = target({
      scope: 'template',
      entity_type: 'content_template',
      id: 'node.event.full',
      label: 'Event',
      auto_save_key: 'content_template:node.event.full',
      values: { title: t('Saved') },
    });
    const one = { kind: 'template', id: 'node.event.full', bundle: 'event', previewId: '1' } as const;
    const two = { ...one, previewId: '2' } as const;
    const state = reducer(initialState(one), {
      type: 'loaded',
      ctx: one,
      payload: payload({ target: template }),
      readonly: 'no',
    });
    const refreshing = run(state, { type: 'loading', ctx: two, refresh: true });
    expect(refreshing).toMatchObject({
      phase: 'refreshing',
      ctx: two,
      edits: { target: { title: t('Saved') } },
    });
    expect(refreshing.server).toBe(state.server);
    const answer = {
      type: 'loaded',
      ctx: two,
      payload: payload({ target: template }),
      readonly: 'store',
    } as const;
    // Typed meanwhile: kept, and waiting to be sent.
    const typed = run(refreshing, edit('title', t('Typed')), answer);
    expect(typed).toMatchObject({
      phase: 'ready',
      edits: { target: { title: t('Typed') } },
      save: { target: { phase: 'pending' } },
    });
    // Nothing typed: the server's values.
    expect(run(refreshing, answer)).toMatchObject({
      edits: { target: { title: t('Saved') } },
      save: { target: { phase: 'idle' } },
    });
    // An Undo of the template's values goes with the node it was made on.
    const changed = run(state, { type: 'apply', scope: 'target', values: { title: t('Linked') }, undo: 'Linked to Byline' });
    expect(changed.undo).not.toBeNull();
    expect(run(changed, { type: 'loading', ctx: two, refresh: true }).undo).toBeNull();
  });

  it('a publish takes away an Undo that would change the target', () => {
    const draft = target({
      scope: 'template',
      entity_type: 'content_template',
      id: 'node.event.full',
      label: 'Event',
      auto_save_key: 'content_template:node.event.full',
      has_draft: true,
      values: { title: t('Linked') },
    });
    const one = { kind: 'template', id: 'node.event.full', bundle: 'event', previewId: '1' } as const;
    const state = run(
      reducer(initialState(one), { type: 'loaded', ctx: one, payload: payload({ target: { ...draft, values: {} } }), readonly: 'no' }),
      { type: 'apply', scope: 'target', values: { title: t('Linked') }, undo: 'Linked to Byline' },
    );
    expect(state.undo).not.toBeNull();
    // Still a draft: the Undo stays.
    expect(run(state, { type: 'refreshed', payload: payload({ target: draft }), readonly: 'no' }).undo).not.toBeNull();
    // Published: gone.
    const published = run(
      { ...state, server: payload({ target: draft }) },
      { type: 'refreshed', payload: payload({ target: { ...draft, has_draft: false } }), readonly: 'no' },
    );
    expect(published.undo).toBeNull();
  });

  it('each scope remembers its tab', () => {
    const state = run(
      ready(),
      { type: 'tab', tab: 'checks' },
      { type: 'tab', tab: 'defaults' },
      { type: 'scope', scope: 'site' },
      { type: 'tab', tab: 'defaults' },
      { type: 'scope', scope: 'target' },
    );
    expect(state.tab).toBe('checks');
    expect(run(state, { type: 'scope', scope: 'site' }).tab).toBe('defaults');
  });

  it('an editor round trip replaces the inputs only when nothing is unsent', () => {
    const fresh = payload({
      target: target({ values: { title: t('Published') }, has_draft: false }),
    });
    const clean = run(ready(), {
      type: 'refreshed',
      payload: fresh,
      readonly: 'no',
    });
    expect(clean.edits.target).toEqual({ title: t('Published') });

    const typing = run(ready(), edit('title', t('Mine')), {
      type: 'refreshed',
      payload: fresh,
      readonly: 'no',
    });
    expect(typing.edits.target).toEqual({ title: t('Mine') });
    expect(typing.server).toBe(fresh);

    // Confirmed, then discarded in "Review changes": the fields return to the published values.
    const confirmed = run(ready(), edit('title', t('Mine')), {
      type: 'confirmed',
      payload: payload({ target: target({ values: { title: t('Mine') } }) }),
      sent: canon({ title: t('Mine') }),
    });
    expect(
      run(confirmed, { type: 'refreshed', payload: fresh, readonly: 'no' })
        .edits.target,
    ).toEqual({
      title: t('Published'),
    });

    // A refused field keeps what was typed.
    const refused = run(confirmed, {
      type: 'errors',
      scope: 'target',
      fields: { title: 'Bad.' },
    });
    expect(
      run(refused, { type: 'refreshed', payload: fresh, readonly: 'no' }).edits
        .target,
    ).toEqual({
      title: t('Mine'),
    });
  });

  it('a conflict stays until the editor is reloaded', () => {
    const state = run(
      ready(),
      { type: 'readonly', readonly: 'conflict' },
      {
        type: 'refreshed',
        payload: payload(),
        readonly: 'no',
      },
    );
    expect(state.readonly).toBe('conflict');
  });
});

// Derived values.

describe('view()', () => {
  it("lays Canvas's live title and description over the facts", () => {
    const state = run(ready(), {
      type: 'live',
      live: { title: 'Prices', description: 'New.' },
    });
    expect(view(state)!.texts).toEqual({
      title: 'Prices | Example',
      description: 'New.',
      social_title: 'Prices',
      social_description: 'New.',
      title_main: 'Prices',
      title_end: 'Example',
    });
  });

  it("the server's text wins once nothing is unsent", () => {
    const resolved: Resolved = {
      head: {
        title: 'Pricing – Example (server)',
        meta: [
          { name: 'description', content: 'Plans.' },
          { name: 'robots', content: 'noindex, max-image-preview:large' },
          { property: 'og:title', content: 'Pricing' },
          { property: 'og:description', content: 'Plans.' },
        ],
        link: [],
        script: [],
      },
      image: null,
      schema: EMPTY_SCHEMA,
    };
    const state = ready({ resolved });
    const shown = view(state)!;
    expect(shown.texts.title).toBe('Pricing – Example (server)');
    // noindex that only the server's output has: a configuration override.
    expect(shown).toMatchObject({ hidden: true, hiddenBy: 'config' });
    expect(strips(state, shown, false)).toMatchObject([
      {
        id: 'hidden',
        text: 'Hidden from search engines · set in site configuration outside SEO',
        actions: [],
      },
    ]);
    // While typing, the client's own text.
    const typed = run(state, edit('title', t('Mine')));
    expect(view(typed)!.texts.title).toBe('Mine | Example');
    // Typing elsewhere leaves the server's robots tag true; a robots change
    // not yet sent does not.
    expect(view(typed)).toMatchObject({ hidden: true, hiddenBy: 'config' });
    expect(robotsUnsent(typed)).toBe(false);
    const snippet = run(state, edit('robots.max_snippet', 50));
    expect(robotsUnsent(snippet)).toBe(true);
    expect(view(snippet)).toMatchObject({ hidden: false, hiddenBy: null });
  });
});

// The write procedure.

const TOKEN: EditorToken = {
  clientInstanceId: 'client-1',
  autoSaves: {
    'canvas_page:8:en': { autoSaveStartingPoint: '8-1', hash: null },
  },
  langcode: 'en',
};

/** A dialog state and a server draft, wired to saveDraft() the way App.tsx wires them. */
function harness(stored: SeoValues = {}) {
  const sim = {
    state: ready({ target: target({ values: stored }) }),
    draft: stored,
    puts: [] as SeoValues[],
    token: TOKEN as EditorToken | null,
    /** Runs between our PUT and the read-back: an editor save, a newer edit. */
    afterPut: (_attempt: number) => {},
    refuse: (_values: SeoValues): Record<string, string> | null => null,
    dispatch(action: Action) {
      sim.state = reducer(sim.state, action);
    },
    io: {} as DraftIO,
  };
  sim.io = {
    edits: () => sim.state.edits.target,
    server: () => sim.state.server!.target!.values,
    refused: () => Object.keys(sim.state.errors.target),
    whenIdle: async () => {},
    token: () => sim.token,
    put: async (values) => {
      sim.puts.push(values);
      const fields = sim.refuse(values);
      if (fields) {
        throw new ApiError('invalid', 'Some values need attention.', fields);
      }
      sim.draft = values;
      return { values };
    },
    quiet: async () => sim.afterPut(sim.puts.length),
    getState: async () =>
      payload({ target: target({ values: sim.draft, has_draft: true }) }),
    refuse: (fields) =>
      sim.dispatch({ type: 'errors', scope: 'target', fields }),
    drawn: (resolved) => sim.dispatch({ type: 'drawn', resolved }),
    confirmed: (state, sent) =>
      sim.dispatch({ type: 'confirmed', payload: state, sent }),
  };
  return sim;
}

describe('saveDraft()', () => {
  it('writes nothing when what would be sent is what the server holds (a row added and left empty)', async () => {
    const sim = harness({ title: t('Plans') });
    sim.dispatch(edit('tags', [{ element: 'meta', attr: 'name', key: '' }]));
    expect(await saveDraft(sim.io)).toBe('unchanged');
    expect(sim.puts).toEqual([]);
  });

  it('confirmed: one write, the server truth is replaced, the inputs are not', async () => {
    const sim = harness();
    // A trailing space is the user's text and stays the user's text.
    sim.dispatch(edit('title', t('Plans {sep} {site} ')));
    const before = sim.state.edits;
    expect(await saveDraft(sim.io)).toBe('done');
    expect(sim.puts).toEqual([{ title: t('Plans {sep} {site} ') }]);
    expect(sim.state.edits).toBe(before);
    expect(sim.state.server!.target).toMatchObject({
      has_draft: true,
      values: { title: t('Plans {sep} {site} ') },
    });
    expect(sim.state.sent).toBe(canon({ title: t('Plans {sep} {site} ') }));
    expect(unsent(sim.state)).toBe(false);
  });

  it('confirmation leaves the inputs alone when the server stores a value differently', async () => {
    const sim = harness();
    sim.dispatch(edit('schema.custom', '{ "@type": "Thing" }'));
    const put = sim.io.put;
    // The server re-encodes custom JSON.
    sim.io.put = async (values, token) => {
      await put(values, token);
      sim.draft = { schema: { custom: '{"@type":"Thing"}' } };
      return { values: sim.draft };
    };
    expect(await saveDraft(sim.io)).toBe('done');
    expect(sim.puts).toHaveLength(1);
    expect(sim.state.edits.target.schema!.custom).toBe('{ "@type": "Thing" }');
    expect(sim.state.server!.target!.values.schema!.custom).toBe(
      '{"@type":"Thing"}',
    );
    // Saves are triggered by edits, not by a difference.
    expect(unsent(sim.state)).toBe(false);
  });

  it("a page's answer shows its draft's head before the read-back, which alone confirms the values", async () => {
    const sim = harness();
    sim.dispatch(edit('title', t('Our people')));
    const drawn: Resolved = {
      head: { title: 'Our people | Example', meta: [{ property: 'og:title', content: 'Our people' }], link: [], script: [] },
      image: null,
      schema: EMPTY_SCHEMA,
      share: { made: 'card', url: '/canvas-metatag/api/share-preview?v=new' },
    };
    const put = sim.io.put;
    sim.io.put = async (values, token) => ({ ...(await put(values, token)), resolved: drawn });
    let between: State | null = null;
    sim.afterPut = () => {
      between = sim.state;
    };
    expect(await saveDraft(sim.io)).toBe('done');
    // Between the write and the read-back: the new head, values unconfirmed.
    expect(between!.server!.resolved).toBe(drawn);
    expect(between!.server!.target!.values).toEqual({});
    expect(between!.sent).toBeNull();
    expect(sharedImage(between!, view(between!)!)?.src).toBe('/canvas-metatag/api/share-preview?v=new');
    // The read-back replaces it all.
    expect(sim.state.server!.target!.values).toEqual({ title: t('Our people') });
  });

  it('overwritten by an editor save: written again', async () => {
    const sim = harness();
    sim.dispatch(edit('title', t('Mine')));
    sim.afterPut = (attempt) => {
      if (attempt === 1) {
        sim.draft = {};
      }
    };
    expect(await saveDraft(sim.io)).toBe('done');
    expect(sim.puts).toEqual([{ title: t('Mine') }, { title: t('Mine') }]);
    expect(sim.draft).toEqual({ title: t('Mine') });
  });

  it('newer edits that arrive while saving go out in the same call', async () => {
    const sim = harness();
    sim.dispatch(edit('title', t('One')));
    sim.afterPut = (attempt) => {
      if (attempt === 1) {
        sim.dispatch(edit('title', t('One two')));
      }
    };
    expect(await saveDraft(sim.io)).toBe('done');
    expect(sim.puts).toEqual([{ title: t('One') }, { title: t('One two') }]);
    expect(sim.state.sent).toBe(canon({ title: t('One two') }));
  });

  it('five overwritten writes: the change could not be stored', async () => {
    const sim = harness();
    sim.dispatch(edit('title', t('Mine')));
    sim.afterPut = () => {
      sim.draft = {};
    };
    expect(await saveDraft(sim.io)).toBe('failed');
    expect(sim.puts).toHaveLength(5);
    expect(sim.state.edits.target).toEqual({ title: t('Mine') });
    expect(sim.state.sent).toBeNull();
  });

  it('a refused field never deletes a saved one', async () => {
    const sim = harness({ canonical: '/pricing', title: t('Saved') });
    sim.dispatch(edit('canonical', 'not an address'));
    sim.dispatch(edit('social.title', t('New')));
    sim.refuse = (values) =>
      values.canonical === 'not an address'
        ? { canonical: 'Enter a full address.' }
        : null;
    expect(await saveDraft(sim.io)).toBe('done');
    // The refusal is not counted; the second write carries the stored value.
    expect(sim.puts).toEqual([
      { canonical: 'not an address', social: { title: t('New') }, title: t('Saved') },
      { canonical: '/pricing', social: { title: t('New') }, title: t('Saved') },
    ]);
    expect(sim.draft.canonical).toBe('/pricing');
    // The field keeps what was typed and shows the server's sentence.
    expect(sim.state.edits.target.canonical).toBe('not an address');
    expect(sim.state.errors.target).toEqual({
      canonical: 'Enter a full address.',
    });
    expect(
      footer({
        ...sim.state,
        save: { ...sim.state.save, target: { phase: 'idle' } },
      }),
    ).toMatchObject({
      text: '1 field needs attention · other changes saved',
      actions: ['goto'],
    });
  });

  it('a refused path without a stored value is left out, and the same refusal twice stops', async () => {
    expect(
      draftPayload({ canonical: 'x', title: t('T') }, {}, ['canonical']),
    ).toEqual({ title: t('T') });
    const sim = harness();
    sim.dispatch(edit('title', t('T')));
    sim.refuse = () => ({ title: 'Never good.' });
    const result = await saveDraft(sim.io);
    expect(result).toBeInstanceOf(ApiError);
    expect((result as ApiError).code).toBe('invalid');
    expect(sim.puts).toEqual([{ title: t('T') }, {}]);
  });

  it('editing a refused field sends it again', async () => {
    const sim = harness();
    sim.dispatch(edit('canonical', 'bad'));
    sim.refuse = (values) =>
      values.canonical === 'bad' ? { canonical: 'Bad.' } : null;
    await saveDraft(sim.io);
    sim.dispatch(edit('canonical', '/good'));
    expect(sim.state.errors.target).toEqual({});
    expect(await saveDraft(sim.io)).toBe('done');
    expect(sim.draft).toEqual({ canonical: '/good' });
  });

  it('no editor token: nothing is written', async () => {
    const sim = harness();
    sim.dispatch(edit('title', t('T')));
    sim.token = null;
    expect(await saveDraft(sim.io)).toBe('readonly');
    expect(sim.puts).toEqual([]);
  });

  it('a conflict or a network failure stops with the error', async () => {
    const sim = harness();
    sim.dispatch(edit('title', t('T')));
    sim.io.put = async () => {
      throw new ApiError(
        'conflict',
        'The editor does not hold the latest draft.',
      );
    };
    expect(await saveDraft(sim.io)).toMatchObject({ code: 'conflict' });
    sim.io.put = async () => {
      throw new TypeError('fetch failed');
    };
    expect(await saveDraft(sim.io)).toMatchObject({ code: 'network' });
  });
});

// The pending rule.

describe('pending changes', () => {
  const server = { title: t('Saved'), robots: { noindex: true } };

  it('diff() and applyChanges() are inverses over leaves', () => {
    const edits = { title: t('Mine'), social: { image: { media: 'uuid' } } };
    const changes = diff(server, edits);
    expect(changes).toEqual({
      title: t('Mine'),
      'robots.noindex': null,
      'social.image': { media: 'uuid' },
    });
    expect(prune(applyChanges(server, changes))).toEqual(edits);
    expect(
      diff(
        { identity: { name: '', same_as: [] } },
        { identity: { name: '', same_as: ['https://example.com/a'] } },
      ),
    ).toEqual({
      'identity.same_as': ['https://example.com/a'],
    });
  });

  it('mirrors every edit against the values it was first made against', () => {
    const first = pendingFor(null, '1', server, { ...server, title: t('Mine') })!;
    expect(first).toEqual({
      uid: '1',
      base: canon(server),
      changes: { title: t('Mine') },
    });
    // The base and the user stay those of the first change.
    const second = pendingFor(
      first,
      '2',
      { title: t('Other') },
      { ...server, title: t('Mine too') },
    )!;
    expect(second).toEqual({
      uid: '1',
      base: canon(server),
      changes: { title: t('Mine too') },
    });
    // Back to the base: nothing to keep.
    expect(pendingFor(second, '1', server, server)).toBeNull();
    // After a confirmed write only the refused paths remain.
    expect(
      pendingFor(
        null,
        '1',
        { title: t('Mine') },
        { title: t('Mine'), canonical: 'bad' },
        ['canonical'],
      ),
    ).toEqual({
      uid: '1',
      base: canon({ title: t('Mine') }),
      changes: { canonical: 'bad' },
    });
    // A refused link is not kept: it can be picked again, and kept it would
    // be sent again on every opening.
    const gone = {
      source: {
        sourceType: 'entity-field' as const,
        expression: 'ℹ︎␜entity:node:article␝field_gone␞␟value',
      },
    };
    expect(
      pendingFor(
        null,
        '1',
        { title: t('Mine') },
        { title: t('Mine'), description: gone },
        ['description'],
      ),
    ).toBeNull();
    // A refused composition keeps its typed words: they exist nowhere else.
    const composed = { parts: [{ fact: 'title' as const }, { text: ' in ' }, gone] };
    expect(
      pendingFor(null, '1', { title: t('Mine') }, { title: t('Mine'), description: composed }, ['description'])?.changes,
    ).toEqual({ description: composed });
    expect(pendingFor(null, null, server, { title: t('x') })!.uid).toBe('');
  });

  it('readPending() refuses what is not an entry', () => {
    const entry = { uid: '1', base: canon(server), changes: { title: t('Mine') } };
    expect(readPending(JSON.stringify(entry))).toEqual(entry);
    for (const raw of [
      null,
      '',
      'nope',
      '{}',
      '{"uid":1,"base":"{}","changes":{}}',
      '{"uid":"1","base":"x","changes":{}}',
      '{"uid":"1","base":"{}","changes":[]}',
    ]) {
      expect(readPending(raw)).toBeNull();
    }
  });

  const entry = { uid: '1', base: canon(server), changes: { title: t('Mine') } };

  it('a change the server already has is dropped silently', () => {
    expect(openPending(entry, '1', { ...server, title: t('Mine') })).toBe('drop');
    expect(
      openPending(
        { ...entry, changes: { 'robots.nofollow': null } },
        '2',
        server,
      ),
    ).toBe('drop');
  });

  it('same user and same base: restored', () => {
    expect(
      openPending(entry, '1', { robots: { noindex: true }, title: t('Saved') }),
    ).toBe('restore');
  });

  it('changed base: offered', () => {
    expect(openPending(entry, '1', { title: t('Published since') })).toBe('offer');
  });

  it('another user, or an unreadable one: offered', () => {
    expect(openPending(entry, '2', server)).toBe('offer');
    expect(openPending(entry, null, server)).toBe('offer');
    expect(openPending({ ...entry, uid: '' }, null, server)).toBe('offer');
  });

  it('the offer names its fields and takes the second strip', () => {
    const state = run(
      ready(),
      { type: 'readonly', readonly: 'conflict' },
      {
        type: 'offer',
        offer: {
          scope: 'target',
          pending: {
            ...entry,
            changes: {
              title: t('Mine'),
              'social.image': { media: 'uuid' },
              'robots.noindex': true,
              'robots.nofollow': true,
            },
          },
        },
      },
    );
    expect(strips(state, view(state), false)).toMatchObject([
      {
        id: 'conflict',
        role: 'alert',
        text: 'This page was changed somewhere else. What you typed is kept.',
        actions: ['reload'],
      },
      {
        id: 'offer',
        role: 'status',
        text: "An earlier change wasn't saved: Title, Image, Search visibility",
        actions: ['drop', 'use'],
      },
    ]);
    expect(
      fieldNames(['identity.same_as', 'values.title_end', 'schema.props.name']),
    ).toEqual(['Profiles elsewhere', 'Title ending', 'Structured data']);
  });
});

// What the shell says.

describe('footer and strips', () => {
  britishDates();

  const at = (state: State) => footer(state);

  it('target: published, unpublished, draft, translation draft', () => {
    expect(at(ready())).toEqual({
      dot: 'gray',
      text: 'Matches the published page',
      actions: ['output'],
    });
    expect(at(ready({ target: target({ published: false }) })).text).toBe(
      "Not published yet · search engines can't see this page",
    );
    expect(
      at(ready({ target: target({ scope: 'template', published: false }) }))
        .text,
    ).toBe('Template not published yet · not in use');
    expect(at(ready({ target: target({ scope: 'template' }) })).text).toBe(
      'Matches the published template',
    );
    expect(at(ready({ target: target({ has_draft: true }) }))).toEqual({
      dot: 'blue',
      text: 'Draft · goes live when you publish the page',
      actions: ['output'],
    });
    expect(
      at(
        ready({
          langcode: 'fi',
          languages: { en: 'English', fi: 'Finnish' },
          target: target({ has_draft: true }),
        }),
      ).text,
    ).toBe('Draft of the Finnish version · goes live with the English version');
  });

  it("a template's draft names its entry in Review changes; a page's does not", () => {
    const canvas_label = 'Article content items — Full content view';
    expect(at(ready({ target: target({ scope: 'template', has_draft: true, canvas_label }) }))).toEqual({
      dot: 'blue',
      // Its dash stays on the line before it.
      text: 'Draft · listed under Unpublished changes as “Article content items\u00a0— Full content view”',
      actions: ['output'],
    });
    // A page is listed under its own title, and a translation goes live
    // with its default version: both unchanged.
    expect(at(ready({ target: target({ has_draft: true }) })).text).toBe('Draft · goes live when you publish the page');
    expect(
      at(ready({ langcode: 'fi', languages: { en: 'English', fi: 'Finnish' }, target: target({ has_draft: true }) })).text,
    ).toBe('Draft of the Finnish version · goes live with the English version');
  });

  it('target: saving, saved, failed, read-only', () => {
    const editing = run(ready(), edit('title', 'T'));
    expect(at(editing)).toEqual({
      dot: 'spinner',
      text: 'Saving…',
      actions: [],
    });
    const save = (phase: 'saved' | 'error', message?: string) =>
      run(editing, { type: 'save', scope: 'target', save: { phase, message } });
    expect(at(save('saved'))).toEqual({
      dot: 'ok',
      text: 'Saved to draft',
      actions: [],
    });
    expect(at(save('error', MESSAGES.failed))).toEqual({
      dot: 'error',
      text: "Couldn't save · your changes are kept here",
      actions: ['retry'],
    });
    expect(at(run(ready(), { type: 'readonly', readonly: 'store' }))).toEqual({
      dot: 'gray',
      text: 'Read-only',
      actions: ['output'],
    });
    // A template with nothing to preview has no output to show.
    expect(at(run(ready(), { type: 'readonly', readonly: 'empty' }))).toEqual({
      dot: 'gray',
      text: 'Read-only',
      actions: [],
    });
  });

  it('site: clean, unsaved, hiding the site, saved', () => {
    const site = run(ready(), { type: 'scope', scope: 'site' });
    expect(at(site)).toEqual({
      dot: 'gray',
      text: 'Live site settings',
      actions: [],
    });
    // Every Site save goes live on every page: said in one wording, and
    // the button says it applies (describe-the-publisher).
    expect(at(run(site, edit('identity.name', 'Example Inc', 'site')))).toEqual({
      dot: 'blue',
      text: 'Live on every page when saved',
      actions: ['discard', 'save'],
      labels: { save: 'Save and apply' },
    });
    expect(at(run(site, edit('identity.address.locality', 'Tampere', 'site'))).labels).toEqual({ save: 'Save and apply' });
    const dirty = run(site, edit('identity.separator', '·', 'site'));
    expect(at(dirty)).toEqual({
      dot: 'blue',
      text: 'Live on every page when saved',
      actions: ['discard', 'save'],
      labels: { save: 'Save and apply' },
    });
    // After a refusal the button still says it applies.
    expect(at(run(dirty, { type: 'errors', scope: 'site', fields: { 'identity.separator': 'Not known.' } }))).toEqual({
      dot: 'error',
      text: '1 field needs attention',
      actions: ['goto', 'discard', 'save'],
      labels: { save: 'Save and apply' },
    });
    expect(at(run(dirty, edit('values.robots.noindex', true, 'site')))).toEqual(
      {
        dot: 'warn',
        text: 'This asks search engines to drop every page.',
        actions: ['discard', 'hide'],
      },
    );
    // A removed verification code warns; hiding the site, the bigger change,
    // is said first.
    const coded = run(ready({ site: { ...payload().site, identity: { ...payload().site.identity, verification: [{ name: 'a-verification', code: 'abc' }] } } }), { type: 'scope', scope: 'site' });
    const removed = run(coded, edit('identity.verification', [], 'site'));
    expect(at(removed).text).toBe('Removing a code can disconnect the site from that service.');
    expect(at(removed).labels).toEqual({ save: 'Save and apply' });
    expect(at(run(removed, edit('values.robots.noindex', true, 'site'))).text).toBe('This asks search engines to drop every page.');
    const saved = run(dirty, {
      type: 'siteSaved',
      payload: payload({ site: dirty.edits.site }),
      sent: canon(dirty.edits.site),
    });
    expect(saved.siteDirty).toBe(false);
    expect(at(saved)).toEqual({
      dot: 'ok',
      text: 'Saved · live now',
      actions: [],
    });
    // A site save in flight does not show at the target scope.
    const saving = run(dirty, {
      type: 'save',
      scope: 'site',
      save: { phase: 'saving' },
    });
    expect(at(saving).text).toBe('Saving…');
    expect(at(run(saving, { type: 'scope', scope: 'target' })).text).toBe(
      'Matches the published page',
    );
  });

  it("strips: can't save, with the language sentence; hidden with Undo only when set here", () => {
    const blocked = run(ready(), { type: 'readonly', readonly: 'store' });
    expect(strips(blocked, view(blocked), true)[0].text).toBe(
      "SEO can't save to this page right now. Site settings still work. The editor and the server disagree about the language being edited.",
    );
    const hidden = run(ready(), edit('robots.noindex', true));
    expect(strips(hidden, view(hidden), false)).toMatchObject([
      {
        id: 'hidden',
        text: 'Hidden from search engines · set on this page',
        actions: ['show'],
      },
    ]);
    const bySite = ready({
      site: { ...SITE, values: { robots: { noindex: true } } },
    });
    expect(strips(bySite, view(bySite), false)).toMatchObject([
      {
        id: 'hidden',
        text: 'Hidden from search engines · set for the whole site',
        actions: [],
      },
    ]);
    // Never more than two; the hidden strip yields only to the two read-only states.
    const both = run(hidden, { type: 'readonly', readonly: 'conflict' });
    expect(strips(both, view(both), false).map((strip) => strip.id)).toEqual([
      'conflict',
      'hidden',
    ]);
    // None at Site scope.
    expect(
      strips(
        run(hidden, { type: 'scope', scope: 'site' }),
        view(hidden),
        false,
      ),
    ).toEqual([]);
  });

  it('tabs and paths', () => {
    expect(tabOf('target', 'robots.noindex')).toBe('search');
    expect(tabOf('target', 'social.image')).toBe('social');
    expect(tabOf('target', 'schema.props.name')).toBe('schema');
    expect(tabOf('site', 'identity.same_as.2')).toBe('identity');
    expect(tabOf('site', 'identity.separator')).toBe('defaults');
    expect(tabOf('site', 'values.title')).toBe('defaults');
    expect(
      sitePaths({
        title: 'a',
        'identity.name': 'b',
        'robots.max_snippet': 'c',
      }),
    ).toEqual({
      'values.title': 'a',
      'identity.name': 'b',
      'values.robots.max_snippet': 'c',
    });
  });

  it('kinds: in order, each type reached through one, and only where it can be filled', () => {
    expect(kinds(REGISTRY)).toEqual(['Product', 'Service', 'Article', 'Event', 'ProfilePage', 'JobPosting', 'LocalBusiness', 'Recipe', 'Course', 'WebPage']);
    // A job posting is set up on a content type: one page per job.
    expect(kinds(REGISTRY, 'page')).not.toContain('JobPosting');
    expect(kinds(REGISTRY, 'template')).toContain('JobPosting');
    expect(offered(REGISTRY, 'Recipe', 'recipeIngredient', 'page')).toBe(false);
    expect(offered(REGISTRY, 'Recipe', 'recipeIngredient', 'template')).toBe(true);
    expect(offered(REGISTRY, 'Recipe', 'recipeYield', 'page')).toBe(true);
    expect(kindOfType(REGISTRY, 'BlogPosting')).toBe('Article');
    expect(kindOfType(REGISTRY, 'AboutPage')).toBe('WebPage');
    // A type this site no longer has is a web page.
    expect(kindOfType(REGISTRY, 'Movie')).toBe('WebPage');
    expect(typeOf(REGISTRY, 'Movie')).toBe(REGISTRY.WebPage);
    expect(REGISTRY.BlogPosting.props).toEqual(REGISTRY.Article.props);
    expect(REGISTRY.BlogPosting.kind).toBeUndefined();
  });

  it('the kind always reads what is output, and the inherited one can be chosen', () => {
    const choose = (state: State, to: string) =>
      run(state, { type: 'apply', scope: 'target', values: withKind(state.server!, state.edits.target, to) });
    // Back to a web page: nothing is stored, and the field reads the default.
    const article = ready({ target: target({ values: { schema: { type: 'Article', props: { headline: t('Hi') } } } }) });
    expect(choose(article, 'WebPage').edits.target).toEqual({});
    // Over an inherited article, a web page is stored: it differs.
    const translation = ready({ target: target({ values: {}, from_default: { schema: { type: 'Article' } } }) });
    expect(choose(translation, 'WebPage').edits.target).toEqual({ schema: { type: 'WebPage' } });
    // Choosing the inherited kind follows it again.
    const own = ready({ target: target({ values: { schema: { type: 'WebPage' } }, from_default: { schema: { type: 'Article' } } }) });
    expect(choose(own, 'Article').edits.target).toEqual({});
  });

  it('names currencies with their codes, sorted by name in the dialog\'s language', () => {
    expect(currencyName('EUR', 'en')).toBe('Euro · EUR');
    expect(currencyName('EUR', 'fi')).toBe('Euro · EUR');
    expect(currencyName('USD', 'fi')).toBe('Yhdysvaltain dollari · USD');
    // A code with no name of its own is said as the code.
    expect(currencyName('XXX', 'en')).toMatch(/XXX$/);
    expect(currencyName('ZZZ', 'en')).toBe('ZZZ');
    const en = currencyOptions('en');
    expect(en.map(([, name]) => name)).toEqual([...en.map(([, name]) => name)].sort((a, b) => a.localeCompare(b, 'en')));
    expect(en.find(([code]) => code === 'EUR')).toEqual(['EUR', 'Euro · EUR']);
    // Those in use first, then the most common, then the rest.
    const { common, rest } = currencyChoices('en', ['SEK', undefined, 'EUR']);
    expect(common.map(([code]) => code)).toEqual(['SEK', 'EUR', 'USD', 'GBP']);
    expect(rest).toHaveLength(en.length - 4);
    expect(rest.some(([code]) => code === 'EUR')).toBe(false);
    // Another language, its own names and order.
    expect(currencyOptions('fi').find(([code]) => code === 'USD')?.[1]).toBe('Yhdysvaltain dollari · USD');
  });

  it('lists the stage\'s lines with "No search feature" last', () => {
    const main = "https://example.com/plans#primary";
    const page = "https://example.com/plans#webpage";
    const faq = { feature: 'faq', node: "https://example.com/plans#faq", verdict: 'retired' as const };
    const report = (features: Verdict[]) => ({ ...EMPTY_SCHEMA, type: 'Service', nodes: [{ id: main, type: 'Service', origin: 'main' as const, at: 3 }], features });
    // A service has no feature of its own: the hand-added FAQ comes first.
    expect(stageVerdicts(report([faq]), main, page)).toEqual([faq, { feature: null, node: main, verdict: 'none' }]);
    // Only "No search feature" from the server: said once.
    expect(stageVerdicts(report([{ feature: null, node: null, verdict: 'none' }]), main, page)).toHaveLength(1);
    // A main node with a feature: no made-up line.
    expect(stageVerdicts(report([{ feature: 'merchant-listing', node: main, verdict: 'ready' }]), main, page)).toHaveLength(1);
    // A profile is judged on the page, which covers its person.
    expect(stageVerdicts(report([{ feature: 'profile-page', node: page, verdict: 'ready' }]), main, page)).toEqual([{ feature: 'profile-page', node: page, verdict: 'ready' }]);
  });

  it('a trail added by hand beside the page\'s own has no line, and is to remove', () => {
    const main = 'https://example.com/about/team#primary';
    const own = { feature: 'breadcrumb', node: 'https://example.com/about/team#breadcrumb', verdict: 'ready' as const };
    const pasted = { feature: 'breadcrumb', node: null, at: 4, verdict: 'ready' as const };
    const named = { feature: 'breadcrumb', node: 'https://example.com/about/team#trail', verdict: 'ready' as const };
    const nodes = [
      { id: own.node, type: 'BreadcrumbList', origin: 'page' as const, at: 2 },
      { id: null, type: 'BreadcrumbList', origin: 'hand' as const, item: 0, at: 4 },
      { id: named.node, type: 'BreadcrumbList', origin: 'hand' as const, item: 1, at: 5 },
    ];
    const report = { ...EMPTY_SCHEMA, nodes, features: [own, pasted, named] };
    // Only the page's own line: no green "Can show" for the one added by hand.
    expect(stageVerdicts(report, main, main)).toEqual([own]);
    expect([own, pasted, named].map((verdict) => secondTrail(report, verdict))).toEqual([false, true, true]);
    expect(ownTrail(report)).toEqual(nodes[0]);
    // A trail inside another hand-added item, with an @id or without: its
    // verdict is the item's, and keeps its line.
    const nested = { ...report, nodes: [...nodes, { id: 'https://example.com/about/team#about', type: 'AboutPage', origin: 'hand' as const, item: 2, at: 6 }, { id: null, type: 'WebPage', origin: 'hand' as const, item: 3, at: 7 }] };
    expect(secondTrail(nested, { feature: 'breadcrumb', node: 'https://example.com/about/team#about' })).toBe(false);
    expect(secondTrail(nested, { feature: 'breadcrumb', node: null, at: 7 })).toBe(false);
    // A top-level page has no trail of its own: the one added by hand is its line.
    const top = { ...EMPTY_SCHEMA, nodes: nodes.slice(1), features: [pasted] };
    expect(stageVerdicts(top, main, main)).toEqual([pasted]);
    expect(secondTrail(top, pasted)).toBe(false);
  });

  it('removes the hand-added items a report names, keeping the rest', () => {
    const base = 'https://example.com/team';
    const trail = '{"@type": "BreadcrumbList", "itemListElement": []}';
    const faq = '{"@type": "FAQPage", "@id": "#faq"}';
    const custom = `[\n  ${trail},\n  ${faq}\n]`;
    // By its place and type when it has no @id; the other item stays, as the
    // sheet's own "Remove item" leaves it.
    const kept = removeHand({ schema: { custom } }, [{ item: 0, id: null, type: 'BreadcrumbList' }], base)!.schema!.custom!;
    expect(JSON.parse(kept)).toEqual([{ '@type': 'FAQPage', '@id': '#faq' }]);
    // By its @id; the last one leaves no JSON-LD.
    expect(removeHand({ schema: { custom: faq } }, [{ id: `${base}#faq`, type: 'FAQPage' }], base)!.schema!.custom).toBe('');
    // Gone already (another item at its place): nothing to remove.
    expect(removeHand({ schema: { custom: `[${faq}]` } }, [{ item: 0, id: null, type: 'BreadcrumbList' }], base)).toBeNull();
    // A list written on one line: the last and a middle item go with their
    // comma, the rest as written.
    const jobs = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Jobs' }] };
    const lamps = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Plain lamps' }] };
    const person = { '@type': 'Person', name: 'Ada' };
    const line = (items: unknown[]) => ({ schema: { custom: JSON.stringify(items) } });
    expect(removeHand(line([jobs, lamps]), [{ item: 1, id: null, type: 'BreadcrumbList' }], base)!.schema!.custom).toBe(JSON.stringify([jobs]));
    expect(removeHand(line([person, lamps]), [{ item: 1, id: null, type: 'BreadcrumbList' }], base)!.schema!.custom).toBe(JSON.stringify([person]));
    expect(removeHand(line([person, lamps, jobs]), [{ item: 1, id: null, type: 'BreadcrumbList' }], base)!.schema!.custom).toBe(JSON.stringify([person, jobs]));
    expect(removeHand(line([jobs, person, lamps]), [{ item: 0, id: null, type: 'BreadcrumbList' }, { item: 2, id: null, type: 'BreadcrumbList' }], base)!.schema!.custom).toBe(JSON.stringify([person]));
    // Written over lines: the item's lines go, the rest stay as written.
    expect(removeHand({ schema: { custom: `[\n  ${trail},\n  ${faq}\n]` } }, [{ id: `${base}#faq`, type: 'FAQPage' }], base)!.schema!.custom).toBe(`[\n  ${trail}\n]`);
  });

  it('claims no match when nothing set here is compared with the page', () => {
    const hand = (type: string) => ({ ...EMPTY_SCHEMA, nodes: [{ id: null, type, origin: 'hand' as const, item: 0, at: 3 }] });
    // A trail's names are never looked for: nothing was compared.
    expect(nothingCompared({ custom: '{}' }, hand('BreadcrumbList'))).toBe(true);
    expect(nothingCompared({ custom: '{}' }, hand('FAQPage'))).toBe(false);
    expect(nothingCompared({ props: { name: { text: 'Lamp' } } }, null)).toBe(false);
    expect(nothingCompared({}, null)).toBe(true);
  });

  it('a change of kind keeps the details the new one has, and names the rest', () => {
    const product = ready({ target: target({ values: { schema: { type: 'Product', props: { name: t('Studio'), offers_price: t('120'), offers_priceCurrency: t('EUR'), billing: t('P1M'), sold_here: t('yes') } } } }) });
    const server = product.server!;
    expect(removed(server, product.edits.target, 'Article', 'en')).toEqual(['the price (€120)', 'the answer to “Bought on this page” (yes, from us)', 'the name (Studio)', 'the billing (every month)']);
    // An event's tickets keep the price.
    expect(removed(server, product.edits.target, 'Event', 'en')).toEqual(['the answer to “Bought on this page” (yes, from us)', 'the billing (every month)']);
    // A draft price that is not a number yet is said as typed, never "€NaN".
    const draft = ready({ target: target({ values: { schema: { type: 'Product', props: { offers_price: t('49,90'), offers_priceCurrency: t('EUR') } } } }) });
    expect(removed(draft.server!, draft.edits.target, 'Article', 'en')).toEqual(['the price (49,90)']);
    // An event's dates, as the dialog writes dates, by their nouns, in the form's order.
    const event = ready({ target: target({ values: { schema: { type: 'Event', props: { endDate: t('2027-05-11'), startDate: t('2027-05-12T18:00'), location_name: t('Hall') } } } }) });
    expect(removed(event.server!, event.edits.target, 'Article', 'en')).toEqual(['the start (12 May 2027, 18:00)', 'the venue (Hall)', 'the end (11 May 2027)']);
    // Times as their boxes read them, never as raw minutes.
    const recipe = ready({ target: target({ values: { schema: { type: 'Recipe', props: { prepTime: t('90'), cookTime: t('30') } } } }) });
    expect(removed(recipe.server!, recipe.edits.target, 'Article', 'en')).toEqual(['the prep time (1 h 30 min)', 'the cook time (30 min)']);
    // Someone else is said once, by their name; an option's own aside never
    // nests its parentheses.
    const organizer = ready({ target: target({ values: { schema: { type: 'Event', props: { organizer: t(''), organizer_name: t('Hall Ltd'), organizer_url: t('https://hall.example.org/') } } } }) });
    expect(removed(organizer.server!, organizer.edits.target, 'Recipe', 'en')).toEqual(['the organizer (Hall Ltd)', 'the website (https://hall.example.org/)']);
    const venue = ready({ target: target({ values: { schema: { type: 'LocalBusiness', props: { placeKind: t('EventVenue') } } } }) });
    expect(removed(venue.server!, venue.edits.target, 'Article', 'en')).toEqual(['the kind of place (a venue, not a business)']);
    // Plans for a service keep the name, the price, the currency and the billing.
    expect(withKind(server, product.edits.target, 'Service').schema).toEqual({
      type: 'Service',
      props: { name: t('Studio'), offers_price: t('120'), offers_priceCurrency: t('EUR'), billing: t('P1M') },
    });
    // A value the server refused is not carried into the new kind.
    expect(withKind(server, product.edits.target, 'Service', { 'schema.props.name': 'Use at most 255 characters.' }).schema?.props).not.toHaveProperty('name');
    // Added details stay; an added type list that no longer keeps the main
    // thing's type goes, said in the confirm (the server reads it the same).
    const extended = ready({ target: target({ values: { schema: { type: 'Product', extend: { '#primary': '{\n  "@type": ["Product", "IndividualProduct"],\n  "color": "Oak"\n}' } } } }) });
    expect(withKind(extended.server!, extended.edits.target, 'Event').schema?.extend).toEqual({ '#primary': '{\n  "color": "Oak"\n}' });
    expect(removed(extended.server!, extended.edits.target, 'Event', 'en')).toEqual(['the added types (Product, IndividualProduct)']);
    expect(removed(extended.server!, extended.edits.target, 'Product', 'en')).toEqual([]);
    // A group is said once, as its box reads it; opening hours and a
    // country in words.
    const place = ready({
      target: target({
        values: {
          schema: {
            type: 'LocalBusiness',
            props: { address_streetAddress: t('Rantakatu 1'), address_addressLocality: t('Helsinki'), address_addressCountry: t('FI'), openingHoursSpecification: t('Mo-Fr 09:00-17:00') },
          },
        },
      }),
    });
    expect(removed(place.server!, place.edits.target, 'Article', 'en')).toEqual(['the address (Rantakatu 1, Helsinki, Finland)', 'the opening hours (Mon–Fri 09:00–17:00)']);
  });

  it('opens the sheet of a group shown as a box on a jump to one of its parts', () => {
    expect(sheetOf(REGISTRY, 'Event', 'location_address_addressCountry', 'page')).toEqual({ group: 'location', focus: 'location_address_addressCountry' });
    // The venue's address as a whole: its first part.
    expect(sheetOf(REGISTRY, 'Event', 'location_address', 'page')).toEqual({ group: 'location', focus: 'location_address_streetAddress' });
    expect(sheetOf(REGISTRY, 'Event', 'location', 'page')).toEqual({ group: 'location' });
    // Shown in place: no sheet.
    expect(sheetOf(REGISTRY, 'Event', 'organizer_name', 'page')).toBeNull();
    expect(sheetOf(REGISTRY, 'LocalBusiness', 'geo_latitude', 'page')).toBeNull();
    expect(sheetOf(REGISTRY, 'Event', 'startDate', 'page')).toBeNull();
  });

  it('says what a change of kind removes, one value or several', () => {
    expect(changeKindText('an event', ['the price (€2,500)', 'the availability (in stock)'])).toBe(
      'Changing to an event removes the price (€2,500) and the availability (in stock) you set. Undo brings them back.',
    );
    expect(changeKindText('an article', ['the start (12 May 2027, 18:00)', 'the end (13 May 2027)', 'the venue (The New Mill)'])).toBe(
      'Changing to an article removes the start (12 May 2027, 18:00), the end (13 May 2027) and the venue (The New Mill) you set. Undo brings them back.',
    );
    expect(changeKindText('an event', ['the price (€89)'])).toBe('Changing to an event removes the price (€89) you set. Undo brings it back.');
    expect(changeKindText('a web page', [])).toBe('Change this page to a web page.');
    // The AI tray says the same before a proposed kind is used.
    expect(proposalLossText(['the price (€89)', 'the billing (every month)'])).toBe('Using this removes the price (€89) and the billing (every month) you set.');
  });

  it('leaves out a hand-added item, giving it an id first', () => {
    const faq = { '@type': 'FAQPage', name: 'Questions' };
    const base = 'https://example.com/plans';
    const left = leaveOut({ schema: { custom: JSON.stringify([faq, { '@type': 'FAQPage', '@id': '#faqpage' }]) } }, { item: 0, id: null, type: 'FAQPage' }, base)!;
    expect(left).toMatchObject({ id: '#faqpage-2', given: true });
    expect(JSON.parse(left.values.schema!.custom!)[0]).toEqual({ '@id': '#faqpage-2', ...faq });
    expect(left.values.schema!.skip).toEqual(['#faqpage-2']);
    // With an id: listed as written, the JSON-LD unchanged.
    const custom = JSON.stringify({ '@type': 'FAQPage', '@id': '#faq' });
    expect(leaveOut({ schema: { custom } }, { item: 0, id: `${base}#faq`, type: 'FAQPage' }, base)).toEqual({ values: { schema: { custom, skip: ['#faq'] } }, id: '#faq', given: false });
    expect(leaveOut({ schema: { custom: 'not json' } }, { item: 0, id: null, type: 'FAQPage' }, base)).toBeNull();
    // An unsent edit moved the items: the one the report named is found by
    // its id, and one without an id is never mistaken for another.
    const moved = JSON.stringify([{ '@type': 'Product', '@id': '#p' }, { '@type': 'FAQPage', '@id': '#faq' }]);
    expect(leaveOut({ schema: { custom: moved } }, { item: 0, id: `${base}#faq`, type: 'FAQPage' }, base)?.id).toBe('#faq');
    expect(leaveOut({ schema: { custom: JSON.stringify([{ '@type': 'Product' }, faq]) } }, { item: 0, id: null, type: 'FAQPage' }, base)).toBeNull();
    expect(leaveOut({ schema: { custom: moved } }, { item: 0, id: `${base}#gone`, type: 'FAQPage' }, base)).toBeNull();
  });
});

// What the components lean on.

describe('what previews and rows say', () => {
  britishDates();

  it('an address reads as a breadcrumb', () => {
    expect(breadcrumb('https://www.example.com/blog/hello%20world')).toEqual(['www.example.com', 'blog', 'hello world']);
    expect(breadcrumb('https://www.example.com/')).toEqual(['www.example.com']);
    // The page's breadcrumb trail, the home page as the host; a crumb named
    // "a › b" stays one part.
    expect(breadcrumb('https://www.example.com/shop/lamps/oak', ['Home', 'Shop', 'Lamps › Desk'], true)).toEqual(['www.example.com', 'Shop', 'Lamps › Desk']);
    // A trail that does not start at the home page keeps its first crumb.
    expect(breadcrumb('https://www.example.com/shop/lamps/oak', ['Catalog', 'Lamps'])).toEqual(['www.example.com', 'Catalog', 'Lamps']);
    expect(breadcrumb('not an address')).toEqual(['not an address']);
    expect(breadcrumb('')).toEqual([]);
  });

  it('a date reads in words, at the time as written', () => {
    expect(dateText('2026-03-02T09:00:00+02:00')).toBe('2 March 2026, 09:00');
    expect(dateText('2027-03-04')).toBe('4 March 2027');
    expect(dateText('soon')).toBe('soon');
  });

  it('a type label takes "a" or "an"', () => {
    expect(article('Event')).toBe('an');
    expect(article('Product')).toBe('a');
  });

  const image = {
    url: 'https://cms.example.com/hero.jpg',
    width: 1200,
    height: 630,
    alt: '',
    bytes: 1,
    mime: 'image/jpeg',
    name: 'Hero',
    thumb: '/hero-thumb.jpg',
  };
  const hero = {
    source: { sourceType: 'entity-field', expression: 'ℹ︎␜entity:node:article␝field_hero␞␟{src↝entity␜␜entity:file␝uri␞␟value,alt↠alt,width↠width,height↠height}' },
    label: 'Hero image',
    path: ['Hero image'],
    field: 'field_hero',
    hop: false,
    kinds: ['image'],
    status: 'ok',
    value: '',
    image: { ...image, name: 'Field hero' },
  } satisfies SourceRow;
  const withImage = (over: Partial<StatePayload> = {}) =>
    ready({
      facts: {
        ...payload().facts,
        image: { label: 'Image', kind: 'image', value: '', image },
      } as Record<Fact, StatePayload['facts'][Fact]>,
      sources: [hero],
      target: target({ scope: 'template', label: 'Product' }),
      ...over,
    });
  const shown = (state: State, picked = {}) => socialImage(state, view(state, picked)!);

  it('the social image names where it comes from', () => {
    expect(shown(withImage())).toEqual({ image, from: 'Image' });
    expect(
      shown(run(withImage(), edit('social.image', { source: hero.source }))),
    ).toMatchObject({ image: { name: 'Field hero' }, from: 'Hero image' });
    expect(shown(ready())).toEqual({ image: null, from: 'Card' });
    expect(
      shown(
        ready({
          site: {
            ...SITE,
            identity: { ...SITE.identity, default_image: 'uuid-site', share_fallback: 'image' },
          },
          media: {
            'uuid-site': { name: 'Card', thumb: '/c.jpg', width: 1, height: 1, bytes: 1 },
          },
        }),
      ),
    ).toMatchObject({ image: { name: 'Card' }, from: 'Site default image' });
  });

  it('the image field says where the image comes from at each step of the chain', () => {
    const site = { 'uuid-site': { name: 'Studio', thumb: '/s.jpg', width: 1200, height: 630, bytes: 1 } };
    const choosing = (share_fallback: 'card' | 'image' | 'none', over: Partial<StatePayload> = {}) =>
      ready({ site: { ...SITE, identity: { ...SITE.identity, default_image: 'uuid-site', share_fallback } }, media: site, ...over });
    const line = (state: State) => imageSource(shown(state).from);
    // The page's own image, then its first component image (the server's word).
    expect(line(withImage({ target: target() }))).toBe('From the Image field');
    const component = { ...image, name: 'Hero block', source: 'component' as const };
    expect(line(ready({ resolved: { head: { title: '', meta: [], link: [], script: [] }, image: component, schema: EMPTY_SCHEMA, share: { made: 'cover', url: '/p' } } }))).toBe(
      "From the page's first image",
    );
    // A found image the server passed over (too small): what is shared
    // instead, and the image passed over to say why.
    const head = { title: '', meta: [], link: [], script: [] };
    const passed = shown(withImage({ target: target(), resolved: { head, image: null, schema: EMPTY_SCHEMA, share: { made: 'card', url: '/c' } } }));
    expect(passed).toMatchObject({ image: null, from: 'Card', passed: image });
    expect(imageNote({ passed: { ...image, width: 500, height: 300 } })).toBe(`The Image field's image is too small to share (${dimensions(500, 300)})`);
    expect(imageNote({ passed: image }, 'Poster')).toBe("Links can't show the Poster field's image");
    // The page's Image field holds one visitors can't see (unpublished, or
    // not a public file): what is shared instead, and why.
    const unpublished = ready({
      target: target(),
      facts: { ...payload().facts, image: { label: 'Image', kind: 'image', value: '', image: null, hidden: true } } as Record<Fact, StatePayload['facts'][Fact]>,
    });
    const hidden = shown(unpublished);
    expect(hidden).toEqual({ image: null, from: 'Card', hidden: true });
    expect(imageSource(hidden.from)).toBe('Made from the title');
    expect(imageNote(hidden)).toBe("The Image field's image can't be shown publicly");
    expect(imageNote({ ...hidden, unshown: true })).toBe("The chosen image can't be shown publicly");
    // Chosen, public, but over 24 megapixels: too large, never "not public".
    expect(imageNote({ unshown: true, chosen: { ...image, width: 9000, height: 9000 } })).toBe('The chosen image is too large to share (over 24 megapixels)');
    expect(imageNote({ unshown: true, chosen: { ...image, width: 4000, height: 3000 } })).toBe("The chosen image can't be shown publicly");
    expect(imageNote(shown(ready()))).toBeUndefined();
    // Then the site's choice for pages without an image.
    expect(line(choosing('card'))).toBe('Made from the title');
    expect(line(choosing('image'))).toBe("The site's image");
    expect(line(choosing('none'))).toBe('No image');
    // A card that can't be made: the site's image, else none.
    const unmade = { share: { missing: 'fonts' as const, theme_logo: null, svg: false, site_alt: '', host: null } };
    expect(line(choosing('card', unmade))).toBe("The site's image");
    expect(line(ready(unmade))).toBe('No image');
    // A type says what its items without one share.
    const event = ready({ target: target({ scope: 'template', label: 'Event' }) });
    expect(withoutImage(event, 'Event')).toBe('Each event without one shares a card made from its title.');
    expect(withoutImage(choosing('image'), 'Event')).toBe("Each event without one shares the site's image.");
    expect(withoutImage(choosing('none'), 'Event')).toBe('Each event without one shares no image.');
    // No plural to guess.
    expect(withoutImage(event, 'Company')).toBe('Each company without one shares a card made from its title.');
    // With a field its row already names: only what an item without it shares.
    expect(withoutImage(event, 'Event', true)).toBe('An event without one shares a card made from its title.');
    expect(withoutImage(event, 'Recipe', true)).toBe('A recipe without one shares a card made from its title.');
  });

  it('a template says what the previewed item shares when its image is passed over', () => {
    const head = { title: '', meta: [], link: [], script: [] };
    const card = { head, image: null, schema: EMPTY_SCHEMA, share: { made: 'card' as const, url: '/c' } };
    const small = { ...image, width: 500, height: 300, name: 'A small test image' };
    // By default, from the Image fact (the field the server names).
    const byDefault = shown(
      withImage({
        facts: { ...payload().facts, image: { label: 'Image', kind: 'image', value: '', image: small, via: 'Image' } } as Record<Fact, StatePayload['facts'][Fact]>,
        target: target({ scope: 'template', label: 'Article' }),
        resolved: card,
      }),
    );
    expect(byDefault).toMatchObject({ image: null, from: 'Card', passed: small });
    expect(passedNote(byDefault.passed!, 'Image', 'Article', byDefault.from)).toBe(
      `This article's Image is too small to share (${dimensions(500, 300)}), so it shares a card made from its title.`,
    );
    // Linked to a field, stored: that field, by its label.
    const linked = shown(
      withImage({
        sources: [{ ...hero, image: small }],
        target: target({ scope: 'template', label: 'Article', values: { social: { image: { source: hero.source } } } }),
        resolved: card,
      }),
    );
    expect(linked).toMatchObject({ from: 'Card', passed: small, field: 'Hero image' });
    expect(passedNote(linked.passed!, linked.field!, 'Article', linked.from)).toBe(
      `This article's Hero image is too small to share (${dimensions(500, 300)}), so it shares a card made from its title.`,
    );
    // The server shares it: nothing passed over.
    const sharedHero = { ...card, image: { ...image, name: 'Field hero', source: 'entity' as const }, share: { made: 'cover' as const, url: '/p' } };
    expect(
      shown(withImage({ target: target({ scope: 'template', label: 'Article', values: { social: { image: { source: hero.source } } } }), resolved: sharedHero })),
    ).toEqual({ image: { ...image, name: 'Field hero' }, from: 'Hero image' });
    // What it shares instead, and why, in each case.
    expect(passedNote({ ...image, width: 9000, height: 9000 }, 'Poster', 'Event', "Site default image")).toBe(
      "This event's Poster is too large to share (over 24 megapixels), so it shares the site's image.",
    );
    expect(passedNote({ ...image, width: 0, height: 0 }, 'Poster', 'Event', 'No image')).toBe("This event's Poster can't be shared, so it shares no image.");
  });

  it("a page still named for a new page says its title comes from its first heading", () => {
    const facts = payload().facts;
    expect(pageTitleSource(facts)).toBe('From the page title');
    const untitled = ready({ facts: { ...facts, title: { ...facts.title!, value: 'Help teams', placeholder: 'Untitled page' } } });
    expect(pageTitleSource(view(untitled)!.facts)).toBe("From the page's first heading");
    // Without a heading the title is the placeholder itself: the page title.
    const bare = ready({ facts: { ...facts, title: { ...facts.title!, value: 'Untitled page', placeholder: 'Untitled page' } } });
    expect(pageTitleSource(view(bare)!.facts)).toBe('From the page title');
  });

  it('the link preview shows the image the server makes for the draft', () => {
    const resolved = (share: Resolved['share']): Resolved => ({
      head: { title: '', meta: [], link: [], script: [] },
      image: null,
      schema: EMPTY_SCHEMA,
      share,
    });
    const card = { made: 'card' as const, url: '/canvas-metatag/api/share-preview?entity_type=canvas_page&id=8&langcode=en&v=1' };
    const state = ready({ resolved: resolved(card) });
    expect(sharedImage(state, view(state)!)).toEqual({ src: card.url, width: 1200, height: 630 });
    // Typing a title keeps the last card until the server has the change.
    const typing = run(state, edit('social.title', t('New title')));
    expect(sharedImage(typing, view(typing)!)).toEqual({ src: card.url, width: 1200, height: 630 });
    // A chosen image shows at once; the server's version follows.
    const picked = { name: 'New', thumb: '/n.jpg', url: '/n.jpg', width: 800, height: 400 };
    const choosing = run(state, edit('social.image', { media: 'uuid-new' }));
    expect(sharedImage(choosing, view(choosing, { 'uuid-new': picked })!)).toEqual({ src: '/n.jpg', width: 800, height: 400 });
    // An original file is shown at its own size; no image, nothing.
    const original = ready({ resolved: { ...resolved({ made: 'original', url: '/logo.png' }), image: { ...image, width: 400, height: 400 } } });
    expect(sharedImage(original, view(original)!)).toEqual({ src: '/logo.png', width: 400, height: 400 });
    const none = ready({ resolved: resolved(null) });
    expect(sharedImage(none, view(none)!)).toBeNull();
    // A published page with a draft that shares no image: nothing either.
    const drafted = ready({ resolved: { ...resolved(null), share_changed: true } });
    expect(sharedImage(drafted, view(drafted)!)).toBeNull();
  });

  it("a page's own text describes it while no description is typed", () => {
    const state = run(
      ready({
        facts: { ...payload().facts, description: { label: 'Description', kind: 'text', value: 'Our studio makes things.', derived: true } },
      }),
      { type: 'live', live: { title: 'Pricing', description: '' } },
    );
    expect(view(state)!.texts.description).toBe('Our studio makes things.');
    const typed = run(state, { type: 'live', live: { title: 'Pricing', description: 'Typed.' } });
    expect(view(typed)!.texts.description).toBe('Typed.');
    // Typed: measured as the editor's (Checks, the field).
    expect(view(state)!.facts.description?.derived).toBe(true);
    expect(view(typed)!.facts.description?.derived).toBeUndefined();
  });

  it('a linked image that gives nothing says so, and what is used instead', () => {
    const hidden = run(
      withImage({ sources: [{ ...hero, status: 'hidden', image: null }] }),
      edit('social.image', { source: hero.source }),
    );
    expect(shown(hidden)).toEqual({ image, from: 'Image', state: 'hidden' });
    const gone = run(withImage({ sources: [] }), edit('social.image', { source: hero.source }));
    expect(shown(gone)).toEqual({ image, from: 'Image', state: 'broken' });
  });

  it('an image chosen here shows before the server knows it', () => {
    const state = run(withImage(), edit('social.image', { media: 'uuid-new' }));
    const picked = { name: 'New', thumb: '/n.jpg', width: 800, height: 400 };
    expect(shown(state, { 'uuid-new': picked })).toEqual({
      image: picked,
      from: 'Chosen here',
    });
    // Once the write is confirmed the server's own facts take over.
    const resolved = {
      head: { title: '', meta: [], link: [], script: [] },
      image: { ...image, name: 'New', source: 'override' as const },
      schema: EMPTY_SCHEMA,
    };
    const confirmed = reducer(state, {
      type: 'confirmed',
      payload: payload({
        target: target({ values: { social: { image: { media: 'uuid-new' } } } }),
        resolved,
      }),
      sent: canon(state.edits.target),
    });
    expect(
      shown(confirmed, { 'uuid-new': picked }).image,
    ).toBe(resolved.image);
  });

  it('an image inherited from the default-language version says so', () => {
    const state = ready({
      langcode: 'fi',
      languages: { en: 'English', fi: 'Finnish' },
      target: target({ from_default: { social: { image: { media: 'uuid-en' } } } }),
    });
    expect(shown(state).from).toBe('From the English version');
  });

  it('Site › Sharing saves the colour and what pages without an image share, with the identity', () => {
    const state = run(
      ready(),
      edit('identity.colour', '#FF6B00', 'site'),
      edit('identity.default_image', 'uuid-site', 'site'),
      edit('identity.share_fallback', 'image', 'site'),
    );
    // The body putSite() sends.
    expect(state.edits.site.identity).toEqual({ ...SITE.identity, colour: '#FF6B00', default_image: 'uuid-site', share_fallback: 'image' });
    expect(state.siteDirty).toBe(true);
    // A refused choice goes once its image is chosen.
    const refused = run(ready(), edit('identity.share_fallback', 'image', 'site'), {
      type: 'errors',
      scope: 'site',
      fields: { 'identity.share_fallback': 'Choose the image to use.' },
    });
    expect(run(refused, edit('identity.default_image', 'uuid-site', 'site')).errors.site).toEqual({});
    // The Logo row's note: add one; else why shared images show the
    // initial, the SVG first (a smaller SVG would not help).
    const logo = { own: true, theme: false, svg: false, size: { width: 512, height: 512 } };
    expect(logoNote({ ...logo, own: false })).toBe('Add your logo. It goes on shared images and your site icon.');
    expect(logoNote({ ...logo, own: false, theme: true })).toBeUndefined();
    // A person's structured data never takes the theme's logo.
    expect(logoNote({ ...logo, own: false, theme: true, person: true })).toBe("Your theme's logo signs shared images only. Choose an image to show you in structured data.");
    expect(logoNote(logo)).toBeUndefined();
    expect(logoNote({ ...logo, size: { width: 5000, height: 200 } })).toBe(
      'Shared images show your initial because your logo is over 4096 pixels. Choose a smaller version.',
    );
    expect(logoNote({ ...logo, svg: true })).toBe('Shared images show your initial because your logo is an SVG. Choose a PNG version.');
    expect(logoNote({ ...logo, svg: true, size: { width: 5000, height: 200 } })).toMatch(/is an SVG\./);
    // The page sample's title: the page's at page scope; elsewhere, and in
    // the colour's sheet (even on a page whose title can't be drawn), a
    // short typical one.
    expect(sampleTitle('page', 'Our story')).toBe('Our story');
    expect(sampleTitle('template', 'Midsummer')).toBe('About us');
    // A home page the site's name titles: another page's sample.
    expect(sampleTitle('page', 'Home', false, true)).toBe('About us');
    expect(sampleTitle(undefined, undefined)).toBe('About us');
    expect(sampleTitle('page', '湖畔の夏至コンサート', true)).toBe('About us');
    expect(sampleTitle('page', '')).toBe('About us');
    // A chosen image is shared whole from 200 × 200 up; skipped over 24 MP.
    expect(shareWarning({ width: 400, height: 400 })).toBe('');
    expect(shareWarning({ width: 500, height: 300 })).toBe('');
    expect(shareWarning({ width: 1200, height: 150 })).toBe('Too small');
    // A size Drupal doesn't know (a BMP is 0 × 0) is no size warning.
    expect(shareWarning({ width: 0, height: 0 })).toBe('');
    expect(shareWarning({ width: 9000, height: 9000 })).toBe('Too large');
    // The home page is a sample only when the module makes its head.
    expect(shareSamples(true)).toEqual(['home', 'page']);
    expect(shareSamples(false)).toEqual(['page']);
    // The colour in words: never a code outside its sheet.
    expect(colourWords('', null)).toBe('Neutral');
    expect(colourWords('', { image: null, picked: true })).toBe('Picked from your logo');
    expect(colourWords('#FF6B00', { image: null, picked: true })).toBe('Your colour');
    expect(contrastText({ image: null, colour: '#ED741D', text: '#111318', contrast: 5.62 })).toBe(
      'Dark text on #ED741D reads at 5.6:1.',
    );
    // The user's own colour, shaded: said as theirs.
    expect(contrastText({ image: null, colour: '#ED741D', text: '#111318', contrast: 5.62 }, '#ff6b00')).toBe(
      'Your #FF6B00 is shaded to #ED741D so dark text reaches 5.6:1.',
    );
    expect(contrastText({ image: null, colour: '#ED741D', text: '#111318', contrast: 5.62 }, '#ED741D')).toMatch(/^Dark text on #ED741D/);
  });

  it('Site "Becomes" uses the working copy of the name and the separator', () => {
    const state = run(
      ready(),
      edit('identity.separator', '·', 'site'),
      edit('identity.name', 'Example Co', 'site'),
    );
    expect(siteTexts(state, view(state)!).title).toBe('Pricing · Example Co');
  });

  it('a reset that takes several values keeps one undo, on its field', () => {
    const state = run(
      ready(),
      edit('schema.type', 'Event'),
      edit('schema.props.name', t('Launch')),
    );
    const reset = reducer(state, {
      type: 'apply',
      scope: 'target',
      values: {},
      undo: 'Reset',
      path: 'schema.type',
    });
    expect(reset.edits.target).toEqual({});
    expect(reset.undo).toMatchObject({ text: 'Reset', path: 'schema.type' });
    expect(reducer(reset, { type: 'undo' }).edits.target).toEqual(
      state.edits.target,
    );
  });

  it('a chosen image the server cannot show says so, and shows what is used', () => {
    // Stored and confirmed, but the output falls back to the page image.
    const resolved = {
      head: { title: '', meta: [], link: [], script: [] },
      image: { ...image, source: 'entity' as const },
      schema: EMPTY_SCHEMA,
    };
    const state = withImage({
      target: target({ values: { social: { image: { media: 'uuid-private' } } } }),
      media: {},
      resolved,
    });
    expect(shown(state)).toEqual({ image: resolved.image, from: 'Image', unshown: true });
    // On a site that makes cards, the card it shares instead.
    const carded = withImage({
      target: target({ values: { social: { image: { media: 'uuid-private' } } } }),
      media: {},
      resolved: { ...resolved, image: null, share: { made: 'card' as const, url: '/preview' } },
    });
    expect(shown(carded)).toEqual({ image: null, from: 'Card', unshown: true });
    expect(imageSource(shown(carded).from)).toBe('Made from the title');
    // Nothing shared at all: no image.
    const none = withImage({
      target: target({ values: { social: { image: { media: 'uuid-private' } } } }),
      media: {},
      resolved: { ...resolved, image: null, share: null },
    });
    expect(shown(none)).toEqual({ image: null, from: 'No image', unshown: true });
  });

  it('Site "Becomes" trims the separator, as the server stores it', () => {
    const state = run(
      ready(),
      edit('identity.separator', ' / ', 'site'),
      edit('identity.name', '', 'site'),
    );
    expect(siteTexts(state, view(state)!).title).toBe('Pricing / Example');
  });
});

describe('fixes from the reviews', () => {
  it('a translation stores the details of its inherited type without a type', () => {
    const state = run(
      ready({
        langcode: 'fi',
        languages: { en: 'English', fi: 'Finnish' },
        target: target({ from_default: { schema: { type: 'Product' } } }),
      }),
      edit('schema.props.name', t('Widget')),
    );
    expect(inherited(state.server!, 'target', 'schema.type')).toBe('Product');
    expect(view(state)!.effective.schema).toEqual({
      type: 'Product',
      props: { name: t('Widget') },
    });
    // What is sent: the server cleans it against the inherited type.
    expect(draftPayload(state.edits.target, {}, [])).toEqual({
      schema: { props: { name: t('Widget') } },
    });
  });

  it('a repeated refusal says nothing else was saved', () => {
    const refused = run(
      ready(),
      edit('title', '{nope}'),
      edit('description', 'New'),
      { type: 'errors', scope: 'target', fields: { title: 'Not known.' } },
    );
    const idle = run(refused, {
      type: 'save',
      scope: 'target',
      save: { phase: 'idle' },
    });
    expect(footer(idle).text).toBe('1 field needs attention · other changes saved');
    const failed = run(refused, {
      type: 'save',
      scope: 'target',
      save: { phase: 'error', message: MESSAGES.unstored },
    });
    expect(footer(failed)).toEqual({
      dot: 'error',
      text: '1 field needs attention · other changes not saved',
      actions: ['goto'],
    });
  });

  it("the hidden strip follows the working copy, not the last saved output", () => {
    const resolved = {
      head: {
        title: '',
        meta: [{ name: 'robots', content: 'noindex' }],
        link: [],
        script: [],
      },
      image: null,
      schema: EMPTY_SCHEMA,
    };
    const hidden = ready({
      target: target({ values: { robots: { noindex: true } } }),
      resolved,
    });
    expect(view(hidden)!.hidden).toBe(true);
    // Undo in the strip: shown at once, before the write comes back.
    const shown = run(hidden, edit('robots.noindex', false));
    expect(view(shown)!.hidden).toBe(false);
    expect(strips(shown, view(shown), false)).toEqual([]);
  });
});

describe('aiOffText()', () => {
  it('says why AI suggestions are off, for each reason, and where to look', () => {
    const where =
      ' Site administrators can see how to fix it in the status report.';
    expect(aiOffText('no_provider')).toBe(
      `AI suggestions are off: no AI provider is set up.${where}`,
    );
    expect(aiOffText('not_usable')).toBe(
      `AI suggestions are off: the AI provider isn't ready to use.${where}`,
    );
    // The status report's words for the same state.
    expect(aiOffText('no_prompt')).toBe(
      `AI suggestions are off: a suggestion prompt is empty or missing.${where}`,
    );
    // A capabilities alter hook may leave the reason out.
    expect(aiOffText(null)).toBe(
      `AI suggestions are off: no AI provider is set up.${where}`,
    );
  });
});

describe('aiError()', () => {
  it('names the next step for a guardrail stop by whether Refine text was sent', () => {
    expect(aiError('blocked', true)).toEqual({
      text: "The site's AI rules stopped this request. Try different wording in Refine, or ask a site administrator.",
      retry: true,
    });
    // Set off by the page text, or in the structured data tray: asking
    // again is refused again.
    expect(aiError('blocked')).toEqual({
      text: "The site's AI rules stopped this request. Ask a site administrator.",
      retry: false,
    });
  });

  it('offers to try again only where that can help', () => {
    expect(aiError('rate_limited', true)).toEqual({
      text: 'The AI service is busy. Wait a minute, then try again.',
      retry: true,
    });
    expect(aiError('invalid_response')).toEqual({
      text: "The AI answer couldn't be used.",
      retry: true,
    });
    for (const code of ['provider_error', 'network', 'bad_request', null]) {
      expect(aiError(code)).toEqual({
        text: "The AI service didn't answer.",
        retry: true,
      });
    }
    expect(aiError('ai_not_configured')).toEqual({
      text: "AI suggestions aren't set up on this site yet.",
      retry: false,
    });
    expect(aiError('quota_exceeded', true)).toEqual({
      text: "The site's AI allowance is used up. Ask a site administrator.",
      retry: false,
    });
    // A 403 from Drupal's access check, after a fresh token was tried.
    expect(aiError('forbidden')).toEqual({
      text: 'Your session or permissions changed. Reload the editor and try again.',
      retry: false,
    });
  });
});

describe('largeCardNeeds()', () => {
  it('needs 600 px of width and 157 of height, as the head\'s card hint', () => {
    expect(
      [
        [400, 400],
        [600, 315],
        [1200, 630],
        [1200, 150],
        [599, 630],
        [600, 157],
      ].map(([width, height]) => largeCardNeeds(width, height)),
    ).toEqual([
      'at least 600 px wide',
      '',
      '',
      'at least 157 px tall',
      'at least 600 px wide',
      '',
    ]);
  });

  it('says why a card is small, from the same numbers', () => {
    expect(
      [null, { width: 400, height: 400 }, { width: 1200, height: 150 }, { width: 600, height: 157 }].map(
        smallCard,
      ),
    ).toEqual([
      'Small card: no image',
      'Small card: image under 600 px wide',
      'Small card: image under 157 px tall',
      '',
    ]);
  });
});

describe('fileSize()', () => {
  it('counts as the 5 MB rule does, in one unit base everywhere', () => {
    expect(
      [10665459, 5 * 1048576, 1048575, 1048576 - 600, 2048, 100].map(fileSize),
    ).toEqual(['10.2 MB', '5 MB', '1 MB', '1023 KB', '2 KB', '1 KB']);
    // The image field says what the weight row says.
    expect(imageSize({ width: 1200, height: 630, bytes: 10665459 })).toBe(
      '1200\u00a0×\u00a0630 · 10.2 MB',
    );
    expect(imageSize({ width: 1200, height: 630 })).toBe('1200\u00a0×\u00a0630');
    // Never "0 × 0": a size Drupal doesn't know says so.
    expect(imageSize({ width: 0, height: 0, bytes: 2306102 })).toBe('Size unknown · 2.2 MB');
  });
});

describe('holdsStore()', () => {
  it('holds the store state that came with a load, never a language mismatch', () => {
    expect(holdsStore('ready', 'store', true, false)).toBe(true);
    // A mismatch is known at load: shown at once.
    expect(holdsStore('ready', 'store', true, true)).toBe(false);
    // One reached later, on a save, shows at once.
    expect(holdsStore('ready', 'store', false, false)).toBe(false);
    expect(holdsStore('ready', 'no', true, false)).toBe(false);
    expect(holdsStore('loading', 'store', true, false)).toBe(false);
  });

  it('a store state is fresh from a load until another state is seen', () => {
    let fresh = freshStore(false, 'loading', 'no');
    expect(fresh).toBe(true);
    fresh = freshStore(fresh, 'ready', 'store');
    expect(fresh).toBe(true);
    fresh = freshStore(fresh, 'ready', 'no');
    expect(fresh).toBe(false);
    // The same state later, on a save, is not fresh.
    expect(freshStore(fresh, 'ready', 'store')).toBe(false);
    expect(freshStore(fresh, 'refreshing', 'store')).toBe(true);
  });
});

describe('nowEditing()', () => {
  const template = target({
    scope: 'template',
    entity_type: 'content_template',
    id: 'node.event.full',
    label: 'Event',
    auto_save_key: 'content_template:node.event.full:en',
  });

  it('is quiet when only the previewed node changes', () => {
    expect(nowEditing(template, { ...template, values: { title: t('x') } })).toBeUndefined();
  });

  it('names another page, also under the same title, and another language', () => {
    const pricing = target();
    expect(nowEditing(pricing, target({ id: '9', auto_save_key: 'canvas_page:9:en' }))).toBe(
      'Now editing Pricing',
    );
    expect(nowEditing(pricing, target({ auto_save_key: 'canvas_page:8:fi' }))).toBe('Now editing Pricing');
    expect(nowEditing(pricing, template)).toBe('Now editing Every Event');
    expect(nowEditing(pricing, null)).toBeUndefined();
  });
});

describe('counted()', () => {
  it('counts what is typed while the server refuses it', () => {
    const long = 'a'.repeat(3000);
    expect(counted({ text: long }, true, 'Example | Plans')).toBe(long);
    expect(counted({ text: 'Pumps' }, false, 'Pumps | Example')).toBe('Pumps | Example');
    expect(counted({ fact: 'title' }, true, 'Home | Example')).toBe('Home | Example');
  });
});

describe('descriptionSource() (seo-checks "The site\'s description on the home page")', () => {
  it("names the site's description, the page's text, or nothing for a typed one", () => {
    expect(descriptionSource({ derived: true, site: true })).toBe("From the site's description");
    expect(descriptionSource({ derived: true })).toBe("From the page's text");
    expect(descriptionSource({})).toBeUndefined();
    expect(descriptionSource(undefined)).toBeUndefined();
  });
});

describe('clip()', () => {
  it('keeps a short text, cuts a long one after whole characters', () => {
    expect(clip('Oak', 3)).toBe('Oak');
    expect(clip('Oak lamp', 3)).toBe('Oak…');
    // A family emoji and a flag are one character each.
    expect(clip('👨‍👩‍👧🇫🇮 lamp', 2)).toBe('👨‍👩‍👧🇫🇮…');
    expect(Array.from(clip('a'.repeat(6000), 150))).toHaveLength(151);
  });
});

describe('the home page (front-page)', () => {
  const home = (over: Partial<NonNullable<StatePayload['home']>> = {}): NonNullable<StatePayload['home']> => ({
    pages: { en: { entity_type: 'canvas_page', id: '5', label: 'Home', owned: true, template: null, type: null } },
    alias: null,
    permanent: '/page/5',
    at_root: true,
    missing: [],
    prefix: null,
    site_name: 'Example',
    names_differ: false,
    slogan: '',
    words: ['home'],
    ...over,
  });

  it('a vague name is a word of its language, or the site name', () => {
    const words = vagueFile as unknown as Record<string, string[]>;
    expect(vague('Home', words.en, ['Example'])).toBe(true);
    expect(vague('  home!', words.en, [])).toBe(true);
    expect(vague('Etusivu', words.fi, [])).toBe(true);
    expect(vague('Etusivu', words.en, [])).toBe(false);
    expect(vague('Start Up Labs', words.de, [])).toBe(false);
    expect(vague('EXAMPLE', words.de, ['Example'])).toBe(true);
    expect(vague('', [], [])).toBe(true);
  });

  it('captions say what the target is, becomes or stops being', () => {
    expect(homeCaption('current')).toBe('Home page');
    expect(homeCaption('staged')).toBe('Becomes the home page when you publish');
    expect(homeCaption('leaving')).toBe('Stops being the home page when you publish');
    expect(homeCaption(null)).toBeNull();
  });

  it('home page sentences are true for the setup', () => {
    expect(homeSentence(payload({ home: home() }))).toBe('Search engines read your site name and icon from this page.');
    // Verification codes only when some are set.
    const plain = payload({ home: home() });
    const coded = { ...plain, site: { ...plain.site, identity: { ...plain.site.identity, verification: [{ name: 'example-site-verification', code: 'abc' }] } } };
    expect(homeSentence(coded)).toBe('Search engines read your site name from this page, with its icon and verification codes.');
    const shop = payload({ origin: { url: 'https://www.example.com/shop', source: 'settings' }, home: home({ at_root: false }) });
    expect(homeSentence(shop)).toBe('Search engines read site names and icons from https://www.example.com/, which this site does not control.');
    expect(homeSentence({ ...shop, site: coded.site })).toBe(
      'Search engines read site names and icons from https://www.example.com/, which this site does not control. They read verification codes from this page.',
    );
    expect(homeSentence(shop)).not.toContain('your site name from this page');
    const frontend = payload({ headless: true, origin: { url: 'https://www.example.com', source: 'frontend' }, home: home() });
    expect(homeSentence(frontend)).toMatch(/^If your frontend serves this page at its home address, search engines read your site name/);
  });

  it('the search preview shows the home address, whatever the alias', () => {
    const fi = payload({
      langcode: 'fi',
      target: { ...target(), front: 'current', default_langcode: 'en' },
      facts: { ...payload().facts, url: { label: 'Page address', kind: 'address', value: 'https://www.example.com/fi' } },
    });
    expect(shownAddresses(fi, { facts: fi.facts, effective: {} }, '/koti').address).toBe('https://www.example.com/fi');
    const shop = payload({
      origin: { url: 'https://www.example.com/shop', source: 'settings' },
      target: { ...target(), front: 'current' },
      facts: { ...payload().facts, url: { label: 'Page address', kind: 'address', value: 'https://www.example.com/shop/' } },
    });
    expect(shownAddresses(shop, { facts: shop.facts, effective: {} }, '/home').address).toBe('https://www.example.com/shop/');
  });

  it('titles the owned home page by the site in the dialog, as the server does', () => {
    const server = payload({ target: { ...target(), front: 'current' }, home: home({ slogan: 'Plans for teams' }) });
    expect(homeTitle(server)).toEqual({ site: 'Example', site_name: 'Example', slogan: 'Plans for teams', names: [], words: ['home'] });
    expect(homeTitle(payload())).toBeNull();
    expect(homeTitle(payload({ target: { ...target(), front: 'staged' }, home: home() }))).toBeNull();
    // Until Canvas publishes, a page leaving the home page is titled as its
    // published head is: the field and the preview say the same.
    expect(homeTitle(payload({ target: { ...target(), front: 'leaving' }, home: home() }))).not.toBeNull();
    expect(leavingNameSentence('Home', null)).toBe('This page stops being the home page when you publish, and its name, “Home”, then titles it. Rename the page in Page data to say what it is.');
  });

  it('a suggested variant on a home page the site titles reads as the page will', () => {
    const state = ready({
      target: { ...target({ label: 'Home' }), front: 'current' },
      home: home({ slogan: 'Plans for teams' }),
      facts: { ...payload().facts, title: { label: 'Title', kind: 'text', value: 'Home' } },
    });
    const shown = view(state)!;
    expect(shown.texts).toMatchObject({ title: 'Example | Plans for teams', social_title: 'Example | Plans for teams' });
    // A description changes nothing about the title: the trial marks only it.
    const described = variantTexts(state.server!, shown, { description: 'Pumps for breweries.' });
    expect(described).toMatchObject({ title: shown.texts.title, social_title: shown.texts.social_title, description: 'Pumps for breweries.' });
    // A title variant: links show its main part, never the vague name.
    expect(variantTexts(state.server!, shown, { title: 'Industrial pumps' }).social_title).toBe('Industrial pumps');
  });

  it("Site's Home page row: what it is at rest, what is read there on demand", () => {
    const admin = { can: { target: true, site: true, site_config: true } };
    expect(homeRow(payload({ home: home() }))).toMatchObject({
      value: 'Home (Canvas page)',
      open: { label: 'Open page', href: 'canvas/editor/canvas_page/5' },
      permanent: null,
      settings: false,
    });
    const aliased = homeRow(payload({ ...admin, home: home({ alias: '/home' }) }));
    expect(aliased.lines).toContain('Set by its address `/home`: changing that address stops the home page from opening.');
    expect(aliased).toMatchObject({ permanent: '/page/5', settings: true });
    // Who may not set it reads who can.
    const editor = homeRow(payload({ home: home({ alias: '/home' }) }));
    expect(editor).toMatchObject({ permanent: null, settings: false });
    expect(editor.lines).toContain('A site administrator can change which page is the home page.');
    const listing = homeRow(payload({ home: home({ pages: {}, permanent: null }) }));
    expect(listing.value).toBe('A listing or another page');
    expect(listing.lines[0]).toBe(
      "SEO doesn't publish the home page's title, description or site markup, so search engines won't find your site name there, and the verification codes set in SEO aren't on it.",
    );
    const node = homeRow(payload({ home: home({ pages: { en: { entity_type: 'node', id: '3', label: 'Welcome', owned: true, template: 'node.article.full', type: 'Article' } } }) }));
    expect(node).toMatchObject({ value: 'Welcome (Article)', open: { label: 'Open Every Article', href: 'canvas/template/node/article/full/3' } });
    const fi = homeRow(payload({ languages: { en: 'English', fi: 'Finnish' }, home: home({ missing: [{ langcode: 'fi', path: '/fi' }] }) }));
    expect(fi.lines).toContain("`/fi` doesn't open a page: the Finnish version has no home page.");
    // Said in Site, about the home page, never "this page".
    for (const one of [homeRow(payload({ home: home() })), homeRow(payload({ home: home({ at_root: false }) })), homeRow(payload({ headless: true, origin: { url: 'https://www.example.com', source: 'frontend' }, home: home() }))]) {
      expect(one.lines.join(' ')).not.toContain('this page');
    }
    expect(homeRow(payload({ home: home() })).lines[0]).toBe('Search engines read your site name and icon from your home page.');
    // A page per language: each named; the alias is what gives each its own,
    // and no permanent address is offered (the server sends none).
    const languages = homeRow(payload({
      ...admin,
      languages: { en: 'English', fi: 'Finnish' },
      home: home({
        alias: '/start',
        permanent: null,
        pages: {
          en: { entity_type: 'canvas_page', id: '71', label: 'Start here', owned: true, template: null, type: null },
          fi: { entity_type: 'canvas_page', id: '70', label: 'Aloita tästä', owned: true, template: null, type: null },
        },
      }),
    }));
    expect(languages.lines).toContain('Each language has its own home page: English “Start here”, Finnish “Aloita tästä”.');
    expect(languages.lines).toContain("Set by its address `/start`, which leads to each language's own page: changing that address stops the home page from opening.");
    expect(languages.permanent).toBeNull();
    // Another page staged as the homepage: said first, and no permanent
    // address to copy, which Canvas sets when it publishes.
    const staged = homeRow(payload({ ...admin, home: home({ alias: '/home', staged: 'About' }) }));
    expect(staged.lines[0]).toBe('“About” becomes the home page when you publish.');
    expect(staged).toMatchObject({ permanent: null, settings: true });
  });

  it('a page staged to stop being the home page shows the address its published head uses', () => {
    const leaving = payload({
      target: { ...target(), front: 'leaving' },
      facts: { ...payload().facts, url: { label: 'Page address', kind: 'address', value: 'https://www.example.com/' } },
    });
    expect(shownAddresses(leaving, { facts: leaving.facts, effective: {} }, '/pumps').address).toBe('https://www.example.com/');
  });

  it('the scope menu says the home page, once', () => {
    const page = { scope: 'page' as const, label: 'Home', front: 'current' as const };
    expect(scopeNote(page, null, true)).toBe('Your home page');
    expect(scopeNote({ ...page, label: 'Industrial pumps' }, null, false)).toBe('Industrial pumps · home page');
    expect(scopeNote({ ...page, front: null }, null, false)).toBe('Home');
    const template = { scope: 'template' as const, label: 'Article', front: 'current' as const };
    expect(scopeNote(template, { label: 'Welcome' }, true)).toBe('Previewing Welcome · home page');
    expect(scopeNote({ ...template, front: null }, null, false)).toBe('No article yet');
  });

  it('one sentence for a vague name, at the field and in Checks', () => {
    expect(homeNameSentence('Home', true, null)).toBe('This page is called “Home”, so your site name titles it. Rename the page in Page data to say what the site offers.');
    // A node has no Page data: renamed as itself.
    expect(homeNameSentence('Home', true, 'Article')).toBe("This article's title is “Home”, so your site name titles it. Rename the article to say what the site offers.");
    expect(homeNameSentence('Home', false, null)).toBe('This page is called “Home”. Rename the page in Page data to say what the site offers.');
  });

  it('the public address tip says where it comes from, in plain words', () => {
    expect(originNote('request')).toBe(
      "Pages use the address each visitor typed, so http and https, or two host names, count as different addresses. A developer can set one public address in the site's settings file.",
    );
    expect(originNote('settings')).toBe("The public address is set in the site's settings file.");
    expect(originNote('frontend')).toMatch(/^The public address is the headless frontend the editor previews with\./);
  });

  it('the social title of a home page the site titles says where it comes from', () => {
    const text = (value: Value) => ('text' in value ? value.text : 'fact' in value && value.fact === 'title' ? 'Home' : 'fact' in value && value.fact === 'site' ? 'Example' : '');
    const home: HomeTitle = { site: 'Example', slogan: 'Plans for teams', names: [], words: ['home'] };
    // Only the brand typed as the search title: links show the site's title.
    const brand = texts({ title: { text: 'Example' } }, text, '|', undefined, home);
    expect(brand.social_title).toBe('Example | Plans for teams');
    expect(brand.shared_by_site).toBe(true);
    expect(texts({ title: { text: 'Pumps for breweries' } }, text, '|', undefined, home).shared_by_site).toBeUndefined();
    // Drupal's own site name is the site's name too.
    expect(texts({}, (value) => ('fact' in value && value.fact === 'title' ? 'Humanify' : text(value)), '|', undefined, { ...home, site_name: 'Humanify' }).home).toBe(true);
  });

  it('saves the alternate names in their order', () => {
    expect(
      diff({ identity: { name: 'Example Studio', alternate_names: [] } }, { identity: { name: 'Example Studio', alternate_names: ['ES', 'Example'] } }),
    ).toEqual({ 'identity.alternate_names': ['ES', 'Example'] });
  });
});
