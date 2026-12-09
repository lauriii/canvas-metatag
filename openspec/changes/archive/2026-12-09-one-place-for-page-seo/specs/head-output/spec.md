## MODIFIED Requirements

### Requirement: Inputs that no longer render are hidden

The Metatag widget MUST be hidden in Canvas's Page data form and in the edit
form of an owned node. Canvas's own search preview in Page data MUST be hidden,
because it cannot know the title's ending.

#### Scenario: The Page data form

- **WHEN** an editor opens a Canvas page's Page data form
- **THEN** the Metatag input and the built-in search preview MUST be hidden, whether or not the editor may edit SEO settings (page-seo says which of Canvas's own inputs stay)
