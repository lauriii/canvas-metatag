# Tasks

Run PHPUnit one class at a time and Playwright one spec at a time, with one
worker. Never run a browser and Playwright together.

## 1. Stored shape and server

- [x] 1.1 Change `identity.links.same_as` in `config/schema/canvas_metatag.schema.yml` to a mapping of `links` (a sequence of `{source, uuid, prop}`) and `hosts` (unchanged). In `Values::cleanIdentity()`, check each entry as the email link is checked, allow at most 30 entries, remove duplicate entries, keep `hosts` as now, and read the earlier `{source, uuid, props, hosts?}` as one entry per prop with the same hosts (design D1, D6). Proof: `ValuesTest` cases for two entries in two components (accepted, duplicates removed), thirty-one entries (refused), a bad UUID, prop or source in one entry (refused at `identity.links.same_as`), and the earlier shape with two props and a host (read as two entries with that host).
- [x] 1.2 `Publisher::links()` returns the links through `Values::cleanIdentity()`. `Publisher::compute()` and `Publisher::followed()` loop over the entries, and the `linked()` docblock gives the new shape. Proof: `PublisherTest::testFollowed`, where two components each give only their followed prop to an editor without site permission. A new `IdentityLinkTest::testSeparateComponents`: a page region with two `canvas_metatag_footer_test` instances that each link one profile, both followed, so the anonymous head's `sameAs` names both; in the same test, a save that changes one of them invalidates `/pricing` and carries the new link, a save that changes neither leaves the identity tag unchanged, and two buttons that link one profile written two ways (`http://www.` and a trailing slash) ship it once, the first copy's (`compute()` removes duplicates by the comparable URL). A new `IdentityLinkTest::testEarlierShape`: `canvas_metatag.site` set directly in the earlier shape (no post-update run) still ships both links, and a front page save after it logs no warning. Update the existing `IdentityLinkTest` methods to the new shape, with no other change to what they assert.
- [x] 1.3 `canvas_metatag_post_update_profile_links()` rewrites stored config in the earlier shape through the same conversion and leaves every other identity value untouched (design D6). Proof: `PostUpdateTest::testProfileLinks` (two props with hosts become two entries with the same hosts; a site without links is unchanged; running it twice changes nothing), plus a check that the anonymous `sameAs` is the same before and after.

## 2. The rule (pure functions)

- [x] 2.1 In `extension/src/types.ts`, give `IdentityLinks.same_as` the new shape (`PublisherComponent.label` stays). In `extension/src/publisher.ts`, `shipped()` reads every entry. `profileChoices(components, current)` gives one choice per comparable URL among the offered links, with its place, its entries and whether it comes ticked: the site's profile links while nothing is followed, else only choices with a stored entry that ships. `followProfiles(components, ticked, current)` returns one value for every component: every entry of every ticked choice, the stored entries nobody unticked whose component is read now, and the hosts ticked by hand (design D1). With no component read the menu offers only Unlink, so nothing else keeps the stored entries. `shipped()` removes duplicate URLs by `comparable()`, keeping the first copy's. Email keeps one Follow per address; `tickedProps()` is removed, since only Profiles ever used it. Proof: `publisher.test.ts` cases:
  - Two one-link Button components: both ship, and following a link in the second keeps the first.
  - A moved link is shown unticked and stays stored without its host.
  - Once followed, a new Button's profile link comes unticked.
  - An unticked link in a component of its own stays unticked when Follow is pressed again with two one-link Buttons.
  - The same profile in a header and a footer component: one choice, "Follow 1 link", both entries stored, one URL ships while both copies are read, and it still ships after one copy is removed.
  - Buttons replaced by new ones (new UUIDs): Follow drops the old entries.
  - `followedSource()` (moved here from `Publisher.tsx`): "From links on every page", "… on your home page", "… on your site", and email's "From a link on every page" / "… on your home page".
