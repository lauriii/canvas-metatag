# head-output

## Purpose

Give every Canvas page, and every node shown through an enabled Full content
template, one complete search and social head in the HTML Drupal renders:
title, description, robots, canonical, hreflang, Open Graph tags and a card
hint. Define how the stored layers become that head, leave every other route
exactly as it was, keep both page caches effective, and never lose a page
because its head could not be built.

## Requirements

### Requirement: The module owns the head of Canvas pages and template-rendered nodes

The module MUST provide the head on the canonical route of every Canvas page,
and on the canonical route of a node whose content type has an enabled Full
content template. Every other route MUST keep the head it has without the
module: nodes without an enabled Full template, a node's revision,
latest-version and preview routes, Views, error pages and routes without an
entity. The coupled head MUST always be built from the stored entity, never
from a Canvas draft.

#### Scenario: A Canvas page

- **WHEN** an anonymous visitor requests a Canvas page
- **THEN** the head MUST be the module's

#### Scenario: A node whose Full template is disabled

- **WHEN** a node's content type has a Full content template that is not enabled
- **THEN** the node's head MUST be core's, with core's canonical and shortlink links

#### Scenario: Enabling the template

- **WHEN** that template is enabled
- **THEN** the cached node page MUST be invalidated, and the next request MUST get the module's head

#### Scenario: Other routes

- **WHEN** a visitor requests a node without a Full template, or a Views page that lists owned nodes
- **THEN** the response MUST be the same as without the module

#### Scenario: Uninstalling

- **WHEN** the module is uninstalled
- **THEN** owned pages MUST get core's head again, and other routes MUST be unchanged

#### Scenario: A page with an unpublished draft

- **WHEN** a Canvas page has a draft with other SEO values
- **THEN** visitors MUST get the head of the published page

### Requirement: Effective values layer the target over the site

The values a head is built from MUST be those of the page, or of the node's
content type, over the site's. The title's main part MUST come from the page or
type only. The title ending MUST come from the page or type, else the site,
else it MUST be the Site name. Robots directives, AI use included, MUST be
merged one by one, the page's or type's winning. Other tags MUST layer per key
(other-tags). Everything else MUST come from the page or type only. What a
translation inherits is in page-seo.

#### Scenario: Nothing set on the page

- **WHEN** a page titled "Pricing" sets nothing on a site named "Example" with the installed defaults
- **THEN** the title MUST be "Pricing | Example" and robots MUST be `max-image-preview:large`

#### Scenario: A type title pattern

- **WHEN** the Article template sets the title ending "Blog" and `nofollow`, and the site sets `max_image_preview` large
- **THEN** an article "Hello" MUST have the title "Hello | Blog" and robots `nofollow, max-image-preview:large`

#### Scenario: A site ending

- **WHEN** the site sets the title ending "Example Co" and a page sets only its main part "Pricing"
- **THEN** the page's title MUST be "Pricing | Example Co"

#### Scenario: Site tags and a page's own

- **WHEN** the site sets the row `dcterms.rights` and a page sets the row `rating`
- **THEN** the page MUST carry both rows, the site's first

### Requirement: Each head element exists exactly once

On an owned route the HTML MUST contain exactly one title, one canonical link,
one set of hreflang links and one JSON-LD script. The module MUST remove core's
canonical and shortlink links and the hreflang links of Content Translation
there. Links MUST be emitted as elements only, never as HTTP `Link` headers.

#### Scenario: A translated page

- **WHEN** a visitor requests a Canvas page that has a published translation
- **THEN** the head MUST have one canonical link and the module's hreflang links only, and no shortlink
- **AND** the response MUST NOT carry a `Link` header

### Requirement: The head has fixed rows in a fixed order

The head MUST consist of the title and these rows, in this order: meta
`description`, meta `robots`, the AI use tags, the Open Graph and article
rows, the card hint, the verification codes, then the other meta tags; then
the canonical link, the hreflang links, the icon links, the other links, and
the JSON-LD script. Empty rows and links that are not absolute http(s) URLs
MUST be left out.

#### Scenario: The Open Graph and article rows

- **WHEN** an article has every Open Graph and article row
- **THEN** they MUST read, in this order, `og:type`, `og:site_name`, `og:locale`, `og:locale:alternate`, `og:title`, `og:description`, `og:url`, `og:image`, `og:image:type`, `og:image:width`, `og:image:height`, `og:image:alt`, `article:published_time`, `article:modified_time` and `article:expiration_time`

#### Scenario: Nothing to say

- **WHEN** a page has no description, no title and no image, and the site's choice for pages without an image is "No image"
- **THEN** the description, `og:title`, `og:description` and every `og:image` row MUST be left out
- **AND** the title MUST be the site name

#### Scenario: A fresh install

- **WHEN** a Canvas page titled "Pricing" on a fresh English install is requested
- **THEN** its head MUST carry, in this order, `og:locale` `en_US`, `og:title` "Pricing", `og:image`, `og:image:type` `image/png`, `og:image:width` 1200, `og:image:height` 630 and `og:image:alt`, and the card hint `summary_large_image`

#### Scenario: Every kind of row

- **WHEN** a page has AI use set, the site has a verification code, an other meta tag and an other link
- **THEN** the AI use tags MUST follow robots, the verification code MUST follow the card hint, the other meta tag MUST follow the verification code, and the other link MUST follow the hreflang links

### Requirement: The title is its main part and its ending

The title MUST be the main part and the ending joined by a space, the site's separator and a space. The main part MUST be the target's value, else the entity's Title fact. An empty part MUST be left out together with its separator. When both parts are empty, the title MUST be the Site name. The title MUST be at most 255 characters ("A cut head text ends at a word").

#### Scenario: Separators without neighbours

- **WHEN** a page titled "Pricing" inherits the Site name as its ending and the site has no name
- **THEN** the title MUST be "Pricing", with no separator

#### Scenario: A template pattern bound to a field

- **WHEN** a content type's template links the title's main part to Byline
- **THEN** each node's title MUST start with that node's own byline, and saving the node or the template MUST change it

#### Scenario: No ending

- **WHEN** a page titled "Pricing" sets its title ending to "No ending"
- **THEN** its title MUST be "Pricing", with no separator

