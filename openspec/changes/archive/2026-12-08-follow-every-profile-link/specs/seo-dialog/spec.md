## MODIFIED Requirements

### Requirement: An action bar only when a button is needed

An action bar MUST float over the end of the view only while a button is needed
(Undo, Show, Try again, Discard, Save, Hide site) or a passing message is shown.
A jump's "Moved to" message MUST NOT show it, nor hide a button that is needed.
When a pressed button goes away, focus MUST move to the button now in its
place, else to the scope button from the bar, or to the first field from a
notice.

#### Scenario: Nothing to do

- **WHEN** a page's settings match the published page
- **THEN** no action bar MUST be shown

#### Scenario: A fix that moves to its field

- **WHEN** a fix in Checks changes Site and moves to the field it changed
- **THEN** Discard and Save MUST show at once, with the field focused

### Requirement: Refused fields keep what was typed

When the server refuses a field, the field MUST show the reason as an alert and
keep the typed text, while the field is written at its last saved value
(draft-writes). The status MUST count the fields that need attention, with
"Show" leading to the first.

#### Scenario: One invalid field among valid ones

- **WHEN** an editor types an unknown value into the title and changes the description
- **THEN** the description MUST be saved, the title MUST show why it was refused, and the status MUST say "1 field needs attention · other changes saved"

#### Scenario: The same refusal again

- **WHEN** a write is refused again for the same fields
- **THEN** the status MUST say "· other changes not saved"

#### Scenario: Two refused lines of one field

- **WHEN** two lines of Profiles are refused
- **THEN** the status MUST say "1 field needs attention", since it counts fields, not lines
