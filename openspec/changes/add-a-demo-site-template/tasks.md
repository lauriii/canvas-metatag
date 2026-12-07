# Tasks

No module code changes, so no PHPUnit or vitest test is added; the proof
is a fresh install on the farm site and a browser pass.

## 1. Recipes

- [x] 1.1 `recipes/canvas_metatag_demo_base`: modules (with Canvas Headless for the content API), Mercury, the content model (Product, Café, Event, Brew guide, Article, Person, Job posting), image media, listings as Views block displays, and the two brand fonts (Fraunces, and an Inter latin face because Mercury declares its Inter for latin-ext only) as files. Listings show only events that have not started and postings that have not closed, with a sentence when there are none. Verify by a fresh install on the farm site with no error.
- [x] 1.2 `recipes/canvas_metatag_demo`: page variant, Full and Teaser content templates with the versions of a fresh base install, global CSS and brand kit, site identity, default content with photos, `CREDITS.md`. Verify by a second fresh install from the README's sequence: same pages, same front page (`/page/2`).
- [x] 1.3 `recipes/canvas_metatag_demo/move-dates.php`, the README sequence's step after the recipe: moves events and job postings forward by whole weeks once the first event is within five weeks, keeping weekday and time, and rewrites the text that repeats a date; moves nothing otherwise. Verify with a fixed later date (moved 25 weeks across daylight saving time; a second run moves nothing).
- [x] 1.4 README with the install sequence, the requirements (Mercury's compiled CSS) and how to re-capture component versions.

## 2. Verification

- [ ] 2.1 Every page renders for an anonymous visitor: all 41 nodes and Canvas pages answer 200; `drush watchdog:show --severity=Error` is empty after the crawl.
- [ ] 2.2 Full-page screenshots of every page at 1440 × 900 and the home page, a product, an event, Events and Our team at 390 × 844; each page's JSON-LD and head meta dumped and read: every Full template is described, so Product (with its Offer), CafeOrCoffeeShop (address, opening hours), Event (venue, performers, tickets), Recipe, BlogPosting (author linked to the profile), ProfilePage (works for the publisher), JobPosting (workplace with its address), BreadcrumbList and the publisher ship out of the box; `og:locale` is `en_GB`.
- [ ] 2.3 The SEO dialog on the Product, Café, Event and Brew guide templates, served as `halla-coffee.example` (README): each reads its kind with "The facts you set match the page"; Product shows price and availability for the in-stock and the sold-out coffee, and Merchant listing as not fitting (nothing is bought on the page); no draft written.
- [x] 2.4 Hygiene: the recipes hold no home path, real email or site hostname and name no vendor; cspell passes on the new files with the words added to `.cspell-project-words.txt`.
