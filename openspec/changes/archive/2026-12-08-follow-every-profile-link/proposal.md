# Proposal

## Why

The demo video was recorded on a site whose footer comes from a component
library theme. That footer has no single "footer" component. Each social
profile is its own Button component, one per network. The
recording showed four problems, quoted from the feedback:

- (a) "the Checks rule compared only with the last button";
- (b) "its message named the component type, not where the links are:
  'Match your button's profiles. Your button links mastodon.social'";
- (c) "Site settings › Profiles (identity.links.same_as) can follow only ONE
  component prop, so sameAs never got Bluesky";
- (d) "with nothing set up, every page showed '1 to improve' (that rule, plus
  a 'no profile link' note), undercutting 'already in shape'".

Research reproduced every one of them and found a fifth that the video did not
show. Typing both profiles by hand still raises the warning, because the rule
compares the typed list with one button's links by exact set equality. Typing
only the second one clears it, so the rule pushes the administrator to remove a
correct profile.

All five are module bugs, not demo setup. The module assumes that "the
footer" is one component with one link prop per profile. The archived design
of `describe-the-publisher` states that assumption, and every test fixture
is one multi-link footer component. A site on such a theme hits these
problems with nothing set up. The demo recipe hides (c) and (d) by making
Profiles follow one of the two buttons, and the `demo-site` spec writes that
workaround down.

Primary sources:

- schema.org `sameAs`: "URL of a reference Web page that unambiguously
  indicates the item's identity." It is an identity claim, so a wrong one
  is worse than none. Ticks stay explicit, and a link the site merely
  mentions (a video, an article) is not proposed as one.
- Organization structured data documentation: "You can provide multiple
  `sameAs` URLs"; "There are no required properties"; some properties "are
  used behind the scenes to disambiguate your organization". Dropping one of
  two profiles loses that signal. A missing profile has no visible search
  appearance, so it is good to know, not something to improve.

## What Changes

