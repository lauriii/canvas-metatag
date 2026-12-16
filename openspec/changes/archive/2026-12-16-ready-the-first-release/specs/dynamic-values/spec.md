## ADDED Requirements

### Requirement: Pages saved before the module are indexed for their own text

Installing the module MUST index the own text ("A Canvas page's own text") of
the Canvas pages that already exist. An install outside a configuration
import MUST index up to 500 pages in the install request and queue the rest
for cron. An install during a configuration import MUST index nothing in
that request and MUST queue all of it for cron. Cron MUST work through the
queue until every page is indexed.

#### Scenario: Installing from the Extend page

- **WHEN** the module is installed, not as part of a configuration import, on a site with two Canvas pages that share a newsletter text after their headings
- **THEN** right after the install, neither page's description MUST be the newsletter text, and the indexing queue MUST be empty

#### Scenario: Installing during a configuration import

- **WHEN** the module is installed as part of a configuration import on a site with Canvas pages
- **THEN** no page MUST be indexed during the import, and the indexing queue MUST hold exactly one item

#### Scenario: Cron after an import

- **WHEN** cron runs after an install during a configuration import
- **THEN** every page MUST be indexed, and the queue MUST be empty
