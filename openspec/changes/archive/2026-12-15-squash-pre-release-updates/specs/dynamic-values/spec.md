## REMOVED Requirements

### Requirement: Values stored in the earlier form are converted by an update

**Reason**: The brace form was only ever stored by development copies. No
release shipped it, so no site needs the conversion. The update and its
converter (`src/Legacy.php`) are deleted. The update's name is listed in
`canvas_metatag_removed_post_updates()`, so on a development copy that never
ran it the database update reports it as missing, an error, instead of
showing brace text without a word.

**Migration**: None for released sites. A development copy that never ran
the update is reinstalled (project-health "Updates start at the first
release").

### Requirement: A conversion logs what it loses and keeps drafts

**Reason**: It described the logging and draft handling of the brace
conversion, which is removed with its update.

**Migration**: None. See "Values stored in the earlier form are converted by
an update".

## MODIFIED Requirements

### Requirement: A field link is stored as a Canvas field source

A template's field link, alone or as a part of a composition, MUST be stored
as a Canvas entity-field prop source, `{sourceType: entity-field, expression}`,
in the form Canvas itself writes, with no adapter. A composition MUST be a list
of parts and MUST NOT be stored as a Canvas adapted source or as a string.
When Canvas deprecates a stored form, a module update MUST convert the stored
links, in compositions too.

#### Scenario: Exporting a template

- **WHEN** the Article template links its description to Summary and its configuration is exported
- **THEN** the description MUST be `source` with `sourceType: entity-field` and the expression Canvas uses for the value of `field_summary` on Article

#### Scenario: Links made before sources

- **WHEN** the database is updated on a development copy whose templates still use whole `{field.NAME}` values because it never ran `canvas_metatag_post_update_values_as_parts`
- **THEN** Canvas Metatag's list of removed updates MUST hold that update with 1.0.0-alpha1, so core's update requirements report "Missing updates for: Canvas Metatag" as an error naming that update: update.php refuses to continue, and drush reports it and asks whether to continue (project-health "Updates start at the first release")

#### Scenario: Exporting a composed title

- **WHEN** "Every Event"'s title is Title, " in ", Venue › City, and its configuration is exported
- **THEN** the title MUST be `parts` holding `fact: title`, `text: ' in '`, and `source` with `sourceType: entity-field` and Canvas's expression for the venue's city, in that order
