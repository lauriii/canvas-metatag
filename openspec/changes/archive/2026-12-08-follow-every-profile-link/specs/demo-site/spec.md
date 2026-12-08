## MODIFIED Requirements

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

#### Scenario: No finding waiting on a fresh install

- **WHEN** an editor opens the SEO dialog on any page or template of a fresh install
- **THEN** the site's profiles MUST already follow every profile link of the footer, and the head's `sameAs` MUST name each of them
