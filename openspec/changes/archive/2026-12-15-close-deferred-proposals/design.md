# Design

## Context

The review plan (alpha1 change 4) lists what to close and where its parts go.
Before writing this design, every file:line it cites was checked against the
worktree at b1a2dd6. Where the plan and the code differ, this design follows
the code. The table below says where they differ. Task 1.1 checked every
file:line again at ee83ed4, after squash-pre-release-updates; the line
numbers below are as they stand there. The four commits in D2 were
unchanged.

### What the code says

| Plan says | Code says | This change |
|---|---|---|
| Free `return-policy` and `group` from `SchemaGraph::MODULE_IDS` | The list is at src/SchemaGraph.php:24-34. The graph builder's `$ids` (:773-781) holds only the seven ids it emits, and neither of these is one of them. Values::reserved() (src/Values.php:2445-2454) refuses both at save. The preparer (src/SchemaGraph.php:2048-2056) anchors `#return-policy` on `{home}` and removes a reference to it as `absent`, because no graph has that node. | Freed (D4) |
| SchemaGraphTest proves `#return-policy` resolves on the page | Short ids are tested in tests/src/Unit/ModuleIdsTest.php (`testShortIdsResolve`, :45-58; `testRefused`, :94-113). SchemaGraphTest has no short-id test. | ModuleIdsTest |
| Files: SchemaGraph.php, validate.ts, README.md | The two ids are also pinned in tests/src/Kernel/ApiTest.php:1639-1649 (`testCustomJsonLdErrorPath`, the `module_ids` of /state), extension/src/custom/paste-review.test.ts:9 and ARCHITECTURE.md:879-881. decisions.md:93 (item 11) names `#return-policy`. | All edited, except item 11, which is history; item 19 says what changed |
| Free them from the structured-data spec | Only "Short ids point at the site's own items" (spec.md:908-919) names `#return-policy`. No shipped spec names `#group`. "Node identities are fixed" (:28-36) already lists the seven ids without them, and "The module's ids are reserved" (:874) says the list holds "the ids it emits". | One MODIFIED requirement |
| Remove the pointer at make-value-sources-clear 9.1 | tasks.md:81, plus design.md:923 and :928 (table rows) and :932-933 (a sentence naming two of the closed changes) | All four places |
| Remove the pointer at add-structured-data-diff-and-overview 3.2 | tasks.md:18, plus proposal.md:44-45 | Both |
| Remove the pointer at make-the-module-agent-ready :142 | proposal.md:142, as stated | As planned |
| (not in the plan) | Two shipped requirements name `link-groups-and-pick-pages`: seo-dialog spec.md:1631-1636 and structured-data spec.md:653-660. Two test comments name it: tests/src/Unit/ValuesTest.php:1660-1661 and tests/src/Kernel/RefTargetsTest.php:399-400. Two more comments promise the page picker without naming the folder: tests/src/Unit/CoverageContractTest.php:49 and extension/src/components/SchemaTab.tsx:862, and so does the test name `ValuesTest::testIdentityFactOnlyOnRefAndNoPagePickYet`. set-up-types-from-templates/proposal.md:49 names the components change. README.md:970-971 promises "addresses per frontend". | Edited (D5, D7, D8) |
| (not in the plan) | `SchemaGraph::MODULE_IDS` and the builder's `$ids` are two hand-kept lists. `ModuleIdsTest::testEveryFixtureIdIsListed` checks only that emitted ids are listed, never that listed ids are emitted, and no fixture graph emits `#logo` or `#breadcrumb`. | One guard test (D4) |
| (not in the plan) | decisions.md items 7 and 10 decide the components change; item 14 decides the frontends change. | Marked superseded (D3) |
| Move link-groups 1.1-1.3 to set-up-types-from-templates | read-address-fields already shipped the Address-field case of 1.1 and 1.2, as link-groups' own tasks.md:8-15 says (value-links "An address group links to an Address field in one step", spec.md:1174). What is left is a reference whose target keeps its address in separate fields, and the missing-part fix (1.3). | Only the unbuilt part moves (D6) |
| ARCHITECTURE pointer at test-in-every-engine-and-language | ARCHITECTURE.md:1846 points at that change's task 4.5 (link menu defects). Task 4.5 is part of the accessibility work, which is not deferred. | Kept |

