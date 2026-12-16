import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { type ChecksInput, QUIET, checks, countIssues, dateOnPage, identityGaps, isOwnNode, normal, normalDates, notYetText, proofWords, rankImages, timeOnPage, verdictText } from './checks';
import { setDateLocale } from './readback';
import policyFile from '../../data/head-tag-policy.json';
import vagueFile from '../../data/vague-words.json';
import { EMPTY_SCHEMA, REGISTRY, RULES, britishDates } from './data.test-helper';
import { cascade, imageSize, merge, source, texts as textsOf } from './model';
import type {
  BrokenLink,
  Fact,
  HomeInfo,
  Identity,
  ImageInfo,
  Issue,
  Resolved,
  SeoValues,
  ShareInfo,
  Part,
  PublisherComponent,
  SkippedPart,
  SourceRow,
  StatePayload,
  Value,
} from './types';
import { FACT_KINDS, type Lookup, textOf } from './values';

// A page with nothing to report. Every row below changes one thing.

const IMAGE: ImageInfo = {
  url: 'https://cms.example.com/sites/default/files/pricing.jpg',
  width: 1200,
  height: 630,
  alt: 'Pricing table',
  bytes: 184220,
  mime: 'image/jpeg',
  name: 'Pricing hero',
  thumb: '/sites/default/files/styles/thumbnail/public/pricing.jpg',
  source: 'entity',
};

/** A fact's value; the label is for the reader. */
const text = (_label: string, value: string) => value;

/** Typed text. */
const t = (value: string) => ({ text: value });

const FACTS: Record<Fact, string> = {
  title: 'Pricing',
  description: 'Simple plans for teams of every size.',
  site: 'Example',
  url: 'https://www.example.com/pricing',
  author: 'Ada',
  published: '2026-03-02T09:00:00+02:00',
  modified: '2026-03-04T11:30:00+02:00',
  image: '',
  identity: 'Example',
};

/** A field of the type, linked as a source. */
const field = (name: string, label: string, over: Partial<SourceRow> = {}): SourceRow => ({
  source: { sourceType: 'entity-field', expression: `ℹ︎␜entity:node:article␝${name}␞␟value` },
  label,
  path: [label],
  field: name,
  hop: false,
  kinds: ['text'],
  status: 'ok',
  value: 'A value',
  ...over,
});

const PAGE = 'https://www.example.com/pricing';

const SITE = {
  identity: {
    kind: 'organization' as const,
    name: 'Example Inc',
    separator: '|',
    logo: '6f1c2a0e-5b7d-4c1e-9a53-0d6f7c1b2e44',
    default_image: '',
    colour: '',
    share_fallback: 'card' as const,
same_as: ['https://social.example.com/example'],
  },
  values: {
    robots: { max_image_preview: 'large' as const },
  },
  currency: '',
};

interface Setup {
  target?: SeoValues;
  fromDefault?: SeoValues;
  site?: SeoValues;
  /** Fact name => value. */
  facts?: Partial<Record<Fact, string>>;
  /** The field Description and Image read (Body, Hero image); null for none. */
  via?: Partial<Record<'description' | 'image', string | null>>;
  sources?: SourceRow[];
  broken?: Record<string, BrokenLink>;
  media?: Lookup['media'];
  resolved?: Partial<Resolved> | null;
  robotsMeta?: string;
  canonical?: string;
  input?: Partial<ChecksInput>;
  /** The target is the home page: titled as the server titles it there. */
  home?: { slogan?: string; info?: Partial<HomeInfo> };
  /** What the server says of a fact besides its value: derived, from the site. */
  flags?: Partial<Record<Fact, { derived?: boolean; site?: boolean }>>;
}

const HOME_INFO: HomeInfo = {
  pages: { en: { entity_type: 'canvas_page', id: '5', label: 'Home', owned: true, template: null, type: null } },
  alias: null,
  permanent: '/page/5',
  at_root: true,
  missing: [],
  prefix: null,
  site_name: 'Example Inc',
  names_differ: false,
  slogan: '',
  words: [],
};

/** The vague words of a language, as the state serves them. */
const vagueOf = (langcode: string): string[] => (vagueFile as unknown as Record<string, string[]>)[langcode.split('-')[0]] ?? [];

function input(setup: Setup = {}): ChecksInput {
  const facts = { ...FACTS, ...setup.facts };
  const lookup: Lookup = {
    facts: Object.fromEntries(
      (Object.keys(facts) as Fact[]).map((name) => [
        name,
        {
          label: name,
          kind: FACT_KINDS[name],
          value: facts[name],
          ...(name === 'image' ? { image: IMAGE } : {}),
          ...setup.flags?.[name],
          ...((via) => (via ? { via } : {}))(name === 'description' || name === 'image' ? ({ description: 'Body', image: 'Hero image', ...setup.via }[name]) : null),
        },
      ]),
    ),
    sources: setup.sources ?? [],
    broken: setup.broken ?? {},
    media: setup.media ?? {},
    resolvable: true,
  };
  const layers = {
    target: setup.target ?? {},
    from_default: setup.fromDefault ?? {},
    site: setup.site ?? SITE.values,
  };
  const effective = cascade(
    merge(layers.from_default, layers.target),
    layers.site,
  );
  const langcode = setup.input?.langcode ?? 'en';
  return {
    effective,
    sources: (path) => source(path, layers),
    texts: textsOf(effective, textOf(lookup), '|', undefined, setup.home ? { site: facts.site, site_name: setup.home.info?.site_name ?? HOME_INFO.site_name, slogan: setup.home.slogan ?? '', names: [], words: vagueOf(langcode) } : null),
    lookup,
    separator: '|',
    resolved:
      setup.resolved === null
        ? null
        : {
            head: {
              title: '',
              meta: setup.robotsMeta
                ? [{ name: 'robots', content: setup.robotsMeta }]
                : [],
              link: [
                {
                  rel: 'canonical',
                  href: setup.canonical ?? 'https://www.example.com/pricing',
                },
              ],
              script: [],
            },
            image: IMAGE,
            schema: EMPTY_SCHEMA,
            ...setup.resolved,
          },
    site: SITE,
    registry: REGISTRY,
    rules: RULES,
    home: 'https://www.example.com/',
    url: 'https://www.example.com/pricing',
    ui: 'en',
    facts: {
      h1: ['Pricing'],
      imagesWithoutAlt: [],
      text: 'Pricing Simple plans for teams of every size. Spring launch at the Old Mill.',
    },
    scope: 'page',
    can: { target: true, site: true },
    langcode: 'en',
    ai: false,
    published: true,
    typeLabel: 'Article',
    defaultLanguage: 'English',
    robotsSettled: true,
    // Every character is 7 px wide.
    measurer: (value) => Array.from(value).length * 7,
    ...(setup.home && { front: 'current' as const, homeInfo: { ...HOME_INFO, words: vagueOf(langcode), ...setup.home.info } }),
    ...setup.input,
  };
}

const ids = (issues: Issue[]) => issues.map((issue) => issue.id);
const find = (setup: Setup, id: string) =>
  checks(input(setup)).find((issue) => issue.id === id);

/** Applies an issue's fix to the target values and runs the checks again. */
function afterFix(setup: Setup, id: string): string[] {
  const issue = find(setup, id);
  if (!issue?.fix || !('apply' in issue.fix)) {
    throw new Error(`${id} has no fix`);
  }
  return ids(
    checks(input({ ...setup, target: issue.fix.apply(setup.target ?? {}) })),
  );
}

const long = (words: number) =>
  Array.from({ length: words }, () => 'words').join(' ');

describe('checks()', () => {
  it('a complete page has nothing to report', () => {
    expect(checks(input())).toEqual([]);
  });

  // [rule, severity, what makes it fire, the exact message (and detail)]
  const rows: [string, Issue['severity'], Setup, string | [string, string]][] = [
    [
      'title-empty',
      'fix',
      {
        facts: { title: text('Title', ''), site: text('Site name', '') },
      },
      ['Add a title', 'This page has no title for search results.'],
    ],
    [
      'title-generic',
      'improve',
      { facts: { title: text('Title', 'Home') } },
      ['Make the title specific', '"Home" says little about this page.'],
    ],
    [
      'link-broken:description',
      'fix',
      {
        target: { description: { source: field('field_summary', 'Summary').source } },
        broken: { description: { field: 'field_summary', reason: 'missing' } },
        input: { scope: 'template' },
      },
      ['Link the description again', 'It was linked to field_summary, which no longer exists. Each article uses its default until another field is linked.'],
    ],
    [
      'link-hidden:description',
      'improve',
      {
        target: { description: { source: field('field_notes', 'Notes').source } },
        sources: [field('field_notes', 'Notes', { status: 'hidden', value: '' })],
        input: { scope: 'template' },
      },
      ['Notes is hidden from visitors', 'Description uses its default. Link a field visitors can see.'],
    ],
    [
      'title-site-twice',
      'improve',
      { target: { title: t('Example pricing') } },
      ['Remove the repeated site name', 'The site name appears twice in the title.'],
    ],
    [
      'title-heading',
      'improve',
      {
        input: {
          facts: {
            h1: ['Contact our sales team'],
            imagesWithoutAlt: [],
            text: '',
          },
        },
      },
      'Match the title to the main heading',
    ],
    [
      'title-long',
      'info',
      { target: { title: t(long(14)) } },
      ['Shorten the title', 'May be cut off after “…words words words”.'],
    ],
    [
      'description-missing',
      'improve',
      { facts: { description: text('Description', '') } },
      ['Add a description', 'Without one, search engines pick text from the page.'],
    ],
    [
      'description-long',
      'info',
      // 149 characters at 7 px: past one desktop line of 920 px.
      { facts: { description: text('Description', long(25)) } },
      ['Shorten the description', 'May be cut off after “…words words words”.'],
    ],
    [
      'description-title',
      'improve',
      { facts: { description: text('Description', 'pricing!') } },
      ['Make the description say more', 'It repeats the title.'],
    ],
    [
      'noindex',
      'improve',
      { target: { robots: { noindex: true } } },
      ['Show this page in search', 'Hidden from search engines. Set on this page.'],
    ],
    [
      'noindex-canonical',
      'improve',
      { target: { robots: { noindex: true }, canonical: '/plans' } },
      'This page is hidden and also points search engines to another address. Use one or the other.',
    ],
    [
      'canonical-elsewhere',
      'info',
      { canonical: 'https://www.example.com/plans' },
      'Search engines are asked to show https://www.example.com/plans instead of this page.',
    ],
    [
      'snippet-off',
      'info',
      { target: { robots: { nosnippet: true } } },
      ['Text previews are off', 'Results show no description and answer engines cannot quote this page.'],
    ],
    [
      'image-preview',
      'info',
      { target: { robots: { max_image_preview: 'none' } } },
      ['Large image previews are off', 'Results show a standard-size image at most.'],
    ],
    [
      'image-missing',
      'improve',
      { resolved: { image: null } },
      ['Add a social image', 'Links to this page will show without one.'],
    ],
    [
      'image-small',
      'info',
      { resolved: { image: { ...IMAGE, width: 800, height: 420 } } },
      ['The social image could be sharper', 'The social image is 800\u00a0×\u00a0420. It works as a large card; 1200\u00a0×\u00a0630 looks sharper.'],
    ],
    [
      'image-ratio',
      'info',
      { resolved: { image: { ...IMAGE, width: 1200, height: 1200 } } },
      ['The social image will be cropped', 'About 1.91:1 fits best.'],
    ],
    [
      'image-heavy',
      'info',
      { resolved: { image: { ...IMAGE, bytes: 6.5 * 1048576 } } },
      ['The social image is 6.5 MB', 'Some services skip images over 5 MB.'],
    ],
    [
      'image-heavy',
      'info',
      { resolved: { image: { ...IMAGE, bytes: 10665459 } } },
      ['The social image is 10.2 MB', 'Some services skip images over 5 MB.'],
    ],
    [
      'image-format',
      'improve',
      { resolved: { image: { ...IMAGE, mime: 'image/svg+xml' } } },
      ['Use JPEG, PNG or WebP', 'SVG images do not show on many services.'],
    ],
    [
      'image-alt',
      'info',
      { resolved: { image: { ...IMAGE, alt: ' ' } } },
      ['The social image has no alt text', 'People who cannot see it get no description.'],
    ],
    [
      'h1-missing',
      'improve',
      { input: { facts: { h1: [], imagesWithoutAlt: [], text: '' } } },
      ['Add a main heading', 'Set one heading in the page to Heading 1. This is done in the page, not here.'],
    ],
    [
      'img-alt',
      'improve',
      {
        input: {
          facts: {
            h1: ['Pricing'],
            imagesWithoutAlt: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg'],
            text: '',
          },
        },
      },
      '5 images on the page have no alternative text.',
    ],
    [
      'schema-required:startDate',
      'fix',
      {
        target: { schema: { type: 'Event' } },
        resolved: { schema: { ...EMPTY_SCHEMA, type: 'Event', withheld: { missing: ['startDate'], dropped: [], node: {} } } },
      },
      ['Add a start date', 'The event is left out until it is filled in.'],
    ],
    [
      'feature-helps:event',
      'info',
      {
        target: { schema: { type: 'Event' } },
        resolved: { schema: { ...EMPTY_SCHEMA, type: 'Event', features: [{ feature: 'event', node: `${PAGE}#primary`, verdict: 'ready', helps: [{ path: 'location.name', prop: 'location_name' }, { path: 'endDate', prop: 'endDate' }] }] } },
      },
      // In the form's order, whatever the rules file's.
      ['Also helps the event result: Ends, Venue.', 'Adding them gives the event result more to show.'],
    ],
    [
      'feature-needs:image',
      'improve',
      {
        target: { schema: { type: 'Product' } },
        resolved: { schema: { ...EMPTY_SCHEMA, type: 'Product', features: [{ feature: 'merchant-listing', node: `${PAGE}#primary`, verdict: 'needs', missing: [{ path: 'image', prop: 'image' }] }] } },
      },
      'Add an image for merchant listings',
    ],
    [
      'schema-dates:endDate',
      'improve',
      {
        target: {
          schema: {
            type: 'Event',
            props: {
              startDate: t('2027-03-04T18:00'),
              endDate: t('2027-03-04T16:00'),
            },
          },
        },
      },
      ['Move “Ends” after “Starts”', '“Ends” is before “Starts”.'],
    ],
    [
      'schema-dates:dateModified',
      'improve',
      {
        target: { schema: { type: 'Article' } },
        facts: { modified: '2026-03-01T09:00:00+02:00' },
      },
      ['Move “Updated” after “Published”', '“Updated” is before “Published”.'],
    ],
    [
      'schema-not-on-page:location_name',
      'improve',
      {
        target: {
          schema: { type: 'Event', props: { location_name: t('The New Mill') } },
        },
      },
      ["Couldn't find “The New Mill” on this page", 'Structured data should describe what visitors see.'],

    ],
    [
      'identity-incomplete',
      'info',
      {
        input: {
          site: {
            ...SITE,
            identity: { ...SITE.identity, logo: '', same_as: [] },
          },
        },
      },
      'Search engines know little about who runs this site: no logo, no profile link.',
    ],
    [
      'content-unavailable',
      'info',
      { input: { facts: null } },
      'Content checks need the page preview, which cannot be read here.',
    ],
  ];

  it.each(rows)('%s fires', (id, severity, setup, text) => {
    const issue = find(setup, id);
    const [message, detail] = typeof text === 'string' ? [text] : text;
    expect(issue).toBeDefined();
    expect(issue).toMatchObject({ id, severity, message });
    if (detail !== undefined) {
      expect(issue!.detail).toBe(detail);
    }
    // And it is silent on the complete page.
    expect(find({}, id)).toBeUndefined();
  });

  it('every rule of the design has a row', () => {
    expect([...new Set(rows.map(([id]) => id.split(':')[0]))].sort()).toEqual(
      [
        'title-empty',
        'title-generic',
        'link-broken',
        'link-hidden',
        'title-site-twice',
        'title-heading',
        'title-long',
        'description-missing',
        'description-long',
        'description-title',
        'noindex',
        'noindex-canonical',
        'canonical-elsewhere',
        'snippet-off',
        'image-preview',
        'image-missing',
        'image-small',
        'image-ratio',
        'image-heavy',
        'image-format',
        'image-alt',
        'h1-missing',
        'img-alt',
        'schema-required',
        'feature-helps',
        'feature-needs',
        'schema-dates',
        'schema-not-on-page',
        'identity-incomplete',
        'content-unavailable',
      ].sort(),
    );
  });

  it('a row has a jump, a fix, or says what to do in its detail', () => {
    for (const [id, , setup] of rows) {
      const issue = find(setup, id)!;
      if (id !== 'content-unavailable') {
        expect(issue.jump ?? issue.fix ?? issue.detail, id).toBeDefined();
      }
    }
    expect(
      find(
        { input: { facts: { h1: [], imagesWithoutAlt: [], text: '' } } },
        'h1-missing',
      )!.detail,
    ).toBe(
      'Set one heading in the page to Heading 1. This is done in the page, not here.',
    );
    // A template's heading is set in the template.
    expect(
      find(
        {
          input: {
            scope: 'template',
            facts: { h1: [], imagesWithoutAlt: [], text: '' },
          },
        },
        'h1-missing',
      )!.detail,
    ).toBe(
      "Set one heading in the template's layout to Heading 1. SEO settings cannot set it.",
    );
    // A code is rarely printed as written: no "does not appear" for it.
    const product = find(
      {
        target: {
          schema: {
            type: 'Product',
            props: { offers_priceCurrency: t('EUR'), sku: t('DESK-1') },
          },
        },
        input: { facts: { h1: ['Desk'], imagesWithoutAlt: [], text: 'Desk $2,500' } },
      },
      'schema-not-on-page:offers_priceCurrency',
    );
    expect(product).toBeUndefined();
    expect(
      find(rows.find(([id]) => id === 'img-alt')![2], 'img-alt')!.detail,
    ).toBe('a.jpg, b.jpg, c.jpg and 2 more');
    expect(
      find(
        {
          input: {
            facts: { h1: ['Pricing'], imagesWithoutAlt: ['a.jpg'], text: '' },
          },
        },
        'img-alt',
      ),
    ).toMatchObject({
      message: '1 image on the page has no alternative text.',
      detail: 'a.jpg',
    });
    expect(
      find(rows.find(([id]) => id === 'title-heading')![2], 'title-heading')!
        .detail,
    ).toBe('The title and the main heading say different things.');
    expect(
      find(
        rows.find(([id]) => id === 'schema-required:startDate')![2],
        'schema-required:startDate',
      )!.jump,
    ).toEqual({
      scope: 'target',
      tab: 'schema',
      field: 'schema.props.startDate',
    });
  });
});

describe('fixes', () => {
  it.each([
    // The page's own words name the site, and its ending is the site name:
    // no ending.
    [
      'title-site-twice',
      { target: { title: t('Example pricing') } },
      { title: t('Example pricing'), title_end: t('') },
    ],
    [
      'title-site-twice',
      { target: { title: t('Plans at Example'), title_end: { fact: 'site' } } },
      { title: t('Plans at Example'), title_end: t('') },
    ],
    [
      'noindex',
      { target: { robots: { noindex: true } } },
      { robots: { noindex: false } },
    ],
    [
      'snippet-off',
      { target: { robots: { nosnippet: true } } },
      { robots: { nosnippet: false, max_snippet: -1 } },
    ],
    [
      'snippet-off',
      { target: { robots: { max_snippet: 0 } } },
      { robots: { nosnippet: false, max_snippet: -1 } },
    ],
    [
      'image-preview',
      { target: { robots: { max_image_preview: 'standard' } } },
      { robots: { max_image_preview: 'large' } },
    ],
    [
      'image-preview',
      { target: { robots: { max_image_preview: 'none' } }, site: {} },
      { robots: { max_image_preview: 'large' } },
    ],
  ] as [string, Setup, SeoValues][])(
    '%s: applying the fix clears the issue (%j)',
    (id, setup, applied) => {
      const issue = find(setup, id)!;
      expect('apply' in issue.fix! && issue.fix.apply(setup.target!)).toEqual(
        applied,
      );
      expect(afterFix(setup, id)).not.toContain(id);
    },
  );

  it('fix labels', () => {
    const label = (setup: Setup, id: string) => find(setup, id)!.fix!.label;
    expect(
      label(
        { target: { title: t('Example pricing') } },
        'title-site-twice',
      ),
    ).toBe('Remove the repeat');
    expect(label({ target: { robots: { noindex: true } } }, 'noindex')).toBe(
      'Show in search results',
    );
    expect(
      label({ target: { robots: { nosnippet: true } } }, 'snippet-off'),
    ).toBe('Allow text previews');
    expect(
      label(
        { target: { robots: { max_image_preview: 'none' } } },
        'image-preview',
      ),
    ).toBe('Allow large previews');
  });

  it('a fix exists only where the value is set on the target', () => {
    const bySite = {
      site: {
        ...SITE.values,
        robots: {
          noindex: true,
          nosnippet: true,
          max_image_preview: 'none' as const,
        },
      },
    };
    for (const id of ['noindex', 'snippet-off', 'image-preview']) {
      expect(find(bySite, id)!.fix).toBeUndefined();
    }
    // The repeat comes from the page title itself: nothing typed to remove.
    expect(
      find(
        { facts: { title: text('Title', 'Example pricing') } },
        'title-site-twice',
      )!.fix,
    ).toBeUndefined();
    // A main part linked to the Title fact: one item's words, never a fix.
    expect(
      find(
        {
          target: { title: { fact: 'title' } },
          facts: { title: 'Example pricing' },
          input: { scope: 'template' },
        },
        'title-site-twice',
      )!.fix,
    ).toBeUndefined();
    // An ending of its own that is not the site name: not certain.
    expect(
      find(
        { target: { title: t('Example and Example pricing'), title_end: t('Docs') } },
        'title-site-twice',
      )!.fix,
    ).toBeUndefined();
  });

  it("leaves the length to the module while it writes the description from the page's own text", () => {
    const run = (setup: Setup) => {
      const one = input({ facts: { description: long(25) }, ...setup });
      one.lookup.facts.description!.derived = true;
      return checks(one).find((issue) => issue.id === 'description-long');
    };
    expect(run({})).toBeUndefined();
    // Typed, the editor's own: listed.
    expect(run({ target: { description: t(long(25)) } })).toBeDefined();
  });

  it('suggest is offered at page scope with AI only', () => {
    const missing = { facts: { description: text('Description', '') } };
    expect(find(missing, 'description-missing')!.fix).toBeUndefined();
    expect(
      find({ ...missing, input: { ai: true } }, 'description-missing')!.fix,
    ).toEqual({ label: 'Suggest', suggest: 'description' });
    // At template scope it is said for the item, with nothing to suggest.
    expect(
      find(
        { ...missing, input: { ai: true, scope: 'template' } },
        'value-empty:description',
      )!.fix,
    ).toBeUndefined();
    expect(
      find(
        {
          facts: { description: text('Description', long(25)) },
          input: { ai: true },
        },
        'description-long',
      )!.fix,
    ).toEqual({
      label: 'Suggest',
      suggest: 'description',
    });
    // Page data holds another translation: nothing is written into it, so
    // nothing is suggested for it; the issue stays.
    for (const [facts, id] of [[missing.facts, 'description-missing'], [{ description: text('Description', long(25)) }, 'description-long']] as const) {
      expect(find({ facts, input: { ai: true, foreign: true } }, id)!.fix).toBeUndefined();
    }
  });
});

