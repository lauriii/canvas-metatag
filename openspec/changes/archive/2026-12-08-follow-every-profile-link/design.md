# Design

## Context

See proposal.md for why. `Publisher::components()` reads every component
that renders with the front page as anonymous visitors see it: the front
page's own tree first, then the page regions or the page variant the front
page resolves to (`Sources::tree()`). For each component with a link or a
copyright line it returns `{source, uuid, label, links: [{prop, url,
profile, offered, email}], legal}`. `profile` is true for a page (a host and
a path) on a host of `data/profile-hosts.json`, a list that also holds video,
code and knowledge base hosts. The `label` is the component type's label
(`Sources::instances()`), so it reads "Button" or "Text" on a component
library theme. Everything after that read assumes that the footer is one
component:

- `footerOf()` (`extension/src/publisher.ts`) takes the last component that
  has a profile link. `profileDrift()` compares the typed profiles with that
  component by exact set equality. `footerProfiles()` builds the fix from it
  alone.
- `identity.links.same_as` holds one `{source, uuid, props, hosts?}`. This
  shape is in the type, in `shipped()`, `followProfiles()` and
  `tickedProps()`, in `FollowMenu` (one Follow button per component), in
  `Publisher::compute()` and `followed()`, in `Values::cleanIdentity()` and
  in the config schema. Following a second component replaces the first.
- The words come from `label`: "Match your button's profiles", "From the
  button", "Links in the button on every page", "The text says …".
- `Publisher::links()` hands the raw stored `identity.links` to `compute()`,
  `followed()` and `refresh()`. `Values::cleanIdentity()` runs only on an API
  save and when a page reads the identity, never on config import or recipe
  apply.

The demo footer has five components with links: an email Button, a partner
Button (offered, not a profile), the copyright Text, and one Button for each
of two network profiles. They are all in one page variant region. Research fed
these exact components into the current rules (vitest, read-only) and got
`profile-drift` counted, `identity-incomplete` listed, and a fix that ships
one of the two profiles alone.

## Goals / Non-Goals

**Goals:**

- A fresh site whose profiles are separate components has 0 to improve.
- One click ships every profile link of the site's chrome.
- A correct typed list is never reported.
- A link the site merely mentions (a video, an article) is never proposed.
- Rows name places, not component types.
- The safety model stays as it is: explicit ticks, a partner unticked, a
  moved link dropped, and now an untick kept.

**Non-Goals:**

- A profile claim nobody ticked.
- Reading menus or parent groups.
- Canvas instance labels.
- Changing how email follows a link.

## Decisions

### D1. One entry per followed link, in any component

`identity.links.same_as` becomes:

```yaml
same_as:
  links:            # at most 30
    - { source: region, uuid: ef9cee08-…, prop: href }
    - { source: region, uuid: cdf131bb-…, prop: href }
  hosts: [ … ]      # optional, at most 10, unchanged meaning
```

Each entry has the email link's shape, so `Values::cleanIdentity()` checks
an entry exactly as it checks `email`: the source is `region` or
`front_page`, the UUID is valid, and the prop matches
`^[A-Za-z0-9_]{1,64}$`. Duplicate entries are removed. An empty list (or the
earlier shape with no props) is refused: following nothing is not
following, and it would show a linked box that claims nothing. The cap is 30
entries, not 10, because one profile linked in both the header and the
footer is two entries (below). `hosts` keeps its meaning: the hosts of links
ticked by hand, off the profile host list. It stays at the top level because
a host is ticked for the publisher, not for one component. That also makes
reading the earlier shape lossless (D6).

- `Publisher::compute()` indexes the components by `source:uuid` as it does
  now and loops over the entries. For each entry it adds the link's URL when
  the link is offered and `ships()` with the hosts. Then it removes
  duplicates.
- `Publisher::followed()`, for an editor without site permission, keeps
  each component that one of the entries (or the email link) names, and
  only the props those entries name.
