# search-features Specification

## Purpose
Decide, for a page's built structured data, which search features apply, the
verdict for each and why, from one dated set of rules that the dialog,
Checks and every later report share. A verdict says what the markup makes
possible; it never promises that a result will show.

## Requirements

### Requirement: Search features come from one dated rules file

The module MUST ship one rules file listing each search feature it knows, as
live or retired, with the types it applies to, its required and recommended
paths, the rules that make it not fit, a plain sentence saying where it
appears, its source address and the date the rules were last reviewed. The
dialog MUST show that date with every verdict's proof.

#### Scenario: The review date

- **WHEN** an editor opens the proof of any verdict
- **THEN** it MUST end with "Rules checked ‹date›" using the rules file's review date, and a link to the feature's documentation

#### Scenario: A stale rules file

- **WHEN** the rules file's review date is more than 120 days old in CI
- **THEN** CI MUST report a warning and MUST NOT fail the pipeline

### Requirement: Each applicable feature gets one verdict

For every feature whose types occur in the built graph, the module MUST give
one verdict per node: can show, complete, needs (naming the missing facts),
only if bought here, doesn't fit (with a reason), not shown here, retired, or,
when no feature applies, no search feature. Verdicts MUST be computed on the
graph that ships, and on a withheld main node as it would ship, following
`@id` references inside it, both ways for a review or a rating.

#### Scenario: A product with everything required

- **WHEN** a product has a name, an image, a price above zero, a currency and the site as its seller
- **THEN** both "Product result" and "Merchant listing" MUST read "Can show"

#### Scenario: A missing required fact

- **WHEN** that product has no image
- **THEN** "Merchant listing" MUST read "Needs an image" and name `image` as missing

#### Scenario: A plain page

- **WHEN** a page is a web page with no hand-added items
- **THEN** the only verdict MUST be "No search feature"

#### Scenario: A reference inside the graph

- **WHEN** a hand-added product `#p` with a name and no price is followed by a hand-added review whose `itemReviewed` is `{"@id": "#p"}`
- **THEN** the review MUST count as that product's review, and `#p`'s "Product result" MUST read "Can show"

#### Scenario: A review of a withheld main node

- **WHEN** the main node is a product withheld for want of a price and a hand-added review's `itemReviewed` is `{"@id": "#primary"}`
- **THEN** the review MUST ship without that reference, as a reference to a module node that is not in the graph does (structured-data), and MUST count for no product

### Requirement: A feature without required facts is complete, not ready

A feature whose documentation lists no required properties MUST NOT read "Can
show". Its verdict MUST be "Complete" when the recommended facts it uses are
present, and otherwise name what is missing from them.

#### Scenario: An article with an image and dates

- **WHEN** an article has a headline, an image, a published date with a time zone and an author with an address
- **THEN** its line MUST read "Article title, image and date" and "Complete"

### Requirement: Shopping listings fit only what people buy and own

The merchant listing MUST read "Doesn't fit" with its reason when the offer
carries a billing period, when one product carries more than one offer at
different prices, or when the editor said people do
not buy it on this page. It MUST read "Only if people buy it here" while that
answer is unset. A hand-added product whose offer does not name the site's
identity as its seller MUST read "Doesn't fit: not bought on this page".

#### Scenario: A monthly price

- **WHEN** a product's offer is billed every month
- **THEN** "Merchant listing" MUST read "Doesn't fit: a recurring price" and offer no fix

#### Scenario: Several plans on one product

- **WHEN** a product carries offers of €25, €45 and €95 from the same seller
- **THEN** "Merchant listing" and "Product result" MUST read "Doesn't fit: several plans on one product"

#### Scenario: A hand-added product sold by someone else

- **WHEN** a hand-added product's offer has a price and a currency and no seller, or another seller
- **THEN** its "Merchant listing" MUST read "Doesn't fit: not bought on this page"

#### Scenario: Not answered yet

- **WHEN** a product's "Bought on this page" is unset
- **THEN** "Merchant listing" MUST read "Only if people buy it here" with an action that focuses that fact, and MUST NOT be counted in Checks

### Requirement: Site names are judged on the home page

The site name feature MUST be evaluated on the website node of the home page.
When the site's home address has a path, it MUST read "Doesn't fit: the site
is in a subdirectory".

#### Scenario: A site at a domain root

- **WHEN** the front page's graph has a website node with a name and the home address `https://example.com/`
- **THEN** "Site name" MUST read "Can show"

#### Scenario: A site in a subdirectory

- **WHEN** the home address is `https://example.com/shop/`
- **THEN** "Site name" MUST read "Doesn't fit: the site is in a subdirectory"

### Requirement: Feature rules that are stricter than the emission rule

A feature MAY require more than the module needs to emit a node; the node
MUST still ship and the verdict MUST name what the feature lacks. An event
listing MUST require a town and a country in the address; an organization
logo MUST be evaluated only for an organization.

#### Scenario: An event without a country

- **WHEN** an event has a start date, a venue and a street address but no country
- **THEN** the Event node MUST ship and "Event result" MUST read "Needs a country"

#### Scenario: A person's logo

- **WHEN** the site identity is a person with an image
- **THEN** no organization logo verdict MUST be given

### Requirement: Retired features are dated only from a changelog