#### Scenario: Nothing at all

- **WHEN** both parts of a title are empty
- **THEN** the title MUST be the Site name

#### Scenario: A page still named with the placeholder

- **WHEN** a published Canvas page named "Untitled page" shows the heading "Our services" on a site named "Humanify Studio"
- **THEN** its title MUST be "Our services | Humanify Studio" and its `og:title` "Our services"

### Requirement: Text is plain and escaped on output

Every text in the head MUST be plain text: control and bidi characters removed,
whitespace collapsed, trimmed, and cut to its limit (title and social title 255
characters, description and social description 1000). Text MUST be emitted as
typed otherwise, and MUST be escaped by the render system, so that no text can
add an element to the page.

#### Scenario: Hostile text in the description

- **WHEN** a page's description contains `</script><script>alert(1)</script>` and `<b>`
- **THEN** the description meta tag MUST carry that text as typed
- **AND** the HTML MUST contain no element created from it

### Requirement: The description comes from the content

The description MUST be the type's description, typed or linked, when it is
set and not empty for the node. Otherwise it MUST be the entity's own
Description fact (dynamic-values). There is no site-wide description.

#### Scenario: A template description bound to a field

- **WHEN** an Article template links the description to Summary
- **THEN** each article's description MUST be its own summary, and an article without a summary MUST get its Description fact

### Requirement: The canonical link points at the public copy

The canonical link MUST be the page's override when one is set: a path is put
on the public base (headless-head), an absolute http(s) URL is used as stored.
Without an override it MUST be the entity's own public URL: its canonical path,
with its language prefix and alias, on the public base. The front page, whether
the front page setting holds its system path or its alias, MUST be the public
base itself, with its language prefix.

#### Scenario: A path override

- **WHEN** a page sets the canonical `/plans?ref=1`
- **THEN** the canonical link and `og:url` MUST be the public base plus `/plans?ref=1`

#### Scenario: An address on another site

- **WHEN** a page sets the canonical `https://other.example.com/x`
- **THEN** the canonical link and `og:url` MUST be that address

#### Scenario: The front page

- **WHEN** a Canvas page is the front page and has a French translation
- **THEN** its canonical MUST be the public base followed by `/`, and the French one the public base followed by `/fr`

### Requirement: Robots directives are built from fixed names

The robots meta tag MUST list only `noindex`, `nofollow`, `nosnippet`,
`max-snippet:<n>`, `max-image-preview:<value>`, `max-video-preview:<n>`,
`noimageindex` and `unavailable_after:<date>`, in that order, from the
effective directives. `false` and a `max_snippet` or `max_video_preview` of -1
MUST emit nothing, also over a site default; 0 MUST be emitted as a limit.
`max-snippet` MUST be left out under `nosnippet`. When no directive is left,
the robots tag MUST be left out.

#### Scenario: Page over site

- **WHEN** the site sets `max_image_preview` large and a page sets `noindex`
- **THEN** robots MUST be `noindex, max-image-preview:large`

#### Scenario: Turning a site default off

- **WHEN** the site sets `nofollow` and `max_snippet` 160, and a page sets `nofollow` false and `max_snippet` -1
- **THEN** the page MUST have no robots tag

#### Scenario: nosnippet wins over a limit

- **WHEN** a page sets `nosnippet` and `max_snippet` 50
- **THEN** robots MUST include `nosnippet` and MUST NOT include `max-snippet`

#### Scenario: Video, image search and a stop date

- **WHEN** the site sets `max_image_preview` large and `max_video_preview` 0, and a page sets `noimageindex` and the stop date 2027-03-12 in a site in UTC
- **THEN** robots MUST be `max-image-preview:large, max-video-preview:0, noimageindex, unavailable_after:2027-03-12T23:59:59+00:00`

### Requirement: Social tags fall back to the search values

`og:title` MUST be the social title, else the entity's Title fact, without the
title ending. `og:description` MUST be the social description, else the
description. `og:url` MUST equal the canonical link. `og:site_name` MUST be the
Site name.

#### Scenario: Social overrides

- **WHEN** a page sets the social title "Pricing: compare plans" and the social description "See every plan."
- **THEN** `og:title` MUST be "Pricing: compare plans", and `og:description` MUST be "See every plan."

#### Scenario: No social overrides

- **WHEN** a page titled "Pricing" with the title ending "Example" sets no social text
- **THEN** `og:title` MUST be "Pricing" and `og:description` the description

#### Scenario: A linked social title

- **WHEN** the Article template links the social title to Headline and an article's headline is empty
- **THEN** that article's `og:title` MUST be its Title fact

### Requirement: The page type sets og:type and the article times

`og:type` MUST be `article` for the Article, Blog post and News article types,
`profile` for Profile, and `website` otherwise. `article:published_time` and
`article:modified_time` MUST be emitted only with `og:type` `article`, as the
First published and Last updated facts. `article:expiration_time` MUST be emitted only
with `og:type` `article` and a stop date, as the stop date.

#### Scenario: An article

- **WHEN** a page's structured data type is Article
- **THEN** `og:type` MUST be `article` and both `article:*` times MUST be present

#### Scenario: A web page

- **WHEN** a page has no structured data type
- **THEN** `og:type` MUST be `website` and there MUST be no `article:*` rows

#### Scenario: An article with a stop date

- **WHEN** an Article page sets the stop date 2027-03-12 in a site in UTC
- **THEN** `article:expiration_time` MUST be `2027-03-12T23:59:59+00:00`

#### Scenario: A web page with a stop date

- **WHEN** a page without a structured data type sets a stop date
- **THEN** robots MUST carry it and there MUST be no `article:expiration_time`

### Requirement: The card hint follows the image size

The card hint MUST be `summary_large_image` when the image sent is at least 600 pixels wide and 157 pixels tall, else `summary`, also when there is no image. It MUST use the same rule as the dialog's link preview (seo-dialog). Every image the module makes or resizes is 1200 × 630, so a page that shares one MUST get `summary_large_image`.

#### Scenario: A large image

- **WHEN** the image sent is 1200 by 630 pixels
- **THEN** the card hint MUST be `summary_large_image`

#### Scenario: A small image

