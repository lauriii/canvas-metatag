# Tasks

No module code changes, so no PHPUnit or vitest test is added; the proof
is a fresh install on the farm site and a browser pass.

## 1. Recipes

- [x] 1.1 `recipes/canvas_metatag_demo_base`: modules (with Canvas Headless for the content API), Mercury, the content model (Product, Café, Event, Brew guide, Article, Person, Job posting), image media, listings as Views block displays, and the two brand fonts (Fraunces, and an Inter latin face because Mercury declares its Inter for latin-ext only) as files. Listings show only events that have not started and postings that have not closed, with a sentence when there are none. Verify by a fresh install on the farm site with no error.
- [x] 1.2 `recipes/canvas_metatag_demo`: page variant, Full and Teaser content templates with the versions of a fresh base install, global CSS and brand kit, site identity, default content with photos, `CREDITS.md`. Verify by a second fresh install from the README's sequence: same pages, same front page (`/page/2`).
- [x] 1.3 `recipes/canvas_metatag_demo/move-dates.php`, the README sequence's step after the recipe: moves events and job postings forward by whole weeks once the first event is within five weeks, keeping weekday and time, and rewrites the text that repeats a date; moves nothing otherwise. Verify with a fixed later date (moved 25 weeks across daylight saving time; a second run moves nothing).
- [x] 1.4 README with the install sequence, the requirements (Mercury's compiled CSS) and how to re-capture component versions.

## 2. Verification

- [x] 2.1 Every page renders for an anonymous visitor: all 42 nodes and Canvas pages answer 200; `drush watchdog:show --severity=Error` is empty after the crawl. (Final clean install of the committed recipe on the farm site: 21 of 21 recipes applied, `move-dates.php` moved nothing on today's date, front page `/page/2`. 30 nodes, 12 Canvas pages, `/` and `/user/login` answered 200; the deliberate missing-page probe 404; the log's only warning is that 404. The database stayed up throughout, peaking at 168 MiB of its 320 MiB cap.)
- [x] 2.2 Full-page screenshots of every page at 1440 × 900 and the home page, a product, an event, Events and Our team at 390 × 844; each page's JSON-LD and head meta dumped and read: every Full template is described, so Product (with its Offer), CafeOrCoffeeShop (address, opening hours), Event (venue, performers, tickets), Recipe, BlogPosting (author linked to the profile), ProfilePage (works for the publisher), JobPosting (workplace with its address), BreadcrumbList and the publisher ship out of the box; `og:locale` is `en_GB`. (42 desktop and 5 mobile captures, read by eye; 42 dumps, each with status 200, one JSON-LD graph, `og:locale` `en_GB`, a 1200 px share image, no broken image and no JS error. Offers read InStock, OutOfStock for the sold-out Kiambu and BackOrder for the grinder; every node page, How we buy green coffee and Our team carry a BreadcrumbList.)
- [x] 2.3 The SEO dialog on the Product, Café, Event and Brew guide templates, served as `halla-coffee.example` (README): each reads its kind with "The facts you set match the page"; Product shows price and availability for the in-stock and the sold-out coffee, and Merchant listing as not fitting (nothing is bought on the page); no draft written. (Captured with Guji, Kiambu, Halla Kallio, Latte art evening and Cone pour-over as previews; every screen says "No changes" and no Canvas auto-save draft exists after it. The "1 to improve" in those captures is the site's profile note, cleared by 3.2.)

## 3. Screencast

- [x] 3.1 `scripts/demo-video/record.mjs` and its README: records the walkthrough on the demo site with the e2e suite's selectors, under a reserved public hostname, snapshots what it changes (site settings, content templates, Canvas pages) and puts it back, and cuts the mp4 (H.264, 1920 × 1080, `yuv420p`, `faststart`) with a poster and scene times. It is not a test and the e2e suite never runs it. Verify with a full take on the farm site: no failed step, no page error, the log's "restored: the site is as it was before the recording", and the cut read as contact sheets of a frame every 3 s. (Final take 4:44, 12 scenes.)
- [x] 3.2 The site's profiles follow the footer's Bluesky button (`identity.links.same_as` in the recipe), so no page starts with a profile note and Checks counts only the finding the video makes; the profile is `bsky.app/profile/halla-coffee.example`, a handle on a reserved domain. Verify on the farm site: Site settings saves with no violation and the front end ships that URL as `sameAs`.

## 4. Not done

- The cafés' Telephone field is empty, so the dialog shows an empty box there.
- The profile change of 3.2 was applied to the installed farm site; the recipe that carries it has not been installed from scratch again (its YAML parses, and the farm site's config matches it).
- Two things seen while recording are left to their owners: the template preview's breadcrumb shows only "Home" (Canvas renders Drupal's system breadcrumb on the editor's route), and the editor asks for two Canvas CSS files by their `assets://` URI and gets a 404 (the preview is styled regardless).
