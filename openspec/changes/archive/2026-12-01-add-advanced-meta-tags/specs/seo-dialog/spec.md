## ADDED Requirements

### Requirement: Advanced rows in plain words

Advanced MUST also hold "Video previews" (Allowed, Up to a number of seconds,
Still image) and "Show images in image search" after "Image previews"; for a
page or content type "Stop showing after" before "Canonical address"; then
under the label "AI use" the rows "AI answers" (Allowed, Search results only, Not
allowed) and "AI training" (Allowed, Not allowed); and "Other tags" last. Site
› Visibility MUST offer the same rows except the stop date, the canonical
address and Other tags.

#### Scenario: Advanced on a page

- **WHEN** an editor opens Advanced on a Canvas page
- **THEN** it MUST list "Follow links", "Text previews", "Image previews", "Video previews", "Show images in image search", "Stop showing after", "Canonical address", "AI answers", "AI training" and "Other tags", in that order

#### Scenario: Site › Visibility

- **WHEN** an administrator opens Site › Visibility
- **THEN** it MUST offer the same rows without "Stop showing after", "Canonical address" and "Other tags"

### Requirement: AI use says who reads it and from when

Under the AI use rows, at every scope, the dialog MUST say that one search
engine reads them, from 1 February 2027 until that date; on demand (its ⓘ), that
turning text previews off also keeps a page out of AI answers in search, and
that opting out of AI training for every crawler belongs in robots.txt. A row
whose value is not the default MUST show the directive it emits.

#### Scenario: Before the date

- **WHEN** an editor opens Advanced on 13 Nov 2026
- **THEN** the note MUST read "One search engine reads these, from 1 February 2027."

#### Scenario: A value that is not the default

- **WHEN** an editor sets AI answers to "Search results only"
- **THEN** the row MUST show `ai-grounding:disallowextended` under its label

### Requirement: The search preview says when a page stops showing

When the target has a stop date, the search preview's caption MUST add "Stops
showing after" and the date, with its time of day when it has one, written as
the dialog writes every date, and "Past its stop date" once it has passed in
the site's time zone: a date at the end of its day, a date and time at that
minute.

#### Scenario: A future stop date

- **WHEN** a page's stop date is 12 Mar 2027 and today is earlier
- **THEN** the caption MUST read "Search result · Stops showing after 12 March 2027"

#### Scenario: A time earlier today

- **WHEN** a page's stop date is today at 09:00 and it is now 15:00 in the site's time zone
- **THEN** the caption MUST read "Search result · Past its stop date"

### Requirement: Site has a Services group for verification codes

Site MUST have a group "Services" after Visibility, listing each verification
code with its tag name, the code and a Remove button, then an input "Paste a
verification tag or code", then an "Other tags" row. A pasted whole tag MUST
become a code row; every verification tag of a paste MUST become one, up to
the limit of 10 codes, and the dialog MUST say what was not added. A bare code
MUST ask which tag it is for, until the input changes. Codes MUST save with
Site's Save.

#### Scenario: Pasting a whole tag

- **WHEN** an administrator pastes a verification meta tag into the input and presses Enter
- **THEN** a new row MUST show the tag's name and code, the input MUST be empty, and the bar MUST say "Unsaved changes · not live yet"

#### Scenario: Pasting a bare code

- **WHEN** an administrator pastes a code without a tag
- **THEN** the dialog MUST ask at once "Which tag is this code for?" with the verification names, in sight, and add the row once one is picked

#### Scenario: The code is cleared

- **WHEN** an administrator clears the input while "Which tag is this code for?" is asked
- **THEN** the question MUST go, and nothing MUST be added

#### Scenario: Several tags pasted at once

- **WHEN** an administrator pastes two verification tags and an `og:title` tag in one snippet
- **THEN** both codes MUST be added, and the dialog MUST say under the input, quietly and not as an error, "Added 2 codes. The other tags aren't verification codes; paste them in Other tags to see what can be added." (meta and link tags alike are other tags), until the input changes or the site settings are saved or discarded

#### Scenario: A code already listed

- **WHEN** an administrator pastes a verification tag whose name and code are already listed
- **THEN** nothing MUST be added, and the dialog MUST say "Already here."

#### Scenario: Removing a code

- **WHEN** an administrator removes a saved code
- **THEN** the bar MUST say "Removing a code can disconnect the site from that service." with "Discard" and "Save"

