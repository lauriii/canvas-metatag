## MODIFIED Requirements

### Requirement: Hand-added links that can't fill are listed

A field or media name inside other text in a hand-added item MUST be listed
to improve with "This name is only filled when it is the whole value." A
hand-added value left out because its link is empty, hidden or gone for the
item being checked MUST be listed to improve with its path, leading to that
row in "Add your own JSON-LD". An address that holds such a name MUST NOT
also be listed as one that needs a full address: one cause, one row.

#### Scenario: A byline inside text

- **WHEN** a template's hand-added item has `"name": "By {field.field_byline}"`
- **THEN** Checks MUST list it to improve with that sentence

#### Scenario: A field name inside an address

- **WHEN** a template's hand-added item has `"url": "{field.field_tickets}/x"`
- **THEN** Checks MUST list it to improve with "This name is only filled when it is the whole value.", and MUST NOT list "Use a full address for “{field.field_tickets}/x”"

#### Scenario: A review without a score

- **WHEN** the previewed book review has no Score and its hand-added rating links to it
- **THEN** "No Score for this book review, so its rating is left out." MUST be listed to improve
