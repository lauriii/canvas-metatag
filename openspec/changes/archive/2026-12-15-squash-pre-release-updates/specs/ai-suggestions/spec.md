## REMOVED Requirements

### Requirement: The shipped search prompt fits one desktop line

**Reason**: Its second half and two of its scenarios described the update
that refreshed a prompt still holding the text shipped before. No release
shipped that earlier text, so the update is deleted and listed in
`canvas_metatag_ai_removed_post_updates()`. What the shipped prompt asks for
stays, as "The shipped search prompt asks for one desktop line".

**Migration**: None for released sites. A development copy that never ran
the update is reinstalled (project-health "Updates start at the first
release").

## ADDED Requirements

### Requirement: The shipped search prompt asks for one desktop line

The shipped search result prompt MUST ask for a description of 120 to 145
characters, so that a suggestion fits one desktop result line and the dialog
does not ask to shorten it.

#### Scenario: A new install

- **WHEN** canvas_metatag_ai is enabled
- **THEN** the default search result prompt MUST ask for "description: 120 to 145 characters"
