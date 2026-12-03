## ADDED Requirements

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
