## MODIFIED Requirements

### Requirement: The site nodes describe the identity

The identity node MUST be an `Organization`, a `Person` when the site
identity is a person, or the chosen local business type, with the identity
name (else Drupal's Site name), the home address, the profile addresses as
`sameAs`, and the description when set; an organization also carries its
email, telephone, legal name and postal address (a street or a city, and a
country) when set, and a local business its opening hours. A person carries
none of these. When the site logo resolves for anonymous visitors, an
`ImageObject` logo node MUST be added and referenced as `logo` (as `image`
for a person, whose image is only the identity's own logo). The `WebSite`
node MUST carry the home address, the identity's site name (else the
identity name), the page language and the identity as `publisher`. Both
nodes MUST be on every owned page.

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

## ADDED Requirements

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
