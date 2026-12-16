import type { HostContext, PageFacts } from './host';

/** What every page and node has: the facts a value can link to. */
export type Fact =
  | 'title'
  | 'description'
  | 'site'
  | 'url'
  | 'author'
  | 'published'
  | 'modified'
  | 'image'
  /** The publisher: the site's own identity. References only. */
  | 'identity';

/** The kind of value a place takes, and a fact or a source gives. */
export type Kind = 'text' | 'address' | 'date' | 'number' | 'image' | 'html' | 'ref' | 'hours';

/** A Canvas entity-field source: a template's link to a field. */
export interface SourceRef {
  sourceType: 'entity-field';
  expression: string;
}

/** One part of a composition: typed text, a fact or a field. */
export type Part = { text: string } | { fact: Fact } | { source: SourceRef };

/**
 * A value: typed text (never scanned for names), a fact, a chosen media item
 * (images only), a link to a field (templates only), or a composition of
 * typed text, facts and fields (a template's text that composes).
 */
export type Value =
  | { text: string }
  | { fact: Fact }
  | { media: string }
  | { source: SourceRef; unit?: 'minute' | 'hour' }
  | { parts: Part[] };

/** One shape at every scope. Every key is optional and absent means "inherit". */
export interface SeoValues {
  /** The title's main part. Not at site scope. */
  title?: Value;
  /** The title's ending; `{text: ''}` is "No ending". */
  title_end?: Value;
  /** Template scope only: a page uses Canvas's own field. */
  description?: Value;
  /** Page scope only. */
  canonical?: string;
  social?: {
    title?: Value;
    description?: Value;
    image?: Value;
  };
  robots?: Robots;
  /** Stop showing after: a date, or a date and time (page and template). */
  expires?: Value;
  /** Other tags: meta and link rows (other-tags). */
  tags?: TagRow[];
  schema?: {
    type?: string;
    props?: Record<string, Value>;
    custom?: string;
    /** Hand-added items left out, by their `@id` as written. */
    skip?: string[];
    /** Details added to the module's own items, by short id: JSON text as written. */
    extend?: Partial<Record<'#primary' | '#webpage' | '#identity', string>>;
    /** The hand-added item the page is mainly about, by `@id` as written. */
    main?: string;
  };
}

export interface Robots {
  noindex?: boolean;
  nofollow?: boolean;
  nosnippet?: boolean;
  /** -1 = no limit; 0 to 1000 characters. */
  max_snippet?: number;
  max_image_preview?: 'none' | 'standard' | 'large';
  /** -1 = no limit; 0 = a still image; up to 3600 seconds. */
  max_video_preview?: number;
  noimageindex?: boolean;
  /** AI use, read by one search engine from AI_USE_FROM. */
  ai_answers?: 'allow' | 'own' | 'deny';
  ai_training?: 'allow' | 'deny';
}

/**
 * An other tag: a meta row (by name or property) or a link row, with its
 * value, or a key turned off that a page or type inherits.
 */
export type TagRow =
  | { element: 'meta'; attr: 'name' | 'property'; key: string; value?: Value; off?: true }
  | { element: 'link'; attr: 'rel'; key: string; type?: string; value?: Value; off?: true };

/** The rules of other tags (data/head-tag-policy.json), as the server applies them. */
export interface TagPolicy {
  controls: Record<string, { where: string; tab: Tab; field: string; scope?: 'site' }>;
  owned: Record<string, string>;
  owned_prefixes: Record<string, string>;
  names: Record<string, string>;
  verification: string[];
  verification_more?: string[];
  /** Name endings of other ownership proofs: site only, like the listed names. */
  verification_suffixes?: string[];
  crawlers: string[];
  ai_use_crawler: string;
  denied: Record<string, string>;
  reasons: Record<string, string>;
  relations: string[];
  feeds: Record<string, string>;
  messages: Record<string, string>;
}

export interface Identity {
  kind: 'organization' | 'person';
  /** '' = the site name. */
  name: string;
  separator: string;
  logo: string;
  default_image: string;
  /** '#RRGGBB'; '' = picked from the logo. */
  colour: string;
  /** What pages without an image share. */
  share_fallback: 'card' | 'image' | 'none';
  same_as: string[];
  /** Verification codes: a service's tag name and its code. */
  verification?: { name: string; code: string }[];
  /** Other names of the site, in order of preference (at most five). */
  alternate_names?: string[];
  /** The website's own name; '' = the identity's name. */
  site_name?: string;
  legal_name?: string;
  description?: string;
  email?: string;
  telephone?: string;
  address?: Address;
  /** The hours grammar: "Mo-Fr 09:00-17:00". */
  opening_hours?: string;
  /** "Organization", or a kind of local business ("Store"). */
  subtype?: string;
  /** Profiles and email that follow a component's links. */
  links?: IdentityLinks;
}