describe('rules that need the page preview', () => {
  britishDates();

  it('are silent without facts, and say so once', () => {
    const without = checks(
      input({
        target: {
          schema: {
            type: 'Event',
            props: { location_name: t('Nowhere to be found') },
          },
        },
        input: { facts: null },
      }),
    );
    expect(
      ids(without).filter((id) =>
        /^(title-heading|h1-missing|img-alt|schema-not-on-page)/.test(id),
      ),
    ).toEqual([]);
    expect(
      ids(without).filter((id) => id === 'content-unavailable'),
    ).toHaveLength(1);
  });

  it('title-heading is silent for an identical two-character title and heading', () => {
    const setup: Setup = {
      target: { title: t('价格') },
      input: { facts: { h1: ['价格'], imagesWithoutAlt: [], text: '' } },
    };
    expect(find(setup, 'title-heading')).toBeUndefined();
  });

  it('title-heading is silent for a title that contains the heading, and for a shared word', () => {
    const facts = (h1: string) => ({
      input: { facts: { h1: [h1], imagesWithoutAlt: [], text: '' } },
    });
    expect(
      find(
        {
          target: { title: t('Pricing and plans') },
          ...facts('Pricing'),
        },
        'title-heading',
      ),
    ).toBeUndefined();
    expect(
      find(
        { target: { title: t('Plans') }, ...facts('Our plans, compared') },
        'title-heading',
      ),
    ).toBeUndefined();
    expect(
      find(
        { target: { title: t('Team plans') }, ...facts('Plans for teams') },
        'title-heading',
      ),
    ).toBeUndefined();
    // Short Latin words do not count as shared; two characters do in other scripts.
    expect(
      find(
        { target: { title: t('How we do it'), title_end: t('') }, ...facts('What we do') },
        'title-heading',
      ),
    ).toBeDefined();
    expect(
      find(
        { target: { title: t('价格 方案') }, ...facts('方案 比较') },
        'title-heading',
      ),
    ).toBeUndefined();
    // More than one main heading is not a check.
    expect(
      find(
        {
          input: {
            facts: { h1: ['Contact', 'Sales'], imagesWithoutAlt: [], text: '' },
          },
        },
        'title-heading',
      ),
    ).toBeUndefined();
  });

  it('schema-not-on-page compares typed text only, normalized', () => {
    const event = (props: Record<string, string | { fact: Fact }>): Setup => ({
      target: {
        schema: {
          type: 'Event',
          props: Object.fromEntries(
            Object.entries(props).map(([key, value]) => [key, typeof value === 'string' ? t(value) : value]),
          ),
        },
      },
      input: { scope: 'template' },
    });
    expect(
      find(
        event({ location_name: 'the old mill' }),
        'schema-not-on-page:location_name',
      ),
    ).toBeUndefined();
    // Linked to a fact, a value is compared too, named by its value, and
    // its source said.
    expect(
      find(
        event({ location_name: { fact: 'author' } }),
        'schema-not-on-page:location_name',
      ),
    ).toMatchObject({ message: 'Couldn’t find “Ada” on this page'.replace('’', "'"), detail: 'It comes from author. Structured data should describe what visitors see.' });
    // Braces are typed text, compared as written.
    expect(
      find(
        event({ location_name: '{title} hall' }),
        'schema-not-on-page:location_name',
      ),
    ).toBeDefined();
    // A code, an identifier or an option is never compared with the text.
    expect(
      ids(checks(input({ target: { schema: { type: 'Product', props: { sku: t('LAMP-1'), offers_priceCurrency: t('EUR'), offers_availability: t('InStock') } } } }))).filter((id) =>
        id.startsWith('schema-not-on-page'),
      ),
    ).toEqual([]);
  });

  it('schema-not-on-page judges an address linked to its Address field as the default it matches (read-address-fields)', () => {
    const own = (property: string, label: string, address: SourceRow['address'], value: string) =>
      field('field_address', `Address › ${label}`, {
        value,
        address,
        path: ['Address', label],
        source: { sourceType: 'entity-field', expression: `ℹ︎␜entity:node:article␝field_address␞␟${property}` },
      });
    const parts = {
      streetAddress: own('address_line1', 'Street address', 'streetAddress', 'Rantakatu 1'),
      postalCode: own('postal_code', 'Postal code', 'postalCode', '00100'),
      addressLocality: own('locality', 'City', 'addressLocality', 'Helsinki'),
      addressRegion: own('administrative_area', 'Region', 'addressRegion', 'Uusimaa'),
      addressCountry: own('country_code', 'Country', 'addressCountry', 'FI'),
    };
    const { addressLocality: city, streetAddress: street } = parts;
    const other = field('field_town', 'Town', { value: 'Helsinki' });
    // The registry of a template whose type has one Address field: every
    // part follows its counterpart by default.
    const place = REGISTRY.LocalBusiness;
    const registry = {
      ...REGISTRY,
      LocalBusiness: {
        ...place,
        props: place.props?.map((prop) => {
          const part = prop.key.startsWith('address_') ? parts[prop.key.slice(8) as keyof typeof parts] : undefined;
          return part ? { ...prop, default: { source: part.source } } : prop;
        }),
      },
    };
    const setup = (props: Record<string, Value>, text = ''): Setup => ({
      target: { schema: { type: 'LocalBusiness', props } },
      sources: [...Object.values(parts), other],
      input: { scope: 'template', registry, facts: { h1: [], imagesWithoutAlt: [], text } },
    });
    const all = (setup_: Setup) => ids(checks(input(setup_)));
    const notOnPage = (setup_: Setup) => all(setup_).filter((id) => id.startsWith('schema-not-on-page'));
    // Following the Address field by default, or every part linked to it:
    // the same issues, as many, none about the address.
    const linked = Object.fromEntries(Object.entries(parts).map(([part, row]) => [`address_${part}`, { source: row.source }]));
    expect(all(setup(linked))).toEqual(all(setup({})));
    expect(all(setup(linked)).length).toBe(all(setup({})).length);
    expect(notOnPage(setup({ address_addressLocality: { source: city.source } }))).toEqual(notOnPage(setup({})));
    expect(notOnPage(setup({}))).toEqual([]);
    // Another field holding the city, which the page never shows: one
    // issue for the address, named as a whole.
    const town = checks(input(setup({ address_addressLocality: { source: other.source } })));
    expect(town.filter((issue) => issue.id.startsWith('schema-not-on-page')).map((issue) => [issue.id, issue.message])).toEqual([
      ['schema-not-on-page:address', "Couldn't find the address on this page"],
    ]);
    // Its street on the page: the address is there.
    expect(notOnPage(setup({ address_addressLocality: { source: other.source } }, 'Visit us at Rantakatu 1.'))).toEqual([]);
    // So is a part of the Address field that is not the default's own; a
    // postal code or a country alone is never looked for; a detail that is
    // no part of the address is judged as every link is.
    expect(notOnPage(setup({ address_addressLocality: { source: street.source } }))).toEqual(['schema-not-on-page:address']);
    expect(notOnPage(setup({ address_postalCode: { source: other.source }, address_addressCountry: { text: 'SE' } }))).toEqual([]);
    expect(notOnPage(setup({ name: { source: city.source } }))).toEqual(['schema-not-on-page:name']);
    // A street linked to a field that is empty gives the head its default,
    // the Address field's street: the page showing that street holds the
    // address, though the city typed here is not on it.
    const empty = field('field_line', 'Line', { value: '' });
    const blank = (text: string): Setup => {
      const one = setup({ address_streetAddress: { source: empty.source }, address_addressLocality: { text: 'Espoo' } }, text);
      return { ...one, sources: [...(one.sources ?? []), empty] };
    };
    expect(notOnPage(blank('Visit us at Rantakatu 1.'))).toEqual([]);
    expect(notOnPage(blank(''))).toEqual(['schema-not-on-page:address']);
    // A venue's parts linked through Venue › Address on an event: no
    // default of its own to match, judged as a link, once for the address.
    const hop = (property: string, label: string, address: SourceRow['address'], value: string) =>
      field('field_venue', `Venue › Address › ${label}`, {
        value,
        address,
        hop: true,
        path: ['Venue', 'Address', label],
        source: { sourceType: 'entity-field', expression: `ℹ︎␜entity:node:article␝field_venue␞␟entity␜␜entity:node:venue␝field_address␞␟${property}` },
      });
    const venue = [
      hop('address_line1', 'Street address', 'streetAddress', 'Mannerheimintie 13e'),
      hop('postal_code', 'Postal code', 'postalCode', '00100'),
      hop('locality', 'City', 'addressLocality', 'Helsinki'),
      hop('country_code', 'Country', 'addressCountry', 'FI'),
    ];
    const keys = ['streetAddress', 'postalCode', 'addressLocality', 'addressCountry'];
    const event = (text: string) =>
      checks(input({
        target: { schema: { type: 'Event', props: { startDate: { text: '2026-05-01' }, ...Object.fromEntries(venue.map((row, at) => [`location_address_${keys[at]}`, { source: row.source }])) } } },
        sources: venue,
        input: { scope: 'template', facts: { h1: [], imagesWithoutAlt: [], text } },
      })).filter((issue) => issue.id.startsWith('schema-not-on-page:location'));
    expect(event('').map((issue) => [issue.id, issue.message, issue.jump?.field])).toEqual([
      ['schema-not-on-page:location_address', "Couldn't find the venue's address on this page", 'schema.props.location_address_streetAddress'],
    ]);
    // An event page that shows the venue's street: no issue, though it
    // never prints the postal code, the city or the country.
    expect(event('At Mannerheimintie 13e tonight.')).toEqual([]);
  });

  it('link-broken says once that the parts of an address lost their field (read-address-fields)', () => {
    const gone = (part: string) => ({ source: { sourceType: 'entity-field' as const, expression: `ℹ︎␜entity:node:article␝field_address␞␟${part}` } });
    const props = {
      address_streetAddress: gone('address_line1'),
      address_addressLocality: gone('locality'),
      address_addressCountry: gone('country_code'),
      name: { source: { sourceType: 'entity-field' as const, expression: 'ℹ︎␜entity:node:article␝field_brand␞␟value' } },
    };
    const broken = Object.fromEntries(Object.keys(props).map((key) => [`schema.props.${key}`, { field: key === 'name' ? 'field_brand' : 'field_address', reason: 'missing' as const }]));
    const found = checks(input({ target: { schema: { type: 'LocalBusiness', props } }, broken, input: { scope: 'template', typeLabel: 'Venue' } })).filter((issue) => issue.id.startsWith('link-broken'));
    // One for the address, on its first part, and one for the name.
    expect(found.map((issue) => [issue.id, issue.message])).toEqual([
      ['link-broken:schema.props.address_streetAddress', 'Link the address again'],
      ['link-broken:schema.props.name', 'Link the name again'],
    ]);
    expect(found[0].detail).toBe('Its parts were linked to field_address, which no longer exists. Each venue uses their defaults until another field is linked.');
  });

  it("schema-not-on-page reads a detail's Description as the head gives it", () => {
    // The description is set: the summary and words of its own. A detail
    // linked to Description gives that, and is looked for as that.
    const set = (text: string): Setup => ({
      target: {
        description: { parts: [{ fact: 'description' }, { text: ' Launch at the Mill.' }] },
        schema: { type: 'Article', props: { headline: { fact: 'description' } } },
      },
      facts: { description: 'Plans for every team.' },
      input: { scope: 'template', facts: { h1: ['Pricing'], imagesWithoutAlt: [], text } },
    });
    expect(find(set('Plans for every team. Launch at the Mill.'), 'schema-not-on-page:headline')).toBeUndefined();
    expect(find(set('Plans for every team.'), 'schema-not-on-page:headline')?.message).toBe(
      "Couldn't find “Plans for every team. Launch at the Mill.” on this page",
    );
  });

  it('finds a date however the page writes it, as whole words (dateOnPage)', () => {
    const start = '2027-02-12T18:00:00+02:00';
    // [page text, locales (default ['en']), value (default the start)]
    const found: [string, string[]?, string?][] = [
      ['Friday 12 February 2027, 18.00–20.30'],
      ['Fri, 12 Feb 2027 - 18:00'],
      ['12 February 2027, 18:00'],
      ['12 February 2027, 6–8:30 pm'],
      ['February 12, 6:00 PM'],
      ['February 12, 18:00'],
      ['12–14 February 2027'],
      ['12-14 Feb 2027'],
      // A range with weekdays, or in digits: either end.
      ['Friday 12 – Saturday 13 February 2027'],
      ['Fri 12 – Sat 13 Feb 2027'],
      ['Friday 12th – Saturday 13th February 2027'],
      ['perjantai 12. – lauantai 13. helmikuuta 2027', ['fi']],
      ['Freitag, 12. – Samstag, 13. Februar 2027', ['de']],
      ['vendredi 12 – samedi 13 février 2027', ['fr']],
      ['viernes 12 – sábado 13 de febrero de 2027', ['es']],
      ['sexta-feira, 12 – sábado, 13 de fevereiro de 2027', ['pt']],
      ['quinta-feira, 11 – sexta-feira, 12 de fevereiro de 2027', ['pt'], '2027-02-11'],
      ['lun. 12 – mar. 13 de feb. de 2027', ['es']],
      ['lun 12 – mar 13 feb 2027', ['it']],
      ['12.–13.2.2027', ['fi']],
      ['pe 12.–la 13.2.2027', ['fi']],
      ['Friday 12 – Saturday 13 February 2027', ['en'], '2027-02-13'],
      ['12.–13.2.2027', ['fi'], '2027-02-13'],
      ['February 12–14, 2027'],
      ['Friday, February 12'],
      ['12th February'],
      ['12th of February 2027'],
      ['the 12th of February'],
      ['Thursday the 12th of February 2027'],
      ['February 12th, 2027 at 6pm'],
      // A number before a month-first date with its year: a price, a
      // volume, a time, a range from another month, a list.
      ['Tickets $15 · February 12, 2027'],
      ['Volume 3 February 12, 2027'],
      ['Doors 19:00 · February 12, 2027'],
      // A time before a card's line: "00" and "30" are not a day.
      ['Doors 19:00 · February 12'],
      ['Doors 18:30 · February 12'],
      ['Jan 30 – Feb 12, 2027'],
      ['Jan 30 – Feb 12'],
      ['February 5, February 12 and February 19, 2027'],
      ['Doors open Feb. 12.'],
      ['12 February 2027'],
      ['12.2.2027'],
      ['12/02/2027'],
      ['2/12/2027'],
      ['On 2027-02-12 at six'],
      ['2027-02-12T18:00'],
      ['2027 Feb 12'],
      // A card's line, with no year.
      ['Fri 12 February · 18:00'],
      ['perjantai 12. helmikuuta 2027 klo 18', ['fi']],
      ['Freitag, 12. Februar 2027, 18 Uhr', ['de']],
      ['vendredi 12 février 2027', ['fr']],
      ['2027. február 12.', ['hu']],
      ['vrijdag 12 februari 2027', ['nl']],
      ['piątek, 12 lutego 2027', ['pl']],
      ['12 февраля 2027 г.', ['ru']],
      ['12 tháng 2, 2027', ['vi']],
      ['12 de febrero de 2027', ['es']],
      ['12 de fevereiro de 2027', ['pt']],
      ['12 de febrer del 2027', ['ca']],
      ['Sept 12, 2027', ['en'], '2027-09-12'],
      // The end of a range written month first, with its year.
      ['February 12–14, 2027', ['en'], '2027-02-14'],
      ['Tickets $15 · February 12–14, 2027', ['en'], '2027-02-14'],
      ['Jan 30 – Feb 14, 2027', ['en'], '2027-02-14'],
      ['Join us on the 20th of May 2027.', ['en-GB'], '2027-05-20'],
      // A time beside a date: the date still counts.
      ['Doors 18:30, 30 March', ['en'], '2027-03-30'],
      ['18.30 30.3.2027', ['en'], '2027-03-30'],
      ['Doors 18:30 · 31 March 2027', ['en'], '2027-03-31'],
      ['12.11. 2027', ['de'], '2027-11-12'],
      ['12.11. 27', ['de'], '2027-11-12'],
      // Another script among the locales: English still.
      ['12 February 2027', ['fa', 'th', 'en']],
    ];
    for (const [text, locales = ['en'], value = start] of found) {
      expect(dateOnPage(value, normalDates(text), locales), `${value} on “${text}”`).toBe(true);
    }
    const missed: [string, string[]?, string?][] = [
      // The 2nd, where the page shows the 12th.
      ['Friday 12 February 2027', ['en'], '2027-02-02'],
      ['22 February 2027'],
      ['12 February 2026'],
      ['12th of February 2026'],
      ['the 20th of May 2026', ['en-GB'], '2027-05-20'],
      ['Tickets $15 · February 12, 2026'],
      ['12 de febrero de 2026', ['es']],
      ['12 March 2027'],
      ['Ref 112 Feb 2027'],
      ['12 tháng 3, 2027', ['vi']],
      ['12–14 February 2027', ['en'], '2027-02-13'],
      ['Fri 12 February · 18:00', ['en'], '2027-02-18'],
      ['February 12, 18:00', ['en'], '2027-02-18'],
      ['Friday 12 February · 1 pm', ['en'], '2027-02-01'],
      ['13/02/2027', ['en'], '2027-03-02'],
      // A range with weekdays or in digits: not the day after it, nor another year.
      ['Friday 12 – Saturday 13 February 2027', ['en'], '2027-02-14'],
      ['sexta-feira, 12 – sábado, 13 de fevereiro de 2027', ['pt'], '2027-02-14'],
      ['12.–13.2.2027', ['fi'], '2027-02-14'],
      ['perjantai 12. – lauantai 13. helmikuuta 2027', ['fi'], '2027-02-14'],
      ['pe 12.–la 13.2.2027', ['fi'], '2027-02-14'],
      ['Fri 12 – Sat 13 Feb 2027', ['en'], '2027-02-14'],
      ['Friday 12th – Saturday 13th February 2027', ['en'], '2027-02-14'],
      ['Freitag, 12. – Samstag, 13. Februar 2027', ['de'], '2027-02-14'],
      ['vendredi 12 – samedi 13 février 2027', ['fr'], '2027-02-14'],
      ['viernes 12 – sábado 13 de febrero de 2027', ['es'], '2027-02-14'],
      ['lun. 12 – mar. 13 de feb. de 2027', ['es'], '2027-02-14'],
      ['lun 12 – mar 13 feb 2027', ['it'], '2027-02-14'],
      ['quinta-feira, 11 – sexta-feira, 12 de fevereiro de 2027', ['pt'], '2027-02-14'],
      ['Friday 12 – Saturday 13 February 2026'],
      ['sexta-feira, 12 – sábado, 13 de fevereiro de 2026', ['pt']],
      ['12.–13.2.2026', ['fi']],
      ['perjantai 12. – lauantai 13. helmikuuta 2026', ['fi']],
      ['pe 12.–la 13.2.2026', ['fi']],
      ['Fri 12 – Sat 13 Feb 2026'],
      ['Friday 12th – Saturday 13th February 2026'],
      ['Freitag, 12. – Samstag, 13. Februar 2026', ['de']],
      ['vendredi 12 – samedi 13 février 2026', ['fr']],
      ['viernes 12 – sábado 13 de febrero de 2026', ['es']],
      ['lun. 12 – mar. 13 de feb. de 2026', ['es']],
      ['lun 12 – mar 13 feb 2026', ['it']],
      // Only a weekday may stand before a range's second day.
      ['Room 12, floor 13 February 2027'],
      // A time's hours and minutes are never a day.
      ['Doors 18:30 · March 12, 2027', ['en'], '2027-03-30'],
      ['18:30 March 2027', ['en'], '2027-03-30'],
      ['Doors 18:30 March 13', ['en'], '2027-03-30'],
      ['March 18:30, 2027', ['en'], '2027-03-30'],
      ['Sat 18:30 · March', ['en'], '2027-03-30'],
      ['13 March 18:30 2027', ['en'], '2027-03-30'],
      ['klo 18.30, 12. maaliskuuta 2027', ['fi'], '2027-03-30'],
      ['Thu 18:30 March 2027', ['en'], '2027-03-18'],
      // Another year after a range end, a list, a month or a time.
      ['February 12–14, 2026'],
      ['Feb 12 - 14, 2026'],
      ['February 12 and 19, 2026'],
      ['Feb 12 & 13 2026'],
      ['February 12 – March 3, 2026'],
      ['February 12, 6 pm, 2026'],
      ['12 February, 18:00, 2026'],
      // Finnish words without Finnish among the locales.
      ['perjantai 12. helmikuuta 2027'],
      // A script with no spaces between words (a known gap).
      ['2027年2月12日', ['ja']],
    ];
    for (const [text, locales = ['en'], value = start] of missed) {
      expect(dateOnPage(value, normalDates(text), locales), `${value} on “${text}”`).toBe(false);
    }
    // The accepted looseness: a day and a month with no year, beside other
    // words; digits in the other order; a number before a day-first date,
    // also with a weekday before the range's second day.
    expect(dateOnPage(start, normalDates('Page 12, February issue'), ['en'])).toBe(true);
    expect(dateOnPage('2027-12-02', normalDates('12/02/2027'), ['en'])).toBe(true);
    expect(dateOnPage('2027-02-03', normalDates('Room 3, 12 February 2027'), ['en'])).toBe(true);
    expect(dateOnPage('2027-02-03', normalDates('Room 3, 12.2.2027'), ['en'])).toBe(true);
    expect(dateOnPage(start, normalDates('Room 12, Saturday 13 February 2027'), ['en'])).toBe(true);
    // A two-digit year after a month in words is no year: "18:00" reads the same.
    expect(dateOnPage(start, normalDates('Fri 12 Feb 26'), ['en'])).toBe(true);
  });

  it('reads a time of day as one word, and a date as normal() does (normalDates)', () => {
    for (const text of ['12.02.2027', '12.11. 2027', '12.11. 27', '2027-02-12T18:00']) {
      expect(normalDates(text), text).toBe(normal(text));
    }
    expect(normalDates('18:30')).toBe('18h30');
    expect(normalDates('18.30')).toBe('18h30');
  });

  it('reads the page\'s times and weekday ranges through the checks', () => {
    const event = (start: string, text: string) =>
      find({ target: { schema: { type: 'Event', props: { startDate: t(start) } } }, input: { facts: { h1: [], imagesWithoutAlt: [], text } } }, 'schema-not-on-page:startDate');
    expect(event('2027-03-30T18:30', 'Doors 18:30 · March 12, 2027')?.message).toMatch(/^Couldn't find the date/);
    expect(event('2027-02-12T18:00', 'Friday 12 – Saturday 13 February 2027')).toBeUndefined();
  });

  it('finds a date in a time element, in the value\'s own offset', () => {
    const start = '2027-02-12T18:00:00+02:00';
    expect(timeOnPage(start, ['2027-02-12T16:00:00Z'])).toBe(true);
    expect(timeOnPage(start, ['2027-02-12T16:00:00+00:00'])).toBe(true);
    expect(timeOnPage(start, ['2027-02-12 16:00Z'])).toBe(true);
    expect(timeOnPage(start, ['2027-02-11T23:30:00Z'])).toBe(true);
    expect(timeOnPage('2027-02-12T09:00:00-05:00', ['2027-02-11T23:30:00Z'])).toBe(false);
    expect(timeOnPage('2027-02-12', ['2027-02-12'])).toBe(true);
    // A value with no offset: the attribute's day as written.
    // A value with no offset: in the site's time zone, where the head prints
    // it; with no time zone known, the attribute's day as written.
    expect(timeOnPage('2027-07-31T01:30', ['2027-07-30T22:30:00Z'], 'Europe/Helsinki')).toBe(true);
    expect(timeOnPage('2027-07-30T01:30', ['2027-07-30T22:30:00Z'], 'Europe/Helsinki')).toBe(false);
    expect(timeOnPage('2027-07-31', ['2027-07-30T22:30:00Z'], 'Europe/Helsinki')).toBe(true);
    expect(timeOnPage('2027-02-12T18:00', ['2027-02-12T23:30:00-05:00'])).toBe(true);
    // Not a date: ignored.
    expect(timeOnPage('2027-02-12', ['PT2H', '2027-02'])).toBe(false);
    expect(timeOnPage(start, ['2027-02-13T12:00:00Z'])).toBe(false);
    // Through the checks: the text alone misses it, the element finds it.
    const event = (text: string, times?: string[]) =>
      find({ target: { schema: { type: 'Event', props: { startDate: t(start) } } }, input: { facts: { h1: [], imagesWithoutAlt: [], text, times } } }, 'schema-not-on-page:startDate');
    expect(event('2027年2月12日', ['2027-02-12T16:00:00Z'])).toBeUndefined();
    expect(event('2027年2月12日')).toBeDefined();
    expect(event('2027年2月12日', ['2027-02-14'])).toBeDefined();
  });

  it('passes the dialog\'s, the item\'s and the site\'s languages and English', () => {
    const page = (text: string, languageNames?: Record<string, string>) =>
      find({ target: { schema: { type: 'Event', props: { startDate: t('2027-02-12T18:00:00+02:00') } } }, input: { facts: { h1: [], imagesWithoutAlt: [], text }, languageNames } }, 'schema-not-on-page:startDate');
    try {
      // An English site with no country, and the reported finding's locale.
      for (const locale of ['en', 'en-FI']) {
        setDateLocale(locale);
        expect(page('Friday 12 February 2027, 18.00–20.30'), locale).toBeUndefined();
      }
      setDateLocale('en');
      expect(page('perjantai 12. helmikuuta 2027', { en: 'English', fi: 'Finnish' })).toBeUndefined();
      expect(page('perjantai 12. helmikuuta 2027', { en: 'English' })).toBeDefined();
    } finally {
      setDateLocale(undefined);
    }
  });

  it('names a date not found by its day, as the dialog writes every date', () => {
    const at = '2027-05-12T18:00';
    const issue = () => find({ target: { schema: { type: 'Event', props: { startDate: t(at) } } }, input: { facts: { h1: [], imagesWithoutAlt: [], text: 'Doors open soon.' } } }, 'schema-not-on-page:startDate');
    try {
      setDateLocale('en');
      // The field's inline issue is this one, by its jump.
      expect(issue()).toMatchObject({ message: "Couldn't find the date May 12, 2027 on this page", jump: { field: 'schema.props.startDate' } });
      setDateLocale('en-GB');
      expect(issue()?.message).toBe("Couldn't find the date 12 May 2027 on this page");
      // Another day that contains the day: the 2nd, where the page shows the 12th.
      const second = find({ target: { schema: { type: 'Event', props: { startDate: t('2027-02-02') } } }, input: { facts: { h1: [], imagesWithoutAlt: [], text: 'Friday 12 February 2027' } } }, 'schema-not-on-page:startDate');
      expect(second).toMatchObject({ severity: 'improve', message: "Couldn't find the date 2 February 2027 on this page" });
    } finally {
      setDateLocale(undefined);
    }
  });

  it('finds images by their file', () => {
    const on = (text: string, images: string[] = []): Setup['input'] => ({ facts: { h1: ['Pricing'], imagesWithoutAlt: [], text, images } });
    // An image by its file, whatever size the page shows it at.
    const image = { target: { schema: { type: 'Product', props: { image: { media: 'lamp' } } } } };
    const media = { lamp: { name: 'Oak lamp', thumb: '/files/styles/medium/public/oak-lamp.png.webp?itok=a', width: 1200, height: 1200 } };
    expect(find({ ...image, media, input: on('', ['/files/styles/large/public/oak-lamp.png.avif?itok=b']) }, 'schema-not-on-page:image')).toBeUndefined();
    expect(find({ ...image, media, input: on('', ['/files/other.png']) }, 'schema-not-on-page:image')?.message).toBe("Couldn't find the image “Oak lamp” on this page");
  });

  it('finds a price only next to a currency, with its period', () => {
    const graph = (offers: Record<string, unknown>) => ({
      head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [{ '@id': `${PAGE}#primary`, '@type': 'Product', name: 'Studio', offers: { '@type': 'Offer', ...offers } }] } }] },
      image: null,
      schema: { ...EMPTY_SCHEMA, type: 'Product' },
    });
    const price = (text: string, offers: Record<string, unknown> = { price: '2500', priceCurrency: 'EUR' }) =>
      find({ target: { schema: { type: 'Product', props: { offers_price: t('2500') } } }, resolved: graph(offers), input: { facts: { h1: [], imagesWithoutAlt: [], text } } }, 'schema-not-on-page:offers_price');
    expect(price('Studio: €2,500, paid once.')).toBeUndefined();
    expect(price('Studio 2.500 EUR')).toBeUndefined();
    // A number that is not next to a currency is not a price.
    expect(price('Trusted by 2,500 customers.')?.message).toBe("Couldn't find €2,500 on this page");
    // Shown per month, stored as a one-time price.
    expect(price('Studio €2,500 / month')).toMatchObject({
      message: "Couldn't find €2,500 as a one-time price on this page: it says €2,500 a month.",
      // Billed is where that is said.
      detail: 'If it is paid every month or year, say so in Billed.',
      jump: { field: 'schema.props.billing' },
    });
    // Billed every month: found.
    expect(price('Studio €2,500 / month', { price: '2500', priceCurrency: 'EUR', priceSpecification: { billingDuration: 'P1M' } })).toBeUndefined();
    // The same amount in another currency: said, and Currency is where it is fixed.
    expect(price('Studio $2,500')).toMatchObject({
      message: "Couldn't find €2,500 on this page: it says $2,500.",
      jump: { field: 'schema.props.offers_priceCurrency' },
    });
    // A draft that is not a number is not compared: no "NaN".
    expect(find({ target: { schema: { type: 'Product', props: { offers_price: t('Euro89') } } }, resolved: graph({ price: '89', priceCurrency: 'EUR' }), input: { facts: { h1: [], imagesWithoutAlt: [], text: 'Nothing' } } }, 'schema-not-on-page:offers_price')).toBeUndefined();
  });

  it('lists the page\'s own images first, then those picked in this session', () => {
    const item = (uuid: string, file: string) => ({ uuid, thumb: `/files/styles/thumbnail/public/${file}.webp?itok=x` });
    const items = [item('a', 'logo.png'), item('b', 'picked.png'), item('c', 'hero.jpg'), item('d', 'other.png')];
    const ranked = rankImages(items, ['/files/styles/large/public/hero.jpg?itok=y'], ['b']);
    expect(ranked.map((one) => one.uuid)).toEqual(['c', 'b', 'a', 'd']);
    // Nothing on the page, nothing picked: the library's order.
    expect(rankImages(items, [], []).map((one) => one.uuid)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('a feature that needs an image offers the chooser and shows the field', () => {
    const image = find(
      { target: { schema: { type: 'Product' } }, resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, type: 'Product', features: [{ feature: 'merchant-listing', node: `${PAGE}#primary`, verdict: 'needs', missing: [{ path: 'image', prop: 'image' }] }] } } },
      'feature-needs:image',
    );
    expect(image).toMatchObject({ fix: { label: 'Choose an image' }, jump: { field: 'schema.props.image' } });
  });

  it('checks hand-added items: text nobody can see, reviews of yourself, ratings', () => {
    const hand = (items: Record<string, unknown>[], rules: Resolved['schema']['rules'] = [], text = 'Pricing Simple plans for teams.') =>
      checks(input({
        target: { schema: { custom: JSON.stringify(items) } },
        resolved: {
          head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [{}, {}, {}, ...items] } }] },
          image: null,
          schema: { ...EMPTY_SCHEMA, nodes: items.map((item, at) => ({ id: typeof item['@id'] === 'string' ? PAGE + item['@id'] : null, type: String(item['@type']), origin: 'hand' as const, item: at, at: at + 3 })), rules },
        },
        input: { facts: { h1: [], imagesWithoutAlt: [], text } },
      }));
    const faq = { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Is the shade dimmable?', acceptedAnswer: { '@type': 'Answer', text: 'Yes.' } }] };
    const hidden = hand([faq]).find((issue) => issue.id === 'hand-hidden:0');
    expect(hidden).toMatchObject({ severity: 'fix', message: 'Couldn’t find the question “Is the shade dimmable?” on this page'.replace('’', "'"), recheck: 'Check again' });
    // Leaving it out lists it, and keeps the JSON-LD; an item without an
    // @id is given one first.
    const fix = hidden!.fix as { apply(values: SeoValues): SeoValues; undo(values: SeoValues): string };
    const left = fix.apply({ schema: { custom: JSON.stringify([faq]) } });
    expect(left.schema?.skip).toEqual(['#faqpage']);
    expect(JSON.parse(left.schema!.custom!)[0]).toEqual({ '@id': '#faqpage', ...faq });
    // The bar says so, wherever the fix is pressed.
    expect(fix.undo({ schema: { custom: JSON.stringify([faq]) } })).toBe('Gave the item the id #faqpage so it can be left out.');
    const named = hand([{ '@id': '#faq', ...faq }]).find((issue) => issue.id === 'hand-hidden:0')!.fix as typeof fix;
    expect(named.undo({ schema: { custom: JSON.stringify([{ '@id': '#faq', ...faq }]) } })).toBe('Left out until it is on the page');
    // An unsent edit moved it: the item the report named is still the one
    // left out, by its id.
    expect(named.apply({ schema: { custom: JSON.stringify([{ '@type': 'Thing' }, { '@id': '#faq', ...faq }]) } }).schema?.skip).toEqual(['#faq']);
    // The JSON-LD no longer holds it: no fix that would do nothing.
    const gone = checks(input({
      target: { schema: { custom: JSON.stringify([{ '@type': 'Thing' }]) } },
      resolved: {
        head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [{}, {}, {}, faq] } }] },
        image: null,
        schema: { ...EMPTY_SCHEMA, nodes: [{ id: null, type: 'FAQPage', origin: 'hand' as const, item: 0, at: 3 }] },
      },
      input: { facts: { h1: [], imagesWithoutAlt: [], text: 'Pricing' } },
    })).find((issue) => issue.id === 'hand-hidden:0');
    expect(gone).toBeDefined();
    expect(gone!.fix).toBeUndefined();
    // On the page: nothing to fix.
    expect(ids(hand([faq], [], 'Is the shade dimmable? Yes.'))).not.toContain('hand-hidden:0');

    // Reviews of your own organization are to fix; the rules come from the server.
    const own = hand([{ '@type': 'Review', name: 'Pricing' }], [{ rule: 'own_reviews', item: 0, node: null }]);
    expect(own.find((issue) => issue.id === 'hand-reviews:0')).toMatchObject({ severity: 'fix', message: 'No review stars for reviews of your own organization.' });
    // Two of them are told apart: a review by its author, else by its name.
    const two = hand([{ '@type': 'Review', author: { '@type': 'Person', name: 'Ann' } }, { '@type': 'Review', name: 'Pricing' }], [{ rule: 'own_reviews', item: 0, node: null }, { rule: 'own_reviews', item: 1, node: null }]);
    expect(two.filter((issue) => issue.id.startsWith('hand-reviews:')).map((issue) => issue.detail?.split(':')[0])).toEqual(['The review by Ann', 'Pricing']);
    // Reviews added as details to the identity and the page: two rows, each
    // opening its own Add details sheet.
    const added = hand([], [{ rule: 'own_reviews', item: -1, node: 'https://www.example.com/#identity' }, { rule: 'own_reviews', item: -1, node: `${PAGE}#webpage` }]).filter((issue) => issue.id.startsWith('hand-reviews:'));
    expect(added.map((issue) => issue.id)).toEqual(['hand-reviews:-1:#identity', 'hand-reviews:-1:#webpage']);
    expect(added.map((issue) => issue.detail?.split(':')[0])).toEqual(["Your site's organization", 'This page']);
    expect(added.map((issue) => issue.jump)).toEqual([
      { scope: 'site', field: 'schema.extend.#identity', tab: 'schema' },
      { scope: 'target', field: 'schema.extend.#webpage', tab: 'schema' },
    ]);
    // A second identity points at the identity by its full address.
    const copy = hand([{ '@type': 'Organization', name: 'Pricing' }], [{ rule: 'second_identity', item: 0, node: null }]);
    expect(copy.find((issue) => issue.id === 'hand-identity:0')?.detail).toBe('This is your site\'s organization. Point to it with “@id”: “https://www.example.com/#identity” instead.');
    // A reference to an item of the site that is not here, and an address
    // that is not a full one.
    const dangling = hand([{ '@type': 'Thing', name: 'Pricing' }], [{ rule: 'dangling', item: 0, node: null, value: 'https://www.example.com/#logo' }]);
    expect(dangling.find((issue) => issue.id.startsWith('hand-dangling:0'))).toMatchObject({ severity: 'improve', message: "Points to https://www.example.com/#logo, which isn't on this page" });
    const relative = hand([{ '@type': 'Thing', name: 'Pricing' }], [{ rule: 'relative', item: 0, node: null, value: '/about' }]);
    expect(relative.find((issue) => issue.id.startsWith('hand-relative:0'))).toMatchObject({ severity: 'improve', message: 'Use a full address for “/about”' });
    // A rating the page never shows.
    const rating = hand([{ '@type': 'AggregateRating', name: 'Pricing', ratingValue: '4.8', reviewCount: '12' }], [], 'Pricing Rated 4,8 by 12 people.');
    expect(ids(rating).filter((id) => id.startsWith('hand-rating'))).toEqual([]);
    expect(hand([{ '@type': 'AggregateRating', name: 'Pricing', ratingValue: '4.8' }]).find((issue) => issue.id.startsWith('hand-rating'))?.message).toBe("Couldn't find the rating 4.8 on this page");
    // A value that is not a plain number is looked for as written, never run
    // as a pattern.
    for (const value of ['(4.5', '*4', '[5', '4.5.1']) {
      const odd = hand([{ '@type': 'AggregateRating', name: 'Pricing', ratingValue: value }]);
      expect(odd.find((issue) => issue.id.startsWith('hand-rating'))?.message).toBe(`Couldn't find the rating ${value} on this page`);
    }
    expect(ids(hand([{ '@type': 'AggregateRating', name: 'Pricing', ratingValue: '(4.5' }], [], 'Pricing Rated (4,5) by many.')).filter((id) => id.startsWith('hand-rating'))).toEqual([]);
  });

  it('compares values from components with the page, and lists skipped components to builders', () => {
    const report = (schema: Partial<Resolved['schema']>, extra: Partial<ChecksInput> = {}) =>
      checks(input({ resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, ...schema } }, input: extra }));
    // A plan the pricing table holds with its display switched off.
    const plans = { sources: { offers_price: 'component' as const }, from_components: { name: { label: 'Pricing table', value: 'Starter' } } };
    const product = checks(
      input({ target: { schema: { type: 'Product' } }, resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, ...plans, type: 'Product' } } }),
    );
    expect(product.find((issue) => issue.id === 'schema-component-not-on-page:name')).toMatchObject({
      severity: 'improve',
      message: "Couldn't find “Starter” on this page",
      detail: 'It comes from the Pricing table component. Put it on the page, or change the text in the component. Structured data should describe what visitors see.',
      // Show lands on the detail it fills.
      jump: { field: 'schema.props.name' },
    });
    // A web page has no field for it: no Show that leads nowhere.
    const elsewhere = report(plans).find((issue) => issue.id === 'schema-component-not-on-page:name');
    expect(elsewhere).toMatchObject({ severity: 'improve' });
    expect(elsewhere?.jump).toBeUndefined();
    expect(report(plans, { facts: { h1: ['Pricing'], imagesWithoutAlt: [], text: 'Pricing Starter €10 a month' } }).map((issue) => issue.id)).not.toContain('schema-component-not-on-page:name');
    // Without the page's text, nothing is compared.
    expect(report(plans, { facts: null }).map((issue) => issue.id)).not.toContain('schema-component-not-on-page:name');

    const skipped_parts: SkippedPart[] = [
      { uuid: 'a', component: 'js.pricing', label: 'Pricing table', owner: 'page', reason: 'prop-missing', prop: 'monthlyPrice', version: '3e9baf3c7cc35f84' },
      { uuid: 'b', component: 'js.hero', label: 'Hero', owner: 'page', reason: 'error' },
      { uuid: 'c', component: 'p13n.case', label: 'Personalization Case', owner: 'page', reason: 'personalized' },
      { uuid: 'd', component: 'js.card', label: 'Card', owner: 'page', reason: 'cacheability' },
      { uuid: 'e', component: 'js.card', label: 'Card', owner: 'page', reason: 'access', prop: 'title' },
      { uuid: '', component: '', label: '', reason: 'error' },
      // The breadcrumb builder failed: no component to name.
      { uuid: '', component: 'breadcrumb', label: '', reason: 'error' },
    ];
    const rows = report({ skipped_parts }).filter((issue) => issue.id.startsWith('component-skipped:'));
    // Something to know, never counted: nothing in this dialog changes them.
    // A renamed prop names the component, where it is and the prop in words;
    // never the version.
    // One statement each: what is left out, and where; the reason and the
    // remedy in the detail, the component named once.
    expect(rows.map((issue) => [issue.severity, issue.message, issue.detail])).toEqual([
      ['info', "The Pricing table's monthly price on this page is left out", 'The component is an older version without “Monthly price”. Replace it with the current version.'],
      ['info', "The Hero on this page couldn't be read", 'Details are in the site log. The rest of the page is described as usual.'],
      ['info', 'The Card on this page is left out', 'What it shows changes for each visitor, or over time.'],
      // What visitors can't see: the outcome, never "publish the prop".
      ['info', "The Card's title on this page is left out", "Visitors can't see it."],
      ['info', "This page's components couldn't be read", 'Details are in the site log. The rest of the page is described as usual.'],
      ['info', "This page's breadcrumb trail couldn't be read", 'Details are in the site log. The rest of the page is described as usual.'],
    ]);
    expect(rows[0].id).toBe('component-skipped:js.pricing:prop-missing:monthlyPrice:page');
    // Copies of one component skipped for one reason: one row with the count.
    const cards: SkippedPart[] = ['f', 'g', 'h'].map((uuid) => ({ uuid, component: 'js.card', label: 'Card', owner: 'page', reason: 'access', prop: 'image' }));
    const broken: SkippedPart[] = ['i', 'j'].map((uuid) => ({ uuid, component: 'js.card', label: 'Card', owner: 'page', reason: 'error' }));
    const older: SkippedPart[] = ['k', 'l', 'm', 'n'].map((uuid) => ({ uuid, component: 'js.card', label: 'Card', owner: 'page', reason: 'prop-missing', prop: 'title', version: uuid }));
    expect(
      report({ skipped_parts: [...cards, ...broken, ...older] })
        .filter((issue) => issue.id.startsWith('component-skipped:'))
        .map((issue) => [issue.message, issue.detail]),
    ).toEqual([
      ["The Card's image on this page is left out in 3 places", "Visitors can't see it."],
      ["The Card on this page couldn't be read in 2 places", 'Details are in the site log. The rest of the page is described as usual.'],
      ["The Card's title on this page is left out in 4 places", 'The components are older versions without “Title”. Replace them with the current version.'],
    ]);
    // One component skipped in two places: a row for each place, each saying
    // where.
    expect(
      report(
        {
          skipped_parts: [
            { uuid: 'p', component: 'js.card', label: 'Card', owner: 'item', reason: 'cacheability' },
            { uuid: 'q', component: 'js.card', label: 'Card', owner: 'template', reason: 'cacheability' },
            { uuid: 'r', component: 'js.card', label: 'Card', owner: 'template', reason: 'access', prop: 'image' },
          ],
        },
        { scope: 'template', typeLabel: 'Article' },
      )
        .filter((issue) => issue.id.startsWith('component-skipped:'))
        .map((issue) => issue.message),
    ).toEqual(['The Card on this article is left out', 'The Card in the Article template is left out', "The Card's image in the Article template is left out"]);
    // Where it is placed, in words.
    const placed = (owner: SkippedPart['owner']) =>
      report({ skipped_parts: [{ uuid: 'o', component: 'js.card', label: 'Card', owner, reason: 'prop-missing', prop: 'title' }] }, { scope: 'template', typeLabel: 'Article' }).find((issue) =>
        issue.id.startsWith('component-skipped:'),
      )?.message;
    expect(placed('template')).toBe("The Card's title in the Article template is left out");
    expect(placed('item')).toBe("The Card's title on this article is left out");
    // The trail of the article previewed is that article's own.
    expect(
      report({ skipped_parts: [{ uuid: '', component: 'breadcrumb', label: '', reason: 'error' }] }, { scope: 'template', typeLabel: 'Article' }).find((issue) =>
        issue.id.startsWith('component-skipped:'),
      )?.message,
    ).toBe("This article's breadcrumb trail couldn't be read");
    // A trail that expires is left out, as a component that would is.
    expect(
      report({ skipped_parts: [{ uuid: '', component: 'breadcrumb', label: '', reason: 'cacheability' }] }).find((issue) => issue.id.startsWith('component-skipped:')),
    ).toMatchObject({ message: "This page's breadcrumb trail is left out", detail: 'What it shows changes for each visitor, or over time.' });
    // Only for those who can change the site's settings.
    expect(report({ skipped_parts }, { can: { target: true, site: false } }).filter((issue) => issue.id.startsWith('component-skipped:'))).toEqual([]);
    // A trail added by hand with one item: what it needs, and where.
    const handTrail = { '@type': 'BreadcrumbList', '@id': `${PAGE}#trail`, itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Team' }] };
    const needsRow = checks(
      input({
        resolved: {
          head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [handTrail] } }] },
          image: null,
          schema: { ...EMPTY_SCHEMA, features: [{ feature: 'breadcrumb', node: `${PAGE}#trail`, verdict: 'needs', missing: [{ path: 'itemListElement.name', rule: 0 }] }] },
        },
      }),
    ).find((issue) => issue.id.startsWith('feature-needs:'));
    expect(needsRow).toMatchObject({ message: 'Add a second named item to your breadcrumb trail', detail: 'You added this breadcrumb trail by hand. It can show in results once it has one.' });
    // The page's own trail has two crumbs or more: it can show, and is no row.
    const trail = report({ features: [{ feature: 'breadcrumb', node: `${PAGE}#breadcrumb`, verdict: 'ready' }] });
    expect(trail.filter((issue) => /breadcrumb/.test(issue.id) || /Breadcrumb/.test(issue.message))).toEqual([]);
    // A top-level page has no trail, and nothing is said about one.
    expect(report({ features: [] }).filter((issue) => /breadcrumb/i.test(`${issue.id} ${issue.message} ${issue.detail ?? ''}`))).toEqual([]);
    // Trails pasted by hand without an @id: each found by its place in the
    // graph, each its own row.
    const pasted = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Careers' }] };
    const pastedRows = checks(
      input({
        resolved: {
          head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [pasted, pasted] } }] },
          image: null,
          schema: {
            ...EMPTY_SCHEMA,
            features: [0, 1].map((at) => ({ feature: 'breadcrumb', node: null, at, verdict: 'needs' as const, missing: [{ path: 'itemListElement.name', rule: 0 }] })),
          },
        },
      }),
    ).filter((issue) => issue.id.startsWith('feature-needs:'));
    expect(pastedRows.map((issue) => issue.id)).toEqual(['feature-needs:0:itemListElement.name', 'feature-needs:1:itemListElement.name']);
    expect(pastedRows[0]).toMatchObject({ message: 'Add a second named item to your breadcrumb trail', detail: 'You added this breadcrumb trail by hand. It can show in results once it has one.' });
    // A trail with no named item: said the same way, for named items.
    const empty = { '@type': 'BreadcrumbList', itemListElement: [] };
    const emptyVerdict = { feature: 'breadcrumb', node: null, at: 0, verdict: 'needs' as const, missing: [{ path: 'itemListElement.name' }, { path: 'itemListElement.name', rule: 0 }] };
    const emptyRow = checks(
      input({
        resolved: {
          head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [empty] } }] },
          image: null,
          schema: { ...EMPTY_SCHEMA, features: [emptyVerdict] },
        },
      }),
    ).filter((issue) => issue.id.startsWith('feature-needs:'));
    expect(emptyRow).toHaveLength(1);
    expect(emptyRow[0]).toMatchObject({ message: 'Add named items to your breadcrumb trail', detail: 'You added this breadcrumb trail by hand. It can show in results once it has two.' });

    // A trail added by hand beside the page's own: the two compete, and the
    // one added by hand is to remove. Its names need not be on the page: a
    // trail is the page's place in the site.
    const own = { '@type': 'BreadcrumbList', '@id': `${PAGE}#breadcrumb`, itemListElement: [] };
    const ownNode = { id: `${PAGE}#breadcrumb`, type: 'BreadcrumbList', origin: 'page' as const, at: 0 };
    const both = (scope: 'page' | 'template', items: Record<string, unknown>[] = [pasted]) =>
      checks(
        input({
          target: { schema: { custom: JSON.stringify(items) } },
          resolved: {
            head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [own, ...items] } }] },
            image: null,
            schema: {
              ...EMPTY_SCHEMA,
              nodes: [ownNode, ...items.map((_, item) => ({ id: null, type: 'BreadcrumbList', origin: 'hand' as const, item, at: item + 1 }))],
              // What it would need is not asked for: it is not needed.
              features: [{ feature: 'breadcrumb', node: `${PAGE}#breadcrumb`, verdict: 'ready' }, ...items.map((_, item) => ({ feature: 'breadcrumb', node: null, at: item + 1, verdict: 'needs' as const, missing: [{ path: 'itemListElement.name', rule: 0 }] }))],
            },
          },
          input: { facts: { h1: [], imagesWithoutAlt: [], text: 'Pricing' }, scope, typeLabel: 'Article' },
        }),
      );
    const second = both('page').find((issue) => issue.id.startsWith('hand-trail:'));
    expect(second).toMatchObject({
      severity: 'improve',
      message: 'Remove the breadcrumb trail added by hand',
      detail: 'This page already describes its trail, from where it sits in your site.',
      jump: { scope: 'target', tab: 'schema', field: 'schema.custom' },
      fix: { label: 'Remove it' },
    });
    expect(both('template').find((issue) => issue.id.startsWith('hand-trail:'))?.detail).toBe('This article already describes its trail, from where it sits in your site.');
    expect(both('page').map((issue) => issue.id)).not.toContain('hand-hidden:0');
    expect(both('page').filter((issue) => issue.id.startsWith('feature-needs:'))).toEqual([]);
    // One click removes it, the rest of the JSON-LD kept as written, and the
    // bar says what was done.
    const removal = second!.fix as { apply(values: SeoValues): SeoValues; undo(values: SeoValues): string };
    const faq = { '@type': 'FAQPage', name: 'Questions' };
    expect(removal.apply({ schema: { custom: JSON.stringify([pasted]) } }).schema?.custom).toBe('');
    expect(JSON.parse(removal.apply({ schema: { custom: JSON.stringify([pasted, faq]) } }).schema!.custom!)).toEqual([faq]);
    expect(removal.undo({})).toBe('Removed the breadcrumb trail added by hand');
    // The JSON-LD no longer holds it: no fix that would do nothing.
    expect(
      checks(
        input({
          target: { schema: { custom: JSON.stringify([faq]) } },
          resolved: {
            head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [own, pasted] } }] },
            image: null,
            schema: { ...EMPTY_SCHEMA, nodes: [ownNode, { id: null, type: 'BreadcrumbList', origin: 'hand', item: 0, at: 1 }] },
          },
        }),
      ).find((issue) => issue.id.startsWith('hand-trail:'))?.fix,
    ).toBeUndefined();
    // Two of them are told apart by their crumbs.
    const jobs = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Jobs' }, { '@type': 'ListItem', position: 2, name: 'Open roles' }] };
    expect(both('page', [pasted, jobs]).filter((issue) => issue.id.startsWith('hand-trail:')).map((issue) => issue.message)).toEqual([
      'Remove the breadcrumb trail “Careers” added by hand',
      'Remove the breadcrumb trail “Jobs › Open roles” added by hand',
    ]);
    // Without the page's own trail (a top-level page), none.
    expect(
      checks(
        input({
          target: { schema: { custom: JSON.stringify([pasted]) } },
          resolved: {
            head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [pasted] } }] },
            image: null,
            schema: { ...EMPTY_SCHEMA, nodes: [{ id: null, type: 'BreadcrumbList', origin: 'hand', item: 0, at: 0 }] },
          },
        }),
      ).some((issue) => issue.id.startsWith('hand-trail:')),
    ).toBe(false);
    // Each row is keyed by its trail, not its place: when the first goes,
    // the second keeps its row (and the focus on it).
    const trailIds = (items: Record<string, unknown>[]) => both('page', items).filter((issue) => issue.id.startsWith('hand-trail:')).map((issue) => issue.id);
    const [, jobsId] = trailIds([pasted, jobs]);
    expect(trailIds([jobs])).toEqual([jobsId]);
    // Two alike are still two rows.
    expect(new Set(trailIds([jobs, jobs])).size).toBe(2);
    // A trail inside another item added by hand keeps its verdict and its
    // row: it is no top-level trail to remove.
    const about = { '@type': 'AboutPage', '@id': `${PAGE}#about`, breadcrumb: jobs };
    const nested = checks(
      input({
        target: { schema: { custom: JSON.stringify([about]) } },
        resolved: {
          head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': [own, about] } }] },
          image: null,
          schema: {
            ...EMPTY_SCHEMA,
            nodes: [ownNode, { id: `${PAGE}#about`, type: 'AboutPage', origin: 'hand', item: 0, at: 1 }],
            features: [{ feature: 'breadcrumb', node: `${PAGE}#breadcrumb`, verdict: 'ready' }, { feature: 'breadcrumb', node: `${PAGE}#about`, verdict: 'needs', missing: [{ path: 'itemListElement.name', rule: 0 }] }],
          },
        },
      }),
    );
    expect(nested.some((issue) => issue.id.startsWith('hand-trail:'))).toBe(false);
    expect(nested.some((issue) => issue.id.startsWith('feature-needs:'))).toBe(true);
  });

  it('words what became of hand-added JSON-LD and added details', () => {
    const report = (schema: Partial<Resolved['schema']>, target: SeoValues = {}, extra: Partial<ChecksInput> = {}) =>
      checks(input({ target, resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, ...schema } }, input: extra }));
    // A price clash: the page's own value is used.
    const clash = report({ type: 'Product', clashes: [{ node: '#primary', path: 'offers.price', prop: 'offers_price' }] }, { schema: { type: 'Product', extend: { '#primary': '{"offers": {"price": 79}}' } } });
    expect(clash.find((issue) => issue.id.startsWith('extend-clash:'))).toMatchObject({ severity: 'improve', message: "“offers.price” comes from the Price field, so the added value isn't used", jump: { field: 'schema.extend.#primary' } });
    expect(report({ clashes: [{ node: '#identity', path: 'name' }] }).find((issue) => issue.id.startsWith('extend-clash:'))).toMatchObject({ message: "“name” comes from the site settings, so the added value isn't used", jump: { scope: 'site' } });
    // A byline inside text: listed to improve, the sheet's amber.
    const inside = report({}, { schema: { custom: '{"@type": "Book", "name": "By {field.field_byline}"}' } });
    expect(inside.find((issue) => issue.id.startsWith('hand-inside:'))).toMatchObject({ severity: 'improve', message: 'This name is only filled when it is the whole value.' });
    expect(ids(report({}, { schema: { custom: '{"@type": "Book", "name": "{field.field_byline}"}' } })).filter((id) => id.startsWith('hand-inside'))).toEqual([]);
    // A review without a score.
    const empty = checks(input({
      target: { schema: { custom: '{"@type": "Review", "reviewRating": {"@type": "Rating", "ratingValue": "{field.field_score}"}}' } },
      sources: [field('field_score', 'Score', { kinds: ['number'], status: 'empty', value: '' })],
      resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, empty: [{ path: 'reviewRating.ratingValue', item: 0, name: 'field_score', status: 'empty' }] } },
      input: { scope: 'template', typeLabel: 'Book review' },
    }));
    expect(empty.find((issue) => issue.id.startsWith('hand-empty:'))).toMatchObject({ severity: 'improve', message: 'No Score for this book review, so its rating is left out.', jump: { field: 'schema.custom', at: { item: 0, path: 'reviewRating.ratingValue' } } });
    // The server names a field link with its prefix, and a node by its address.
    const named = checks(input({
      target: { schema: { custom: '{"@type": "Review", "reviewRating": {"@type": "Rating", "ratingValue": "{field.field_score}"}, "itemReviewed": {"@id": "#primary"}}' } },
      sources: [field('field_score', 'Score', { kinds: ['number'], status: 'empty', value: '' })],
      resolved: {
        head: { title: '', meta: [], link: [], script: [] },
        image: null,
        schema: { ...EMPTY_SCHEMA, empty: [{ path: 'reviewRating.ratingValue', item: 0, name: 'field.field_score', status: 'empty' }, { path: 'itemReviewed', item: 0, name: 'https://site.example/node/92#primary', status: 'absent' }] },
      },
      input: { scope: 'template', typeLabel: 'Product' },
    })).filter((issue) => issue.id.startsWith('hand-empty:'));
    expect(named.map((issue) => issue.message)).toEqual(['No Score for this product, so its rating is left out.', "The product isn't output here, so its item reviewed is left out."]);
    // Too much: to fix, with the other tags still output.
    expect(report({ over: true }).find((issue) => issue.id === 'hand-over')).toMatchObject({ severity: 'fix', message: 'Your own JSON-LD was left out: the structured data would be over 256 KB.', detail: expect.stringContaining('The other tags are still output.') });
    expect(report({ unencodable: true }, { schema: { custom: '{"@type": "Thing"}' } }).find((issue) => issue.id === 'schema-unencodable')).toMatchObject({ severity: 'fix', detail: 'The other tags are still output. Check your own JSON-LD and added details.' });
    // No address on a host no visitor reaches: one issue to fix, in an
    // editor's words, pointing at the status report; no setting named.
    expect(report({ unaddressed: true }).filter((issue) => issue.id === 'unaddressed')).toEqual([
      expect.objectContaining({
        severity: 'fix',
        message: 'Page addresses are left out',
        detail: "Visitors can't reach the site's public address, so links to this page, share links, language links and structured data are left out. An administrator can fix this; the status report says how.",
      }),
    ]);
    expect(ids(report({}))).not.toContain('unaddressed');
    // A main thing not used.
    expect(report({ main: { id: `${PAGE}#x`, ignored: 'kind' } }).find((issue) => issue.id === 'hand-main-kind')?.severity).toBe('info');
    expect(report({ main: { id: `${PAGE}#x`, ignored: 'absent' } }).find((issue) => issue.id === 'hand-main-absent')?.severity).toBe('improve');
    // French without the rating: good to know.
    const french = report({}, {}, { source: { language: 'English', count: 2 } });
    expect(french.find((issue) => issue.id === 'hand-translation')).toMatchObject({ severity: 'info', message: "The English version has 2 hand-added items this translation doesn't.", jump: { scope: 'target', field: 'schema.custom', tab: 'schema' } });
    expect(ids(report({}, { schema: { custom: '{"@type": "Thing"}' } }, { source: { language: 'English', count: 2 } }))).not.toContain('hand-translation');
    // Stored before a rule, and left unsaved in the sheet.
    expect(report({}, {}, { refused: 'ratingValue: this number is too large to use.' }).find((issue) => issue.id === 'hand-refused')).toMatchObject({ severity: 'fix', detail: 'ratingValue: this number is too large to use.' });
    expect(report({}, {}, { unsaved: true }).find((issue) => issue.id === 'hand-unsaved')).toMatchObject({ severity: 'fix', message: 'Not saved: your own JSON-LD has a problem' });
    // A clash opens the added details on its value.
    expect(clash.find((issue) => issue.id.startsWith('extend-clash:'))?.jump?.at).toEqual({ item: 0, path: 'offers.price' });
  });

  it('names what a site setting needs, by its own feature, for those who may set it', () => {
    const logo = (can = true) =>
      checks(input({
        resolved: {
          head: { title: '', meta: [], link: [], script: [] },
          image: null,
          schema: { ...EMPTY_SCHEMA, features: [{ feature: 'organization-logo', node: 'https://www.example.com/#identity', verdict: 'needs', missing: [{ path: 'logo.width', site: 'identity.logo', rule: 0 }] }] },
        },
        input: { can: { target: true, site: can } },
      })).find((issue) => issue.id.startsWith('feature-needs:'));
    expect(logo()).toMatchObject({ severity: 'improve', message: 'Add a logo at least 112 pixels wide for the logo in results', jump: { scope: 'site', field: 'identity.logo' } });
    // Without the right to change the site, nothing to count.
    expect(logo(false)).toBeUndefined();
  });

  it('says an unknown stored kind, a product named after its page, and no search feature', () => {
    const schema = (over: Partial<Resolved['schema']>, values: SeoValues, more: Partial<ChecksInput> = {}, graph: Record<string, unknown>[] = []) =>
      checks(input({
        target: values,
        resolved: { head: { title: '', meta: [], link: [], script: [{ type: 'application/ld+json', textContent: { '@graph': graph } }] }, image: null, schema: { ...EMPTY_SCHEMA, ...over } },
        input: more,
      }));
    const unknown = schema({ unknown_type: 'Movie' }, { schema: { type: 'Movie' } }).find((issue) => issue.id === 'schema-unknown');
    expect(unknown).toMatchObject({ severity: 'improve', message: 'Choose what this page is', jump: { field: 'schema.type' } });
    expect(unknown?.detail).toContain('“Movie”');

    // A product named after its page title: on a page, to improve.
    const product = (name: string, more: Partial<ChecksInput> = {}) =>
      schema({ type: 'Product' }, { schema: { type: 'Product' } }, more, [{ '@type': 'Product', '@id': `${PAGE}#primary`, name }]).find((issue) => issue.id === 'schema-name-title');
    expect(product('Pricing')).toMatchObject({ severity: 'improve', message: 'Give the product its own name', jump: { field: 'schema.props.name' } });
    expect(product('Studio membership')).toBeUndefined();
    // On a template the name follows each item's own title, which is right.
    expect(product('Pricing', { scope: 'template', typeLabel: 'Product' })).toBeUndefined();

    // No search feature for a kind that has one: good to know, not counted.
    const none = schema({ type: 'Service', features: [{ feature: null, node: null, verdict: 'none' }] }, { schema: { type: 'Service' } }).filter((issue) => issue.id === 'feature-none');
    expect(none).toMatchObject([{ severity: 'info', message: 'No search feature for plans for a service' }]);
    expect(countIssues(none)).toBe(0);
    // A web page says nothing about it.
    expect(ids(schema({ features: [{ feature: null, node: null, verdict: 'none' }] }, {}))).not.toContain('feature-none');
    // While the head carries no address, no structured data is sent: the
    // address issue says so, and nothing claims it still tells anything.
    const unaddressed = ids(schema({ type: 'Service', unaddressed: true, features: [{ feature: null, node: null, verdict: 'none' }] }, { schema: { type: 'Service' } }));
    expect(unaddressed).toContain('unaddressed');
    expect(unaddressed).not.toContain('feature-none');
  });

  it('asks once for what withholds a node or a group, with an article', () => {
    const schema = (type: string, over: Partial<Resolved['schema']>, values: Omit<NonNullable<SeoValues['schema']>, 'type'> = {}) =>
      checks(input({
        target: { schema: { type, ...values } },
        resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, type, ...over } },
      }));
    const main = 'https://www.example.com/pricing#primary';
    // A job with no employer: one row, to fix, never again to improve.
    const job = schema('JobPosting', {
      withheld: { missing: ['hiringOrganization'], dropped: [], node: {} },
      features: [{ feature: 'job-posting', node: main, verdict: 'needs', missing: [{ path: 'hiringOrganization.name', prop: 'hiringOrganization_name' }] }],
    });
    expect(job.filter((issue) => /employer/i.test(issue.message))).toMatchObject([{ id: 'schema-required:hiringOrganization', severity: 'fix', message: 'Add an employer' }]);
    // The sentence asks for what Checks asks for, in the same words.
    expect(notYetText(REGISTRY, RULES, 'JobPosting', ['description', 'hiringOrganization'])).toBe('Not a job posting yet: it needs a description and an employer.');
    // Someone else without a name: asked by its group's row, not again in
    // Also helps.
    const organizer = schema('Event', {
      incomplete: [{ group: 'organizer', missing: ['organizer_name'] }],
      features: [{ feature: 'event', node: main, verdict: 'ready', helps: [{ path: 'organizer.name', prop: 'organizer_name' }, { path: 'endDate', prop: 'endDate' }] }],
    }, { props: { organizer_url: { text: 'https://hall.example.org/' } } });
    expect(organizer.filter((issue) => /organizer/i.test(issue.message)).map((issue) => issue.id)).toEqual(['schema-incomplete:organizer']);
    expect(organizer.find((issue) => issue.id === 'feature-helps:event')?.message).toBe('Also helps the event result: Ends.');
    // A venue that is set, without its name: the part, by its own name.
    const venue = schema('Event', {
      features: [{ feature: 'event', node: main, verdict: 'ready', helps: [{ path: 'location.name', prop: 'location_name' }] }],
    }, { props: { location_address_addressLocality: { text: 'Helsinki' } } });
    expect(venue.find((issue) => issue.id === 'feature-helps:event')?.message).toBe("Also helps the event result: the venue's name.");
  });

  it('says what was left out of a node: groups, items, names, defaults, pairs and pay', () => {
    const schema = (type: string, over: Partial<Resolved['schema']>, values: SeoValues = {}) =>
      checks(input({
        target: { schema: { type, ...values } },
        resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, type, ...over } },
      }));
    const find = (issues: ReturnType<typeof checks>, id: string) => issues.find((issue) => issue.id === id);
    // A venue without a country: to improve, with why.
    const venue = schema('Event', { incomplete: [{ group: 'location_address', missing: ['location_address_addressCountry'] }] });
    expect(find(venue, 'schema-incomplete:location_address')).toMatchObject({
      severity: 'improve',
      message: "Add the country to the venue's address",
      detail: 'An address needs a street or city, and a country.',
      jump: { field: 'schema.props.location_address_addressCountry' },
    });
    // Items left out: private and hidden ones to improve, over the limit good to know.
    const items = schema('Product', { dropped_items: [{ key: 'image', count: 2, reason: 'private' }, { key: 'image', count: 1, reason: 'max' }] });
    expect(find(items, 'schema-items:image:private')).toMatchObject({ severity: 'improve', message: 'Image: 2 items in private files left out' });
    expect(find(items, 'schema-items:image:max')).toMatchObject({ severity: 'info' });
    // A reference that fell back to a name: good to know.
    expect(find(schema('Event', { refs_inline: [{ key: 'location', name: 'Hall', reason: 'kind' }] }), 'schema-ref-name:location:Hall')).toMatchObject({ severity: 'info', message: 'Venue: “Hall” is named, not linked' });
    // The organizer nobody set: the site, good to know.
    expect(find(schema('Event', { defaults: ['organizer'] }), 'schema-default-site:organizer')).toMatchObject({ severity: 'info', message: 'The organizer is Example Inc (this site)' });
    // Prep time without cook time.
    expect(find(schema('Recipe', { unpaired: ['prepTime'] }), 'schema-unpaired:prepTime')).toMatchObject({
      severity: 'improve',
      message: 'Add the cook time, or give a total time instead',
      jump: { field: 'schema.props.cookTime' },
    });
    // Pay from more than it is up to: to fix, shown at the pay.
    expect(find(schema('JobPosting', { pay_order: true }), 'schema-pay-order')).toMatchObject({ severity: 'fix', message: 'Pay: From is more than Up to', jump: { field: 'schema.props.baseSalary' } });
    // A group's name part by its own name; the pay's unit by what it asks.
    expect(find(schema('Event', { incomplete: [{ group: 'location', missing: ['location_name'] }] }), 'schema-incomplete:location')?.message).toBe('Add the name to the venue');
    expect(find(schema('Event', { incomplete: [{ group: 'organizer', missing: ['organizer_name'] }] }), 'schema-incomplete:organizer')?.message).toBe('Add the name to the organizer');
    expect(find(schema('JobPosting', { incomplete: [{ group: 'baseSalary', missing: ['baseSalary_value_unitText'] }] }), 'schema-incomplete:baseSalary')?.message).toBe('Add how often it is paid');
    // A part a group asks for is not asked for again by the verdict.
    const twice = schema('Event', {
      incomplete: [{ group: 'location_address', missing: ['location_address_addressCountry'] }],
      features: [{ feature: 'event', node: `${PAGE}#primary`, verdict: 'needs', missing: [{ path: 'location.address.addressCountry', prop: 'location_address_addressCountry' }] }],
    });
    expect(ids(twice).filter((id) => id.includes('addressCountry') || id.startsWith('schema-incomplete'))).toEqual(['schema-incomplete:location_address']);
    // What a feature asks more of the group is said in the same row, with
    // what it is needed for: one story for the address.
    const both = schema('Event', {
      incomplete: [{ group: 'location_address', missing: ['location_address_addressCountry'] }],
      features: [{
        feature: 'event',
        node: `${PAGE}#primary`,
        verdict: 'needs',
        missing: [
          { path: 'location.address.addressLocality', prop: 'location_address_addressLocality' },
          { path: 'location.address.addressCountry', prop: 'location_address_addressCountry' },
        ],
      }],
    });
    expect(find(both, 'schema-incomplete:location_address')).toMatchObject({ message: "Add the city and the country to the venue's address", detail: 'Needed for event listings.' });
    expect(ids(both).filter((id) => id.startsWith('feature-needs:'))).toEqual([]);
    // A country stored as a name is asked for once: from the list.
    const legacy = schema('Event', {
      incomplete: [{ group: 'location_address', missing: ['location_address_addressCountry'] }],
      dropped: [{ key: 'location_address_addressCountry', value: 'Finland', kind: 'enum' }],
    });
    expect(ids(legacy).filter((id) => id.includes('addressCountry') || id.startsWith('schema-incomplete'))).toEqual(['schema-dropped:location_address_addressCountry']);
    expect(find(legacy, 'schema-dropped:location_address_addressCountry')?.message).toMatch(/^Choose the country from the list/);
  });

  it('words every verdict the server sends: closed, elsewhere, a list and its count', () => {
    const server = (type: string) => ({ search_features: RULES, registry: REGISTRY, ui: 'en', resolved: { schema: { ...EMPTY_SCHEMA, type } } }) as unknown as StatePayload;
    const node = `${PAGE}#primary`;
    expect(verdictText(server('JobPosting'), { feature: 'job-posting', node, verdict: 'closed', date: '2026-10-31' })).toBe('Not shown: this job closed 31 October 2026');
    expect(verdictText(server('Course'), { feature: 'course-list', node, verdict: 'elsewhere' })).toBe('Needs a list page with at least 3 courses');
    // A breadcrumb trail added by hand with one item.
    const trail = `${PAGE}#trail`;
    expect(verdictText(server('WebPage'), { feature: 'breadcrumb', node: trail, verdict: 'needs', missing: [{ path: 'itemListElement.name', rule: 0 }] })).toBe('Needs a second named item');
    expect(verdictText(server('WebPage'), { feature: 'breadcrumb', node: trail, verdict: 'ready' })).toBe('Can show');
    // A trail with no named item needs them, said once: never "and 1 more".
    expect(verdictText(server('WebPage'), { feature: 'breadcrumb', node: null, at: 3, verdict: 'needs', missing: [{ path: 'itemListElement.name' }, { path: 'itemListElement.name', rule: 0 }] })).toBe('Needs named items');
    // One added by hand beside the page's own: not needed, whatever it has.
    expect(verdictText(server('WebPage'), { feature: 'breadcrumb', node: null, verdict: 'not_needed' })).toBe('Not needed: the page already describes its trail');
    // The proof of the page's own trail: where it sits, then that it moves
    // with it, in the scope's noun in both.
    const where = RULES.features.breadcrumb.where;
    expect(proofWords(server('WebPage'), where)).toEqual({ where: 'Where the page sits in your site, as a trail above its result instead of its address.', trail: 'It changes when the page moves.' });
    expect(proofWords({ target: { scope: 'template', label: 'Article' } } as StatePayload, where)).toEqual({
      where: 'Where the article sits in your site, as a trail above its result instead of its address.',
      trail: 'It changes when the article moves.',
    });
    // In a template's view, in its noun.
    expect(verdictText({ ...server('Article'), target: { scope: 'template', label: 'Article' } } as StatePayload, { feature: 'breadcrumb', node: null, verdict: 'not_needed' })).toBe('Not needed: the article already describes its trail');
    expect(verdictText(server('CollectionPage'), { feature: 'course-list', node, verdict: 'ready', count: 4, of: 4 })).toBe('Can show: 4 courses');
    expect(verdictText(server('CollectionPage'), { feature: 'course-list', node, verdict: 'needs', count: 2, of: 5, missing: [{ path: 'itemListElement' }] })).toBe(
      'Needs at least 3 courses: 2 of the 5 linked pages are complete courses',
    );
    // A plain list with nothing linked: the need alone.
    expect(verdictText(server('ItemList'), { feature: 'course-list', node, verdict: 'needs', count: 0, of: 0, missing: [{ path: 'itemListElement' }] })).toBe('Needs at least 3 courses');
    // Both are said in gray: nothing the editor can add here.
    expect(QUIET).toEqual(expect.arrayContaining(['closed', 'elsewhere']));
    // A detail is asked for by its label on this type: a job's Description.
    expect(verdictText(server('JobPosting'), { feature: 'job-posting', node, verdict: 'needs', missing: [{ path: 'description', prop: 'description' }] })).toBe('Needs a description');
    expect(verdictText(server('Event'), { feature: 'event', node, verdict: 'needs', missing: [{ path: 'location.address.addressCountry', prop: 'location_address_addressCountry' }] })).toBe('Needs a country');
    // An either-or need is said as one.
    expect(verdictText(server('WebPage'), { feature: 'employer-rating', node, verdict: 'needs', missing: [{ path: 'ratingCount' }] })).toBe('Needs a rating count or review count');
    // A country stored as a name: one from the list.
    const legacy = { ...server('Event'), resolved: { schema: { ...EMPTY_SCHEMA, type: 'Event', dropped: [{ key: 'location_address_addressCountry', value: 'Finland', kind: 'enum' }] } } } as unknown as StatePayload;
    expect(verdictText(legacy, { feature: 'event', node, verdict: 'needs', missing: [{ path: 'location.address.addressCountry', prop: 'location_address_addressCountry' }] })).toBe('Needs a country from the list');
  });

  it('says a closed job, a list page short of courses, and a time in the wrong unit', () => {
    const schema = (type: string, over: Partial<Resolved['schema']>, values: Partial<NonNullable<SeoValues['schema']>> = {}, more: Partial<Parameters<typeof input>[0]> = {}) =>
      checks(input({
        target: { schema: { type, ...values } },
        resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, type, ...over } },
        ...more,
      }));
    const find = (issues: ReturnType<typeof checks>, id: string) => issues.find((issue) => issue.id === id);
    // Closed: good to know, with its date, where the date is changed.
    expect(find(schema('JobPosting', { features: [{ feature: 'job-posting', node: `${PAGE}#primary`, verdict: 'closed', date: '2026-10-31' }] }), 'feature-closed:job-posting')).toMatchObject({
      severity: 'info',
      message: 'Job posting: not shown, this job closed 31 October 2026',
      jump: { field: 'schema.props.validThrough' },
    });
    // A list page: how many of its pages count, never "Add itemListElement".
    const list = schema('CollectionPage', { features: [{ feature: 'course-list', node: `${PAGE}#webpage`, verdict: 'needs', count: 2, of: 5, missing: [{ path: 'itemListElement' }] }] });
    expect(find(list, 'feature-list:course-list')).toMatchObject({ severity: 'improve', message: 'Course list: 2 of the 5 linked pages are complete courses' });
    expect(ids(list).filter((id) => id.startsWith('feature-needs'))).toEqual([]);
    // A course alone is shown from a list page: nothing to say here.
    expect(ids(schema('Course', { features: [{ feature: 'course-list', node: `${PAGE}#primary`, verdict: 'elsewhere' }] })).filter((id) => id.startsWith('feature-'))).toEqual([]);
    // A linked cook time of 50 read as hours: asked, with the other unit as the fix.
    const cook = (unit: 'minute' | 'hour') => find(
      schema('Recipe', {}, { props: { cookTime: { source: field('field_cook', 'Cook minutes').source, unit } } }, {
        sources: [field('field_cook', 'Cook minutes', { kinds: ['number'], value: '50' })],
        input: { scope: 'template', typeLabel: 'Recipe' },
      }),
      'schema-unit:cookTime',
    );
    expect(cook('minute')).toBeUndefined();
    const hours = cook('hour');
    expect(hours).toMatchObject({ severity: 'improve', message: 'Is Cook time in hours or minutes?', detail: 'It reads as 50 h, more than a day.' });
    const fix = hours?.fix as { apply(values: SeoValues): SeoValues } | undefined;
    expect(fix?.apply({ schema: { type: 'Recipe', props: { cookTime: { source: field('field_cook', 'Cook minutes').source, unit: 'hour' } } } }).schema?.props?.cookTime).toMatchObject({ unit: 'minute' });
  });

  it('says a byline linked as text may be several people', () => {
    const byline = (value: string) =>
      checks(input({
        target: { schema: { type: 'Article', props: { author_name: { source: field('field_byline', 'Byline').source } } } },
        sources: [field('field_byline', 'Byline', { value })],
        input: { scope: 'template', typeLabel: 'Article' },
      })).find((issue) => issue.id === 'schema-byline');
    expect(byline('Ada and Grace')).toMatchObject({ severity: 'info', detail: 'If this names several people, link a field with one person per value.' });
    expect(byline('Ada, Grace')).toBeDefined();
    expect(byline('Ada')).toBeUndefined();
  });

  it('every kind of row checks.ts makes is tested here', () => {
    const source = readFileSync(new URL('./checks.ts', import.meta.url), 'utf8');
    const tests = readFileSync(new URL('./checks.test.ts', import.meta.url), 'utf8');
    const made = [...new Set([...source.matchAll(/\bid: [`'"]([a-z0-9-]+)/g)].map((m) => m[1]))];
    expect(made.length).toBeGreaterThan(30);
    expect(made.filter((id) => !new RegExp(`['\`]${id}[:'\`]`).test(tests))).toEqual([]);
  });

  it('never promises a result in structured data words', () => {
    const banned = /will show|eligible|AI-ready|get cited|\bscores?\b/i;
    const checksSource = readFileSync(new URL('./checks.ts', import.meta.url), 'utf8');
    const structuredRows = checksSource.slice(checksSource.indexOf('// Structured data:'));
    const stage = readFileSync(new URL('./components/SchemaTab.tsx', import.meta.url), 'utf8');
    const rules = readFileSync(new URL('../../data/search-features.json', import.meta.url), 'utf8');
    for (const [name, text] of Object.entries({ structuredRows, stage, rules })) {
      expect([name, text.match(banned)?.[0] ?? null]).toEqual([name, null]);
    }
  });

  it('words the verdicts: doesn’t fit, only if bought here, retired, never counted', () => {
    const verdicts = (features: Resolved['schema']['features']) =>
      checks(input({ target: { schema: { type: 'Product' } }, resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, type: 'Product', features } } }));
    const node = `${PAGE}#primary`;
    const all = verdicts([
      { feature: 'merchant-listing', node, verdict: 'not_fit', reason: 'recurring' },
      { feature: 'faq', node: `${PAGE}#faq`, verdict: 'retired' },
    ]);
    expect(all.find((issue) => issue.id === 'feature-not-fit:merchant-listing')).toMatchObject({ severity: 'info', message: "Merchant listing doesn't fit: a recurring price" });
    expect(all.find((issue) => issue.id.startsWith('feature-retired:faq'))).toMatchObject({ severity: 'info', message: 'FAQ: Not shown since 7 May 2026' });
    expect(countIssues(all.filter((issue) => issue.id.startsWith('feature-')))).toBe(0);
    expect(verdicts([{ feature: 'merchant-listing', node, verdict: 'unanswered' }]).find((issue) => issue.id.startsWith('feature-unanswered'))).toMatchObject({ severity: 'info', jump: { field: 'schema.props.sold_here' } });
    // Each heading of a structured data rule starts with a verb.
    const headings = [
      ...verdicts([{ feature: 'merchant-listing', node, verdict: 'needs', missing: [{ path: 'image', prop: 'image' }, { path: 'offers.priceCurrency', prop: 'offers_priceCurrency' }] }]),
      ...checks(input({ target: { schema: { type: 'Product' } }, resolved: { head: { title: '', meta: [], link: [], script: [] }, image: null, schema: { ...EMPTY_SCHEMA, type: 'Product', withheld: { missing: ['offers_price'], dropped: [], node: {} } } } })),
    ].filter((issue) => /^(schema-required|feature-needs|schema-dropped|schema-name-title|schema-unknown|schema-dates)/.test(issue.id));
    expect(headings.map((issue) => issue.message)).toEqual(['Add an image for merchant listings', 'Add a currency for merchant listings', 'Add a price']);
    for (const issue of headings) {
      expect(issue.message).toMatch(/^(Add|Use|Fix|Give|Choose|Move) /);
    }
  });

  it('says a value that does not fit under its own field, never "Add"', () => {
    const currency = field('field_currency', 'Currency', { status: 'ok', value: 'Euro (€)' });
    const all = checks(input({
      target: { schema: { type: 'Product', props: { offers_priceCurrency: { source: currency.source } } } },
      sources: [currency],
      resolved: {
        head: { title: '', meta: [], link: [], script: [] },
        image: null,
        schema: {
          ...EMPTY_SCHEMA,
          type: 'Product',
          dropped: [{ key: 'offers_priceCurrency', value: 'Euro (€)', kind: 'currency' }],
          features: [{ feature: 'merchant-listing', node: `${PAGE}#primary`, verdict: 'needs', missing: [{ path: 'offers.priceCurrency', prop: 'offers_priceCurrency' }] }],
        },
      },
      input: { scope: 'template', typeLabel: 'Product' },
    }));
    expect(all.find((issue) => issue.id === 'schema-dropped:offers_priceCurrency')).toMatchObject({
      severity: 'improve',
      message: 'Use a currency code from the list, such as EUR: the Currency field gives “Euro (€)”.',
      jump: { field: 'schema.props.offers_priceCurrency' },
    });
    expect(all.map((issue) => issue.message).join('\n')).not.toContain('Add a currency');
  });

  it('says a description linked to a field the previewed item has empty as a fact', () => {
    const sku = field('field_sku', 'SKU', { status: 'empty', value: '' });
    const all = checks(input({
      target: { description: { source: sku.source } },
      sources: [sku],
      facts: { description: '' },
      input: { scope: 'template', typeLabel: 'Product' },
    }));
    expect(all.find((issue) => issue.id === 'value-empty:description')).toMatchObject({
      severity: 'info',
      message: 'SKU is empty for this product',
      jump: { field: 'description' },
    });
    expect(all.map((issue) => issue.id)).not.toContain('description-missing');
    // Its default, the same way.
    expect(checks(input({ facts: { description: '' }, input: { scope: 'template', typeLabel: 'Product' } })).find((issue) => issue.id === 'value-empty:description')?.message).toBe('The description is empty for this product');
    // On a page the empty description is the page's own problem.
    expect(checks(input({ target: { description: { source: sku.source } }, sources: [sku], facts: { description: '' } })).map((issue) => issue.id)).toContain('description-missing');
  });

  it('on a headless site, an empty description says the frontend decides', () => {
    const sent = 'No description sent. The frontend decides what to show.';
    // A page: the same level and fix, only the sentence differs.
    const coupled = find({ facts: { description: '' } }, 'description-missing');
    const headless = find({ facts: { description: '' }, input: { headless: true } }, 'description-missing');
    expect(coupled?.detail).toBe('Without one, search engines pick text from the page.');
    expect(headless).toEqual({ ...coupled, detail: sent, fix: headless?.fix });
    expect(headless?.fix).toEqual(coupled?.fix);
    // A template previewing an item without one.
    const template = { scope: 'template' as const, typeLabel: 'Post' };
    expect(find({ facts: { description: '' }, input: template }, 'value-empty:description')?.detail).toBe(
      'Search engines pick text from the page for this post; each post that has one shows its own.',
    );
    expect(find({ facts: { description: '' }, input: { ...template, headless: true } }, 'value-empty:description')).toMatchObject({
      severity: 'info',
      message: 'The description is empty for this post',
      detail: `${sent} Each post that has one shows its own.`,
    });
  });

  it('says no item has a description on a type that reads no field for one', () => {
    // "Every Bookmark": a title and a link; its default can never give one.
    const bookmark = { facts: { description: '' }, via: { description: null }, input: { scope: 'template' as const, typeLabel: 'Bookmark' } };
    expect(find(bookmark, 'value-empty:description')).toMatchObject({
      severity: 'info',
      message: 'No bookmark has a description',
      detail: 'Search engines pick text from the page.',
    });
    expect(find({ ...bookmark, input: { ...bookmark.input, headless: true } }, 'value-empty:description')?.detail).toBe(
      'No description sent. The frontend decides what to show.',
    );
    // Linked to a field, it is that field's item that has none.
    const summary = field('field_summary', 'Summary', { status: 'empty', value: '' });
    expect(find({ ...bookmark, target: { description: { source: summary.source } }, sources: [summary] }, 'value-empty:description')?.message).toBe(
      'Summary is empty for this bookmark',
    );
  });

  it('lists a detail linked to a field the previewed item has empty once', () => {
    const ends = field('field_ends', 'Ends', { kinds: ['date'], status: 'empty', value: '' });
    const all = checks(input({
      target: { schema: { type: 'Event', props: { endDate: { source: ends.source } } } },
      sources: [ends],
      resolved: {
        head: { title: '', meta: [], link: [], script: [] },
        image: null,
        schema: {
          ...EMPTY_SCHEMA,
          type: 'Event',
          features: [{ feature: 'event', node: `${PAGE}#primary`, verdict: 'ready', helps: [{ path: 'endDate', prop: 'endDate' }] }],
        },
      },
      input: { scope: 'template', typeLabel: 'Event' },
    }));
    expect(all.filter((issue) => issue.id.includes('endDate'))).toEqual([
      expect.objectContaining({ id: 'schema-empty:endDate', severity: 'info', message: 'Ends is empty for this event' }),
    ]);
  });
});


