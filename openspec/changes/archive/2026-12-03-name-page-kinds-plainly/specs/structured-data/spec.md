## MODIFIED Requirements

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