export interface Address {
  street: string;
  postal_code: string;
  locality: string;
  region: string;
  /** ISO 3166-1 alpha-2; '' = none. */
  country: string;
}

export interface IdentityLinks {
  /** `hosts`: of the links ticked by hand, off the profile list. */
  same_as?: { source: 'region' | 'front_page'; uuid: string; props: string[]; hosts?: string[] };
  email?: { source: 'region' | 'front_page'; uuid: string; prop: string };
}

/** A component that renders with the front page, and its links (administrators). */
export interface PublisherComponent {
  source: 'region' | 'front_page';
  uuid: string;
  label: string;
  links: { prop: string; url: string; profile: boolean; offered: boolean; email: string | null }[];
  /** The legal name its copyright line names. */
  legal: string | null;
}

export interface SiteSettings {
  identity: Identity;
  values: SeoValues;
  /** An ISO 4217 code: the currency of every price that names none. '' = none. */
  currency: string;
  /** The site's default country (ISO 3166-1), which a country picker suggests; '' = none. State only. */
  country?: string;
  /** The site's default time zone, as an IANA name. State only. */
  timezone?: string;
}

// The JSON-LD type registry (data/schema-types.json), in the dialog's language.

export interface SchemaProp {
  key: string;
  label: string;
  kind: 'text' | 'url' | 'date' | 'number' | 'enum' | 'currency' | 'image' | 'ref' | 'hours';
  default?: Value;
  /** The main node is left out without it. */
  level?: 'required';
  options?: string[];
  /** Each option in words, in a sentence: "in stock". */
  option_labels?: Record<string, string>;
  pattern?: string;
  ai?: boolean;
  /** How an enum is emitted; false: stored, never in the graph, it decides what is. */
  emit?: false | 'url' | 'code' | 'type';
  /** Several values, in order. */
  list?: true;
  max?: number;
  /** The choices are a code list: "country". */
  codes?: string;
  /** A duration: whole units of this. */
  unit?: 'minute' | 'hour';
  /** The units a linked duration's field may count in. */
  units?: ('minute' | 'hour')[];
  /** Each item is a node of this type. */
  item?: string;
  /** Several values become one text, joined with this. */
  join?: string;
  /** Emitted with this detail, or not at all. */
  pair?: string;
  /** Formatted text, linked only. */
  html?: true;
  /** Free text: on a template it may be composed of fields and typed text. */
  compose?: true;
  link_only?: true;
  /** Each page has its own: on a template only a field gives it (a closing date, performers). */
  per_item?: true;
  /** A reference: the kinds of page it accepts, and its type when it names. */
  accept?: string[];
  as?: string;
  /** The publisher can be it. */
  site?: true;
  /** On a Canvas page, the publisher when nobody set it. */
  page_default?: true;
  /** A reference carries its target's address. */
  inline?: string;
  /** Where it is not offered, and why. */
  scopes?: Partial<Record<'page' | 'template', 'component' | 'policy'>>;
  /** Counts only while these details have one of these values. */
  when?: Record<string, string[]>;
  /** Shown as a line under this detail. */
  under?: string;
  range?: [number, number];
  format?: string;
  /** A value the dialog suggests, never emitted unless chosen. */
  suggest?: string;
  /** The characters a result shows of it. */
  meter?: number;
  /** Its label inside its group, where it differs: "Name" for "Venue". */
  short?: string;
  /** The group it is a part of, and the nested group it sits in. */
  group?: string;
  part?: string;
}

/** A nested node of the main thing: a venue, an address, the pay. */
export interface SchemaGroup {
  label?: string;
  type: string;
  shape: string;
  /** Its parts in order: property keys and nested groups. */
  parts: string[];
  /** Each entry is a list of parts of which one must be set. */
  requires: string[][];
  needs?: string[];
  level?: 'required';
  list?: true;
  parent?: string;
}

/** One fact of a read-back sentence: a path in the built graph. */
export interface Slot {
  path: string;
  /** The detail that sets it. */
  prop?: string;
  /** The fact it shows. */
  fact?: Fact;
  /** The site setting that sets it. */
  site?: string;
  label?: string;
  /** The path of a price's currency. */
  currency?: string;
  /** Resolves only when these paths give these values. */
  if?: Record<string, string>;
  /** Resolves only when this path gives nothing. */
  unless?: string;
}