describe('rules with conditions', () => {
  it('title-generic is silent outside English', () => {
    const home = { facts: { title: text('Title', 'Home') } };
    expect(
      find({ ...home, input: { langcode: 'en-gb' } }, 'title-generic'),
    ).toBeDefined();
    expect(
      find({ ...home, input: { langcode: 'fi' } }, 'title-generic'),
    ).toBeUndefined();
    expect(
      find(
        { facts: { title: text('Title', 'Homes for sale') } },
        'title-generic',
      ),
    ).toBeUndefined();
  });

  it('noindex: only for a published target, and it names where it is set', () => {
    const hidden = { target: { robots: { noindex: true } } };
    expect(
      find({ ...hidden, input: { published: false } }, 'noindex'),
    ).toBeUndefined();
    expect(
      find({ ...hidden, input: { scope: 'template' } }, 'noindex'),
    ).toMatchObject({
      message: 'Show this article in search',
      detail: 'Hidden from search engines. Set for every Article.',
    });
    const bySite = find({ site: { robots: { noindex: true } } }, 'noindex')!;
    expect(bySite.detail).toBe(
      'Hidden from search engines. Set for the whole site.',
    );
    expect(bySite.jump).toEqual({
      scope: 'site',
      tab: 'defaults',
      field: 'values.robots.noindex',
    });
    expect(
      find(
        {
          site: { robots: { noindex: true } },
          input: { can: { target: true, site: false } },
        },
        'noindex',
      )!.jump,
    ).toBeUndefined();
    expect(
      find({ fromDefault: { robots: { noindex: true } } }, 'noindex')!.detail,
    ).toBe('Hidden from search engines. Set on the English version.');
    // Only the server's output says so: a configuration override.
    expect(
      find({ robotsMeta: 'noindex, max-image-preview:large' }, 'noindex'),
    ).toMatchObject({
      detail:
        'Hidden from search engines. Set in site configuration outside SEO.',
      fix: undefined,
    });
    // Right after "Show in search results" on Every Article, before the
    // server has the change: its last answer still says noindex, and is not
    // believed, so nothing says that hiding is set outside SEO.
    expect(
      find(
        {
          target: { robots: { noindex: false } },
          robotsMeta: 'noindex',
          input: { robotsSettled: false, scope: 'template' },
        },
        'noindex',
      ),
    ).toBeUndefined();
  });

  it('snippet-off also fires for a limit of 0, image-preview for an absent directive', () => {
    expect(
      find({ target: { robots: { max_snippet: 0 } } }, 'snippet-off'),
    ).toBeDefined();
    expect(
      find({ target: { robots: { max_snippet: 160 } } }, 'snippet-off'),
    ).toBeUndefined();
    expect(find({ site: {} }, 'image-preview')).toBeDefined();
  });

  it('image-small follows the link preview: a thumbnail under 600 px wide to improve, a large card good to know', () => {
    const small = (width: number, height: number) =>
      find({ resolved: { image: { ...IMAGE, width, height } } }, 'image-small');
    expect(small(400, 400)).toMatchObject({
      severity: 'improve',
      detail:
        'The social image is 400\u00a0×\u00a0400. Most link previews show it as a small thumbnail; an image at least 600 px wide makes a large card, and 1200\u00a0×\u00a0630 is best.',
    });
    expect(small(1200, 150)?.detail).toContain(
      'an image at least 157 px tall makes a large card',
    );
    expect(small(800, 420)).toMatchObject({
      severity: 'info',
      message: 'The social image could be sharper',
      detail:
        'The social image is 800\u00a0×\u00a0420. It works as a large card; 1200\u00a0×\u00a0630 looks sharper.',
    });
    expect(small(1200, 630)).toBeUndefined();
  });

  it('a large card that is cropped too is one row, good to know', () => {
    const issues = checks(
      input({ resolved: { image: { ...IMAGE, width: 800, height: 1000 } } }),
    );
    expect(ids(issues).filter((id) => id.startsWith('image-'))).toEqual([
      'image-small',
    ]);
    expect(issues.find((issue) => issue.id === 'image-small')).toMatchObject({
      severity: 'info',
      message: 'The social image could be sharper',
      detail:
        'The social image is 800\u00a0×\u00a01000. It works as a large card, cropped; 1200\u00a0×\u00a0630 fits best.',
    });
    expect(
      issues.find((issue) => issue.id === 'image-small')?.detail,
    ).not.toContain('for a large card');
    // A thumbnail is square, never cropped to 1.91:1: one row, its size.
    expect(
      ids(
        checks(input({ resolved: { image: { ...IMAGE, width: 400, height: 400 } } })),
      ).filter((id) => id.startsWith('image-')),
    ).toEqual(['image-small']);
  });

  it('a link that is only empty for this item is not listed; broken and hidden ones are', () => {
    const summary = field('field_summary', 'Summary');
    const template = { scope: 'template', typeLabel: 'Article' } as const;
    const empty = checks(
      input({
        target: { description: { source: summary.source } },
        sources: [{ ...summary, status: 'empty', value: '' }],
        input: template,
      }),
    );
    expect(ids(empty).filter((id) => id.startsWith('link-'))).toEqual([]);
    const broken = find(
      {
        target: { title_end: { source: summary.source } },
        input: template,
      },
      'link-broken:title_end',
    )!;
    expect(broken).toMatchObject({
      message: 'Link the title ending again',
      jump: { scope: 'target', tab: 'search', field: 'title_end' },
      fix: { label: 'Link another field', link: true },
    });
    // A page never links fields: nothing to say there.
    expect(
      ids(checks(input({ target: { description: { source: summary.source } } }))).filter((id) => id.startsWith('link-')),
    ).toEqual([]);
  });

  it('a title that may be cut inside its ending says the ending is lost', () => {
    const detail = find(
      { target: { title: t(long(13)), title_end: t('Journal') } },
      'title-long',
    )?.detail;
    expect(detail).toMatch(/^May be cut off after “….+”\. The ending “Journal” is the part that gets lost\.$/);
    // Cut inside the main part: the usual sentence.
    expect(
      find({ target: { title: t(long(20)), title_end: t('Journal') } }, 'title-long')?.detail,
    ).toBe('May be cut off after “…words words words”.');
  });

  it('without a page to resolve for, the image rules stay silent', () => {
    expect(
      ids(checks(input({ resolved: null }))).filter((id) =>
        id.startsWith('image-'),
      ),
    ).toEqual([]);
  });

  it('says links hidden by one reference in one row, for this item', () => {
    const venue = (name: string, label: string) =>
      field(name, `Venue › ${label}`, { path: ['Venue', label], hop: true, status: 'hidden', value: '' });
    const rows = [
      venue('field_venue_street', 'Street address'),
      venue('field_venue_city', 'City'),
      venue('field_venue_name', 'Title'),
      venue('field_venue_code', 'Postal code'),
    ];
    const all = checks(
      input({
        target: {
          schema: {
            type: 'Event',
            props: {
              location_address_streetAddress: { source: rows[0].source },
              location_address_addressLocality: { source: rows[1].source },
              location_name: { source: rows[2].source },
              location_address_postalCode: { source: rows[3].source },
            },
          },
        },
        sources: rows,
        resolved: {
          schema: { ...EMPTY_SCHEMA, type: 'Event', withheld: { missing: ['location_address_streetAddress'], dropped: [], node: {} } },
        },
        input: { scope: 'template', typeLabel: 'Event' },
      }),
    );
    const hidden = all.filter((issue) => issue.id.startsWith('link-hidden:'));
    expect(hidden).toHaveLength(1);
    expect(hidden[0]).toMatchObject({
      severity: 'improve',
      message: 'Venue is hidden from visitors for this event',
      jump: { field: 'schema.props.location_address_streetAddress' },
    });
    expect(hidden[0].detail).toBe("Event details are left out for this event, because visitors can't see its venue. Publish the venue or preview another event.");
    // The required detail is said with its reference, not as one to add.
    expect(ids(all)).not.toContain('schema-required:location_address_streetAddress');
  });

  it('says a required detail linked to a field this item has empty for the item', () => {
    const ends = field('field_starts', 'Starts', { kinds: ['date'], status: 'empty', value: '' });
    expect(
      find(
        {
          target: { schema: { type: 'Event', props: { startDate: { source: ends.source } } } },
          sources: [ends],
          resolved: { schema: { ...EMPTY_SCHEMA, type: 'Event', withheld: { missing: ['startDate'], dropped: [], node: {} } } },
          input: { scope: 'template', typeLabel: 'Event' },
        },
        'schema-required:startDate',
      ),
    ).toMatchObject({ message: 'Starts is empty for this event', detail: 'The event is left out for this event.' });
  });

  it('says why a link is broken by its reason, naming the machine name', () => {
    const poster = field('field_poster', 'Poster', { kinds: ['image'] });
    // The field still exists, as an image: it no longer gives text. (A date
    // gives words in the description, which composes.)
    expect(
      find(
        {
          target: { description: { source: poster.source } },
          sources: [poster],
          broken: { description: { field: 'field_poster', reason: 'kind' } },
          input: { scope: 'template', typeLabel: 'Event' },
        },
        'link-broken:description',
      )?.detail,
    ).toBe('It was linked to field_poster, which no longer gives text. Each event uses its default until another field is linked.');
  });

  it('says a field visitors may never view in its own row, leading to the value', () => {
    const notes = field('field_notes', 'Notes', { status: 'hidden', value: '' });
    expect(
      find(
        {
          target: { description: { source: notes.source } },
          sources: [notes],
          input: { scope: 'template', typeLabel: 'Event' },
        },
        'link-hidden:description',
      ),
    ).toMatchObject({
      severity: 'improve',
      message: 'Notes is hidden from visitors',
      detail: 'Description uses its default. Link a field visitors can see.',
      jump: { scope: 'target', tab: 'search', field: 'description' },
    });
  });

  it('at template scope "this page" is "this event", never the preview\'s title', () => {
    const template = { scope: 'template', typeLabel: 'Event' } as const;
    const title = find(
      {
        facts: { title: text('Title', ''), site: text('Site name', '') },
        input: template,
      },
      'title-empty',
    )!;
    expect(title.detail).toBe('This event has no title for search results.');
    const hidden = find(
      {
        target: { description: { source: field('field_notes', 'Notes').source } },
        sources: [field('field_notes', 'Notes', { status: 'hidden', value: '' })],
        input: template,
      },
      'link-hidden:description',
    )!;
    expect(hidden.detail).toBe('Description uses its default. Link a field visitors can see.');
    // The previewed node's title is in the values, never in a sentence.
    const all = checks(
      input({
        target: { description: { source: field('field_notes', 'Notes').source } },
        sources: [field('field_notes', 'Notes', { status: 'hidden', value: '' })],
        facts: {
          title: text('Title', 'Hello world'),
          description: text('Description', ''),
        },
        input: template,
      }),
    );
    expect(all.find((issue) => issue.id === 'link-hidden:description')).toBeDefined();
    for (const issue of all) {
      expect(`${issue.message} ${issue.detail ?? ''}`).not.toContain(
        'Hello world',
      );
    }
    // A structured data property linked to a field this event has no value
    // in: a fact too, said once, and not in the counted row.
    const linkedSetup: Setup = {
        target: {
          schema: {
            type: 'Event',
            props: {
              endDate: { source: field('field_ends', 'Ends').source },
              image: { source: field('field_poster', 'Poster').source },
            },
          },
        },
        sources: [
          field('field_ends', 'Ends', { kinds: ['date'], status: 'empty', value: '' }),
          field('field_poster', 'Poster', { kinds: ['image'], status: 'empty', value: '', image: null }),
        ],
        resolved: {
          schema: {
            ...EMPTY_SCHEMA,
            type: 'Event',
            features: [{ feature: 'event', node: `${PAGE}#primary`, verdict: 'ready', helps: [{ path: 'endDate', prop: 'endDate' }, { path: 'image', prop: 'image' }, { path: 'location.name', prop: 'location_name' }] }],
          },
        },
        input: template,
      };
    const linked = checks(input(linkedSetup));
    expect(linked.find((issue) => issue.id === 'feature-helps:event')?.message).toBe(
      'Also helps the event result: Venue.',
    );
    expect(linked.find((issue) => issue.id === 'schema-empty:endDate')).toMatchObject({
      severity: 'info',
      message: 'Ends is empty for this event',
      detail:
        'It is left out for this event, and filled in wherever another event has one.',
      jump: { scope: 'target', tab: 'schema', field: 'schema.props.endDate' },
    });
    expect(ids(linked)).toContain('schema-empty:image');
    // While the event shares a card for want of a Poster, the social row
    // says so; a second row about the same gap is not added.
    const carded = input({ ...linkedSetup, resolved: { ...linkedSetup.resolved, image: null, share: { made: 'card', url: '/preview' } } });
    carded.lookup.facts.image = { ...carded.lookup.facts.image!, via: 'Poster', image: null };
    expect(ids(checks(carded))).toContain('image-card');
    expect(ids(checks(carded))).not.toContain('schema-empty:image');
    // At page scope it stays a task.
    expect(
      find(
        {
          target: { schema: { type: 'Event', props: { endDate: { source: field('field_ends', 'Ends').source } } } },
          sources: [field('field_ends', 'Ends', { kinds: ['date'], status: 'empty', value: '' })],
          resolved: {
            schema: { ...EMPTY_SCHEMA, type: 'Event', features: [{ feature: 'event', node: `${PAGE}#primary`, verdict: 'ready', helps: [{ path: 'endDate', prop: 'endDate' }] }] },
          },
        },
        'feature-helps:event',
      )?.message,
    ).toBe('Also helps the event result: Ends.');
    // A type named by an abbreviation keeps it.
    expect(
      find(
        {
          facts: { title: text('Title', ''), site: text('Site name', '') },
          input: { scope: 'template', typeLabel: 'FAQ page' },
        },
        'title-empty',
      )!.detail,
    ).toBe('This FAQ page has no title for search results.');
  });

  it('names an image format as people know it', () => {
    expect(
      find(
        { resolved: { image: { ...IMAGE, mime: 'image/x-ms-bmp' } } },
        'image-format',
      )?.detail,
    ).toBe('BMP images do not show on many services.');
    // A size Drupal doesn't know (0 × 0) is no size row: the format says it.
    const unknown = { resolved: { image: { ...IMAGE, mime: 'image/x-ms-bmp', width: 0, height: 0, bytes: 2306102 } } };
    expect(find(unknown, 'image-format')).toBeDefined();
    expect(find(unknown, 'image-small')).toBeUndefined();
    expect(find(unknown, 'image-ratio')).toBeUndefined();
  });

  it('the words a long text may be cut after end without their own mark', () => {
    const title = Array.from({ length: 14 }, () => 'words,').join(' ');
    expect(find({ target: { title: t(title), title_end: t('') } }, 'title-long')?.detail).toBe(
      'May be cut off after “…words, words, words”.',
    );
    // Also a mark of another script, as the server's plain text knows it.
    const arabic = Array.from({ length: 14 }, () => 'words،').join(' ');
    expect(find({ target: { title: t(arabic), title_end: t('') } }, 'title-long')?.detail).toBe(
      'May be cut off after “…words، words، words”.',
    );
  });

  it('long text cannot be judged without a measurer', () => {
    expect(
      find(
        { target: { title: t(long(20)) }, input: { measurer: null } },
        'title-long',
      ),
    ).toBeUndefined();
  });
});