- In the dialog, `shipped()` loops over the same entries.
- **One choice per profile address.** `profileChoices(components, current)`
  gives the follow menu one choice per comparable URL among the offered
  links: the URL, its place (D4: "On every page" when any copy is in a
  page region, else "On your home page"), every `{source, uuid, prop}` that
  carries it, and whether it comes ticked. A header and a footer that link
  the same profile give one tick, and "Follow ‹n› links" counts profiles,
  not copies.
- **What comes ticked.** While Profiles follow nothing, the choices among
  the site's profile links (D3) come ticked; every other offered link
  (a partner, a video on the home page while the chrome has profiles) comes
  unticked. Once Profiles follow links, a choice comes ticked only when one
  of its entries is stored and still ships. There is no per-component
  fallback, so unticking a component of its own (one Button per network)
  is remembered, and a new profile link added later comes unticked.
- `followProfiles(components, ticked, current)` returns one value for all
  components. It holds every entry of every ticked choice, so a copy added
  later in the header is followed with the footer's. It keeps a stored entry
  the menu did not show ticked and nobody unticked (a link that moved off a
  profile host) only while its component is read now. Entries of components
  that are not read now (buttons deleted and re-added, with new UUIDs) are
  dropped. With no component read at all (an unpublished front page) the
  menu offers only Unlink, so the stored entries stay until then. It also
  holds the hosts of ticked links that are off the profile list.
- `shipped()` and `Publisher::compute()` remove duplicate URLs by the
  comparable URL (D3), keeping the first copy's, so a header and a footer
  that spell one profile differently ship it once, as the menu ticks it.
- Email keeps one Follow per address; `tickedProps()` is removed.

Alternatives:

- **One entry per component, `{source, uuid, props}`.** This stays closer to
  today's shape. But every reader then needs two loops, and the email shape
  is not reused. Rejected.
- **Hosts per entry.** Reading the earlier shape would need the components
  read, to learn which prop each stored host belonged to. It would also
  change which links ship when two links share a host. Rejected.
- **Follow the parent group of the buttons.** `Sources` drops tree
  parentage, the group's label is "Group", and themes nest differently.
  Rejected.
- **Only fix the rule and keep one component.** `sameAs` would still carry
  one profile, so finding (c) would stay. Rejected.
- **Store the unticked links too**, so a new link could be told from an
  untick. That is a second list to clean, cap and explain for a signal
  (a new profile) that has no visible search appearance. Rejected.

### D2. No profile claim without a tick

Two other options were weighed and not taken:

- A setting "follow every profile link on the site", which needs no tick
  and never drifts.
- Shipping the site's profile links automatically while nothing is set up.

Both would ship a partner's profile link added later (a page on a profile
host, such as a partner's company page) as the publisher's own identity
claim. That is the README non-goal "guessing profiles". It also breaks
`site-seo` "A followed profile stays the publisher's". `sameAs` has no
visible search appearance, so the zero-config look of a shared or searched
page does not depend on it. A one-click fix is enough. Reopening the
non-goal would need a product-owner decision, and none is recorded.

### D3. The rule: the site's profile links, missing ones only

`siteProfiles(components)` returns the site's profile links: the links with
`profile: true` of the `region` components, or, when no region component has
one, those of the `front_page` components. They come in component order,
with duplicates removed by the comparable URL. The comparable URL is
trimmed, with no scheme, no leading `www.` and no trailing slash, and its
host in lower case, so `http://WWW.social.example/halla/` and
`https://social.example/halla` are one profile. The path is kept as written:
some networks tell handles apart by case, so `/Halla` and `/halla` are two.
`Publisher::compute()` builds the same key (`mb_strtolower()` on the host).
Scoping to the chrome keeps the home page's content out: a
"Watch us roast" video, a reference article or a staff member's profile in
the page body is offered unticked and never named. A site whose footer is
part of the home page's own tree, with nothing in the regions, still gets
its links.

`profileDrift(identity, components)` returns `null` when Profiles follow
links. Otherwise it returns the site's profile links whose comparable URL is
not in the typed list. `null` means none is missing.