export interface SchemaType {
  label: string;
  /** A kind the editor chooses in "What this page is". */
  kind?: {
    label: string;
    /** In a sentence: "a product". */
    name: string;
    earn: string;
    not_for?: string;
    icon: string;
    order: number;
  };
  /** The detail its variants are chosen with: "Kind of article". */
  variants?: string;
  variant_of?: string;
  page_type?: string;
  primary_type?: string;
  og_type?: string;
  props?: SchemaProp[];
  /** The details shown before More details: properties and groups. */
  main?: string[];
  groups?: Record<string, SchemaGroup>;
  /** Where the type is not offered, and why. */
  scopes?: Partial<Record<'page' | 'template', 'component' | 'policy'>>;
  /** References to the site's nodes: fixed, or with the detail that replaces them. */
  refs?: Record<string, string | { to: string; unless?: string; if?: Record<string, string> }>;
  slots?: Record<string, Slot>;
  /** Sentences, each a list of variants; null when one has no translation. */
  say?: string[][] | null;
}

export type Registry = Record<string, SchemaType>;

/** A fact a feature asks for: its path, and what sets it. */
export interface FeatureFact {
  path: string;
  prop?: string;
  site?: string;
  /** The index of the rule it fails. */
  rule?: number;
  /** A value of another shape: the shape it must have. */
  expects?: ExpectsSpec;
}

/**
 * What a value must look like: "text", "number|text", "date|datetime",
 * "url|item:ImageObject", "enum:InStock|OutOfStock", or an item with the
 * names it must carry.
 */
export type ExpectsSpec = string | { is: string; needs?: string[] };

export type VerdictName =
  | 'needs'
  | 'unanswered'
  | 'ready'
  | 'complete'
  | 'not_fit'
  | 'not_here'
  | 'closed'
  | 'elsewhere'
  | 'retired'
  | 'none'
  /** Never from the server: a trail added by hand beside the page's own (model.ts `secondTrail()`). */
  | 'not_needed';

export interface Verdict {
  feature: string | null;
  /** The `@id` of the node it is about. */
  node: string | null;
  /** An item without an `@id`: its place in `@graph`. */
  at?: number;
  verdict: VerdictName;
  missing?: FeatureFact[];
  helps?: FeatureFact[];
  /** Why it does not fit: a `not_for` id. */
  reason?: string;
  /** A closed job's closing date. */
  date?: string;
  /** A list: the complete things it lists, of how many. */
  count?: number;
  of?: number;
}

/** data/search-features.json, in the dialog's language. */
export interface SearchFeatures {
  reviewed: string;
  props: Record<string, string>;
  site: Record<string, string>;
  facts: Record<string, { label: string; need: string }>;
  /** What each documented name's value must look like. */
  expects?: Record<string, ExpectsSpec>;
  /** Types that count as another without the downloaded vocabulary; "*" is any. */
  subtypes?: Record<string, string[]>;
  /** One line about each documented type, in the module's own words. */
  about?: Record<string, string>;
  /** A plain label for types whose name in words is not one. */
  labels?: Record<string, string>;
  features: Record<
    string,
    {
      label: string;
      /** "merchant listings": what a fact is needed for. */
      for?: string;
      where: string;
      status: 'shown' | 'retired';
      since?: string;
      changelog?: string;
      doc?: string;
      on: string[];
      /** Judged only on this site node ("identity"), on the home page. */
      node?: string;
      /** A list is one of; "a|b" either. */
      required?: (string | string[])[];
      complete?: string[];
      recommended?: string[];
      rules?: { path: string; need?: string; gt?: number; min?: number; is?: string; when?: string }[];
      /** Judged only on hand-added items, or only on the page node. */
      only?: 'hand' | 'page';
      expects?: Record<string, ExpectsSpec>;
      /** The item list's sentence: clauses of variants, each dropped when its values are missing. */
      say?: string[][] | null;
      names?: string[];
      /** A list feature: what it lists, and how many at least. */
      list?: { of: string; min: number };
      /** What a thing it lists needs: "a list page with at least 3 courses". */
      elsewhere?: string;
      accepts?: Record<string, string[]>;
      not_for?: { id: string; reason: string; why: string; suggest?: string; seller?: string; ours?: string }[];
      confirm?: string[];
    }
  >;
}

