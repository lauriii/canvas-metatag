## ADDED Requirements

### Requirement: An address group links to an Address field in one step

On a template, the link menu of every part of an address group MUST start,
under its filter, with one row per Address field the type offers, "Link all
parts to ‹Field›", which links each part to its counterpart in one change,
with Undo; the bar MUST say "Linked to ‹Field›". For the field every part
follows by default, the row MUST be "Follow ‹Field› again", which clears the
parts, and the bar MUST say "All parts follow ‹Field›". A row that would
change nothing MUST NOT be offered.

#### Scenario: A place follows its field again by mouse

- **WHEN** "Every Venue"'s City is linked to the City field, and an editor opens the link menu of City and clicks "Follow Address again", whose second line reads "Mannerheimintie 13e, 00100 Helsinki, Finland"
- **THEN** street address, postal code, city, region and country MUST follow their counterparts in Address by default, and the bar MUST say "All parts follow Address" with Undo

#### Scenario: By keyboard

- **WHEN** while City is linked to the City field, an editor presses Alt+Down on Street address, which nobody set, then Enter
- **THEN** the menu MUST have opened on "Follow Address again", every part MUST follow its counterpart in Address, focus MUST return to the Street address box, clear of the bar, and the change MUST be announced

#### Scenario: A venue's address through a reference

- **WHEN** "Every Event"'s venue Street address is linked to "Venue › Street address", and an editor presses Alt+Down on it, then Home to "Link all parts to Venue › Address" and Enter
- **THEN** the menu MUST have opened at its top level, every part of the venue's address MUST be linked to its counterpart in Venue › Address, the bar MUST say "Linked to Venue › Address" on its one line, and the sheet's "Reads as" MUST read the venue's name and whole address

#### Scenario: Undo

- **WHEN** the editor uses Undo right after
- **THEN** every part MUST be as it was before

#### Scenario: What it already follows

- **WHEN** nothing of the address is set and every part follows the type's one Address field by default
- **THEN** the menu MUST offer neither "Link all parts to Address" nor "Follow Address again"

### Requirement: A whole-address row never mixes two addresses

No whole-address row MUST be offered for an Address field of several
values, nor for one behind a reference of several items: each part would
read its own first item.

#### Scenario: An Address field of several addresses

- **WHEN** the Venue type's Address field takes several values, and an editor opens the link menu of "Every Event"'s venue City
- **THEN** the menu MUST offer no "Link all parts to Venue › Address", and "Venue › Address › City" MUST say it is the first of the venue's addresses when the previewed venue has several

### Requirement: The filter finds the whole-address rows

The link menu's filter MUST find the whole-address rows by their own words;
a field it also finds MUST come first for Enter.

#### Scenario: Found by its words

- **WHEN** an editor types "Follow" in the menu's filter
- **THEN** "Follow Address again" MUST be listed, and Enter MUST take it

### Requirement: The guidance offers the whole address

On a template, where a group's guidance asks for an address part ("Add the
city and the country for event listings. Add") and that part's link menu
would open on a whole-address row, "Add" MUST open the part's link menu on
that row, so that one Enter links the whole address; otherwise it MUST
focus the part's box as before.

#### Scenario: Every Event's venue

- **WHEN** "Every Event" links the venue's name and street only, and an editor activates "Add City" under the Venue box
- **THEN** the Venue sheet MUST open with City's link menu on "Link all parts to Venue › Address"

### Requirement: The whole-address row reads like every row

The row's second line MUST be the address that field holds for the
previewed item ("Empty for this ‹type›" when it holds none), as every row's
second line is its value, and its label MUST wrap rather than be cut. The
menu MUST open at its top level, where those rows are, also for a part
linked through a reference, and on the first of them when the part is not
set.

#### Scenario: A country by its name

- **WHEN** the link menu lists "Address › Country" for a venue whose country is `FI`
- **THEN** the row's value MUST read "Finland", named as the Country box names it

#### Scenario: An empty field

- **WHEN** City is linked to the City field and the previewed venue's Address field is empty
- **THEN** City's link menu MUST offer "Follow Address again" with the second line "Empty for this venue"

#### Scenario: An empty part of a venue

- **WHEN** an editor presses Alt+Down on "Every Event"'s venue City, which nobody set
- **THEN** the menu MUST open on "Link all parts to Venue › Address", so that Enter takes it

### Requirement: A menu with whole-address rows fits a small frame

Where a part's field has no room for the whole-address rows and two
entries below them on either side, its link menu MUST take the frame, as
in a short frame, without its key hints. Any row of a field through a path
MUST keep the field it ends at in sight: the path gives way first.

#### Scenario: A low frame

- **WHEN** an editor opens the link menu of "Every Event"'s venue City in a frame too low for the step and two entries on either side of the box
- **THEN** the menu MUST take the frame and list the step and at least two entries under it

#### Scenario: A narrow menu

- **WHEN** the menu filtered for "line 2" lists "Address › Street address line 2" at 200 % zoom
- **THEN** the row MUST show "› Street address line 2" whole, its path cut first

