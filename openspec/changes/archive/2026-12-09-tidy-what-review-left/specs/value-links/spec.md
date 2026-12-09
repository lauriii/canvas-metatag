## MODIFIED Requirements

### Requirement: A box keeps one layout per kind of field

A one-line value (a title) MUST show its source before its value on one line,
one control high, its source never squeezed by a long value and whole up to
three fifths of the line; any other value MUST show its source over its value,
never shorter than the input it turns into. Beside another detail neither line
MUST wrap or move with focus: the path MUST give way from its start, keeping
the field it ends at in sight, and the value MUST be cut at its end, both
whole in its description and tooltip.

#### Scenario: Linked a pair of details

- **WHEN** "Every Event"'s Venue and Street address, side by side, are linked to Venue › Title and Venue › Street address
- **THEN** each box MUST show its path over its value, the path giving way from its start so that "City" or "Street address" stays, the value cut at its end, and focusing a box MUST NOT change its height

#### Scenario: A long title at rest

- **WHEN** "Every Article"'s title follows its default and the previewed article's title is longer than the box
- **THEN** the box MUST show the whole tag "Default" and cut only the title

#### Scenario: The Event template's title in a narrow dialog

- **WHEN** "Every Event"'s title follows its default, previewing "Latte art evening", in a dialog 420 px wide or in one half its normal width (200 % zoom)
- **THEN** the title's box MUST show the whole tag "Default" beside the event's title, and only the title MAY be cut

#### Scenario: Every one-line box

- **WHEN** the search title, the social title, "Stop showing after" or an Other tags row's Content or Address is a one-line box, following its default or linked to a field whose label, with its link icon, fits in three fifths of the line
- **THEN** its tag MUST show whole, with its link icon when linked

#### Scenario: A one-word label in a narrow dialog

- **WHEN** "Every Event"'s title is linked to Summary in a dialog half its normal width (200 % zoom)
- **THEN** its tag MUST show "Summary" whole beside its link icon, and only the value MAY be cut

#### Scenario: A long field label

- **WHEN** a one-line box is linked to a field whose label, with its link icon, is wider than three fifths of the line, such as "Page address" in an Other tags row at 200 % zoom
- **THEN** its tag MUST end in an ellipsis beside its link icon, the value MUST keep two fifths of the line, and the whole label MUST be in the box's tooltip and description
