## ADDED Requirements

### Requirement: A second trail added by hand is reported

Beside the page's own breadcrumb trail, a trail added by hand is not needed.
Each MUST be one row to improve, "Remove the breadcrumb trail added by hand",
its detail "This page already describes its trail, from where it sits in your
site." ("This article" in a template's view), with the fix "Remove it" and
Show. What it would need MUST NOT be asked, nor that it can show. A page
without its own trail MUST NOT get the row.

#### Scenario: A page under another with a pasted trail

- **WHEN** a page under "About us" also has a breadcrumb trail of one item added by hand
- **THEN** Checks MUST list "Remove the breadcrumb trail added by hand" to improve, and nothing about a second named item, and the Schema view MUST show only the page's own "Breadcrumb · Can show"

#### Scenario: Two pasted trails

- **WHEN** a page under "About us" has two breadcrumb trails added by hand
- **THEN** each row MUST name its trail by its crumbs: "Remove the breadcrumb trail “Jobs › Open roles” added by hand"

#### Scenario: In the hand-added JSON-LD

- **WHEN** the editor opens that trail in the hand-added JSON-LD
- **THEN** its line MUST read "Not needed: the page already describes its trail", and its form MUST offer "Remove this trail"

#### Scenario: Removing it

- **WHEN** the editor presses "Remove it" on that row
- **THEN** the trail MUST be gone from the hand-added JSON-LD, the rest of it kept, and the bar MUST say "Removed the breadcrumb trail added by hand" with Undo

#### Scenario: A top-level page with a pasted trail

- **WHEN** a top-level page has a breadcrumb trail added by hand
- **THEN** Checks MUST NOT list the row

## MODIFIED Requirements

### Requirement: The page's own breadcrumb trail is not a Check

The breadcrumb trail is the page's place in the site: nothing in the dialog
sets it. The page's own trail has two items or more, so it never needs
anything; it MUST NOT be listed in Checks, and a page without one MUST show
no "Breadcrumb" line. Its proof MUST say where it comes from. A breadcrumb
builder that fails, or gives a trail that is left out because it expires, MUST
be one row for site builders. A template's view speaks of the previewed
article's trail.

#### Scenario: A trail of one

- **WHEN** a top-level page's trail is only "Home"
- **THEN** the Schema view MUST show no "Breadcrumb" line and Checks MUST list nothing about it

#### Scenario: The trail's proof

- **WHEN** an editor opens the proof of the page's own "Breadcrumb" line
- **THEN** below "Where the page sits in your site…" it MUST say "It changes when the page moves." ("the article" in both, in a template's view) and offer no Edit button

#### Scenario: A builder that fails

- **WHEN** the breadcrumb builder throws for a page a site builder opens
- **THEN** Checks MUST list "This page's breadcrumb trail couldn't be read" ("This article's" in a template's view) with the detail "Details are in the site log. The rest of the page is described as usual.", and an editor who does not build the site MUST NOT see it

#### Scenario: A trail that expires

- **WHEN** the breadcrumb builder gives a trail with a max-age for a page a site builder opens
- **THEN** Checks MUST list "This page's breadcrumb trail is left out" with the detail "What it shows changes for each visitor, or over time."

### Requirement: Skipped component rows say what and where once

Every row MUST be one statement of what is left out (or couldn't be read)
and where the component is placed (on the page or the previewed item, in the
template), naming it once, a prop in words, never a version hash; its detail
gives the reason and any remedy. Copies skipped for one reason in one place
MUST be one row with the count. A value visitors cannot see MUST be worded
as its outcome, never as an instruction to publish the prop.

#### Scenario: A renamed prop

- **WHEN** a Pricing table on the page is an older version without the prop `monthlyPrice` a later change maps
- **THEN** the row under Good to know MUST say "The Pricing table's monthly price on this page is left out", its detail "The component is an older version without “Monthly price”. Replace it with the current version.", and never show the version

#### Scenario: Three copies

- **WHEN** three Cards on a page show an image visitors cannot see
- **THEN** one row MUST say "The Card's image on this page is left out in 3 places", its detail "Visitors can't see it."

#### Scenario: One component in two places

- **WHEN** a Card whose content changes for each visitor is placed in the Article template and in the previewed article's own slot
- **THEN** there MUST be two rows: "The Card on this article is left out" and "The Card in the Article template is left out"

### Requirement: Hand-added text nobody can see is to fix

Text in a hand-added item that is not on the page MUST be listed to fix,
saying that search engines ask that structured data only describes what
visitors can see and that pages that break this can lose their search
features. It MUST offer "Leave it out until it's on the page", while the
JSON-LD still holds the item, and "Check again", and MUST never delete
anything by itself. A hand-added breadcrumb trail's names MUST NOT be looked
for: a trail need not show on the page (decisions.md, item 18).

#### Scenario: A question that is not on the page

- **WHEN** a hand-added FAQ asks "Is the shade dimmable?" and the page never shows it
- **THEN** "Couldn't find the question “Is the shade dimmable?” on this page" MUST be listed to fix

#### Scenario: A trail added by hand

- **WHEN** a hand-added breadcrumb trail names "Careers" and the page never shows it
- **THEN** no row MUST say it couldn't be found

#### Scenario: Checking again

- **WHEN** the editor presses "Check again" and the question is still not on the page
- **THEN** the bar MUST say "Still not on the page"; once it is there, the row MUST go and the bar MUST say "Found on the page"

#### Scenario: Leaving it out

- **WHEN** the editor presses "Leave it out until it's on the page"
- **THEN** the item MUST be left out of the graph, the row MUST go away, and the custom JSON-LD MUST be unchanged, from Checks as from the sheet; in Checks, focus MUST move to the next row's sentence, never onto the same action there