- [x] 2.2 `siteProfiles()` replaces `footerOf()`/`footerProfiles()`: the region components' profile links, or the front page's when no region has one. `comparable()` drops the scheme and a leading `www.` as well. `profileDrift()` returns the missing links only, and only while nothing is followed. One `placeWords()` gives "Every page", "Your home page" or "Your site" (design D3). Proof: `publisher.test.ts` (two Buttons; a footer with two profiles and a partner; a video link on a profile host in the home page's content with region profiles, not named; front page links used when no region has one; duplicate URLs across components; `http://www.` and `https://` of one profile; a trailing slash; a typed superset).
- [x] 2.3 In `checks.ts`, `profile-drift` gets its new message, detail (hosts named once) and fix ("Use these profiles" when the typed profiles are a subset of the site's, else "Add these profiles" while the result has at most 10, else no fix). `identity-incomplete` gets the detail, "Use these profiles" and a jump to `identity.same_as` while no profile ships and the site has profile links. Proof: `checks.test.ts` "profile drift" rewritten:
  - The research's exact site-4 components (two Buttons, a partner Button, a mailto Button, the copyright Text). With nothing set up: count 0, the identity row's detail, fix and jump, and no `profile-drift`.
  - One of two typed: drift names one host and offers "Use these profiles", whose value follows both.
  - Both typed plus a knowledge base entry: no row.
  - The entry and one typed: "Add these profiles", whose value keeps the entry.
  - Nine typed, none of them the site's, two missing: no fix, only the jump.
  - Two missing links on one host: the host is named once.
  - Front page only: "Your home page links".
  - Linked, and the followed entries give nothing now: no drift row; the identity row has the detail and fix.
  - Linked and shipping: no row.
  - Nothing set up with no logo either: the identity row still leads to Profiles.
  - Typed `https://social.example.com/halla`, linked as `http://www.social.example.com/halla/`: not missing, and "Add these profiles" does not add it again.
  - `identityGaps` cases are unchanged.

## 3. The dialog

- [x] 3.1 `FollowMenu`: one list of ticks, one per profile address, grouped by place ("On every page", "On your home page"), each group a named `role="group"`, one "Follow ‹n› links" button counting addresses, the title "Follow profiles on your site" or "Follow an email on your site", and the "nothing to follow" words of design D4. Email keeps one Follow per address, grouped by place in the same named `role="group"`. When the menu scrolls in a short frame, a control reached by keyboard keeps its focus ring inside it (the ticks' scroller moves it in with 4 px to spare, 8.5). Proof: Playwright 4.2, which tabs through every tick in a dialog frame 350 px high (8.5).
- [x] 3.2 The linked box tag (`followedSource`) and the Legal name note use place words (design D4). Proof: `publisher.test.ts` for `legalProposal()`'s place (region, front page), and Playwright 4.2 for the box and the note.
- [x] 3.3 `Field.tsx` keeps the `identity-incomplete` row under Site › Profiles while it carries its Site fix, so the field shows "‹Place› links ‹host› and ‹host›." with "Use these profiles" (design D3). The `profile-drift` row shows its detail there too ("Every page links ‹host›, which Profiles don't list."). Either line goes once Profiles or what the fix changes is edited, since Checks read the saved Site. Proof: Playwright 4.2.

## 4. End to end

- [x] 4.1 In the e2e seed (`CanvasMetatagTestSetup::placeFooter()`), move the footer into a page region of the default theme, split into two instances of the same code component. The first holds the first profile, the partner, `/privacy`, the email and the copyright. The second holds only the second profile. Put a third instance on the home page holding only a video page on a listed profile host. Fix every other spec that relied on the footer being part of the home page. If a page region cannot be placed in the seed, keep the two instances on the home page, drop the video, and say so here; the site-4 check then carries "On every page". Proof: the `publisher` Playwright project is green.
- [x] 4.2 Update `tests/e2e/publisher.spec.ts`:
  - With nothing typed or followed, no "Match the profiles" row is listed once the list has drawn, the Checks badge counts one more only once a profile is typed and saved, and the identity row reads "Every page links ‹host› and ‹host›." with "Use these profiles", which lands on Profiles. Site › Profiles shows the same line and button. Save a screenshot of the row for the PR.
  - The menu is named "Follow profiles on your site", with an "On every page" group (both profiles ticked, the partner unticked), an "On your home page" group (the video unticked) and one "Follow 2 links".
  - After following, unticking the second profile and pressing Follow, then reopening the menu: the second profile is still unticked.
  - The box says "From links on every page", and its accessible description starts with it.
  - Typing in Profiles hides the line under the field.
  - With one profile typed and saved, Site › Profiles names the missing host, and the drift row reads "Match the profiles your site links" / "Every page links ‹host›, which Profiles don't list." with "Use these profiles". Pressed by keyboard from Checks straight after the save, in the same dialog, that fix follows both links, the save bar shows, and the value is still there 3 s later.
  - The email box says "From a link on every page", and the email menu's button is in an "On every page" group.
  - With the server's read standing in for a site that links only a network's home page, the Profiles box opens "Nothing to follow on your site" with its sentence and "Unlink Profiles"; the email box says "Your site has no email link now.".
  - The Legal name note says "A line on every page says “…”".

  Fix every other spec that names the old copy (`grep -rn "footer's profiles\|From the footer\|Follow footer\|The footer says" tests/e2e`). Proof: `pw.sh` on the `publisher` project, `access.spec.ts` if it is touched, and `npx tsc --noEmit` in `tests/e2e`.

## 5. Docs

- [x] 5.1 README "Profiles": the links of any components, one menu grouped by place with one tick per profile, the chrome's links as the site's profiles, the missing-only rule and its two fixes, and the good-to-know row (with its one-click) while no profile ships. ARCHITECTURE.md: the stored shape and the earlier shape still read (§ config), the publisher test rows (`IdentityLinkTest::testSeparateComponents`, `IdentityLinkTest::testEarlierShape`, `PostUpdateTest::testProfileLinks`), and the Playwright row's wording. Proof: the docs name only what the code does, phpcs on the `md` files is clean, and the cspell words are updated.

## 6. Demo

- [x] 6.1 `recipes/canvas_metatag_demo/recipe.yml`: Profiles follow both footer buttons (`ef9cee08-77b9-4a71-8c6b-b20a4aea8685` and `cdf131bb-a73c-4084-84e1-9a72334c9ce6`, prop `href`) in the new shape. Its comment says why in one line, without describing a workaround. The recipe README's Site bullet says the same. Proof: the recipe's config validates against the schema (`ValuesTest`, or a kernel check that applies the recipe if one exists), and the `demo-site` "Fictional and neutral" search still finds no real identifier.
- [x] 6.2 site-4 in step with the recipe, without reinstalling it. First check that `ddev-site-4-db` is running. Then use only the guarded Drush wrapper the farm provides for site-4, never plain Drush or mysql: run `updb` (it rewrites the stored link), set `identity.links.same_as` to the recipe's value through the config API, and run `cr`. Proof: anonymous `/page/2`, where `sameAs` names both footer profile links; `curl` output is saved to the untracked verification log.
- [x] 6.3 Check that `scripts/demo-video/record.mjs` still matches the UI. Its Site scene's selectors (`Use “…” as the legal name`, `Business and contact`, `Save and apply`) are unchanged. Its caption "The legal name is proposed from the footer’s copyright line." still reads true beside "A line on every page says “Halla Coffee Oy”". No other scene names profiles or the Checks count. Proof: a `grep` of the recorder for every string this change renames, with no hits. Record no new take.

## 7. Verify

- [x] 7.1 Run the extension's `npm run verify` (it rebuilds `extension/dist`; raise the bundle budget in `check-patterns.mjs` only with a note), the e2e `npx tsc --noEmit`, phpcs (clean for every file this change touches; the demo recipe's `content_template` and `page_variant` configs end in two newlines since `ede3433`, which this change leaves alone), and every touched PHPUnit class one at a time, each with a log that ends in its OK line (`ValuesTest`, `PublisherTest`, `IdentityLinkTest`, `PostUpdateTest`, `ApiTest`, `InstallTest`), plus `openspec validate follow-every-profile-link --strict` and `openspec validate --all --strict`.
- [x] 7.2 Browser check on site-4, with one browser session and Playwright idle, changing nothing:
  - On the home page (`/page/2`), the Checks badge counts nothing about profiles, and nothing about profiles is listed.
  - Site › Profiles shows "From links on every page" with both profiles.
  - The follow menu shows "On every page" with both ticked and the partner unticked. Close it with Escape, not Follow.
  - The Legal name note reads "A line on every page says “Halla Coffee Oy”".
  - The sentence reads "with profiles on two networks".

  Take screenshots of each state. The zero-config state (nothing followed) is not shown on site-4: Checks read the saved Site, so showing it would mean saving an unlink on the demo. It is proved by the `checks.test.ts` case with the research's site-4 components (2.3) and by Playwright on its own test site (4.2). Proof: the screenshots, with site-4 left with no draft and with Site unchanged from the recipe.

## 8. Review round 2

- [x] 8.1 The save bar counts refused fields, not lines (`footer()`), and a "Moved to" message keeps the bar's buttons while there are some (a Checks fix of Site that moves to its field), with the `seo-dialog` delta for both. Proof: `model.test.ts` "site: clean, unsaved, hiding the site, saved" (two refused Profiles lines are "1 field needs attention"; a "Moved to" message over unsaved Site keeps Discard and Save; over nothing it shows no bar), and Playwright 4.2's keyboard fix from Checks.
- [x] 8.2 Under Site › Profiles the drift row shows its detail with no fix too (past the cap), and the identity and drift lines go while Profiles hold typed text that differs from the saved value (`Field`'s `held`). Proof: Playwright 4.2 (the line closes while the textarea still has focus; nine typed profiles show "Every page links ‹host› and ‹host›, which Profiles don't list." with no button).
- [x] 8.3 `comparable()` and `Publisher::compute()` lower-case only the host (`mb_strtolower()` on the server) and keep the path as written. Proof: `publisher.test.ts` (host capitals are one profile, path capitals two, in the drift and in the ticks and `shipped()`) and `IdentityLinkTest::testSeparateComponents` (a copy with its host in capitals ships once; a path in other capitals ships both).
- [x] 8.4 `Publisher::links()` returns early on an empty `identity.links`, and `cleanIdentity()` refuses an empty list of followed links in either shape. Proof: `ValuesTest` (`{links: []}` and `{props: []}` refused at `identity.links.same_as`), `IdentityLinkTest` and `PostUpdateTest` green.
- [x] 8.5 The follow menu: only its ticks scroll, so "Follow ‹n› links" is whole when it opens in a short frame (this replaces 3.1's `scroll-padding-block` on the whole menu, which focus scrolling ignored: the scroller now moves a focused control in with its 4 px ring); in a frame too short below the field the menu may cover the header too and opens on the side with more room; with nothing read at all it says "Visitors see no links on your site now: your home page may be unpublished." and offers only Unlink. Proof: Playwright 4.2 (in a 350 px window, Follow inside the menu as it opens; in a dialog frame 350 px high, tabbing through every tick keeps each with its 4 px ring inside the scroller, then Follow; with the server's read stood in by `publisher: []`, the menu has that sentence, one button "Unlink Profiles" and no tick, Site stays unchanged, and the box shows both again once the stand-in is gone).
- [x] 8.6 The Legal name's "Use it" is a ghost 24 button, as every proposal under a field; `design-system.md` §Guidance names that and the identity row's line under Profiles. Proof: the browser check on site-4 (screenshot of the Identity section).
- [x] 8.7 Docs and tests: `PublisherTest::testFollowed`'s docblock, `ValuesTest::testDemoRecipeLinks` comparing the followed links with every profile link of the page variant, and task 3.7 in `make-the-module-agent-ready` for the identity row's exception. Proof: `ValuesTest`, `PublisherTest`, `openspec validate --all --strict`.
