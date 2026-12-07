## ADDED Requirements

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

## MODIFIED Requirements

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
