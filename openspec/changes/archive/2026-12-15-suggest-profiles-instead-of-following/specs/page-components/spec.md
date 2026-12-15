## MODIFIED Requirements

### Requirement: What renders is what is read

The components read for a Canvas page MUST be those of its own tree; for a
node shown through a content template, the template's components and those
placed in the node's own slots. Each MUST be known with its owner (template,
item or page) and read once. Nothing in the head comes from the page's
chrome (the page variant, else the active page regions): the head MUST NOT
read it. Only Site's suggestions read it (site-seo "Site suggests profiles
from the site's own links"), as owner "region".

#### Scenario: A component in an item's own slot

- **WHEN** an editor places a video component in one article's exposed slot
- **THEN** that article's components MUST include it with the owner "item", and no other article's MUST

#### Scenario: A component on the template

- **WHEN** the Article template shows a heading linked to the title, outside its exposed slots
- **THEN** every article's components MUST include it with the owner "template"

#### Scenario: A component of the page's chrome

- **WHEN** the site's page variant, or without one an enabled region of the default theme, shows a footer around every page
- **THEN** Site's suggestions MUST read it with the owner "region", and no page's head MUST read it, list it as skipped or carry the chrome's cache tags
