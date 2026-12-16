## ADDED Requirements

### Requirement: A write takes no long text as the title ending

A template write MUST refuse a title ending set to long text: a link to a
formatted text field or its summary with "Choose a field from the list.", and
the Description fact with "Choose a value from the list."

#### Scenario: Long text as the title ending

- **WHEN** a template write links "Every Event"'s title ending to its Description, a formatted text field
- **THEN** the system MUST refuse `title_end` with "Choose a field from the list.", and the template MUST keep the ending it had
- **AND** a template write that sets the title ending to the Description fact MUST be refused on `title_end` with "Choose a value from the list."
- **AND** a write that links the ending to Performers › Title, or links the title or the description whole to Description, MUST be accepted