describe('identity-incomplete', () => {
  const bare = {
    input: {
      site: {
        ...SITE,
        identity: { ...SITE.identity, name: '', logo: '', same_as: [] },
      },
    },
  };

  it('is absent without can.site', () => {
    expect(find(bare, 'identity-incomplete')).toBeDefined();
    expect(
      find(
        { input: { ...bare.input, can: { target: true, site: false } } },
        'identity-incomplete',
      ),
    ).toBeUndefined();
  });

  it('is never counted', () => {
    const issues = checks(input(bare));
    expect(ids(issues)).toEqual(['identity-incomplete']);
    expect(countIssues(issues)).toBe(0);
    expect(
      countIssues(
        checks(input({ target: { robots: { noindex: true } }, ...bare })),
      ),
    ).toBe(1);
  });

  it("Drupal's site name stands in for an identity name", () => {
    // The identity fact is Drupal's site name when the identity has none.
    expect(
      identityGaps(bare.input.site, FACTS.identity).map((gap) => gap.text),
    ).toEqual(['no logo', 'no profile link']);
    expect(
      identityGaps(bare.input.site, '').map((gap) => gap.field),
    ).toEqual(['identity.name', 'identity.logo', 'identity.same_as']);
    // The theme's logo ships for an organization, never for a person.
    expect(identityGaps(bare.input.site, FACTS.site, true).map((gap) => gap.text)).toEqual(['no profile link']);
    expect(
      identityGaps({ ...bare.input.site, identity: { ...bare.input.site.identity, kind: 'person' } }, FACTS.site, true).map((gap) => gap.text),
    ).toEqual(['no logo', 'no profile link']);
    // The website's own site name never names the publisher.
    expect(find({ ...bare, facts: { identity: '', site: 'Example Docs' } }, 'identity-incomplete')!.message).toContain('no name');
    expect(find(bare, 'identity-incomplete')!.jump).toEqual({
      scope: 'site',
      tab: 'identity',
      field: 'identity.logo',
    });
  });
});