## Decisions

### D1. Delete the folders and keep their text in git history

The four folders are removed with `git rm -r`. Each is recorded in
decisions.md item 19 with a commit and a reopen condition. Its full text
(proposal, design, tasks and spec deltas) stays readable with
`git show <sha>:openspec/changes/<id>/proposal.md`.

Rejected:
- **Parking them in a `parked/` folder.** OpenSpec would still list and
  validate them, other changes would keep citing them, and the release
  tarball would carry them until package-for-drupal-org export-ignores
  openspec/.
- **Moving them to a branch.** Branches get deleted, and the plan already
  asks the owner to delete one parked branch. A commit on main is
  permanent.
- **Archiving them with `openspec archive`.** Archiving applies their spec
  deltas, which would put unbuilt behaviour in the specs.

### D2. Record the last commit on main that touched each folder

The commit recorded is `git log -1 --format=%h -- openspec/changes/<id>`:
the last commit that changed the folder. At that commit the folder holds its
final text, and the commit is on `origin/main`, which is never rewritten.

| Folder | Commit at b1a2dd6 |
|---|---|
| describe-product-variants-and-returns | 5ba1751 |
| derive-structured-data-from-components | bac9cbf |
| link-groups-and-pick-pages | 2df72cc |
| serve-each-frontend-its-own-addresses | 0889cb0 |

Task 1.1 runs the command again before writing item 19, in case a sibling
change touched a folder first.

Rejected: the parent of the commit that deletes the folders. That commit
exists only once the gate commits, and the stack may be rebased before then.

### D3. One decisions.md item, and a superseded line on the items it reverses

decisions.md says "Add new items at the end; never renumber". This change
takes item 19, the first free number. The later alpha1 changes take 20 to
24 in build order (package-for-drupal-org 20,
suggest-profiles-instead-of-following 21,
keep-hand-added-json-ld-literal-and-apart 22, mark-the-headless-contract 23,
ready-the-first-release 24). Item 19 holds every closure, the four deferred parts of
test-in-every-engine-and-language, and the two freezes.

