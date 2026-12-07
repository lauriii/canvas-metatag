## ADDED Requirements

### Requirement: The demo site installs from one documented command sequence

The module MUST ship a site template recipe, `recipes/canvas_metatag_demo`,
that installs on an empty database with the command sequence in its
README, with no manual step, no error and no warning in the log.

#### Scenario: A fresh install

- **WHEN** a developer installs Drupal with the minimal profile and applies `recipes/canvas_metatag_demo` as the README says
- **THEN** the front page MUST be the demo's home page, every landing page, menu link and content item MUST render for an anonymous visitor without an error, and the site log MUST hold no PHP error

#### Scenario: Installed after its dates

- **WHEN** the README's sequence is run when the content's first event is less than five weeks away or already past
- **THEN** every event MUST start at least five weeks after the install on its original weekday and time, every job posting MUST still be open, and listings MUST NOT show an event that has started or a posting that has closed

#### Scenario: Applied twice

- **WHEN** the README's sequence is run again on the same site
- **THEN** it MUST reinstall to the same pages, addresses and front page

### Requirement: The demo shows every kind the module describes

The demo's content MUST include at least one item the module describes as
each of: a product, a place with an address, an event at a place, a
recipe, an article, a profile page, a job posting and a page under
another page. Every photo MUST carry alt text and be at least 1200 × 630,
and the recipe MUST credit each photo's source and licence.

#### Scenario: Zero-configuration output

- **WHEN** an anonymous visitor opens any page of the demo
- **THEN** the head MUST carry a title, a description, a 1200 × 630 share image and one JSON-LD graph naming the publisher, and a page under another MUST carry its breadcrumb

#### Scenario: Fictional and neutral

- **WHEN** the recipe's files are searched
- **THEN** they MUST name no real business, person, trademark or commercial vendor, and hold no real address, email or home path; a profile link MUST name a handle on a reserved domain, which no account can hold
