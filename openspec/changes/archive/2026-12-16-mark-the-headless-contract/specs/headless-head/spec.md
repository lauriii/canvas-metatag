## ADDED Requirements

### Requirement: The module's member marks its head and names its contract

Where the module gives the head, the content API response MUST carry a
`canvasMetatag` object with exactly the keys `contract` and `breadcrumb`, and `contract` MUST be the integer `1`. Where the response
keeps Canvas's own head, it MUST NOT carry `canvasMetatag`, so a frontend can
tell from the member alone whose head it has. The module MUST NOT add a
response header for it.

#### Scenario: An owned page

- **WHEN** a frontend requests a Canvas page the module owns through the content API
- **THEN** the response's members MUST be `content`, `head`, `canvasMetatag`, `route` and `context`, in that order
- **AND** `canvasMetatag` MUST be `{"contract": 1, "breadcrumb": []}` for a top-level page

#### Scenario: A draft preview

- **WHEN** a preview token asks for a page that has a draft
- **THEN** the response MUST carry `canvasMetatag` with `contract` `1`

#### Scenario: Canvas's own head

- **WHEN** a frontend requests the login page, or a preview asks for the `teaser` view mode of an owned node
- **THEN** the response MUST NOT carry `canvasMetatag`

#### Scenario: A failure

- **WHEN** the resolver throws for a page
- **THEN** the response MUST NOT carry `canvasMetatag`

### Requirement: A JSON Schema describes the headless contract

`docs/headless.schema.json` MUST describe a content API response that carries
the module's head: `head` with exactly `title`, `meta`, `link` and `script`,
and the `canvasMetatag` member with `contract` `1` and its crumbs. It MUST
allow members that a later release may add to `canvasMetatag`, to a crumb or
to a `head` row, and more rows in `head.meta`, `head.link` and
`head.script`.

#### Scenario: The schema accepts the module's responses

- **WHEN** the content API responses for an owned top-level page, for an owned page with a two-crumb trail (`/shop/lamps`) and for a preview of an owned node shown through its template are validated against `docs/headless.schema.json`
- **THEN** each MUST be valid

#### Scenario: The schema refuses a broken promise

- **WHEN** a response is validated that has `canvasMetatag.contract` `2`, a fifth key in `head`, a `head` without `script`, a crumb without `url`, or no `canvasMetatag`
- **THEN** it MUST be invalid

#### Scenario: The schema allows an addition

- **WHEN** a response is validated whose `canvasMetatag` holds a member besides `contract` and `breadcrumb`, or whose `head.script` holds a second entry
- **THEN** it MUST be valid

### Requirement: The recipe's example types the member

The example file of the `headless-next` recipe MUST export a type for the
`canvasMetatag` member and a type for a page that may carry it.

#### Scenario: The example's type

- **WHEN** the recipe's example folder is type-checked with its pinned packages
- **THEN** it MUST pass, and its file MUST export `CanvasMetatag`, with `contract` typed as `1` and each crumb as a `name` string and a `url` string or null, and `CanvasMetatagPage`, the SDK's `Page` with an optional `canvasMetatag`

### Requirement: The headless documentation states the contract

The headless documentation (the README's "Headless delivery" section, or the
developer guide it moves to) MUST have a "Contract (version 1)" part that
says what contract 1 promises, what changes the number and what does not,
which surfaces are not part of it, and where the schema and the type are.

#### Scenario: The documentation

- **WHEN** a developer reads the headless documentation
- **THEN** its "Contract (version 1)" part MUST list the keys of `head` and of `canvasMetatag`, and say that a response without `canvasMetatag` carries Canvas's own head
- **AND** it MUST say that a new optional member or a new head row keeps the number, and that a change to those keys, to their meaning or to when the member is present changes it
- **AND** it MUST say that `/canvas-metatag/api/*` is the dialog's API, answers only a logged-in browser session and is not part of the contract, and it MUST link the schema and the example's type

## MODIFIED Requirements

### Requirement: The rest of the response is untouched

Everything in the response other than `head` and the `canvasMetatag` member
after it MUST be byte for byte what Canvas answers without the module. An
empty JSON object anywhere in Canvas's response MUST stay an object.

#### Scenario: The same response around the head

- **WHEN** a frontend requests an owned page, once with the module's head and once with Canvas's own after a failure
- **THEN** everything before `head` and after `canvasMetatag` MUST be the same bytes as the response's around Canvas's `head`

#### Scenario: An empty object

- **WHEN** Canvas's response holds an empty JSON object
- **THEN** the response MUST carry it as `{}`, never as `[]`

### Requirement: Page addresses on a host no visitor reaches are left out

When the public base comes from the setting or a frontend and is on a
non-public host (see "Hosts no visitor reaches"), and Drupal's own host is
not a development host, the head MUST carry no canonical, `og:url`, hreflang
or JSON-LD script, in coupled and headless output alike, the content API's
`canvasMetatag.breadcrumb` MUST be an empty list, and the dialog's report
MUST carry `unaddressed`.

#### Scenario: A development frontend in production

- **WHEN** a page is fetched through the content API at `https://cms.example.com`, no public base is set, and the first frontend is `http://localhost:3000`
- **THEN** its head MUST carry no canonical, `og:url`, hreflang or JSON-LD script, and MUST keep its title, description and `og:image`, and its `canvasMetatag.breadcrumb` MUST be an empty list

#### Scenario: A development site

- **WHEN** the same page is fetched at `https://cms.example.test`
- **THEN** its canonical MUST be on `http://localhost:3000`

#### Scenario: Plain http on a public host

- **WHEN** the first frontend is `http://www.example.com` and the page is fetched at `https://cms.example.com`
- **THEN** its canonical MUST be on `http://www.example.com`

### Requirement: The content API carries the page's breadcrumb trail

Where the module gives the head of owned content, the content API response's
`canvasMetatag` member MUST carry the page's trail as `breadcrumb`: the
crumbs of the `BreadcrumbList` that ships in `head.script`, in order, each
with exactly the keys `name` and `url`, `url` on the public base as the
head's other addresses are. Without that list it MUST be an empty list. The
module MUST NOT add a top-level `breadcrumb` member.

#### Scenario: A page two levels down

- **WHEN** a frontend requests `/shop/lamps` through the content API, a page under `/shop`
- **THEN** `canvasMetatag.breadcrumb` MUST be `[{"name": "Home", "url": "{base}/"}, {"name": "Shop", "url": "{base}/shop"}]` on the frontend's public base, the same crumbs as the `BreadcrumbList` in `head.script`
- **AND** the response MUST NOT carry a top-level `breadcrumb`

#### Scenario: A top-level page

- **WHEN** a frontend requests a page whose trail is only "Home"
- **THEN** `canvasMetatag.breadcrumb` MUST be an empty list

#### Scenario: A last crumb without an address

- **WHEN** a breadcrumb builder gives the current page as a last crumb without a link
- **THEN** that crumb's `url` MUST be null

#### Scenario: A crumb to another site

- **WHEN** a contributed breadcrumb builder gives a crumb that links to another site
- **THEN** that crumb's `url` MUST be its own address, as in the `BreadcrumbList`

#### Scenario: Structured data left out

- **WHEN** a page's structured data cannot be written out as JSON and is left out of `head.script`
- **THEN** `canvasMetatag.breadcrumb` MUST be an empty list

#### Scenario: A response that keeps Canvas's head

- **WHEN** a frontend requests the login page through the content API
- **THEN** the response MUST NOT carry `canvasMetatag`
