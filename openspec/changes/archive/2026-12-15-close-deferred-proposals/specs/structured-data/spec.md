## MODIFIED Requirements

### Requirement: Short ids point at the site's own items

In hand-added JSON-LD and added details, `#identity`, `#logo` and `#website`
MUST resolve to the site's own ids on the home address from every page.
Every other `#name` id MUST resolve on the page's address. A reference to a
module id whose node is not in the graph MUST be removed and reported.

#### Scenario: The site as author, from another page

- **WHEN** a hand-added review on `/about` has `"author": {"@id": "#identity"}`
- **THEN** its author MUST be `{"@id": "{home}#identity"}`

#### Scenario: A return policy of the page's own

- **WHEN** a hand-added item on `/shipping` has the `@id` `#return-policy`, and a hand-added offer on that page has `"hasMerchantReturnPolicy": {"@id": "#return-policy"}`
- **THEN** the save MUST be accepted, the item's `@id` MUST be `{url}#return-policy` on `/shipping`, and the offer MUST point at it

#### Scenario: A group id

- **WHEN** an editor saves a hand-added item with the `@id` `#group`
- **THEN** it MUST be accepted and output with the `@id` `{url}#group`

### Requirement: What each page has of its own is linked on a template

A closing date, performers, a venue page and a workplace page MUST NOT be
typed once for every page of a template: there they MUST be linked to a
field. A closing date MAY be typed on a Canvas page. Performers are offered
on templates only. A venue or workplace page MUST NOT be picked on a Canvas
page: there the group is filled by its own parts, and a page pick MUST be
refused at save.

#### Scenario: A closing date for every job

- **WHEN** a template's closing date is saved as typed text
- **THEN** it MUST be refused with "This comes from a field or a component."

#### Scenario: A page picked on a Canvas page

- **WHEN** a write sets an event page's venue to a picked page (`{"node": "‹uuid›"}`)
- **THEN** it MUST be refused with "This value is not valid." and nothing MUST be stored
