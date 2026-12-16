## REMOVED Requirements

### Requirement: A frontend on the SDK's metadata adapter can render the whole head

**Reason**: The recipe moves, word for word, from the README to the developer
guide (`docs/developers.md`). This requirement and one of its scenario names
say "the README", and a modified requirement must keep every scenario name,
so it is replaced by "The developer guide's recipe renders the whole head",
whose text and scenarios are the same apart from where the recipe lives.

**Migration**: None. The example file, its pinned packages and the test that
runs the recipe do not change; the test reads the quote from
`docs/developers.md`.

## ADDED Requirements

### Requirement: The developer guide's recipe renders the whole head

The developer guide (`docs/developers.md`) MUST give one recipe for
`@drupal-canvas/headless-next` that turns the content API head into the
framework's metadata and elements with no row, link or script lost, and that
inherits no description or canonical the head leaves out. Its helper MUST be
one example file that the developer guide quotes. A test MUST run the helper
on the module's head and fail when anything is lost.

#### Scenario: An article's image details and times

- **WHEN** the recipe is applied to the content API head of a published article with an image
- **THEN** the metadata MUST hold the image's address, width, height and alt text as one Open Graph image, and the article's publication and modification times

#### Scenario: No description

- **WHEN** the head of a page has no description row
- **THEN** the recipe's metadata MUST set the description to the empty string, so that no layout's description is inherited

#### Scenario: No canonical

- **WHEN** the head of a page has neither a canonical link nor hreflang links
- **THEN** the recipe's metadata MUST set its alternates to null, so that no layout's canonical is inherited

#### Scenario: Structured data

- **WHEN** the recipe's JSON-LD component renders a head
- **THEN** it MUST render one `application/ld+json` script whose text parses back to `head.script[0].textContent` and contains no `</script`

#### Scenario: A row the recipe does not handle

- **WHEN** a later change adds a meta row to the head that the recipe does not map
- **THEN** the test MUST fail and name the row

#### Scenario: The developer guide and the file differ

- **WHEN** the example file changes and the developer guide's quote of it does not
- **THEN** the test MUST fail
