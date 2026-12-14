## ADDED Requirements

### Requirement: The status report says when page heads could not be built

While the head of an owned page has failed to build, coupled or headless,
the status report MUST show the error "SEO for pages". Its value MUST count
the distinct pages that failed, up to 100. Its description MUST say since
when, which page failed last and when, that those pages are served without
the module's tags and are not cached, and where the error is logged.

#### Scenario: A page fails

- **WHEN** the head of the Canvas page "Pricing" fails to build once
- **THEN** the status report MUST show the error "SEO for pages" with the value "Missing on 1 page"
- **AND** its description MUST name "Pricing" and say that the error is logged under `canvas_metatag`
- **AND** it MUST NOT contain the error's own message

#### Scenario: A failure before the page is known

- **WHEN** a content API response fails before the module knows which page it is for
- **THEN** the description MUST name the requested page's path, such as `/pricing`, instead of a title, and not the content API's own path

#### Scenario: A second page fails

- **WHEN** the head of "About" then fails too
- **THEN** the value MUST be "Missing on 2 pages", and the description MUST name "About" as the latest

#### Scenario: Many pages fail

- **WHEN** the heads of 100 different pages have failed
- **THEN** the value MUST be "Missing on 100 or more pages"

#### Scenario: Nothing failed

- **WHEN** every owned head has built since the last cache rebuild
- **THEN** the status report MUST NOT show the row

#### Scenario: A headless failure

- **WHEN** the head of an owned page fails to build for a content API response
- **THEN** it MUST count in the same row

### Requirement: The head failure report clears itself

A cache rebuild MUST clear the "SEO for pages" row, and the row MUST clear 7
days after the last failure. A head that builds again MUST NOT clear it.
Recording a failure MUST write storage at most once a minute, plus once for
each page not yet counted.

#### Scenario: A cache rebuild

- **WHEN** caches are rebuilt
- **THEN** the row MUST be gone

#### Scenario: A page that still fails after a cache rebuild

- **WHEN** caches are rebuilt and "Pricing", whose head still fails, is visited again
- **THEN** the row MUST be back with the value "Missing on 1 page"

#### Scenario: A week without a failure

- **WHEN** 7 days pass after the last recorded failure
- **THEN** the status report MUST NOT show the row

#### Scenario: The same page again within a minute

- **WHEN** "Pricing" fails again 20 seconds after its failure was recorded
- **THEN** nothing MUST be written to storage

### Requirement: The Metatag module is the fallback where the head fails

When the module cannot build the head of the owned entity a Canvas page or
node page shows, the Metatag module MUST stay the fallback on that page,
though the entity is owned. On owned pages whose head builds, it MUST stay
silent. Which of the two applies MUST NOT depend on the order in which
modules' hooks run.

#### Scenario: A page whose head fails

- **WHEN** Metatag's global defaults set a description, the head of the Canvas page "Pricing" fails to build, and the head of "About" builds
- **THEN** the HTML of "Pricing" MUST carry Metatag's description
- **AND** the HTML of "About" MUST carry none of Metatag's tags

#### Scenario: The failing page recovers

- **WHEN** Metatag's global defaults set a description, the head of "Pricing" failed, and the cause is then removed without clearing any cache
- **THEN** the next request for "Pricing" MUST carry the module's head and none of Metatag's tags

## MODIFIED Requirements

### Requirement: A failure costs the head, never the page

When building the head of an owned page fails, the module MUST log the error
to the `canvas_metatag` channel once for the request and serve the page with
core's head (and the Metatag module's, when installed). While the head fails,
no cache MUST keep the page: neither page cache, the render cache of the
entity's build, a browser nor a proxy. Recording the failure MUST NOT itself
break the page. The first request after the cause goes away MUST carry the
module's head without a cache clear.

#### Scenario: An invalid site timezone

- **WHEN** the resolver throws for a page
- **THEN** the page MUST be served with core's title, no module meta tags and no JSON-LD
- **AND** the error MUST be logged under `canvas_metatag` exactly once for that request

#### Scenario: Two visits while it fails

- **WHEN** an anonymous visitor requests a page whose head fails, twice, on a site whose page cache maximum age is one hour
- **THEN** both responses MUST miss the page cache and MUST NOT be stored by the dynamic page cache
- **AND** both MUST be sent with `Cache-Control: must-revalidate, no-cache, private`
- **AND** each request MUST log one error

#### Scenario: The cause goes away

- **WHEN** the cause of the failure is removed from a Canvas page or a template-rendered node, and no cache is cleared
- **THEN** the next request for the page MUST carry the module's head with exactly one canonical link
- **AND** the request after it MUST be a page cache hit

#### Scenario: Recording the failure fails too

- **WHEN** the head of a page fails, and storing the failure for the status report fails as well
- **THEN** the page MUST still be served, and MUST NOT be cached
- **AND** both errors MUST be logged under `canvas_metatag`
