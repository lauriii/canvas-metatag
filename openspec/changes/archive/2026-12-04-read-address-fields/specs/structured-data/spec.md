## ADDED Requirements

### Requirement: An address follows the type's one Address field

On a template whose type has exactly one Address field of its own, each
part of an address group that nobody set MUST follow its counterpart in that
field: the street its first line, then the postal code, city, region and
country. A part that is set, typed or linked, MUST win alone, and a part
whose link gives nothing MUST follow its counterpart. A type with no or
several Address fields, and a Canvas page, MUST have no such default.

#### Scenario: A place with no settings

- **WHEN** "Every Venue" is described as a place and sets nothing else, and the Venue type has one Address field holding "Mannerheimintie 13e", "00100", "Helsinki" and `FI`
- **THEN** each venue's place MUST carry a PostalAddress with that street, postal code, city and country

#### Scenario: One part set by hand

- **WHEN** "Every Venue" links the city to another field and sets nothing else of the address
- **THEN** the city MUST come from that field and the other parts from the Address field

#### Scenario: A link that gives nothing

- **WHEN** "Every Venue" links the city to another field, which a venue has empty
- **THEN** that venue's city MUST follow the Address field, on its own page and in an event that names it alike, and the stage MUST say the city comes "from Address › City"

#### Scenario: A country chosen by hand

- **WHEN** an editor of "Every Venue" chooses "Choose an option for every Venue" on Country, then a country from its list, by mouse or keyboard
- **THEN** the list MUST open at once, its filter focused, and stay open until a country is picked, and the chosen country MUST win over the Address field's

#### Scenario: Said where it comes from

- **WHEN** a part follows the Address field by default
- **THEN** the stage MUST say it comes "from Address › ‹part›", not from the page

#### Scenario: Two Address fields

- **WHEN** the Venue type has a visiting address and a postal address, both Address fields
- **THEN** no address part MUST follow either by default

#### Scenario: A venue page wins

- **WHEN** "Every Event" links the Venue page to a reference whose venue is described as a place, and the Event type has an Address field of its own
- **THEN** the event's location MUST be the venue page's place, as it was without the Address field

### Requirement: An address default never mixes two addresses

An address group with a part linked through a reference MUST have no
address default, and an Address field of several values MUST give none: one
address never takes parts of two items or of two addresses.

#### Scenario: A venue's street through a reference

- **WHEN** the Event type has an Address field of its own, and "Every Event" links the venue's Street address to "Venue › Address › Street address" and sets no other part
- **THEN** the event's location MUST carry none of the event's own postal code, city or country beside the venue's street (a street alone is no address, so the location has none), and the dialog MUST show those parts unset

#### Scenario: A link through a reference whose field is gone

- **WHEN** the Venue type's Address field is deleted while "Every Event" links the venue's street through it, and the Event type has an Address field of its own
- **THEN** no part of the venue's address MUST follow the event's own Address field

#### Scenario: An Address field of several addresses

- **WHEN** a type's one Address field takes several values
- **THEN** no address part MUST follow it by default

### Requirement: A referenced place reads its own address default

A page that a reference names MUST be read with its own type's address
default, so that an event at a venue described with no settings carries the
venue's address.

#### Scenario: An event at a venue with no settings

- **WHEN** "Every Venue" is a place that follows its Address field by default, and "Every Event" links its Venue page to the Venue field
- **THEN** an event's location MUST be the venue's place with its `@id`, name and the PostalAddress from the venue's Address field
