## MODIFIED Requirements

### Requirement: Hand-added items are listed as sentences

With two or more items the sheet MUST list each as a sentence built from its
own values, a type line with its `@id` and the tags "Main", "Left out" and
"Not saved", at most two verdict lines, and a menu: "Show in JSON", "Show in
Output", "Change type", "Leave out of the page" or "Put back", and "Remove
item". "Add an item" and "Paste JSON-LD" MUST follow the list. Values MUST
read as in the output: a whole field name as the previewed value, a whole
media name skipped, other text as written.

#### Scenario: An employer rating in the list

- **WHEN** the sheet holds an employer rating of Acme Logistics, 4.2 from 318 ratings
- **THEN** its row MUST read "Acme Logistics as an employer: 4.2 out of 5 from 318 ratings."

#### Scenario: At the limit

- **WHEN** the page has 10 hand-added items
- **THEN** "Add an item" MUST be disabled with "10 items is the most one page can have. Remove one to add another."

#### Scenario: A name in braces

- **WHEN** a page titled "Oak desk lamp" holds two hand-added `Thing` items, one named `{title} reviews`
- **THEN** that item's row MUST start with "{title} reviews", never with "Oak desk lamp"

#### Scenario: A field name inside text

- **WHEN** on the Book review template a hand-added `Thing` is named `By {field.field_byline}` and another `{field.field_byline}`, previewing a review by Mia Virtanen
- **THEN** the first row MUST start with "By {field.field_byline}", and the second with "Mia Virtanen"

#### Scenario: A name the page doesn't fill

- **WHEN** on the Book review template a hand-added `Thing` is named `{field.Byline}`
- **THEN** its row MUST start with "{field.Byline}", as the page outputs it

### Requirement: Problems name the line, the path and the fix

In JSON each problem MUST read "Line ‹n› · ‹path›: ‹what is wrong›." on the
line where the fix goes, with at most one fix and "Go to line ‹n›". In Form a
problem MUST show under its row in the row's words, with its fix, and mark
the row's box. Red MUST be exactly what the server refuses and MUST block
saving; advice MUST be amber and MUST NOT block. At most three MUST be
listed, then "and ‹n› more".

#### Scenario: A problem in Form

- **WHEN** an editor types "photo.jpg" as an image in Form
- **THEN** the row MUST say "Use the full address." in amber under its box, with no "Use https://…" (offered only for text that reads as a host), and no line number
- **AND** a problem no row shows MUST be listed above the form with "Show in JSON"
- **AND** above a list of several items, such a problem MUST name its item by its `@id`, as "#b · image: use the full address.", or as "Item ‹n›", counting from 1, when the item has no `@id`

#### Scenario: A refusal the server sent

- **WHEN** a write of the text is refused with `error_paths`
- **THEN** the sheet MUST show the server's sentence in red at that place

#### Scenario: A missing comma

- **WHEN** line 6 is `"ratingValue": 4.2` and line 7 starts another key
- **THEN** the sheet MUST say "Line 6 · ratingValue: a comma is missing after 4.2." with "Add the comma"

#### Scenario: An address without a scheme

- **WHEN** `sameAs` is "acme-logistics.example"
- **THEN** the sheet MUST say "Line 15 · itemReviewed › sameAs: use the full address." in amber with "Use https://acme-logistics.example", and saving MUST NOT be blocked

#### Scenario: An address name

- **WHEN** a hand-added item's `url` is `{url}`, another's is `{field.field_link}`, and a third's is `{field.field_link}/x`
- **THEN** the first MUST get "use the full address." in amber with no "Use …" fix, the second MUST get no such advice, and the third MUST get only "This name is only filled when it is the whole value."

#### Scenario: An address the page gives

- **WHEN** the page's added details set `"url": "{url}"` and the page gives its own `url`
- **THEN** that line MUST say only "url: comes from the page, so it isn't changed here.", with no address advice
- **AND** the same MUST hold for each entry of a list the page gives instead, such as `"sameAs": ["facebook.com/acme"]` on the site's organization when the site has profiles

#### Scenario: A pasted context left in by hand

- **WHEN** the box holds an item with `@context` set to another vocabulary
- **THEN** the sheet MUST show a red problem on that line with "Remove the context", which removes it and the problem; "Clean up" MUST be offered only when it takes the problem away

#### Scenario: Over the shared size

- **WHEN** the page's other hand-added texts take 14 KB and this one 20 KB, minified
- **THEN** the sheet MUST show "34 KB. Keep under 32 KB, including added details." in red, and the text MUST NOT be sent

## ADDED Requirements

### Requirement: The JSON-LD sheets load when first opened

Opening the dialog MUST NOT fetch the code of "Add your own JSON-LD" and
"Add details". That code MUST be fetched the first time one of the two
sheets is opened, and once it has loaded it MUST NOT be fetched again while
the dialog stays open. A load that takes longer than 150 ms MUST show the
sheet's header, titled with the name its opener gave the sheet (or "Add
your own JSON-LD" or "Add details" when the opener gave none), and Back,
which MUST take focus, with "Loading…" in a status.

#### Scenario: Opening the dialog

- **WHEN** an editor opens the dialog on a page that has hand-added JSON-LD and moves through Search, Social, Schema and Output without opening either sheet
- **THEN** the sheet's code MUST NOT have been requested

#### Scenario: Opening the sheet

- **WHEN** the editor then opens "Code › Add your own JSON-LD", closes it, and opens "Output › Add details" on the page node
- **THEN** the sheet's code MUST have been requested once, and both sheets MUST open with focus where they put it today

#### Scenario: A slow load

- **WHEN** the sheet's code takes three seconds to arrive, and the editor opens "Output › Add details" on the page node
- **THEN** the sheet MUST be titled "Add details to this page", MUST say "Loading…" in a status with "Back to Output" focused, and the loaded sheet MUST then take its place

### Requirement: A JSON-LD sheet that can't load says so

When the code of "Add your own JSON-LD" or "Add details" fails to load, the
sheet MUST say "This sheet couldn't load. Reload the editor." in a status
that announces it, with Back focused and no other button. Back MUST be
named for where it goes, and Back and Escape MUST close the sheet as the
loaded sheet closes, and the rest of the dialog MUST keep working.

#### Scenario: A failed load

- **WHEN** the request for the sheet's code fails, and the editor opens "Output › Add details" on the page node
- **THEN** the sheet MUST be titled "Add details to this page", MUST say "This sheet couldn't load. Reload the editor.", and Back MUST have focus

#### Scenario: Leaving a sheet that didn't load

- **WHEN** the sheet says "This sheet couldn't load. Reload the editor." and the editor presses Escape
- **THEN** the sheet MUST close, focus MUST return to what opened it, and the dialog's other views MUST still work