- **Profiles follow ticked links in any number of components.** The follow
  menu becomes one list of ticks, grouped by where the links are ("On every
  page", "On your home page"), with a single "Follow ‹n› links" button. Each
  profile address is one tick, even when the header and the footer both link
  it, and following it follows every copy. `sameAs` carries every ticked
  profile. Following a link no longer replaces links followed in another
  component.
- **The site's profile links are the chrome's.** The links the module
  proposes as the site's profiles are the profile pages in the page regions
  (the header and footer, in practice). Only a site with none there uses the
  front page's. A video or article link in the home page's content is
  offered unticked and never named as a profile.
- **Ticks are what is followed.** While nothing is followed, the site's
  profile links come ticked. Once Profiles follow links, only those come
  ticked: a link unticked on purpose stays unticked, even when it is a
  component of its own.
- **Stored shape.** `identity.links.same_as` becomes
  `{links: [{source, uuid, prop}] (at most 30), hosts?}`: one entry per
  followed link, each shaped like the email link. The earlier
  `{source, uuid, props, hosts?}` is still read, wherever it comes from (a
  config import, a recipe), and a post-update rewrites stored config once.
  Entries of components the site no longer has are dropped the next time
  the administrator follows.
- **The drift rule compares with the site's profile links.** It no longer
  looks at the last component that has a profile link, and it reports only
  the links missing from the typed profiles, so an extra typed profile (a
  knowledge base entry, for example) is fine. The row names the place, not
  the component type: "Every page links ‹host›, which Profiles don't list."
  Its fix is "Use these profiles" (follow the site's profile links) when that
  keeps every typed profile. Otherwise it is "Add these profiles", which
  adds the missing links to the typed ones.
- **Nothing set up shows no row to improve.** While no profile ships, the
  site's profile links are named in the existing good-to-know identity row
  ("…: no profile link."), and that row offers the same "Use these profiles"
  and leads to Profiles. Site › Profiles shows the same line and button. The
  count stays at 0. The good-to-know note itself stays until the
  administrator clicks once: `sameAs` is an identity claim, so the module
  names the links but claims nothing without that click. This answers (d):
  the counted row goes, and the note stays and now says what to do.
- **Place words instead of component types, everywhere the publisher names a
  component.** These are the follow menu's groups and title, the linked box
  ("From links on every page"), the "nothing to follow now" note, and the
  Legal name proposal ("A line on every page says “Halla Coffee Oy”").
- **Demo.** The recipe makes Profiles follow both footer buttons. Its comment
  and README stop describing a workaround, and the `demo-site` scenario says
  `sameAs` names both profiles.

## What a finding turned out not to need

- **Canvas's per-instance component label** (the research's item 14).
  Naming a place by a Canvas instance label would add a Canvas internal, with
  an ARCHITECTURE row and a test, for a label most sites never set. Place
  words say where the links are on every site, so instance labels are not
  used (design D4).
- **Removing the component type label from the publisher's payload.** The
  dialog stops showing it, but the field stays: removing it is churn, and a
  queued change may name sources by it.
- **The email link.** Email still follows one link, because an email is one
  value. Only its menu groups and its "nothing to follow" words change to
  place words.
- **Head invalidation.** `head-output` "A linked identity invalidates heads
  only when it changes" already speaks of followed links, not of one
  component. Its behaviour holds per followed link and is proved by a new
  `IdentityLinkTest` case, with no spec change.
- **Profiles kept in a menu block** (one theme styles a `social` menu). Only
  component link props are read today, and reading menus would be guessing
  profiles, a README non-goal. Out of scope.

## Out of scope

- Following every profile link automatically, either as a setting that
  follows new links without a tick or as a zero-config default. A
  partner's profile link added later would ship as the publisher's own
  identity claim. That reopens the non-goal "guessing profiles", and it would
  need an explicit product-owner decision. None is recorded, so this
  change does not reopen it (design D2).
- Following the parent group of several buttons (design D1).
- A row or a marker when Profiles follow some of the site's links and a new
  profile link appears later. The module cannot tell a new link from one
  unticked on purpose without storing every untick. The new link shows
  unticked in the follow menu, and the linked box lists what ships, so the
  administrator sees it is not followed (design D3).

No README non-goal is reopened.

## Decisions this relies on

- Product owner, on the demo video: "address all feedback"; the quality bar
  is "immaculate", with strong zero-config defaults, plain words and the
  least code that works.
- Decision 2: neutral wording. No network, theme or vendor is named in UI
  copy or specs (the hosts in a row are the links' own).
- The archived `describe-the-publisher` safety model stays: ticks are
  explicit, a partner's link comes unticked, and a ticked link that moves
  to another site is dropped unless its host was ticked by hand.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `site-seo`: Profiles follow ticked links in any number of components, one
  tick per profile address. The site's profile links are the page regions'
  (the front page's only when no region has one), and an untick is kept.
  The linked box, the follow menu and the Legal name proposal name places,
  not component types. A network's home page never counts as one of the
  site's profile links. Profiles show the one-click while no profile ships.
- `seo-checks`: the drift rule is renamed and reworked. It compares with
  the site's profile links and reports only the missing ones. While no
  profile ships it adds no counted row; its words go into the identity row.
- `demo-site`: the demo follows both footer profiles, and `sameAs` names
  both.
- `seo-dialog`: the save bar counts refused fields, not refused lines, and
  a Checks fix that moves to its field keeps Discard and Save in sight at
  once (both met while reviewing this change's Profiles rows).

## Impact

- Server: `src/Publisher.php` (`compute()`, `followed()`, `links()` reading
  cleaned links, the `linked()` docblock), `src/Values.php`
  (`cleanIdentity()` links, the earlier shape read),
  `config/schema/canvas_metatag.schema.yml` (`same_as.links` sequence),
  `canvas_metatag.post_update.php` (stored config rewritten once).
- Dialog: `extension/src/types.ts` (`IdentityLinks`),
  `extension/src/publisher.ts` (`shipped()`, `followProfiles()`,
  `profileChoices()` in place of `tickedProps()` for Profiles,
  `siteProfiles()` in place of `footerOf()`/`footerProfiles()`,
  `comparable()`, `profileDrift()`, `legalProposal()`, one `placeWords()`),
  `extension/src/checks.ts` (`profile-drift`, `identity-incomplete`'s detail,
  fix and jump), `extension/src/components/Publisher.tsx` (`FollowMenu`,
  `followedSource`, the Legal name note), `extension/src/components/Field.tsx`
  (the identity and drift rows under Profiles), `extension/src/model.ts`
  (`footer()`: fields counted, a jump's message beside the save buttons),
  `extension/src/styles.css` (the menu's scroller), the built
  `extension/dist`.
- Tests: vitest `publisher.test.ts`, `checks.test.ts`, `model.test.ts`; PHPUnit
  `IdentityLinkTest`, `PublisherTest`, `ValuesTest`, `PostUpdateTest`;
  Playwright `publisher.spec.ts`, with the e2e seed's footer split in two
  and moved to a page region, and a video link on the home page
  (`tests/src/TestSite/CanvasMetatagTestSetup.php`).
- Demo: `recipes/canvas_metatag_demo/recipe.yml`, its README; the demo video
  recorder is checked against the new copy.
- Docs: README (Profiles), ARCHITECTURE.md (the stored shape, the publisher
  test rows).
- Queued changes: `make-the-module-agent-ready` modifies `seo-checks` "Site
  identity is reported only to those who can fix it". This change leaves
  that requirement's text alone, so both changes archive in either order.
  Its own drift requirement states the exception: while the identity row
  offers "Use these profiles", it leads to Profiles, not to the first gap.
  When that change archives, its "In the dialog it MUST lead to the first
  gap" needs the same exception: its task 3.7 says so.
  The reworked rule is still a pure function of the identity and the
  publisher's components, so that change can port it to the server through
  its shared fixtures. `make-value-sources-clear` renames the follow menu's
  groups. Its vocabulary pass (its task 9.1) re-reads this change's place
  words. `derive-structured-data-from-components` may still name sources by
  the component's label, which this change keeps in the payload.
