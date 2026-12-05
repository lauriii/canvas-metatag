## ADDED Requirements

### Requirement: The content API carries the page's breadcrumb trail

Where the module gives the head of owned content, the content API response
MUST also carry a `breadcrumb` member, right after `head`: the crumbs of the
`BreadcrumbList` that ships in `head.script`, in order, each with exactly the
keys `name` and `url`, `url` on the public base as the head's other addresses
are. Without that list it MUST be an empty list. Where the response keeps
Canvas's own head it MUST NOT carry the member.

#### Scenario: A page two levels down

- **WHEN** a frontend requests `/shop/lamps` through the content API, a page under `/shop`
- **THEN** `breadcrumb` MUST be `[{"name": "Home", "url": "{base}/"}, {"name": "Shop", "url": "{base}/shop"}]` on the frontend's public base, the same crumbs as the `BreadcrumbList` in `head.script`

#### Scenario: A top-level page

- **WHEN** a frontend requests a page whose trail is only "Home"
- **THEN** `breadcrumb` MUST be an empty list

#### Scenario: A last crumb without an address

- **WHEN** a breadcrumb builder gives the current page as a last crumb without a link
- **THEN** that crumb's `url` MUST be null

#### Scenario: A crumb to another site

- **WHEN** a contributed breadcrumb builder gives a crumb that links to another site
- **THEN** that crumb's `url` MUST be its own address, as in the `BreadcrumbList`

#### Scenario: Structured data left out

- **WHEN** a page's structured data cannot be written out as JSON and is left out of `head.script`
- **THEN** `breadcrumb` MUST be an empty list

#### Scenario: A response that keeps Canvas's head

- **WHEN** a frontend requests the login page through the content API
- **THEN** the response MUST NOT carry `breadcrumb`

## MODIFIED Requirements

### Requirement: The rest of the response is untouched

Everything in the response other than `head` and the `breadcrumb` member
after it MUST be byte for byte what Canvas answers without the module. An
empty JSON object anywhere in Canvas's response MUST stay an object.

#### Scenario: The same response around the head

- **WHEN** a frontend requests an owned page, once with the module's head and once with Canvas's own after a failure
- **THEN** everything before `head` and after `breadcrumb` MUST be the same bytes as the response's around Canvas's `head`

#### Scenario: An empty object

- **WHEN** Canvas's response holds an empty JSON object
- **THEN** the response MUST carry it as `{}`, never as `[]`

### Requirement: Page addresses on a host no visitor reaches are left out

When the public base comes from the setting or a frontend and is on a
non-public host (see "Hosts no visitor reaches"), and Drupal's own host is
not a development host, the head MUST carry no canonical, `og:url`, hreflang
or JSON-LD script, in coupled and headless output alike, the content API's
`breadcrumb` MUST be an empty list, and the dialog's report MUST carry
`unaddressed`.

#### Scenario: A development frontend in production

- **WHEN** a page is fetched through the content API at `https://cms.example.com`, no public base is set, and the first frontend is `http://localhost:3000`
- **THEN** its head MUST carry no canonical, `og:url`, hreflang or JSON-LD script, and MUST keep its title, description and `og:image`, and its `breadcrumb` MUST be an empty list

#### Scenario: A development site

- **WHEN** the same page is fetched at `https://cms.example.test`
- **THEN** its canonical MUST be on `http://localhost:3000`

#### Scenario: Plain http on a public host

- **WHEN** the first frontend is `http://www.example.com` and the page is fetched at `https://cms.example.com`
- **THEN** its canonical MUST be on `http://www.example.com`