A retired feature MUST read "Not shown since ‹date›" only when the rules file
records a dated changelog entry, and "No longer shown" otherwise. Its proof
MUST link the changelog entry, not the removed documentation. A retired
feature MUST never be offered as a kind and MUST never be counted.

#### Scenario: A hand-added FAQ

- **WHEN** a page carries a hand-added `FAQPage`
- **THEN** its line MUST read "FAQ" and "Not shown since 7 May 2026", in gray, and Checks MUST list it as good to know only

### Requirement: Verdicts never promise a result

Structured data verdict, proof and Checks copy MUST say what the markup makes
possible and that search engines decide whether to show it. The words "will show",
"eligible", "AI-ready", "get cited" and "score" MUST NOT appear.

#### Scenario: The proof's foot

- **WHEN** any proof is open
- **THEN** it MUST say "Meeting these makes a result possible. Search engines decide whether to show it."

### Requirement: Job postings are judged on the job feature's rules

The job posting feature MUST need a title, a description, a posted date, an
employer, a workplace with an address unless the work is fully remote, and,
whenever the work may be remote, the countries people can apply from. A description equal to the title MUST read "Needs a full
job description". A job whose closing date has passed MUST read "Not shown:
this job closed ‹date›" in gray, and its markup MUST still ship.

#### Scenario: A remote job without countries

- **WHEN** a job is fully remote and lists no applicant countries
- **THEN** "Job posting" MUST read "Needs the countries people can apply from"

#### Scenario: Work on site or remote

- **WHEN** a job's work is on site or remote, its workplace has an address, and it lists no applicant countries
- **THEN** "Job posting" MUST read "Needs the countries people can apply from"

#### Scenario: A closed job

- **WHEN** a job's closing date was 31 October 2026 and today is 13 November 2026
- **THEN** "Job posting" MUST read "Not shown: this job closed 31 October 2026" in gray, and the JobPosting node MUST still be in the graph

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

#### Scenario: A place whose address comes from an Address field

- **WHEN** "Every Venue" is a restaurant whose address follows, or is linked to, its Address field, and a venue's Address field holds a street, a city and a country
- **THEN** its "Local business" verdict MUST be the one a typed address with the same values gives

#### Scenario: A place whose Address field is empty

- **WHEN** a venue's Address field is empty
- **THEN** its "Local business" verdict MUST name the address as missing, as it does when no address is typed

### Requirement: Required values must be ones the feature accepts

The rules file MUST list, per feature, the values it accepts for the coded
properties the module's facts emit as bare codes: a job's employment types,
work location and pay unit. Which types a feature applies to is its `on`
list. A fact whose value is not accepted MUST count as missing; when the
fact is required, the verdict MUST name that fact, even where another one
would also satisfy the requirement.

#### Scenario: A hand-added remote job with a made-up work location

- **WHEN** a hand-added JobPosting has `jobLocationType` "Remote", applicant countries and no `jobLocation`
- **THEN** "Job posting" MUST read "Needs where the work is"

### Requirement: A need says what its value must look like

A needed name MAY state what its value must be: text, a number, a date, a
date and time, an address, a duration, yes or no, one of listed codes, or an
item of listed types with names it must carry. A value of another shape MUST
count as missing, and the verdict MUST name the shape. The check MUST run on
the merged, filled graph.

#### Scenario: A company given only as a name

- **WHEN** a hand-added employer rating's `itemReviewed` is the text "Acme Logistics"
- **THEN** "Employer rating" MUST read "Needs item reviewed as an organization"

#### Scenario: An author given only as a name

- **WHEN** a hand-added review's `author` is the text "Mia Virtanen"
- **THEN** "Review snippet" MUST read "Needs author as a person or organization", with "Make it a person", which MUST write `{"@type": "Person", "name": "Mia Virtanen"}`

### Requirement: Ratings, reviews and discussions have rules

The rules file MUST have entries for employer rating, review snippet, Q&A,
discussion forum, image metadata, software app and movie, each with what it
needs and what it expects of each need, what helps, a one-line description
written for this module, a sentence for the item list, and any condition no
machine checks. Hand-added items of these types MUST get their verdicts.

#### Scenario: An employer rating of another company

- **WHEN** a hand-added employer rating has an organization that isn't the site's, a rating value and a rating count
- **THEN** "Employer rating" MUST read "Can show" with the condition "Only if visitors can post ratings on this site"

#### Scenario: Either count

- **WHEN** the employer rating has neither a rating count nor a review count
- **THEN** it MUST read "Needs a rating count or review count"

#### Scenario: A dataset

- **WHEN** a page carries a hand-added `Dataset`
- **THEN** its line MUST read "No search feature"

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

### Requirement: Business details are a search feature

The rules file MUST include business details for a local business identity:
required name and address; recommended telephone and opening hours. It MUST
NOT apply to an organization or a person.

#### Scenario: A store with an address

- **WHEN** the identity is a Store with a name and a full address but no hours
- **THEN** "Business details" MUST read "Can show" and its proof MUST list opening hours under "Also helps"

#### Scenario: An organization

- **WHEN** the identity is an organization with an address
- **THEN** no business details verdict MUST be given

#### Scenario: A page about a place

- **WHEN** a page's main thing is a restaurant in Tampere
- **THEN** it MUST be judged by "Local business" alone, with no "Business details" line, not even "Not shown here"
