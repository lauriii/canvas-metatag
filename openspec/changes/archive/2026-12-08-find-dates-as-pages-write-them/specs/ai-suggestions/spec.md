## ADDED Requirements

### Requirement: The shipped search prompt fits one desktop line

The shipped search result prompt MUST ask for a description of 120 to 145
characters, so that a suggestion fits one desktop result line and the dialog
does not ask to shorten it. On update, a site whose default search prompt
still holds the previously shipped text MUST get the new text. A prompt a site
has edited MUST be left as it is.

#### Scenario: A new install

- **WHEN** canvas_metatag_ai is enabled
- **THEN** the default search result prompt MUST ask for "description: 120 to 145 characters"

#### Scenario: An unchanged prompt on update

- **WHEN** a site's default search result prompt is the text shipped before, asking for 120 to 155 characters, and the site runs its updates
- **THEN** the prompt MUST ask for 120 to 145 characters, and every other line MUST be unchanged

#### Scenario: An edited prompt on update

- **WHEN** a site builder has changed the default search result prompt and the site runs its updates
- **THEN** the prompt MUST keep the site builder's text
