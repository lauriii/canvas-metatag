## MODIFIED Requirements

### Requirement: A failure keeps Canvas's head

When building the head fails, or anything else in the module's handling of a
content API response throws, the module MUST log the error to the
`canvas_metatag` channel and return Canvas's response body unchanged. That
response MUST NOT be stored by the dynamic page cache, MUST be sent as not
cacheable to browsers and proxies, and MUST count in the status report row
"SEO for pages". The first request after the cause goes away MUST carry the
module's head without a cache clear.

#### Scenario: The resolver throws

- **WHEN** the resolver throws for a page
- **THEN** `head` MUST be Canvas's own, and exactly one error MUST be logged under `canvas_metatag`

#### Scenario: The resolver throws, with the Metatag module installed

- **WHEN** the Metatag module is installed and the resolver throws for a page the module owns
- **THEN** `head` MUST be Canvas's own, carrying none of the Metatag module's tags, and exactly one error MUST be logged under `canvas_metatag`

#### Scenario: Two requests while it fails

- **WHEN** a frontend requests a page whose head fails twice, on a site whose page cache maximum age is one hour
- **THEN** neither response MUST be stored by the dynamic page cache, and both MUST be sent with `Cache-Control: must-revalidate, no-cache, private`

#### Scenario: The cause goes away

- **WHEN** the cause of the failure is removed, and no cache is cleared
- **THEN** the next response MUST carry the module's head
- **AND** the response after it MUST be a dynamic page cache hit, sent as cacheable for the site's page cache maximum age
