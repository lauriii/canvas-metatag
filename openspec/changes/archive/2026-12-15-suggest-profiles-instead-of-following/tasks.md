# Tasks

Run PHPUnit one class at a time with its own SQLite file, and Playwright one
project at a time with one worker (`pw.sh`). Never run a browser session while
Playwright runs. Run Drush on site-4 only through the build's `drush.sh`
wrapper. If it exits 99, stop and report. site-4 holds the demo site: leave it
with no Canvas draft (`/canvas/api/v0/auto-saves/pending` empty as admin) and
no test edit. The one exception is the profile migration in 7.2 (design D6),
which this change requires. Real hostnames, UUIDs and paths go to the
untracked verification log only, never into a commit or the PR body.
Run `npm ci && npm run build` in extension/ before any Playwright run or
browser check. While `extension/dist` is committed (until
package-for-drupal-org lands), the rebuilt build is part of this change's
commit.

## 1. Baseline

- [x] 1.1 Re-confirm every file:line in design.md against the branch tip:
  - `grep -n` for each Publisher member named in D5;
  - `PublisherHooks` and `canvas_metatag:identity` across `src`, `config`,
    `extension/src`, `tests` and `canvas_metatag.services.yml`;
  - `identity.links` / `links` in `src/Values.php`,
    `src/Controller/ApiController.php`,
    `config/schema/canvas_metatag.schema.yml` and
    `config/install/canvas_metatag.site.yml`;
  - the dialog's follow code in `extension/src/publisher.ts`,
    `extension/src/components/Publisher.tsx` and `extension/src/checks.ts`.

  The five alpha1 changes before this one have landed by now; note in the PR
  body where a line moved. Proof: the grep output in the verification log, with every
  design reference found.
- [x] 1.2 Record site-4 before any edit:
  - `drush.sh config:get canvas_metatag.site identity`. Expect
    `links.same_as` with `source: region`, and `same_as: {}`.
  - `curl -s` of site-4's `/` and `/privacy`, saved whole, and their
    `"sameAs"` lines. Expect the front page to list the first footer
    button's profile only.
  - The response headers of both pages.
  - A screenshot of Site › Profiles ("From the button") and of Business and
    contact's Legal name note ("The text says …").

  Proof: the saved files and screenshots in the verification log.
- [x] 1.3 Record the size baseline: `git diff --shortstat` against the
  branch's base, for `. ':!openspec' ':!extension/dist'`. Proof: the line in
  the verification log.

## 2. Server: stop following (design D5, D6)

- [x] 2.1 `src/Publisher.php`:
  - delete `followed()`, `linked()`, `refresh()`, `readFrom()`,
    `getSubscribedEvents()`, `onConfigSave()`, `links()`, `isFront()`,
    `key()`, `ships()` and `compute()`;
  - keep `host()`, made private (`domain()` calls it); its docblock says it
    is how a link's host and the site's hosts are compared, with no
    hand-ticked host;
  - delete the constants `TAG` and `DEPENDS`, the `CacheTagsInvalidatorInterface`
    and `cache.default` constructor arguments, `implements
    EventSubscriberInterface` and the unused `use` lines;
  - `siteHosts()` loses `$asked` and always includes the request's host;
  - fold `read()` into `components()` if that is shorter;
  - `components()` gives per component `{source, links: [{url, profile,
    email}], legal}`: only profile links (offered and on a listed host) and
    `mailto:` links are kept, and `uuid`, `label`, `prop` and `offered`
    leave the payload and the `@return` shape;
  - rewrite the class docblock: what the site's own components link, read for
    Site's suggestions, as anonymous visitors see the front page.

  Delete `src/Hook/PublisherHooks.php`. In `canvas_metatag.services.yml`, the
  Publisher service loses its comment and `event_subscriber` tag.

  Proof: `grep -rn "PublisherHooks\|canvas_metatag:identity\|identity\.links"
  src config canvas_metatag.services.yml` prints nothing, and 2.6's tests
  pass.
- [x] 2.2 `src/Resolver.php`: remove the `Publisher $publisherLinks` argument
  (`:151`). `publisher()` (`:2329-2337`) keeps only the `array_intersect_key()`
  of the stored identity. Proof: `SiteLinksTest::testTypedProfilesStay` (2.6),
  and `ResolverTest` and `RefTargetsTest` green.