Items 7, 10 and 14 decide work that is now deferred, so each gets one line:
"Superseded by item 19." Item 16 already has a line like that ("Superseded by
item 17"). Items 3, 6 and 11 also mention the closed work, but only in one
clause each. Their text stays, and item 19 says which clause lapses.

Item 19 cites the plan's ruling as "the review plan's decision 18", never
"decision 18" alone: in decisions.md a bare number reads as item 18
(build-breadcrumbs-from-the-api).

The text to add, wrapped at 78 columns as the file is (commits from D2):

```text
19. close-deferred-proposals (deep review of 2026-12-13; the review plan's
    decision 18, owner-approved 2026-12-13). Proposals that steer other work
    but will not land before 1.0 are closed. Each one's full text is in git:
    `git show <commit>:openspec/changes/<id>/proposal.md` (and design.md,
    tasks.md, specs/).
    - describe-product-variants-and-returns (5ba1751): killed. Product
      variants and a return policy are merchant-feed work, and Canvas pages
      were left out anyway. `#return-policy` and `#group` are no longer
      module ids, so hand-added items may use them; this ends item 11's
      `#return-policy` short id. Reopen: only by an owner decision naming
      a site that needs it. A return policy would then come back as one
      optional publisher field, not a node of its own.
    - derive-structured-data-from-components (bac9cbf): deferred past 1.0.
      Its payoffs were FAQs (that rich result is retired), plans (no search
      feature of their own) and video, and it costs a config entity and
      component selection through Canvas internals. Items 7 and 10 lapse,
      and so do item 3's "lists from set-up components" and item 6's
      "for pricing components" (its rule that memberships are not steered
      to merchant listings stays). The `c-` id prefix stays reserved.
      Reopen: when video matters, as a Video type on templates linked to
      fields, through set-up-types-from-templates.
    - serve-each-frontend-its-own-addresses (0889cb0): deferred. Nothing on
      a content request names the frontend; that is a canvas_headless gap,
      and the requests for it (U1-U6) are in the folder's design.md. Item 14
      lapses. The README's known limitations about language domains and
      the public-base cache rebuild stay. The README tells a preview
      deployment to send noindex itself. Reopen: when canvas_headless names
      the frontend on content requests, or when a site with several
      frontends or a private CMS asks.
    - link-groups-and-pick-pages (2df72cc): split. "Link all parts to" for
      a reference with separate address fields, and "Link to ‹Reference› ›
      ‹Field›" for a missing part (tasks 1.1-1.3), went to
      set-up-types-from-templates. The two link menu defects (tasks
      4.3-4.4) went to make-value-sources-clear task 3.1. Deferred: the
      page picker on Canvas pages (with its `{node}` value), readings
      ("raw → reading", stacked pairs), decimal fields one reference away,
      and leaving references of another kind out of a reference's menu.
      Reopen: the page picker when an owner decision asks for venue or
      workplace pages on Canvas pages; the rest with
      set-up-types-from-templates or on a user's request.
    - From test-in-every-engine-and-language, deferred: the Firefox and
      WebKit runs and their triage (tasks 1, 5), the CI tiers (task 2),
      the language-domain suite (tasks 3.2, 3.4) and the scripted
      screen-reader pass (task 6). The rest becomes
      test-a-multilingual-site. Reopen: after 1.0, when an editor reports
      an engine or screen-reader defect or CI time allows a nightly run.
    - Frozen for 1.0, reopened by the 1.0 tag:
      - Checks: no new rule without a seo-checks spec change. The
        preview-only heuristics (home-page rules, date matching, writing
        advice) are not extended.
      - No new schema kinds before 1.0, except through
        set-up-types-from-templates.
```

Rejected:
- **One item per closure.** That would add six items for one ruling. The plan
  asks for one.
- **Editing items 3, 7, 10, 11 and 14 in place.** That would rewrite history
  the proposals cite.

### D4. Free the killed change's ids, and keep the deferred change's prefix

`return-policy` and `group` leave `SchemaGraph::MODULE_IDS` and the
dialog's `MODULE_IDS` (extension/src/custom/validate.ts:34). They were
reserved for the killed change's nodes, which were never built, and the spec
says the list holds the ids the module emits. Once freed:
- A hand-added item may take either id.
- `#return-policy` resolves on the page's address, like any other `#name`.
- `module_ids` in /state lists seven ids.

No code beyond the two lists changes. `reserved()`, `renameReserved()` and
the preparer all read the list.

The two ids were left on the list because nothing checks that a listed id is
emitted. One test closes that: `ModuleIdsTest::testEveryListedIdIsEmitted`
builds one graph with a logo, a page image, a main thing and a breadcrumb
trail (and no components, so no `c-` part), takes the `@id` of every
top-level node in `@graph` (references such as `publisher` are not nodes,
so an id the builder only points at does not count), and asserts that
their names after `#` are the keys of `MODULE_IDS`. Fixture graphs cannot do it, because none emits `#logo` or
`#breadcrumb`.

The `c-` prefix (`SchemaGraph::COMPONENT_PREFIX`, :47) stays reserved. It
also belongs to unbuilt work, but that work is only deferred. Freeing it now
would let editors store `#c-…` ids, and reopening the components change
after a release would then need a rename update for stored data. Freeing
the killed change's ids costs nothing. The rule is: a killed change's ids
are freed, a deferred change's are kept.

Stored values: `renameReserved()` renamed a stored `#return-policy` item to
`#return-policy-2` when read, and left a stored `#group` item out. Both are
now output as written. No release exists, so no update is written. The
post-updates on main (`canvas_metatag_post_update_own_jsonld_as_written`,
`canvas_metatag_post_update_reserve_breadcrumb`) are left as they are: they
rename with `Values::renameReserved()`, so where one runs after this change
it leaves both ids alone, and where one ran before, the item it stored as
`#return-policy-2` (output) or `#group-2` (in `skip`, left out) keeps that
output. Task 1.2
proves no stored value on site-4 uses either id, with a read-only search of
the three places values are stored (ARCHITECTURE.md §3, "The three scopes":
the page base field's revision table, the templates' third-party settings
and the site setting, the last two in the `config` table). At b1a2dd6 it
finds none. A before/after curl of rendered heads is not used: anonymous
requests are served from the page cache, which a code change does not
clear.

The dialog's copy of the list is deleted by
keep-hand-added-json-ld-literal-and-apart, which lands after this change. It
is edited here so that the dialog and the server agree in between.

Rejected:
- **Keeping both ids reserved "in case".** The spec says the list holds what
  the module emits, and a reserved id breaks a hand-added return policy
  today.
- **Freeing `c-` too.** See above.
- **Building `$ids` from `MODULE_IDS`** (one list instead of two). The
  builder would then hold an entry for every listed id whether or not it
  emits it, so `return-policy` would have stayed listed and unemitted. Only
  the guard test catches that.

### D5. Specs stop promising the page picker, and say what holds today

Two shipped requirements say a page pick is refused "until the page picker
ships (`link-groups-and-pick-pages`)". The picker is deferred and the folder
is gone, so both are MODIFIED: on a Canvas page a reference to another page
is not offered, and a page pick is refused at save. That is today's
behaviour (`ValuesTest::testIdentityFactOnlyOnRefAndNoPagePickYet` refuses
`{node}` at page scope with "This value is not valid."). The test drops
"Yet" from its name and becomes `testIdentityFactOnlyOnRefAndNoPagePick`;
its body is unchanged.

Each MODIFIED block copies the current text in full, and changes only the
clause that names the closed change. The structured-data requirement gains
one scenario for the refusal, which today is stated in prose only.

Rejected:
- **Leaving the specs alone.** They would name a folder that no longer
  exists and promise a feature nobody is building.
- **REMOVED.** The rule that a venue page is linked on a template still holds.

### D6. Move only the unbuilt part of "Link all parts to", as tasks

Link-groups' ADDED requirement "All parts of a group link in one action"
predates read-address-fields, and the shipped value-links requirement "An
address group links to an Address field in one step" (spec.md:1174-1182)
now says the opposite of its body. The shipped one puts the action at the
top of every part's link menu, "Link all parts to ‹Field›", and its bar says
"Linked to ‹Field›". The old one opens it from the group label's link icon
and the sheet's first row, says "All ‹n› parts of ‹Group› linked to
‹Source›", and still lists an address field as a source. Link-groups' task
1.2 has the same stale entry points and bar. Copying either as written
would leave two requirements for one feature that disagree, and
`openspec validate` cannot see it.

So only tasks move, and no spec delta goes in now. Into
set-up-types-from-templates:
- **Tasks.** A new group "Link all parts to", placed before "## 6. Docs and
  the site", holding:
  - link-groups' group-1 intro, which says read-address-fields delivered
    the Address case;
  - one line: the change's reshape writes the value-links delta, as a
    MODIFIED version of "An address group links to an Address field in one
    step" extended to a reference whose target keeps its address in
    separate fields, and an ADDED requirement for the missing-part offer
    of 1.3;
  - tasks 1.1 and 1.3 as written;
  - task 1.2 in the shipped wording: for a reference whose target keeps
    the parts in separate fields, a row "Link all parts to ‹Reference›" at
    the top of every part's link menu, the mapping shown first, one draft
    write, the bar "Linked to ‹Reference›" with Undo. Verify with
    Playwright `schema-kinds.spec.ts` on Every Event (Venue linked in one
    action; Undo restores).
- **Proposal.** One What Changes bullet naming the moved group.

Into make-value-sources-clear, appended to task 3.1, link-groups' tasks 4.3
and 4.4, each with its proof and with 4.4's "add the value-links scenarios"
kept, so that change's value-links delta owns them:
- 4.3: a menu that hangs above its field and was opened with a typed filter
  grows again when the filter is cleared, and its no-match line follows the
  current filter (Playwright `template-complex.spec.ts`).
- 4.4: in text places an image's dimensions are not rows (they join the
  unfit footer), and in a title-like place's menu long text comes after
  short text (`values.test.ts` on the article fixture).

