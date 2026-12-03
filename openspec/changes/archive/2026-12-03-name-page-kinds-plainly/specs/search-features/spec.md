## MODIFIED Requirements

### Requirement: Recipes, places and courses get their own verdicts

A recipe MUST need a name and an image. A place MUST be judged
as a local business, needing a name and an address, unless it is a venue
that is not a business, which MUST read "No search feature". A course list
MUST need a list page whose linked courses are at least three that are each
complete on their own page; a course alone MUST read "Needs a list page with
at least 3 courses" in gray.

#### Scenario: A venue

- **WHEN** a page is described as a place of the kind "A venue (not a business)"
- **THEN** its only verdict MUST be "No search feature"

#### Scenario: An incomplete course on the list

- **WHEN** a list page links five pages, three of them courses and one of those without a description
- **THEN** "Course list" MUST read "Needs at least 3 courses: 2 of the 5 linked pages are complete courses"

#### Scenario: A course alone and a full list

- **WHEN** a page is described as a course, and a list page links four complete courses
- **THEN** the course MUST read "Course list: Needs a list page with at least 3 courses" in gray, and the list page "Course list: Can show: 4 courses"
