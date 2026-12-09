// cspell:ignore Kevätmessut huhtikuuta toukokuuta
import { describe, expect, it } from 'vitest';

import { REGISTRY, RULES } from './data.test-helper';
import { groupLine } from './controls';
import { type Part, type ReadFact, dateWords, factSource, itemKind, itemName, judged, pagePlace, placePart, readback, setDateLocale, valueAt } from './readback';
import type { GraphNode, SchemaType } from './types';

const HOME = 'https://example.com/';
const URL = 'https://example.com/lamp';
const ID = { identity: `${HOME}#identity`, website: `${HOME}#website`, page: `${URL}#webpage`, main: `${URL}#primary` };

const site = [
  { '@type': 'Organization', '@id': ID.identity, name: 'Humanify Studio', url: HOME },
  { '@type': 'WebSite', '@id': ID.website, url: HOME, name: 'Humanify Studio', publisher: { '@id': ID.identity } },
];

/** A graph of the site nodes, a page node and, when given, a main node. */
function graph(main: Record<string, unknown> | null, page: Record<string, unknown> = {}, extra: Record<string, unknown>[] = []) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...site,
      { '@type': 'WebPage', '@id': ID.page, url: URL, name: 'Oak desk lamp | Shop', isPartOf: { '@id': ID.website }, ...page },
      ...(main ? [{ '@id': ID.main, mainEntityOfPage: { '@id': ID.page }, ...main }] : []),
      ...extra,
    ],
  };
}

const read = (type: string, g: ReturnType<typeof graph>, locale = 'en', nodes: GraphNode[] = [], registry = REGISTRY, front = false) =>
  readback({ graph: g, url: URL, registry, rules: RULES, type, nodes, locale, front });

/** The sentence as text. */
const text = (parts: Part[] | null) =>
  parts?.map((part) => (typeof part === 'string' ? part : part.text)).join('') ?? null;

const product = (offers: Record<string, unknown>) => ({
  '@type': 'Product',
  name: 'Oak desk lamp',
  offers: { '@type': 'Offer', ...offers },
});