- **Typed profiles exist.** The row `profile-drift` is listed, to improve:
  - message: "Match the profiles your site links"
  - detail: "‹Place› links ‹host›, ‹host› and ‹host›, which Profiles don't
    list." It names the missing links' hosts only, each host once.
  - fix: when every typed profile is one of the site's profile links,
    "Use these profiles", which sets `identity.links.same_as` to every
    entry of every site profile link (each copy). Following then loses
    nothing and keeps Profiles in step. Otherwise "Add these profiles",
    which sets `identity.same_as` to the typed list plus the missing links.
    Following would drop the extra typed ones (a knowledge base entry, for
    example), so this fix keeps them. "Add these profiles" is offered only
    while the result stays within the typed list's cap of 10; past it the
    row keeps only its jump, and Site › Profiles still shows its detail
    with no button.
- **No profile ships** (nothing typed, and nothing followed or nothing the
  followed entries give now). The rule adds no row. `identity-incomplete`
  already lists "no profile link" as good to know. When the site has
  profile links, that row takes the detail "‹Place› links ‹host› and
  ‹host›." and the fix "Use these profiles". It is one row for one cause,
  never counted. While it carries that fix, its jump goes to
  `identity.same_as`, so the administrator lands on the Profiles box the
  click changed, not on the first gap (often Logo). The same row shows under
  Site › Profiles: `Field.tsx` keeps a Site row with a Site fix under its
  field for this one good-to-know row too, so the field shows the line and
  "Use these profiles" where the caption says "Add a profile link". After
  the buttons are replaced (new UUIDs) the followed entries give nothing,
  so this row offers the way back. This line, and the drift row's, goes as
  soon as Profiles hold typed text that differs from the saved value, before
  it is committed on blur: Checks read the saved Site, so the line would
  speak of what the typing is changing.
- **Profiles follow links and some ship.** No row, as today. A profile link
  added later comes unticked in the menu (D1), and the box lists what
  ships. A row could not tell a new link from one that was unticked on
  purpose, so it would nag forever.

‹Place› is "Every page" for region links and "Your home page" for front page
links. Since `siteProfiles()` takes one of the two, the drift row and the
identity row always name one place. One `placeWords()` in `publisher.ts`
gives these words to every caller (D4); only the linked box can name both
("From links on your site"), when the administrator ticks links in both
places by hand.

The rule is still a pure function of the identity and the publisher's
components. `make-the-module-agent-ready` can therefore port it to the
server through its shared fixtures. The `seo-checks` identity requirement
that change modifies keeps its text: "no profile link" is still listed as
good to know, and a link that follows the site's profile links still counts
by what it ships. The new detail, fix and jump are specified in this
change's own drift requirement, so the two changes archive in either order.
That requirement states the one exception to the identity row's "first
gap": while the row offers "Use these profiles", it leads to Profiles.
When `make-the-module-agent-ready` archives, its "In the dialog it MUST
lead to the first gap" needs the same exception written into it; its task
3.7 records that.

Alternative: one fix that always follows the links. It silently drops
typed profiles that the site does not link. Rejected.

### D4. Places, not component types

| Where | Today | Now |
|---|---|---|
| Follow menu title | "Follow footer profiles" / "Follow profiles on your site" | "Follow profiles on your site"; email "Follow an email on your site" |
| Follow menu group | "Links in the button on every page" | "On every page" / "On your home page" |
| Follow menu tick | one per link prop | one per profile address, its copies followed together |
| Follow button | one per component | one: "Follow ‹n› links" (disabled with no tick: "Follow the ticked links") |
| Nothing to follow | "Nothing to follow in the button"; "The button has no email link now." | "Nothing to follow on your site"; "Your site has no email link now."; with nothing read at all (an unpublished front page), "Visitors see no links on your site now: your home page may be unpublished." |
| Proposal action | "Use these profiles" ghost 24, "Use it" soft 28 | both ghost 24, as an issue line's fix |
| Linked box tag | "From the button" | "From links on every page" / "From links on your home page" / "From links on your site"; email "From a link on every page" / "… on your home page" |
| Legal name note | "The text says “…”" | "A line on every page says “…”" / "A line on your home page says “…”" |

