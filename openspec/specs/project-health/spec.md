# project-health Specification

## Purpose
How Canvas Metatag is kept as a project: which of its parts a release keeps
working, and which are internal and may change in any release.

## Requirements

### Requirement: Every PHP class is internal

Every class, interface, trait and enum in Canvas Metatag and Canvas Metatag
AI MUST be marked `@internal` in its docblock. The public PHP surface is the
module's hooks.

#### Scenario: A class without the mark

- **WHEN** a class is added under `src/` or `modules/canvas_metatag_ai/src/` without `@internal` in its docblock
- **THEN** the unit tests MUST fail and name the file

### Requirement: The stable surface is written down

`canvas_metatag.api.php` MUST have a "Stable surface" section listing what a
release keeps working within a major version. It MUST say that, within a
major version, these only gain optional parts and that removals and renames
wait for the next major version, and that stored data, in configuration or
in a page's field, changes only through an update hook that the CHANGELOG
names. It MUST say that everything else is not an API and may change in any
release.

#### Scenario: Reading the stable surface

- **WHEN** a developer reads `canvas_metatag.api.php`
- **THEN** its "Stable surface" section MUST list the two hooks with their arguments, the content API's `head` and `breadcrumb` members (as `docs/developers.md`, "Headless delivery", describes them), the configuration `canvas_metatag.site` and the content template setting `canvas_metatag` as their schema describes them, the `canvas_metatag_public_base` setting, the three permission machine names, the drush command `canvas-metatag:vocabulary` and the route `canvas_metatag.settings`
- **AND** it MUST say that these only gain optional parts within a major version, and that removals and renames wait for the next one
- **AND** it MUST say that PHP classes and services and the dialog's `/canvas-metatag/api/*` routes are not part of it, and that the JSON stored in a page's `canvas_metatag` field is not an API: code reads a page's values from the head

### Requirement: The head alter says what it keeps

The documentation of `hook_canvas_metatag_head_alter()` MUST say which rows
the module keeps, that a text title from the hook replaces the module's
title, and that changes to `script` are undone. It MUST tell apart the two
kinds of rows that are left out: a row that is not a plain element is left
out and logged, and a `meta` row with empty content or a `link` row without
an absolute http(s) address is left out without a log entry.

#### Scenario: What the head alter keeps

- **WHEN** a developer reads the documentation of `hook_canvas_metatag_head_alter()`
- **THEN** it MUST say that a text title replaces the module's title and that `script` is restored, and it MUST NOT call the hook trusted code
- **AND** it MUST say that a row that is not a list of attributes, a row with an attribute that is not text, an attribute name that does not start with a lowercase letter or holds anything but lowercase letters, `:` and `-`, a name starting with `on`, a `meta` row without `name` or `property` or a `link` row without `rel` is left out and logged once per request
- **AND** it MUST say that a `meta` row with empty content or a `link` row without an absolute http(s) address is left out without a log entry, and so is the whole of a `meta` or `link` that is not a list
