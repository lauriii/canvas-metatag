## MODIFIED Requirements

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