- [x] 2.3 `src/Values.php`:
  - remove `'links' => []` from `cleanIdentity()`'s defaults (`:301`);
  - remove the links branch of `cleanPublisher()` (`:553-584`) and the
    docblock's "and the linked values";
  - remove the `Uuid` import if nothing else uses it.

  `config/schema/canvas_metatag.schema.yml` loses `identity.links`
  (`:377-419`). `config/install/canvas_metatag.site.yml` loses `links: {  }`.
  Proof: `ValuesTest` (2.6) and `InstallTest` green.
- [x] 2.4 `src/Controller/ApiController.php`:
  - `state()` sends `publisher` as `components()` for `administer canvas
    metatag` and `[]` otherwise. The `followed()` arm goes, and the comment
    says "the site's links, for Site's suggestions";
  - `:233` and `:655` send `$identity` as it is, with no `links` object.

  Proof: `ApiTest` and `SiteLinksTest::testState` (2.6).
- [x] 2.5 `data/profile-hosts.json`: the `$comment` says the list decides which
  linked pages Site suggests as profiles; nothing is ticked or followed.
  `src/Sources.php:1121-1122` says the chrome is read only for Site's
  suggestions. Proof: the two comment diffs say no "follow" or "tick"
  (`grep -n -i "follow\|tick" data/profile-hosts.json` prints nothing).