Both halves of 4.4 stay. keep-long-text-out-of-title-endings covers only
the title ending's menu, and its proposal (Out of scope) leaves ranking
menus by fit to make-value-sources-clear.

Everything else in link-groups is deferred (D3, item 19).

Rejected:
- **Moving all of tasks 1.1 and 1.2 with a spec delta.** Their Address-field
  half is built, and the delta would contradict the shipped requirement.
- **Rewriting the delta now for the reference case only.** The target's
  reshape rewrites its tasks and specs anyway, and a delta written now
  would be rewritten twice.

### D7. The README says what a preview deployment must do itself

The deferred frontends change had one cheap, urgent piece: a preview
deployment of a headless frontend is indexable today (finding
defer-multi-frontend; serve-each's proposal says so). The module cannot fix
that. Nothing on a content request tells it which deployment asks, so it
says so. The paragraph goes under "Headless delivery", after the
public-address paragraph that ends "where it comes from." (README.md:723-724):

```markdown
A preview deployment of the frontend (a build on an address of its own,
such as one per branch) gets the same head as the live site, with no
`noindex`: nothing on the content request tells the module which deployment
asks. Make the frontend send `noindex` itself there, for example an
`X-Robots-Tag: noindex` header on every response a preview deployment
serves. A staging copy of Drupal uses the site setting instead (see
"Deployment").
```

The cross-reference names the section that holds the staging
`settings.php` override (README.md:981-987, under "## Deployment",
:952). If ready-the-first-release has moved that bullet by the time this
lands, the reference follows it (task 5.1).

Two other README edits:
- README.md:229-230 drops `#return-policy`: "In hand-added items
  `#identity`, `#logo` and `#website` point at the site's own items from any
  page".
- README.md:970-971 drops "A later release replaces both rules with
  addresses per frontend."

ready-the-first-release later cuts the README to about 250 lines. Its
heading map carries these lines into docs/.

Rejected:
- **A status-report row for preview deployments.** The module cannot see
  them.
- **Shipping the frontends change's preview-pattern `noindex` alone.** That
  needs the frontend to name itself, which is the deferred part.

### D8. Pointers in other open changes: remove the name, keep the change's intent

Each edit removes a closed change's name, or a plan that depended on it, and
nothing else:

- **make-value-sources-clear:**
  - tasks.md:81 drops `link-groups-and-pick-pages (box layouts and tooltips)`
    and `derive-structured-data-from-components (a component as a source,
    blue)`.
  - design.md drops the table rows at :923 and :928.
  - The sentence at :932-933 drops `describe-product-variants-and-returns`
    and `serve-each-frontend-its-own-addresses`.
- **add-structured-data-diff-and-overview:**
  - proposal.md:44-45 drops the components dependency.
  - Task 3.2 drops "and set-up components (hidden without
    `derive-structured-data-from-components`)" and says it builds no
    component rows (component mappings are deferred, decisions.md item 19).
  - The proposal gets one note under its title: set-up component rows (the
    overview spec's "and set-up components", the design's
    `view=components`) are deferred with component mappings (decisions.md
    item 19), and the add-seo-overview reshape drops them. The spec delta
    and design are left for that reshape.
