# Design

## Context

See proposal.md for why. The identity is part of `canvas_metatag.site`
(simple config, last save wins, live at once). Its nodes `{home}#identity`,
`{home}#logo`, `{home}#website` are on every owned page, so every head
carries `config:canvas_metatag.site`. On the test site the header and footer
are components inside every page tree, not in page regions. After
`read-page-components`, `Sources` can read a component prop on any entity
with the visitor account rule.

## Goals / Non-Goals

**Goals:** a publisher that reads back in one sentence; identity values that
cannot disagree with the footer; no site-wide cache churn from linking.

**Non-Goals:** reading profiles from arbitrary pages; guessing profiles.

## Decisions

### 1. Linked identity values

Profiles and email may follow a component that renders with the front page,
in a page region or in the front page's own tree. The link is stored as
`identity.links.same_as = {source: region|front_page, uuid, props, hosts?}`
and `identity.links.email = {source, uuid, prop}`. Both sources resolve
into a derived value (`Publisher`) stored in `cache.default`, keyed by
language and by the links and front pages (never by the request's host),
under the tag `canvas_metatag:identity`. Heads carry that tag, never the
front page's own tags.

*Alternative:* add the front page's tags to every head (rejected: each
front page publish would clear the whole site's page caches).

The value is read from the front page's render (its own tree and its
chrome) as an anonymous visitor: a front page anonymous visitors may not
view (unpublished, or access-restricted) gives nothing, so its links never
reach `sameAs` or `email`. It is recomputed on a save of the front page, a
page region, a page variant or a content template (a node front page renders
with one) (`PublisherHooks`, through the entity insert, update and delete
hooks), and on a switch of the default theme or of Canvas's settings
(`Publisher::onConfigSave()`); the tag is invalidated only when a value
changed. One path, one tag, for both sources: a region save that does not
change a followed link leaves the tag alone. A link on the site's own
domain is never offered; the request's host is excluded only from what the
menu offers, never from what ships, so the cached value is the same
whichever host (or drush) computes it. Coupled pages render their chrome, so a region
save rebuilds them anyway; the tag is what keeps headless heads, and every
page's head after a front page save, cached (`IdentityLinkTest`
`testInvalidation`, `testRegionLinks`).

### 2. Profiles are ticked

The link menu for Profiles lists a component's link props with a tick each.
Ticks are pre-set only for pages on a short allowlist of profile and
knowledge-base hosts (`data/profile-hosts.json`, reviewed with the rules
file): a network's own home page (a host without a path, often a theme's
placeholder icon) is the network, not the publisher, and is never offered.
Same-site links, links on a registrable domain of the site's hosts (its last
two labels, three under a country's common second level such as `co.uk`),
links to an address by number and `mailto:` are never offered either. Each
tick is a checkbox of its own, a tab stop each. The menu pre-ticks a stored
tick only while its link still ships, so confirming it never adds a moved
link's host; such a stored tick stays stored, unticked (as does one whose
link is not offered now), so it ships again once its link points at a
profile again. Only unticking a shipping link drops it. Stored: the ticked
props (a
footer has a link prop per profile; a prop of several links is not offered
item by item), and the hosts of links ticked by hand that are off the list
(`hosts`). `sameAs` asserts the same entity, so partner, client, credit and
policy links must never reach it: a ticked prop ships only while its link
is a profile page or on a host ticked by hand (`Publisher::ships()`), so a
ticked link an editor later points at a partner's site drops out.

### 3. Identity depth

New keys: `site_name` (website node name; default the identity name),
`description`, `email`, `telephone`, `address {street, locality, region,
postal_code, country}`, `opening_hours` (days and times, the site timezone),
`subtype` (`Organization`, `LocalBusiness` and a short list of its kinds,
listed in reference.md).
A local business emits its address and `openingHoursSpecification` on the
identity node.

### 4. Verdicts

