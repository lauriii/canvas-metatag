# site-seo

## Purpose

Hold what is safe as a site-wide value: who runs the site, the default title
ending and the separator, a default social image and the search visibility
defaults.
Site settings are saved as configuration, apply to every owned page and node
at once, and sit below every page and content type value (head-output).

## Requirements

### Requirement: Site settings are one configuration object

Site settings MUST be stored in the configuration object
`canvas_metatag.site` and MUST export and import like any other configuration.
They MUST hold the identity ("The identity says who runs the site") and the
site-wide values. The site-wide values MAY hold only a title ending, robots
directives (AI use included) and other tags: there is no site-wide
description, social text, canonical, stop date or structured data type. Site
settings MUST be the same in every language.

#### Scenario: A description sent for the site

- **WHEN** a site save includes a description
- **THEN** the system MUST refuse it with "This setting is not available here."

#### Scenario: A stop date sent for the site

- **WHEN** a site save includes a stop date
- **THEN** the system MUST refuse it with "This setting is not available here."

#### Scenario: Uninstalling

- **WHEN** the module is uninstalled
- **THEN** the configuration object MUST be removed, and a reinstall MUST start from the installed defaults

### Requirement: Installed defaults

Installing the module MUST store no title ending (so the ending is the Site name), `max_image_preview` large, the kind organization, the separator `|`, an empty name, no images or profiles, no colour, and a card made from the title for pages without an image.

#### Scenario: A fresh install

- **WHEN** the module is installed
- **THEN** a page titled "Pricing" on a site named "Example" MUST have the title "Pricing | Example", robots `max-image-preview:large`, and an `og:image` that is a 1200 × 630 card showing "Pricing" and "Example"

### Requirement: Site values are validated as a whole

A site save MUST send the whole identity and the whole set of site values.
Every member MUST be validated before anything is stored. When any member is
invalid, the system MUST answer 422 `invalid` with one sentence per refused
member, keyed by its dotted path (`identity.<key>` for the identity), and MUST
store nothing. An identity member that is left out MUST take its default.

#### Scenario: Several invalid members

- **WHEN** a save has the kind "robot", the separator "ab", the logo "nope", a second profile "example", a title ending linked to a field and a text preview limit of 2000
- **THEN** the system MUST answer 422 naming each of them, and the stored settings MUST be unchanged

#### Scenario: Clearing everything

- **WHEN** a save sends an empty identity and no values
- **THEN** the identity MUST fall back to its defaults (separator `|`) and there MUST be no site-wide values

#### Scenario: A malformed request

- **WHEN** a site save is not a JSON object, lacks the identity or the values, has values that are a list, or is over 128 KiB
- **THEN** the system MUST answer 400 `bad_request` and store nothing

### Requirement: Site values follow fixed rules

The kind MUST be organization or person, and the name at most 255 characters.
The separator MUST be one to three symbols that are not letters, digits,
spaces or controls; surrounding spaces MUST be ignored. The logo and the
default image MUST be a media UUID or empty. Each profile MUST be an absolute
http(s) address with a host and no credentials, of at most 2048 characters;
blank lines MUST be ignored and an eleventh profile refused.

#### Scenario: A separator with spaces

- **WHEN** the separator is sent as " · "
- **THEN** the stored separator MUST be "·"

#### Scenario: A profile that is not an address

- **WHEN** the second profile line is "example"
- **THEN** the message MUST be "Line 2 is not a full address. Start with https://."

### Requirement: A save is live at once

A site save MUST bypass Canvas's drafts and publishing, and MUST take effect on
the next request to every owned page and node, also one a visitor has in the
page cache. The answer to a save MUST be the settings as stored, in canonical
order. The dialog's save, discard and confirmation steps are seo-dialog.

#### Scenario: Saving a new name, separator and image

- **WHEN** an administrator sets the name "Example Co", the separator "·" and a default image, and saves
- **THEN** a page "About us" that a visitor had cached MUST show the title "About us · Example Co", `og:site_name` "Example Co" and the default image

### Requirement: The last save wins

Site settings MUST NOT be locked while someone edits them. A save MUST replace
the stored settings whatever happened since the dialog loaded them.

#### Scenario: Two administrators

