# demo-site Specification

## Purpose
Ship a demo site template, Halla Coffee Roasters, that installs in one
documented sequence and shows every kind the module describes with nothing
typed, and the script that records its demo video.

## Requirements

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

#### Scenario: No finding waiting on a fresh install

- **WHEN** an editor opens the SEO dialog on any page or template of a fresh install
- **THEN** the site's profiles MUST already follow a profile link of the footer, so no page starts with a profile finding, and the head's `sameAs` MUST name that link

### Requirement: The demo screencast can be recorded again

The module MUST ship the script that records its demo video,
`scripts/demo-video/record.mjs`, with a README that names its requirements,
its settings and every change it makes to the site. It MUST drive the
editor only through the steps and selectors the e2e suite proves, adding
nothing to the site but a visible cursor, captions and title cards in the
browser, MUST publish only the change of the page or template on screen,
and MUST NOT be picked up by the e2e suite.

#### Scenario: A recording leaves the site as it was

- **WHEN** the script records the demo on a site installed from the recipe, with a command to run Drush on it
- **THEN** it MUST snapshot the site settings, every content template and every Canvas page before it changes anything, MUST restore them at the end or when a step fails, MUST leave no draft of a page, a template or the page template behind, MUST publish nothing else, and MUST say so in its log

#### Scenario: A draft the scene did not make

- **WHEN** a scene publishes its template or page while Canvas holds another draft, of a content item, a region or the brand kit, or of another page made during the scene
- **THEN** only the change of the template or page on screen MUST be published, the other draft MUST still wait for review while the scene runs, and the log MUST name what was published; a draft of a content item, a region or the brand kit MUST still wait after the recording

#### Scenario: Recorded under a demo hostname

- **WHEN** the script is given a reserved public hostname
- **THEN** every URL, preview and output on camera MUST show that hostname, never the development site's

#### Scenario: The video file

- **WHEN** a take finishes
- **THEN** it MUST write, outside the repository, an H.264 mp4 at 1920 × 1080 in `yuv420p` with `faststart`, a poster from the title card and the start time of each scene