- **WHEN** the image sent is 180 by 180 pixels, a chosen image sent as its original
- **THEN** the card hint MUST be `summary`

#### Scenario: A square logo

- **WHEN** the image sent is 400 by 400 pixels, an original file sent because the site cannot make images
- **THEN** the card hint MUST be `summary`

#### Scenario: A wide banner

- **WHEN** the image sent is 1200 by 150 pixels, an original file sent because the site cannot make images
- **THEN** the card hint MUST be `summary`

#### Scenario: A made card

- **WHEN** a page shares a card made from its title
- **THEN** the card hint MUST be `summary_large_image`

#### Scenario: A small chosen image

- **WHEN** the chosen image is 150 × 150
- **THEN** the image MUST be the original file at 150 × 150 and the card hint MUST be `summary`

#### Scenario: A chosen square logo

- **WHEN** the chosen image is 400 × 400
- **THEN** the image MUST be a 1200 × 630 version showing it whole and the card hint MUST be `summary_large_image`

### Requirement: The social image follows a chain

The image MUST be the first that resolves: the social image (chosen, or set or linked on the type); the Image fact; a Canvas page's first component image; the site's choice for pages without an image (its card, the site's image, or none); the site's image when no card can be made. While the site can make images, a found image under 600 × 315, SVG or GIF MUST be skipped; without them, found images are sent as their original files. Media MUST resolve only as an image anonymous visitors may view.

#### Scenario: An override visitors cannot see

- **WHEN** the chosen image is unpublished media, or a file outside the public file system
- **THEN** the page's own image MUST be used instead

#### Scenario: No usable page image

- **WHEN** the page image is not usable and the site's choice is "Use this image"
- **THEN** `og:image` MUST be a 1200 × 630 version of the site's image and `og:image:alt` its alt text

#### Scenario: A linked image field

- **WHEN** the Article template links the social image to Hero and an article's hero is a published public 1600 × 900 image
- **THEN** that article's `og:image` MUST be a 1200 × 630 version of the hero image, with the hero's alt text

#### Scenario: A small logo found on a job posting

- **WHEN** a job posting's only image is a 400 × 400 company logo and the site makes cards
- **THEN** its `og:image` MUST be the card made from its title

#### Scenario: A Canvas page with a hero component

- **WHEN** a Canvas page has no image of its own and its first component shows a public 2400 × 1600 photo
- **THEN** its `og:image` MUST be a 1200 × 630 version of that photo

#### Scenario: The site chose its own image

- **WHEN** the site's choice for pages without an image is "Use this image" with a 1200 × 630 image, and a page has no image
- **THEN** the page's `og:image` MUST be a 1200 × 630 version of the site's image and `og:image:alt` its alt text

#### Scenario: The site chose no image

- **WHEN** the site's choice is "No image" and a page has no image
- **THEN** the head MUST have no `og:image` rows and the card hint MUST be `summary`

### Requirement: Hreflang links list published translations

When an entity has two or more published translations, the head MUST carry one
`alternate` link per published translation, on its own public URL, plus
`x-default` pointing at the translation in the site's default language when it
is published, else at the original translation when it is published, else at
none. Every translation MUST carry the same set. With one published
translation there MUST be no alternate links, except between separate front
pages per language.

#### Scenario: An unpublished translation

- **WHEN** a page has English and French published and German unpublished
- **THEN** the alternates MUST be `en`, `fr` and `x-default`, on both translations

#### Scenario: Only one language left

- **WHEN** the French translation is unpublished
- **THEN** the page MUST have the canonical link only

#### Scenario: A page created in another language

- **WHEN** the site's default language is English and a page was created in Finnish and translated into English, both published
- **THEN** `x-default` MUST point at the English translation

### Requirement: The head is cacheable and invalidated by what it depends on

The head MUST carry the cacheability of everything it was built from, so that
the page cache and the dynamic page cache serve it and drop it when it changes.
It MUST NOT vary by user or by permissions, because every access check runs for
the anonymous account.

#### Scenario: A cached page

- **WHEN** the same page is requested twice
- **THEN** the second response MUST be a page cache hit, byte for byte the same

### Requirement: Every dependency invalidates the head

Changing any of these MUST invalidate an owned page: the entity, site
settings, site name, timezone, front page and the alias it names, URL language
negotiation, the template, the type's fields, form order and media types, the
media, files and labels used, the anonymous role, and the public base
(headless-head). A node page the
module does not own MUST be invalidated when a content template is added or
changed. Installing the module MUST invalidate rendered caches.

#### Scenario: A dependency changes

- **WHEN** the site settings, the page, its image media or the site name change
- **THEN** the next request MUST miss the cache and show the new value

#### Scenario: Media access is revoked

- **WHEN** the anonymous role loses the permission to view media
- **THEN** the cached page MUST be invalidated, and the head MUST have no `og:image`

#### Scenario: A configuration override

- **WHEN** `settings.php` overrides the site settings to force `noindex`
- **THEN** every owned page MUST carry `noindex`

#### Scenario: Installing the module

- **WHEN** the module is installed on a site with cached pages
- **THEN** rendered caches MUST be invalidated, so that no cached page keeps core's canonical next to the module's

#### Scenario: The form's order changes

- **WHEN** a site builder moves a person's Photo field below its Avatar field on the Person form, and both hold a public image
- **THEN** the cached person page MUST be invalidated and its `og:image` MUST become the Avatar image

#### Scenario: The front page alias moves

- **WHEN** the front page setting is `/home` and the alias `/home` is moved from page 5 to page 9 in the URL alias list, without saving either page
- **THEN** the next request for page 5 MUST carry its own canonical, and `/` MUST carry page 9's head with the canonical on the public base followed by `/`

#### Scenario: The default language loses its prefix

- **WHEN** a site administrator removes the default language's URL prefix
- **THEN** the next request MUST carry canonical and hreflang links without that prefix

### Requirement: One resolver serves every consumer

The coupled HTML head, the headless `head` member and the `resolved` member of
the dialog's state MUST all be the head the module resolves for the entity, so
that what an editor sees is what a visitor gets. Verdicts, rules and checks
that only the dialog shows MUST be computed for the dialog's state alone and
never while a visitor's head is built.

#### Scenario: Publishing an override

- **WHEN** an editor publishes a page with a title override
- **THEN** the visitor's HTML head MUST carry it once, and the state's `resolved` head for the published page MUST be the same

#### Scenario: A visitor's request

- **WHEN** a visitor requests a product page that misses the page cache
- **THEN** search feature verdicts and structured data rules MUST NOT be computed

### Requirement: A failure costs the head, never the page

When building the head of an owned page fails, the module MUST log the error
to the `canvas_metatag` channel once for the request and serve the page with
core's head (and the Metatag module's, when installed). While the head fails,
no cache MUST keep the page: neither page cache, the render cache of the
entity's build, a browser nor a proxy. Recording the failure MUST NOT itself
break the page. The first request after the cause goes away MUST carry the
module's head without a cache clear.

