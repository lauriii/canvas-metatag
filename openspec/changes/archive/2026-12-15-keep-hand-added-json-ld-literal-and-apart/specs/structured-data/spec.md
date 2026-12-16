## MODIFIED Requirements

### Requirement: Custom nodes can point at the module's nodes, never replace them

Custom nodes MUST be appended after the module's nodes. A `#name` `@id` MUST
be put on the entity's own URL, except the short ids of the site's own
items. A name inside a string MUST NOT be filled, and its braces MUST be
kept, except in whole-value field and media names. A nested object with one
of the module's `@id`s MUST become a bare reference, or be removed when that
node is not in the graph. Text that is not a usable node MUST add nothing.

#### Scenario: A search action

- **WHEN** a custom node has the `@id` `#search` and the target `https://www.example.com/search?q={search_term_string}`
- **THEN** its `@id` MUST be on the page's URL, and the target MUST be kept as written

#### Scenario: Taking over the identity

- **WHEN** a custom node uses the `@id` `{home}#identity`
- **THEN** the save MUST be refused, and the module's identity MUST be unchanged

#### Scenario: Pointing at a withheld node

- **WHEN** a custom node references `#primary` and the main node is withheld
- **THEN** the reference MUST be removed

#### Scenario: A field name in custom JSON-LD

- **WHEN** a template's custom JSON-LD has the name `By {field.field_byline}`
- **THEN** the name MUST be emitted as the text `By {field.field_byline}`

#### Scenario: The fixed names

- **WHEN** a custom node's strings use `{title}`, `{description}`, `{site}`, `{sep}`, `{url}`, `{author}`, `{published}`, `{modified}` and `{image}`
- **THEN** each MUST be emitted as written, braces included, and none MUST be filled with the page's value

## ADDED Requirements

### Requirement: Braces in hand-added text are text

In hand-added JSON-LD and in added details, a name inside a string MUST NOT
be filled, and its braces MUST be output as written. The only exception is
a string that is a whole field or media name, which "Whole values fill from
fields and media" governs. Stored text MUST NOT be changed.

#### Scenario: A title name in a hand-added item

- **WHEN** a page titled "Oak desk lamp" has a hand-added item named `{title} reviews`
- **THEN** the output MUST carry the name `{title} reviews`

#### Scenario: Names in added details

- **WHEN** a product's added details set `"alternateName": "{site} {sep} {title}"`
- **THEN** the Product node MUST carry the alternate name `{site} {sep} {title}`

#### Scenario: An address name

- **WHEN** a hand-added item has `"url": "{url}"`
- **THEN** the output MUST carry `"url": "{url}"`, and the item's other values MUST be output as before