#### Scenario: Without the site permission

- **WHEN** an editor without the administrative permission opens Site
- **THEN** the codes MUST be shown without Remove, and the input MUST be replaced by "Only people who administer SEO site settings can add codes."

### Requirement: Other tags open in a sheet

"Other tags" MUST be the last row of Advanced for a page or content type, and
the last row of Services at Site, with the number of rows set at that scope. It
MUST open the Other tags sheet: "Paste a snippet" and "Add tag", this scope's
rows, then inherited rows grouped "From the site" and "From the Metatag
module", each key with a switch to use it here at page and content type scope.

#### Scenario: Inherited rows

- **WHEN** an editor opens Other tags of a page whose site has the row `dcterms.rights`
- **THEN** it MUST be listed under "From the site" with its value and a switch named "Use dcterms.rights on this page", on

#### Scenario: Turning one off

- **WHEN** the editor turns that switch off
- **THEN** the row MUST read "Off on this page", and the page's draft MUST hold the key turned off

#### Scenario: Metatag's tags at Site

- **WHEN** an administrator opens Other tags at Site and Metatag's defaults hold a theme colour
- **THEN** it MUST be listed under "From the Metatag module" without a switch, and the group MUST say once, under its heading, "Changed in the Metatag module."

#### Scenario: Metatag's code the site replaces, at Site

- **WHEN** the site has its own code for a verification name Metatag's defaults also set
- **THEN** Other tags at Site MUST list Metatag's row as "Replaced by the site", without a switch


#### Scenario: A row added by a module

- **WHEN** a module adds a row to the head in code
- **THEN** the sheet MUST say "1 tag is added by a module in code." with "View output", and MUST NOT offer to edit it

#### Scenario: Nothing set anywhere

- **WHEN** no scope has a row
- **THEN** the sheet MUST say "No other tags yet. Most pages need none. When a service gives you a tag, paste it here and it becomes a row.", and at Site "Most sites need none." in place of "Most pages need none."; read-only, it MUST say "No other tags." and that "Most … need none." sentence, without the paste hint

### Requirement: Rows are named and shown plainly

