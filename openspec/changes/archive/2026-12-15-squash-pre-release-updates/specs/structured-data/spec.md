## MODIFIED Requirements

### Requirement: The module's ids are reserved

The module MUST keep one list of the ids it emits, each anchored on the home
or the page address. A top-level hand-added item MUST NOT take an id on the
list, and two top-level hand-added items MUST NOT share an id; such a save
MUST be refused with the id named. Text stored before this rule MUST be read
as "Stored custom nodes never take the module's ids" says, and reading MUST
NOT rewrite it.

#### Scenario: The page's own id

- **WHEN** an editor saves a hand-added item with the `@id` `#webpage`
- **THEN** the save MUST be refused with "“#webpage” is made by this page. Use Add details, or give the item another @id."

#### Scenario: The breadcrumb's id

- **WHEN** an editor saves a hand-added item with the `@id` `#breadcrumb`
- **THEN** the save MUST be refused with "“#breadcrumb” is kept for the breadcrumb trail of the page. Give the item another @id."

#### Scenario: Two items with one id

- **WHEN** two hand-added items both use the `@id` `#acme`
- **THEN** the save MUST be refused with "“#acme” is used by two items. Give the second another @id."

#### Scenario: An id stored before the rule

- **WHEN** a page stored a hand-added `Organization` with `@id` `#identity` and a review pointing at it before the rule, and the page is viewed
- **THEN** the item MUST be output as `#identity-2`, the review MUST point at `#identity-2`, and the stored text MUST stay as it was

#### Scenario: Text with nothing to rename

- **WHEN** a page whose hand-added JSON-LD is written compactly with no id on the list is viewed
- **THEN** the stored text MUST stay byte for byte as it was written

### Requirement: Stored custom nodes never take the module's ids

When read, a top-level custom item stored before ids were reserved MUST keep
its output. An item with a page id (`#webpage`) was the page's own node, so
it MUST be left out, as MUST a second item with an id already used. An item
with another reserved id (a site id, the components' prefix, `#breadcrumb`)
MUST be read under an unreserved id (`#identity-2`, `#breadcrumb-2`), with
the references that reached it. Reading MUST NOT rewrite the stored text;
the next save stores the new ids.

#### Scenario: A stored item that takes the identity's id

- **WHEN** a value stored before ids were reserved holds a top-level item with the `@id` `#identity` and a review pointing at it, an item with the `@id` `#webpage`, and two items with the `@id` `#x`
- **THEN** the first item MUST be output as `#identity-2` and the review MUST point at `#identity-2`, the module's identity MUST be unchanged, the `#webpage` item MUST be left out, and only the first `#x` MUST be output

#### Scenario: A stored item that takes the breadcrumb's id

- **WHEN** a value stored before the breadcrumb trail was described holds a top-level item with the `@id` `#breadcrumb`, and another item whose `subjectOf` points at it
- **THEN** the item MUST be output as `#breadcrumb-2`, the reference MUST point at `#breadcrumb-2`, and the page's own trail, if it has one, MUST keep `#breadcrumb`
