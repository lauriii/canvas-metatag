# Proposal

## Why

The module is easiest to understand on a site that looks finished: real
content of several kinds, a theme with a brand, a home page, menus and
footer. The farm site holds test fixtures, which show every edge case but
read as a test bed. A demo, a screencast or a reviewer needs a site where
the zero-configuration output is visibly good and where each structured
data kind (product, place, event, recipe, article, profile, job posting,
breadcrumb, publisher) has believable content to describe.

## What Changes

- **Two recipes in `recipes/`**, applied as one: `canvas_metatag_demo`
  (the site template) requires `canvas_metatag_demo_base` (modules, the
  Mercury theme, the content model and listings). The split exists because
  Canvas generates its components only after a recipe is applied, and the
  site template's content templates and page variant name component
  versions.
- **Halla Coffee Roasters**, a fictional Helsinki roaster with two cafés:
  products, cafés with an Address field and opening hours, events at the
  cafés, brew guides as recipes, journal articles, team members and job
  postings, with CC0 or public-domain photos credited in `CREDITS.md`.
- **Canvas throughout**: a site-wide page variant (header, main menu,
  footer with profile links and a copyright line), landing pages built from
  Mercury components, a Full content template per type and teaser templates
  for the listings.
- **Brand**: warm paper, espresso and copper colours and a serif heading
  face, set through Canvas's global CSS; no file outside the recipe.
- **Site identity** for the module: publisher name, legal name, logo,
  address, the site's country and currency, so that pages share and
  describe themselves well with nothing typed.
- A README in the recipe with the one command sequence that installs it.
- **A recorder for the demo video** in `scripts/demo-video`: it walks the
  site and the editor with the e2e suite's selectors, under a reserved
  hostname, puts back everything it changes, and cuts the mp4 with a
  poster and scene times.

## Out of scope

- Any change to the module's code, behaviour or output.
- The AI submodule: the demo neither enables nor configures it.
- Translations, pathauto patterns, commerce, a checkout.
- Keeping the recipe's component versions in step with future Mercury or
  Canvas releases automatically: they are captured from a fresh install
  and re-captured by hand when either changes (README).
- No v1 non-goal is reopened.
