## MODIFIED Requirements

### Requirement: The identity says who runs the site

The identity MUST hold the kind (organization or person), a name, the title
separator, a logo, a default social image, what pages without an image share,
a colour, up to ten profile addresses, up to ten verification codes and up to
five alternate names. It MAY also hold the publisher's details: a site name,
a legal name, a description, an email, a telephone, a postal address,
opening hours and a subtype. Profiles and email MUST be stored as typed
addresses, never as a link to follow.

#### Scenario: Exporting the identity

- **WHEN** an administrator has set every identity member and the site settings are exported
- **THEN** the export MUST hold the kind, the name, the separator, the logo, the default image, the sharing choice, the colour, the profile addresses, the verification codes, the alternate names, the site name, the legal name, the description, the email, the telephone, the address, the opening hours and the subtype under `identity`, and no `links`

#### Scenario: Settings from an earlier build

- **WHEN** the stored site settings hold an `identity.links` key, and the typed profiles and email are empty
- **THEN** no page's identity MUST carry a `sameAs` or `email`, the dialog's state MUST NOT carry `links`, and the next Site save MUST succeed and store the identity without `links`

### Requirement: The legal name is proposed, never applied

When a line of text on the front page or in a region starts with a
copyright sign, "(c)", or the word Copyright with a year, and names a legal
entity, and the identity has no legal name, Site MUST propose the name (up
to the line's first sentence end) with "Use it", saying where the line is
("A line on every page says" for a page region or variant, "A line on your
home page says" for the front page), never its component's type, and MUST
NOT store it until the administrator uses it.

#### Scenario: A copyright line

- **WHEN** a page region says "© 2025–2026 Humanify Example Ventures Inc."
- **THEN** the Legal name field MUST show "A line on every page says “Humanify Example Ventures Inc.”." with "Use it"

#### Scenario: On the home page only

- **WHEN** only the front page says "© 2026 Example Oy"
- **THEN** the Legal name field MUST show "A line on your home page says “Example Oy”."

#### Scenario: The word and a year

- **WHEN** the footer says "Copyright 2026 Example Oy"
- **THEN** the Legal name field MUST propose "Example Oy"

#### Scenario: Copyright in running text

- **WHEN** a hero says "We respect copyright law and fair use."
- **THEN** no legal name MUST be proposed

#### Scenario: Years alone

- **WHEN** the footer says "© 2025–2026" or "Copyright © 2025 - present" and nothing more
- **THEN** no legal name MUST be proposed

## REMOVED Requirements

### Requirement: Profiles and email can follow the site's components

**Reason**: Profiles and email no longer follow a component. Following stored
a component instance in exported configuration, kept one component only (so
a footer of separate buttons lost profiles), and needed a cache, a tag and a
hook on every entity save to stay in step.

**Migration**: See "Site suggests profiles from the site's own links" and
"Empty Profiles and Email offer what the site links". An administrator
presses "Use these profiles" once and saves; a stored follow is ignored and
dropped by that save.

### Requirement: A followed value shows what ships

**Reason**: Nothing is followed, so there is no linked Profiles or Email box
and no follow menu. Profiles and Email are typed fields.

**Migration**: None. Site's suggestion names where the links are ("Every
page links …").

### Requirement: A followed profile stays the publisher's

**Reason**: Nothing is followed, so a link that later moves cannot reach
`sameAs`. Which links count as profiles is now part of "Site suggests
profiles from the site's own links".

**Migration**: None.

## ADDED Requirements

### Requirement: Site suggests profiles from the site's own links

For people who can administer SEO site settings, Site MUST suggest as profiles
the pages on a listed profile host that a page region or variant links or,
while none does, that the front page links, as anonymous visitors see it in
the site's default language. Links on the site's own registrable domains,
addresses by number, a network's own home page and `mailto:` links MUST NOT
be suggested. Each address MUST be suggested once.

#### Scenario: What is never suggested

- **WHEN** the footer links two network profiles, a partner agency, `/privacy`, a network's home page with no path and `mailto:hello@example.com`
- **THEN** only the two profiles MUST be suggested as profiles

#### Scenario: The site's own short domain

- **WHEN** the site is at `www.abc.fi` and the footer links to `https://abc.fi/about`, or the site is at `shop.example.co.uk` and the footer links to `https://example.co.uk/`
- **THEN** that link MUST NOT be suggested

#### Scenario: On the home page only

- **WHEN** no page region links a profile and a component on the front page links two network profiles
- **THEN** both MUST be suggested, said to be on "your home page"

#### Scenario: A video on the home page

- **WHEN** a page region links two network profiles and the front page's content links a video on a listed profile host
- **THEN** only the two profiles MUST be suggested

#### Scenario: One profile written two ways

- **WHEN** the header links a network profile as `https://‹host›/Example` and the footer links it as `http://WWW.‹host›/Example/`
- **THEN** one address MUST be suggested: addresses are compared without their scheme, a leading `www.`, a trailing slash or capitals in the host; a path in other capitals MUST count as another address

#### Scenario: A translated footer

- **WHEN** the front page's Finnish translation links a network profile the default language's front page does not
- **THEN** that profile MUST NOT be suggested

#### Scenario: An unpublished front page

- **WHEN** anonymous visitors may not view the front page
- **THEN** nothing MUST be suggested, from the front page or from a page region

#### Scenario: An editor without site permission

- **WHEN** an editor who may not administer SEO site settings opens the dialog
- **THEN** the dialog's state MUST carry none of the site's links

### Requirement: Site suggests an email from the site's own links

For people who can administer SEO site settings, Site MUST suggest as the
email the first `mailto:` address a page region or variant links or, while
none does, the first the front page links, read as profiles are. It MUST do
so whether or not any profile is suggested, and from wherever the profiles
come.

#### Scenario: Profiles in the footer, email on the home page

- **WHEN** a page region links two network profiles and no `mailto:`, and the front page links `mailto:hello@example.com`
- **THEN** the two profiles MUST be suggested, said to be on "every page", and `hello@example.com` MUST be suggested as the email, said to be on "your home page"

#### Scenario: An email and no profiles

- **WHEN** a page region links `mailto:hello@example.com` and no profile anywhere
- **THEN** no profile MUST be suggested, and `hello@example.com` MUST be suggested as the email

### Requirement: Empty Profiles and Email offer what the site links

While the Profiles field holds no text, typed or saved, it MUST name the
suggested addresses, short (no scheme, `www.` or trailing slash), by where
they are ("Every page links …" or "Your home page links …"), with "Use these
profiles" ("Use this profile" for one) while they are at most ten. The button
types them in and focuses Profiles. While Email is empty and an email is
suggested, Email MUST offer it with "Use it", which focuses Email. Nothing
MUST be stored until Site is saved.

#### Scenario: Two buttons on every page

- **WHEN** a page region holds two components that each link one network profile, and Profiles is empty
- **THEN** Profiles MUST say "Every page links ‹address› and ‹address›." with "Use these profiles", described by that sentence as the field is, and once it is used and Site is saved, every owned page's identity `sameAs` MUST list both addresses

#### Scenario: One profile

- **WHEN** the site's page regions link one network profile, and Profiles is empty
- **THEN** Profiles MUST say "Every page links ‹address›." with "Use this profile"

#### Scenario: Leaving without saving

- **WHEN** an administrator presses "Use these profiles" and leaves Site without saving
- **THEN** the stored profiles MUST be unchanged

#### Scenario: Profiles already typed

- **WHEN** Profiles holds one address
- **THEN** the field MUST NOT show the suggestion

#### Scenario: Typing before saving

- **WHEN** Profiles is empty, a suggestion shows, and the administrator types an address into Profiles
- **THEN** the suggestion MUST go while the text is there, and the typed address MUST be kept when the field loses focus

#### Scenario: More than ten

- **WHEN** Profiles is empty and the page regions link eleven network profiles
- **THEN** Profiles MUST name them with "Profiles hold at most ten." and MUST NOT offer "Use these profiles"

#### Scenario: An email link

- **WHEN** Email is empty and a page region links `mailto:hello@example.com`
- **THEN** Email MUST say "Every page links hello@example.com." with "Use it", described by that sentence, and once it is used, focus MUST be on Email

### Requirement: Saved profiles and email never follow the site's links

Profiles and email MUST change only when an administrator saves Site. No save
of a page, a page region, a page variant or a content template, and no switch
of the default theme, MUST change them. A head MUST NOT depend on the front
page, a page region, a page variant or a content template for them, and MUST
NOT carry the `canvas_metatag:identity` tag.

#### Scenario: A footer on the home page

- **WHEN** the suggested profiles were saved, the footer is a component of the front page, and an editor changes a profile link in it and publishes
- **THEN** the identity's `sameAs` MUST be unchanged, and the cached head of `/pricing` MUST still be served from cache

#### Scenario: A footer in a page region or variant

- **WHEN** the suggested profiles were saved, the footer is in a page region or variant, and an editor changes a profile link in it and publishes
- **THEN** the identity's `sameAs` on `/pricing` MUST be unchanged, and its head MUST NOT carry the `canvas_metatag:identity` tag