/** One node of the graph, emitted or left out. */
export interface GraphNode {
  id: string | null;
  type: string;
  origin: 'site' | 'page' | 'main' | 'hand';
  /** A hand-added item's index in the custom JSON-LD. */
  item?: number;
  /** Its index in `@graph`, when emitted. */
  at?: number;
  left_out?: 'withheld' | 'skip' | 'reserved' | 'duplicate' | 'empty' | 'over';
  /** A module node details were added to. */
  extended?: true;
}

/** A rule a hand-added item breaks. */
export interface GraphRule {
  rule: 'second_identity' | 'dangling' | 'own_reviews' | 'relative';
  item: number;
  node: string | null;
  value?: string;
}

// GET /state.

export interface ImageInfo {
  url: string;
  width: number;
  height: number;
  alt: string;
  bytes: number;
  mime: string;
  name: string;
  thumb: string;
  /** Set on the effective social image only. */
  source?: 'override' | 'entity' | 'component' | 'site';
}

export interface FactInfo {
  label: string;
  kind: Kind;
  value: string;
  /** The Image fact's image. */
  image?: ImageInfo | null;
  /** A Canvas page's Image field holds an image visitors can't see. */
  hidden?: true;
  /**
   * The field a node's Description or Image fact is taken from; '' where it
   * reads no one field (detailLookup()).
   */
  via?: string;
  /** A Canvas page's name for a new page, which it still has: its Title fact is its first heading. */
  placeholder?: string;
  /** A Canvas page's Description fact is its own text: none was typed. */
  derived?: boolean;
  /** The front page's Description fact is the site's description: none was typed. */
  site?: boolean;
  /** A date fact in words, as a place that composes reads it: the server's. */
  text?: string;
}

/** A field a template value can link to, with the previewed node's value. */
export interface SourceRow {
  source: SourceRef;
  /** The path joined: "Venue › Street address". */
  label: string;
  /** The labels along the way, entity type hops left out. */
  path: string[];
  /** The machine name of the field it starts from. */
  field: string;
  /** It follows a reference: its first label is a level of the menu. */
  hop: boolean;
  kinds: Kind[];
  /** `none`: there is no node to preview. A hidden entry has no value. */
  status: 'ok' | 'empty' | 'hidden' | 'none';
  value: string;
  image?: ImageInfo | null;
  /** A list key's label, which the dialog shows. */
  shown?: string;
  /** A list field: its value is one of its keys. */
  list?: true;
  /** The referenced item's own name (its title, its name). */
  names?: true;
  /** A field of several values, and how many the previewed item has. */
  many?: true;
  /** One long plain text: a list takes its lines. */
  lines?: true;
  count?: number;
  /**
   * What a place that composes reads, in the server's words: a date in the
   * item's language, every item visitors may see, joined.
   */
  text?: string;
  /** The same in a title-like place, when it differs: at most two items. */
  line?: string;
  /** Long text: a title-like composition does not take it. */
  long?: true;
  /** Long text: enough of its start for a description to cut it. */
  part?: string;
  /** A whole text field named for these values (Values::isNamedFor()). */
  named?: ('description' | 'title')[];
  /**
   * A part of an Address field, by the address shape's name of what it
   * fills; `line2` fills none (Sources::ADDRESS).
   */
  address?: AddressPart | 'line2';
}

/** The parts of the address shape, in its order. */
export type AddressPart = 'streetAddress' | 'postalCode' | 'addressLocality' | 'addressRegion' | 'addressCountry';

/** A stored link that cannot be read, and why. */
export interface BrokenLink {
  /** The value's path; for a part of a composition, its index. */
  path?: string;
  part?: number;
  /** The field that is gone; through a reference, "Venue › field_address". */
  field: string;
  /** The host field the link starts from, when `field` is not it. */
  host?: string;
  reason: 'missing' | 'kind' | 'error';
}

export interface MediaInfo {
  name: string;
  thumb: string;
  width: number;
  height: number;
  bytes: number;
}

export interface Head {
  title: string;
  meta: Record<string, string>[];
  link: Record<string, string>[];
  script: { type: string; textContent: unknown }[];
}

/** A component instance whose values were left out. */
export interface SkippedPart {
  /** Empty when the page's components, or its breadcrumb trail, could not be read at all. */
  uuid: string;
  /** `breadcrumb` (no uuid): the page's breadcrumb trail could not be built. */
  component: string;
  /** The component's name, as the editor lists it. */
  label: string;
  /** Where it is placed: the page, the template or the item's own slot. */
  owner?: 'page' | 'template' | 'item';
  reason: 'personalized' | 'error' | 'prop-missing' | 'access' | 'cacheability';
  prop?: string;
  version?: string;
}

