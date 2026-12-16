# Design

## Context

Read proposal.md first. Every file:line below was checked against the
worktree on 2026-12-13. Where PLAN.md §5.6 and the code disagree, the code
wins. Those places are listed at the end, under "Where the plan is wrong".

## Decisions

### D1. Suggest once; never follow

Profiles and Email become plain typed values again. Site offers what the site
links, once, and the administrator saves it like any other value.

- The fix for dropped profiles comes from reading every component, not from
  storing more of them. The suggestion lists profile links across all
  components, so the two-button footer gives both profiles.
- Following needed a per-language cache, a cache tag, an entity hook on
  every save, a config event subscriber and a stored instance UUID. All of
  that existed to keep a value in step that changes a few times a year.
  Checks already tells the administrator when the two differ (D4).
- Exported configuration no longer names a component instance.

Rejected:

- **Land the parked branch, re-cut without its demo, recipe and post_update
  hunks.** About +2.4k lines for an opt-in feature. It keeps the instance
  UUIDs in config and the save hook, so the machinery stays and grows.
- **Drop suggestions too, typed only.** That is the least code. But the
  zero-config site that already links its profiles in a footer would have to
  copy them by hand, and Checks could no longer say a profile is missing.
  The reader that suggestions need (`Publisher::components()`) exists and is
  tested.

### D2. What is suggested: profile pages where the site links them

The suggested profiles are the links `Publisher::components()` marks
`profile` (`src/Publisher.php:140-149`). That means offered (not on a
registrable domain of the site's own hosts, not an address by number, not a
network's own home page) and on a host listed in `data/profile-hosts.json`.

- They come from page regions or variants (source `region`, "on every
  page"). While no region has one, they come from the front page
  (`front_page`, "on your home page"). This is the branch's `siteProfiles()`
  rule. A video or a post linked in the home page's content sits on a listed
  host too, and is not the publisher's profile. The footer and header are
  where a site states its profiles.
- Each address is listed once. Addresses are compared without the scheme, a
  leading `www.`, a trailing slash or capitals in the host, and the path is
  kept as written, because some networks tell handles apart by case. This is
  the branch's `comparable()`, salvaged as it stands. The first copy's
  address is kept.
- Links that are offered but are not profile pages (a partner agency, a
  client) are never suggested. An administrator who wants one types it.

Email is chosen on its own terms: the first `mailto:` address in page
regions or variants, else the first on the front page, from the `email`
member `components()` gives. It does not depend on where the profiles came
from, or on there being any. Its note names its own place, so "Every page
links ‹two profiles›" and "Your home page links hello@…" can show together.

All of it is read in the site's default language (`ApiController.php:249`
passes it today). The identity is one for every language, so a translated
footer that links another profile is not suggested.

Rejected:

- **Every profile link of every component, grouped by place** (PLAN.md's
  wording). With one button, a home page's video link would be added along
  with the profiles. With per-place buttons, the dialog gets two actions for
  one field. Naming the one place used ("Every page links …") keeps the
  grouping's purpose, which is saying where the links are, without either
  cost.
- **Offered, non-profile links with ticks.** Ticks were what made the follow
  menu big. A link off the host list is rarely a profile.
- **Normalising on the server.** The server no longer compares profiles
  (D5). Typed addresses are stored as typed, as today
  (`src/Values.php:365-384`).

### D3. Where the suggestion shows, and its words

- **Profiles.** While the Profiles textarea holds no text and there is a
  suggestion, the field's note says "Every page links
  ‹host›/example and ‹host›/@example." It is followed by
  "Use these profiles", or "Use this profile" for one. Addresses are shown
  short: no scheme, no `www.`, no trailing slash. Pressing it types the full
  addresses into Profiles, one per line, and focuses the field. Site's save
  bar then shows as for any edit.
  - "No text" is the textarea's own value (`useHeld`'s `value`, held text
    first), not the committed list. The textarea commits only on blur
    (`Field.tsx:733-758`), so testing the committed list would leave the
    button up while an address is half typed, and its click would overwrite
    what was typed. Once anything is typed, the note goes.
  - At most ten. Profiles hold ten (`src/Values.php:374-376`). With more
    suggested, the note names them, says "Profiles hold at most ten." and
    has no button, so the module never offers a save it would refuse. The
    identity row (D4) follows the same rule, as `profiles-differ` already
    did.