describe('compositions (compose-values-from-fields)', () => {
  const template = { scope: 'template', typeLabel: 'Event' } as const;
  const city = field('field_city', 'City', { text: 'Helsinki' });
  const starts = field('field_starts', 'Starts', { kinds: ['date'], value: '2026-06-20T19:00:00+03:00', text: '20 June 2026' });
  const title = (...parts: Part[]): SeoValues => ({ title: { parts } });

  it('lists a deleted field of a composition to replace, and selects it', () => {
    const row = find(
      {
        target: title({ fact: 'title' }, { text: ' in ' }, { source: { sourceType: 'entity-field', expression: 'ℹ︎␜entity:node:article␝field_gone␞␟value' } }),
        broken: { 'title.parts.2': { path: 'title', part: 2, field: 'field_gone', reason: 'missing' } },
        input: template,
      },
      'link-broken:title.parts.2',
    )!;
    expect(row).toMatchObject({
      message: 'Replace field_gone in the title',
      detail: "It no longer exists, so each event's title leaves it out.",
      jump: { field: 'title.parts.2' },
      fix: { label: 'Replace field', link: true },
    });
  });

  it('lists a hidden field of a composition to improve', () => {
    const notes = field('field_notes', 'Notes', { status: 'hidden', value: '' });
    expect(find({ target: title({ fact: 'title' }, { text: ' · ' }, { source: notes.source }), sources: [notes], input: template }, 'link-hidden:title.parts.2')).toMatchObject({
      severity: 'improve',
      message: 'Notes is hidden from visitors',
      detail: "So it is left out of every event's title. Use a field visitors can see.",
      jump: { field: 'title.parts.2' },
    });
  });

  it('says what one hidden reference leaves out in one row', () => {
    const venueCity = { ...field('field_venue', 'Venue › City', { status: 'hidden', value: '' }), path: ['Venue', 'City'], hop: true };
    const street = { ...venueCity, source: { sourceType: 'entity-field' as const, expression: 'ℹ︎␜entity:node:article␝field_venue␞␟street' }, label: 'Venue › Street', path: ['Venue', 'Street'] };
    const composedCity = { parts: [{ fact: 'title' as const }, { text: ' in ' }, { source: venueCity.source }] };
    const issues = checks(input({
      target: { title: composedCity, social: { title: composedCity }, description: { source: street.source } },
      sources: [venueCity, street],
      input: template,
    }));
    const rows = issues.filter((issue) => issue.id.startsWith('link-hidden'));
    expect(rows).toHaveLength(1);
    expect(rows[0].message).toBe('Venue is hidden from visitors for this event');
    expect(rows[0].detail).toBe('Description uses its default; the title and social title skip it and the words that go with it. Publish the venue or preview another event.');
  });

  it('keeps the items visitors may see of a field with one hidden', () => {
    // The first performer is unpublished: the row's own value is hidden, its
    // words hold the others.
    const performers = { ...field('field_performers', 'Performers › Title', { status: 'hidden', value: '', text: 'Mira Kallio', many: true }), path: ['Performers', 'Title'], hop: true };
    const issues = checks(input({ target: title({ text: 'Tickets for ' }, { source: performers.source }), sources: [performers], input: template }));
    expect(ids(issues).filter((id) => id.startsWith('link-hidden'))).toEqual([]);
  });

  it('says a field empty for this item as good to know, and every field empty as the default', () => {
    const empty = { ...city, status: 'empty' as const, value: '', text: '' };
    expect(find({ target: title({ fact: 'title' }, { text: ' in ' }, { source: city.source }), sources: [empty], input: template }, 'parts-empty:title')).toMatchObject({
      severity: 'info',
      message: 'City is empty for this event',
    });
    const none = { ...starts, status: 'empty' as const, value: '', text: '' };
    expect(find({ target: title({ source: city.source }, { text: ' · ' }, { source: starts.source }), sources: [empty, none], input: template }, 'parts-empty:title')?.message).toBe(
      'City and Starts are empty for this event, so the title is its default',
    );
    expect(find({ target: title({ source: city.source }, { text: ' · Tickets' }), sources: [empty], input: template }, 'parts-empty:title')?.detail).toBe(
      'Other events that have it use it.',
    );
  });

  it('notes typed words on a multilingual site, never punctuation alone', () => {
    const words = title({ fact: 'title' }, { text: ' in ' }, { source: city.source });
    expect(find({ target: words, sources: [city], input: { ...template, languages: 2 } }, 'parts-language:title')).toMatchObject({
      message: 'The words typed in the title are the same in every language',
      detail: 'Translations of each event keep these words.',
    });
    expect(ids(checks(input({ target: title({ fact: 'title' }, { text: ' · ' }, { source: city.source }), sources: [city], input: { ...template, languages: 2 } })))).not.toContain('parts-language:title');
    expect(ids(checks(input({ target: words, sources: [city], input: template })))).not.toContain('parts-language:title');
  });

  it('steers a composition: a lead-in, boilerplate, the site name or a date in a name', () => {
    expect(find({ target: title({ text: 'Tickets: ' }, { fact: 'title' }), sources: [city], input: template }, 'title-lead-in')?.message).toBe('Start the title with what differs per event');
    expect(
      find({ target: { description: { parts: [{ source: city.source }, { text: ' — book early, seats are limited and the doors open an hour before.' }] } }, sources: [city], input: template }, 'parts-boilerplate:description')?.message,
    ).toBe('Most of this description is the same on every event');
    expect(find({ target: { schema: { type: 'Event', props: { name: { parts: [{ fact: 'title' }, { text: ' · ' }, { fact: 'site' }] } } } }, input: template }, 'name-site:schema.props.name')?.message).toBe(
      "Keep the site name out of the event's name",
    );
    expect(
      find({ target: { schema: { type: 'Event', props: { name: { parts: [{ fact: 'title' }, { text: ' · ' }, { source: starts.source }] } } } }, sources: [starts], input: template }, 'name-date:schema.props.name')?.message,
    ).toBe("Keep the date out of the event's name");
    // Another thing's name is not the item's own.
    expect(ids(checks(input({ target: { schema: { type: 'Event', props: { organizer_name: { parts: [{ fact: 'site' }, { text: ' Events' }] } } } }, input: template })))
      .filter((id) => id.startsWith('name-'))).toEqual([]);
    // Typed words this item leaves out with an empty field are not counted.
    const empty = { ...city, status: 'empty' as const, value: '', text: '' };
    expect(ids(checks(input({
      target: { description: { parts: [{ fact: 'title' }, { text: ' in the heart of ' }, { source: city.source }, { text: ', a stage for everybody who loves music' }] } },
      sources: [empty],
      input: template,
    })))).not.toContain('parts-boilerplate:description');
  });

  it('names the field a cut falls in', () => {
    const issue = find({
      target: { title: { parts: [{ fact: 'title' }, { text: ' · ' }, { source: starts.source }] }, title_end: t('') },
      facts: { title: long(13) },
      sources: [starts],
      input: template,
    }, 'title-long');
    expect(issue?.detail).toMatch(/^May be cut off after “…[^”]+”\. Starts is cut off\.$/);
  });

  it('offers to remove the repeat of a Site name part, and of the site name typed in one', () => {
    for (const parts of [[{ fact: 'title' }, { text: ' · ' }, { fact: 'site' }], [{ fact: 'title' }, { text: ' at Example' }]] as Part[][]) {
      const setup: Setup = { target: { title: { parts } }, sources: [city], input: template };
      const fix = find(setup, 'title-site-twice')?.fix;
      expect(fix?.label).toBe('Remove the repeat');
      // The template's ending becomes "No ending"; its title stays.
      expect(fix && 'apply' in fix && fix.apply(setup.target!)).toEqual({ title: { parts }, title_end: { text: '' } });
    }
  });

  it('lists a description that holds the title', () => {
    expect(find({ target: { description: { parts: [{ fact: 'title' }, { text: ' in ' }, { source: city.source }, { text: '.' }] } }, sources: [city], input: template }, 'description-title')?.message).toBe(
      'Make the description say more',
    );
    // Whole words only.
    expect(find({ target: { title: t('Art'), description: t('Start your day with coffee.') } }, 'description-title')).toBeUndefined();
  });

  it('keeps quiet about a description that names the title and goes on', () => {
    const named = 'Pricing for teams of every size, billed monthly or yearly, with every feature included and a free month to try it before you decide which plan fits.';
    expect(named.length).toBeGreaterThan(140);
    // On a page, and on a template whose description starts with its title.
    expect(find({ target: { title: t('Pricing'), description: t(named) } }, 'description-title')).toBeUndefined();
    expect(find({ target: { description: { parts: [{ fact: 'title' }, { text: named.slice('Pricing'.length) }] } }, sources: [city], input: template }, 'description-title')).toBeUndefined();
    // A few words more still repeat it.
    expect(find({ target: { title: t('Pricing'), description: t('Pricing for teams.') } }, 'description-title')?.detail).toBe('It repeats the title.');
  });

  it('finds a composed date field however the page writes it, and names it by its day', () => {
    const name = (value: string, text: string): Setup => ({
      target: { schema: { type: 'Event', props: { name: { parts: [{ fact: 'title' }, { text: ' · ' }, { source: starts.source }] } } } },
      sources: [city, { ...starts, value, text: value }],
      input: { ...template, facts: { h1: ['Pricing'], imagesWithoutAlt: [], text } },
    });
    try {
      setDateLocale('en');
      // A card's line, with no year, and a time after the month.
      expect(find(name('2027-02-12T18:00:00+02:00', 'Pricing. Fri 12 February · 18:00'), 'schema-not-on-page:name')).toBeUndefined();
      setDateLocale('en-GB');
      expect(find(name('2027-05-12T18:00:00+03:00', 'Pricing. Doors open soon.'), 'schema-not-on-page:name')?.message).toBe("Couldn't find Starts (12 May 2027) on this page");
    } finally {
      setDateLocale(undefined);
    }
  });

  it('looks for each field of a composed detail on the page, never the joined text', () => {
    const performers = field('field_performers', 'Performers', { value: 'Mira Kallio', text: 'Mira Kallio, Omar Haddad', many: true });
    const name = (...parts: Part[]): Setup => ({
      target: { schema: { type: 'Event', props: { name: { parts } } } },
      sources: [city, starts, performers],
      input: { ...template, facts: { h1: ['Pricing'], imagesWithoutAlt: [], text: 'Pricing. With Mira Kallio and Omar Haddad on 20 June 2026.' } },
    });
    // Each field is on the page, though "Pricing with Mira Kallio, Omar
    // Haddad · 20 June 2026" is not: nothing to say.
    expect(find(name({ fact: 'title' }, { text: ' with ' }, { source: performers.source }, { text: ' · ' }, { source: starts.source }), 'schema-not-on-page:name')).toBeUndefined();
    // A field that is not: named, with its value.
    expect(find(name({ fact: 'title' }, { text: ' in ' }, { source: city.source }), 'schema-not-on-page:name')).toMatchObject({
      message: "Couldn't find City (Helsinki) on this page",
      detail: 'Structured data should describe what visitors see.',
    });
    // A field another detail holds whole is said there, once.
    const both: Setup = {
      target: { schema: { type: 'Event', props: { name: { parts: [{ fact: 'title' }, { text: ' · ' }, { source: starts.source }] }, startDate: { source: starts.source } } } },
      sources: [city, starts, performers],
      input: { ...template, facts: { h1: ['Pricing'], imagesWithoutAlt: [], text: 'Pricing.' } },
    };
    expect(find(both, 'schema-not-on-page:name')).toBeUndefined();
  });
});