- **WHEN** two administrators save site settings one after the other
- **THEN** the second save MUST be what is stored, without a conflict message

### Requirement: Without a page in context, site settings preview a published page

Site settings MUST be available from every Canvas screen. With no page or Full
content template in context, the state MUST be resolved for the front page
(front-page) in the editor's language when it is a published Canvas page, or a
published node whose head the module owns, that the user may view; else for
the published Canvas page that changed last; else for nothing.

#### Scenario: The front page is a Canvas page

- **WHEN** the front page is set to a Canvas page, by its path or its alias, and no page is in context
- **THEN** the site settings MUST be previewed with that page, on the home address

#### Scenario: The front page is a templated node

- **WHEN** the front page is a published article and articles have an enabled Full content template
- **THEN** the site settings MUST be previewed with that article, on the home address

#### Scenario: No front page of Canvas

- **WHEN** the front page is not a Canvas page or an owned node
- **THEN** the site settings MUST be previewed with the published page that changed last, never with an unpublished one

#### Scenario: No page at all

- **WHEN** the site has no published Canvas page
- **THEN** the state MUST have no preview and no output, and the facts MUST be listed with empty values

### Requirement: Overrides from outside apply to the output only

The state MUST show the stored site settings, without configuration overrides,
and a save MUST store exactly what was sent. The head and the state's resolved
output MUST use the settings with overrides applied.

#### Scenario: A staging site

- **WHEN** `settings.php` sets the site's `noindex` and an identity name
- **THEN** the state's site settings MUST be the stored values, while every owned page and the state's resolved output carry `noindex` and the overridden name

### Requirement: The public address in use is shown

The state MUST report the public address the module uses for canonical links,
`og:url`, hreflang and structured data ids (headless-head), and where it comes
from: `settings` for the `canvas_metatag_public_base` setting, `frontend` for
the first headless frontend, `request` for the address of the request. Site
settings MUST show it.

#### Scenario: No setting and no frontend

- **WHEN** neither the setting nor a headless frontend is configured
- **THEN** the state MUST report the request's address with the source `request`

### Requirement: The site sets the default title ending

The site's title ending MUST be one of: the Site name (the default, stored as
nothing), "No ending", or typed text of at most 255 characters. Every page and
content type that sets no ending of its own MUST use it. The site MUST NOT set
the title's main part: each page and node uses its own.

#### Scenario: A typed ending

- **WHEN** an administrator sets the title ending "Example Co" and saves
- **THEN** a page "About us" that sets no ending MUST have the title "About us | Example Co"

#### Scenario: No ending

- **WHEN** an administrator sets the title ending to "No ending" and saves
- **THEN** a page "About us" that sets no ending MUST have the title "About us"

#### Scenario: A main part sent for the site

- **WHEN** a site save includes a title main part
- **THEN** the system MUST refuse it with "This setting is not available here."

### Requirement: A site value the site may not hold is ignored

A site value the site may not hold, such as a title ending linked to a field
by a configuration import, MUST be ignored: not shown, not used in the head,
and dropped by the next save, so that the other site settings stay savable. A
value that differs from what the dialog shows MUST be validated as usual.

#### Scenario: An ending that a configuration import linked to a field

- **WHEN** the stored site values hold `title_end: {source: …}` after a configuration import, and an administrator changes only the logo
- **THEN** the dialog MUST show the Site name as the ending, the head MUST end titles with the Site name, the save MUST be accepted, the logo MUST be stored and the ending MUST be gone

#### Scenario: Linking the ending again

- **WHEN** the administrator then sends a title ending linked to a field
- **THEN** the save MUST be refused for `title_end` with "This setting is not available here."

### Requirement: The site sets a currency

Site settings MUST offer a Currency, chosen from ISO 4217 codes, each named
in the dialog's language with its code ("Euro · EUR") and listed by that
name, empty by default. It MUST be the default currency of every price on
the site, and the field MUST say so.

#### Scenario: Choosing a currency

- **WHEN** an administrator chooses Euro and saves
- **THEN** `currency` MUST be stored as "EUR"

#### Scenario: A code that is not a currency

- **WHEN** a save sends the currency "€"
- **THEN** it MUST be refused with a message asking for a currency code from the list

### Requirement: A site save says what it changes elsewhere