- **Email.** While Email is empty: "Every page links hello@example.com." with
  "Use it", named by its words and described by the note's sentence
  (design-system §8: a visible label is part of the accessible name; Legal
  name's "Use it" takes the same name and description). The button goes with
  the note once Email is filled, so once used, the Field's `use` slot moves
  focus to the Email input, as it does for Profiles and Legal name. Email
  edits on change, not on blur, so it has no held-text case.
- **Legal name.** "A line on every page says “…”." or "A line on your home
  page says “…”." (`legalProposal()` returns the place, not
  `component.label`), ending with a full stop as the other two notes do.
- **One way for all three.** The note's sentence and its button are the
  Field's (`note` with `use`): the button is named by its words and described
  by the sentence, the control is described by the sentence alone (never
  "… Use it"), and once used the control takes the focus. Profiles,
  Legal name and Email differ only in the sentence and the value.
- **The Publisher card.** While Profiles offers the site's profiles, the card
  heading does not also say "Add a profile link": the note under Profiles
  says what to do.
- The note uses the Field's existing `note` slot, as Legal name does. Once
  Profiles holds an address, the note goes. Any difference then shows as the
  Checks issue in the field's guidance (design-system §5.2), with its fix or,
  past ten, without one, so one thing is never said twice on one screen.
  - The issue is about the saved profiles, so it waits while the textarea
    holds text it has not handed over (Field's `holding`), as it already
    waits once an edit is committed. Saved profiles erased, still focused:
    the note and its button show, not the issue, and Tab reaches that
    button.
  - The issue line is built as the note is: its sentence in its own span,
    which describes both the control and the fix's button (never "… Use
    these profiles"). Its Site fix keeps the focus in the control until
    the click (`onMouseDown` prevents the default), so a commit on blur
    cannot take the button away between the press and the click.
- Only for administrators. The state carries no links for anyone else (D5),
  and a locked Site shows no note.
- "Use" is the copy rules' verb (design-system §7). "Every page" and "Your
  home page" are the branch's place words. They replace component labels
  ("the button", "the text"), which fixes the `ambiguous-copy` items the
  publisher owns.

Rejected:

- **A popover with ticks (the follow menu, reduced).** It is a second
  control for one field, and it needs focus management, collision padding
  and a menu title (`Publisher.tsx:247-343`).
- **Always showing the note.** It would repeat the Checks guidance.

### D4. Checks: one good-to-know line, one row to improve

Both are for people who can administer SEO site settings, as today. Both
read the saved Site and the server's `publisher` state, as the drift row does
now (`extension/src/checks.ts:1154-1170`). Since their fixes are worked out
from the saved Site, the Checks sheet offers a Site fix only while Site's
value at its path is as saved (`siteSaved()`, the test the field's guidance
already used): profiles typed and not saved are never replaced from Checks.
The fix button is described by the row's sentence and its detail, which
names the addresses it types in.

- **Nothing typed.** The `identity-incomplete` row (good to know, never
  counted) keeps "… no profile link." and, when there is a suggestion, adds
  "Every page links ‹address› and ‹address›." Its fix is "Use these
  profiles" (or "Use this profile"), which writes `identity.same_as`, only
  while the suggestion holds at most ten (D3). Its jump leads to Profiles,
  even when the logo is the first gap.
- **Something typed.** A new row to improve, `profiles-differ`, "Match the
  profiles your site links":
  - "Every page links ‹address›, which Profiles don't list." for each
    suggested profile that no typed one matches.
  - "Profiles list ‹address›, which your site doesn't link." for each typed
    profile whose host is the host of a suggested profile, while its address
    matches none.
  - Its fix "Use these profiles" keeps the other typed profiles in order,
    puts a missing profile in the place of a dropped one on its host (a
    changed handle stays where it was), drops the rest of the second kind
    and appends the rest of the first. It is offered only when the result
    holds at most ten. Otherwise the row has no fix (the cap is
    `src/Values.php:374`).
- **Deleted:** the `profile-drift` row ("Match your footer's profiles"). It
  compared against one component's links, and it was counted even when
  nothing was typed.

The second sentence is how PLAN.md's "a typed profile the site no longer
links" can be read without storing history. The module does not remember
where a profile came from, so "no longer" is judged by host. A handle changed
on a network the site still links is caught. A knowledge base entry, or a
profile on a network the site doesn't link at all, is never reported.

Rejected:

- **Reporting every typed profile the site doesn't link.** Knowledge base
  entries and networks left out of the footer on purpose are normal. That
  would be a false row on good sites. The branch's spec rejected it too
  ("More typed than linked").
- **Counting the nothing-typed case.** That is today's behaviour, and it is
  why a zero-config site with a footer starts with a counted issue. Profiles
  are optional, and the identity row is already where missing identity
  facts go.
- **Two fix labels ("Add" and "Use").** One verb, as the copy rules ask.

### D5. Server: what Publisher keeps

`src/Publisher.php` keeps only what reading needs:

- `components()`, `read()` (folded into `components()` if that is shorter),
  `offered()`, `isProfile()`, `isProfileHost()`, `domain()`, `email()`,
  `legalName()`, `front()` and `siteHosts()`.
- `host()` (`:515-521`) stays, made private: `domain()` calls it (`:423`),
  and it is what lower-cases and punycodes a host before the own-domain
  comparison. Its docblock loses the hand-ticked host.
- `siteHosts()` loses its `$asked` flag. Only the dialog reads now, so the
  request's host is always included (`:449-462`).
- `components()` returns only what the suggestions read, per component
  `{source, links: [{url, profile, email}], legal}`. `links` keeps only
  profile pages and `mailto:` links. `offered()` stays as the gate for
  `profile`, but its flag, the instance `uuid`, the `label` and the link
  `prop` leave the payload: once nothing follows, nothing reads them, and
  the dialog stops receiving instance UUIDs. A component with neither kind
  of link and no legal line is left out. `PublisherComponent` in `types.ts`
  is trimmed to match.

Deleted:

- The methods `followed()` (`:186-208`), `linked()` (`:221-239`),
  `refresh()` (`:246-268`), `readFrom()` (`:275-278`),
  `getSubscribedEvents()` (`:283-285`), `onConfigSave()` (`:293-297`),
  `links()` (`:302-305`), `isFront()` (`:310-317`), `key()` (`:488-491`),
  `ships()` (`:505-507`) and `compute()` (`:529-550`).
- The constants `TAG` and `DEPENDS`, the `CacheTagsInvalidatorInterface`
  and `cache.default` constructor arguments, and `implements
  EventSubscriberInterface`.
- `src/Hook/PublisherHooks.php` (44 lines), and the `event_subscriber` tag
  on the service (`canvas_metatag.services.yml:20-23`).

The class name stays. Its docblock says what it is now: what the site's own
components link, read for Site's suggestions. A rename would touch every
caller for no behaviour.

Elsewhere:

- `Resolver` loses `Publisher $publisherLinks` (`src/Resolver.php:151`).
  `publisher()` (`:2329-2337`) stops merging `linked()`, so the graph's
  `sameAs` and `email` are the typed ones. Heads lose the
  `canvas_metatag:identity` tag. They already carry
  `config:canvas_metatag.site`.
- `ApiController::state()` sends `publisher` only with `administer canvas
  metatag` (`src/Controller/ApiController.php:244-253`). Everyone else gets
  `[]`; the `followed()` branch goes. The `(object) $identity['links']`
  rewrites at `:233` and `:655` go.
- The Sources `$chrome` docblock (`src/Sources.php:1121-1122`) keeps its
  meaning ("only the site's links read for Site's suggestions").

Rejected: **moving the reader into ApiController.** Publisher is the one
place that knows what a profile is, and its unit tests stay.

### D6. Stored `identity.links`: ignored, then dropped; no update

- `Values::cleanIdentity()` loses the `links` default (`src/Values.php:301`),
  and `cleanPublisher()` (`:464`) loses the whole links branch
  (`:553-584`). Like any member it doesn't know, a
  `links` key in the input is left out of the result without an error.
  Reading stored config goes through the same function
  (`Resolver::site()`, `src/Resolver.php:2349-2353`), so a stale key is
  ignored on every read. The next Site save writes the cleaned identity,
  which drops the key.
- `config/schema/canvas_metatag.schema.yml` loses `identity.links`
  (`:377-419`). `config/install/canvas_metatag.site.yml` loses `links: {}`.
- No post_update: nothing has been released, and plan decision 21 retires the
  pre-release updates. Sites that follow a component lose that `sameAs` and
  `email` until an administrator presses "Use these profiles" and saves.
  site-4 is one of them. Its migration is a task, with before and after
  curls.

Rejected:

- **Refusing a `links` key with an error.** PLAN.md asks for "ValuesTest
  refuses `identity.links`". `cleanIdentity()` refuses no unknown member
  today, and a refusal on the read path would be ignored anyway (read mode
  drops errors). A refusal on the write path would only break a dialog left
  open across the deploy. The test instead asserts that the key is not
  stored and that no error is raised.
- **A post_update that copies the followed links into `same_as`.** It would
  be the first new update after decision 21 deleted them all. It would also
  need the front page tree at update time, which deploys run without a
  request.

### D7. Tests replace, not pile up

- `IdentityLinkTest` (511 lines) becomes `SiteLinksTest`. It keeps what still
  holds, reading only, and drops the invalidation and following assertions:
  - two components in a page region, each linking one profile, both listed;
  - the footer's profiles and `mailto:` address kept, and its partner,
    `/privacy` and network home page left out;
  - a node front page's template read;
  - an unpublished front page giving nothing;
  - the state for administrators only;
  - the legal name.
  It adds a test that proves nothing follows, `testTypedProfilesStay`:
  - with typed profiles and the fixture's footer on the front page, a footer
    link edit and publish leaves `/pricing` a page cache HIT and its
    `sameAs` unchanged;
  - after a page variant save that changes a profile link, `/pricing`'s
    `sameAs` is unchanged. No HIT or MISS is asserted there: a region or
    variant renders on every page, so its save rebuilds pages whatever this
    module does (`IdentityLinkTest.php:301-303` says so);
  - the head's tags have no `canvas_metatag:identity`.
- It adds `testStaleLinksIgnored`, the path every dev site with a stored
  follow takes, site-4 among them. It writes `identity.links` in the old
  shape straight into `config.storage`, which bypasses the schema checker.
  Then `/pricing`'s `sameAs` has no followed address, `state()`'s
  `site.identity` has no `links`, and a Site PUT returns 200 and stores the
  identity without `links`. `ValuesTest` keeps the unit case.
- It adds one assertion for the default language: a Finnish translation of
  the front page that links another profile, which is not suggested.
- `testInvalidation` and `testReferencedLinks` are deleted: they prove
  following.
- `tests/modules/canvas_metatag_footer_test` and the e2e seed's footer
  (`tests/src/TestSite/CanvasMetatagTestSetup.php:238-300`) stay. They now
  feed the suggestion. `testFooterLinks` asserts what is suggested (two
  profiles, the `mailto:` address, the legal name), not what was offered:
  the partner and `/privacy` are simply absent from the payload.

### D8. Records

- A new `openspec/decisions.md` item at the end, item 21. The alpha1 changes
  append theirs in build order: close-deferred-proposals 19,
  package-for-drupal-org 20, suggest-profiles-instead-of-following 21,
  keep-hand-added-json-ld-literal-and-apart 22, mark-the-headless-contract 23,
  ready-the-first-release 24. It records: "Profiles and email are typed; Site
  suggests them from the site's own links once; nothing follows a component.
  Reopen only with a reported site where typed profiles went stale and Checks
  did not say so."
- `data/profile-hosts.json`'s `$comment` says the list decides which links are
  suggested as profiles, not which come ticked.

### D9. Spec deltas: site-seo, seo-checks, head-output; no seo-dialog

`openspec/specs/seo-dialog/spec.md` has no requirement about following, the
follow menu or the linked Profiles box. Those live in site-seo (`:466-529`).
So this change has no seo-dialog delta, even though PLAN.md lists one.

Two open changes quote the old text, so their deltas are updated to the new
text here, without widening them:

- `make-the-module-agent-ready/specs/seo-checks/spec.md` modifies "Site
  identity is reported only to those who can fix it" with the "Profiles that
  follow the footer" scenario. Archiving it later would restore following.
  It takes this change's text and scenarios (see "Review decisions" on that
  scenario's name).
- `make-value-sources-clear/design.md:925` lists describe-the-publisher's
  "link menu with ticks for Profiles on Site".

## Where the plan is wrong about the code

- **More Publisher members go than §5.6 lists.** It names
  linked/compute/key/refresh/readFrom/onConfigSave/followed. `links()`,
  `isFront()`, `ships()`, `getSubscribedEvents()`, `TAG`, `DEPENDS`, the
  cache and invalidator arguments and the subscriber tag are dead once those
  go (D5). `host()` is not: `domain()` calls it, so it stays, private.
- **`identity.links` is also in the installed config**
  (`config/install/canvas_metatag.site.yml:26`) and in two API answers
  (`ApiController.php:233`, `:655`), not only in the schema and
  `cleanPublisher`.
- **"ValuesTest refuses `identity.links`"**: the code drops unknown identity
  members silently, so the key is dropped, not refused (D6).
- **"PublisherTest normalisation"**: after this change the server never
  compares profile addresses. Normalisation lives in the dialog
  (`comparable()` in `publisher.ts`) and is tested in `publisher.test.ts`
  (D2).
- **"Deltas to … seo-dialog"**: there is nothing about following in that
  spec (D9).
- **"Grouped by place"**: one place is used at a time, for the reason in D2.
- **Checks**: the code already has a counted drift row (`profile-drift`,
  `checks.ts:1154-1170`). It is replaced, not added to, and the nothing-typed
  case becomes uncounted (D4).
- **`README.md:409-422`**: the follow paragraph is at `:409-422`, as the
  finding says. If ready-the-first-release has moved it to `docs/editors.md`
  by the time this lands, the edit goes there.

## Risks

- A dev site that followed a component emits no `sameAs` until its
  administrator uses the suggestion. That is accepted before the first tag,
  and the PR body says it.
- A dev site that takes the new code without `drush cr` runs a stale
  container: Publisher is built with the old positional arguments (a
  TypeError), and every entity save calls the deleted `PublisherHooks`.
  `drush config:inspect` also reports the stale `identity.links` until a
  Site save. The PR body says: after updating, run `drush cr`, then open
  Site, press "Use these profiles" (or change nothing) and save, which drops
  the key.
- Suggestions need a front page entity. `Publisher::front()` returns NULL
  for a Views or otherwise unowned front page, so such a site gets no
  suggestion even when every page's region links its profiles. That was
  true before; now suggestions are the only zero-config path to profiles,
  so ARCHITECTURE §18 lists it beside the next item.
- A typed profile on a network the site links, but deliberately at another
  address (a founder's account beside the company's), is reported by
  `profiles-differ`. That is rare, and the row is to improve, with no forced
  fix. ARCHITECTURE §18 lists it as a known limitation.
- The suggestion reads the front page tree on every state load for
  administrators. That is unchanged from today (`ApiController.php:249`).

## Review decisions

From the review of 2026-12-13. Applied:

- `host()` is kept, private (D5): `domain()` calls it.
- "Saved profiles and email never follow the site's links" no longer
  promises a cache HIT after a region or variant save. It forbids the
  dependency (no `canvas_metatag:identity` tag, no dependency on the front
  page, a region, a variant or a template for the identity) and asserts HIT
  only for a footer on the home page (D7).
- Email is defined on its own terms, with its own requirement, two
  scenarios and `publisher.test.ts` cases (D2).
- Both suggestion buttons are capped at ten, like `profiles-differ` (D3,
  D4).
- The Profiles note goes once the textarea holds text, typed or saved (D3).
- Email's "Use it" focuses Email (D3).
- `SiteLinksTest::testStaleLinksIgnored` writes the stale key through
  `config.storage` (D7).
- `drush cr` and the Site save are in the Risks and the PR body (task 7.4).
- The stale comments and the ARCHITECTURE row are in tasks 2.6, 3.3 and
  4.2, and 6.1's grep is widened.
- The state carries only `{source, links: [{url, profile, email}], legal}`
  (D5).
- The default language is in the requirement and tested (D2, D7).
- D6 names `cleanPublisher()`; D8 fixes no item number.
- ARCHITECTURE §18 lists the unowned front page (Risks, task 4.2).

Rejected, in part:

- **Dropping or renaming the seo-checks scenario "Profiles that follow the
  footer".** `openspec validate --strict` refuses a MODIFIED block that
  omits a scenario the main spec has ("omits scenario(s) the current spec
  still has"), and a renamed scenario counts as omitted. So the scenario
  keeps its name, and its body now states the earlier-build case neutrally
  (a stored `identity.links` key ships nothing). site-seo's scenario, which
  is new, is renamed "Settings from an earlier build" as asked. The
  make-the-module-agent-ready reconciliation (task 4.4) matches.