describe('social image as the module shares it (strengthen-zero-config-defaults)', () => {
  const card = { made: 'card' as const, url: '/preview' };
  const judge = (setup: Setup, change?: (given: ChecksInput) => void) => {
    const given = input(setup);
    change?.(given);
    return checks(given);
  };
  const imageRows = (issues: Issue[]) => issues.filter((issue) => issue.id.startsWith('image-'));
  const schema = (type: string) => ({ ...EMPTY_SCHEMA, type });

  it('a card on an event asks for a photo; on a landing page it says nothing', () => {
    const event = imageRows(judge({ target: { schema: { type: 'Event' } }, resolved: { image: null, share: card, schema: schema('Event') } }));
    expect(event).toMatchObject([
      {
        id: 'image-card',
        severity: 'improve',
        message: 'Add a photo of this event',
        detail: 'Links show a card made from the title. A photo of this event usually gets more attention.',
        fix: { label: 'Choose image', image: 'social.image' },
      },
    ]);
    expect(imageRows(judge({ resolved: { image: null, share: card } }))).toEqual([]);
  });

  it('on a template, asks for the field an item lacks: never one image for every item', () => {
    const event = imageRows(
      judge({ target: { schema: { type: 'Event' } }, resolved: { image: null, share: card, schema: schema('Event') }, input: { scope: 'template', typeLabel: 'Event' } }, (given) => {
        given.lookup.facts.image = { ...given.lookup.facts.image!, via: 'Poster', image: null };
      }),
    );
    expect(event).toEqual([
      {
        id: 'image-card',
        severity: 'improve',
        message: 'Add a Poster to this event',
        detail: 'Links show a card made from the title until then.',
        jump: expect.anything(),
      },
    ]);
  });

  it('a found image too small to share says so: the page shares a card instead', () => {
    const issues = judge({ resolved: { image: null, share: card } }, (given) => {
      given.lookup.facts.image = { ...given.lookup.facts.image!, image: { ...IMAGE, width: 500, height: 300 } };
    });
    expect(imageRows(issues)).toMatchObject([
      {
        id: 'image-small',
        severity: 'improve',
        message: 'Use a larger social image',
        detail: 'The image is 500 × 300, too small to share, so links show a card made from the title. An image of 1200 × 630 fills the card.',
      },
    ]);
  });

  it('an image without alt text: says what the head sends instead', () => {
    const alt = (content: string, source: 'entity' | 'site') =>
      imageRows(
        judge({ resolved: { image: { ...IMAGE, alt: '', source } } }, (given) => {
          given.resolved!.head.meta.push({ property: 'og:image:alt', content });
        }),
      ).filter((issue) => issue.id === 'image-alt');
    expect(alt('Choir rehearsing in the old church', 'entity')).toMatchObject([
      { message: 'The social image has no alt text', detail: 'People who cannot see it get its name, “Choir rehearsing in the old church”, instead.' },
    ]);
    expect(alt('', 'entity')).toMatchObject([{ detail: 'People who cannot see it get no description.' }]);
    // The site's image gets the site name: Site › Sharing's row says so.
    expect(alt('Example', 'site')).toEqual([]);
  });

  it('a chosen image over 24 megapixels is not shared: says so, never "not public"', () => {
    const huge = imageRows(
      judge({ target: { social: { image: { media: 'huge' } } }, resolved: { image: null, share: card } }, (given) => {
        given.lookup.media.huge = { ...IMAGE, width: 9000, height: 9000 };
      }),
    );
    expect(huge).toEqual([
      {
        id: 'image-large',
        severity: 'fix',
        message: 'Use a smaller social image',
        detail: 'The chosen image is 9000\u00a0×\u00a09000, over 24 megapixels: too large to share, so links show a card made from the title.',
        jump: expect.anything(),
        fix: { label: 'Choose image', image: 'social.image' },
      },
    ]);
    // One the server shares: no such row.
    const shared = imageRows(
      judge({ target: { social: { image: { media: 'big' } } }, resolved: { image: { ...IMAGE, width: 4000, height: 3000, source: 'override' }, share: { made: 'cover', url: '/x' } } }, (given) => {
        given.lookup.media.big = { ...IMAGE, width: 4000, height: 3000 };
      }),
    );
    expect(shared.map((issue) => issue.id)).not.toContain('image-large');
  });

  it('no image at all, by the site\'s choice: add one', () => {
    expect(imageRows(judge({ resolved: { image: null, share: null } }))).toMatchObject([{ id: 'image-missing', severity: 'improve', message: 'Add a social image' }]);
  });

  it('says what is made of an image: cropped, sharper, shown whole, too small', () => {
    const image = (width: number, height: number, made: 'cover' | 'frame' | 'original', source: 'override' | 'entity' = 'entity') =>
      imageRows(judge({ resolved: { image: { ...IMAGE, width, height, source }, share: { made, url: '/x' } } }));
    // As ShareImage::treatment() decides: cropped when that enlarges it
    // 1.25× at most, else shown whole.
    expect(image(1000, 525, 'cover')).toMatchObject([
      {
        id: 'image-small',
        severity: 'info',
        message: 'The social image could be sharper',
        detail: 'It is 1000 × 525 and shared cropped to 1200 × 630. An image of 1200 × 630 looks sharper.',
      },
    ]);
    expect(image(800, 420, 'frame')).toMatchObject([
      {
        id: 'image-ratio',
        severity: 'info',
        message: 'The social image is shown whole',
        detail: 'It is 800 × 420, so links show it whole on its own colours. An image of 1200 × 630 fills the card.',
      },
    ]);
    // A large one that loses much to the crop: one row, never "will be
    // cropped" besides. A 16:9 photo loses little: nothing to say.
    expect(image(1600, 1200, 'cover')).toMatchObject([
      {
        id: 'image-ratio',
        severity: 'info',
        message: 'The social image is cropped',
        detail: 'It is 1600 × 1200 and shared cropped to 1200 × 630 around its centre.',
      },
    ]);
    expect(image(1770, 996, 'cover')).toEqual([]);
    expect(image(1200, 630, 'cover')).toEqual([]);
    expect(image(800, 800, 'frame', 'override')).toMatchObject([
      {
        id: 'image-ratio',
        severity: 'info',
        message: 'The social image is shown whole',
        detail: 'It is 800 × 800, so links show it whole on its own colours. An image of 1200 × 630 fills the card.',
      },
    ]);
    expect(image(150, 150, 'original', 'override')).toMatchObject([
      {
        id: 'image-small',
        severity: 'fix',
        message: 'Use a larger social image',
        detail: 'The social image is 150 × 150, too small to share large: links show it as a small thumbnail. An image of 1200 × 630 fills the card.',
      },
    ]);
    expect(countIssues(image(800, 800, 'frame', 'override'))).toBe(0);
  });

  it('says the weight in one unit, as the image field does', () => {
    const issues = judge({ resolved: { image: { ...IMAGE, bytes: 10665459 }, share: { made: 'original', url: '/x' } } });
    expect(issues.find((issue) => issue.id === 'image-heavy')?.message).toBe('The social image is 10.2 MB');
    // A share version is sent instead: its weight is the module's.
    const made = judge({ resolved: { image: { ...IMAGE, bytes: 10665459 }, share: { made: 'cover', url: '/x' } } });
    expect(made.find((issue) => issue.id === 'image-heavy')).toBeUndefined();
    expect(imageSize({ ...IMAGE, bytes: 10665459 })).toBe('1200 × 630 · 10.2 MB');
  });

  it('asks to name a page still called by the name for a new page: to improve, then to fix once published', () => {
    const named = (published: boolean) =>
      judge({ input: { published } }, (given) => {
        given.lookup.facts.title = { ...given.lookup.facts.title!, value: 'Our services', placeholder: 'Untitled page' };
      }).find((issue) => issue.id === 'title-placeholder');
    expect(named(false)).toMatchObject({ severity: 'improve', message: 'Name this page' });
    expect(named(true)).toMatchObject({
      severity: 'fix',
      message: 'Name this page',
      detail: 'It is still called “Untitled page”, so links use its first heading. Give it a title in Page data.',
    });
    expect(find({}, 'title-placeholder')).toBeUndefined();
  });

  it('says links already shared keep their old preview while a published page shares another', () => {
    const changed = (published: boolean, change: boolean) =>
      find({ resolved: { share: card, share_changed: change }, input: { published } }, 'share-changed');
    expect(changed(true, true)).toMatchObject({ severity: 'info', message: 'Links already shared keep their old preview for a while' });
    expect(changed(true, false)).toBeUndefined();
    expect(changed(false, true)).toBeUndefined();
  });
});