- **make-the-module-agent-ready:** proposal.md:142 drops the components
  entry from "Coverage only". The proposal gets one note under its title:
  every `component_mapping` target, validation and `--all` entry is
  deferred with component mappings (decisions.md item 19) and is dropped by
  this change's trim. The specs, tasks and design are left for that trim.
- **set-up-types-from-templates:** proposal.md:49 reads "Component mappings
  (deferred; decisions.md item 19)."
- **test-in-every-engine-and-language:** its proposal gets one note under
  its title. The Firefox and WebKit runs, CI tiers, language-domain suite
  and screen-reader pass are deferred (decisions.md item 19), and the
  change is to be reshaped as test-a-multilingual-site. Its dependency
  paragraph on the frontends change is left for that reshape.
- **Four code comments** stop promising the page picker and point at
  "decisions.md item 19": tests/src/Unit/ValuesTest.php:1660-1661,
  tests/src/Kernel/RefTargetsTest.php:399-400,
  tests/src/Unit/CoverageContractTest.php:49 ("a venue page on a Canvas
  page; a page pick is refused") and
  extension/src/components/SchemaTab.tsx:862 ("a page pick is refused on a
  page, so no page reference"). `testIdentityFactOnlyOnRefAndNoPagePickYet`
  drops "Yet" (D5); the other test names stay.
- **Two Playwright comments** in tests/e2e/schema-kinds.spec.ts, on the test
  of seo-dialog "A venue on a Canvas page", stop saying "yet": "on a Canvas
  page a page pick is refused, so there is no venue page box (decisions.md
  item 19)" and "A page pick is refused on a Canvas page (decisions.md item
  19): no box that would take a name."
- **The `component` scope reason** (src/SchemaGraph.php:118-119, "only a
  component mapping could fill it, and none exists yet", and
  ARCHITECTURE.md:624) is not edited. It is the same promise as the
  refusal in the open question below, and is decided with it.
- **close-known-limitations** is not edited (the plan's Out). Its reshape
  removes "land last" and the G4 and G7 rows.

Rejected: rewriting the moved tasks into each target change's vocabulary
now. Each target is reshaped by its own change (26, 42 and 29 in the plan).

## Risks / Trade-offs

- **Archive order.** squash-pre-release-updates MODIFIES structured-data
  "The module's ids are reserved". This change modifies two other
  requirements of the same spec and leaves that one alone, so the deltas do
  not collide. ARCHITECTURE.md:879-882 is edited by both changes. This
  change stands on main alone; whichever of the two lands second rebases
  on the other.
- **Moved tasks can go stale.** The moved tasks wait for post-1.0 and beta2
  changes. Each target's own reshape re-reads them. That is why the tasks
  are copied as written, not rewritten, except link-groups' 1.2, whose
  entry points and bar the shipped requirement already replaced (D6).
- **A deferred change is easy to forget.** Item 19 gives every closure a
  reopen condition, and the plan's traceability table points at it.
- **cspell runs only in CI.** No local cspell exists on the farm. The new
  README text uses common words, and the PR says the job was not run
  locally.

## Open question

On a Canvas page a property offered only on templates (`scopes: {page:
"component"}` in data/schema-types.json, for example a recipe's ingredients)
is refused with "This comes from a field or a component." (`FROM_FIELD`,
src/Values.php:203, returned at :2150 and :2156). Once the components change
is deferred, no component can fill most of these properties on a page. The
exception is a listing's items, which the module reads from the page's
components (read-page-components). So the sentence may promise something an
editor cannot do. This change does not touch it: it is UI copy, and
make-value-sources-clear owns the dialog's source words. It is recorded here
for that change to decide. The `component` scope reason's doc comment
(src/SchemaGraph.php:118-119) and ARCHITECTURE.md:624 make the same promise
and follow that decision.

## Review decisions

The design review of 2026-12-13 was applied in full. Where it offered a
choice, this design took one:
- **Curl proof.** Dropped rather than cache-busted: a query string changes
  nothing the freed ids touch, and the stored-value search (D4, task 1.2)
  proves the precondition directly.
- **Drift guard.** The guard test, not building `$ids` from `MODULE_IDS`
  (D4, Rejected).
- **The moved spec delta.** None now; the target's reshape writes it (D6,
  Rejected).
- **The `component` scope reason.** Left to the open question, as the
  review allowed (D8).