- [x] 2.6 Tests:
  - `tests/src/Kernel/IdentityLinkTest.php` becomes
    `tests/src/Kernel/SiteLinksTest.php`, `#[CoversClass(Publisher::class)]`.
    Keep the footer fixture module. Methods:
    - `testFooterLinks`: what is suggested from the footer: the two
      profiles marked `profile`, the `mailto:` address and the legal name;
      the partner, the network home page and `/privacy` are absent. An
      unpublished front page gives `[]`. Drop everything about
      `identity.links`, `linked()` and hand-ticked hosts.
    - `testTwoComponents`: two footer instances in a page region, each
      linking one listed profile. `components()` lists both, each with its
      profile link marked `profile`. This is the two-button case. Then the
      front page is unpublished and `components()` gives `[]`: nothing
      from its regions either ("An unpublished front page").
    - `testRegionLinks` and `testTemplateLinks`: reading only. A page region
      or variant, the default theme's regions, and a node front page's
      content template are read. No checksum or invalidation asserts.
      `testRegionLinks` also sets `canvas_metatag_public_base` to a
      subdomain of the first listed host, and that host's profile leaves
      the payload ("The site's own short domain").
    - `testState`: `publisher` is `components()` for administrators and `[]`
      for an editor with only `edit canvas metatag`. With `language` and a
      Finnish translation of the front page whose footer links another
      listed profile, the state of that Finnish page
      (`?entity_type=canvas_page&id=‹home›&langcode=fi`) carries
      `components('en')` and not that profile (default language only).
    - `testTypedProfilesStay` (site-seo "Saved profiles and email never
      follow the site's links"): typed `same_as` and `email`, beside a
      follow of the footer stored in the old shape through `config.storage`
      (which the old code put ahead of the typed values), ship on
      `/pricing` as typed.
      - "A footer on the home page": with the fixture's footer on the front
        page, a footer link edit and publish leaves `/pricing`
        `X-Drupal-Cache: HIT` and its `sameAs` unchanged.
      - "A footer in a page region or variant": a page variant save that
        changes a profile link leaves `/pricing`'s `sameAs` unchanged. No
        HIT or MISS is asserted.
      - `Resolver::resolve()`'s cache tags contain neither
        `canvas_metatag:identity` nor the front page's tag.
    - `testStaleLinksIgnored` (site-seo "Settings from an earlier build"):
      write `canvas_metatag.site` with `identity.links` in the old shape
      straight into `config.storage`. Then `/pricing`'s `sameAs` holds no
      followed address, `state()`'s `site.identity` has no `links`, and a
      Site PUT returns 200 and stores the identity without `links`.
    - `testLegalName`: moved as it is.
    - `testInvalidation` and `testReferencedLinks` are deleted.
  - `tests/src/Unit/PublisherTest.php`: keep `testOffered` and `testProfile`;
    delete `testShips` and `testFollowed`. `testOffered` takes over
    `testShips`' host cases, so `host()`'s lower-casing and punycode stay
    proved: a link to `xn--bcher-kva.example` is the site's own when the
    site's host is `bücher.example`, and the reverse, and a site host in
    capitals matches a link in lower case.
  - `tests/src/Unit/ValuesTest.php`: drop `links` from the expected
    identities (`:890`, `:933`, `:957`). The links cases (`:1016-1063`)
    become one case: `cleanIdentity()` given a `links` member in the old
    shape returns an identity with no `links` key and no error.
  - `tests/src/Kernel/ApiTest.php`: the site PUT (`:1270-1300`) sends a
    `links` member. The answer and the stored config hold no `links`, and the
    status is 200. Drop `links` at `:539`.
  - `tests/src/Kernel/InstallTest.php` (`:143`): the installed identity has no
    `links`.
  - `tests/src/Kernel/SourcesTreeTest.php:195`: the comment says the chrome
    is read only when asked for (Site's suggestions), not that identity
    links follow it.

  Proof: each class green, run on its own after the last server edit:
  `SiteLinksTest`, `ApiTest`, `InstallTest`, `ResolverTest`,
  `RefTargetsTest` and `SourcesTreeTest`, then the module's Unit suite
  (`PublisherTest` and `ValuesTest` in it). The whole Kernel suite takes
  about four hours on site-4, so it is left to CI and the gate's run.
- [x] 2.7 phpcs on the module (the brief's command) reports nothing for the
  changed PHP and YAML files. Proof: its output, no errors.

## 3. Dialog: suggest, don't follow (design D2, D3)

- [x] 3.1 `extension/src/publisher.ts`:
  - delete `componentOf`, `ships`, `shipped`, `followProfiles`,
    `tickedProps`, `footerOf`, `footerProfiles`, the old `comparable` and
    `profileDrift`;
  - add, from the branch (257af1d) where they exist:
    - `comparable(url)`: no scheme, leading `www.` or trailing slash, host
      lower case, path as written;
    - `placeWords(source)`: "Every page" or "Your home page";
    - `siteProfiles(components)`: profile links in regions, else on the
      front page, each address once, the first copy kept, with their place;
    - `siteEmail(components)`: the first `mailto:` address in regions, else
      the first on the front page, with its own place, whatever
      `siteProfiles()` found;
    - `usable(list)`: the list while it holds at most ten, else null; the
      Profiles note, the identity row's fix and `profilesDiffer()` all use
      it;
    - `profilesOffer(components)`: the note's and the identity row's
      sentence and fix ("Use these profiles", "Use this profile", or past
      ten "Profiles hold at most ten." and no fix), so the field and Checks
      say one thing;
    - `profilesDiffer(typed, components)`, giving `{missing, unlinked,
      fixed}`: `fixed` puts a missing profile in the place of an unlinked
      one on its host and appends the rest; it is null when the result
      would exceed ten.
  - `legalProposal()` returns the place (`placeWords`), not `label`.
  - `publisherSentence()` counts the hosts of the typed `same_as` only, and
    loses `components`.

  Proof: `publisher.test.ts` (3.6).
- [x] 3.2 `extension/src/types.ts`: delete `IdentityLinks` and
  `Identity.links`. `PublisherComponent` becomes `{source, links: {url,
  profile, email}[], legal}`, and its docblock says it is the site's links
  for suggestions. Proof: `npm run verify` type-checks.
- [x] 3.3 `extension/src/components/Publisher.tsx`:
  - delete `whereWords`, `useFollowable`, `FollowMenu`, `followedLabel`,
    `followedSource` and `FollowField`;
  - `Field` takes `use: {label, onUse}` beside `note`: it draws the note's
    sentence and the button, names the button by its words and describes it
    and the control by the sentence only, and focuses the control once used;
  - `ProfilesField` is the plain textarea `Field`. While the textarea's own
    value (`useHeld`'s `value`, held text first) is blank,
    `server.can.site` is set, Site is not locked and `profilesOffer()` gives
    one, its `note` is that sentence ("‹Place› links ‹short› and ‹short›.")
    and its `use` the fix, which types the full addresses, one per line;
    past ten the sentence ends "Profiles hold at most ten." and there is no
    button;
  - Email and Legal name are the local `text()` helper with a `suggest`
    option: Email's note from `siteEmail()`, with "Use it" (a visible label
    is part of the accessible name, so not named "Use ‹address› as the
    email");
  - Legal name's note reads "A line on ‹every page / your home page› says
    “…”.";
  - the Publisher card heading leaves out "Add a profile link" while
    Profiles offers the site's profiles (`useSiteLinks()`);
  - the Business and contact summary drops `identity.links?.email`.

  `extension/src/styles.css`: delete the `.seo-follow*` rules and `.seo-follow`
  from the focus selectors (`:141-148`), and the comment above them (`:139`)
  loses "the follow menu". Keep `.seo-check-row(s)` if `Controls.tsx` still
  uses them; `check-patterns.mjs` passes.

  `extension/src/components/Field.tsx`: `useIssue()`'s comment's example
  becomes ("Use these profiles" under Profiles), and a `profiles-differ`
  row with no fix (past ten) also shows under Profiles. A button in a line
  of guidance wears the inset ring, so its ring stays off the line above.

  Proof: `npm run verify`, and the Playwright tests in 5.1.
- [x] 3.4 `extension/src/checks.ts`:
  - `identityGaps()` counts `identity.same_as` only and loses its
    `publisher` argument. Update `SiteTab.tsx:238`.
  - In `checks()`, the `identity-incomplete` row adds the `siteProfiles()`
    sentence and, while `usable()` holds, the fix "Use these profiles" /
    "Use this profile" (`site: {path: 'identity.same_as', value}`) while no
    profile is typed. Its jump is then `identity.same_as`.
  - The `profile-drift` row is replaced by `profiles-differ` (improve), as
    seo-checks "Profiles that differ from the site's links are reported" and
    "One fix matches the site's profiles" state.

  Proof: `checks.test.ts` (3.6).
- [x] 3.5 `extension/src/model.ts`: `tabOf()`'s pattern and `LABELS` lose
  `links` (`:1907`, `:1946-1947`). Proof: `model.test.ts`, whose
  `identity.links` case (`:983-986`) is deleted.
- [x] 3.6 Dialog tests:
  - `extension/src/publisher.test.ts`: `comparable()`, `siteProfiles()` and
    `profilesDiffer()` cases. Cover:
    - two components in a region, both listed;
    - region over home page (the video case);
    - profiles in regions and the only `mailto:` on the home page: the
      email is suggested, with "Your home page";
    - a `mailto:` with no profile anywhere: the email alone is suggested;
    - one address written two ways;
    - a path in other capitals kept apart;
    - partner, network home page and email never listed;
    - a changed handle reported as missing and unlinked;
    - a knowledge base entry never reported;
    - the ten cap giving `fixed: null`, and eleven suggested profiles
      giving `usable()` null;
    - `profilesOffer()` for one, two and eleven profiles: the labels, and
      "Profiles hold at most ten." with no fix;
    - a changed handle replaced in its place;
    - the legal name's place words;
    - the sentence counting typed hosts.

    Delete the follow cases.
  - `extension/src/checks.test.ts`: replace "profile drift
    (describe-the-publisher)" (`:3374` on) with cases for each scenario of the
    two seo-checks requirements and the modified identity row: the message,
    detail, fix value, jump, severity, not counted when nothing is typed, no
    fix with eleven suggested profiles, and absent for editors.

  Proof: `cd extension && npm run verify` passes: type-check, vitest, build
  and `check-patterns.mjs`. While `extension/dist` is committed, the
  rebuilt build is part of the commit.

## 4. Docs and records (design D8, D9)

- [x] 4.1 README "Profiles" paragraph (`README.md:409-422`, or
  `docs/editors.md` if ready-the-first-release moved it). It says:
  - Profiles and Email are typed;
  - while empty, Site offers the profile links the site shows on every page
    (else on the home page) with "Use these profiles";
  - Checks says when the saved Profiles and the site's links differ;
  - nothing follows the footer.

  Keep the legal name sentence with its new words. Proof: reading it against
  the specs; cspell passes in `npm run verify`.
- [x] 4.2 `ARCHITECTURE.md`:
  - §4 (`:219-231`): drop the `links` member;
  - §7 (`:558-559`): "Profiles and email may follow …" becomes "Site
    suggests profiles and email from the site's links (`Publisher`)";
  - the page-components section (`:736-737`): the chrome is read for Site's
    suggestions;
  - §11 (`:1300`): the row keeps only the `link` field type's `url` contract,
    for `Publisher::components()`, proved by `SiteLinksTest::testFooterLinks`.
    The hooks, the `ConfigEvents::SAVE` subscription and the invalidation
    proofs go;
  - §11 (`:1302`): the page variant row says "(Site's suggestions only)"
    for "(the site's identity links only)", and cites
    `SiteLinksTest::testRegionLinks` for `IdentityLinkTest::testRegionLinks`;
  - §13 (`:1522`): delete the "profiles and email that follow a component"
    row;
  - §17 (`:1771-1772`): the rows name `SiteLinksTest` and the new
    publisher.spec.ts tests;
  - §18 gains the two known limitations of design "Risks": a deliberate
    second address on a linked network is reported, and a Views or
    otherwise unowned front page gets no suggestion.

  Proof: 6.1's grep prints nothing for `ARCHITECTURE.md`.
- [x] 4.3 `openspec/decisions.md`: append the item of design D8 as item 21.
  Proof: the item is last. Items 19 and 20 belong to
  close-deferred-proposals and package-for-drupal-org, which may land after
  this change.
- [x] 4.4 Reconcile the open deltas that quote the old text (design D9):
  - `openspec/changes/make-the-module-agent-ready/specs/seo-checks/spec.md`
    takes this change's text of "Site identity is reported only to those who
    can fix it". Its command-line clause and "On the command line" scenario
    stay; the "Profiles that follow the footer" scenario keeps its name (the
    validator refuses dropping it, design "Review decisions") and takes this
    change's body (a stored `identity.links` key ships nothing); "Profiles
    the site links" and "More than ten profiles linked" are added.
  - The describe-the-publisher row of
    `openspec/changes/make-value-sources-clear/design.md` (`:925`) says Site's
    Profiles has no link menu since suggest-profiles-instead-of-following;
    only the publisher's "This site" is left.

  Proof: `openspec validate make-the-module-agent-ready --strict` and
  `openspec validate make-value-sources-clear --strict` pass.

## 5. Browser tests

- [x] 5.1 `tests/e2e/publisher.spec.ts`. The seed's home page footer is
  unchanged. Rewrite:
  - "Checks says when typed profiles differ from the footer, and links them"
    becomes "Checks offers the site's profiles". With nothing typed, the
    identity row names both profiles' short addresses and is not counted.
    "Use these profiles" fills Profiles, `toBeFocused()`, with the status
    `UI.footer.publisherUnsaved`. After Save, the head of `/pricing` has
    both in `sameAs`. Then type one of them only and save: "Match the
    profiles your site links" names the other, and its fix restores both.
  - "Profiles follow the ticked footer links" becomes "Site suggests the
    profiles and email the home page links". With Profiles and Email empty:
    - Site shows "Your home page links ‹short› and ‹short›." with "Use these
      profiles", and Email "Your home page links hello@…" with "Use it";
    - Legal name reads "A line on your home page says “…”.";
    - "Use these profiles" and Legal name's "Use it" are described by their
      sentence;
    - "Use these profiles", then Discard: Profiles is empty again, the
      suggestion is back and `/pricing` has no `sameAs` ("Leaving without
      saving");
    - no link button sits by Profiles or Email;
    - typing one address into the empty Profiles hides the suggestion at
      once, and the address is still there after the field loses focus;
      clear it again and the suggestion returns;
    - after "Use these profiles" (Profiles `toBeFocused()`) and "Use it"
      (Email `toBeFocused()`), Save, and the front page's `sameAs` lists
      both;
    - an axe scan of Site has no violations.
  - The local business test is untouched.

  `tests/e2e/constants.ts`: remove the follow strings and add the new ones.
  Proof: `pw.sh publisher --project=publisher` passes, then `npx tsc
  --noEmit` in `tests/e2e`.
- [x] 5.2 `pw.sh coupled-site --project=coupled site.spec.ts access.spec.ts`
  passes: Site saves without `links`, and an editor's Site reads as before.
  Proof: its log ends "exit 0".

## 6. Gate checks

- [x] 6.1 `grep -rn -i "follow menu\|footer's profiles\|identity links follow\|IdentityLinkTest\|PublisherHooks\|identity\.links\|canvas_metatag:identity" src config extension/src tests ARCHITECTURE.md README.md`
  prints nothing, except lines inside `SiteLinksTest::storeFollow()` (its
  docblock and its deliberate `identity.links` input and assertion) and
  `SiteLinksTest`'s two `assertNotContains('canvas_metatag:identity')`
  lines, which the spec requires. Proof: the output, with only those lines.
- [x] 6.2 Size: `git diff --shortstat` for `. ':!openspec' ':!extension/dist'`,
  plus the lines of the untracked `tests/src/Kernel/SiteLinksTest.php`
  (`git diff --shortstat` leaves untracked files out), shows at least 700
  more lines removed than added. Proof: that sum in the PR body, not the raw
  shortstat.
- [x] 6.3 `openspec validate suggest-profiles-instead-of-following --strict`
  and `openspec validate --all --strict` pass. Proof: both print valid.

## 7. On site-4 (design D6)

- [x] 7.1 After the code is in place (the worktree is mounted, so no
  deploy), check that `docker inspect -f '{{.State.Running}}' ddev-site-4-db`
  is true, then run `drush.sh cr` once. It is needed: a hook class and a
  service's arguments and tags changed.
  - `curl -s` of site-4's `/` has no `"sameAs"`: the stored follow
    is ignored.
  - The rest of the JSON-LD and every other head tag is byte-identical to
    1.2's copy. Diff the head of `/` and of `/privacy` and record that the
    only difference is the identity's `sameAs`.
  - If the site sends cache tag headers, they no longer list
    `canvas_metatag:identity`.

  Proof: the diffs in the verification log.
- [x] 7.2 Browser check with an agent-browser session of its own, as admin.
  - Site › Profiles shows "Every page links ‹short› and ‹short›." with both
    footer buttons' profiles and "Use these profiles", and Email and Legal name
    use place words.
  - The Checks sheet on `/page/2` lists the identity row with "Use these
    profiles" and no "Match your footer's profiles".
  - Press "Use these profiles", then Save.
  - `curl -s` of site-4's `/` lists both addresses in `"sameAs"`,
    and `drush.sh config:get canvas_metatag.site identity` shows them under
    `same_as` with no `links`.
  - Take screenshots for the PR, before (1.2) and after: Site › Profiles with
    the suggestion, the saved Profiles, the Checks row, and the Legal name
    note. Use 420 px and Canvas's dialog width.

  The two typed profiles stay: they are the demo's own profiles in their new
  form, and the follow they replace can no longer be stored. Close the
  session. Proof: the screenshots and curls in the verification log.
- [x] 7.3 As admin, `/canvas/api/v0/auto-saves/pending` is empty, and no other
  site-4 setting changed: `drush.sh config:get canvas_metatag.site` differs
  from 1.2 only in `identity.same_as` and the dropped `links`. Proof: the
  empty answer and the diff.
- [x] 7.4 Ship: the PR body (not a gate step: handed to Ship in the gate's
  handoff):
  - says that dev sites which followed a component show no `sameAs` until
    "Use these profiles" is saved;
  - says that after updating, a dev site runs `drush cr` (a service's
    arguments and tags changed and a hook class went), then opens Site and
    saves, with "Use these profiles" or unchanged, which drops the stale
    `identity.links` that `drush config:inspect` reports until then;
  - lists the CI jobs run locally;
  - asks the owner to delete `origin/spec/follow-every-profile-link` once
    this merges.

  Proof: the PR body.

## 8. Review fixes (design D3, D4)

- [x] 8.1 The Checks sheet offers a Site fix only while Site's value at its
  path is as saved (`siteSaved()` in `Field.tsx`, shared with `useIssue()`),
  and describes it by the row's sentence and detail. Proof: in
  `publisher.spec.ts` "Checks offers the site's profiles", profiles typed
  in Site and not saved leave the "Match the profiles your site links" row
  with no "Use these profiles".
- [x] 8.2 Under Profiles, the `profiles-differ` guidance waits while the
  textarea holds text it has not handed over (`Field`'s `holding`). Saved
  profiles erased, still focused: the note "‹Place› links …" shows with its
  button, Tab reaches it, and Enter types the site's profiles and focuses
  Profiles. The issue line's sentence sits in its own span, which describes
  the control and the fix's button; its Site fix keeps the control's focus
  until the click. Proof: the same test, and `npm run verify`.
- [x] 8.3 A button in a line of guidance is 20 px tall and overhangs its line
  by 2 px, so its inset ring stays clear of the line above (own-line buttons
  keep 24 px). Proof: a 1440 px screenshot of the focused Profiles note.
- [x] 8.4 `checks.test.ts` feeds an identity with a stored `links` key and no
  typed profile: the identity row still says "no profile link" (seo-checks
  "Profiles that follow the footer"). `placeWords` and `SiteLink` are no
  longer exported. Proof: `npm run verify`.
- [x] 8.5 page-components "What renders is what is read" says only Site's
  suggestions read the page's chrome. Proof: `openspec validate
  suggest-profiles-instead-of-following --strict`.