Only the ticks scroll: in a short frame the title and the groups scroll
inside the menu, and "Follow ‹n› links" stays whole under them, so the menu
never opens with its one action cut by the frame. A control reached by
keyboard is moved into the scroller with room for its ring. When the frame
is too short below the field, the menu may cover the dialog's header too,
and opens on the side of the field with more room.

Ticks stay in reading order. Groups follow the order in which the server
lists the components, and each tick is a tab stop, as now. The group is a
`role="group"` named by its heading. `Publisher::components()` keeps
`label`: the dialog stops showing it, but removing it would change types,
`ApiTest` and a docblock for no visible gain, and a queued change may still
name sources by it.

Alternative: Canvas's own per-instance label (`ComponentTreeItem::getLabel()`)
with the type label as a fallback. Most instances have no label of their
own, so the fallback ("button") is what would show. It would also be a new
Canvas internal. Rejected; `derive-structured-data-from-components` can
make its own choice for its sources.

### D5. Zero-config result on a fresh site with one component per profile

A fresh site on a component library theme has its footer in a page variant
region, with one Button per network profile, two in all. Nothing is typed or
followed in Site.

- Every page's head is unchanged: no `sameAs`, because nothing is claimed.
- Checks: 0 to improve. The good-to-know row reads "Search engines know
  little about who runs this site: no profile link." with "Every page links
  ‹host› and ‹host›." and "Use these profiles", which leads to Profiles.
- Site › Profiles shows the same line and "Use these profiles". Its link
  button opens "Follow profiles on your site", with the group "On every
  page", both profiles ticked and any partner link unticked, and "Follow 2
  links". A video link in the home page's content, if any, is listed
  unticked under "On your home page".
- After one click and Save: `sameAs` names both profiles on every page, the
  sentence reads "with profiles on two networks", the box says "From links
  on every page", and Checks lists nothing about profiles.

A site whose footer is one component with several link props gets the same
results, with one group and one component. A header and a footer that link
the same two profiles give the same menu: two ticks, "Follow 2 links", four
entries stored.

A headless site reads the same components: the regions are those of the
page variant the front page resolves to, else of the default theme, whether
or not the frontend renders them. The rows and the box say "every page"
from that read; a frontend that draws its own footer and no Drupal region
gives no region links, so the front page's are used, or none.

### D6. The earlier shape is read everywhere

`Values::cleanIdentity()` reads `identity.links.same_as` in the earlier
shape `{source, uuid, props, hosts?}` as one entry per prop with that
`source` and `uuid`, keeping `hosts`. `Publisher::links()` returns the links
through `cleanIdentity()`, so `compute()`, `followed()` and `refresh()`
only ever see the new shape, and a malformed link is dropped there as it
already is when a page reads the identity. Configuration in the earlier
shape therefore keeps shipping both links wherever it comes from: a config
import of a sync directory exported before the update, a contrib recipe, or
the stored config before the database updates run.

`canvas_metatag_post_update_profile_links()` still rewrites the stored
config once, through the same conversion, so stored config matches the
schema (kernel tests check config against it) and the next export carries
the new shape. It saves through the editable config, as the other
post-updates do. Nothing ships differently. `Publisher::key()` hashes the
cleaned links, so the cache key is the same before and after the rewrite,
and heads need no invalidation. The demo recipe is updated in the same
change.

## Risks / Trade-offs

- **A partner's link on a profile host in the chrome comes ticked**, as it
  does today. While Profiles are typed, the rule reports it until it is
  typed or until Profiles follow the site's links with it unticked. → This
  is unchanged from the current behaviour, and the menu says "Only ticked
  links are your profiles".
- **A profile linked only in the home page's content is not proposed** while
  the chrome has profile links. → It is listed unticked under "On your home
  page" and can be ticked. A site whose only profiles are in the home page's
  content (no region has one) gets them proposed as before.
- **A new profile button after following comes unticked** and nothing
  reports it. → An untick must be remembered, and the box lists what ships.
  The good-to-know row returns only when nothing ships.