#### Scenario: An invalid site timezone

- **WHEN** the resolver throws for a page
- **THEN** the page MUST be served with core's title, no module meta tags and no JSON-LD
- **AND** the error MUST be logged under `canvas_metatag` exactly once for that request

#### Scenario: Two visits while it fails

- **WHEN** an anonymous visitor requests a page whose head fails, twice, on a site whose page cache maximum age is one hour
- **THEN** both responses MUST miss the page cache and MUST NOT be stored by the dynamic page cache
- **AND** both MUST be sent with `Cache-Control: must-revalidate, no-cache, private`
- **AND** each request MUST log one error

#### Scenario: The cause goes away

- **WHEN** the cause of the failure is removed from a Canvas page or a template-rendered node, and no cache is cleared
- **THEN** the next request for the page MUST carry the module's head with exactly one canonical link
- **AND** the request after it MUST be a page cache hit

#### Scenario: Recording the failure fails too

- **WHEN** the head of a page fails, and storing the failure for the status report fails as well
- **THEN** the page MUST still be served, and MUST NOT be cached
- **AND** both errors MUST be logged under `canvas_metatag`

### Requirement: The Metatag module stays silent where the head is ours

When installed, the Metatag module MUST output nothing itself for an owned
entity, on every route, including a node's revision, latest-version and
preview routes, where this module emits no head either. Its tokens and computed
field MUST be empty for an owned entity. On everything else Metatag MUST keep
working. When ownership cannot be decided, Metatag MUST stay the fallback.
Installing the module where Metatag is installed MUST say which of Metatag's
values are no longer used on owned pages.

#### Scenario: A page with old Metatag values

- **WHEN** a Canvas page carries Metatag values from before the module was installed
- **THEN** its HTML MUST contain one title, one canonical, one robots tag, one `og:title` and one JSON-LD script, all the module's

#### Scenario: A node the module does not own

- **WHEN** a node's type has no enabled Full template
- **THEN** its head MUST be Metatag's, without the module's tags

#### Scenario: Installing next to Metatag

- **WHEN** the module is installed, not as part of a configuration import, on a site with Metatag
- **THEN** a status message MUST say that Metatag's title, description, robots and social values are no longer used for Canvas pages and template-rendered content, and that its other tags stay and can be turned off in the SEO dialog

### Requirement: Inputs that no longer render are hidden

The Metatag widget MUST be hidden in Canvas's Page data form and in the edit
form of an owned node. Canvas's own search preview in Page data MUST be hidden,
because it cannot know the title's ending.

#### Scenario: The Page data form