describe('sharing rows for site administrators', () => {
  const SHARE: ShareInfo = { missing: null, theme_logo: null, svg: false, site_alt: 'Our studio', host: null };
  const rows = (setup: Setup, share: Partial<ShareInfo> = {}, site: Partial<Identity> = {}) =>
    checks(input({ ...setup, input: { share: { ...SHARE, ...share }, site: { ...SITE, identity: { ...SITE.identity, ...site } }, ...setup.input } })).filter((issue) => issue.id.startsWith('share-'));
  const only = (issues: Issue[]) => issues.map(({ id, severity, message, detail }) => ({ id, severity, message, ...(detail ? { detail } : {}) }));

  it('says why no image can be made, and what links use instead', () => {
    expect(only(rows({}, { missing: 'fonts' }))).toEqual([
      { id: 'share-unmade', severity: 'info', message: "Shared images can't be made on this server", detail: 'Its image library has no font support, so links use no image.' },
    ]);
    expect(rows({}, { missing: 'fonts' }, { default_image: 'uuid', share_fallback: 'image' })[0].detail).toBe(
      "Its image library has no font support, so links use the site's image.",
    );
  });

  it('names an address visitors cannot reach', () => {
    expect(only(rows({}, { host: 'http://cms:8080' }))).toEqual([
      {
        id: 'share-host',
        severity: 'info',
        message: "Visitors' apps can't reach shared images",
        detail: "They are addressed at http://cms:8080, where the frontend fetches Drupal. Have it fetch Drupal at its public address, or set Drupal's reverse proxy settings in settings.php.",
      },
    ]);
  });

  it('asks for a PNG version of an SVG logo', () => {
    expect(rows({}, { svg: true })).toMatchObject([
      { id: 'share-svg', message: 'Shared images show your initial because your logo is an SVG', jump: { scope: 'site', field: 'identity.logo' } },
    ]);
  });

  it('names the script of a title the fonts cannot draw, whatever the page language', () => {
    const script = (title: string) => {
      const given = input({ resolved: { image: null, share: null }, input: { share: SHARE } });
      given.texts = { ...given.texts, social_title: title };
      return checks(given).filter((issue) => issue.id === 'share-script');
    };
    // An English page with a Japanese title.
    expect(script('湖畔の夏至コンサート')).toMatchObject([{ severity: 'info', message: "Shared images can't be made for Japanese titles yet" }]);
    // Not a script the dialog names, or a title of emoji only: this title.
    expect(script('ᚠᚢᚦ')[0].message).toBe("Shared images can't be made for this title yet");
    expect(script('🚀🎉')[0].message).toBe("Shared images can't be made for this title yet");
    // A card was made: nothing to say.
    expect(rows({ resolved: { image: null, share: { made: 'card', url: '/x' } } })).toEqual([]);
  });

  it('offers a card from each page\'s title where every page shares one image, and asks for the site image\'s alt text', () => {
    const issues = rows({}, { site_alt: '' }, { default_image: 'uuid', share_fallback: 'image' });
    expect(issues).toMatchObject([
      {
        id: 'share-one-picture',
        message: 'Pages without an image share the same image',
        fix: { label: 'Make one from the title', site: { path: 'identity.share_fallback', value: 'card' } },
      },
      { id: 'share-site-alt', message: "The site's image has no alt text" },
    ]);
    expect(rows({}, {}, { default_image: 'uuid', share_fallback: 'image' }).map((issue) => issue.id)).toEqual(['share-one-picture']);
  });

  it('tells an editor none of it', () => {
    const editor = checks(
      input({ input: { can: { target: true, site: false }, share: { ...SHARE, missing: 'fonts', svg: true, host: 'http://cms:8080' }, site: { ...SITE, identity: { ...SITE.identity, default_image: 'uuid', share_fallback: 'image' as const } } } }),
    );
    expect(editor.filter((issue) => issue.id.startsWith('share-'))).toEqual([]);
  });
});

describe('isOwnNode', () => {
  const nodes = [
    { id: 'https://example.com/about#breadcrumb', type: 'BreadcrumbList', origin: 'page' as const, at: 2 },
    { id: 'https://other.example/#breadcrumb', type: 'BreadcrumbList', origin: 'hand' as const, item: 0, at: 3 },
  ];
  it('knows the module\'s own trail by its full id', () => {
    expect(isOwnNode(nodes, 'https://example.com/about#breadcrumb')).toBe(true);
  });
  it('does not take a hand-added item with the same fragment for the module\'s', () => {
    expect(isOwnNode(nodes, 'https://other.example/#breadcrumb')).toBe(false);
    expect(isOwnNode(nodes, 'https://example.com/elsewhere#breadcrumb')).toBe(false);
    expect(isOwnNode(nodes, null)).toBe(false);
  });
});

describe('the head rows: stop date, AI use, the Metatag module, verification', () => {
  britishDates();

  const at = (day: string, setup: Setup = {}) => checks(input({ ...setup, input: { today: day, ...setup.input } }));
  const one = (issues: Issue[], id: string) => issues.find((issue) => issue.id === id);

  it('lists a passed stop date to fix, with its one-click remedy', () => {
    const issues = at('2026-11-13', { target: { expires: t('2026-03-01') } });
    expect(one(issues, 'stop-passed')).toMatchObject({ severity: 'fix', message: 'Remove the stop date', detail: 'This page stopped showing in search after 1 March 2026.' });
    expect(afterFix({ target: { expires: t('2026-03-01') }, input: { today: '2026-11-13' } }, 'stop-passed')).not.toContain('stop-passed');
    // Not published: not in search yet, nothing to fix.
    expect(one(at('2026-11-13', { target: { expires: t('2026-03-01') }, input: { published: false } }), 'stop-passed')).toBeUndefined();
  });

  it('lists a stop date ahead as good to know, from the previewed item', () => {
    expect(one(at('2026-11-13', { target: { expires: t('2027-03-12T09:30') } }), 'stop-ahead')).toMatchObject({ severity: 'info', message: 'Stops showing after 12 March 2027, 09:30' });
    expect(one(at('2026-11-13', { target: { expires: t('2027-03-12') } }), 'stop-ahead')?.message).toBe('Stops showing after 12 March 2027');
    // A template's linked date: the node it previews, as its head says.
    const linked = at('2026-11-13', { target: { expires: { source: field('field_end', 'End date').source } }, robotsMeta: 'max-image-preview:large, unavailable_after:2027-05-01T18:00:00+00:00', input: { scope: 'template' } });
    expect(one(linked, 'stop-ahead')?.message).toBe('Stops showing after 1 May 2027, 18:00');
  });

  it('lists a linked stop date the previewed item has passed as good to know, with no fix and no count', () => {
    // "Every Event" follows End date: a past event leaving search is what the type asked for.
    const issues = at('2026-11-13', {
      target: { expires: { source: field('field_end', 'End date').source } },
      robotsMeta: 'max-image-preview:large, unavailable_after:2026-03-01T23:59:59+02:00',
      input: { scope: 'template', typeLabel: 'Event' },
    });
    expect(one(issues, 'stop-passed')).toBeUndefined();
    const row = one(issues, 'stop-passed-linked');
    expect(row).toMatchObject({ severity: 'info', message: 'Stopped showing after 1 March 2026' });
    expect(row?.detail).toBe('The stop date follows a field, so each item leaves search after its own date. This event has passed its date.');
    expect(row?.fix).toBeUndefined();
    expect(countIssues(issues.filter((issue) => issue.id.startsWith('stop-')))).toBe(0);
    // A typed stop date for the whole type stays a fix.
    expect(one(at('2026-11-13', { target: { expires: t('2026-03-01') }, input: { scope: 'template', typeLabel: 'Event' } }), 'stop-passed')?.severity).toBe('fix');
  });

  it('lists a stop date earlier today as passed, not ahead', () => {
    const issues = at('2026-11-13T15:00', { target: { expires: t('2026-11-13T09:00') } });
    expect(one(issues, 'stop-ahead')).toBeUndefined();
    expect(one(issues, 'stop-passed')?.detail).toBe('This page stopped showing in search after 13 November 2026, 09:00.');
    // The day itself lasts to its end.
    expect(one(at('2026-11-13T15:00', { target: { expires: t('2026-11-13') } }), 'stop-ahead')).toBeDefined();
  });

  it('says AI use is read from 1 Feb 2027 until then, and counts nothing', () => {
    const before = at('2026-11-13', { target: { robots: { ai_training: 'deny' } } });
    expect(one(before, 'ai-use-not-yet')).toMatchObject({ severity: 'info', message: 'AI use is read from 1 February 2027' });
    expect(countIssues(before)).toBe(0);
    expect(one(at('2027-02-02', { target: { robots: { ai_training: 'deny' } } }), 'ai-use-not-yet')).toBeUndefined();
    expect(one(at('2026-11-13', { target: { robots: { ai_training: 'allow' } } }), 'ai-use-not-yet')).toBeUndefined();
  });

  it('names the tags that come from the Metatag module', () => {
    const resolved: Partial<Resolved> = {
      head: { title: '', meta: [{ name: 'robots', content: 'max-image-preview:large' }, { name: 'theme-color', content: '#0F8A7E' }], link: [], script: [] },
      sources: [{ list: 'meta', index: 1, source: 'metatag' }],
    };
    const row = one(at('2026-11-13', { resolved }), 'metatag-tags');
    expect(row).toMatchObject({ severity: 'info', message: '1 tag comes from the Metatag module' });
    expect(row?.detail).toContain('theme-color');
    expect(row?.fix).toEqual({ label: 'View output', output: true });
  });

  it('tells administrators the home page lacks the codes, and nobody else', () => {
    const site = { ...SITE, identity: { ...SITE.identity, verification: [{ name: policyFile.verification[0], code: 'abc' }] } };
    const share = { missing: null, theme_logo: null, svg: false, site_alt: '', host: null, home: false } as ShareInfo;
    expect(one(at('2026-11-13', { input: { site, share } }), 'verification-home')?.message).toBe('Verification codes are not on the home page');
    expect(one(at('2026-11-13', { input: { site, share, can: { target: true, site: false } } }), 'verification-home')).toBeUndefined();
    expect(one(at('2026-11-13', { input: { site, share: { ...share, home: true } } }), 'verification-home')).toBeUndefined();
  });

  it("offers the Metatag module's image as the site's image", () => {
    const media = one(at('2026-11-13', { input: { metatagImage: { url: 'https://cms.example.com/og.png', media: 'a1b2' } } }), 'metatag-image');
    expect(media?.fix).toEqual({ label: 'Use it for pages without an image', site: { path: 'identity.share_fallback', value: 'image', also: { path: 'identity.default_image', value: 'a1b2' } } });
    // A plain address: the same action selects "Use this image" in Site ›
    // Sharing, where the image is chosen.
    const plain = one(at('2026-11-13', { input: { metatagImage: { url: 'https://cms.example.com/og.png', media: null } } }), 'metatag-image');
    expect(plain?.fix).toEqual({ label: 'Use it for pages without an image', site: { path: 'identity.share_fallback', value: 'image' } });
    expect(plain?.jump).toEqual({ scope: 'site', tab: 'identity', field: 'identity.share_fallback' });
    expect(one(at('2026-11-13', { input: { metatagImage: { url: 'x', media: 'a1b2' }, can: { target: true, site: false } } }), 'metatag-image')).toBeUndefined();
    // Once the site uses an image for pages without one, nothing to offer.
    const using = { ...SITE, identity: { ...SITE.identity, share_fallback: 'image' as const, default_image: 'a1b2' } };
    expect(one(at('2026-11-13', { input: { site: using, metatagImage: { url: 'https://cms.example.com/og.png', media: 'a1b2' } } }), 'metatag-image')).toBeUndefined();
    const other = { ...SITE, identity: { ...SITE.identity, share_fallback: 'image' as const, default_image: 'c3d4' } };
    expect(one(at('2026-11-13', { input: { site: other, metatagImage: { url: 'https://cms.example.com/og.png', media: 'a1b2' } } }), 'metatag-image')).toBeUndefined();
  });
});

