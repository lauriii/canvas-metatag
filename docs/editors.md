# Using Canvas Metatag

For site builders and editors: what the SEO dialog sets and what pages get
from it. Installing, permissions and updating are in the
[README](../README.md).

## The home page

The home page is the page Drupal's front page setting (Basic site settings)
leads to, decided per language: a translation is the home page only in a
language where the setting finds it (a language-neutral page counts as the
default language's). When it is a Canvas page or a templated node, its
canonical is the public address followed by `/` (with the language's
prefix), its structured data says it is about the site, and the dialog and
Checks treat it as the page search engines read your site's name, icon and
verification from. Set the front page by the page's permanent address
(`/page/5`, which Canvas's "Set as homepage" stores): an alias there stops
the home page from opening when the alias changes, and Checks say so before
it is published. A home page named only "Home" (or the site's name) is titled
and shared by the site, with Drupal's slogan when one is set; give it a real
name to change that. Links never show such a name: with a search title of its
own and no social title, they show that title. On the home page the Metatag
module's front page defaults are merged as that module merges them there:
over its global defaults, without its content type or bundle defaults. Site ›
Home page says what the home page is and what the
module does there. A listing or a custom route as the home page is not the
module's: its head stays core's.

- Redirect `/index.php/…` to `/…` at the web server. The module's addresses
  never carry the script name, but a redirect is a stronger signal than a
  canonical.
- With the default language behind a prefix (`/en`), `/` and `/en` show the
  same page. Remove the prefix, or redirect `/` to it.
- A page or template with a paged listing (a Views block with a pager) keeps
  the `page` parameter in its canonical, so that each page of the list is its
  own; every other parameter is folded away, as on every other page.

## Structured data: the Schema tab

The Schema tab opens on what search engines read: one to three plain
sentences built only from the structured data the page ships ("Oak desk lamp,
a product sold by Humanify Studio for €89, in stock."). Each fact in them
leads to where it is set. Under them, one line per search feature the page's
structured data applies to, with a verdict:

- **Can show** / **Complete**: the markup has what the feature asks for.
  A feature without required facts (an article's title, image and date) is
  complete, never "can show".
- **Needs ‹fact›**: what is missing, with a button to set it.
- **Only if people buy it here**: a product's merchant listing waits for the
  answer to "Bought on this page".
- **Doesn't fit**: the feature is not for this, such as a shopping listing
  for a monthly membership. It is gray and never counted.
- **Not shown since ‹date›** / **No longer shown**: a retired feature.
- **No search feature**: the page still says what it is about.

A verdict says what the markup makes possible; search engines decide whether
to show a result. Each line opens its proof: where the feature appears, what
it needs and what also helps, the guidelines no machine checks, the date the
rules were last reviewed and their source (`data/search-features.json`).

**What this page is** is one of these kinds: a product, plans for
a service (memberships, subscriptions and services: no search feature of their
own, never shopping listings), an article (Kind of article: blog post, news
article), an event (in person), a person's profile, a job posting
(on a content type only: one page per job), a place (a local
business, or a venue that is not one), a recipe, a course, or a web page (Kind
of page: about, contact, collection). A product says how its price is
**Billed** (once, every month, every year) and whether it is **Bought on this
page**; only then is the site its seller. Site › Prices › Currency is the
currency of every price and pay that names none.

Every detail a kind offers can be filled without writing JSON-LD, and a kind
is offered only where that holds (a contract test pins it):

- **Groups.** A venue, an address, the tickets or the pay is one line that
  opens a sheet with its parts. A group is left out until it has what it
  needs (an address needs a street or city, and a country; a venue its name
  or its address); the box, its sheet and Checks say which part is missing,
  in one sentence with what a search feature asks more of it.
- **References.** An organizer, an employer or an author is one choice:
  your site, or someone else, whose name and website you then give; on a
  content type it can also link a reference field. A venue, a workplace and
  performers point at another page's main thing by linking a reference field
  on a content type; on a Canvas page you give the venue's or workplace's name
  and address. A page described as an accepted kind is referenced by its
  `@id` with its name, address and URL; any other page gives its name; a page
  visitors may not see is never named. On a Canvas page, an organizer or a
  recipe's author nobody set is the site, and Checks says so; choosing
  "Someone else" is kept, and nothing is emitted until a name is typed.
- **Each page's own.** On a content type, a closing date, performers, a venue
  page and a workplace page are linked to a field, never typed once for
  every page.
- **Lists.** On a content type, a multi-value field gives every item in
  order (ingredients, profile links, authors), and one formatted text gives
  its own list items, else its paragraphs, and one long plain text its
  lines. A text list is never typed, so
  ingredients and steps are offered on content types only. Outside text that
  composes, a field of several values on a single detail gives its first
  item, and the menu says "First of ‹n›"; in text that composes, a list gives
  its label and a field of several values every item visitors may see.
- **Codes and durations.** Countries are picked from a searchable list;
  short lists of choices are checkboxes. A time is one box of hours and
  minutes; a linked one asks whether its field counts minutes or hours.
- **Opening hours** are a week with special days, in one sheet.
- **A job description** is linked from a formatted field and keeps only
  paragraphs, lists, line breaks, bold, italics and links to full web
  addresses, email addresses and phone numbers; any other link keeps its
  words.
  Where the work is is one answer (on site, fully remote, or on site or
  remote); the workplace and the countries people can apply from follow it.
- **A list page** (a collection page on a content type) lists the pages a
  multi-value reference field holds, in order; three complete courses make a
  course list.

Your own JSON-LD is under **Code › Add your own JSON-LD**, as a **Form** or
as **JSON** over the same text: switching never changes a byte, and the text
is stored exactly as written. A type opens with only what its search features
need ("Rating count or review count" is one group), then every value already
set, then what also helps, and one search over every other detail. A detail
that is an item points at the site, the page or another item before it is
described in place. Paste works in either tab: a script tag, a schema.org
`@context`, an `@graph`, a list of items and empty values are cleaned up and
reported in one line, with **Undo clean-up**; a paste that copies what the
page already makes is reviewed item by item. Each problem names its line, its
path and at most one fix; red is what the server refuses and is never saved
(the text is kept for the next visit), amber is advice. Each item gets its
verdicts, live while typing, and its checks: text that is not on the page can
be left out until it is. On a plain web page one item can be what the page is
mainly about.

A date counts as on the page however the page writes it: the month in words
or in digits, day or month first, with a weekday, an ordinal ("the 12th of
February") or the year, either end of a range, in words or digits, with
weekdays or not, or a `time` element. The time of day is not compared, and a
time's digits ("18:30") are never read as a day. A date that is not found is
named in the site's date words. Not read: a page in a script without spaces
between words, Korean, and digits other than 0–9, unless the page marks the
date with a `time` element; and a date shown outside the page's main region.

For experts, **Output › Add details** adds JSON to the module's own items: the
page's main thing, the page itself, or (at Site scope) the site's identity.
Details merge at any depth; the page's own values always win, per value, and
each clash is named by its path ("“offers.price” comes from the Price field").
A list the module makes takes `offers[*]` (every item) or
`offers[name=Growth]` (one item). The `@id` never changes, and a type can only
be added to. In hand-added items `#identity`, `#logo`, `#website` and
`#return-policy` point at the site's own items from any page; a hand-added item
can never take one of the module's ids. On a content template a whole value
`"{field.field_score}"` (or one reference hop, `"{field.field_venue.title}"`)
is filled from the item's field, and `"{media.‹uuid›}"` from a media item; a
value whose link gives nothing, or text that could not be typed there (such as
an address starting with `javascript:`), is left out. Inside other text these names stay
as written.

**Breadcrumbs.** Every page's structured data carries its place in the site
as a `BreadcrumbList` (`#breadcrumb` on the page's address), built by
Drupal's breadcrumb for that page as an anonymous visitor gets it, in the
page's language, with every address on the public base. It does not depend
on what the page shows: a breadcrumb placed in Canvas, through Block layout,
drawn by a component of your own, by a headless frontend (which gets the
same crumbs, see [Headless delivery](developers.md#headless-delivery)), or
nowhere at all. The front page has none, and neither does a top-level page
whose trail is only "Home": a trail needs two items to say where a page
sits. The Schema tab's **Breadcrumb**
line and the search preview's address show the trail; it follows the site's
structure, so there is nothing to set in the dialog. Search engines describe
the trail as the page's position in the site, not as something the page must
show; placing a visible breadcrumb that gives the same trail keeps both in
step. A trail added by hand on a page that has its own is not needed: Checks
offers to remove it in one click.
A hand-added item can no longer take `#breadcrumb`; one stored before keeps
its output as `#breadcrumb-2` (`drush updatedb` stores the new name).

The form knows the types and details search features document. To offer every
schema.org type, a site administrator downloads schema.org's vocabulary:
`drush canvas-metatag:vocabulary`. It is fetched over https from schema.org,
trimmed and kept in the site's private files (public ones without a private
path) with its licence: schema.org's definitions are CC BY-SA 3.0, so the
module never ships them. The status report names the installed release. The
dialog reads it through an access-checked route; on a site without private
files the file itself is public, like schema.org's own release.

## The three scopes

| Scope | Where you edit it | Saved | Goes live |
|---|---|---|---|
| **This page** | The editor of a Canvas page | Automatically, into the page's Canvas draft | When the page is published in Canvas |
| **Every \<Type\>**, for example "Every Article" | The editor of the content type's Full content template, previewing one of its items | Automatically, into the template's Canvas draft | When the template is published in Canvas |
| **Site** | Anywhere in Canvas | With "Save for whole site" | Immediately |

A page setting wins over the site's, and a content type's setting wins over the
site's. Site holds what is safe as a site-wide value: who runs the site, the
title's ending and separator, a default social image and the search visibility
defaults. There is no site-wide title or description: a page's own text is the
default.

A title is two parts: the page's own words and an ending, joined by the
separator ("Plans and prices | Example"). The ending is the site name unless a
content type or a page chooses another one, or "No ending". When a title is
too long, its words are cut and the ending stays whole.

While a title or a description has focus, its field says whether it fits a
search result. A description fits when it fits one desktop result line, about
145 characters: phones wrap it over several lines. The search preview cuts
where a result may cut, at the words the field names. A description the module
writes from the page's own text shows only its length in the field, and Checks
never asks to shorten it; the preview still shows where a result may cut it.

Because page and template settings live in Canvas drafts, they show in "Review
changes", can be discarded there, and publish together with everything else in
the draft. Publishing a template also enables it.

A value is either typed text or linked: to a fact such as the page title, the
site name or the author, or, in a template, to one of the content type's
fields, as Canvas offers them for a component in that template (references
included, such as "Venue › Street address"). Typed text is used as it is:
braces are text. The Author fact publishes the display name of the content's
author, which is the account's login name unless something changes it. To
publish another name, install a module that changes display names, or link
"Author name" to a byline field in the template.

In a template, the title's main part, the description, the social texts and
the structured data details that are free text (a name, a headline, a
description, a street address) can also be composed: typed words and up to
eight fields or facts in one value, such as "‹Title› in ‹Venue › City› ·
‹Starts›". A value that links one field keeps its box; press → or End on it,
type `{`, or choose "Add words or fields" in its menu to start composing from
it. In the composer, `{` (or Alt+↓, Enter or the + button by the label) adds a
field at the caret; type `{{` for a brace. A field is moved, selected and
removed as one unit; click it to replace or remove it.

When an item lacks a field, the field is left out with the words that go with
it: the words before a field go with it, the lead-in with the first field
unless it ends in a label mark ("Tickets: "), a closing bracket or quote with
the field before it, and a separator left at the end never shows. Only when
every field of a composition gives nothing does the value give its default.
The composer tints a field's words and shows what an item without it gets.

In a place that composes, fields read as words: a date as the item's language
writes it, in the language's own region or else the site's default country
("20 June 2026" with the United Kingdom, "June 20, 2026" with the United
States, "2026年6月20日" in Japanese), never with a time; a decimal with the
language's marks ("1.234,50" in German); a whole number as stored ("2026"); a
text list as its label. A field with several values gives every item visitors
may see, joined ("Ada, Grace, Lin"), and at most two and "and 1 more" in a
title-like place. Nothing needs configuring.

A link reads what an anonymous visitor may see. A field or a referenced item
visitors may not view gives nothing, and the value falls back to its default;
Checks says so. A few things work differently from what you might expect:

- Outside text that composes, a text list gives its stored key
  (`EventScheduled`), not its label, which is what structured data needs.
- On a single detail that is not text, a multi-value field gives its first
  item; on a list (ingredients, steps, profile links) it gives every item. A
  multi-value media field, such as a gallery, links only its first image.
- While you preview an item visitors cannot see yet, its links are read with
  your access.
- A field deleted after it was linked leaves the link in place; each item uses
  its default until the field is back, and the dialog marks the link.

Where a value is "the first" field of a kind (the description of a content
item is its first formatted text with a summary, its page image the first
image that resolves), first means the order of the content type's form. Fields
not on the form come last.

### Address fields

The parts of an Address field (from the contributed Address module) are
offered like any other field, on the content type and one reference away:
"Address › Street address", "Street address line 2", "Postal code", "City",
"Region" and "Country", or "Venue › Address › City" on an event. Canvas does
not offer them for components yet, so the module lists them itself; nothing
needs the Address module to be installed.

- **The whole address in one step.** The link menu of any part of an address
  (a place's Address, an event's venue, a job's workplace) starts with "Link
  all parts to ‹Field›", with the address that field holds for the item
  previewed: street, postal code, city, region and country are linked to
  their counterparts at once, with Undo. For the field the address already
  follows by default it is "Follow ‹Field› again", which clears what was set
  by hand. A group that reads one field that way shows the field's name in
  its box ("Default · Address field" while it follows it by default).
- **By default.** On a content type with exactly one Address field of its
  own, every address part nobody set follows it: a type described as "A
  place" has its address with no setting at all, and an event whose venue is
  such a place carries the venue's address. A part you set wins on its own,
  and a part whose link gives nothing for an item follows the field. A type
  with two Address fields, or one that holds several addresses, follows
  none; nor does an address with a part linked through a reference (the
  venue's street never sits beside the event's own city). Canvas pages link
  no fields, so they have no such default.
- **Line 2** fills no part by itself. A site that uses it for a suite or a
  floor can compose it into Street address ("‹Address › Street address›,
  ‹Address › Street address line 2›"). The group then no longer reads as
  linked to the field, and "Link all parts to ‹Field›" would put line 1 alone
  back in Street address (Undo restores the composition).
- **Checks** look for an address on the page once, by its street or its
  city: "Couldn't find the venue's address on this page" when neither is
  there. A postal code, a region or a country alone is never looked for,
  and an address that follows its field by default is never compared.
- **Region and country** are published as stored: the country as its code
  (`FI`), the region as the Address module keeps it, a code such as `CA`
  where the country has a list of them, else the name typed.

### The publisher

Site opens with who publishes the site, read back in one sentence as every
page's structured data says who and where ("Example Studio, an
organization, with profiles on two networks.") and the search features it
can earn: **Site name** always, **Logo** for an organization, **Business
details** for a local business. A line that needs something ("Logo · Needs")
leads to the field that sets it.

The identity is an organization or a person. An organization can be a kind
of local business (a store, a restaurant, a dentist and a short list more),
with the address customers visit and its opening hours; a business with no
such address is better described as "Not a local business". Under
"Business and contact" an organization has its kind, legal name, email,
phone, address and hours. A person never carries contact details, an
address, hours or a kind. The site name of
the website can differ from who runs it ("Example Studio" run by "Example
Ventures Inc."). The publisher's description, under "About", describes the
home page while it has no description of its own; no other page uses it.
Without a logo of its own, an organization's logo is the default theme's
own, never core's (a person's image is only its own); Drupal's slogan is an
organization's slogan. Each is the same in
every language. Saving reads "Save and apply": what changes is live on every
page at once.

**Profiles** are the publisher's own pages elsewhere: on networks, code hosts
and knowledge bases. They tell search engines that those pages are the same
publisher, so they never include a partner, a client, a credit or a policy
page. Profiles and the email can follow the links of a component that renders
with the front page, such as the footer, so that they never drift from it:
the link button by Profiles lists each component's links with a tick. Links
to pages on hosts of a short list (`data/profile-hosts.json`) come ticked;
others wait for a tick; links on this site, a network's own home page (a
theme's placeholder icon) and email links are never offered as profiles. A ticked link later
pointed at another site drops out until it is ticked again.
When typed profiles differ from the footer's profile links, Checks says so and
offers "Use the footer's profiles". A copyright line on the front page or in a
page region (a line that starts "© 2025–2026 Example Ventures Inc.")
proposes the legal name, stored only once you choose "Use it". A front page save that changes a
followed link updates every page; one that does not leaves them cached.

## Sharing

Every page the module owns shares as a large 1200 × 630 image with nothing
configured. The image is the first of these that a page has:

1. the social image chosen for the page or its content type;
2. the page's own image (a Canvas page's image, a node's first image field);
3. on a Canvas page, the first image among its own components;
4. what Site › Sharing says for a page without an image: **Make one from the
   title** (the default), **Use this image** or **No image**. When no card can
   be made for a page, it shares the site's image, if there is one.

A found image smaller than 600 × 315, an SVG or a GIF is skipped; a chosen
image is used from 200 × 200 up.

- **A page's own image** is sent as a 1200 × 630 JPEG of at most 300 KB. A
  wide photo is cropped around its centre; a square, tall, very wide or
  transparent image is shown whole on a wash of its own colour; a phone photo
  stored sideways is turned upright. `og:image:type`, `:width`, `:height`
  and `:alt` describe what is sent.
- **A card** is drawn from the page's social title, the Site name and the
  logo (or the name's first letter), in the site's colour: the one set in
  Site › Sharing, else one picked from the logo, else a neutral dark. A small
  line names the kind of page where that helps ("EVENT · JUNE 19, 2027",
  "RECIPE"). Text is measured to stay readable over the whole card, and short
  titles stay inside the centre square that compact previews keep. Titles are
  drawn with fonts bundled in `fonts/` (SIL Open Font License) for Latin,
  Greek, Cyrillic, Arabic and Hebrew script; a title with characters they do
  not cover gets no card. Cards never go into structured data.
- **The front page**, when the module owns it and the theme uses core's
  default favicon, gets site icons made from the logo (32 and 192 px, and a
  180 px touch icon).

`og:locale` names each page's language and region (`en_US`, `pt_BR`), with
`og:locale:alternate` for its other published translations.

With nothing typed, a Canvas page still named "Untitled page" takes its first
heading as its title, and a Canvas page without a description uses the first
text of at least 50 characters that it places itself after that heading,
unless another published page offers the same text. A node with neither a
summary nor a description field uses its first long text field. A
description made from text is cut at whole sentences in the page's language.
Installing the module reads the text of the first 500 Canvas pages at once
and of the rest on cron; until then a page's text may describe it although a
page not read yet offers the same text.

### How made images are served

Each made image has an address of its own on Drupal, outside the files path,
so no web server rule is needed:

| Image | Address |
|---|---|
| A card | `/canvas-metatag/share/{language}/{entity type}/{id}/{hash}.png` |
| A page's own image | `/canvas-metatag/share/{language}/{entity type}/{id}/{hash}.jpg` |
| The site's image | `/canvas-metatag/share/site/{hash}.jpg` |
| A front page icon | `/canvas-metatag/share/icon/{size}/{hash}.png` |

The hash covers what is drawn: the title, the small line, the Site name, the
logo file, the colour and the language, never the request's host. A changed
title therefore gets a new address, which apps that cache link previews by
image address fetch again. Nothing is drawn while a page is delivered: an
image is made on the first request for its address, stored under
`public://canvas-metatag/share-{secret}/` and served with the Cache-Control
directives `public`, `max-age=31536000`, `s-maxage=86400` and `immutable`; cards
carry `X-Robots-Tag: noindex`. A served image carries no cache tags, so a
reverse proxy or CDN keeps it until it expires: a day at most, after which
the image of a page unpublished or deleted since answers 404 there too. An
outdated address redirects (302, never cached) to the image the page shares
now, or answers 404 when it shares none. The address of a page anonymous visitors
cannot view answers 404, and unpublishing, deleting or restricting a page
deletes its stored images; choosing "No image" or the site's image for pages
without one deletes the stored cards. An image that cannot be made is logged under `canvas_metatag`
and, for five minutes, answers 404 (a card) or redirects to the page's
original file (a photo too large to decode in the memory PHP has left, or in
a format this server's GD cannot read).

Images are only ever fetched through these addresses. The stored folder's
name is derived from the site's hash salt, so no one can work out a stored
file's address under the files path, and nothing links to it: Apache, nginx
or any other web server needs no rule for cards to stay out of search
results. A changed hash salt starts a new folder; the old one can be deleted.

Disk use is about 40 KB per card and up to 300 KB per photo version, for
each page and language whose image has been fetched; only the newest image of
each is kept. The site's image is one version for the whole site, whichever
pages and languages share it, drawn once. `public://canvas-metatag` can be deleted at any time:
images are made again on request. The dialog's link preview and Site ›
Sharing's samples are drawn in memory from what is being edited, never stored
and never given a public address.

## Advanced tags

Search › Advanced (page and content type) and Site › Visibility hold the rest
of the robots vocabulary as closed choices, merged one by one like the
others: **Video previews** (Allowed, up to a number of seconds, still image:
`max-video-preview`) and **Show images in image search** (`noimageindex`).

- **Stop showing after** (page and content type, never the site): a date, or
  a date and a time, in the site's time zone; a content type may link it to a
  date field (never to when an item was made or changed: both are always
  past, and the server refuses them). It is emitted as
  `unavailable_after` in robots, a date alone as the end of that day with the
  offset, and for articles as `article:expiration_time`. An empty or hidden
  link means no stop date. The search preview says when a page stops showing,
  and Checks lists a typed date that has passed as a fix; a linked date the
  previewed item has passed is what the link asks for, so it is only good to
  know.
- **AI use**: "AI answers" (Allowed, Search results only, Not allowed) and "AI
  training" (Allowed, Not allowed), emitted as one meta tag per directive for
  the one search engine that reads page-level AI preferences, from
  1 February 2027. "Allowed" emits nothing. Opting out of AI training for every
  crawler belongs in `robots.txt`, which the module does not write.
- **Site › Services**: verification codes. Paste a service's whole meta tag,
  or its code and pick the tag it is for; up to ten, the same name more than
  once for a site with several owners, a code already listed never twice.
  Codes are emitted on every page the
  module owns, never elsewhere: when the front page is a View, Checks tells
  administrators that the codes are not on the home page.
- **Other tags**: a sheet, at the end of Advanced and of Services, of plain
  `meta` rows (a name or a property, and its content) and `link` rows
  (profile `me`, `author`, `license`, or a feed: RSS, Atom, JSON Feed), at
  site, content type and page scope, at most 20 per scope and 10 per key.
  Paste a snippet and each element gets a verdict in words; only rows are
  stored, never markup, and the pasted text is not kept. Keys the dialog sets
  are refused with a pointer to their control; a verification name, or a key
  shaped like another service's ownership proof (ending in
  `-site-verification` or `-domain-verification`), belongs to Site only; a
  redirect, a crawler's robots
  rules, theme tags, the referrer, the generator, the language and personal
  data are refused with a reason (`data/head-tag-policy.json`). Per key the
  nearest scope wins with all its rows, and a page or type can turn an
  inherited key off. At content type scope a row's content can follow a field
  or be composed like the description; an address stays one value, and a
  path is put on the public address. A row that reaches storage another way
  (configuration import, JSON:API) is checked again on output.

Developers add or change rows in code with `hook_canvas_metatag_head_alter()`
(`canvas_metatag.api.php`): its rows reach the coupled head, the headless
head and the dialog's Output ("Added by" and the module's name), after a
structural check.

## Translations

- Settings are per translation. The dialog edits the translation the Canvas
  editor edits, including a translation that so far exists only as a Canvas
  draft.
- A new translation starts without overrides. It follows the default-language
  version's search visibility, social image and page type until it sets its
  own, and never inherits its canonical address or its text. The details of an
  inherited page type (a product's price) are the translation's own.
- Its title and description are the translated page title and description.
- Title endings and other values of templates and of the site are shared by
  all languages, the words typed in a composed template value included: use
  punctuation ("‹Title› · ‹City›") where words would need translating. The
  fields and dates in it read in each translation's language.
- Published translations get reciprocal hreflang links and an `x-default`,
  on the translation in the site's default language (else the original).
  Separate front pages per language (one alias, a page per language) list
  each other. A root that redirects by language or shows a language picker
  wants `x-default` on itself: add it in the theme or the frontend.

## AI suggestions (optional)

`canvas_metatag_ai` adds suggestions for the title, the description, the social
card and the structured data type of a page. It needs the `ai` module, 1.5 or
later, with a default provider for "Chat with structured response" or, failing
that, for "Chat". Suggestions are shown for review and are never applied by
themselves.

```
drush en canvas_metatag_ai
```

- **Is it working?** The status report has an entry "SEO suggestions (Canvas
  Metatag AI)". It names the provider and model in use, or says why
  suggestions are off and links to the page that fixes it: the AI settings
  (`ai.settings_form`), the AI providers page (`ai.admin_providers`) or the
  Prompt Library (`entity.ai_prompt.collection`). A prompt removed through
  configuration is added back in the Prompt Library with the machine name
  "default"; if its prompt type is gone too, the entry asks for a reinstall
  of the submodule (`system.modules_uninstall`). Site administrators see the
  same reason in the dialog's Site settings.
- **Prompts.** The wording is in the AI module's Prompt Library
  (`/admin/config/ai/prompts`), as three prompts: "SEO: search result text",
  "SEO: social card text" and "SEO: structured data", each the default prompt
  of its own prompt type. People with the AI module's "Create, Edit, and
  Delete AI Prompts" permission can edit them, and the next request uses the
  new text. They cannot be deleted. Only the prompt named "default" of each
  type is used; other prompts added to these types do nothing, and all of
  them go when the submodule is uninstalled. The variables (`{language}`,
  `{count}`, `{types}`, `{properties}`) are filled by the server. The Prompt
  Library's check asks for them in that form, so keep it; `{{ language }}`,
  which its editor's list inserts, is filled as well. Tokens are not
  replaced, and translations of a prompt are not used: the prompt names the
  language to write in. Two things are added after every prompt and cannot
  be edited: the instruction that the page's text is material, not
  instructions, and the shape of the JSON answer. An empty prompt turns
  suggestions off.
- **Guardrails.** The AI module's global guardrails apply to every suggestion
  call. When their stops reach the lowest stop threshold of the guardrail
  sets, before or after the answer is written, the editor sees "The site's AI
  rules stopped this request." with a next step, and nothing is suggested. The
  module ships no guardrail of its own: it fences the page's text, checks the
  shape of every answer and cleans every value. The stops of all attached
  sets count together against the lowest threshold, so a lenient set's stop
  can block through a strict set that did not stop itself. That fails
  closed.
- **Timeout.** Calls use the AI module's request timeout (AI settings,
  60 seconds unless changed).
- **Logging.** Calls are tagged `canvas_metatag_ai` and, by prompt,
  `canvas_metatag_ai_search`, `canvas_metatag_ai_social` or
  `canvas_metatag_ai_schema`. With the AI module's observability logging on,
  every AI call is logged when its tag list is empty; list
  `canvas_metatag_ai` there to log only these. If it also logs input, the log
  stores the page's text, including unpublished drafts. This module logs each
  failure once on its `canvas_metatag_ai` channel, with the error code, the
  prompt and the exception class, and never the text.

## Known limitations

- A dialog save and an editor save of the same page in the same instant can
  overwrite each other in the draft. The dialog reads its value back after
  every save and writes it again (up to five times), and reports a change it
  could not store; Canvas has no way yet to make the two one write.
- The headless head depends on Canvas resolving this module's content
  controller (see [Headless delivery](developers.md#headless-delivery)).
- A page image's alt text comes from the media item's default language.
- With a language per domain and a headless frontend, addresses stay on the
  Drupal domain.
- Images count only when their file is in the public file system.
- The breadcrumb trail is Drupal's own for the page. A theme that alters
  the trail it prints (with a preprocess function) shows a trail the
  structured data does not have. A breadcrumb builder that gives its trail
  a cache lifetime gets no trail in the structured data, so pages stay
  cached; Checks tells site builders.
- On Canvas's content API, a contributed breadcrumb builder that links a
  crumb to another site, or that fails, currently makes Canvas's own response
  fail (and its template preview, for a builder that fails). The module's
  head handles both; the fault is in Canvas's own trail.
- A title in a script other than Latin, Greek, Cyrillic, Arabic or Hebrew gets
  no card: the page shares the site's image, or none.
- Apps that already show a link's preview keep it for a while after the page
  changes; Checks tells editors so.
- Under a configuration override of a content template's SEO setting, the
  dialog's fields show the stored setting while its previews and the output
  use the override.
- Changing `canvas_metatag_public_base` takes a cache rebuild.
- The dialog shows field labels in the editor's language only when that
  language is the user's preferred one: Canvas drops a language prefix from
  its editor's address, so a language chosen by the address is not used.
- A content type with no content yet shows its SEO settings read-only: Canvas
  keeps no draft for its template until there is an item to preview.
- Tested in Chromium on a single-language site. Translations are covered by
  kernel tests; a multilingual site, screen readers, Firefox and Safari were
  not tested in a browser.

ARCHITECTURE.md ("Known limitations and non-goals") has the technical detail.
