# structured-data

## Purpose

Describe every owned page to search engines as one JSON-LD `@graph`: who runs
the site, the website, the page and, for richer kinds of page, its main
subject. Keep node identities stable, ship a main node only when it is
complete, let editors add their own nodes without replacing the module's,
and make sure no text can escape the script element. Alongside the graph,
report to the dialog what was left out, dropped or withheld and where each
value came from, so that every verdict can be explained.

## Requirements

### Requirement: One graph per page

Each owned page MUST carry exactly one JSON-LD script holding one object with
exactly the keys `@context` (`https://schema.org`) and `@graph`. No node in
`@graph` MUST carry its own `@context`. Every node MUST have a `@type`, every
`@id` MUST be absolute, and no two nodes in `@graph` MUST share an `@id`.
Members of the module's own nodes that have no value MUST be left out.

#### Scenario: A page with no settings

- **WHEN** a page has no structured data settings
- **THEN** `@graph` MUST hold the identity, the website and a `WebPage` node, plus the logo and the page image when they resolve

### Requirement: Node identities are fixed

The module's nodes MUST use these `@id`s, where `{home}` is the public base
followed by `/` and `{url}` is the entity's own public URL: the identity
`{home}#identity`, the logo `{home}#logo`, the website `{home}#website`, the page
`{url}#webpage`, the page image `{url}#primaryimage`, the main node
`{url}#primary`, the breadcrumb `{url}#breadcrumb`. `{url}` MUST NOT follow a
canonical override. Custom nodes MUST NOT take a module id (see "The module's
ids are reserved").

#### Scenario: A canonical override

- **WHEN** a page at `/love` sets the canonical `/plans?ref=1`
- **THEN** the page node's `@id` MUST be on `/love`, not on `/plans`

#### Scenario: The front page

- **WHEN** the page is the site's front page
- **THEN** its page node's `@id` MUST be `{home}#webpage`

#### Scenario: A custom breadcrumb id

- **WHEN** an editor saves a custom node with the `@id` `#breadcrumb`
- **THEN** it MUST be refused; and a custom node that reaches the graph with that id without being renamed MUST be dropped and reported

#### Scenario: A custom breadcrumb id stored before

- **WHEN** a custom node stored before this release has the `@id` `#breadcrumb`
- **THEN** it MUST keep its output under the `@id` `#breadcrumb-2`, with the references to it

### Requirement: The site nodes describe the identity

The identity node MUST be an `Organization`, a `Person` or the chosen local
business type, with its name (else Drupal's Site name), the home address,
the profiles as `sameAs` and its description; an organization MUST also
carry its contact details. A logo visitors can see MUST be an `ImageObject`
node, the identity's `logo`. The `WebSite` node MUST carry the site name
(else the identity name), the home address, the page language and the
identity as `publisher`. Both MUST be on every owned page.

#### Scenario: An organization's contact details

- **WHEN** the identity is an organization with an email, a telephone, a legal name and an address with a street or a city, and a country
- **THEN** the identity node MUST carry `email`, `telephone`, `legalName` and a `PostalAddress`; a local business also its opening hours

#### Scenario: A logo for anonymous visitors

- **WHEN** the site logo resolves for anonymous visitors and the identity is an organization
- **THEN** an `ImageObject` node MUST be added and referenced as the identity's `logo`

#### Scenario: A person runs the site

- **WHEN** the identity is a person with a logo
- **THEN** the identity node MUST be a `Person` whose `image` references `{home}#logo`

#### Scenario: A person carries no contact details

- **WHEN** the identity is a person and an email, a telephone, a legal name and an address are stored
- **THEN** the identity node MUST carry none of them

#### Scenario: A logo visitors cannot see

- **WHEN** the logo media is unpublished
- **THEN** the graph MUST have no logo node, and the identity MUST have no `logo`

#### Scenario: A local business

- **WHEN** the identity is a Store with an address in Helsinki and opening hours Monday to Friday 9 to 17
- **THEN** the identity node's `@type` MUST be `Store` with a `PostalAddress` and an `openingHoursSpecification` for those days

#### Scenario: A site name apart from the organization's

- **WHEN** the identity is "Humanify Example Ventures Inc." and the site name is "Humanify Studio"
- **THEN** the `WebSite` node's `name` MUST be "Humanify Studio" and the identity's "Humanify Example Ventures Inc."

### Requirement: The page node describes the page

The page node MUST have the type's page type (`WebPage` by default), the entity's URL, its label as `name`, the head's description, the language (none when language-neutral), `isPartOf` the website, and the First published and Last updated facts. `primaryImageOfPage` MUST only be the page's own image, as the original file at its upright size with its alt text as `caption`; never the site's image or a made image. `mainEntity` MUST reference the main node only when it is in the graph.

#### Scenario: An about page

- **WHEN** the type is About page
- **THEN** the page node's `@type` MUST be `AboutPage`, and there MUST be no main node

#### Scenario: A translation

- **WHEN** a French translation is resolved
- **THEN** the page node's `inLanguage` MUST be `fr`

#### Scenario: A page that shares a card

- **WHEN** a page without an image shares a card made from its title
- **THEN** its page node MUST have no `primaryImageOfPage`

#### Scenario: A page that shares the site's image

- **WHEN** a page without an image shares the site's chosen image
- **THEN** its page node MUST have no `primaryImageOfPage`

#### Scenario: A phone photo

- **WHEN** a page's image is a 3000 × 4000 portrait stored sideways with an EXIF orientation of 6
- **THEN** `primaryImageOfPage` MUST be the original file with width 3000 and height 4000

### Requirement: Page types come from one registry

The types MUST be the registry's: Web page, About page, Contact page,
Collection page, Article, Blog post, News article, Event, Product, Service,
Profile, Job posting, Place, Recipe and Course. An absent or
unknown type MUST be a plain Web page, and the report MUST name it. Blog post
and News article MUST have Article's properties with their own main type. A
property key MUST be one the type has; values without a type of their own
belong to the inherited type.

#### Scenario: An unknown type

- **WHEN** the stored type is `Movie`
- **THEN** the graph MUST be that of a Web page, with no main node
- **AND** the report MUST carry `unknown_type: "Movie"`

#### Scenario: A blog post

- **WHEN** the type is Blog post
- **THEN** the main node's `@type` MUST be `BlogPosting` and the page node's `WebPage`

#### Scenario: A property of another type

- **WHEN** a page of the type Article saves the detail `offers_price`
- **THEN** the system MUST refuse it with "This setting is not available here."

#### Scenario: A service

- **WHEN** the type is Service with a name and a price
- **THEN** the main node MUST be a `Service` whose `provider` references the identity and whose `offers` is one `Offer`

#### Scenario: A recipe

- **WHEN** a node of a type described as Recipe has a name and an image
- **THEN** the main node MUST be a `Recipe` at `{url}#primary`

### Requirement: Property values are checked against their kind

A typed value MUST pass its property's kind, options and pattern: text is any
text; a url is an absolute http(s) URL with a host and no credentials; a date
is a real `YYYY-MM-DD`, optionally with a time and an offset or `Z`; a number
is digits with an optional decimal part; an enum is one of the options; a
currency is a code of the ISO 4217 list the module ships. An image MUST be a
chosen media item, the Image fact or a linked image field. A typed value that
fails MUST be refused when saved.

#### Scenario: Dates and numbers

- **WHEN** a value is `2026-02-30`, `2026-07-01 18:00`, `49,90` or `-1`
- **THEN** it MUST fail its kind

#### Scenario: A currency in lower case

- **WHEN** an editor saves the currency `eur`
- **THEN** the save MUST be refused with a message asking for a currency code from the list

#### Scenario: Defaults are facts

- **WHEN** a node of a type whose structured data type is Article sets none of the Article details
- **THEN** its Article node's headline, image, dates and author name MUST come from its Title, Image, First published, Last updated and Author facts

### Requirement: A value that fails its kind is dropped and reported

A linked value that fails its kind, or a stored value that no longer passes,
MUST be left out and reported as dropped with the value it gave, never as
missing; when its property is required, the main node is withheld for it. A
three-letter currency code stored before the list (such as "RMB") MUST be
kept when read, so that it is reported as dropped instead of lost without a
word.

#### Scenario: A linked currency "Euro (€)"

- **WHEN** a template links a product's currency to a field whose value for this node is "Euro (€)"
- **THEN** the offer MUST have no `priceCurrency`, the report MUST list the currency as dropped with the value "Euro (€)", never as missing, and the product MUST still ship

#### Scenario: A required value that does not fit

- **WHEN** a template links a product's price to a field whose value for this node is "€89"
- **THEN** the main node MUST be withheld, with `offers_price` dropped and not missing

#### Scenario: A code stored before the list

- **WHEN** a page stored the currency "RMB" before currencies came from the list
- **THEN** reading the page MUST keep "RMB", and the graph MUST report it as dropped with that value

#### Scenario: A field that is not an address

- **WHEN** a template links the author page to a field whose value is not an address
- **THEN** the author page MUST be left out

### Requirement: Values are emitted in schema.org form

Text MUST be plain, cut at 2000 characters (a job description at 20,000).
An enum MUST be emitted as its property declares: `https://schema.org/<Value>`
(the default), the bare code, or the node's `@type`. A date-time without an
offset MUST get the site timezone's offset that day, with seconds; other dates
MUST stay as stored. An image MUST be an `ImageObject` with its URL, with
width and height only when known. A group MUST be a nested node typed by the
registry. Every `@id` MUST be absolute.

#### Scenario: A local start time

- **WHEN** an event starts at `2026-07-01T18:00:00` and the site timezone is America/New_York
- **THEN** `startDate` MUST be `2026-07-01T18:00:00-04:00`

#### Scenario: A venue address

- **WHEN** an event sets a venue name, a street address and a country
- **THEN** `location` MUST be a `Place` with that name and an `address` that is a `PostalAddress`

#### Scenario: Codes, addresses and types

- **WHEN** a job is full-time and fully remote, and a place's kind is Restaurant
- **THEN** `employmentType` MUST be `FULL_TIME`, `jobLocationType` MUST be `TELECOMMUTE`, and the place's `@type` MUST be `Restaurant`
- **AND** an event's `eventStatus` MUST still be `https://schema.org/EventScheduled`

#### Scenario: A summary left at its default

- **WHEN** an article's summary is not set
- **THEN** its `description` MUST be the head's description, not the raw text it was cut from

#### Scenario: An image without dimensions

- **WHEN** an image has no stored width or height
- **THEN** its nodes MUST carry no `width` or `height`

### Requirement: The main node ships only when complete

A type with a main type MUST add a main node with `mainEntityOfPage` pointing at
the page node, its fixed references (an article's `publisher` is the
identity), and every property that resolves from the stored value or the
default. When a required property does not resolve, the main node MUST be
withheld. The module MUST report whether it was withheld, which required
properties caused it, and every value it dropped because it failed its kind,
for the dialog.

#### Scenario: An event without a start date

- **WHEN** an event's start date field is empty
- **THEN** the graph MUST have no Event node
- **AND** the report MUST say the main node was withheld because `startDate` is missing

#### Scenario: An article without an image

- **WHEN** an article has no image and no modified date
- **THEN** the Article node MUST ship without them

#### Scenario: A dropped value

- **WHEN** a template links the currency to a field whose value for this node is "€"
- **THEN** the offer MUST have no `priceCurrency` and the report MUST list the currency as dropped with the value "€"

### Requirement: Custom JSON-LD is validated when saved

Custom JSON-LD MUST be refused when it is not valid JSON, is not one object
or a list of up to 10 objects each with a `@type`, nests deeper than 8
levels, contains `null` or a number that can't be output, has a key other
than `@type`, `@id` and `@context` starting with `@`, or has an `@id` that
is neither an absolute http(s) URL nor a `#name`. It MUST be checked again
when read; a stored item it refuses MUST be left out of the output and the
others kept.

#### Scenario: An empty list

- **WHEN** the custom JSON-LD is `[]`
- **THEN** nothing MUST be stored

### Requirement: Custom JSON-LD never carries a script address

A string in custom JSON-LD, an `@type` too, MUST be refused when it starts
with a script scheme, or with a data or file scheme followed by more text.
Tabs and line breaks before the colon MUST NOT hide a scheme.

#### Scenario: A script address

- **WHEN** an editor saves custom JSON-LD with `"sameAs": ["javascript:alert(5)"]`
- **THEN** the save MUST be refused with "sameAs: text can't start with “javascript:”."
- **AND** the same MUST hold for `vbscript:`, `data:text/html,x` and `file:///etc`

#### Scenario: A scheme split by a tab

- **WHEN** a value is `"java\tscript:alert(1)"` or an `@type` is `"javascript:alert(1)"`
- **THEN** the save MUST be refused with the scheme named

#### Scenario: A scheme mentioned in text

- **WHEN** a name is "Learn javascript: the basics" and a description is "Data: collected in 2026"
- **THEN** the custom JSON-LD MUST be accepted

### Requirement: Custom nodes can point at the module's nodes, never replace them

Custom nodes MUST be appended after the module's nodes. A `#name` `@id` MUST
be put on the entity's own URL, except the short ids of the site's own
items. A name inside a string MUST NOT be filled, and its braces MUST be
kept, except in whole-value field and media names. A nested object with one
of the module's `@id`s MUST become a bare reference, or be removed when that
node is not in the graph. Text that is not a usable node MUST add nothing.

#### Scenario: A search action

- **WHEN** a custom node has the `@id` `#search` and the target `https://www.example.com/search?q={search_term_string}`
- **THEN** its `@id` MUST be on the page's URL, and the target MUST be kept as written

#### Scenario: Taking over the identity

- **WHEN** a custom node uses the `@id` `{home}#identity`
- **THEN** the save MUST be refused, and the module's identity MUST be unchanged

#### Scenario: Pointing at a withheld node

- **WHEN** a custom node references `#primary` and the main node is withheld
- **THEN** the reference MUST be removed

#### Scenario: A field name in custom JSON-LD

- **WHEN** a template's custom JSON-LD has the name `By {field.field_byline}`
- **THEN** the name MUST be emitted as the text `By {field.field_byline}`

#### Scenario: The fixed names

- **WHEN** a custom node's strings use `{title}`, `{description}`, `{site}`, `{sep}`, `{url}`, `{author}`, `{published}`, `{modified}` and `{image}`
- **THEN** each MUST be emitted as written, braces included, and none MUST be filled with the page's value

### Requirement: Stored custom nodes never take the module's ids

When read, a top-level custom item with one of the module's ids, or a second
item with an id already used, MUST be left out, behind the save's refusal
and the update's rename. An id the module took later (`#breadcrumb`) is the
exception: the item was output before, so it MUST NOT be left out; it MUST
be read as `#breadcrumb-2`, with the references that reached it, and output
as before.

#### Scenario: A stored item that takes the identity's id

- **WHEN** a value stored before ids were reserved holds a top-level item with the `@id` `#identity`, and two items with the `@id` `#x`
- **THEN** the item MUST be left out, the module's identity MUST be unchanged, and only the first `#x` MUST be output

#### Scenario: A stored item that takes the breadcrumb's id

- **WHEN** a value stored before the breadcrumb trail was described holds a top-level item with the `@id` `#breadcrumb`, and another item whose `subjectOf` points at it
- **THEN** the item MUST be output as `#breadcrumb-2`, the reference MUST point at `#breadcrumb-2`, and the page's own trail, if it has one, MUST keep `#breadcrumb`

### Requirement: No text can leave the script element

The coupled script MUST be encoded with `<`, `>`, `&`, `'` and `"` as JSON
escapes, and with U+2028 and U+2029 escaped, so that no text can end the
script element or open a comment in it. It MUST be the only markup the module
declares safe. The module's own texts MUST be normalized as plain text,
except a job description; custom text MUST be kept as typed.

#### Scenario: A hostile title

- **WHEN** a page title, the site name and a custom node contain `</script><script>alert(1)</script> <!-- -->`
- **THEN** the HTML MUST contain exactly one script element, which MUST decode to the graph
- **AND** the body MUST be unchanged

### Requirement: A job description keeps only basic markup

A job description MUST keep only `p`, `ul`, `ol`, `li`, `br`, `strong`, `em`
and `a` with its own `href` attribute when that is an absolute http(s)
address, a `mailto:` address with a recipient or a `tel:` number. Any other
link, a site path included, MUST be unwrapped to its words. A `<` that starts
no tag MUST stay text. Script, style and template elements MUST be removed
with their content, also when a comment splits their tag. A description with
no words MUST be left out.

#### Scenario: A hostile job description

- **WHEN** a job's linked description holds `<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">apply</a><ul><li>Design</li></ul>`
- **THEN** its `description` MUST be `<p>Hi</p>apply<ul><li>Design</li></ul>`
- **AND** the HTML MUST contain exactly one JSON-LD script element, which MUST decode to the graph

#### Scenario: Apply by email or phone

- **WHEN** a job's linked description holds `<p>Write to <a href="mailto:jobs@example.com">jobs@example.com</a> or <a href="tel:+358401234567">call us</a>.</p>`
- **THEN** its `description` MUST keep both links with their addresses as written

#### Scenario: Links with no safe address

- **WHEN** a job's linked description holds `<a href="/careers">our careers page</a>`, `<a href="//example.org/x">x</a>`, `<a href="#pay">pay</a>`, `<a href="careers">careers</a>` and `<a name="top">top</a>`
- **THEN** its `description` MUST hold the words "our careers page", "x", "pay", "careers" and "top" as text, with no `a` element around them
- **AND** `<a href="mailto:?subject=x@y">x</a>` and `<a href="tel:call-us">call us</a>` MUST give the words "x" and "call us" as text

#### Scenario: A tag forged from pieces

- **WHEN** a job's linked description holds `<<span>a href="javascript:alert(1)">click</a>`
- **THEN** its `description` MUST be `&lt;a href="javascript:alert(1)">click`, with no `a` element

#### Scenario: A description with no words

- **WHEN** a job's linked description holds `<p><a href="/careers"> </a></p>`
- **THEN** the job MUST have no `description`

### Requirement: A price says how it is billed

A product's or service's price MAY be billed once, every month or every year.
A price billed every month or year MUST be emitted both as the offer's
`price` and as a `priceSpecification` of type `UnitPriceSpecification` with
the price, the currency, the billing duration and its unit code. A price
billed once, or with no billing set, MUST carry no price specification.

#### Scenario: A monthly membership

- **WHEN** a service costs 2500 EUR billed every month
- **THEN** its offer MUST carry `price` "2500", `priceCurrency` "EUR" and a `priceSpecification` with `billingDuration` "P1M" and `unitCode` "MON"

#### Scenario: A one-time price

- **WHEN** a product costs 89 EUR with no billing set
- **THEN** its offer MUST carry no `priceSpecification`

### Requirement: The site is the seller only when people buy here

A product MAY say whether people buy it on this page from the site. Only when
it says yes MUST the offer's `seller` reference the identity. Otherwise the
offer MUST have no seller. The answer itself MUST NOT appear in the graph.

#### Scenario: Bought here

- **WHEN** a product's "Bought on this page" is yes
- **THEN** its offer's `seller` MUST be `{"@id": "{home}#identity"}`

#### Scenario: A review page

- **WHEN** a product's "Bought on this page" is no or unset
- **THEN** its offer MUST have no `seller`

### Requirement: Prices default to the site currency

A price's currency MUST default to the site currency when the target sets a
price and no currency; it MUST NOT fill an offer that has no price. A currency
MUST be a code from the ISO 4217 list.

#### Scenario: No currency on the page

- **WHEN** the site currency is EUR and a product sets a price but no currency
- **THEN** its offer's `priceCurrency` MUST be "EUR"

#### Scenario: No site currency

- **WHEN** neither the site nor the product sets a currency
- **THEN** the offer MUST have no `priceCurrency`, and the merchant listing MUST need one

#### Scenario: A service without a price

- **WHEN** the site currency is EUR and a service sets no price
- **THEN** its node MUST have no `offers`

### Requirement: A hand-added item can be left out until it is on the page

A page or template MAY list hand-added items to leave out, by their `@id`. A
listed item MUST NOT be emitted; the rest of the custom JSON-LD MUST be
emitted as before. The stored custom JSON-LD MUST be unchanged, except that
an item without an `@id` MUST first be given one.

#### Scenario: Leaving out a question nobody can see

- **WHEN** the editor leaves out the hand-added `#faq` item
- **THEN** the graph MUST have no `#faq` node, and the custom JSON-LD MUST still hold it

#### Scenario: Leaving out an item without an id

- **WHEN** the editor leaves out a hand-added `FAQPage` that has no `@id`
- **THEN** the item MUST be given the `@id` `#faqpage`, that id MUST be listed, and the bar MUST say "Gave the item the id #faqpage so it can be left out."

### Requirement: A type is offered only where every property has a way in

The registry MUST say on which scopes (Canvas page, template) a type or
property is not offered, with a reason. A property MUST NOT be offered on a
scope where only custom JSON-LD could fill it, and no property a type's
search feature requires MAY be withheld from a scope where the type is
offered. A value for a type or property not offered on that scope MUST be
refused.

#### Scenario: Ingredients on a Canvas page

- **WHEN** a Canvas page described as a recipe saves `recipeIngredient`
- **THEN** the save MUST be refused with "This comes from a field or a component."

#### Scenario: A job posting on a Canvas page

- **WHEN** an editor lists the kinds for a Canvas page
- **THEN** Job posting MUST NOT be among them, and every template kind list MUST include it

### Requirement: Lists keep every item in order

A list property MUST emit every item of its source in field order, without
empty items, up to its maximum. Duplicates MUST be removed only from lists
of references, addresses, images, codes and profile links; text lists keep
repeats. A typed value MUST be several codes on a code list, one value on a
url, image or reference list, and is refused on a text list.

#### Scenario: Salt twice

- **WHEN** a recipe's Ingredients field holds "1 tsp salt", "200 g flour" and "1 tsp salt"
- **THEN** `recipeIngredient` MUST hold all three, in that order

#### Scenario: Three writers

- **WHEN** an article's author links to a Writers field with Ada, Bo and Ada
- **THEN** `author` MUST hold two entries, Ada then Bo

#### Scenario: Typed ingredients

- **WHEN** a template types `recipeIngredient` as text
- **THEN** the save MUST be refused with "This comes from a field or a component."

### Requirement: A group is one nested node or nothing

A group MUST be emitted only when its required parts resolve; otherwise it
MUST be left out and the report MUST name it as incomplete with the missing
parts. A required group nothing was set for MUST withhold the main node; one
that has values but is incomplete MUST NOT (decision 8). A group MUST
NOT sit inside a list item; only a group's reference may be a list, each
target with its own parts. A suggested value, such as the site's default
country, MUST never be emitted unless it was chosen.

#### Scenario: An address without a country

- **WHEN** an event's venue has a name, a street and a city but no country, and the publisher is in Finland
- **THEN** `location` MUST carry no `address`, and the report MUST list `location_address` as incomplete, missing `addressCountry`

#### Scenario: An event with only a street

- **WHEN** an event has a start date and a venue street, with no venue name and no country, as events could before groups
- **THEN** the Event node MUST stay in the graph without `location`, and the report MUST list `location_address` as incomplete, missing `addressCountry`

#### Scenario: No venue at all

- **WHEN** an event has a start date and no venue
- **THEN** the graph MUST have no Event node and the report MUST say the venue is missing

### Requirement: A venue needs its name or address, someone else a name

A venue MUST be complete with its name or its address; the name is what a
feature recommends, not what the venue needs. Someone else (an organizer,
an employer) MUST be complete with their name.

#### Scenario: Someone else with only a website

- **WHEN** an event page's organizer has a website and no name
- **THEN** the graph MUST have no `organizer`, and the report MUST list `organizer` as incomplete, missing `organizer_name`

### Requirement: References point at the thing, or name it

A reference MUST be `{"@id": "{home}#identity"}` for the publisher. A page
visitors may see, described as an accepted kind (a subtype counts as its
ancestors), MUST be its main node `@id` with its type, name, URL and any
inline address. A page described otherwise MUST give only its name, and a
group (a list group too, for its one target) keeps its other parts beside
it. A page visitors may not see, in its language, MUST be left out, never
named. The target's cache tags MUST join the head.

#### Scenario: A restaurant as a venue

- **WHEN** an event's venue links to a published page described as a Restaurant with an address
- **THEN** `location` MUST be `{"@id": "‹page›#primary", "@type": "Restaurant", "name": …, "url": "‹page›", "address": {…}}`

#### Scenario: An unpublished profile

- **WHEN** a performer's profile page is unpublished
- **THEN** that performer MUST be left out, its name nowhere in the graph, and the report MUST list `performer` under `dropped_items` with the reason `hidden`

#### Scenario: A page described as something else

- **WHEN** a venue links to a published page described as an article, and the venue's street, city and country are linked to the event's own fields
- **THEN** `location` MUST be a `Place` with that page's name and the linked address, and the report MUST list it under `refs_inline` with `kind`

#### Scenario: An unpublished translation

- **WHEN** a French event page's venue is a published page whose French translation is unpublished
- **THEN** the French head MUST name neither that translation's title nor its address

#### Scenario: Someone else, with a website

- **WHEN** an organizer is someone else, named "Example Hall Ltd" with the website https://hall.example.org/
- **THEN** `organizer` MUST be `{"@type": "Organization", "name": "Example Hall Ltd", "url": "https://hall.example.org/"}`

#### Scenario: A workplace page described as something else

- **WHEN** a job's workplace links to a published page described as an article, and the workplace's street, city and country are linked to the job's own fields
- **THEN** `jobLocation` MUST be a `Place` with that page's name and the linked address, and the report MUST list it under `refs_inline` with `kind`

#### Scenario: Two workplaces

- **WHEN** a job's workplaces link to two office pages in one city, one without a postal code
- **THEN** `jobLocation` MUST hold two places, each with its own page's address

### Requirement: A page described later rebuilds the heads that name it

A reference target that no template describes yet MUST join the head with
its type's template, or with the template list when its type has none, so
that describing it later rebuilds every head that names it.

#### Scenario: Venues described after the events

- **WHEN** an event names a venue page whose type has no template, and a template is then made for venues
- **THEN** the event's head MUST be rebuilt with the venue's `@id`, type and address

### Requirement: Where a job's work is is one answer

A job posting MUST ask where the work is: on site, fully remote, or on site
or remote. Remote work, also when it may be on site, MUST be emitted as
`jobLocationType` `TELECOMMUTE`; on site MUST add nothing of its own. The
workplace MUST count only for on site and on site or remote work, and the
countries people can apply from only for remote work. A verdict that needs
where the work is MUST name the workplace's address once the answer is on
site.

#### Scenario: On site or remote

- **WHEN** a job's work is on site or remote, with a workplace page in Tampere
- **THEN** the JobPosting MUST carry `jobLocationType` `TELECOMMUTE` and that workplace

#### Scenario: On site, nowhere yet

- **WHEN** a job's work is on site and no workplace is set
- **THEN** "Job posting" MUST ask for a workplace address, not for where the work is

### Requirement: What each page has of its own is linked on a template

A closing date, performers, a venue page and a workplace page MUST NOT be
typed once for every page of a template: there they MUST be linked to a
field. A closing date MAY be typed on a Canvas page. Performers are offered
on templates only. A venue or workplace page is picked on a Canvas page only
through the page picker (`link-groups-and-pick-pages`); until then the
group is filled by its own parts there, and a page pick is refused at save.

#### Scenario: A closing date for every job

- **WHEN** a template's closing date is saved as typed text
- **THEN** it MUST be refused with "This comes from a field or a component."

### Requirement: A country is a code

A country MUST be emitted as its ISO 3166-1 code; a linked field that gives
the code in lower case MUST give it in upper case. A country typed before
countries were codes MUST be kept when read, so that the report lists it as
a value that does not fit instead of losing it.

#### Scenario: A country stored as a name

- **WHEN** an event's venue has the country "Finland" stored as text
- **THEN** the stored value MUST stay, `location` MUST carry no address, and the report MUST list the country as dropped

### Requirement: Durations and opening hours are emitted in their standard forms

A duration MUST be stored as a whole number in its unit and emitted as ISO
8601. Prep and cook time MUST be emitted together or not at all. Opening
hours MUST be stored as one validated week, and weekly days with the same
times MUST share one specification. A dated entry MUST NOT merge with a
weekly one and MUST carry no days unless given. Open all day MUST be
`00:00`–`23:59`; a dated closure `00:00`–`00:00`.

#### Scenario: Ninety minutes

- **WHEN** a recipe's prep time is 90 minutes and its cook time 30
- **THEN** `prepTime` MUST be `PT1H30M` and `cookTime` `PT30M`

#### Scenario: Prep without cook

- **WHEN** a recipe has a prep time and no cook time
- **THEN** neither MUST be emitted

#### Scenario: A week with a holiday

- **WHEN** a place is open `Mo-Fr 09:00-17:00; 2026-12-24 closed`
- **THEN** it MUST have one specification for Monday to Friday and one with `validFrom` and `validThrough` 2026-12-24, `00:00`–`00:00` and no `dayOfWeek`

### Requirement: Pay, tickets and calories follow their feature's shape

Pay with one amount MUST emit `value`, and pay whose From is above its Up to
MUST be left out and reported. A ticket on presale MUST be `PreOrder`, and a
ticket not on sale yet MUST carry `validFrom` and no availability. Calories
MUST be emitted as "‹n› calories" in a `NutritionInformation`, only with the
recipe's yield.

#### Scenario: One salary

- **WHEN** a job pays From 4200 EUR a month with no To
- **THEN** `baseSalary.value` MUST be `{"@type": "QuantitativeValue", "value": 4200, "unitText": "MONTH"}`

#### Scenario: Presale

- **WHEN** an event's tickets are on presale from 2027-01-10
- **THEN** its offer's `availability` MUST be `https://schema.org/PreOrder` with that `validFrom`

### Requirement: Recipe steps are steps, or one text

Recipe instructions MUST be one `HowToStep` per item when the source has
items (a multi-value field, one long text with list items or several
paragraphs, or one plain text of several lines), and one text otherwise.
They MUST never be a single step holding the whole method.

#### Scenario: A body with a numbered list

- **WHEN** a recipe's method field holds `<ol><li>Preheat</li><li>Mix</li></ol>`
- **THEN** `recipeInstructions` MUST be two `HowToStep`s, "Preheat" then "Mix"

#### Scenario: One paragraph

- **WHEN** the method field holds one paragraph
- **THEN** `recipeInstructions` MUST be that paragraph as text

### Requirement: A list page lists public pages in order

A page described as a list of pages MUST have an `ItemList` as its page
node's `mainEntity`, with one `ListItem` per linked page in display order,
each with its position and URL, only for pages that are published and
viewable by anonymous visitors.

#### Scenario: An unpublished course

- **WHEN** a list page links four courses and one is unpublished
- **THEN** the `ItemList` MUST hold three items, positions 1 to 3

### Requirement: The report says what was left out of a node

For the dialog, the report MUST list incomplete groups with their missing
parts, dropped list items with a count and a reason, references that fell
back to a name with the reason, and references that are the publisher only
by a Canvas page's default. Delivery MUST NOT compute or read them.

#### Scenario: Private images

- **WHEN** a product's images field holds five images, two of them private files
- **THEN** `image` MUST hold three images and the report MUST list `image` as dropped twice with the reason `private`

### Requirement: Details can be added to the module's own nodes

A page or template MAY add JSON details to its main node or page node, and
the site to its identity, matched by `@id`. Added details MUST be validated
like custom JSON-LD, share its 32 KB limit, and merge into the node at any
depth. They MUST NOT change the node's `@id` or `@type`, except to add a type
to a list that keeps the type the node is output with: the kind of place
chosen for a local business, the registry's type otherwise, and the
identity's kind for the site's identity.

#### Scenario: Details inside an offer

- **WHEN** a product adds `{"sku": "OAK-DL-01", "offers": {"itemCondition": "https://schema.org/NewCondition"}}`
- **THEN** the Product node MUST carry the SKU and its offer the item condition, next to the price it already had

#### Scenario: A restaurant

- **WHEN** a local business page's kind of place is Restaurant and its added details set `"@type": ["Restaurant", "Store"]`
- **THEN** the save MUST be accepted, and `["LocalBusiness", "Store"]` MUST be refused

#### Scenario: Changing the type

- **WHEN** added details set `"@type": "Service"` on a product
- **THEN** the save MUST be refused with a message that the type can only be added to

### Requirement: The page's own values win per leaf

Where added details set a value the module emits, from a field, a fact, a
component, Search, Social or the site, the module's value MUST be kept, the
other added values MUST still merge, and the clash MUST be reported with its
path.

#### Scenario: A price from the Price field

- **WHEN** added details set `offers.price` to 79 and `offers.shippingDetails`, and the Price field holds 89
- **THEN** the offer MUST keep 89, carry the shipping details, and report a clash at `offers.price`

### Requirement: Added details can reach items of a list

For a list the module emits, added details MUST name `‹list›[*]` to merge into
every item or `‹list›[name=‹name›]` to merge into the item with that name. A
selector that matches no item MUST be reported.

#### Scenario: One plan

- **WHEN** a service with three offers adds `{"offers[name=Growth]": {"eligibleQuantity": 5}}`
- **THEN** only the Growth offer MUST carry it

#### Scenario: No such plan

- **WHEN** the selector is `offers[name=Pro]` and no offer is named Pro
- **THEN** nothing MUST merge and the report MUST name the selector

### Requirement: A hand-added item can be the page's main thing

When a page is a plain web page, the editor MAY mark one hand-added item as
what the page is mainly about. The page node MUST then reference it as
`mainEntity` and the item MUST carry `mainEntityOfPage` pointing at the page
node. With any other kind the mark MUST be ignored and reported.

#### Scenario: A recipe added by hand

- **WHEN** a web page marks its hand-added `#x-recipe` item as its main thing
- **THEN** the page node's `mainEntity` MUST be `{"@id": "‹url›#x-recipe"}`

### Requirement: Hand-added JSON-LD is stored as written

Custom JSON-LD and added details MUST be stored as sent, trimmed, without
reordering keys or changing spacing. Their 32 KB limit MUST be counted
together on the minified encoding, and the text as sent MUST NOT exceed
64 KB. A value whose decoded form can't be encoded for output MUST be
refused. A refusal MUST keep its sentence and add the item and path it is
about.

#### Scenario: Key order is kept

- **WHEN** an editor saves `{"@type": "Rating", "ratingValue": 4.5, "bestRating": 5}` with two-space indents
- **THEN** reading it back MUST give the same text, byte for byte

#### Scenario: Spaces don't count

- **WHEN** hand-added JSON-LD is 31 KB minified and 40 KB as formatted
- **THEN** it MUST be accepted

#### Scenario: A number that can't be output

- **WHEN** an editor saves `{"@type": "Rating", "ratingValue": 1e400}`
- **THEN** the save MUST be refused with "ratingValue: this number is too large to use." and the error MUST name item 0 and the path `/ratingValue`

### Requirement: A pasted context and lists of types are accepted

A top-level item MAY carry a schema.org `@context` (http or https, with or
without a trailing slash, as a string, an `@vocab` object or a list), which
MUST be accepted and left out of the output. Any other context MUST be
refused. `@type` MAY be a list of one to four strings, which MUST be output
as written.

#### Scenario: A snippet from a generator

- **WHEN** an editor saves `{"@context": "https://schema.org", "@type": "Organization", "name": "Acme Logistics"}`
- **THEN** it MUST be stored as written and the graph MUST carry the organization with no `@context` of its own

#### Scenario: Two types

- **WHEN** an item's `@type` is `["Restaurant", "Store"]`
- **THEN** it MUST be accepted and output with both types

#### Scenario: Another vocabulary

- **WHEN** an item's `@context` is `{"@vocab": "https://example.org/terms/"}`
- **THEN** the save MUST be refused with "Only “@type”, “@id” and a schema.org “@context” may start with @."

### Requirement: The module's ids are reserved

The module MUST keep one list of the ids it emits, each anchored on the home
or the page address. A top-level hand-added item MUST NOT take an id on the
list, and two top-level hand-added items MUST NOT share an id; such a save
MUST be refused with the id named. An update MUST rename such ids stored
before this rule, rewriting references to them, without changing any page's
output, and MUST leave stored text with nothing to rename exactly as it was
written.

#### Scenario: The page's own id

- **WHEN** an editor saves a hand-added item with the `@id` `#webpage`
- **THEN** the save MUST be refused with "“#webpage” is made by this page. Use Add details, or give the item another @id."

#### Scenario: The breadcrumb's id

- **WHEN** an editor saves a hand-added item with the `@id` `#breadcrumb`
- **THEN** the save MUST be refused with "“#breadcrumb” is kept for the breadcrumb trail of the page. Give the item another @id."

#### Scenario: Two items with one id

- **WHEN** two hand-added items both use the `@id` `#acme`
- **THEN** the save MUST be refused with "“#acme” is used by two items. Give the second another @id."

#### Scenario: An id stored before the rule

- **WHEN** a page stored a hand-added `Organization` with `@id` `#identity` and a review pointing at it before the update
- **THEN** after the update the item MUST be `#identity-2`, the review MUST point at `#identity-2`, and the update's output MUST list the page

#### Scenario: Text with nothing to rename

- **WHEN** the update that renames `#breadcrumb` runs over a template, a template's draft and a page draft whose hand-added JSON-LD is written compactly and has no `#breadcrumb`
- **THEN** each text MUST stay byte for byte as it was, and the update MUST say it changed 0 places

### Requirement: Short ids point at the site's own items

In hand-added JSON-LD and added details, `#identity`, `#logo`, `#website`
and `#return-policy` MUST resolve to the site's own ids on the home address
from every page. Other `#name` ids MUST resolve on the page's address, as
before. A reference to a module id whose node is not in the graph MUST be
removed and reported.

#### Scenario: The site as author, from another page

- **WHEN** a hand-added review on `/about` has `"author": {"@id": "#identity"}`
- **THEN** its author MUST be `{"@id": "{home}#identity"}`

### Requirement: Whole values fill from fields and media

A hand-added string that is exactly `{media.‹uuid›}` MUST be filled with the
media file's public address. On a template, a string that is exactly
`{field.‹name›}` or `{field.‹name›.‹name›}` MUST be filled from that field
of the item being output, as plain text, through the same field sources as
other links. A value MUST be a number only when the field stores numbers and
the name expects one.

#### Scenario: A score from a number field

- **WHEN** a Book review template's hand-added `reviewRating.ratingValue` is `"{field.field_score}"` and the review's Score is 4.5
- **THEN** that review's output MUST have `"ratingValue": 4.5`

#### Scenario: An image from the media library

- **WHEN** a hand-added `image` is `"{media.‹uuid›}"` of a published image
- **THEN** the output MUST carry the absolute public address of its file

### Requirement: Linked dates carry an offset

A date and time filled from a field MUST be output in the site's time zone
with its offset. A date-only field MUST be output as `YYYY-MM-DD`.

#### Scenario: An event start from a datetime field

- **WHEN** the site's zone is Europe/Helsinki and `startDate` is `"{field.field_starts}"` holding 10 July 2026, 06:30 UTC
- **THEN** the output MUST be `"2026-07-10T09:30:00+03:00"`

### Requirement: An empty fill leaves out only what it empties

When a filled value is empty, hidden from visitors or gone, it MUST be left
out. An object left with nothing but `@type`, `@id`, `bestRating` or
`worstRating` MUST be left out; empty list elements and empty lists MUST be
left out; a top-level item MUST be left out only when nothing but `@type`
and `@id` is left. Each MUST be reported with its path.

#### Scenario: A review without a score

- **WHEN** a Book review template's `reviewRating` holds `"{field.field_score}"` and `"bestRating": 5`, and a review has no Score
- **THEN** that review's output MUST keep the review without `reviewRating`, and the report MUST name `reviewRating.ratingValue`

#### Scenario: One of two profiles empty

- **WHEN** `sameAs` is `["{field.field_site}", "{field.field_social}"]` and the social field is empty
- **THEN** `sameAs` MUST hold only the site address

### Requirement: Structured data output stays bounded

A text value filled from a field MUST be cut at 5,000 characters at a word
boundary. When the structured data would exceed 256 KB, hand-added items and
added details MUST be left out, the module's own nodes MUST still be output,
and the report MUST say so.

#### Scenario: A long body linked to articleBody

- **WHEN** a hand-added `articleBody` is linked to a body of 40,000 characters
- **THEN** the output MUST carry at most 5,000 characters, ending at a word, and the report MUST name the value

### Requirement: The schema.org vocabulary is downloaded by the site

The module MUST NOT ship schema.org's vocabulary. A Drush command MUST
download the module's pinned release over https into the site's files,
trimmed, with its source, release, licence and attribution. The dialog MUST
read it only from the module's route, and the status report MUST name the
installed release and any newer pinned one.

#### Scenario: Not downloaded

- **WHEN** no vocabulary is installed
- **THEN** the route MUST answer 404 and the dialog's state MUST report the vocabulary as absent

#### Scenario: Downloaded

- **WHEN** an administrator runs `drush canvas-metatag:vocabulary`
- **THEN** the trimmed file MUST be in the site's files with its licence and attribution, and the dialog's state MUST report its release

### Requirement: Free-text details can be composed

On a template, a free-text detail the registry marks (a name, a headline, a
description, a street address) MAY be composed. The joined text MUST be
checked and cut as typed text of that detail is. A composition holding a field
MUST count as given by each item. A Description fact in it MUST read as a
detail linked to the Description fact alone does.

#### Scenario: A street address from two fields

- **WHEN** "Every Venue"'s Street address detail is Street, " ", Number, and a venue holds "Main street" and "1"
- **THEN** that venue's `address.streetAddress` MUST be "Main street 1"

#### Scenario: A product name from the brand and the title

- **WHEN** "Every Product"'s name detail is Brand, " ", Title
- **THEN** each product's `name` MUST be its brand and title, and a product without a brand MUST be named by its title alone, with no space before it

#### Scenario: A result that fails its detail

- **WHEN** a composed detail's result is longer than the detail allows
- **THEN** it MUST be cut as typed text of that detail is, and it MUST NOT be reported as left out

#### Scenario: Words after the description

- **WHEN** "Every Product"'s description detail is Description, " Free delivery.", and the head's description differs from the product's own Description fact
- **THEN** the detail MUST start with the head's description, as a detail linked to Description alone does

### Requirement: A referenced page's composed details are read

When a page names another page as a place, an organizer or a similar item, its
details MUST be read from that page's own values, composed ones included, with
that page's own fields and facts, in the referencing page's language.

#### Scenario: A venue's composed address on an event

- **WHEN** an event names the venue whose Street address is Street, " ", Number
- **THEN** the event's `location.address.streetAddress` MUST be "Main street 1"

#### Scenario: The venue's own title

- **WHEN** "Every Venue"'s Street address detail is Title, ", ", Street, and the event "Summer Gala" names the venue "Royal Hall" on "Main street 1"
- **THEN** the event's `location.address.streetAddress` MUST be "Royal Hall, Main street 1", never "Summer Gala, Main street 1"

### Requirement: Every page describes its place in the site

The graph of every page but the front page MUST carry a `BreadcrumbList` of
the trail Drupal's breadcrumb builder gives for the page's own address, as an
anonymous visitor gets it, in the page's language, whatever renders on the
page: each item with its position, name and absolute address on the public
base (only the last MAY have none), referenced by the page node as
`breadcrumb`. With fewer than two items, or a trail that would make the head
expire, there MUST be none.

#### Scenario: A page without one

- **WHEN** a page at `/shop/lamps/oak` places no breadcrumb component and Drupal's builder gives "Home › Shop › Lamps" (the current page is not a crumb)
- **THEN** the graph MUST have a `BreadcrumbList` at `/shop/lamps/oak#breadcrumb` with three items, each with an absolute `item` on the public base, and the page node MUST reference it as `breadcrumb`

#### Scenario: A page with a breadcrumb

- **WHEN** the same page also renders Drupal's breadcrumb block around it
- **THEN** its graph MUST have the same one `BreadcrumbList`

#### Scenario: A node through its template

- **WHEN** an article at `/shop/lamps/review` is shown through a content template that places no breadcrumb
- **THEN** its graph MUST have the trail "Home › Shop › Lamps"

#### Scenario: A trail whose last crumb has no link

- **WHEN** a breadcrumb builder gives "Home", a crumb without a link, a crumb without a name, a crumb on another site and the current page as a last crumb without a link
- **THEN** the trail MUST be "Home", the crumb on another site with its own address, and the last item with its name and no `item`

#### Scenario: A draft with a new address

- **WHEN** an editor previews an unpublished page whose draft has the alias `/shop/lamps/brass`, not saved yet
- **THEN** its trail MUST be the one that address gets: "Home › Shop › Lamps"

#### Scenario: A top-level page

- **WHEN** the builder gives a page at `/shop` a trail of only "Home"
- **THEN** the graph MUST have no `BreadcrumbList` and the page node no `breadcrumb`

#### Scenario: The front page

- **WHEN** a page at `/shop/lamps/oak` is made the front page
- **THEN** the graph MUST have no `BreadcrumbList` and the page node no `breadcrumb`

#### Scenario: A translation

- **WHEN** the French translation of a page is resolved from a request in English, also where the session decides the language before the address
- **THEN** its trail MUST have the French names and the French addresses, and the request's languages MUST be left as they were

#### Scenario: What an editor may see

- **WHEN** an editor who may see an unpublished parent page resolves a page under it
- **THEN** the trail MUST be the one an anonymous visitor gets, without that parent, and the head MUST NOT vary by user

#### Scenario: A builder that fails

- **WHEN** the breadcrumb builder throws for a page
- **THEN** the head MUST carry everything else, with no `BreadcrumbList`, and the failure MUST be logged and reported to the dialog as the breadcrumb trail's

#### Scenario: A trail that expires

- **WHEN** a contributed breadcrumb builder gives a trail with a max-age of 60 seconds
- **THEN** the graph MUST have no `BreadcrumbList`, the head MUST NOT expire, and the dialog MUST get the trail as skipped for its cacheability

#### Scenario: A parent published again

- **WHEN** a page's parent is unpublished, the page's head is built without it, and the parent is published
- **THEN** the page's cached head MUST be invalidated, and its trail rebuilt with the parent

#### Scenario: A path whose parents are no pages

- **WHEN** a page has no alias, or an alias under a prefix no page has, and another page is saved
- **THEN** the page's cached head MUST NOT be invalidated

#### Scenario: Components that cannot be read

- **WHEN** the page's component tree cannot be read at all
- **THEN** the graph MUST still carry the page's trail

### Requirement: The identity and the website carry the alternate names

The identity node and the `WebSite` node MUST carry the identity's alternate
names (site-seo), in their stored order, as `alternateName`, each node
without an alternate name equal to the name it carries itself. Both nodes,
with their alternate names, MUST be on every owned page, not only on the
front page.

#### Scenario: Alternate names

- **WHEN** the identity is named "Example Studio" with the alternate names "Example" and "ES"
- **THEN** the identity and the website MUST both carry `alternateName` `["Example", "ES"]`, in that order, on the front page and on every other owned page

#### Scenario: No alternate names

- **WHEN** the identity has no alternate names
- **THEN** neither node MUST carry `alternateName`

#### Scenario: The site's own name among the organization's other names

- **WHEN** the identity is "Humanify Example Ventures Inc." with the site name "Humanify Studio" and the alternate names "Humanify Studio" and "HS"
- **THEN** the identity MUST carry `alternateName` `["Humanify Studio", "HS"]` and the website `["HS"]`

### Requirement: The front page is about the site

When the translation is the front page (front-page), its page node MUST
reference the identity as `about`. No other page node MUST.

#### Scenario: The front page

- **WHEN** the page is the front page in English and in French
- **THEN** both translations' page nodes MUST carry `about` referencing `{home}#identity`

#### Scenario: A translation that is not the front page

- **WHEN** the front page setting misses the Finnish translation of the front page (front-page)
- **THEN** the Finnish page node MUST NOT carry `about`

#### Scenario: A page staged as the homepage

- **WHEN** a page is staged as the homepage in Canvas and not yet published
- **THEN** its published page node MUST NOT carry `about`

### Requirement: The identity's logo falls back to the theme's logo

When an organization identity has no logo, the logo node MUST use the default theme's own logo when it is not core's default and is a public file or a file inside that theme's folder, at its absolute public address. The same logo MUST sign the share images (share-images). A person's image MUST NOT be the theme's logo.

#### Scenario: A theme logo

- **WHEN** the identity has no logo and the default theme has its own logo file
- **THEN** the identity MUST reference `{home}#logo`, whose `url` is that file's absolute address

#### Scenario: Core's logo

- **WHEN** the identity has no logo and the theme uses core's default logo
- **THEN** the graph MUST have no logo node

#### Scenario: A person and a theme logo

- **WHEN** the identity is a person without a logo and the default theme has its own logo file
- **THEN** the graph MUST have no logo node and the person no `image`

### Requirement: Drupal's slogan is the organization's slogan

When Drupal's site slogan is set and the identity is an organization, the identity node MUST carry it as `slogan`, in the page's language; a person's MUST NOT. It MUST NOT be used as a description.

#### Scenario: A slogan

- **WHEN** Drupal's slogan is "Human expertise for AI-made work"
- **THEN** the identity node MUST carry `slogan` "Human expertise for AI-made work" and its `description` MUST NOT be the slogan

### Requirement: A workplace at the publisher's address is a place

A job whose workplace is the publisher's address MUST emit an inline `Place` whose `address` is the identity's address. That choice MUST be offered only while the identity's address has a street or city and a country, and a job location MUST never reference the identity node itself. (Handed over by `populate-every-schema-type`, H2.)

#### Scenario: At our address

- **WHEN** a job's workplace is the publisher's address and the identity is at Mill Road 4, Tampere, Finland
- **THEN** `jobLocation` MUST be `{"@type": "Place", "address": {"@type": "PostalAddress", …, "addressCountry": "FI"}}`

### Requirement: A profile about the publisher is the publisher

A reference to a profile page whose person's name is the identity's name, ignoring case, while the identity is a person, MUST be the identity, `{"@id": "{home}#identity"}`, never the profile's own main node, where the property accepts a person. (Handed over by `populate-every-schema-type`, H2.)

#### Scenario: The founder's own site

- **WHEN** a recipe's author links to a profile page about the publisher, a person
- **THEN** that author MUST be `{"@id": "{home}#identity"}`

#### Scenario: An organization publishes the site

- **WHEN** the identity is an organization and a recipe's author links to a profile page whose person shares its name
- **THEN** that author MUST be the profile's own main node

### Requirement: An address follows the type's one Address field

On a template whose type has exactly one Address field of its own, each
part of an address group that nobody set MUST follow its counterpart in that
field: the street its first line, then the postal code, city, region and
country. A part that is set, typed or linked, MUST win alone, and a part
whose link gives nothing MUST follow its counterpart. A type with no or
several Address fields, and a Canvas page, MUST have no such default.

#### Scenario: A place with no settings

- **WHEN** "Every Venue" is described as a place and sets nothing else, and the Venue type has one Address field holding "Mannerheimintie 13e", "00100", "Helsinki" and `FI`
- **THEN** each venue's place MUST carry a PostalAddress with that street, postal code, city and country

#### Scenario: One part set by hand

- **WHEN** "Every Venue" links the city to another field and sets nothing else of the address
- **THEN** the city MUST come from that field and the other parts from the Address field

#### Scenario: A link that gives nothing

- **WHEN** "Every Venue" links the city to another field, which a venue has empty
- **THEN** that venue's city MUST follow the Address field, on its own page and in an event that names it alike, and the stage MUST say the city comes "from Address › City"

#### Scenario: A country chosen by hand

- **WHEN** an editor of "Every Venue" chooses "Choose an option for every Venue" on Country, then a country from its list, by mouse or keyboard
- **THEN** the list MUST open at once, its filter focused, and stay open until a country is picked, and the chosen country MUST win over the Address field's

#### Scenario: Said where it comes from

- **WHEN** a part follows the Address field by default
- **THEN** the stage MUST say it comes "from Address › ‹part›", not from the page

#### Scenario: Two Address fields

- **WHEN** the Venue type has a visiting address and a postal address, both Address fields
- **THEN** no address part MUST follow either by default

#### Scenario: A venue page wins

- **WHEN** "Every Event" links the Venue page to a reference whose venue is described as a place, and the Event type has an Address field of its own
- **THEN** the event's location MUST be the venue page's place, as it was without the Address field

### Requirement: An address default never mixes two addresses

An address group with a part linked through a reference MUST have no
address default, and an Address field of several values MUST give none: one
address never takes parts of two items or of two addresses.

#### Scenario: A venue's street through a reference

- **WHEN** the Event type has an Address field of its own, and "Every Event" links the venue's Street address to "Venue › Address › Street address" and sets no other part
- **THEN** the event's location MUST carry none of the event's own postal code, city or country beside the venue's street (a street alone is no address, so the location has none), and the dialog MUST show those parts unset

#### Scenario: A link through a reference whose field is gone

- **WHEN** the Venue type's Address field is deleted while "Every Event" links the venue's street through it, and the Event type has an Address field of its own
- **THEN** no part of the venue's address MUST follow the event's own Address field

#### Scenario: An Address field of several addresses

- **WHEN** a type's one Address field takes several values
- **THEN** no address part MUST follow it by default

### Requirement: A referenced place reads its own address default

A page that a reference names MUST be read with its own type's address
default, so that an event at a venue described with no settings carries the
venue's address.

#### Scenario: An event at a venue with no settings

- **WHEN** "Every Venue" is a place that follows its Address field by default, and "Every Event" links its Venue page to the Venue field
- **THEN** an event's location MUST be the venue's place with its `@id`, name and the PostalAddress from the venue's Address field

### Requirement: Braces in hand-added text are text

In hand-added JSON-LD and in added details, a name inside a string MUST NOT
be filled, and its braces MUST be output as written. The only exception is
a string that is a whole field or media name, which "Whole values fill from
fields and media" governs. Stored text MUST NOT be changed.

#### Scenario: A title name in a hand-added item

- **WHEN** a page titled "Oak desk lamp" has a hand-added item named `{title} reviews`
- **THEN** the output MUST carry the name `{title} reviews`

#### Scenario: Names in added details

- **WHEN** a product's added details set `"alternateName": "{site} {sep} {title}"`
- **THEN** the Product node MUST carry the alternate name `{site} {sep} {title}`

#### Scenario: An address name

- **WHEN** a hand-added item has `"url": "{url}"`
- **THEN** the output MUST carry `"url": "{url}"`, and the item's other values MUST be output as before