export interface Resolved {
  head: Head;
  /**
   * Where each added row of the head comes from, by list and position:
   * the site, the target, a verification code, AI use, the Metatag module
   * or `module:<name>` (a module's hook). Fixed rows have none.
   */
  sources?: { list: 'meta' | 'link'; index: number; source: string }[];
  /** The name of each module whose hook added rows, by machine name. */
  modules?: Record<string, string> | [];
  /** The Metatag module's tags the entity would get, before the site's and the target's. */
  metatag?: TagRow[];
  image: ImageInfo | null;
  /**
   * The image links show, as the module sends it: a card made from the
   * title, a share version cropped to 1200 × 630 (`cover`) or shown whole
   * (`frame`), or the original file. `url` previews the draft's. NULL when
   * no image is shared.
   */
  share?: { made: 'card' | 'cover' | 'frame' | 'original'; url: string } | null;
  /** A published page's draft shares another title or image. */
  share_changed?: boolean;
  schema: {
    /** Why the main node was left out, and the node it would have been. */
    withheld: { missing: string[]; dropped: string[]; node: Record<string, unknown> } | null;
    /** Values that do not fit their kind, with what they gave. */
    dropped: { key: string; value: string; kind: string }[];
    /** Where each value of the main node came from. */
    sources: Record<string, 'set' | 'default' | 'site' | 'component'> | [];
    /** The values that came from a component: its name and the text it gave. */
    from_components?: Record<string, { label: string; value: string }>;
    /** The components that were not read, and why (Sources::instances(), props()). */
    skipped_parts?: SkippedPart[];
    /** The page's breadcrumb trail starts at the home page: a result's address says it with the host. */
    trail_home?: boolean;
    /** The values of the details that decide, never emitted. */
    gates: Record<string, string> | [];
    /** The registry type the graph was built as. */
    type: string;
    /** A stored type the registry does not have. */
    unknown_type: string | null;
    nodes: GraphNode[];
    /** Groups with values that were left out, and what they miss. */
    incomplete?: { group: string; missing: string[] }[];
    /** List items left out. */
    dropped_items?: { key: string; count: number; reason: 'invalid' | 'private' | 'hidden' | 'max' }[];
    /** References that name their target instead of pointing at it. */
    refs_inline?: { key: string; name: string; reason: string }[];
    /** References that are the publisher only by a Canvas page's default. */
    defaults?: string[];
    /** Details left out because their pair gives nothing. */
    unpaired?: string[];
    /** Pay left out: From above To. */
    pay_order?: boolean;
    /** The main node as the verdicts judge it, with its incomplete groups, when it ships without them. */
    judged?: Record<string, unknown> | null;
    front: boolean;
    features: Verdict[];
    rules: GraphRule[];
    /** Added details the module's own values win over, by node and path. */
    clashes?: { node: string; path: string; prop?: string }[];
    /** Added details that merged. */
    added?: { node: string; path: string }[];
    /** List selectors that named no item, or a node the page has not. */
    unmatched?: { node: string; path: string }[];
    /** Nodes a type was added to. */
    type_added?: string[];
    /** Hand-added values left out because their link gave nothing. */
    empty?: { path: string; item?: number; extend?: string; name: string; status: string }[];
    /** Linked text cut at 5,000 characters. */
    cut?: { path: string; item?: number; extend?: string }[];
    /** The hand-added main thing, and why it is ignored. */
    main?: { id: string; ignored: 'kind' | 'absent' | null } | null;
    /** Hand-added JSON-LD left out: the structured data would be over 256 KB. */
    over?: boolean;
    /** The structured data could not be written out: the head has no script. */
    unencodable?: boolean;
    /**
     * The public address is on a host no visitor reaches: the head has no
     * canonical, og:url, hreflang or script (Resolver::addressed()).
     */
    unaddressed?: boolean;
  };
}

export interface Target {
  scope: 'page' | 'template';
  entity_type: 'canvas_page' | 'content_template';
  id: string;
  /** The page's label, or the bundle label for a template. */
  label: string;
  /** A template: the label Canvas's "Review changes" lists its draft under. */
  canvas_label?: string;
  auto_save_key: string;
  translatable: boolean;
  default_langcode: string | null;
  published: boolean;
  has_draft: boolean;
  values: SeoValues;
  from_default: SeoValues;
  /** Hand-added JSON-LD stored before a rule: the items read mode leaves out, as written. */
  refused?: { text: string; message: string; item: number; path: string } | null;
  /** A page translation: its default translation's hand-added JSON-LD, to copy. */
  source?: { langcode: string; custom: string; count: number } | null;
  /**
   * The page, or a template's previewed node, is the home page (`current`),
   * becomes it when Canvas publishes (`staged`), or stops being it then
   * (`leaving`).
   */
  front?: 'current' | 'staged' | 'leaving' | null;
  /** A template: the node of its type that is the home page. */
  governs_front?: { nid: string; label: string } | null;
}

