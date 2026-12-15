# project-health Specification

## Purpose
How Canvas Metatag is updated, packaged and checked as a project: update
policy, release packaging and supported Canvas versions.

## Requirements

### Requirement: Updates start at the first release

Canvas Metatag and Canvas Metatag AI MUST each list every update they removed
in their `hook_removed_post_updates()`, with `1.0.0-alpha1` as the version
that removed it. A fresh install MUST then have no pending update. Core's
update check reads that list: on a site that never ran a removed update,
the update requirements report an error naming the module and the missing
update. update.php refuses to continue; drush reports the error and asks
whether to continue.

#### Scenario: A fresh install

- **WHEN** Canvas Metatag is installed, with or without Canvas Metatag AI
- **THEN** `drush updatedb:status` MUST report no update of either module, and the removed updates MUST be recorded as run

#### Scenario: A development copy that missed an update

- **WHEN** a site's record of run updates lacks `canvas_metatag_post_update_values_as_parts`
- **THEN** Canvas Metatag's list of removed updates MUST hold `canvas_metatag_post_update_values_as_parts` with 1.0.0-alpha1, so core's update requirements report "Missing updates for: Canvas Metatag" as an error naming that update: update.php refuses to continue, and drush reports it and asks whether to continue

#### Scenario: A site that ran every removed update

- **WHEN** a site that ran all eight removed Canvas Metatag updates gets this code
- **THEN** the removed updates MUST all be recorded as run, so the database update reports no Canvas Metatag update to run and none missing