- **Thirty followed entries at most.** The save refuses a thirty-first with
  the field's message. → Ten profiles in both the header and the footer are
  twenty. A site with more is not plausible, and each entry stays small.
- **"Every page" is the chrome the front page resolves to.** On a site with
  several page variants, another page may render another footer; a headless
  frontend may not render the regions at all (D5). → The words name where
  the module read the links, which is the same read `sameAs` ships from.
  The softer "Your pages link …" says less and is no more true.
- **A host ticked by hand applies to every followed entry**, not only the
  component it was ticked in, so a followed link that moves to that host
  still ships. → Hosts are ticked deliberately, one by one, and the earlier
  shape stored them the same way for its one component.
- **The fix differs by case** ("Use" or "Add"). → Each label says what it
  does. The detail is the same sentence in both cases.
- **Copy changes on camera.** The demo video's Legal name note and sentence
  change, but no selector the recorder uses changes. → Task 6.3 checks it.

## Review decisions

A review of this plan raised sixteen findings. All are applied except where
noted.

- **Applied:** the site's profile links scoped to the chrome (D3), unticks
  remembered by ticking only stored entries once followed (D1), entries of
  components no longer read dropped on Follow and the identity row's fix
  whenever nothing ships (D1, D3), the earlier shape read by
  `cleanIdentity()` and `Publisher::links()` (D6), one tick per profile
  address with every copy stored (D1), the unrunnable unlink step dropped
  from the site-4 check (task 7.2), the identity row's jump to Profiles (D3),
  the one-click under Site › Profiles (D3), the note that stays named in the
  proposal, the headless and variant wording as a Risk (D5), the comparable
  URL without scheme and `www.` (D3), the e2e seed's footer in a page region
  (task 4.1), hosts named once (D3), "Add these profiles" only within the
  cap (D3), `label` kept (D4), and the top-level hosts as a Risk.
- **Kept, not dropped: the post-update.** With `cleanIdentity()` reading the
  earlier shape, the post-update is no longer needed for anything to ship.
  It stays so that stored config matches the schema (kernel tests and
  config inspection check it) and so the next export writes the new shape.
  It reuses the conversion, so it is a few lines.
- **Partly applied: the cap.** The review offered counting the cap in unique
  URLs or raising it to 30 while keeping 10 unique profiles. The entry cap is
  30 and there is no separate cap on unique profiles: `cleanIdentity()` is a
  pure check that cannot read components to count unique URLs, and an
  eleventh real profile does no harm. The typed list keeps its cap of 10.
- **Not applied: a "New on your site" marker.** Without storing every
  untick, a marker would show on a deliberately unticked link forever,
  which is the nag the review warned against. The proposal's out-of-scope
  bullet says so.
- **Not applied: an `IdentityLinkTest` case for the video link.** Which
  links come ticked is decided in the dialog; the server ships only what is
  stored. The case is proved by vitest and by the e2e seed's video link.
- **Not applied: softer place words.** "Every page" stays (see Risks).

### Round 2

A review of the built change raised sixteen more findings. Applied:

- The save bar counts fields, not lines (two refused Profiles lines are one
  field), and a Checks fix that changes Site and moves to its field keeps
  Discard and Save in the bar at once, the "Moved to" message aside. Both
  are `seo-dialog` rules, so this change carries a `seo-dialog` delta.
- The drift row's line shows under Profiles without a fix too (past the
  cap), and either line goes while Profiles hold uncommitted typed text.
- The comparable URL keeps the path's case (D3), on both sides alike.
- `Publisher::links()` returns early on an empty `identity.links`, so an
  entity save on a site that follows nothing costs nothing; an empty list
  of followed links is refused (D1).
- The follow menu: only the ticks scroll, the unpublished front page has
  its own sentence (D4), and the Legal name's "Use it" is a ghost 24 like
  every proposal under a field.
- `make-the-module-agent-ready` gets task 3.7 for the identity row's
  exception (D3), and `design-system.md` §Guidance names the identity
  row's line under Profiles.