/** The site's home page, as Site and the checks see it (ApiController::home()). */
export interface HomeInfo {
  /** The front page by langcode; a language whose home page is no entity's is absent. */
  pages: Record<string, {
    entity_type: string;
    id: string;
    label: string;
    /** This module makes its head. */
    owned: boolean;
    /** A node's Full template id. */
    template: string | null;
    /** A node's type name. */
    type: string | null;
  }>;
  /** The front page setting when it holds an alias ("/home"). */
  alias: string | null;
  /** The system path the setting leads to ("/page/5"). */
  permanent: string | null;
  /** The public base is a host root, not a subdirectory. */
  at_root: boolean;
  /** Language roots that open nothing while the home page has a published version there. */
  missing: { langcode: string; path: string }[];
  /** The default language's URL prefix, where languages are negotiated by prefix; else null. */
  prefix: string | null;
  /** The Site name in the default language, without overrides. */
  site_name: string;
  /** A translation of the Site name differs from it. */
  names_differ: boolean;
  /** Drupal's slogan in the previewed item's language. */
  slogan: string;
  /** Names that say nothing in that language (data/vague-words.json). */
  words: string[];
  /** A Canvas page's stored alias in its language, the one its Page data opens with; else null. */
  page_alias?: string | null;
  /** The name of the page Canvas makes the home page when it publishes; null while none is staged. */
  staged?: string | null;
}

/** Why AI suggestions are off, from `capabilities.ai.reason`. */
export type AiOffReason = 'no_provider' | 'not_usable' | 'no_prompt';

export interface StatePayload {
  /** The dialog's own language. */
  ui: string;
  /**
   * The locale the dialog writes dates in: the server's for the item
   * ("en-GB", "en"), so a date reads one way everywhere. Absent: by `ui`.
   */
  date_locale?: string;
  langcode: string;
  languages: Record<string, string>;
  origin: { url: string; source: 'settings' | 'frontend' | 'request' };
  /** A headless frontend is configured: it decides what to show where the head has nothing. */
  headless: boolean;
  /** `site_config`: may change the front page setting (site configuration). */
  can: { target: boolean; site: boolean; site_config?: boolean };
  /** The site's home page. */
  home?: HomeInfo;
  capabilities: {
    ai: {
      available: boolean;
      reason: AiOffReason | null;
    } | null;
  };
  site: SiteSettings;
  /** How this site makes share images (ApiController::sharing()). */
  share?: ShareInfo;
  /** Administrators: what renders with the front page, with its links (Publisher). */
  publisher?: PublisherComponent[];
  /** The rules of other tags. */
  tag_policy?: TagPolicy;
  /** Administrators: the image of the Metatag module's global defaults, and its media item. */
  metatag_image?: { url: string; media: string | null } | null;
  registry: Registry;
  /** The code lists of enums that have one: "country" => ISO 3166-1 codes. */
  codes?: Record<string, string[]>;
  /** The ids the module emits, by name, with what each is anchored on. */
  module_ids: Record<string, 'home' | 'url'>;
  /** The type an added @type list must keep, by node (Values::nodeTypes()). */
  extend_types?: Record<'#primary' | '#webpage' | '#identity', string[]>;
  /** The schema.org vocabulary the site downloaded, or null. */
  vocabulary?: { release: string } | null;
  search_features: SearchFeatures;
  target: Target | null;
  preview: {
    entity_type: string;
    id: string;
    label: string;
    url: string;
    /** Whether visitors can see it now. */
    published: boolean;
  } | null;
  facts: Record<Fact, FactInfo>;
  /** The identity's separator, with configuration overrides. */
  separator: string;
  /** Template scope: the fields the values may link to. */
  sources: SourceRow[];
  /** Template scope: stored links that cannot be read, by dotted path. */
  broken: Record<string, BrokenLink>;
  media: Record<string, MediaInfo>;
  resolved: Resolved | null;
}

