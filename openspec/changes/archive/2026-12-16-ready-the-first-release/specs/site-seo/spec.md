## ADDED Requirements

### Requirement: Site settings have a configure page

The module MUST have a configure page at `/admin/config/search/seo`, titled
"SEO for Canvas", listed under Configuration › Search and metadata and linked
as "Configure" from the module's row on Extend. The page MUST say in one
sentence that site settings are edited in Canvas's SEO dialog and that they
apply to every Canvas page and to content shown through a Canvas content
template as soon as they are saved. It MUST NOT show or change any site value
itself.

#### Scenario: Configure on Extend

- **WHEN** an administrator opens Extend
- **THEN** the Canvas Metatag row MUST have a "Configure" link to `/admin/config/search/seo`

#### Scenario: Search and metadata

- **WHEN** an administrator opens Configuration › Search and metadata
- **THEN** "SEO for Canvas" MUST be listed and lead to the configure page

#### Scenario: Nothing is edited on the page

- **WHEN** an administrator opens the configure page
- **THEN** it MUST have no form field and no Save button

### Requirement: The configure page opens the site settings in Canvas

When the default language's front page is a Canvas page the user may open
in the editor, and the user has `edit canvas metatag`, the configure page
MUST offer "Open site settings in Canvas", which opens it with the SEO
dialog on Site. Otherwise, when the user may open the editor, it MUST say
where SEO is, then offer "Open Canvas". Otherwise it MUST offer no link and
say what is missing. It MUST NOT link to an address the user may not open.

#### Scenario: Opening the site settings

- **WHEN** the front page is a Canvas page, and an administrator with both SEO permissions presses "Open site settings in Canvas"
- **THEN** the Canvas editor MUST open on the front page with the SEO dialog open, showing Site

#### Scenario: Canvas does not open the dialog

- **WHEN** the editor is opened from the configure page and Canvas does not open the dialog when asked
- **THEN** Page data MUST say "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar." and show its description input, and focus MUST NOT move

#### Scenario: The front page is not a Canvas page

- **WHEN** the front page is not a Canvas page (a View, a form), and an administrator opens the configure page
- **THEN** it MUST say "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar." and then offer "Open Canvas", linking to the editor with no page

#### Scenario: Site administration without the edit permission

- **WHEN** a user with `administer canvas metatag` but not `edit canvas metatag` opens the configure page on a site whose front page is a Canvas page
- **THEN** it MUST offer "Open Canvas" after the same line, because Page data cannot open the dialog for that user

#### Scenario: Site administration without access to Canvas

- **WHEN** a user with `administer canvas metatag` who may not open the Canvas editor opens the configure page
- **THEN** it MUST offer no link, MUST say "Editing them needs access to Canvas." and MUST NOT say "Find SEO under Extensions (the puzzle-piece icon) in the editor's left sidebar."

#### Scenario: The configure page in another language

- **WHEN** the site has a second language with a path prefix, the front page is a Canvas page set by its system path or by an alias in the default language only, and an administrator opens the configure page in the second language
- **THEN** it MUST offer "Open site settings in Canvas" for the default language's front page, at an address without the second language's prefix
