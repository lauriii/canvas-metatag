# Proposal

## Why

The product owner asked for structured data that is easy to use and
"industry leading". Who publishes a site is on every page's structured data,
and it is where entity understanding, the one thing structured data still
reliably earns beyond rich results, starts. Today the identity is a name, a
logo and a list of profile addresses typed into Site settings: the profiles
drift from the links in the footer, nothing says whether the site name or
logo can show in search results, a local business has nowhere to put its
address and hours, and a save changes every page with no word about it. This
change reads the publisher back in one sentence with its verdicts, deepens
the identity, and lets it follow the footer's own profile links, safely.

## What Changes

- **Publisher stage in Site:** "Humanify Studio, an organization, with
  profiles on two networks." (who and where) with verdict lines in the
  order the home page's Schema lists them: **Logo** (organizations only),
  **Business details** (a local business; "Needs an address" until it has
  one) and **Site name** (every site). Each line opens what it needs and
  has, as on the home page's Schema; a missing fact leads to its field.
- **Identity depth:** site name for the website node (default the identity
  name), description, email, telephone, address, opening hours and a subtype
  (organization, local business and a short list of its kinds). Alternate
  names come from `add-home-page-defaults`. At rest Site shows the name,
  About and Profiles; the rest of an organization's details sit behind one
  "Business and contact" row.
- **Identity linked to components:** profiles and email may follow a
  link prop of a component that renders with the front page (on it, or in
  a page region or variant). Profiles follow only links ticked as profiles;
  only profile pages come ticked; same-site links, a network's own home
  page, `mailto:` and links on another registrable domain of the site are
  never offered; a ticked link that moves to another site drops out.
- **A drift check** when typed profiles differ from the profile links of
  the footer (the last component with some, by its label): "Match your
  footer's profiles", with "Use the footer's profiles".
- **Legal name** proposed from the copyright line, never applied on its own.
- **Logo and slogan defaults** (product decision 12): with no identity logo,
  the theme's own logo (not core's) is the organization's logo, the same one
  `strengthen-zero-config-defaults` draws on share images; Drupal's slogan is
  the organization's `slogan`.
- **The identity description on the home page** (moved here from
  `add-home-page-defaults` group 6b, since this change adds the description):
  a front page without a description of its own uses the identity
  description, never the slogan, and no other page does; Checks then say
  "From the site's description" instead of "Add a description"; the site card
  of `strengthen-zero-config-defaults` shows it, shortened at its first
  clause, as its line when Drupal has no slogan.
- **Saving says where it goes live:** every Site save reads "Live on every
  page when saved" with "Save and apply".
- **Caching:** an identity read from the front page is cached under one tag
  and invalidates heads only when it changes.

## Product decisions relied on

- Item 12.10: the organization logo falls back to the theme's own logo (not
  core's); a person's image never does; Drupal's slogan is the
  organization's `slogan`; no derived alternate name.
- The product owner's "experience needs to be clean even though we're making
  this more powerful": the review round kept the default Site view to what
  most sites need and put the rest behind one row (design D4b).
- Item 12.9: the home page falls back to the identity description (front
  page only; the slogan is never a description).
- Item 2: no search engine or network is named in UI copy. The profile host
  list names hosts only in a data file (`data/profile-hosts.json`), as the
  rules file keeps its documentation links; tests read hosts from it.
- Item 8: the usability gate is a simulated first-time-user walkthrough.

## Out of scope

- Merchant shipping and return policies.
- A kind for a local business page: the business is the site's identity.
- Profiles inferred by AI.

No README non-goal is reopened.

## Depends on / followed by

Runs **after `add-home-page-defaults` and `strengthen-zero-config-defaults`**
(build order: … `add-advanced-meta-tags`, `expose-seo-to-canvas-ai`,
`add-home-page-defaults`, this change, then `refine-seo-dialog`).
`add-home-page-defaults` no longer waits for this change: the parts of its
group 6b that need the identity description moved here.

- **Depends on** `rethink-structured-data` (stage, verdicts, site-save
  effect), `read-page-components` (reading region and front-page component
  props) and `add-home-page-defaults` (alternate names, the "site name is one
  name" check, the front page entity, the home page's description rule).
  Archive after all three: the `structured-data` and `seo-checks` ("Description
  rules") deltas here are written on `add-home-page-defaults`' text.
- **After `strengthen-zero-config-defaults`**, whose logo rule (public files
  or the theme's own folder only) the logo fallback reuses, and whose site
  card requirement the `share-images` delta here modifies. Archive after it.
- Independent of `set-up-types-from-templates` and
  `extend-structured-data-by-id`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `site-seo`: identity depth, linked identity values, profile ticks, legal
  name proposal, the publisher stage.
- `structured-data`: the identity's subtype, contact details, address and
  hours; the website's own name.
- `search-features`: business details; the logo for organizations only is
  already in `rethink-structured-data`.
- `seo-checks`: profile drift; "Description rules" (MODIFIED): the home page
  takes the site's description.
- `head-output`: a front-page-sourced identity invalidates heads only when it
  changes; the front page falls back to the identity description.
- `share-images`: "The site card shows the identity" (MODIFIED): the identity
  description is the line when there is no slogan.

## Impact

- **Config:** `canvas_metatag.site:identity` gains `site_name`,
  `legal_name`, `description`, `email`, `telephone`, `address`,
  `opening_hours`, `subtype` and `links` (linked values with ticks).
- **Server:** `Publisher` (new: reading the components that render with the
  front page as an anonymous visitor, profile offers, the legal name, the
  derived cache and its tag) and `PublisherHooks` (new: recompute on a save
  of what renders with the front page); `Values` (identity cleaners);
  `Resolver` (the front page's description fallback, the theme logo
  fallback, the slogan); `SchemaGraph` (identity nodes); `ApiController`
  (the `publisher` state for administrators, the theme logo); `ShareCard`
  (site card line).
- **Data:** a `business-details` entry in the rules file; a profile host
  allowlist file reviewed with it.
- **Client:** Site view stage, identity fields, link menu with ticks; the
  home page's description row in Checks.
- **Docs:** README (the publisher), ARCHITECTURE.md §7, §13, §17.

## Follow-up

- **`page.spec.ts` "follows a typed title" fails on the shared test site.**
  It allows 1 s from the last keystroke to the new card's image. The client
  alone spends about 700 ms of that: the draft save waits 400 ms, and the
  read-back waits 300 ms after the editor's signal. Three round trips and
  the image load come on top. At the gate it failed 10 of 10 runs with this
  change's build. It also failed 5 of 6 with the build from before this
  change, so this change's client is not the cause. The gate could not run
  the server from before this change, so the server side is not ruled out.
  It passed on the same site at the previous change's gate. Measure it on a
  quiet machine and in CI. If it holds there, the 1 s bound is the product's
  promise and the two waits are what to shorten; the test is not loosened.
- **Suites the gate did not run.**
  - Playwright `headless`, `headless-frontend`, `ai`, `complex`,
    `compose-firefox`, `compose-webkit`, `schema-kinds`, and
    `schema-templates`' recipe and list page specs.
  - The Canvas contract job.
  - The kernel classes other than those named in task 4.2. A kernel test
    took three to five minutes on the shared site, so the rest is for CI.

  The gate ran the Playwright projects this change touches: `coupled`,
  `publisher` and `schema-job.spec.ts`.