export interface ShareInfo {
  /** Why no share image is made: no font support, or no local public files. */
  missing: 'fonts' | 'files' | null;
  /** The default theme's own logo, used while the identity has none. */
  theme_logo: string | null;
  /** Its size; null for an SVG, which has none of its own. */
  theme_logo_size?: [number, number] | null;
  /** The logo cards are drawn with is an SVG: they show its initial. */
  svg: boolean;
  /** The site's image's alt text. */
  site_alt: string;
  /** Administrators: an address a headless frontend reached Drupal at that visitors can't. */
  host: string | null;
  /** The module makes the front page's head: Site › Sharing offers it as a sample. */
  home?: boolean;
}

/** A card Site › Sharing drew from what is being edited. */
export interface ShareSample {
  /** A data URL or an address the site serves, or null when there is none to show. */
  image: string | null;
  /** What links show: a card, a photo, or no image (a small card without one). */
  shows?: 'card' | 'photo' | 'none';
  /** The title the link shows. */
  title?: string;
  /** The home page's description, as its head sends it. */
  description?: string;
  /** The card's colour. */
  colour?: string;
  /** Picked from the logo, not chosen. */
  picked?: boolean;
  /** The text colour. */
  text?: string;
  /** The title's measured contrast. */
  contrast?: number;
  /** The logo is an SVG: cards show its initial. */
  svg?: boolean;
}

/** The published places a site save changes the structured data of. */
export interface SiteEffect {
  count: number;
  /** The first 25, by name. */
  places: string[];
}

export interface MediaItem extends MediaInfo {
  uuid: string;
  alt: string;
}

export interface MediaPage {
  items: MediaItem[];
  more: boolean;
}

// AI submodule route.

export type SuggestField =
  'title' | 'description' | 'social.title' | 'social.description';

export type SuggestRequest =
  | {
      task: 'text';
      fields: SuggestField[];
      count: number;
      langcode: string;
      current: Partial<Record<SuggestField, string>>;
      hint: string;
      /** `ending`: the separator and the title ending, added after a title. */
      page: { title: string; site: string; text: string; ending?: string };
    }
  | {
      task: 'schema';
      langcode: string;
      page: { title: string; site: string; text: string };
    };

export interface TextSuggestions {
  suggestions: Partial<Record<SuggestField, string[]>>;
}

export interface SchemaSuggestion {
  type: string;
  props: Record<string, string>;
  unverified: string[];
}

// App state.

export type Scope = 'target' | 'site';

export type Tab =
  'search' | 'social' | 'schema' | 'checks' | 'identity' | 'defaults';

export interface Edits {
  target: SeoValues;
  site: SiteSettings;
}

/** A change that could not be confirmed, mirrored to session storage. */
export interface Pending {
  /** The user who made the first change; '' when it could not be read. */
  uid: string;
  /** canon() of the server values the changes were made against. */
  base: string;
  /** Dotted path => new value; null = override removed. */
  changes: Record<string, unknown>;
}

export interface SaveStatus {
  phase: 'idle' | 'pending' | 'saving' | 'saved' | 'error';
  message?: string;
}

export interface State {
  /**
   * `refreshing`: another node previewed in the same template; the view
   * stays as it was until its answer arrives.
   */
  phase: 'loading' | 'refreshing' | 'ready' | 'forbidden' | 'error';
  ctx: HostContext;
  /** Last server truth. */
  server: StatePayload | null;
  scope: Scope;
  /** Always tabs[scope]. */
  tab: Tab;
  /** Each scope remembers its tab. */
  tabs: Record<Scope, Tab>;
  /** Working copies. */
  edits: Edits;
  /** canon() of the last confirmed draft payload. */
  sent: string | null;
  siteDirty: boolean;
  /** Where the unsaved site settings change structured data, once asked. */
  effect: SiteEffect | null;
  save: Record<Scope, SaveStatus>;
  /** Dotted path => the server's sentence, per scope. */
  errors: Record<Scope, Record<string, string>>;
  /** Where in a hand-added text a refusal is, by the same dotted path (target and site paths never meet). */
  places?: Record<string, { item: number; path: string }>;
  /** `langcode`: the language of the translation Canvas's Page data form holds, as the form names it ('und' for a language-neutral alias). */
  live: { title?: string; description?: string; alias?: string; langcode?: string };
  facts: PageFacts | null;
  /** `empty`: a template whose type has no content to preview. */
  readonly: 'no' | 'store' | 'conflict' | 'access' | 'empty';
  /** A pending change of the current scope's storage key that may not be applied by itself. */
  offer: { scope: Scope; pending: Pending } | null;
  /** Snapshot before a reset, discard or restore. */
  /** `errors`: the Site fields' refusals, back with the values they refused (Discard's Undo). */
  undo: { text: string; edits: Edits; path?: string; errors?: Record<string, string> } | null;
  /** Footer text for 4 s. */
  flash: string | null;
}