describe('the home page (front-page)', () => {
  const HOME = 'https://www.example.com/';
  const home = (setup: Setup = {}): Setup => ({
    canonical: HOME,
    ...setup,
    facts: { url: HOME, title: 'Home', ...setup.facts },
    home: setup.home ?? {},
  });
  const named = (setup: Setup) => find(home(setup), 'home-name');

  it('a page named Home says what the site offers, not "Make the title specific"', () => {
    const issue = named({});
    expect(issue).toMatchObject({ severity: 'improve', message: 'Say what the site offers' });
    // Titled and shared by the site: the name is the problem, renamed in
    // Page data; a suggested search title would not fix it, and no field
    // here renames the page, so there is none to show.
    expect(issue?.detail).toBe('This page is called “Home”, so your site name titles it. Rename the page in Page data to say what the site offers.');
    expect(issue?.jump).toBeUndefined();
    // Set by its alias: the same sentence (the address row speaks once the alias moves).
    expect(named({ home: { info: { alias: '/home', page_alias: '/home' } } })?.detail).toBe(issue?.detail);
    // A real title typed: the name is still what to fix, in Page data.
    expect(named({ target: { title: t('Accounting software') } })).toMatchObject({ detail: 'This page is called “Home”. Rename the page in Page data to say what the site offers.', jump: undefined });
    // The site's name typed as the title too: renaming the page leaves it, so both are said, and Show leads to the title.
    expect(named({ target: { title: t('Example') } })).toMatchObject({
      detail: "This page is called “Home”, and the title set here is only your site's name. Rename the page in Page data, then rewrite or clear the title.",
      jump: { tab: 'search', field: 'title' },
    });
    expect(named({ target: { title: t('Welcome') } })?.detail).toBe('This page is called “Home”, and the title set here, “Welcome”, says nothing either. Rename the page in Page data, then rewrite or clear the title.');
    expect(find(home({ input: { ai: true } }), 'home-name')?.fix).toBeUndefined();
    expect(ids(checks(input(home())))).not.toContain('title-generic');
    // Elsewhere "Home" is only generic.
    const elsewhere = ids(checks(input({ facts: { title: 'Home' } })));
    expect(elsewhere).toContain('title-generic');
    expect(elsewhere).not.toContain('home-name');
    // The title the site's name makes can't match the main heading ("Pricing"):
    // the name is what to fix, said once.
    expect(ids(checks(input(home())))).not.toContain('title-heading');
    expect(ids(checks(input(home({ target: { title: t('Accounting software') } }))))).toContain('title-heading');
    // Nor a title typed as only the site's name: the same title, said once.
    expect(ids(checks(input(home({ facts: { title: 'Studio' }, target: { title: t('Example') } }))))).not.toContain('title-heading');
    // Drupal's own site name is the site's name too.
    expect(named({ facts: { title: 'Example Inc' } })).toBeDefined();
    expect(input(home({ facts: { title: 'Example Inc' } })).texts.title).toBe('Example');
  });

  it('a page staged to stop being the home page is not judged as one', () => {
    const leaving = home({ target: { robots: { noindex: true } }, input: { front: 'leaving' } });
    expect(ids(checks(input(leaving)))).not.toContain('home-name');
    expect(ids(checks(input(leaving)))).not.toContain('home-noindex');
    expect(ids(checks(input(leaving)))).toContain('noindex');
    // Titled by the site until then: once published, its vague name titles it.
    expect(find(leaving, 'leaving-name')).toMatchObject({
      severity: 'improve',
      message: 'Rename the page before you publish',
      detail: 'This page stops being the home page when you publish, and its name, “Home”, then titles it. Rename the page in Page data to say what it is.',
    });
    expect(find(leaving, 'leaving-name')?.jump).toBeUndefined();
    expect(find(home({ input: { front: 'leaving', scope: 'template', typeLabel: 'Event' } }), 'leaving-name')?.detail).toBe(
      'This event stops being the home page when you publish, and its title, “Home”, then titles it. Rename the event to say what it is.',
    );
    // A real name: nothing to say.
    expect(find(home({ facts: { title: 'Industrial pumps' }, input: { front: 'leaving' } }), 'leaving-name')).toBeUndefined();
  });

  it('a title that is only the brand, a vague word in its own language only, and a vague shared title', () => {
    const brand: Setup = { facts: { title: 'Pricing for teams' }, target: { title: t('Example'), title_end: t('') }, input: { ai: true } };
    expect(named(brand)?.detail).toBe("The title is only your site's name. Say in it what the site offers.");
    // A vague word typed as the title, on a page with a real name: the word is named.
    const welcome = named({ facts: { title: 'Pricing for teams' }, target: { title: t('Welcome') } });
    expect(welcome?.detail).toBe('“Welcome” says nothing about the site. Say in the title what the site offers.');
    // Its fix suggests a title; one that says what the site offers clears the row.
    expect(named(brand)?.fix).toEqual({ label: 'Suggest', suggest: 'title' });
    expect(named({ ...brand, target: { title: t('Pricing for small teams'), title_end: t('') } })).toBeUndefined();
    expect(named({ facts: { title: 'Etusivu' }, input: { langcode: 'fi' } })).toBeDefined();
    // "start" is vague in English only.
    expect(named({ facts: { title: 'Start Up Labs' }, input: { langcode: 'de' } })).toBeUndefined();
    expect(named({ facts: { title: 'Start' }, input: { langcode: 'de' } })).toBeUndefined();
    expect(named({ facts: { title: 'Start' }, input: { langcode: 'en' } })).toBeDefined();
    // The title says what the site offers, the page is still named "Home":
    // the detail is about the name, never the good title links now show.
    const titled = named({ target: { title: t('Accounting software for small firms') } });
    expect(titled?.detail).toBe('This page is called “Home”. Rename the page in Page data to say what the site offers.');
    expect(input(home({ target: { title: t('Accounting software for small firms') } })).texts.social_title).toBe('Accounting software for small firms');
    expect(named({ facts: { title: 'Accounting software for small firms' } })).toBeUndefined();
    // A vague social title of its own: said, and led to.
    const shared = named({ facts: { title: 'Accounting software for small firms' }, target: { social: { title: t('Home') } } });
    expect(shared).toMatchObject({ detail: 'Links to your home page show “Home”. Say in the social title what the site offers.', jump: { tab: 'social', field: 'social.title' } });
    // A page staged to become the home page is judged as one.
    expect(named({ input: { front: 'staged' } })).toBeDefined();
  });

  it('a node home page names its title and offers no title of its own', () => {
    const issue = named({ input: { scope: 'template', typeLabel: 'Event' } });
    expect(issue?.detail).toBe("This event's title is “Home”, so your site name titles it. Rename the event to say what the site offers.");
    expect(issue?.fix).toBeUndefined();
  });

  it('a composed title keeps its words, and the name is still judged', () => {
    // "Home in Helsinki": the main part is the builder's; the page is still named Home.
    const setup = home({ input: { scope: 'template', typeLabel: 'Event' }, target: { title: { parts: [{ fact: 'title' }, t(' in Helsinki')] } } });
    expect(input(setup).texts.title).toBe('Home in Helsinki | Example');
    expect(ids(checks(input(setup)))).toContain('home-name');
  });

  it('hiding the home page is graded by where it is set', () => {
    const own = find(home({ target: { robots: { noindex: true } } }), 'home-noindex');
    expect(own).toMatchObject({ severity: 'fix', message: 'Show your home page in search' });
    expect(own?.detail).toBe('Search engines read your site name and icon from your home page. Set on this page.');
    // Verification codes are named only when some are set.
    const codes = find(home({ target: { robots: { noindex: true } }, input: { site: { ...SITE, identity: { ...SITE.identity, verification: [{ name: 'example-site-verification', code: 'abc' }] } } } }), 'home-noindex');
    expect(codes?.detail).toBe('Search engines read your site name from your home page, with its icon and verification codes. Set on this page.');
    // True for the setup: a public base with a path, a headless frontend.
    const sub = find(home({ target: { robots: { noindex: true } }, home: { info: { at_root: false } }, input: { origin: { url: 'https://www.example.com/shop', source: 'settings' } } }), 'home-noindex');
    expect(sub?.detail).toMatch(/^Search engines read site names and icons from https:\/\/www\.example\.com\/, which this site does not control\. Set on this page\./);
    expect(sub?.detail).not.toContain('your site name from');
    const frontend = find(home({ target: { robots: { noindex: true } }, input: { headless: true, origin: { url: 'https://www.example.com', source: 'frontend' } } }), 'home-noindex');
    expect(frontend?.detail).toMatch(/^If your frontend serves your home page at its home address, search engines read your site name/);
    expect(own?.fix?.label).toBe('Show in search results');
    expect(ids(checks(input(home({ target: { robots: { noindex: true } } }))))).not.toContain('noindex');
    const site = find(home({ site: { robots: { noindex: true, max_image_preview: 'large' } } }), 'home-noindex');
    expect(site).toMatchObject({ severity: 'fix', jump: { scope: 'site', field: 'values.robots.noindex' } });
    expect(site?.detail).toContain('Set for the whole site.');
    // Only a settings file: per environment.
    const config = find(home({ robotsMeta: 'noindex' }), 'home-noindex');
    expect(config?.severity).toBe('improve');
    expect(config?.detail).toContain('it applies to this environment only and does not travel with configuration');
    // About to become the home page, never published.
    const staged = find(home({ target: { robots: { noindex: true } }, input: { front: 'staged', published: false } }), 'home-noindex');
    expect(staged?.severity).toBe('fix');
    expect(staged?.detail).toMatch(/^This page becomes your home page when you publish\./);
    // A home page never published is not reported.
    expect(find(home({ target: { robots: { noindex: true } }, input: { published: false } }), 'home-noindex')).toBeUndefined();
  });

  it('a template that renders the home page is judged for it', () => {
    const setup: Setup = { target: { robots: { noindex: true } }, input: { scope: 'template', governsFront: { nid: '3', label: 'Welcome' } } };
    const issues = checks(input(setup));
    expect(issues.find((issue) => issue.id === 'home-noindex')).toMatchObject({ severity: 'fix', message: 'Show your home page in search' });
    expect(issues.find((issue) => issue.id === 'home-noindex')?.detail).toMatch(/^This also applies to your home page Welcome\./);
    expect(issues.find((issue) => issue.id === 'noindex')?.message).toBe('Show this article in search');
    // Its shared settings are said, good to know.
    expect(issues.find((issue) => issue.id === 'home-shared')).toMatchObject({
      severity: 'info',
      message: 'Your home page uses this template',
      detail: '“Welcome” is your home page: its title and description follow every article. A Canvas page as the home page can have its own.',
    });
    // Previewing the home node itself: named once, above the rows.
    const itself = find(home({ input: { scope: 'template', governsFront: { nid: '3', label: 'Welcome' } } }), 'home-shared');
    expect(itself).toMatchObject({ message: 'This article is your home page', detail: 'Its title and description follow every article. A Canvas page as the home page can have its own.' });
    // Without a description of its own, the home node's is the site's.
    const described = find(
      home({ input: { scope: 'template', governsFront: { nid: '3', label: 'Welcome' } }, facts: { description: 'Human expertise.' }, flags: { description: { derived: true, site: true } } }),
      'home-shared',
    );
    expect(described?.detail).toBe("Its title follows every article, and its description is the site's. A Canvas page as the home page can have its own.");
  });

  it('sending search engines elsewhere from the home page is to fix, exactly', () => {
    const away = home({ target: { canonical: '/welcome' }, canonical: 'https://www.example.com/welcome' });
    expect(find(away, 'home-canonical')).toMatchObject({ severity: 'fix', message: 'Your home page sends search engines to another address' });
    const remove = find(away, 'home-canonical')?.fix;
    expect(remove && 'apply' in remove && remove.label === 'Remove' && remove.apply({ canonical: '/welcome', title: t('Welcome') })).toEqual({ title: t('Welcome') });
    expect(ids(checks(input(away)))).not.toContain('canonical-elsewhere');
    // An http address on an https base is another address; set for the site, nothing to remove here.
    expect(find(home({ canonical: 'http://www.example.com/' }), 'home-canonical')?.severity).toBe('fix');
    expect(find(home({ canonical: 'http://www.example.com/' }), 'home-canonical')?.fix).toBeUndefined();
  });

  it('text previews off and links not followed cost the home page', () => {
    const off = home({ target: { robots: { nosnippet: true } } });
    expect(find(off, 'home-snippet-off')).toMatchObject({ severity: 'improve', message: 'Text previews are off on your home page' });
    expect(find(off, 'home-snippet-off')?.detail).toContain('AI answers in search cannot quote the page');
    expect(ids(checks(input(off)))).not.toContain('snippet-off');
    const nofollow = home({ target: { robots: { nofollow: true } } });
    expect(find(nofollow, 'home-nofollow')).toMatchObject({ severity: 'improve', message: "Search engines won't follow links from your home page" });
    expect(afterFix(nofollow, 'home-nofollow')).not.toContain('home-nofollow');
  });

  it('a home page address that will stop working is to fix, for who can fix it', () => {
    const moved = (siteConfig: boolean) => home({ home: { info: { alias: '/home', page_alias: '/home' } }, input: { alias: '/start', can: { target: true, site: true, site_config: siteConfig } } });
    const admin = find(moved(true), 'home-address');
    expect(admin).toMatchObject({ severity: 'fix', message: 'Your home page will show “Page not found”', fix: { href: 'admin/config/system/site-information' } });
    expect(admin?.detail).toBe('The home page is set by its address /home, and this page will be at /start once published. Set the home page to its permanent address /page/5 in Basic site settings.');
    const editor = find(moved(false), 'home-address');
    expect(editor?.detail).toContain('A site administrator can fix this by setting the home page to its permanent address /page/5.');
    expect(editor?.fix).toBeUndefined();
    // Unchanged, or set by the permanent address: nothing to say.
    expect(find(home({ home: { info: { alias: '/home', page_alias: '/home' } }, input: { alias: '/home' } }), 'home-address')).toBeUndefined();
    expect(find(home({ input: { alias: '/start' } }), 'home-address')).toBeUndefined();
    // The setting names an older alias the page keeps beside its newest one,
    // which Page data shows: / opens, and moving the newest leaves the old one.
    expect(find(home({ home: { info: { alias: '/start', page_alias: '/home' } }, input: { alias: '/home' } }), 'home-address')).toBeUndefined();
    expect(find(home({ home: { info: { alias: '/start', page_alias: '/home' } }, input: { alias: '/welcome' } }), 'home-address')).toBeUndefined();
    // A cleared alias differs too: the alias the setting names goes with it.
    const cleared = find(home({ home: { info: { alias: '/home', page_alias: '/home' } }, input: { alias: '' } }), 'home-address');
    expect(cleared?.detail).toMatch(/^The home page is set by its address \/home, and this page may have no address of its own once published\./);
    // Only the current home page: a staged one is not served at its alias yet.
    expect(find(home({ home: { info: { alias: '/home', page_alias: '/home' } }, input: { alias: '/start', front: 'staged' } }), 'home-address')).toBeUndefined();
    // A language root that opens nothing.
    const root = find(home({ home: { info: { missing: [{ langcode: 'fi', path: '/fi' }] } }, input: { languageNames: { en: 'English', fi: 'Finnish' } } }), 'home-language:fi');
    expect(root).toMatchObject({ severity: 'fix', message: "/fi doesn't open your home page" });
    expect(root?.detail).toContain("the Finnish version doesn't have");
    // A page per language has no one permanent address: who and where, still.
    const perLanguage = (siteConfig: boolean) =>
      find(home({ home: { info: { permanent: null, missing: [{ langcode: 'fi', path: '/fi' }] } }, input: { can: { target: true, site: true, site_config: siteConfig } } }), 'home-language:fi');
    expect(perLanguage(false)?.detail).toMatch(/ A site administrator can fix this in Basic site settings\.$/);
    expect(perLanguage(false)?.fix).toBeUndefined();
    expect(perLanguage(true)?.detail).toMatch(/ Fix it in Basic site settings\.$/);
    // Aliases are looked up ignoring case: a setting typed "/Home" still opens /home.
    expect(find(home({ home: { info: { alias: '/Home', page_alias: '/home' } }, input: { alias: '/home' } }), 'home-address')).toBeUndefined();
  });

  it('a prefixed default language is reported where prefixes negotiate', () => {
    expect(find(home({ home: { info: { prefix: 'en' } } }), 'home-prefixed')).toMatchObject({
      severity: 'improve',
      detail: "/ and /en show the same page, while the site's structured data names / as the home page. Remove the prefix of the default language in language detection, or redirect / to /en.",
    });
    // Domains (or no prefix): the server reports none.
    expect(find(home(), 'home-prefixed')).toBeUndefined();
  });

  it('a home page typed as one article or product, and what it shares', () => {
    expect(find(home({ target: { schema: { type: 'BlogPosting' } } }), 'home-listing')?.message).toBe('Your home page lists articles');
    expect(find(home({ target: { schema: { type: 'Product' } } }), 'home-listing')?.message).toBe('Your home page shows many products');
    expect(find(home(), 'home-listing')).toBeUndefined();
    // A node home page: its type is every article's, and it may be one.
    expect(find(home({ target: { schema: { type: 'BlogPosting' } }, input: { scope: 'template', typeLabel: 'Article' } }), 'home-listing')).toBeUndefined();
    // The page's own image: what the page shows, nothing to say.
    expect(find(home(), 'home-image')).toBeUndefined();
    expect(find(home({ resolved: { image: null, share: { made: 'card', url: 'x' } } }), 'home-image')?.message).toBe('Links to your home page show your logo and site name');
  });

  it('one site name, said to who can set it', () => {
    const two = find(home({ home: { info: { site_name: 'Example' } } }), 'home-site-name');
    expect(two).toMatchObject({ severity: 'info', fix: { label: 'Add “Example”', site: { path: 'identity.alternate_names', value: ['Example'] } } });
    expect(find(home({ home: { info: { site_name: 'Example' } }, input: { can: { target: true, site: false } } }), 'home-site-name')).toBeUndefined();
    // Five other names already: no sixth is offered or advised.
    const full = find(home({ home: { info: { site_name: 'Example' } }, input: { site: { ...SITE, identity: { ...SITE.identity, alternate_names: ['A', 'B', 'C', 'D', 'E'] } } } }), 'home-site-name');
    expect(full?.fix).toBeUndefined();
    expect(full?.detail).toMatch(/” and the site is named “Example”\. Use one name in both\.$/);
    // Once the site name is one of the other names: nothing.
    expect(find(home({ home: { info: { site_name: 'Example' } }, input: { site: { ...SITE, identity: { ...SITE.identity, alternate_names: ['Example'] } } } }), 'home-site-name')).toBeUndefined();
    // Same name, in any language: nothing.
    expect(find(home({ input: { langcode: 'fi' } }), 'home-site-name')).toBeUndefined();
    // The website's own name is what is compared: the one its node carries.
    const apart = { ...SITE, identity: { ...SITE.identity, name: 'Humanify Example Ventures Inc.', site_name: 'Humanify Studio' } };
    expect(find(home({ home: { info: { site_name: 'Humanify Studio' } }, input: { site: apart } }), 'home-site-name')).toBeUndefined();
    expect(find(home({ home: { info: { site_name: 'Humanify' } }, input: { site: apart } }), 'home-site-name')?.detail).toMatch(/your structured data says “Humanify Studio” and the site is named “Humanify”/);
    const translated = find(
      home({ home: { info: { names_differ: true } }, input: { site: { ...SITE, identity: { ...SITE.identity, name: '' } } } }),
      'home-site-name',
    );
    expect(translated).toMatchObject({ message: 'Your site name is translated', jump: { field: 'identity.name' } });
  });

  it('a home page without a description asks for the whole site', () => {
    expect(find(home({ facts: { description: '' } }), 'description-missing')?.detail).toBe(
      "Describe the whole site: what it offers and who it's for. Without one, search engines pick text from the page.",
    );
  });

  it("a home page described by the site's description asks for nothing (describe-the-publisher)", () => {
    // The server gives the site's description, cut as a derived one.
    const described = home({
      facts: { description: 'Human expertise that amplifies what your AI agents can do: creative direction, editorial judgment and strategy for every team.' },
      flags: { description: { derived: true, site: true } },
    });
    const found = ids(checks(input(described)));
    expect(found).not.toContain('description-missing');
    // Never the editor's to shorten.
    expect(found).not.toContain('description-long');
  });
});

describe("the site's profiles (suggest-profiles-instead-of-following)", () => {
  const profile = (url: string) => ({ url, profile: true, email: null });
  // Two buttons in a page region, each linking one profile.
  const buttons: PublisherComponent[] = [
    { source: 'region', links: [profile('https://social.example.com/example')], legal: null },
    { source: 'region', links: [profile('https://videos.example.org/example'), { url: 'mailto:hello@example.com', profile: false, email: 'hello@example.com' }], legal: null },
  ];
  const admin = { target: true, site: true };
  const row = (id: string, identity: Partial<Identity> = {}, publisher: PublisherComponent[] = buttons, can = admin) =>
    find({ input: { publisher, can, site: { ...SITE, identity: { ...SITE.identity, ...identity } } } }, id);
  const eleven: PublisherComponent[] = [{ source: 'region', links: Array.from({ length: 11 }, (_, at) => profile(`https://social${at}.example.com/example`)), legal: null }];

  it('names the profiles the site links in the identity row while none is typed, and offers them', () => {
    const issue = row('identity-incomplete', { same_as: [], logo: '' });
    expect(issue).toMatchObject({
      severity: 'info',
      message: 'Search engines know little about who runs this site: no logo, no profile link.',
      detail: 'Every page links social.example.com/example and videos.example.org/example.',
      // To Profiles, though the logo is the first gap.
      jump: { scope: 'site', tab: 'identity', field: 'identity.same_as' },
    });
    expect(issue?.fix).toEqual({
      label: 'Use these profiles',
      site: { path: 'identity.same_as', value: ['https://social.example.com/example', 'https://videos.example.org/example'] },
    });
    // Good to know: never counted.
    expect(countIssues(checks(input({ input: { publisher: buttons, can: admin, site: { ...SITE, identity: { ...SITE.identity, same_as: [] } } } })))).toBe(0);
    expect(row('profiles-differ', { same_as: [] })).toBeUndefined();
    expect(row('identity-incomplete', { same_as: [] }, [buttons[0]])?.fix?.label).toBe('Use this profile');
  });

  it('reads no profile from a stored follow link (seo-checks "Profiles that follow the footer")', () => {
    // A link stored by the release before: no profile, whatever it points at.
    const stale = { same_as: [], links: { same_as: { source: 'region', uuid: 'footer-uuid', props: ['href'] } } } as Partial<Identity>;
    expect(row('identity-incomplete', stale)?.message).toMatch(/no profile link\.$/);
    expect(row('profiles-differ', stale)).toBeUndefined();
  });

  it('names more than ten with no fix', () => {
    const issue = row('identity-incomplete', { same_as: [] }, eleven);
    expect(issue?.detail).toContain('social10.example.com/example');
    expect(issue?.detail).toMatch(/ Profiles hold at most ten\.$/);
    expect(issue?.fix).toBeUndefined();
  });

  it('keeps the identity row as it was with nothing to offer', () => {
    const issue = row('identity-incomplete', { same_as: [], logo: '' }, []);
    expect(issue?.detail).toBeUndefined();
    expect(issue?.fix).toBeUndefined();
    expect(issue?.jump?.field).toBe('identity.logo');
  });

  it('reports a profile Profiles miss, to improve, and adds it', () => {
    const issue = row('profiles-differ');
    expect(issue).toMatchObject({
      severity: 'improve',
      message: 'Match the profiles your site links',
      detail: "Every page links videos.example.org/example, which Profiles don't list.",
      jump: { scope: 'site', tab: 'identity', field: 'identity.same_as' },
    });
    expect(issue?.fix).toEqual({
      label: 'Use these profiles',
      site: { path: 'identity.same_as', value: ['https://social.example.com/example', 'https://videos.example.org/example'] },
    });
  });

  it('reports a changed handle, and replaces it, keeping a knowledge base entry', () => {
    const changed: PublisherComponent[] = [{ source: 'region', links: [profile('https://social.example.com/@new')], legal: null }];
    const issue = row('profiles-differ', { same_as: ['https://social.example.com/@old', 'https://kb.example.org/wiki/Example'] }, changed);
    expect(issue?.detail).toBe("Every page links social.example.com/@new, which Profiles don't list. Profiles list social.example.com/@old, which your site doesn't link.");
    expect(issue?.fix).toEqual({ label: 'Use these profiles', site: { path: 'identity.same_as', value: ['https://social.example.com/@new', 'https://kb.example.org/wiki/Example'] } });
  });

  it('is absent once they match, for a knowledge base entry, and for editors', () => {
    const typed = ['https://kb.example.org/wiki/Example', 'http://WWW.social.example.com/example/', 'https://videos.example.org/example'];
    expect(row('profiles-differ', { same_as: typed })).toBeUndefined();
    expect(row('profiles-differ', {}, buttons, { target: true, site: false })).toBeUndefined();
    expect(row('identity-incomplete', { same_as: [] }, buttons, { target: true, site: false })).toBeUndefined();
  });

  it('offers no fix past the ten Profiles hold', () => {
    const nine = Array.from({ length: 9 }, (_, at) => `https://kb${at}.example.org/wiki/Example`);
    const issue = row('profiles-differ', { same_as: nine });
    expect(issue?.severity).toBe('improve');
    expect(issue?.fix).toBeUndefined();
  });
});