describe('readback()', () => {
  it('reads a product back, from the graph only', () => {
    const lamp = product({ price: '89', priceCurrency: 'EUR', availability: 'https://schema.org/InStock', seller: { '@id': ID.identity } });
    const result = read('Product', graph(lamp));
    expect(text(result.sentence)).toBe('Oak desk lamp, a product sold by Humanify Studio for €89, in stock.');
    // Each fact is a part of its own, with where it is set.
    expect(result.sentence?.filter((part) => typeof part !== 'string')).toEqual([
      { slot: 'name', label: 'Name', text: 'Oak desk lamp', full: 'Oak desk lamp', prop: 'name' },
      { slot: 'seller', label: 'Seller', text: 'Humanify Studio', full: 'Humanify Studio', prop: 'sold_here', site: 'identity.name' },
      { slot: 'price', label: 'Price', text: '€89', full: '€89', prop: 'offers_price' },
      { slot: 'availability', label: 'Availability', text: 'in stock', full: 'in stock', prop: 'offers_availability' },
    ]);
  });

  it('never says what the graph does not carry', () => {
    // No seller: no "sold by".
    expect(text(read('Product', graph(product({ price: '89', priceCurrency: 'EUR' }))).sentence)).toBe('Oak desk lamp, a product for €89.');
    // A monthly price stored without its billing: no period.
    expect(text(read('Product', graph(product({ price: '2500', priceCurrency: 'EUR' }))).sentence)).toBe('Oak desk lamp, a product for €2,500.');
    // With its billing: the period.
    const monthly = product({ price: '2500', priceCurrency: 'EUR', priceSpecification: { '@type': 'UnitPriceSpecification', price: '2500', billingDuration: 'P1M' } });
    expect(text(read('Product', graph(monthly)).sentence)).toBe('Oak desk lamp, a product for €2,500 a month.');
    // No currency: a number.
    expect(text(read('Product', graph(product({ price: '89.5' }))).sentence)).toBe('Oak desk lamp, a product for 89.50.');
    // A withheld product: what ships is a web page.
    expect(text(read('Product', graph(null)).sentence)).toBe('Oak desk lamp | Shop, a web page of Humanify Studio.');
  });

  it('has a sentence for every kind and variant', () => {
    const service = { '@type': 'Service', name: 'Studio membership', provider: { '@id': ID.identity }, offers: { '@type': 'Offer', price: '2500', priceCurrency: 'EUR', priceSpecification: { billingDuration: 'P1Y' } } };
    expect(text(read('Service', graph(service)).sentence)).toBe('Studio membership, a service from Humanify Studio for €2,500 a year.');
    const article = { '@type': 'BlogPosting', headline: 'Hello', author: { '@type': 'Person', name: 'Ada' }, datePublished: '2026-03-02T09:00:00+02:00' };
    // An English site with no country.
    expect(text(read('BlogPosting', graph(article)).sentence)).toBe('Hello, a blog post by Ada, published March 2, 2026, 09:00.');
    expect(text(read('Article', graph({ '@type': 'Article', headline: 'Hello' })).sentence)).toBe('Hello, an article.');
    const event = { '@type': 'Event', name: 'Spring fair', startDate: '2027-04-05', location: { '@type': 'Place', name: 'The New Mill', address: { '@type': 'PostalAddress', addressLocality: 'Leeds' } } };
    expect(text(read('Event', graph(event)).sentence)).toBe('Spring fair, an event at The New Mill, Leeds, starting April 5, 2027.');
    expect(text(read('ProfilePage', graph({ '@type': 'Person', name: 'Ada', jobTitle: 'Engineer' }, { '@type': 'ProfilePage' })).sentence)).toBe('Ada, Engineer, on a profile page.');
    expect(text(read('AboutPage', graph(null, { '@type': 'AboutPage', name: 'About us' })).sentence)).toBe('About us, the page about Humanify Studio.');
    expect(text(read('WebPage', graph(null)).sentence)).toBe('Oak desk lamp | Shop, a web page of Humanify Studio.');
    // A page title as a fact of the page, set in Search.
    expect(read('WebPage', graph(null)).facts[0]).toMatchObject({ label: 'Name', fact: 'title' });
    // The page the server built as the home page (front-page).
    expect(text(read('WebPage', graph(null, { name: 'Home', about: { '@id': ID.identity } }), 'en', [], REGISTRY, true).sentence)).toBe('Home, the home page of Humanify Studio.');
    // An `about` added by hand, even the identity, is not the home page: a
    // web page as any other.
    expect(text(read('WebPage', graph(null, { name: 'Pumps', about: { '@type': 'Thing', name: 'Pumps' } })).sentence)).toBe('Pumps, a web page of Humanify Studio.');
    expect(text(read('WebPage', graph(null, { name: 'About us', about: { '@id': ID.identity } })).sentence)).toBe('About us, a web page of Humanify Studio.');
  });

  it('formats prices and dates in the dialog language', () => {
    const lamp = product({ price: '2500', priceCurrency: 'EUR', seller: { '@id': ID.identity } });
    const finnish = read('Product', graph(lamp), 'fi');
    expect(finnish.facts.find((fact) => fact.slot === 'price')?.text).toBe('2 500 €');
    const event = { '@type': 'Event', name: 'Kevätmessut', startDate: '2027-04-05' };
    expect(read('Event', graph(event), 'fi').facts.find((fact) => fact.slot === 'start')?.text).toBe('5. huhtikuuta 2027');
  });

  it('lists the facts when the sentence has no translation', () => {
    const registry = { ...REGISTRY, Product: { ...REGISTRY.Product, say: null } };
    const result = read('Product', graph(product({ price: '89', priceCurrency: 'EUR', seller: { '@id': ID.identity } })), 'fi', [], registry);
    expect(result.sentence).toBeNull();
    expect(result.facts.map((fact) => [fact.label, fact.text])).toEqual([
      ['Name', 'Oak desk lamp'],
      ['Seller', 'Humanify Studio'],
      ['Price', '89,00 €'.replace(',00', '')],
    ]);
  });

  it('shortens long facts in a sentence past 40 words, and names them whole', () => {
    const name = Array.from({ length: 45 }, (_, at) => `word${at}`).join(' ');
    const result = read('Product', graph({ ...product({ price: '89' }), name }));
    const fact = result.sentence?.find((part) => typeof part !== 'string' && part.slot === 'name');
    expect(fact).toMatchObject({ text: 'word0 word1 word2 word3 word4 word5 word6 word7…', full: name });
    // A short sentence is whole.
    expect(text(read('Product', graph(product({ price: '89' }))).sentence)).toBe('Oak desk lamp, a product for 89.');
  });

  it('names the hand-added items that ship', () => {
    const extra = [
      { '@type': 'FAQPage', '@id': `${URL}#faq` },
      { '@type': 'Thing', name: 'Opening hours' },
    ];
    const nodes: GraphNode[] = [
      { id: `${URL}#faq`, type: 'FAQPage', origin: 'hand', item: 0, at: 3 },
      { id: null, type: 'Thing', origin: 'hand', item: 1, at: 4 },
      { id: `${URL}#gone`, type: 'Thing', origin: 'hand', item: 2, left_out: 'skip' },
    ];
    expect(read('WebPage', graph(null, {}, extra), 'en', nodes).hand).toEqual(['FAQ', 'Opening hours']);
  });

  it('names an unnamed hand-added item in plain words, never by its schema.org type', () => {
    const extra = [
      { '@type': 'Review', reviewBody: 'Great' },
      { '@type': 'AggregateRating', ratingValue: '4.5' },
      { '@type': 'EmployerAggregateRating', ratingValue: '4' },
      { '@type': 'Corporation' },
      { '@type': 'Thing' },
    ];
    const nodes: GraphNode[] = extra.map((node, item) => ({ id: null, type: node['@type'], origin: 'hand', item, at: 3 + item }));
    expect(read('WebPage', graph(null, {}, extra), 'en', nodes).hand).toEqual(['a review', 'an overall rating', 'an employer rating', 'an organization', 'an item']);
  });

  it('says what a hand-added item is, apart from its own name', () => {
    expect(itemKind({ '@type': 'FAQPage', name: 'Pricing questions' }, RULES)).toBe('FAQ');
    expect(itemName({ '@type': 'FAQPage', name: 'Pricing questions' }, RULES)).toBe('Pricing questions');
    expect(itemKind({ '@type': 'Review' }, RULES)).toBe('a review');
    // A trail by its crumbs, at most 40 characters.
    expect(itemName({ '@type': 'BreadcrumbList', itemListElement: [{ name: 'Jobs' }, { name: 'Open roles' }] }, RULES)).toBe('Breadcrumb “Jobs › Open roles”');
    expect(itemName({ '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home' }, { name: 'People and culture at the company' }, { name: 'Leads' }] }, RULES)).toBe('Breadcrumb “Home › People and culture at the…”');
    expect(itemName({ '@type': 'BreadcrumbList', itemListElement: [] }, RULES)).toBe('Breadcrumb');
  });

  it('counts hand-added items of one name', () => {
    const extra = [{ '@type': 'BreadcrumbList' }, { '@type': 'BreadcrumbList' }, { '@type': 'FAQPage' }];
    const nodes: GraphNode[] = extra.map((node, item) => ({ id: null, type: node['@type'], origin: 'hand', item, at: 3 + item }));
    expect(read('WebPage', graph(null, {}, extra), 'en', nodes).hand).toEqual(['Breadcrumb (2)', 'FAQ']);
  });

  it('judges a withheld main node by its own values', () => {
    const withheld = { '@type': 'Event', '@id': `${URL}#primary`, name: 'Concert', startDate: '2027-06-19T19:00', organizer: { '@id': ID.identity } };
    const shipped = graph(null, {});
    const { node, index } = judged(shipped, { node: `${URL}#primary` }, `${URL}#primary`, withheld);
    expect(node).toBe(withheld);
    // Its references are followed into the graph that ships.
    expect(valueAt(node, 'startDate', index)).toBe('2027-06-19T19:00');
    expect(valueAt(node, 'organizer.name', index)).toBe('Humanify Studio');
    // A node of the graph is its own; another node is never the withheld one.
    expect(judged(shipped, { node: `${URL}#webpage` }, `${URL}#primary`, withheld).node?.['@type']).toBe('WebPage');
    expect(judged(shipped, { node: `${URL}#other` }, `${URL}#primary`, withheld).node).toBeUndefined();
    expect(judged(shipped, { node: `${URL}#primary` }, `${URL}#primary`, null).node).toBeUndefined();
  });

  it('finds an item added by hand without an @id by its place in the graph', () => {
    // Two pasted trails: each verdict shows its own crumbs, never the first's.
    const careers = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Careers' }] };
    const jobs = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Jobs' }] };
    const shipped = { '@graph': [{ '@type': 'BreadcrumbList', '@id': `${URL}#breadcrumb` }, careers, jobs] };
    expect(judged(shipped, { node: null, at: 1 }, `${URL}#primary`, null).node).toBe(careers);
    const { node, index } = judged(shipped, { node: null, at: 2 }, `${URL}#primary`, null);
    expect(node).toBe(jobs);
    expect(valueAt(node, 'itemListElement.name', index)).toBe('Jobs');
    // Without a place (a nested item), or a place with no item: none.
    expect(judged(shipped, { node: null }, `${URL}#primary`, null).node).toBeUndefined();
    expect(judged(shipped, { node: null, at: 7 }, `${URL}#primary`, null).node).toBeUndefined();
  });

  it('writes dates one way, as the fields do', () => {
    setDateLocale('en-GB');
    try {
      expect(dateWords('2027-06-19T19:00:00+02:00', 'en')).toBe('19 June 2027, 19:00');
      expect(dateWords('2026-05-07', 'en')).toBe('7 May 2026');
      // Before the state has said the server's locale: the dialog's language.
      setDateLocale(undefined);
      expect(dateWords('2026-05-07', 'fi')).toBe('7. toukokuuta 2026');
      expect(dateWords('2027-05-12T18:00', 'en')).toBe('May 12, 2027, 18:00');
    } finally {
      setDateLocale(undefined);
    }
  });

  it('writes dates in the locale of the server\'s words, so a box and a composed result agree', () => {
    // A site with no country: the server says "June 19, 2027" in text.
    setDateLocale('en');
    try {
      expect(dateWords('2027-06-19T19:00:00+02:00', 'en')).toBe('June 19, 2027, 19:00');
      expect(dateWords('2027-06-19', 'en')).toBe('June 19, 2027');
      setDateLocale('en-GB');
      expect(dateWords('2027-06-19', 'en')).toBe('19 June 2027');
      // A year under 100 is that year, never the 1900s.
      expect(dateWords('0001-02-02T18:00', 'en')).toBe('2 February 1, 18:00');
      // Thai defaults to the Buddhist calendar (2570); the server writes
      // the Gregorian year, and so does the box.
      setDateLocale('th-TH');
      expect(dateWords('2027-06-19', 'en')).toContain('2027');
      // Nothing usable: by the dialog's language, as the server writes it
      // on a site with no country.
      setDateLocale('not a locale');
      expect(dateWords('2027-06-19', 'en')).toBe('June 19, 2027');
    } finally {
      setDateLocale(undefined);
    }
  });
});