export type Action =
  | { type: 'loading'; ctx: HostContext; refresh?: boolean }
  | {
      type: 'loaded';
      ctx: HostContext;
      payload: StatePayload;
      readonly: State['readonly'];
      flash?: string;
    }
  | { type: 'failed'; phase: 'forbidden' | 'error' }
  /** An editor round trip, a publish or a discard: new server truth. */
  | { type: 'refreshed'; payload: StatePayload; readonly: State['readonly'] }
  /** Our own write was confirmed. Never touches the inputs. */
  | { type: 'confirmed'; payload: StatePayload; sent: string }
  /** The head of the draft just written, before its read-back confirms it. */
  | { type: 'drawn'; resolved: Resolved }
  | { type: 'edit'; scope: Scope; path: string; value: unknown }
  | { type: 'reset'; scope: Scope; path: string }
  /** Replaces a working copy, as typing would. With `undo` the copy from before is kept. */
  | {
      type: 'apply';
      scope: Scope;
      values: SeoValues | SiteSettings;
      undo?: string;
      /** With `undo: 'Reset'`: the field whose source line offers the Undo. */
      path?: string;
    }
  | { type: 'undo' }
  /** The Undo of a sheet that was left, or of a change edited since: it goes. */
  | { type: 'forgetUndo'; text: string }
  | { type: 'discard' }
  /** `sent`: canon() of the site settings that were saved. */
  | { type: 'siteSaved'; payload: StatePayload; sent: string }
  | { type: 'scope'; scope: Scope }
  | { type: 'tab'; tab: Tab }
  | { type: 'save'; scope: Scope; save: SaveStatus }
  | { type: 'errors'; scope: Scope; fields: Record<string, string>; places?: Record<string, { item: number; path: string }> }
  | { type: 'live'; live: State['live'] }
  | { type: 'facts'; facts: PageFacts | null }
  | { type: 'readonly'; readonly: State['readonly'] }
  | { type: 'effect'; effect: SiteEffect | null }
  | { type: 'offer'; offer: State['offer'] }
  | { type: 'flash'; flash: string | null };

// Checks.

export interface Jump {
  scope: Scope;
  tab: Tab;
  /** The field's dotted path within its scope. */
  field: string;
  /** Inside hand-added JSON-LD or added details: the item and its value's dotted path. */
  at?: { item: number; path: string };
}

export interface Issue {
  id: string;
  severity: 'fix' | 'improve' | 'info';
  message: string;
  detail?: string;
  jump?: Jump;
  fix?:
    /** `undo`: what the bar says once it is applied, when not "Fixed". */
    | { label: string; apply(values: SeoValues): SeoValues; undo?(values: SeoValues): string }
    | { label: string; suggest: string }
    /** Leads to the field and opens its link menu. */
    | { label: string; link: true }
    /** Opens the image chooser for the image at this path. */
    | { label: string; image: string }
    /** Opens the Output sheet. */
    | { label: string; output: true }
    /** Changes a Site setting (and another with it), to save there. */
    | { label: string; site: { path: string; value: unknown; also?: { path: string; value: unknown } } }
    /** Opens a Drupal page (a path under the base, without its slash) in a new tab. */
    | { label: string; href: string };
  /** The page may show it after all: reads the preview again. */
  recheck?: string;
}

export type Source = 'target' | 'default' | 'site' | 'fallback';

export interface Texts {
  title: string;
  description: string;
  social_title: string;
  social_description: string;
  /** The parts the title is made of, as cut. */
  title_main: string;
  title_end: string;
  /** A home page with a vague name: titled by the site (Values::texts()). */
  home?: true;
  /** The social title, when nothing is set for it, is the site's title. */
  shared_by_site?: true;
}

/** Text width in px for a CSS font, or null when text cannot be measured. */
export type Measurer = ((text: string, font: string) => number) | null;

/** The hand-added sheet's node: the module's node its added details go to. */
export type CustomNode = '#primary' | '#webpage' | '#identity';

/** The schema.org vocabulary the site downloaded (custom/vocab.ts). */
export interface VocabType {
  parents: string[];
  about?: string;
  pending?: true;
  superseded?: string;
}

export interface VocabProperty {
  domains: string[];
  ranges: string[];
  about?: string;
  pending?: true;
  superseded?: string;
}

export interface Vocabulary {
  release: string;
  licence: string;
  attribution: string;
  types: Record<string, VocabType>;
  properties: Record<string, VocabProperty>;
  members: Record<string, string[]>;
}
