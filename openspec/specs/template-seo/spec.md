# template-seo

## Purpose

Let a site builder set the search, social and structured data values of every
node of a content type ("Every Article") in that type's Full content template,
bound to the type's own fields, previewed with a real node, and published
together with the template. Every node of the type uses them; there is no
per-node override. How values reach the draft is draft-writes; how they become
the head is head-output.

## Requirements

### Requirement: Only the Full content template of a node type has SEO settings

Type-level settings MUST exist only for a node type's content template in the
`full` view mode. A write or a state request for any other template MUST be
answered with 404 `not_found` and MUST write nothing. The dialog names this
scope "Every" plus the content type's label (seo-dialog).

#### Scenario: A teaser template

- **WHEN** a write targets the Article type's teaser template
- **THEN** the system MUST answer 404 `not_found` and the template MUST get no draft

### Requirement: Type values are a setting of the template

A content type's values MUST be stored as a third-party setting of its Full
content template, and MUST export and import with it as configuration. A type
MAY set a title and its ending, a description of at most 1000 characters, social
title, description and image, robots directives and a structured data type with
its details and custom JSON-LD, by the rules of a page (page-seo). It MUST NOT
set a canonical: a node's canonical is its own address. Type values MUST be the
same in every language.

#### Scenario: Export and import

- **WHEN** a template's setting is exported, removed on the site, and the configuration is imported
- **THEN** the setting MUST be back, and the template MUST be valid

#### Scenario: A linked value

- **WHEN** a template write links the description to Summary
- **THEN** the template's setting MUST hold the link, as configuration that validates

#### Scenario: A canonical sent for a type

- **WHEN** a template write includes a canonical
- **THEN** the system MUST refuse it with "This setting is not available here."

### Requirement: The stored setting is always valid configuration

Empty values MUST NOT be stored, and clearing every value MUST remove the
setting. "No ending" MUST be stored, as an empty typed ending. The stored
setting MUST stay valid configuration for any text, including emoji sequences,
joiners and direction marks, for a broken link, and for a composition with
spaces between its fields or a broken field in it, so that a Canvas publish of
the template never fails on it.

#### Scenario: Clearing everything

- **WHEN** an editor removes every type-level value
- **THEN** the template's draft MUST carry no setting of the module

#### Scenario: Unusual text

- **WHEN** a template's title holds a joined emoji and its description a non-joiner and a direction mark, and the template is published
- **THEN** the publish MUST succeed and the stored template MUST validate

#### Scenario: A broken link

- **WHEN** a template whose description links to a deleted field is published
- **THEN** the publish MUST succeed and the stored template MUST validate

#### Scenario: A composition

- **WHEN** a template whose title is First name, " ", Last name, with `field_last_name` deleted, is published and its configuration exported and imported
- **THEN** the publish and the import MUST succeed, the stored template MUST validate, and the space MUST still be there

### Requirement: A malformed composition fails validation

A malformed composition MUST fail validation of the template's configuration,
as Canvas, recipes and configuration validation run it, naming the
configuration and the path: a part with more than one key, a nested or empty
list of parts, more than eight fields and facts, or a fact that does not fit
text.

#### Scenario: A malformed composition

- **WHEN** a template whose title is a list of parts in which one part has both `text` and `fact` is validated
- **THEN** validation MUST fail with a violation at that part's path

### Requirement: Values are previewed with a node of the type

The dialog MUST preview type values, and resolve its output, with the node the
Canvas template editor previews, in the language negotiated for the request.
That node MUST be of the template's content type. When the editor picks another
node to preview, the dialog MUST follow it, including the values shown in
linked boxes and in the link menu.

#### Scenario: Switching the preview node

- **WHEN** the editor switches the template preview to another article
- **THEN** the dialog's caption, previews, linked boxes and link menu MUST show that article's title and field values

#### Scenario: A node of another type

- **WHEN** the state of the Article template is asked for with a node of another type, or a node that does not exist
- **THEN** the system MUST answer 404 `not_found`

### Requirement: Values go live when the template is published

Type values MUST live in the template's Canvas draft until the template is
published in Canvas, and MUST show in "Review changes" with the template.
Publishing MUST store them with the template and MUST enable the template. Only
an enabled template MUST give its nodes the module's head (head-output); a
template that was never published MUST affect only previews (headless-head).
Every node of the type MUST use the published values, each with its own field
values.

#### Scenario: Publishing

- **WHEN** an editor publishes the Article template with type values
- **THEN** the template MUST be enabled and hold the values, the draft MUST be gone, and each article's head MUST come from its own fields

### Requirement: The dialog edits the stored setting, the output uses overrides

The dialog's values and writes MUST use the template's stored setting, without
configuration overrides. The head and the dialog's output MUST use the setting
with configuration overrides applied.

#### Scenario: A configuration override of the title

- **WHEN** `settings.php` overrides the Article template's title ending
- **THEN** the dialog's field MUST show the stored ending, and the dialog's output and the head MUST use the override

### Requirement: Uninstalling keeps template drafts usable

Uninstalling the module MUST remove its setting from every stored template and
from every template draft. A template draft MUST keep its layout work and its
client id. A template without a setting of the module MUST keep its draft
untouched. During a configuration import the stored templates MUST be left to
the import; only the drafts MUST be cleaned.

#### Scenario: A template with a draft

- **WHEN** the module is uninstalled while a template has a draft with layout changes and type values
- **THEN** the draft MUST still hold the layout changes, MUST NOT hold the type values, and the stored template MUST NOT depend on the module

### Requirement: Values are readable without a node to preview

The state of a type's Full content template MUST be available without a
preview node. It MUST then hold the template's values, its draft for users with
update access, the type's vocabulary without values, no preview and no output.

#### Scenario: A type with no content

- **WHEN** the state of the Announcement template is asked for without a preview node and the type has no content
- **THEN** the system MUST answer with the template's values, `preview: null` and `resolved: null`

#### Scenario: Another template without a node

- **WHEN** the state of the Article teaser template, or of the Full content template of a type that has none, is asked for without a preview node
- **THEN** the system MUST answer 404 `not_found`

### Requirement: Deleting a linked field leaves the template alone

A template's links MUST NOT make the template depend on the fields they link
to. Deleting a linked field MUST NOT change, disable or delete the template or
its draft; the link MUST become broken (dynamic-values).

#### Scenario: Deleting the summary field

- **WHEN** the Article template links its description to Summary and `field_summary` is deleted
- **THEN** the template MUST still exist with its layout, its values and its enabled state, and its description link MUST be reported as broken

### Requirement: A type may set other tags and a stop date

A content type MAY set other tags (other-tags) and a stop date, stored in the
template's setting and published with it. The stop date MAY be typed or linked
to a date field of the type (value-links), never to a page date fact: First
published and Last updated are always past. Both MUST be the same in every
language.

#### Scenario: A stop date linked to a field

- **WHEN** "Every Event" links the stop date to End date and the template is published
- **THEN** each event's robots MUST carry its own End date as `unavailable_after`

#### Scenario: A link to a field that is not a date

- **WHEN** a template write links the stop date to a text field
- **THEN** the system MUST refuse `expires`

#### Scenario: A link to a page date fact

- **WHEN** a template write links the stop date to First published or Last updated
- **THEN** the system MUST refuse `expires` with "Choose a field from the list.", and a stored one MUST be left out on output

#### Scenario: Rows in the draft

- **WHEN** an editor adds a row to "Every Article" and has not published the template
- **THEN** visitors MUST NOT get the row, and the editor's previews and Output MUST show it