### Requirement: A group that reads an Address field says so

A place's address group whose every part reads its counterpart in one Address
field, linked or by default, MUST show the link tag naming the field before
what the group reads as: "‹Field›" when linked, said "Linked to ‹Field›",
and "Default · ‹Field›" in gray while no part is set; a field named as the
group is named "‹Field› field", and the tag MUST NOT be cut while the box
has room for it. A group whose parts are all set to the default they follow
MUST offer "Back to default", not "Unlink all".

#### Scenario: A linked place

- **WHEN** "Every Venue"'s address parts are all linked to Address
- **THEN** the Address box MUST show the link icon and "Address field", said "Linked to the Address field", before "Mannerheimintie 13e, 00100 Helsinki, Finland", and its sheet MUST offer "Back to default", after which the bar MUST say "Address back to its default"

#### Scenario: A place that follows by default

- **WHEN** nothing of "Every Venue"'s address is set and it follows its one Address field
- **THEN** the Address box MUST show "Default · Address field", whole, before what the group reads as, and "Empty for this venue" when the previewed venue's field is empty

#### Scenario: One part linked elsewhere

- **WHEN** the city is then linked to another field
- **THEN** the box MUST show no link tag, only what the group reads as

#### Scenario: An empty part

- **WHEN** a part linked to the field part it follows is empty for the previewed venue, as a region is in Finland
- **THEN** its box MUST say "Empty for this venue" with no note under it

#### Scenario: The field is removed

- **WHEN** the Address field is deleted after the group was linked to it
- **THEN** each part MUST read as a link that no longer exists, as any other link does, and the template's other values MUST stay savable

### Requirement: The sheet says the field once

An address group's sheet whose every part reads one Address field MUST say
the field once under "Reads as" ("Follows the Address field", "Linked to
the Address field", "Its address is linked to Venue › Address"), and each
part's tag MUST then name the part alone ("Default", "City"). A broken link
keeps its whole path; parts that read several fields name their own.

#### Scenario: Following by default

- **WHEN** nothing of "Every Venue"'s address is set and its sheet is open
- **THEN** it MUST say "Follows the Address field", and each part's tag MUST read "Default"

#### Scenario: Linked part by part

- **WHEN** every part is linked to its counterpart in Address
- **THEN** the sheet MUST say "Linked to the Address field", and City's tag MUST read "City"

#### Scenario: Mixed parts

- **WHEN** the city is linked to another field
- **THEN** the sheet MUST say no field, and Street address's tag MUST read "Default · Address › Street address"

### Requirement: An address part reads as the output does

What the group reads as MUST read, for a part whose link gives nothing, the
field part it follows, as the output does, and a part linked to a fact as
its box reads it. A part that follows a field's part MUST be described as
"Follows the default: ‹Field› › ‹Part›", as its tag shows it.

#### Scenario: A link that gives nothing

- **WHEN** the city is linked to a separate City field that the previewed venue has empty
- **THEN** its box MUST say "Empty for this venue", the note under it MUST say "This venue has no City, so its Address › City is used.", and the group MUST read the Address field's city

#### Scenario: A date in a street

- **WHEN** Street address is linked to "Last updated"
- **THEN** the group MUST read the date its box shows, as the output does

#### Scenario: A part written right to left

- **WHEN** a part holds right-to-left text or a direction override
- **THEN** the group's line MUST keep every other part in its own direction

### Requirement: A linked venue page reads as its place

A venue page linked to a group whose place has an address MUST be read as
that place, never with the own details used only where the page has none,
and the stage MUST name the page as where its address comes from.

#### Scenario: A venue page and an Address field of the event's own

- **WHEN** the Event type has an Address field of its own and "Every Event" links the Venue page to a venue described as a place
- **THEN** the Venue box and its sheet MUST read the venue page's name and address, and the stage MUST say the city comes "from Lakeside Concert Hall"

## MODIFIED Requirements

### Requirement: A choice detail fits only a list field

The link menu of a choice detail MUST offer only a list field whose value is
one of the detail's options, or, for an address's country, the country of an
Address field; every other entry, whatever its kind, MUST wait in the last
row with the one reason "Not one of the options".

#### Scenario: A choice of options

- **WHEN** an editor opens the link menu of "Every Event"'s Status
- **THEN** Status MUST be the only entry that fits, and the type's text fields and its dates MUST wait in the last row with the reason "Not one of the options"

#### Scenario: A country from an Address field

- **WHEN** an editor opens the link menu of "Every Venue"'s Country on a type with an Address field
- **THEN** "Address › Country" MUST fit, also when the previewed venue's is empty, and "Address › City" MUST wait in the last row with the reason "Not one of the options"

#### Scenario: Not a country

- **WHEN** an editor opens the link menu of a choice that is not an address's country, and the previewed item's Address field is empty
- **THEN** "Address › Country" MUST wait in the last row with the reason "Not one of the options"