describe('where a fact of the sentence comes from', () => {
  const type = {
    label: 'Place',
    props: [
      { key: 'name', label: 'Name', kind: 'text', default: { fact: 'title' } },
      { key: 'address_addressLocality', label: 'City', kind: 'text', default: { source: { sourceType: 'entity-field', expression: 'city' } } },
    ],
  } as unknown as SchemaType;
  const fact = (prop: string): ReadFact => ({ slot: prop, label: prop, text: 'x', full: 'x', prop });
  // Name is linked to Subtitle; City's default reads Address › City.
  const linked = (key: string, byDefault: boolean) =>
    byDefault ? (key === 'address_addressLocality' ? 'Address › City' : null) : key === 'name' ? 'Subtitle' : null;
  const here = 'set for every Venue';

  it('names the field a set value is linked to', () => {
    expect(factSource(fact('name'), { name: 'set' }, type, here, linked)).toBe('from the Subtitle field');
  });

  it('names the default when a link reads empty and the default gave the value', () => {
    // Linked to Subtitle, which this item has empty: the page title is used.
    expect(factSource(fact('name'), { name: 'default' }, type, here, linked)).toBe('from the page title');
  });

  it('names the Address field an address part follows by default (read-address-fields)', () => {
    expect(factSource(fact('address_addressLocality'), { address_addressLocality: 'default' }, type, here, linked)).toBe('from Address › City');
    // Typed: set here.
    expect(factSource(fact('address_addressLocality'), { address_addressLocality: 'set' }, type, here, () => null)).toBe(here);
  });

  it("names the page a venue's address comes from, read from that page's place (read-address-fields)", () => {
    const venue = { '@type': 'Place', '@id': 'https://example.com/lakeside#primary', name: 'Lakeside Hall', address: { '@type': 'PostalAddress', addressLocality: 'Helsinki' } };
    const event = { '@type': 'Event', name: 'Spring fair', startDate: '2027-04-05', location: { '@id': venue['@id'] } };
    const city = read('Event', graph(event, {}, [venue])).facts.find((one) => one.prop === 'location_address_addressLocality')!;
    expect(city.page).toBe('Lakeside Hall');
    expect(factSource(city, { location_address_addressLocality: 'default' }, REGISTRY.Event, 'set for every Event', () => 'Address › City')).toBe('from Lakeside Hall');
    // The event's own place: no page to name.
    const own = { ...event, location: { '@type': 'Place', name: 'The New Mill', address: { '@type': 'PostalAddress', addressLocality: 'Leeds' } } };
    expect(read('Event', graph(own)).facts.find((one) => one.prop === 'location_address_addressLocality')!.page).toBeUndefined();
    // The venue box reads that place: its name and address, a country by
    // its name; the event's own place is no other page's.
    const place = pagePlace(graph(event, {}, [{ ...venue, address: { ...venue.address, addressCountry: 'FI' } }]), URL, 'location')!;
    const line = groupLine('location', REGISTRY.Event.groups!.location, (key) => placePart(place, 'location', key, (code) => (code === 'FI' ? 'Finland' : code)), 'en', true);
    expect(line).toBe('Lakeside Hall, Helsinki, Finland');
    expect(pagePlace(graph(own), URL, 'location')).toBeUndefined();
  });
});
