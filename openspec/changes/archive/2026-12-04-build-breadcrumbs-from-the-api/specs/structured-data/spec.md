## RENAMED Requirements

- FROM: `### Requirement: A breadcrumb trail is described where it shows`
- TO: `### Requirement: Every page describes its place in the site`

## MODIFIED Requirements

### Requirement: Every page describes its place in the site

The graph of every page but the front page MUST carry a `BreadcrumbList` of
the trail Drupal's breadcrumb builder gives for the page's own address, as an
anonymous visitor gets it, in the page's language, whatever renders on the
page: each item with its position, name and absolute address on the public
base (only the last MAY have none), referenced by the page node as
`breadcrumb`. With fewer than two items, or a trail that would make the head
expire, there MUST be none.

#### Scenario: A page without one

- **WHEN** a page at `/shop/lamps/oak` places no breadcrumb component and Drupal's builder gives "Home › Shop › Lamps" (the current page is not a crumb)
- **THEN** the graph MUST have a `BreadcrumbList` at `/shop/lamps/oak#breadcrumb` with three items, each with an absolute `item` on the public base, and the page node MUST reference it as `breadcrumb`

#### Scenario: A page with a breadcrumb

- **WHEN** the same page also renders Drupal's breadcrumb block around it
- **THEN** its graph MUST have the same one `BreadcrumbList`

#### Scenario: A node through its template

- **WHEN** an article at `/shop/lamps/review` is shown through a content template that places no breadcrumb
- **THEN** its graph MUST have the trail "Home › Shop › Lamps"

#### Scenario: A trail whose last crumb has no link

- **WHEN** a breadcrumb builder gives "Home", a crumb without a link, a crumb without a name, a crumb on another site and the current page as a last crumb without a link
- **THEN** the trail MUST be "Home", the crumb on another site with its own address, and the last item with its name and no `item`

#### Scenario: A draft with a new address

- **WHEN** an editor previews an unpublished page whose draft has the alias `/shop/lamps/brass`, not saved yet
- **THEN** its trail MUST be the one that address gets: "Home › Shop › Lamps"

#### Scenario: A top-level page

- **WHEN** the builder gives a page at `/shop` a trail of only "Home"
- **THEN** the graph MUST have no `BreadcrumbList` and the page node no `breadcrumb`

#### Scenario: The front page

- **WHEN** a page at `/shop/lamps/oak` is made the front page
- **THEN** the graph MUST have no `BreadcrumbList` and the page node no `breadcrumb`

#### Scenario: A translation

- **WHEN** the French translation of a page is resolved from a request in English, also where the session decides the language before the address
- **THEN** its trail MUST have the French names and the French addresses, and the request's languages MUST be left as they were

#### Scenario: What an editor may see

- **WHEN** an editor who may see an unpublished parent page resolves a page under it
- **THEN** the trail MUST be the one an anonymous visitor gets, without that parent, and the head MUST NOT vary by user

#### Scenario: A builder that fails

- **WHEN** the breadcrumb builder throws for a page
- **THEN** the head MUST carry everything else, with no `BreadcrumbList`, and the failure MUST be logged and reported to the dialog as the breadcrumb trail's

#### Scenario: A trail that expires

- **WHEN** a contributed breadcrumb builder gives a trail with a max-age of 60 seconds
- **THEN** the graph MUST have no `BreadcrumbList`, the head MUST NOT expire, and the dialog MUST get the trail as skipped for its cacheability

#### Scenario: A parent published again

- **WHEN** a page's parent is unpublished, the page's head is built without it, and the parent is published
- **THEN** the page's cached head MUST be invalidated, and its trail rebuilt with the parent

#### Scenario: A path whose parents are no pages

- **WHEN** a page has no alias, or an alias under a prefix no page has, and another page is saved
- **THEN** the page's cached head MUST NOT be invalidated

#### Scenario: Components that cannot be read

- **WHEN** the page's component tree cannot be read at all
- **THEN** the graph MUST still carry the page's trail
