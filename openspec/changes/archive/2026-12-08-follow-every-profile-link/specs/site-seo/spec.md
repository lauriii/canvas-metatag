## MODIFIED Requirements

### Requirement: Profiles and email can follow the site's components

Profiles MAY follow ticked link props of any components that render with the
front page: on it, or in a page region or variant. Email MAY follow one
`mailto:` link prop. Each profile address MUST be one tick, in keyboard
order, and one Follow MUST follow every tick and every copy of it. Links on
a registrable domain of the site's own hosts, links to an address by number
and `mailto:` links MUST NOT be offered as profiles.

#### Scenario: Footer links

- **WHEN** the footer links to two network profiles, a partner agency and `/privacy`, and the administrator links Profiles to it
- **THEN** the two profiles MUST be ticked, the partner unticked, `/privacy` not offered, and only the ticked links MUST be emitted as `sameAs`

#### Scenario: A profile in each of two components

- **WHEN** a page region holds two components that each link one network profile, and the administrator opens the follow menu
- **THEN** both links MUST be ticked under "On every page" with one "Follow 2 links", and once followed, `sameAs` MUST carry both

#### Scenario: Following keeps links in other components

- **WHEN** Profiles follow a link in one component and the administrator also ticks a link in another component and presses Follow
- **THEN** `sameAs` MUST carry both links

#### Scenario: The same profile in header and footer

- **WHEN** a header and a footer component both link the same network profile and the administrator opens the follow menu
- **THEN** the menu MUST show one tick for it with "Follow 1 link", and once followed, `sameAs` MUST still carry it after either copy is removed

#### Scenario: Buttons replaced

- **WHEN** Profiles follow two buttons, both are replaced by new buttons with the same links, and the administrator follows the new ones
- **THEN** only the new buttons MUST be stored, and the replaced ones MUST NOT count toward any limit

#### Scenario: The site's own short domain

- **WHEN** the site is at `www.abc.fi` and the footer links to `https://abc.fi/about`, or the site is at `shop.example.co.uk` and the footer links to `https://example.co.uk/`
- **THEN** that link MUST NOT be offered

#### Scenario: A footer edit

- **WHEN** an editor changes a profile link in the footer and publishes the front page
- **THEN** the identity's `sameAs` MUST carry the new link

#### Scenario: A stored link from before

- **WHEN** Profiles follow two props of one component in the earlier shape, from stored config, a config import or a recipe, before or after the database updates run
- **THEN** Profiles MUST follow the same two links and `sameAs` MUST be unchanged

### Requirement: A followed value shows what ships

A followed value MUST be shown as it ships, profiles one per line, under
where its links are ("From links on every page", "… on your home page" or
"… on your site"), never a component's type, and MUST open the follow menu,
which MUST say why when nothing can be followed now and offer to unlink.
While no profile ships, Profiles MUST name the site's profile links with
"Use these profiles". Components are read as anonymous visitors see the
front page; one they may not view gives nothing.

#### Scenario: Where the links are

- **WHEN** Profiles follow two links in page region components
- **THEN** the linked box MUST say "From links on every page" and list both

#### Scenario: Nothing set up

- **WHEN** no profile is typed or followed and two components in a page region each link one network profile
- **THEN** Site › Profiles MUST say "Every page links ‹host› and ‹host›." with "Use these profiles", the line MUST go as soon as a profile is typed, and nothing MUST be claimed until it is used and saved

#### Scenario: Nothing to follow now

- **WHEN** Profiles follow the footer's links and the site now links only to network home pages
- **THEN** the linked box MUST open a menu that says none of the site's links can be a profile now, with "Unlink Profiles"

#### Scenario: An unpublished front page

- **WHEN** the front page that Profiles and email follow is unpublished
- **THEN** no page's identity MUST carry its links as `sameAs` or `email`, the follow menu MUST say that visitors see no links on the site now and offer only "Unlink Profiles", and the stored links MUST stay until it is used

### Requirement: A followed profile stays the publisher's

The site's profile links MUST be the pages on a listed profile host in page
regions, or on the front page while no region has one. While nothing is
followed only they MUST come ticked; once Profiles follow links, only the
followed ones. A network's home page MUST NOT be offered nor count. A ticked
link that later points to another host MUST NOT be emitted unless that host
was ticked by hand; the menu MUST show it unticked, and confirming it MUST
NOT add its host.

#### Scenario: A network's home page

- **WHEN** the footer links to a network's home page, with no path
- **THEN** it MUST NOT be offered, and it MUST NOT count as one of the site's profile links

#### Scenario: A video link on the home page

- **WHEN** a page region links two network profiles and the front page's content links a video on a listed profile host
- **THEN** the video MUST come unticked under "On your home page", and it MUST NOT be named or followed by "Use these profiles"

#### Scenario: An unticked link in a component of its own

- **WHEN** Profiles follow two one-link buttons, the administrator unticks one and presses Follow, then opens the menu again and presses Follow
- **THEN** that link MUST come unticked and MUST NOT be emitted as `sameAs`

#### Scenario: A profile link added after following

- **WHEN** Profiles follow the site's links and a new button links another network profile
- **THEN** the follow menu MUST show it unticked, and `sameAs` MUST NOT carry it until it is ticked

#### Scenario: A ticked link that moves to a partner

- **WHEN** a ticked profile link is edited to point to a partner's site and the front page is published
- **THEN** the identity's `sameAs` MUST NOT carry it, and the follow menu MUST show it unticked

#### Scenario: Confirming the menu again

- **WHEN** the administrator opens the follow menu after that edit and presses Follow without changing a tick
- **THEN** the partner's host MUST NOT be stored, and `sameAs` MUST still not carry the link

### Requirement: The legal name is proposed, never applied

When a line of text on the front page or in a region starts with a
copyright sign, "(c)", or the word Copyright with a year, and names a legal
entity, and the identity has no legal name, Site MUST propose the name (up
to the line's first sentence end) with "Use it", saying where the line is,
never its component's type, and MUST NOT store it until the administrator
uses it.

#### Scenario: A copyright line

- **WHEN** a page region says "© 2025–2026 Humanify Example Ventures Inc."
- **THEN** the Legal name field MUST show "A line on every page says “Humanify Example Ventures Inc.”" with "Use it"

#### Scenario: On the home page only

- **WHEN** only the front page says "© 2026 Example Oy"
- **THEN** the Legal name field MUST show "A line on your home page says “Example Oy”"

#### Scenario: The word and a year

- **WHEN** the footer says "Copyright 2026 Example Oy"
- **THEN** the Legal name field MUST propose "Example Oy"

#### Scenario: Copyright in running text

- **WHEN** a hero says "We respect copyright law and fair use."
- **THEN** no legal name MUST be proposed

#### Scenario: Years alone

- **WHEN** the footer says "© 2025–2026" or "Copyright © 2025 - present" and nothing more
- **THEN** no legal name MUST be proposed
