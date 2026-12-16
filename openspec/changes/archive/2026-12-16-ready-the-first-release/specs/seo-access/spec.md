## ADDED Requirements

### Requirement: The configure page needs the administrative permission

`GET /admin/config/search/seo`, the configure page (site-seo "Site settings
have a configure page"), MUST require `administer canvas metatag`.

#### Scenario: The configure page without the administrative permission

- **WHEN** a user with `edit canvas metatag` only opens `/admin/config/search/seo`
- **THEN** the system MUST deny it with 403

### Requirement: Writing the stored overrides through an API needs the edit permission

Writing a Canvas page's stored `canvas_metatag` field through JSON:API or core
REST MUST require `edit canvas metatag`: a request that sets it without that
permission MUST be refused and MUST store nothing, while the same request
without the field is not affected.

#### Scenario: A JSON:API write without the permission

- **WHEN** a user who may update a Canvas page, without `edit canvas metatag`, sends a JSON:API PATCH that sets the page's `canvas_metatag` attribute
- **THEN** the system MUST answer 403, and the stored value MUST be unchanged

#### Scenario: A JSON:API write with the permission

- **WHEN** a user who may update the page and has `edit canvas metatag` sends the same PATCH
- **THEN** the system MUST answer 200 and store the value

#### Scenario: A JSON:API write of other fields

- **WHEN** a user who may update the page, without `edit canvas metatag`, sends a JSON:API PATCH that changes only the page's title
- **THEN** the system MUST answer 200 and store the title

#### Scenario: A REST write without the permission

- **WHEN** a user who may update a Canvas page, without `edit canvas metatag`, writes its `canvas_metatag` field through a core REST resource
- **THEN** field edit access MUST be forbidden, which REST checks before it saves

## MODIFIED Requirements

### Requirement: The stored overrides are not public

Viewing the stored `canvas_metatag` field of a Canvas page, for example through
JSON:API, MUST require one of the two permissions. Other than through JSON:API
and core REST, editing the field MUST NOT be restricted by this module, so
that Canvas can publish a page whose SEO value was changed by someone without
the SEO permissions. Whatever is stored by any route MUST be cleaned again
before it is rendered.

#### Scenario: Reading the field without a permission

- **WHEN** a user with neither permission reads a page's `canvas_metatag` field through an entity API
- **THEN** field view access MUST be forbidden, cached per permissions

#### Scenario: Canvas publishes a changed value

- **WHEN** a publisher without either SEO permission publishes a page whose draft has an SEO value an SEO editor changed
- **THEN** Canvas MUST publish it, and the new value MUST be stored

#### Scenario: A value stored around the API

- **WHEN** custom code stores a page value with an unknown key, a `javascript:` canonical and a robots limit of 5000
- **THEN** the head MUST leave each of them out and keep the valid values