- **WHEN** an editor opens a Canvas page's Page data form
- **THEN** the Metatag input and the built-in search preview MUST be hidden, whether or not the editor may edit SEO settings (page-seo says which of Canvas's own inputs stay)

### Requirement: A cut never breaks a character

A text cut to its limit MUST NOT end inside a character that is drawn as one:
an emoji sequence, a flag, or a letter with its marks. Such a character MUST be
left out whole. The limit MUST stay a number of code points.

#### Scenario: An emoji sequence at the limit

- **WHEN** a title is 254 code points of text without spaces followed by a five-code-point emoji sequence
- **THEN** the title MUST be the 254 code points of text without any part of the sequence

#### Scenario: A flag at the limit

- **WHEN** the 1000th code point of a description of 1200 code points is the first half of a flag
- **THEN** the description MUST end before the flag

#### Scenario: A content's description cut from its text

- **WHEN** a content's formatted text has no summary and an emoji sequence spans its 160th code point
- **THEN** its Description fact MUST end before the sequence

### Requirement: A cut head text ends at a word

The description and the social texts MUST be cut at the last space within the limit when the cut would fall inside a word and that space is within the last tenth of the limit. A title over 255 characters MUST be cut from the end of its main part, keeping its ending whole, as "A long title keeps its ending" says.

#### Scenario: A very long event title

- **WHEN** an event's title ending is "Events" and its title is 247 characters ending in "first performed"
- **THEN** the event's title MUST end with "… | Events", be at most 255 characters, and its main part MUST end with a whole word before "…"

#### Scenario: A text without spaces

- **WHEN** a title is 300 characters of text written without spaces
- **THEN** the title MUST be cut at 255 code points, never inside a character that is drawn as one

### Requirement: Structured data that can't be encoded never removes the head

When the structured data can't be encoded, the head MUST still carry every
other tag the module outputs, robots included, and only the JSON-LD script
MUST be left out. The same MUST hold for the headless head. The dialog's
report MUST say so.

#### Scenario: A value stored before validation

- **WHEN** a no-index page's stored hand-added JSON-LD has an item with a number that can't be encoded (`1e400`)
- **THEN** its head MUST carry its title, description, canonical and `noindex` robots tag, and its JSON-LD MUST leave out that item and keep the others

#### Scenario: Structured data that can't be encoded

- **WHEN** the built structured data can't be encoded
- **THEN** only the JSON-LD script MUST be left out, and the dialog's report MUST carry `unencodable`

### Requirement: A composed value is joined from plain parts

Each field and fact of a composition MUST become plain text on its own before
the parts are joined; typed text MUST NOT be stripped of markup. The joined text
MUST then have its whitespace collapsed, and be escaped and cut as any text of
its place. Fixed names MUST never be filled in it.

#### Scenario: Markup in a field and in typed text

- **WHEN** "Every Event"'s description is Title, " <3 ", Notes, " ", Body, an event's plain text Notes hold `</script><b>VIP</b>`, and its formatted Body holds `<p>Doors <b>open</b></p>`
- **THEN** the description meta tag MUST carry "<3", `</script><b>VIP</b>` and "Doors open" as text, and the HTML MUST contain no element created from them

#### Scenario: A field that holds a fixed name

- **WHEN** an event's Notes field holds `{site}` and the description holds Notes
- **THEN** the description MUST hold `{site}` literally

### Requirement: A composed text too long for its place loses whole fields first

A composed text that is too long for its place, the title's main part, the
social title or a description, MUST first lose whole fields, with the text that
goes with them, from its end, and only then words: none of its joining words
MUST be left dangling.

#### Scenario: A cut composed title

- **WHEN** a composed main part is Title, " in ", City, and an event's title with the ending fills the 255 characters
- **THEN** the title MUST leave out " in ‹city›" before it loses any word of the event's title, and MUST NOT end in " in"

#### Scenario: A cut composed social title

- **WHEN** the social title is Title, " first performed at ", Venue, and an event's title and venue together pass 255 characters
- **THEN** `og:title` MUST be the event's title alone, never ending in " first performed at" or a cut venue

### Requirement: A composed value depends on every field it names

The head MUST carry the cache tags of every field, reference and entity a
composition reads, whether or not it gave a value, and of the site's date
settings. Each distinct field, in each form, MUST be read once per head, and
the host's access for visitors MUST be checked once per head.

#### Scenario: A city added later

- **WHEN** an event's venue has no city, its cached head leaves the city out, and the venue's city is then set
- **THEN** the event's next head MUST hold the city

#### Scenario: The site's country changes

- **WHEN** an administrator changes the site's default country from the United Kingdom to the United States
- **THEN** every cached English head that holds a date in words MUST be replaced, and read "June 20, 2026"

#### Scenario: One field in three places

- **WHEN** the title, the social title and the JSON-LD name each hold Venue › City
- **THEN** building the head MUST read Venue › City once

### Requirement: A long title keeps its ending

A title over 255 characters MUST lose from the end of its main part whole fields of a composition with their words, then whole words, and end in "…", until the main part, the separator and the ending fit. A main part with no space in the last tenth of its room is cut at its room in code points, never inside a character drawn as one, without "…", so that the title is at most 255 code points. The ending MUST be cut only when it alone is too long.

#### Scenario: A cut composed title

- **WHEN** "Every Event"'s main part is Title, " in ", Venue › City, " · ", Starts, its ending is "Events", and an event's title is 240 characters
- **THEN** the title MUST leave out " · ‹date›" and then " in ‹city›" before it loses any word of the event's title, MUST end its main part with a whole word and "…" only if it still does not fit, and MUST NOT hold " in …" or " · …"

### Requirement: og:locale names the page's language

`og:locale` MUST be the page's language as language_TERRITORY: the region in its language code, else the site's default country when the module's locale list gives it for that language, else the list's default territory. A language not in the list MUST have no `og:locale`. `og:locale:alternate` MUST name each other translation the hreflang links list, in the same form.

#### Scenario: An English site without a country

- **WHEN** an English page is requested on a site with no default country
- **THEN** `og:locale` MUST be `en_US`

#### Scenario: A British site

- **WHEN** the site's default country is the United Kingdom
- **THEN** an English page's `og:locale` MUST be `en_GB`

#### Scenario: A regional language code

- **WHEN** a page is in Brazilian Portuguese (`pt-br`)
- **THEN** `og:locale` MUST be `pt_BR`

#### Scenario: Translations

- **WHEN** a site whose default country is the United Kingdom publishes a page in English and French
- **THEN** the English page MUST carry `og:locale` `en_GB` with `og:locale:alternate` `fr_FR`, and the French page `og:locale` `fr_FR` with `og:locale:alternate` `en_GB`

### Requirement: The image's alt text says what the image shows

`og:image:alt` MUST be: for a page's own or chosen image, its alt text, else its media name when that has three words or more, does not look like a file name or a version and differs from the page title; for a made card, the full `og:title` and the Site name; for the site's image, its alt text, else the Site name.

#### Scenario: A media name used as alt

- **WHEN** a page's image has no alt text and its media is named "Choir rehearsing in the old church"
- **THEN** `og:image:alt` MUST be "Choir rehearsing in the old church"

#### Scenario: A media name that is not a description

- **WHEN** a page's image has no alt text and its media is named "Hero final v3"
- **THEN** there MUST be no `og:image:alt`

### Requirement: Sharing inputs invalidate the head

An owned page MUST be invalidated when the default theme, its logo or favicon setting, the logo media or file, the site's sharing choices or its content type's name changes. Building the head MUST NOT decode an image or draw: the image address MUST be computed from values already resolved. The only files it MAY read are the EXIF headers of the JPEG images it considers, for their upright size.

#### Scenario: A new logo

- **WHEN** an administrator replaces the site logo
- **THEN** the next request for a cached page without an image MUST carry a new `og:image` address whose card shows the new logo

#### Scenario: Delivery cost

- **WHEN** a page whose card was never fetched is requested
- **THEN** the response MUST NOT have drawn the card, and the first request for the card address MUST draw it

### Requirement: The owned front page carries the site icon

While the default theme uses core's default favicon, the owned front page MUST carry `icon` links at 32 and 192 pixels and an `apple-touch-icon` at 180 pixels made from the logo, else from the Site name's first letter, in place of core's favicon link. Every other route, and a theme's own favicon, MUST stay as they are.

#### Scenario: A theme with the default favicon

- **WHEN** the front page is an owned Canvas page and the theme uses core's default favicon
- **THEN** the front page's head MUST carry the three icon links, all absolute PNG addresses, and no link to core's default favicon

#### Scenario: A theme with its own favicon

- **WHEN** the theme sets its own favicon
- **THEN** the front page's head MUST carry the theme's favicon and no icon link from the module

### Requirement: Empty rows and unusable links are left out

A row of the head whose value is empty MUST be left out. A link whose address
is not an absolute http(s) URL MUST be left out. This holds for the fixed rows,
the added tags and rows added by a module.

#### Scenario: An empty row from a module

- **WHEN** a module adds a meta row whose content is empty
- **THEN** the head MUST NOT carry that row

#### Scenario: A relative link from a module

- **WHEN** a module adds a link row whose address is `/feed.xml`
- **THEN** the head MUST NOT carry that link

### Requirement: Repeated tags are all emitted

When the head has several rows with the same name, property or relation, the
coupled HTML MUST carry every one of them, in order, as the headless head does.

#### Scenario: Two verification codes for one service

- **WHEN** the site has two codes for the same verification name
- **THEN** an owned page's HTML MUST carry two meta tags with that name, one per code

### Requirement: AI use is one tag per directive

AI answers and AI training MUST be emitted as meta tags named for the one
crawler that reads them, one tag per directive: AI answers "Search results only"
as `ai-grounding:disallowextended`, "Not allowed" as `ai-grounding:disallow`;
AI training "Not allowed" as `ai-training:disallow`. "Allowed" MUST emit
nothing, also over a site default. They merge one by one like robots.

#### Scenario: Both directives

- **WHEN** the site sets AI training "Not allowed" and a page sets AI answers "Search results only"
- **THEN** the page MUST carry two AI use meta tags, `ai-grounding:disallowextended` and then `ai-training:disallow`, and robots MUST NOT carry either

#### Scenario: Allowed over a site default

- **WHEN** the site sets AI training "Not allowed" and a page sets it "Allowed"
- **THEN** the page MUST carry no AI use tag

### Requirement: The stop date is emitted with its offset

A stop date MUST be emitted as an ISO 8601 date and time with the offset of the
site's time zone. A date without a time MUST mean the end of that day,
23:59:59, in the site's time zone.

#### Scenario: A date only

- **WHEN** a page in a site in the Helsinki time zone sets the stop date 2027-03-12
- **THEN** robots MUST include `unavailable_after:2027-03-12T23:59:59+02:00`

#### Scenario: A linked date that is empty

- **WHEN** "Every Event" links the stop date to End date and an event has none
- **THEN** that event's head MUST carry no `unavailable_after` and no `article:expiration_time`

### Requirement: Verification codes are on every owned page

Each verification code of the site MUST be emitted as one meta tag, named for
its service, with the code as its content, on every route the module owns, in
both deliveries. Routes the module does not own MUST NOT get them.

#### Scenario: A code and an unowned front page

- **WHEN** the site has a verification code and the front page is a Views page
- **THEN** every Canvas page MUST carry the code, and the front page MUST be the same as without the module

### Requirement: Modules can change the head in code

A module MAY add, change or remove rows of the head in code before any consumer
gets it. Its rows MUST reach the coupled head, the headless head and the
dialog's Output. They MUST then pass a structural check: meta and link only,
every attribute a string whose name is lowercase letters, `:` and `-` and does
not start with `on`, links absolute http(s), empty rows left out. The policy of
other-tags MUST NOT apply to them.

#### Scenario: A module adds a manifest link

- **WHEN** a module adds a `manifest` link to the head of every owned page
- **THEN** the coupled HTML and the headless `head.link` MUST carry it, and the Output sheet MUST say "Added by" and the module's name

#### Scenario: A row with an event attribute

- **WHEN** a module adds a meta row with an `onload` attribute
- **THEN** the row MUST be left out, and the error MUST be logged under `canvas_metatag`

#### Scenario: A module adds a script

- **WHEN** a module adds an entry to the head's scripts
- **THEN** the head MUST carry its own JSON-LD script only, and not the added entry

### Requirement: Metatag's other tags are the outermost layer

With Metatag installed, the module MUST read Metatag's tags for an owned
entity, with its global, entity type and bundle defaults, and use
them as the outermost layer of other tags (other-tags). A Metatag tag MUST be
left out when the module sets its key from its own settings, when the head
already carries that key, or when the other-tags policy refuses it. When
reading Metatag's tags fails, or would make the head vary by user, the head
MUST be built without them and the error logged.

#### Scenario: A verification tag set in Metatag

- **WHEN** Metatag's global defaults hold a verification tag, a theme colour and an `og:image`, and the site sets no code for that verification name
- **THEN** an owned page MUST carry the verification tag and the theme colour once each, in both deliveries, and MUST NOT carry Metatag's `og:image`

#### Scenario: The site sets the same verification name

- **WHEN** Metatag's defaults hold a code for a verification name and the site has its own code for that name
- **THEN** an owned page MUST carry the site's code only

#### Scenario: Turned off on one page

- **WHEN** a page turns off a key that comes from Metatag
- **THEN** that page MUST NOT carry it, and other owned pages MUST

#### Scenario: Metatag's defaults change

- **WHEN** an administrator changes Metatag's global defaults
- **THEN** the next request for a cached owned page MUST show the change

#### Scenario: A default that depends on the visitor

- **WHEN** a Metatag default uses a value of the current user
- **THEN** owned pages MUST carry no Metatag tag, the page cache MUST still serve them, and the error MUST be logged once per request under `canvas_metatag`

### Requirement: Metatag's sharing tags are left out

On an owned page, a Metatag tag whose key is `og:image`, `og:title`, `og:description`, `og:locale`, `twitter:card`, `twitter:image`, `twitter:title`, `twitter:description` or `og:locale:alternate`, or starts with `og:image:` or `twitter:image:`, and the `image_src` link, MUST be left out, so that every consumer reads the module's shared image and title.

#### Scenario: Sharing keys from Metatag

- **WHEN** Metatag's global defaults hold `og:image:url`, `twitter:image` and `twitter:title`
- **THEN** an owned page MUST carry none of them, in coupled HTML and in `head.meta`

### Requirement: The front page is the public base only where it is the front page

A translation of the front page MUST have the public base, with its language
prefix, as its canonical only in a language where it is the front page
(front-page). In a language where it is not, its canonical MUST be its own
public URL, so that a canonical never names an address that does not open.

#### Scenario: The front page

- **WHEN** a Canvas page is the front page and has a French translation
- **THEN** its canonical MUST be the public base followed by `/`, and the French one the public base followed by `/fr`

#### Scenario: A language the front page setting misses

- **WHEN** the front page setting is page 5's English alias `/home` and page 5's Finnish translation has the alias `/fi/koti`
- **THEN** the Finnish canonical MUST be the public base followed by `/fi/koti`, never `/fi`

### Requirement: No address carries the script name

No address the module emits (the canonical link, `og:url`, the hreflang links
and every structured data `@id`) MUST carry the script name of the request.

#### Scenario: A request through index.php

- **WHEN** a visitor requests `/index.php` or `/index.php/about`, with the public base from the request or from the setting
- **THEN** the canonical link, `og:url`, the hreflang links and every structured data `@id` MUST be the same as for `/` or `/about`, without `index.php`

### Requirement: Separate front pages per language are alternates

When the front page is a different entity per language (front-page), each of
those front pages MUST carry, instead of its own translations, one `alternate`
link per language whose front page is published, on the public base with that
language's prefix, plus `x-default` on the front page of the site's default
language when it is published, else none.

#### Scenario: A front page per language

- **WHEN** page 5 is the English front page and page 9 the Finnish one, each published with one translation
- **THEN** both MUST carry the alternates `en` on the public base followed by `/`, `fi` on the public base followed by `/fi`, and `x-default` on the English one

#### Scenario: The default language's front page unpublished

- **WHEN** three languages each have their own front page and the English one is unpublished
- **THEN** the French and German front pages MUST carry the same alternates, `fr` and `de`, and no `x-default`

### Requirement: A front page's other translations pair only with each other

When the front page is a different entity per language, a translation of one
of those entities that is not a front page MUST list only its entity's
translations that are not front pages either, so that every pair of alternate
links is reciprocal.

#### Scenario: A translation of a front page that is not one

- **WHEN** page 5 is the English front page and page 9 the French one, and page 5 also has a published French translation
- **THEN** page 5's French translation MUST carry no alternate links, and `/` MUST NOT list it

### Requirement: Metatag's front page defaults count on the front page

When the owned translation is the front page in its language (front-page), the
Metatag layer of other tags MUST merge Metatag's defaults as that module does
on its front page: its enabled front page defaults over its global defaults,
without the entity type's or the bundle's. No other owned page MUST get them.

#### Scenario: Metatag's front page defaults

- **WHEN** Metatag's front page defaults hold a verification tag and the front page is an owned Canvas page
- **THEN** the front page MUST carry that tag in both deliveries, no other owned page MUST carry it, and changing the front page defaults MUST change the next request for the cached front page

#### Scenario: A type default for the same tag

- **WHEN** Metatag's defaults for Canvas pages hold the same verification tag with another code
- **THEN** the front page MUST carry the front page defaults' code and every other page the type's code

### Requirement: A paged listing keeps its page in the canonical

When the component tree of a page, or of the template that renders a node,
contains a listing with a pager, the canonical link and `og:url` MUST keep the
request's `page` parameter, normalised: only digits and commas accepted,
trailing first pages left out, and a page number past 9999 treated as no
page. On every other page, and for every other parameter, the
canonical MUST stay the entity's own URL.

#### Scenario: Page two of a listing

- **WHEN** the front page holds a listing with a pager and a visitor requests `/?page=2&utm_source=x`
- **THEN** the canonical MUST be the public base followed by `/?page=2`

#### Scenario: The first page

- **WHEN** a visitor requests `/?page=0` or `/?page=0,0` on that page
- **THEN** the canonical MUST be the public base followed by `/`

#### Scenario: A page without a pager

- **WHEN** a visitor requests `/about?page=7` and the About page holds no listing with a pager
- **THEN** the canonical MUST be the public base followed by `/about`

#### Scenario: A malformed value

- **WHEN** a visitor requests `/?page=abc` on a page with a pager
- **THEN** the canonical MUST be the public base followed by `/`

#### Scenario: An out-of-range page

- **WHEN** a visitor requests `/?page=99999999999999999999999` on that page
- **THEN** the canonical MUST be the public base followed by `/`

#### Scenario: Cached per page

- **WHEN** `/?page=1` and `/?page=2` of a paged front page are requested in turn
- **THEN** each response MUST carry its own canonical, and the second request of each MUST be a cache hit

### Requirement: A vaguely named front page is titled by the site

When the owned front page's title main part is its Title fact alone (by default or linked) and its name is empty, a site name (the Site name, Drupal's, an alternate one) or a vague word in its language, its title MUST be the Site name, then the separator and Drupal's slogan when set. Without a social title, `og:title` MUST never be that name: it is that title, else its own title's main part, else the site's title when that is vague too. A composed main part or a real name keeps the usual title.

