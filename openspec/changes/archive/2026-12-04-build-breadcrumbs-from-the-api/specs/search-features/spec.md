## MODIFIED Requirements

### Requirement: Breadcrumbs are a search feature

The rules file MUST include the breadcrumb feature: a `BreadcrumbList` with
at least two items with a name. The module's own trail, on every page but the
front page and a top-level one, has two named items or more and gives every
item but the last an address, so it MUST always read "Can show"; the rules
judge what a hand-added trail has, and do not check a hand-added one's
addresses.

#### Scenario: A complete trail

- **WHEN** the graph has a breadcrumb list of three named items
- **THEN** "Breadcrumb" MUST read "Can show"

#### Scenario: The module's own trail

- **WHEN** a page two levels down, with no breadcrumb component, is opened in the Schema view
- **THEN** its "Breadcrumb" line MUST read "Can show"

#### Scenario: A trail of one

- **WHEN** a breadcrumb list added by hand has one item, with or without an `@id`
- **THEN** "Breadcrumb" MUST read "Needs a second named item", its proof MUST show the crumb it has and say "With a second named item, it can show in results." with an Edit button beside Documentation, and its Checks row MUST say "Add a second named item to your breadcrumb trail", its detail "You added this breadcrumb trail by hand. It can show in results once it has one."

#### Scenario: A trail of two, one without a name

- **WHEN** a breadcrumb list added by hand has two items and only one has a name
- **THEN** "Breadcrumb" MUST read "Needs a second named item"

#### Scenario: A trail without a named item

- **WHEN** a breadcrumb list added by hand has no item with a name (no items, items without names, or an `itemListElement` that is not a list)
- **THEN** "Breadcrumb" MUST read "Needs named items", and its Checks row MUST say "Add named items to your breadcrumb trail", its detail "You added this breadcrumb trail by hand. It can show in results once it has two."

#### Scenario: Two trails without an @id

- **WHEN** two breadcrumb lists are added by hand without an `@id`
- **THEN** each verdict MUST name its own item by its place in the graph, and each proof MUST show that trail's own crumbs
