## ADDED Requirements

### Requirement: Address fields are offered part by part

A template value MUST be linkable to the parts of a field of the type `address`
as text values labelled after the field: "‹Field› › Street address", "Street
address line 2", "Postal code", "City", "Region" and "Country". The module
MUST offer them itself, without depending on the Address module, and MUST
read each part as stored: a region and a country as their stored codes.

#### Scenario: A venue with an Address field

- **WHEN** the Venue type has an Address field labelled "Address" and an editor opens the link menu of a text value on "Every Venue"
- **THEN** the menu MUST offer "Address › Street address", "Address › Street address line 2", "Address › Postal code", "Address › City", "Address › Region" and "Address › Country"

#### Scenario: A region and a country

- **WHEN** a venue's address is in California, United States, stored as the region `CA` and the country `US`
- **THEN** "Address › Region" MUST give `CA` and "Address › Country" MUST give `US`

#### Scenario: No Address module

- **WHEN** the Address module is not installed
- **THEN** the link menus MUST offer what they offered before, and nothing MUST fail

### Requirement: Address parts are offered one reference away

The parts of an Address field MUST also be offered through one entity
reference of the type to the bundles the reference allows, as Canvas offers
other fields through a reference, and never through a user account.

#### Scenario: An event at a venue

- **WHEN** the Event type's Venue field references the Venue type, which has an Address field
- **THEN** the link menu of "Every Event" MUST offer the level "Venue" holding "Address › City" and the other parts, read from each event's venue

#### Scenario: The venue's field is removed

- **WHEN** the Venue type's Address field is deleted while "Every Event" links parts through "Venue › Address"
- **THEN** each of them MUST read as a link to a field that no longer exists, named "Venue › field_address", never as an error of the Venue field, which is still there

#### Scenario: A venue visitors may not see

- **WHEN** an event's venue is unpublished
- **THEN** every part linked through it MUST give what the value gives with nothing set

### Requirement: Address parts are read as every linked value is

An address part MUST be read as an anonymous visitor when visitors may view
the item, with the cacheability of the field and of each referenced item, in
the item's language when the field is translated, and an empty part MUST give
what the value gives with nothing set.

#### Scenario: A translated address

- **WHEN** a venue has a Finnish translation whose address names the city "Helsingfors" in its Swedish form and the Finnish head is built
- **THEN** the linked city MUST be the translation's own

#### Scenario: A partial address

- **WHEN** a venue's address has a city and a country but no street and no postal code
- **THEN** the street and the postal code MUST give nothing, and the address MUST be built from the city and the country

#### Scenario: A changed address

- **WHEN** a venue's address is edited and saved
- **THEN** the cached heads of the venue and of every event that reads it through Venue MUST be rebuilt