#### Scenario: A front page named Home

- **WHEN** the English front page is named "Home", the site is named "Humanify Studio" and Drupal has no slogan
- **THEN** its title and its `og:title` MUST both be "Humanify Studio"

#### Scenario: A slogan

- **WHEN** the same front page's site has the slogan "Human expertise for AI-made work"
- **THEN** its title and `og:title` MUST be "Humanify Studio | Human expertise for AI-made work"

#### Scenario: A real name

- **WHEN** the front page is named "Industrial pumps for breweries"
- **THEN** its title MUST be "Industrial pumps for breweries | Humanify Studio"

#### Scenario: A search title of its own

- **WHEN** the front page named "Home" has the search title "Studio for AI review", and then "Humanify Studio", and no social title
- **THEN** its `og:title` MUST be "Studio for AI review", and then "Humanify Studio | Human expertise for AI-made work"

#### Scenario: A node home page linked to its title

- **WHEN** the front page is the event "Home", whose template links the title's main part to the Title fact
- **THEN** its title MUST be "Humanify Studio", as with no title of its own

#### Scenario: A node home page with a composed title

- **WHEN** the front page is the event "Home", whose template's main part is its Title followed by the text " in Helsinki"
- **THEN** its title MUST be "Home in Helsinki | Humanify Studio", and "Say what the site offers" MUST still judge that resolved text

