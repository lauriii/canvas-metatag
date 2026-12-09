## ADDED Requirements

### Requirement: A special day is named as the dialog writes every date

A special day in opening hours MUST be named by its date in the locale the
dialog writes every date in (the server's words for the item: its language
with its region, else the site's country), with a short month: in its row,
in the name of its status select and in its messages.

#### Scenario: A site with no country

- **WHEN** an editor on an English site with no default country adds 24 December 2026 as a special day
- **THEN** its row MUST read "Dec 24, 2026" and its status select MUST be named "Dec 24, 2026 status"

#### Scenario: A British site

- **WHEN** the site's default country is the United Kingdom and the editor adds the same day
- **THEN** its row MUST read "24 Dec 2026" and its status select MUST be named "24 Dec 2026 status"

#### Scenario: A day already listed

- **WHEN** an editor on an English site with no default country types 24 December 2026 again as a special day
- **THEN** "Add a special day" MUST stay disabled, and the date MUST be described by "Dec 24, 2026 is already listed."

### Requirement: A date retyped keeps its time

While an editor types a date with the keys, a date input with a time of day
MUST keep the stored date and its time as long as the date is half typed, and
store the new date with the same time once it is whole. The time MUST be
cleared only with the date, when the editor empties the whole date.

#### Scenario: Retyping a start

- **WHEN** an Event starts on 9 June 2027 at 19:00 and the editor types 6 June 2027 into Starts with the keys
- **THEN** Starts MUST be 6 June 2027 at 19:00, and its time box MUST show 19:00

### Requirement: A description the module writes shows its length only

While the description is the one the module writes from the page's own text,
its focused field MUST show its character count only: never "May be cut off
after" and never "Fits in results". The editor did not write it, and Checks
does not ask to shorten it. The search preview MUST still cut it where a
result may cut it. Once the editor types a description, it MUST be measured as
any other.

#### Scenario: A long description written from the page

- **WHEN** an editor focuses the empty description of a page whose description the module writes from the body, 158 characters long
- **THEN** the field MUST show "158 characters" and MUST NOT say "May be cut off after"
- **AND** the search preview MUST end the description with "…" where a result may cut it

#### Scenario: A typed description

- **WHEN** the editor then types a description wider than one desktop line
- **THEN** the field MUST say "May be cut off after" its last words that fit

## MODIFIED Requirements

### Requirement: The search result preview

The Search view MUST open with a search result at true size: the site's logo, or
its first letter, and name, the page's address as a breadcrumb, then the title
and the description, cut where a result may cut them. It MUST follow typing.
Its address MUST use Canvas's live URL alias while that differs from the saved
one. With no description, it MUST say who chooses the text instead. Its
accessible name MUST end with the description, or with the sentence shown in
its place.

#### Scenario: Typing a title

- **WHEN** an editor types "Pricing plans" into the title of a page whose ending is the site's name "Example"
- **THEN** the preview MUST show "Pricing plans | Example"

#### Scenario: The preview and the field agree

- **WHEN** an editor types a description wider than one desktop line but within three phone lines
- **THEN** the field MUST say "May be cut off after" its last words that fit, and the preview MUST end with those words and "…"

#### Scenario: A page under another

- **WHEN** an editor opens the Search view of "Our team" at `/about/team`, under "About us", on a page that places no breadcrumb component
- **THEN** the preview's address MUST read the host, then "About us" (the page's trail, less its first crumb, the home page), each isolated

#### Scenario: A new alias in Page data

- **WHEN** an editor changes the page's URL alias in Canvas and has not saved it
- **THEN** the preview's address MUST show the new alias

#### Scenario: No description

- **WHEN** the page has no description on a site without a headless frontend
- **THEN** the preview MUST say "Search engines will pick text from the page."
- **AND** its accessible name MUST end with that sentence, as it ends with "No description sent. The frontend decides what to show." on a headless site and "No description: text previews are off." when text previews are off

#### Scenario: Text previews off

- **WHEN** nosnippet is set or the text limit is zero
- **THEN** the preview MUST say "No description: text previews are off"

#### Scenario: A canonical address elsewhere

- **WHEN** the page has a canonical address other than its own
- **THEN** the preview MUST say "Search engines are asked to show" that address "instead."

#### Scenario: The caption

- **WHEN** the page is not published, or is hidden from search
- **THEN** the caption MUST add "Not published yet" or "Hidden from search"; at template scope it MUST read "Previewing" with the node's name, and "Template not in use yet" while unpublished

### Requirement: Title and description lengths are guidance

While the title or the description has focus, its field MUST show the resolved
length and "Fits in results", or "May be cut off after" the last words that fit.
Length MUST be estimated with the font sizes and widths of search results, for
desktop and for phones, where a phone result wraps the title and the description
over several lines. Unmeasurable text MUST show its character count only.
Length MUST NOT be a warning at rest. An empty description MUST say who chooses
the text instead.

#### Scenario: A long title

- **WHEN** an editor focuses a title wider than a desktop result
- **THEN** the field MUST say where it may be cut off

#### Scenario: A description that wraps on phones

- **WHEN** an editor focuses a typed description of 110 characters of plain English, wider than one phone line but within one desktop line
- **THEN** the field MUST say "Fits in results", and the search preview MUST show the description whole

#### Scenario: An empty description

- **WHEN** an editor focuses an empty description that no check speaks for in the field, on a site without a headless frontend: at template scope, where an empty description is a quiet check listed in Checks only
- **THEN** the field MUST say "Empty. Search engines will pick text from the page."

#### Scenario: An empty description on a page

- **WHEN** an editor focuses a page's empty description
- **THEN** the field MUST name the "Add a description" check, which says who chooses the text instead
