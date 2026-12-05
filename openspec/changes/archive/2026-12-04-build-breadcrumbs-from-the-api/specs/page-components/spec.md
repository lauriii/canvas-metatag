## MODIFIED Requirements

### Requirement: What renders is what is read

The components read for a Canvas page MUST be those of its own tree; for a
node shown through a content template, the template's components and those
placed in the node's own slots. Each MUST be known with its owner (template,
item or page) and read once. Nothing in the head comes from the page's
chrome (the page variant, else the active page regions): the head MUST NOT
read it. Only the site's identity reads it (site-seo), as owner "region".

#### Scenario: A component in an item's own slot

- **WHEN** an editor places a video component in one article's exposed slot
- **THEN** that article's components MUST include it with the owner "item", and no other article's MUST

#### Scenario: A component on the template

- **WHEN** the Article template shows a heading linked to the title, outside its exposed slots
- **THEN** every article's components MUST include it with the owner "template"

#### Scenario: A component of the page's chrome

- **WHEN** the site's page variant, or without one an enabled region of the default theme, shows a footer around every page
- **THEN** the site's identity MUST read it with the owner "region", and no page's head MUST read it, list it as skipped or carry the chrome's cache tags

### Requirement: Previews read drafts; a disabled template is not read

An editor's preview MUST read the valid draft of the template, as Canvas's
preview renders it, and MUST be rebuilt when that draft changes. The
published page MUST NOT read it. A disabled template renders nothing, so its
components MUST NOT be read outside its own preview. The chrome is read as
published only: a draft of it changes nothing the dialog shows.

#### Scenario: A draft of the chrome

- **WHEN** the page variant's draft, or a region's, adds a component
- **THEN** no head MUST read it, and the dialog MUST NOT say that what it shows includes unpublished changes

#### Scenario: A template draft that exposes another slot

- **WHEN** the Article template's draft exposes its footer slot and the published template exposes only its body slot
- **THEN** an article's footer content MUST be read in the template's preview only, and the published page MUST read the template's default footer

#### Scenario: A disabled template

- **WHEN** the Article template is disabled
- **THEN** an article's components MUST NOT include the template's, except in the template's preview