### Requirement: A vaguely named front page shares the site card

When the image chain of a front page titled by the site ends at a card, the card MUST be the site card (share-images), not a card of the page's name.

#### Scenario: Shared in a chat app

- **WHEN** the front page named "Home" has no image and is shared in a chat app on a site with a logo
- **THEN** the preview MUST show a 1200 × 630 image with the logo and "Humanify Studio", and no "Home"

#### Scenario: Sampled in Site › Sharing

- **WHEN** the site stores "Use this image" and an administrator picks "Make one from the title" in Site › Sharing, not yet saved
- **THEN** the Home page sample MUST show the site card the front page will share once saved, not a card of its title

### Requirement: A linked identity invalidates heads only when it changes

When an identity value follows a component on the front page, in a page
region or in a page variant, heads MUST depend on the identity's value, not
on that page, region or variant: a save of any of them, or of the content
template a node front page renders with, or a switch of the default theme or
the default page variant, MUST invalidate the identity's value only when it
changed.

#### Scenario: A front page edit that does not touch the footer

- **WHEN** an editor publishes a new hero text on the front page
- **THEN** the cached head of `/pricing` MUST still be served from cache

#### Scenario: A footer profile changes

- **WHEN** an editor changes a profile link in the footer and publishes the front page
- **THEN** the cached head of `/pricing` MUST be invalidated and carry the new link