When a change of the site currency would change the structured data of
other pages, the dialog MUST say before saving where it goes live: the
Currency field MUST name at most 25 places, count the rest and say that
their merchant listing may change, and the bar and the save button MUST
say how many places it changes. A content type whose currency is unset or
linked to a field counts as one place ("Every Product").

#### Scenario: A first currency

- **WHEN** an administrator sets the site currency while three published products have no currency
- **THEN** the Currency field MUST say "Goes live on ‹the three names›. Their merchant listings may change.", and the bar MUST say "Also changes 3 places." with "Save and update 3 places"

#### Scenario: One place

- **WHEN** the change reaches only "Every Product"
- **THEN** the bar MUST say "Also changes Every Product." with "Save and update Every Product"

#### Scenario: A currency linked to a field

- **WHEN** "Every Product" links its currency to a field and the site currency is set
- **THEN** "Every Product" MUST be one of the places named

### Requirement: The identity holds the sharing choices

The identity MUST hold what pages without an image share (a card made from the title, the site's image, or nothing) and a colour (`#RRGGBB`, or empty for the colour picked from the logo). "The site's image" MUST need a chosen site image. Both MUST be validated with the identity, exported with it, and be the same in every language.

#### Scenario: Choosing the site's image without one

- **WHEN** a site save chooses "the site's image" with no default image
- **THEN** the system MUST answer 422 naming `identity.share_fallback`, and store nothing

#### Scenario: A colour that is not a colour

- **WHEN** a site save sends the colour "blue"
- **THEN** the system MUST answer 422 naming `identity.colour`

#### Scenario: Exporting

- **WHEN** an administrator chooses "No image" and the colour `#0F8A7E` and exports the configuration
- **THEN** the export MUST hold `share_fallback: none` and `colour: '#0F8A7E'` under `identity`

### Requirement: Upgraded sites keep their site image

Updating the module on a site that has a default image MUST make pages without an image keep sharing that image; a site without one MUST get the card. The update MUST invalidate rendered output.

#### Scenario: A site with a default image

- **WHEN** a site with a default image is updated
- **THEN** a page without an image MUST still share that image, as a 1200 × 630 version with the image's own alt text, and Site → Sharing MUST show "Use this image" selected

#### Scenario: A site without one

- **WHEN** a site without a default image is updated
- **THEN** a page without an image MUST share a card made from its title

### Requirement: The identity says who runs the site

The identity MUST hold the kind (organization or person), a name, the title
separator, a logo, a default social image, what pages without an image share,
a colour, up to ten profile addresses, up to ten verification codes and up to
five alternate names. It MAY also hold the publisher's details: a site name,
a legal name, a description, an email, a telephone, a postal address,
opening hours, a subtype, and the links that make profiles and email follow
a component.

#### Scenario: Exporting the identity

- **WHEN** an administrator has set every identity member and the site settings are exported
- **THEN** the export MUST hold the kind, the name, the separator, the logo, the default image, the sharing choice, the colour, the profile addresses, the verification codes, the alternate names, the site name, the legal name, the description, the email, the telephone, the address, the opening hours, the subtype and the links under `identity`

### Requirement: Verification codes are part of the identity

The identity MAY hold up to ten verification codes. Each MUST name one of the
verification names in the tag policy and hold a code of 1 to 128 letters,
digits, `_`, `.`, `=` and `-`. The same name MAY appear more than once, for a
site with several owners; the same name and code MUST be kept once. Codes MUST
be the same in every language.

#### Scenario: A whole tag in the code

- **WHEN** a site save holds a code that is a whole `<meta …>` tag
- **THEN** the system MUST refuse `identity.verification.0.code` with "This doesn't look like a code. Paste the code or the whole tag."

#### Scenario: An unknown name

- **WHEN** a site save holds a code for a name that is not in the tag policy
- **THEN** the system MUST refuse `identity.verification.0.name`

#### Scenario: A code sent twice

- **WHEN** a site save holds the same name and code twice
- **THEN** the system MUST keep one, and every owned page MUST carry one tag for it

#### Scenario: An eleventh code

- **WHEN** a site save holds eleven codes
- **THEN** the system MUST refuse the eleventh with "Use at most 10 codes."

### Requirement: The identity holds alternate names

The identity MAY hold up to five alternate names of the site, in order of
preference, each plain text of at most 255 characters. Blank entries MUST be
ignored, a name equal to the identity name or to an earlier alternate name
MUST be refused, and a sixth MUST be refused. The structured data MUST leave
out one equal to the site's name (the identity name, else the Site name). Like
the rest of the identity, they MUST be the same in every language.

#### Scenario: Two alternate names

- **WHEN** an administrator saves the alternate names "Example" and "ES"
- **THEN** they MUST be stored in that order and appear in the structured data in that order

#### Scenario: A repeat

- **WHEN** the identity is named "Example" and the first alternate name is "example"
- **THEN** the save MUST be refused with "This is already the site's name." keyed to that alternate name

#### Scenario: A repeat among several lines

- **WHEN** the identity is named "Example" and the alternate names are "ES" and "example"
- **THEN** the save MUST be refused with "Line 2 is already the site's name."

#### Scenario: The Site name among the other names

- **WHEN** the identity has no name of its own, the Site name is "Example", and the alternate names are "Example" and "ES"
- **THEN** the identity and the website MUST carry the name "Example" and the alternate name "ES" only

#### Scenario: Older configuration

- **WHEN** a site saved before this change has no alternate names
- **THEN** its identity MUST read as having none, without an update

### Requirement: Site settings show what the home page is

Site settings MUST show one read-only "Home page" row that names the home page
and says what this module does there: for an owned page, what search engines
read from it; for a page set by its alias, that it is; for a page the module
does not own, what is missing from it; for a language without a home page, that
its root does not open; for another page staged as the homepage, that it
becomes the home page when Canvas publishes.

#### Scenario: An owned Canvas page

- **WHEN** the front page is the Canvas page "Home", set by its permanent address
- **THEN** the row MUST name "Home (Canvas page)" and offer to open it

#### Scenario: Set by its alias

- **WHEN** the front page setting holds the page's alias `/home`
- **THEN** the row MUST add "Set by its address /home" and explain that changing that address stops the home page from opening

#### Scenario: A listing

- **WHEN** the front page is a Views listing
- **THEN** the row MUST say the module does not publish the home page's title, description or site markup, that search engines will not find the site name there, and that verification codes set in SEO are not on it

#### Scenario: A node home page

- **WHEN** the front page is an article rendered by a template
- **THEN** the row MUST name the article and offer to open "Every Article" previewing it

#### Scenario: Another page staged as the homepage

- **WHEN** the page "About" is staged as the homepage in Canvas while "Home" is the front page, set by its alias
- **THEN** the row MUST say "“About” becomes the home page when you publish." first, and MUST NOT give a permanent address to copy, which Canvas sets when it publishes

### Requirement: Home page actions follow site permissions

Actions in the "Home page" row that change the front page setting, or lead to
the form that holds it, MUST be shown only to people who may administer site
configuration. Others MUST read that a site administrator can change it.

#### Scenario: An administrator

- **WHEN** a user who may administer site configuration sees "Set by its address /home"
- **THEN** the row MUST give the permanent address `/page/5` to copy and lead to the form that holds the front page setting

#### Scenario: An SEO administrator without site configuration

- **WHEN** a user who may administer SEO site settings, but not site configuration, sees the same row
- **THEN** the row MUST NOT lead to that form, and MUST say that a site administrator can change it

### Requirement: The publisher reads back in one sentence

Site MUST open with a "Publisher" stage: one sentence of who the publisher
is and where, from the nodes that ship, the site's host under it, then
verdict lines "In search results" in the order the home page's Schema lists
them: the logo for an organization, business details for a local business,
and the site name. Contact details and hours are said by their fields.

#### Scenario: An organization with profiles

- **WHEN** the identity is the organization Humanify Studio with an email and two profiles
- **THEN** the stage MUST read "Humanify Studio, an organization, with profiles on two networks." with "Site name" and "Logo" lines

#### Scenario: A person

- **WHEN** the identity is a person
- **THEN** no logo line MUST be shown

#### Scenario: A store without an address

- **WHEN** the identity is a Store with no address
- **THEN** the "Business details" line MUST say "Needs an address", and its "Add address" MUST move the focus to the street address

#### Scenario: No logo

- **WHEN** the identity is an organization with no logo and the theme has none of its own
- **THEN** the "Logo" line MUST say what it needs, and its "Choose logo" MUST move the focus to the logo's "Choose image"

### Requirement: The publisher's lines behave as the home page's

The stage's lines MUST be drawn and behave as the home page's Schema stage
draws them: each opens what it needs and has, and a fact it misses MUST lead
to its field and move the focus there. The stage's "About the publisher" tip
MUST say what the publisher is; the note on where the public address comes
from sits beside the host.

#### Scenario: A line that has what it needs

- **WHEN** an administrator presses the "Site name" line
- **THEN** it MUST open what the feature shows, the name and the home address it has, and its documentation

### Requirement: The identity holds contact details, an address and hours

The identity MAY hold a site name for the website (default the identity
name), a description, an email, a telephone, a postal address, opening hours
and a subtype: organization, local business, or one of the local business
kinds the module lists. Each MUST be the same in every language.

#### Scenario: What Site shows at rest

- **WHEN** an administrator opens Site for an organization
- **THEN** the name, the description and the profiles MUST be shown, the site name beside the other names, and the kind, legal name, contact details, address and hours behind one "Business and contact" row, closed at rest, that summarises what is set ("Store · Tampere · Phone", or "Not set")

#### Scenario: A local shop

- **WHEN** an administrator sets the subtype "Store", an address and opening hours
- **THEN** they MUST be stored and the stage MUST show a "Business details" line

#### Scenario: An address without a country

- **WHEN** a save sends an address with a street but no country
- **THEN** it MUST be refused with a message naming the country

### Requirement: Profiles and email can follow the site's components

Profiles and email MAY follow a link prop of a component that renders with
the front page: on the front page itself, or in a page region or variant.
Profiles MUST follow only the links ticked as profiles; only a page on a
listed profile host MUST come ticked, and each link MUST be a tick of its
own in the keyboard order. Links on a registrable domain of the site's own
hosts, links to an address by number and `mailto:` links MUST NOT be offered
as profiles. Email MUST follow a `mailto:` link.

#### Scenario: Footer links

- **WHEN** the footer links to two network profiles, a partner agency and `/privacy`, and the administrator links Profiles to it
- **THEN** the two profiles MUST be ticked, the partner unticked, `/privacy` not offered, and only the ticked links MUST be emitted as `sameAs`

#### Scenario: The site's own short domain

- **WHEN** the site is at `www.abc.fi` and the footer links to `https://abc.fi/about`, or the site is at `shop.example.co.uk` and the footer links to `https://example.co.uk/`
- **THEN** that link MUST NOT be offered

#### Scenario: A footer edit

- **WHEN** an editor changes a profile link in the footer and publishes the front page
- **THEN** the identity's `sameAs` MUST carry the new link

### Requirement: A followed value shows what ships

A followed value MUST be shown as it ships, profiles one per line, and MUST
open the follow menu; when the component offers nothing to follow now, the
menu MUST say why and offer to unlink. The components are read as anonymous
visitors see the front page: a front page they may not view gives nothing.

#### Scenario: Nothing to follow now

- **WHEN** Profiles follow the footer and the footer now links only to network home pages
- **THEN** the linked box MUST open a menu that says none of its links can be a profile now, with "Unlink Profiles"

#### Scenario: An unpublished front page

- **WHEN** the front page that Profiles and email follow is unpublished
- **THEN** no page's identity MUST carry its links as `sameAs` or `email`

### Requirement: A followed profile stays the publisher's

A network's own home page (a host without a path, often a theme's
placeholder icon) MUST NOT be offered nor count as a footer profile: it is
the network, not the publisher. A ticked link that later points to another
host MUST NOT be emitted, unless that host was ticked by hand; the follow
menu MUST show it unticked, and confirming the menu MUST NOT add its host.

