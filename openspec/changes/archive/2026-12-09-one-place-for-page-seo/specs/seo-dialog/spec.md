## MODIFIED Requirements

### Requirement: A page's description is Canvas's own field

At page scope the Description field MUST be Canvas's Page data description,
the only input an SEO editor has while Page data points to the dialog, and
it MUST NOT name Page data as another place to edit it. While it has focus,
the previews MUST follow it and nothing MUST be sent. On blur, or
Ctrl/Cmd+Enter, the text MUST be handed to Canvas once, which saves it with
Page data. When Canvas cannot take it, the field MUST return to Canvas's
value.

#### Scenario: Typing a description

- **WHEN** an editor types a new description and leaves the field
- **THEN** Canvas's Page data description MUST hold the text, and Canvas MUST save it at most twice, never once per key

#### Scenario: One place for the description

- **WHEN** an editor with `edit canvas metatag` focuses a page's typed description
- **THEN** the field MUST NOT say "Also in Page data", and its screen reader description MUST be "Saved and translated with the page."

#### Scenario: A template's description

- **WHEN** the target is a content type
- **THEN** its description MUST be a value of the template, like its title
