## MODIFIED Requirements

### Requirement: What this page is

The first field MUST be "What this page is", reading the kind in plain words
("A product", "Plans for a service", "An article", "An event", "A person's profile", "A web page"). It MUST open a sheet
listing each kind with what it is for and what it can earn. Retired features
MUST NOT be kinds.

#### Scenario: The kinds sheet

- **WHEN** an editor opens "What this page is"
- **THEN** a radio group "What is this page?" MUST list the six kinds, and under "A product" say it is not for services, memberships or subscriptions

#### Scenario: A blog post

- **WHEN** the stored type is Blog post
- **THEN** the kind MUST read "An article" with "Kind of article: Blog post" under it, and the "Kind of article" choice MUST be in More details

### Requirement: A hand-added item can be marked as the main thing

In "Add your own JSON-LD", on a plain web page, each item MUST offer "This is
what the page is mainly about"; choosing it on an item without an `@id`
MUST give the item one first. On pages of any other kind the toggle MUST NOT
be shown.

#### Scenario: A product page

- **WHEN** the page's kind is "A product"
- **THEN** no item MUST offer the toggle