#### Scenario: A network's home page

- **WHEN** the footer links to a network's home page, with no path
- **THEN** it MUST NOT be offered, and it MUST NOT count as a footer profile

#### Scenario: A ticked link that moves to a partner

- **WHEN** a ticked profile link is edited to point to a partner's site and the front page is published
- **THEN** the identity's `sameAs` MUST NOT carry it, and the follow menu MUST show it unticked

#### Scenario: Confirming the menu again

- **WHEN** the administrator opens the follow menu after that edit and presses Follow without changing a tick
- **THEN** the partner's host MUST NOT be stored, and `sameAs` MUST still not carry the link

### Requirement: The legal name is proposed, never applied

When a line of text on the front page or in a region starts with a
copyright sign, "(c)", or the word Copyright with a year, and names a legal
entity, and the identity has no legal name, Site MUST propose the name (up to the line's first sentence end) with
"Use it", and MUST NOT store it until the administrator uses it.

#### Scenario: A copyright line

- **WHEN** the footer says "© 2025–2026 Humanify Example Ventures Inc."
- **THEN** the Legal name field MUST show "The footer says “Humanify Example Ventures Inc.”" with "Use it"

#### Scenario: The word and a year

- **WHEN** the footer says "Copyright 2026 Example Oy"
- **THEN** the Legal name field MUST propose "Example Oy"

#### Scenario: Copyright in running text

- **WHEN** a hero says "We respect copyright law and fair use."
- **THEN** no legal name MUST be proposed

#### Scenario: Years alone

- **WHEN** the footer says "© 2025–2026" or "Copyright © 2025 - present" and nothing more
- **THEN** no legal name MUST be proposed

### Requirement: Site settings have a configure page

The module MUST have a configure page at `/admin/config/search/seo`, titled
"SEO for Canvas", listed under Configuration › Search and metadata and linked
as "Configure" from the module's row on Extend. The page MUST say in one
sentence that site settings are edited in Canvas's SEO dialog and that they
apply to every Canvas page and to content shown through a Canvas content
template as soon as they are saved. It MUST NOT show or change any site value
itself.

#### Scenario: Configure on Extend

- **WHEN** an administrator opens Extend
- **THEN** the Canvas Metatag row MUST have a "Configure" link to `/admin/config/search/seo`

#### Scenario: Search and metadata

- **WHEN** an administrator opens Configuration › Search and metadata
- **THEN** "SEO for Canvas" MUST be listed and lead to the configure page

#### Scenario: Nothing is edited on the page

- **WHEN** an administrator opens the configure page
- **THEN** it MUST have no form field and no Save button

### Requirement: The configure page opens the site settings in Canvas

When the default language's front page is a Canvas page the user may open
in the editor, and the user has `edit canvas metatag`, the configure page
MUST offer "Open site settings in Canvas", which opens it with the SEO
dialog on Site. Otherwise, when the user may open the editor, it MUST say
where SEO is, then offer "Open Canvas". Otherwise it MUST offer no link and
say what is missing. It MUST NOT link to an address the user may not open.

#### Scenario: Opening the site settings

- **WHEN** the front page is a Canvas page, and an administrator with both SEO permissions presses "Open site settings in Canvas"
- **THEN** the Canvas editor MUST open on the front page with the SEO dialog open, showing Site

#### Scenario: Canvas does not open the dialog

- **WHEN** the editor is opened from the configure page and Canvas does not open the dialog when asked
- **THEN** Page data MUST say "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar." and show its description input, and focus MUST NOT move

#### Scenario: The front page is not a Canvas page

- **WHEN** the front page is not a Canvas page (a View, a form), and an administrator opens the configure page
- **THEN** it MUST say "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar." and then offer "Open Canvas", linking to the editor with no page

#### Scenario: Site administration without the edit permission

- **WHEN** a user with `administer canvas metatag` but not `edit canvas metatag` opens the configure page on a site whose front page is a Canvas page
- **THEN** it MUST offer "Open Canvas" after the same line, because Page data cannot open the dialog for that user

#### Scenario: Site administration without access to Canvas

- **WHEN** a user with `administer canvas metatag` who may not open the Canvas editor opens the configure page
- **THEN** it MUST offer no link, MUST say "Editing them needs access to Canvas." and MUST NOT say "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar."

#### Scenario: The configure page in another language

- **WHEN** the site has a second language with a path prefix, the front page is a Canvas page set by its system path or by an alias in the default language only, and an administrator opens the configure page in the second language
- **THEN** it MUST offer "Open site settings in Canvas" for the default language's front page, at an address without the second language's prefix
