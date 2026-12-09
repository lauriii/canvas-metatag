# Halla Coffee Roasters: a demo site for Canvas Metatag

A site template recipe that installs a finished-looking site to show what the
module does: Halla Coffee Roasters, a fictional specialty coffee roaster in
Helsinki with two cafés. Everything in it (the business, its people, prices,
addresses, quotes and accounts) is invented; the photos are public domain
(see [CREDITS.md](CREDITS.md)).

It is built entirely with Canvas and the Mercury theme:

- **Pages**: a home page, Our story with How we buy green coffee and Our team
  under it, Visit us, Shop, Events, Journal, Brew guides, Careers, Wholesale and
  Privacy, all Canvas pages built from Mercury components and listings.
- **Content**: 9 products (coffee and brewing gear, with price, SKU, stock and a
  gallery), 2 cafés with an Address field and opening hours, 3 events at the
  cafés, 4 brew guides (recipes with ingredients and steps), 6 journal articles
  with an author from the team, 4 team members and 2 job postings. Everything is
  sold in the cafés; the shop has no checkout, so a sold-out coffee or a
  back-ordered grinder asks you to reserve one instead.
- **Templates**: a Full and a Teaser content template for every type, and one
  page template (header, main menu, footer) for the whole site.
- **Brand**: warm paper, espresso and copper colours, Fraunces headings and
  Inter text, set through Canvas's global CSS and brand kit. The site is in British English
  (`en-gb`), as its copy is, so pages say `og:locale` `en_GB`.

## What is set up for search and sharing

Every Full template is described, so each kind of page carries its main
structured data from the first visit:

| Template | Described as | From its fields |
|---|---|---|
| Product | A product (`Product`, with an `Offer`) | price (EUR), stock as availability, SKU; the gallery's first photo. Not "bought on this page": there is no checkout. |
| Café | A place: a café (`CafeOrCoffeeShop`) | the Address field, opening hours, a price range |
| Event | An event | start and end, the venue (the café's page), the hosts as performers, ticket price and link, status; the publisher organizes |
| Brew guide | A recipe | ingredients, steps, preparation and brewing minutes, yield; the publisher is the author. Titles read "Cold brew: brew guide". |
| Article | A blog post | summary as description; the author is the team member's profile |
| Person | A profile | summary, role; works for the publisher |
| Job posting | A job posting | the body as its description, closing date, employment type, pay (EUR), the café as workplace, the publisher as employer |

- **Site**: the publisher's name, logo (for share cards) and description, the
  currency of prices (EUR) and the site's country (Finland). Profiles follow
  the footer's Bluesky button, so no page starts with a profile warning. The
  legal name is left for Site settings, which proposes it from the footer's
  copyright line. The footer's Bluesky and Mastodon links are placeholders
  that no account can ever hold: both handles are on `halla-coffee.example`,
  a reserved domain.
- **Pages**: descriptions on most Canvas pages; Our story, How we buy green
  coffee and Careers have none, and Journal and Privacy have no photo of their
  own, so they show the defaults (a description made from the page, a
  generated share card).

To show setting a type up in the SEO dialog, pick a template and change what it
is described as, or clear a value; discard the draft afterwards.

## Install

This replaces the site's database. From the project root (the folder with
`vendor/`), on an empty or disposable site:

```sh
drush site:install minimal -y --account-pass=admin --site-name="Halla Coffee Roasters"
drush recipe "$PWD/web/modules/contrib/canvas_metatag/recipes/canvas_metatag_demo"
drush php:script "$PWD/web/modules/contrib/canvas_metatag/recipes/canvas_metatag_demo/move-dates.php"
drush cache:rebuild
drush user:login
```

Adjust the paths if the module is not in `web/modules/contrib`. The recipe
applies `canvas_metatag_demo_base` first. Re-running the same sequence gives the
same site: the home page is always `/page/2` (Canvas pages are numbered in the
order the content is imported, which the content fixes).

### Dates

The content was written with fixed dates: three events from January to March
2027 and two job postings that close in January and February 2027.
`move-dates.php` moves the events and the postings forward by whole weeks so the
first event is at least five weeks away, keeping each one's weekday and time, and
rewrites the text that repeats a date. Until the first event comes within five
weeks it moves nothing, so it is safe to run on every install. Without it, once
those dates pass, the event listings say that the next events are being planned
and Careers says that nothing is open: listings show only events that have not
started and postings that have not closed.

### Requirements

- Drupal 11.3 or later; Canvas 1.x; the Mercury theme, the CVA module, the
  Address module, and Canvas Headless with its dependencies (Simple OAuth,
  Consumers, Custom Elements) for the content API.
- Mercury's compiled CSS. A Mercury release ships it. A Git checkout of Mercury
  does not: run `npm ci && npm run build` in the theme's folder first, or the
  site renders unstyled.
- PHP's GD extension with FreeType, for the module's made share images.

## How it is put together

- `canvas_metatag_demo_base` installs the modules and Mercury and holds the
  content model and the listings (Views block displays). It is a separate recipe
  because Canvas creates its components only after a recipe is applied, and the
  page template and content templates here name exact component versions. The
  two font files are in its content too, because the brand kit checks that a
  font's file exists when this recipe's config actions run. Inter is there
  although Mercury ships it: Mercury declares its Inter for extended Latin
  only, so plain Latin text would fall back to Arial.
- `canvas_metatag_demo` holds the page template, the content templates, the
  settings (as config actions) and the content.
- Some types have a text field that repeats a value for display: "Price as
  shown", "Date as shown", "Terms as shown", and an event's "Listing line" (its
  date and café on the cards). Canvas cannot yet link a decimal or date field to
  a text prop; the structured data reads the real Price, Starts, Salary and
  publishing date.

### When Mercury or Canvas changes

The component versions in `config/` are those of a fresh install with the
Canvas and Mercury versions this was built with. If a later release changes a
component, the recipe stops with "… is not a version that exists on component
config entity …". To refresh them: install `canvas_metatag_demo_base` alone on
a fresh site, read the new versions
(`drush php:eval` over `Component::loadMultiple()`), and replace the old
`component_version` values in `config/*.yml`.

To take a template or the page template from a site, export it with
`drush config:export` and copy the file, leaving out `uuid` and `_core`. A
file saved from `drush config:get` ends in a blank line, which phpcs rejects,
and CI allows no phpcs errors.

### Recording under a demo hostname

Share previews and absolute URLs show the host the site is served under. To
record the demo as `halla-coffee.example` (a reserved name that never
resolves) on a development site, trust a `Forwarded` header that names it, in
`settings.php`:

```php
if (str_contains($_SERVER['HTTP_FORWARDED'] ?? '', 'host=halla-coffee.example')) {
  $settings['reverse_proxy'] = TRUE;
  $settings['reverse_proxy_addresses'] = [$_SERVER['REMOTE_ADDR'] ?? '127.0.0.1'];
  $settings['reverse_proxy_trusted_headers'] = \Symfony\Component\HttpFoundation\Request::HEADER_FORWARDED;
}
```

Then have the browser send `Forwarded: host=halla-coffee.example;proto=https`
(a browser automation tool can set it on every request, or route
`https://halla-coffee.example/*` to the site with it). Never do this on a
public site.

Image derivatives are made the first time a page asks for them. The editor
renders its preview twice, so on a fresh install it can ask for a derivative
twice at once, and Drupal answers one of the two "Image generation in progress"
(503): that photo shows as broken until the next reload. Open each page and
template once before you record.
