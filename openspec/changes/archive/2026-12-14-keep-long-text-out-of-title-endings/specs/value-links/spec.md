## ADDED Requirements

### Requirement: The title ending's menu keeps long text out

At template scope, long text (a formatted text field or its summary) MUST NOT
be pickable as the title ending: it MUST wait in the ending's menu's last row
with "Too long for a title", and a filter that finds it MUST list it with that
reason.

#### Scenario: Long text in the ending's menu

- **WHEN** an editor opens the ending's menu on "Every Event", whose Description is a formatted text field
- **THEN** Description and Description › Summary MUST wait in the last row with "Too long for a title", picking either MUST change nothing, and Status MUST still be offered at the top

#### Scenario: Finding a long field

- **WHEN** an editor types "desc" in the ending's menu on "Every Event"
- **THEN** Description MUST be listed with "Too long for a title" and MUST NOT be pickable, and "Use “desc” as the ending" MUST still be last