The Site stage shows the `site-name` verdict (from `rethink-structured-data`),
`organization-logo` for organizations only, and a new `business-details`
feature (required name and address; recommended telephone and opening
hours; `local-business` was already the id of the page feature for a place,
which never judges the identity). The site's own node is judged as any kind
of what it is (the rules' `subtypes`), so a store earns the logo verdict as
an organization. The dialog judges the edited identity with the client's
mirror of the rules (`itemVerdicts()` for a site node), so the lines follow
what is typed before it is saved; a local business without an address reads
"Business details · Needs an address", as a missing logo reads "Needs".
The lines are drawn by the same verdict list as the home page's Schema stage
(under "In search results", at the stage inset), and each opens the same
detail: what the feature needs and has, each missing fact a step to its
field. The sentence says who and
where ("Humanify Studio, a store in Tampere, with profiles on two
networks."), built from the identity as it ships (`publisher.ts`); contact
details and hours are the fields' to say, so the stage stays short at 350
px.

### 4b. Site at rest (review round 1)

The default view holds what most sites need: Represents, Name, About,
Profiles, then Other names with the Site name beside it (its note on focus
only). An organization's kind, legal name, contact details, address and
hours are one "Business and contact" row, closed at rest, whose summary
says what is set ("Store · Tampere · Phone", each part isolated for text
direction, or "Not set"); choosing a kind there keeps the address in sight.
A followed Profiles or Email value is drawn as any linked value
(`.seo-linked-box`: its source tag, what it gives now, profiles one per line
as typed ones are, "Unlink ‹label›"), and the follow menu hangs from the
field's start edge, capped to the room the frame has and scrolling within.
When the followed component offers nothing now, the box still opens the
menu, which says why and offers to unlink. The country is the
same filterable picker as a place's (`choicesOf`).

### 5. Legal name proposal

A copyright line in a region or front page component ("© 2025–2026 Humanify
Example Ventures Inc.") is parsed for a name after the years; it is offered
as guidance with "Use it". Never applied by itself.

### 6. Save effect

Every Site setting applies to every page, so the effect is known without
asking: any unsaved Site edit makes the bar read "Live on every page when
saved" and the button "Save and apply" (`footer()`), after a refusal too.
Only a warning of its own replaces the line (the site hidden, a removed
code). The `putSite` dry run stays for the currency, whose effect it counts.

### 7. The identity description on the home page

Moved from `add-home-page-defaults` D10 on 2026-11-14, when this change
moved after it. The identity description is a site-wide text, so only the
owned front page falls back to it (cut like any derived description) when it
has no description of its own; no other page gets it. A description of its
own is a typed one, or a node's summary or a field named for a description;
a cut of the page's own text (a Canvas page's text, a node's body) is not,
so it never beats the identity description, on either kind of front page.
Drupal's slogan is a tagline, never a description. The site card's line is
the slogan, else the identity description shortened at its first clause,
left out when it is the description shared beside the card (compared
without end punctuation: a one-sentence description).

## Canvas internals relied on

Region component trees and the front page tree, through `Sources` (rows added
by `read-page-components`). `hook_entity_insert`, `hook_entity_update` and
`hook_entity_delete` for the front page, page regions, page variants and
content templates (`PublisherHooks`), and the config save event for
`system.theme` and `canvas.settings` (`Publisher::onConfigSave()`), to
recompute the derived identity: ARCHITECTURE.md §11 has the row,
`IdentityLinkTest` the kernel tests.

## Risks / Trade-offs

- [The allowlist misses a profile host] → the editor ticks it by hand; the
  allowlist is reviewed yearly.
- [A footer link changes and the head lags] → every source is recomputed
  on a save of what renders with the front page, or on a theme or page
  variant switch.
- [A cache rebuild empties the derived values] → the next recompute stores
  them without invalidating the tag: no head was built from a value that
  was not kept.
- [A local business without hours reads incomplete] → hours are recommended,
  so the verdict can still show.
- [A profile page about another person with the publisher's name] → while
  the identity is a person, a profile page whose person has the identity's
  name (ignoring case) is taken to be the publisher. Two people of one name
  on one site collapse into the publisher; an organization publisher never
  does.
- [Every content template save reads the front page again] → once per
  language, only while something follows a component; it invalidates
  nothing unless the value changed.

## Migration Plan

Existing identity values are unchanged; the new keys start empty and
`site_name` defaults to the identity name, so output is unchanged until
something is set. Rollback: remove the new keys before downgrading.
