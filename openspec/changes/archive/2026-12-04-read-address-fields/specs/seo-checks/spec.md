## ADDED Requirements

### Requirement: An address from an Address field is judged as its default

A part of an address linked to the very field part it follows by default
MUST be judged as that default is: never compared with the page's text.
Following the field by default and linking every part to it MUST give the
same checks.

#### Scenario: The recommended step

- **WHEN** "Every Venue" follows its Address field by default, and each part is then linked to its counterpart in Address
- **THEN** the count of issues MUST stay the same, and no "Couldn't find" issue MUST name the address or a part of it

### Requirement: An address is looked for once, by its street or city

Any other set part of an address (another field, another part of the
field, a field through a reference, typed) MUST be judged with its
address, once: "Couldn't find the address on this page" ("the venue's
address" for a venue's), to improve, only when its street or city is set
so and neither, as the head reads them, is on the page. A postal code, a
region or a country alone MUST never be looked for.

#### Scenario: Another field

- **WHEN** the city is linked to a separate City field, and the page shows neither that city nor the venue's street
- **THEN** "Couldn't find the address on this page" MUST be listed to improve, once

#### Scenario: The street on the page

- **WHEN** the city is linked to a separate City field whose value the page never shows, and the page shows the venue's street
- **THEN** no "Couldn't find" issue MUST name the address

#### Scenario: A venue's address through a reference

- **WHEN** "Every Event"'s venue address is linked part by part to "Venue › Address" and the page shows neither the venue's street nor its city
- **THEN** "Couldn't find the venue's address on this page" MUST be listed to improve, once, leading to the venue's Street address: the event has no default it matches

#### Scenario: The step the guidance asks for

- **WHEN** "Every Event" asks for the venue's city and country, an editor uses "Link all parts to Venue › Address", and the event page shows the venue's street but not its postal code or city
- **THEN** the count of issues MUST NOT rise

### Requirement: An address whose field is gone is one issue

The parts of one address linked to the same field that no longer exists
MUST be listed as one issue to fix, "Link the address again", on the first
of them, whose "Link another field" opens that part's link menu, where the
whole address can be linked again in one step.

#### Scenario: The Address field is deleted

- **WHEN** "Every Venue"'s street, city and country are linked to its Address field and the field is deleted
- **THEN** Checks MUST list one "Link the address again" for them, not one issue per part

#### Scenario: Link another field

- **WHEN** the editor activates "Link another field" on that issue, by mouse or keyboard
- **THEN** the Address sheet MUST open with Street address's link menu open
