## ADDED Requirements

### Requirement: The configure page opens the dialog on Site

When the configure page's "Open site settings in Canvas" opened the editor,
the dialog MUST open by itself and show Site first, once per editor load, and
`?seo=site` MUST then leave the editor's address. The dialog MUST open by
itself only for an editor reached from the configure page. Every later
opening of the dialog in that editor load MUST show the target first.

#### Scenario: Opened from the configure page

- **WHEN** the configure page opens the editor on a page with `?seo=site` in its address, and the dialog opens by itself
- **THEN** the dialog MUST show Site first, and the scope menu MUST still offer "This page"

#### Scenario: Reopening after opening on Site

- **WHEN** the dialog was opened on Site from the configure page, the editor closes it, and the editor presses "Open SEO" in Page data
- **THEN** the dialog MUST show "This page" first

#### Scenario: Reloading after opening on Site

- **WHEN** the dialog was opened on Site from the configure page
- **THEN** the address MUST no longer hold `?seo=site`, and when the editor reloads the editor, or opens in a new tab an editor address that still holds it (Canvas's router puts the query back when a component is selected), the dialog MUST NOT open by itself

#### Scenario: Moving on after opening on Site

- **WHEN** the dialog was opened on Site from the configure page and the editor then opens another page
- **THEN** the dialog MUST keep the scope it shows, as for any other move

## MODIFIED Requirements

### Requirement: Switching between the target and Site

The header MUST name the current scope ("This page", "Every Article" or "Site")
on a button that opens a menu of the two scopes, each saying what it covers.
Choosing a scope MUST close any open sheet, show that scope and return focus to
the button. The target MUST be shown first when it loads, unless the
configure page opened the dialog. Each scope MUST remember its own tab.
Switching MUST withdraw an Undo on offer. Short of room, the Checks button
MUST give way before the scope's name.

#### Scenario: The menu's items

- **WHEN** an editor opens the scope menu on a page
- **THEN** "This page" MUST name the page, and "Site" MUST name the site with "every page, live when saved"

#### Scenario: A template's item

- **WHEN** the scope menu is opened at template scope
- **THEN** "Every Article" MUST say "Previewing" and the previewed node's name

#### Scenario: A long type name

- **WHEN** the dialog edits "Every Job posting" in Canvas's dialog, whose tabs and "2 to improve" leave too little room for the name
- **THEN** the Checks button MUST drop its words to its dot and "2", with its accessible name unchanged and a tooltip that says every count, and the scope button MUST show "Every Job posting" whole; in a wider frame both MUST be whole

#### Scenario: No room for the name

- **WHEN** the header has no room for the scope's name even with the Checks button reduced to its dot and number
- **THEN** the name MUST be shortened with an ellipsis

#### Scenario: Unsaved site changes while on the page

- **WHEN** Site has unsaved changes and the target is shown
- **THEN** the scope button MUST show a blue dot and be described as "Site has unsaved changes", and the Site item MUST read "Unsaved changes"

#### Scenario: The idle status lives in the menu

- **WHEN** no action bar is shown
- **THEN** the scope menu MUST end with the current status, for example "Draft · goes live when you publish the page"