A link row MUST be named as a link ("link · me"), a feed by its format ("RSS
feed"), in the row and in its switch's name. At a content type, a row whose
value follows fields MUST show those fields as chips at rest, as the
Description does, never only the previewed item's text.

#### Scenario: A row that follows a field, at rest

- **WHEN** a row of "Every Article" links its content to Title and its editor is closed
- **THEN** the row MUST show a Title chip, not the previewed article's title

#### Scenario: A feed inherited from the site

- **WHEN** a page inherits the site's RSS feed link
- **THEN** the row MUST read "RSS feed", and its switch MUST be named "Use RSS feed on this page"

### Requirement: What a scope stores stays in sight

A key this scope turned off that nothing it inherits sets any more MUST be
listed under "No longer inherited", as off here, with Remove. A sentence about
a row ("Off on this page", "Replaced by the site") MUST read quieter than a
value. Read-only at Site, the rows MUST be listed as text, with "Only people
who administer SEO site settings can change these."

#### Scenario: A key turned off that nothing sets now

- **WHEN** a page turned the site's `theme-color` off and the site then removes its `theme-color` row
- **THEN** the page's sheet MUST list `theme-color` under "No longer inherited" as "Off on this page", and Remove MUST take it out of the page's draft

#### Scenario: An editor at Site

- **WHEN** an editor without the administrative permission opens Other tags at Site
- **THEN** the rows MUST be listed as text, not as disabled buttons, under "Only people who administer SEO site settings can change these."

### Requirement: An inherited row says when a nearer scope replaces it

An inherited row whose key a nearer scope sets MUST say "Replaced" and by
whom, with no switch. A verification name from the Metatag module MUST have no
switch at page or content type scope: only Site may set one.

#### Scenario: A Metatag tag the site replaces

- **WHEN** an editor opens Other tags of a page, and the site and Metatag's defaults both have `theme-color`
- **THEN** the Metatag row MUST read "Replaced by the site", with no switch

#### Scenario: A row of the page's own

- **WHEN** a page that turned the site's `dcterms.rights` off adds a `dcterms.rights` row of its own
- **THEN** the site's row MUST read "Replaced on this page", and once the row is done, the page MUST NOT keep the key turned off, whether the row was typed or pasted

### Requirement: A tag is added in a row of its own

"Add tag" MUST open an empty row with a choice of meta tag or link, a radio
group whose arrow keys move the choice. A meta tag MUST have a name, whether
it is a name or a property, and its content; a link MUST have its kind
(profile, author, license or feed), a feed's format, and its address. The row
MUST show the tag a visitor gets for the previewed item, as it is typed, and
"Not added" while its key or value is refused or gives nothing.

#### Scenario: A row linked to a field

- **WHEN** an editor of "Every Article" adds `fediverse:creator` and links its content to Writer › Handle
- **THEN** the row MUST show `<meta name="fediverse:creator" content="…">` with the previewed article's handle, and the template's draft MUST hold the link

#### Scenario: An Open Graph key

- **WHEN** an editor types `article:section` as the name of a new meta row
- **THEN** the row MUST switch to a property, unless the editor chose otherwise

### Requirement: Adding and removing rows stays calm

With as many rows as the scope takes, "Add tag" MUST be off and say why, "20
tags is the most a page can have. Remove one to add another.", as its
description. Remove MUST offer Undo ("Removed ‹key›") and move focus to the
next row, else the one before, else "Add tag".

#### Scenario: Removing a row

- **WHEN** an editor removes the second of three rows by keyboard
- **THEN** focus MUST move to the row that was third, and the bar MUST say "Removed ‹its key›" with Undo

#### Scenario: Twenty rows

- **WHEN** a page holds 20 rows
- **THEN** "Add tag" MUST be off, described by "20 tags is the most a page can have. Remove one to add another."

### Requirement: A row is sent once it has a key and a value

A row MUST be sent once it has a key and a value; a refused key or value MUST
stay typed in its field and never be sent, at a content type too, where the
dialog checks the typed text of a row's content or address (the whole text,
or a composition's first typed part) before anything is written; a new row
never given a key or a value MUST vanish when it is left or the sheet closes,
and MUST NOT be counted.

#### Scenario: Left empty

- **WHEN** an editor adds a row and moves on without typing
- **THEN** nothing MUST be written, no request MUST be sent, and the row MUST be gone

#### Scenario: A script address in a type's row

- **WHEN** an editor of "Every Article" types `javascript:x` as a row's content
- **THEN** the field MUST say "Addresses starting with javascript: are not allowed." with the text kept, and no draft write MUST carry it

#### Scenario: Left by Show

- **WHEN** an editor types a refused key in a new row and presses Show
- **THEN** reopening the sheet MUST list no "New tag" row, and the count of Other tags MUST be unchanged

### Requirement: A refused row never takes another row's value

A row the server refuses MUST NOT be sent again with another row's value:
once rows were removed or added, a refused row is left out of the next write
unless the stored row at its place is the same tag, whose stored value is
then kept.

#### Scenario: A row removed, then a refused one added

- **WHEN** the draft holds X and Y, an editor removes X and adds B, and the server refuses B's value
- **THEN** the next write MUST hold Y only, never B's key with Y's value

### Requirement: A refused row says why and where to go

A refused key or value MUST show the policy's sentence under the field, as an
alert, and keep what was typed. A key the dialog sets MUST offer "Show", which
leads to its control; a verification name at page or content type scope MUST
offer "Go to Site" to people who may administer site settings. Show and Go to
Site MUST look the same under a field and in the paste list.

#### Scenario: og:title typed

- **WHEN** an editor types `og:title` as a row's name and leaves the field
- **THEN** the field MUST say "og:title is set in Social › Title." with "Show", and pressing Show MUST close the sheet and put focus in the social title

### Requirement: Pasting a snippet lists a verdict per tag

"Paste a snippet" MUST take up to 20,000 characters, read only its meta and
link elements in the dialog, and list each element found with its verdict in
words. Allowed elements MUST be added as rows only when
the editor confirms, with a button that is not solid, so that the bar's Save
stays the one solid button. When nothing can be added, the panel MUST say
"Nothing new to add." and offer no button. The pasted text MUST NOT be sent to
the server or stored.

#### Scenario: A mixed snippet on a page

- **WHEN** an editor pastes `dcterms.rights`, a robots tag, a verification tag, an `og:title`, an `http-equiv` refresh and a script
- **THEN** the panel MUST say "1 will be added · 5 skipped" with "Add 1 tag" above the list, which MUST hold `dcterms.rights` under "Will be added" and, under "Skipped", "Set in Search › Advanced" with Show, "Verification codes belong to the whole site" with Go to Site, "Set in Social › Title" with Show, "Not allowed: it acts like a server header and can redirect visitors" and "Scripts belong in the theme"

#### Scenario: Nothing to read

- **WHEN** an editor pastes text with no meta or link element
- **THEN** the dialog MUST say "No meta or link tag found. Paste the whole tag, starting with <meta or <link." as an alert

#### Scenario: Already set here

- **WHEN** a pasted tag equals a row this scope already has
- **THEN** its verdict MUST be "Already here" and it MUST NOT be added again, and when nothing else can be added the panel MUST say "Nothing new to add."

### Requirement: A read paste shows its outcome first

Once a paste is read, the outcome and its action MUST come first ("1 will be
added · 5 skipped" with "Add 1 tag"), the snippet MUST shrink to two lines,
and the tags MUST be grouped under "Will be added" and then "Skipped", each
skipped one with its reason.

#### Scenario: A paste in a short frame

- **WHEN** an editor pastes eight tags in a dialog 350 px tall
- **THEN** the outcome and "Add ‹n› tags" MUST be in sight under a two-line snippet, before the list

### Requirement: Output says where each added tag comes from

The Output sheet MUST list every row in the order emitted (the title, the
meta tags, the links), name a link row as the Other tags sheet does ("link ·
me", "RSS feed"; the canonical keeps its name), and say under each
added tag where it comes from: "Site", "This page", "Every" and the type, with
"Verification" or "AI use" where they apply, "Metatag module", or "Added by"
and a module's name. AI use tags follow robots; the other added tags follow
the fixed ones.

#### Scenario: A page with tags from everywhere

- **WHEN** a page carries a site verification code, a Metatag theme colour and a module's manifest link
- **THEN** Output MUST list them with "Site · Verification", "Metatag module" and "Added by" and the module's name

## MODIFIED Requirements

### Requirement: Search visibility in plain words

The Search view MUST show visibility as one switch, "Show in search results",
and an "Advanced" row with "Follow links", "Text previews" (Allowed, Limited,
Off), "Image previews" (Large, Standard, None), for a page "Canonical
address", and the rows of "Advanced rows in plain words". Advanced MUST
summarise what is set, in its rows' words, two items and then how many more,
and start open when something is set or an issue is about one of its rows.

#### Scenario: Hiding a page

- **WHEN** an editor turns "Show in search results" off
- **THEN** the row MUST say "Hidden · noindex", and a notice MUST say "Hidden from search engines · set on this page" with "Show in search"

#### Scenario: Nothing advanced set

- **WHEN** links are followed, text previews are allowed, image previews are large, video previews are allowed, images show in image search, AI use is allowed, and no stop date, canonical address or other tag is set
- **THEN** Advanced MUST be closed and summarised as "Defaults"

#### Scenario: A typed address

- **WHEN** an editor types a canonical address or a character limit
- **THEN** it MUST be taken when the field is left or Enter is pressed, not per key

#### Scenario: The new settings in the summary

- **WHEN** a page sets video previews up to 30 seconds, images hidden from image search and AI training "Not allowed"
- **THEN** Advanced MUST start open and its summary MUST read "Video up to 30 s, Hidden from image search, 1 more"

### Requirement: Sheets cover the view

Checks, Output, Choose image, Add your own JSON-LD and Other tags MUST open
as sheets that cover the dialog, with "Back" and a title. Only one MUST be
open at a time, and the view behind it MUST be out of reach. Escape or Back
MUST go up one level in a sheet that has levels, and otherwise close it and
return focus to what opened it, else to the scope button.

#### Scenario: Escape from Checks

- **WHEN** an editor opens Checks with Enter and presses Escape
- **THEN** the sheet MUST close, and focus MUST be back on the Checks button

#### Scenario: Escape inside Other tags

- **WHEN** an editor has the paste panel open in Other tags and presses Escape twice
- **THEN** the first Escape MUST close the paste panel, and the second MUST close the sheet and return focus to the "Other tags" row

#### Scenario: An accessibility scan of Other tags

- **WHEN** the Other tags sheet is scanned with a row open and with the paste list shown
- **THEN** no serious or critical violation MUST be found