#### Scenario: A footer in the page's chrome

- **WHEN** the footer is in a page region or variant and a save of it changes no followed link
- **THEN** the identity's value MUST NOT be invalidated; when a save changes a followed link, it MUST be, and heads MUST carry the new link

#### Scenario: A footer in a node front page's template

- **WHEN** the front page is a node whose content template holds the footer, and a save of the template changes a followed link
- **THEN** the identity's value MUST be invalidated and heads MUST carry the new link; a save that changes none MUST NOT invalidate it

#### Scenario: Another theme

- **WHEN** the default theme switches to one whose page regions hold another footer
- **THEN** the identity's value MUST be invalidated without any region or variant save, and heads MUST carry that footer's link

### Requirement: The front page falls back to the site's description

When the owned front page in the site's default language has no description of its own, its description MUST be the identity description, cut like any derived description. A description of its own is one typed for it, or a node's summary or field named for a description; one cut from the page's text is not, and MUST NOT win. The slogan MUST NOT be used as a description, and no other page nor translation MUST get the identity description.

#### Scenario: An identity description

- **WHEN** the front page has no description and the identity description is "Human expertise that amplifies what your AI agents can do."
- **THEN** its meta description and `og:description` MUST be that sentence, and the About page's MUST NOT

#### Scenario: A long identity description

- **WHEN** the identity description is two sentences of more than 160 characters together
- **THEN** the front page's meta description MUST be its first sentence

#### Scenario: A translated front page

- **WHEN** the French translation of the front page has no description of its own and the identity has a description
- **THEN** the French front page MUST have no meta description, and its site card no line from the identity description

#### Scenario: A node front page with a body

- **WHEN** the front page is an article with a body and no summary, and the identity has a description
- **THEN** its description MUST be the identity description, and another article MUST keep the cut of its own body

#### Scenario: Only a slogan

- **WHEN** the front page has no description, the identity has none, and Drupal has a slogan
- **THEN** the front page's description MUST NOT be the slogan; a front page without text of its own MUST have no meta description

### Requirement: The status report says when page heads could not be built

While the head of an owned page has failed to build, coupled or headless,
the status report MUST show the error "SEO for pages". Its value MUST count
the distinct pages that failed, up to 100. Its description MUST say since
when, which page failed last and when, that those pages are served without
the module's tags and are not cached, and where the error is logged.

#### Scenario: A page fails

- **WHEN** the head of the Canvas page "Pricing" fails to build once
- **THEN** the status report MUST show the error "SEO for pages" with the value "Missing on 1 page"
- **AND** its description MUST name "Pricing" and say that the error is logged under `canvas_metatag`
- **AND** it MUST NOT contain the error's own message

#### Scenario: A failure before the page is known

- **WHEN** a content API response fails before the module knows which page it is for
- **THEN** the description MUST name the requested page's path, such as `/pricing`, instead of a title, and not the content API's own path

#### Scenario: A second page fails

- **WHEN** the head of "About" then fails too
- **THEN** the value MUST be "Missing on 2 pages", and the description MUST name "About" as the latest

#### Scenario: Many pages fail

- **WHEN** the heads of 100 different pages have failed
- **THEN** the value MUST be "Missing on 100 or more pages"

#### Scenario: Nothing failed

- **WHEN** every owned head has built since the last cache rebuild
- **THEN** the status report MUST NOT show the row

#### Scenario: A headless failure

- **WHEN** the head of an owned page fails to build for a content API response
- **THEN** it MUST count in the same row

### Requirement: The head failure report clears itself

A cache rebuild MUST clear the "SEO for pages" row, and the row MUST clear 7
days after the last failure. A head that builds again MUST NOT clear it.
Recording a failure MUST write storage at most once a minute, plus once for
each page not yet counted.

#### Scenario: A cache rebuild

- **WHEN** caches are rebuilt
- **THEN** the row MUST be gone

#### Scenario: A page that still fails after a cache rebuild

- **WHEN** caches are rebuilt and "Pricing", whose head still fails, is visited again
- **THEN** the row MUST be back with the value "Missing on 1 page"

#### Scenario: A week without a failure

- **WHEN** 7 days pass after the last recorded failure
- **THEN** the status report MUST NOT show the row

#### Scenario: The same page again within a minute

- **WHEN** "Pricing" fails again 20 seconds after its failure was recorded
- **THEN** nothing MUST be written to storage

### Requirement: The Metatag module is the fallback where the head fails

When the module cannot build the head of the owned entity a Canvas page or
node page shows, the Metatag module MUST stay the fallback on that page,
though the entity is owned. On owned pages whose head builds, it MUST stay
silent. Which of the two applies MUST NOT depend on the order in which
modules' hooks run.

#### Scenario: A page whose head fails

- **WHEN** Metatag's global defaults set a description, the head of the Canvas page "Pricing" fails to build, and the head of "About" builds
- **THEN** the HTML of "Pricing" MUST carry Metatag's description
- **AND** the HTML of "About" MUST carry none of Metatag's tags

#### Scenario: The failing page recovers

- **WHEN** Metatag's global defaults set a description, the head of "Pricing" failed, and the cause is then removed without clearing any cache
- **THEN** the next request for "Pricing" MUST carry the module's head and none of Metatag's tags
