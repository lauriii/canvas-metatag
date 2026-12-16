# Tasks

Run PHPUnit one class at a time with SQLite, and Playwright one spec at a
time with one worker, never beside a browser session. Run Drush on site-4
only through the task brief's wrapper, which checks the database first. If
it exits 99, stop and report. This change makes no Canvas draft. Run git on
the host, in the worktree, one plain command per call.

## 1. Before anything changes

- [x] 1.1 Re-confirm every file:line in design.md's "What the code says" table against the branch as it stands, after squash-pre-release-updates. Note any line that moved in this file's task text and in design.md. For each of the four folders, run `git log -1 --format=%h -- openspec/changes/<id>`. Each must print the commit in design D2's table, and `git branch -r --contains <commit>` must list `origin/main`. If a commit differs, use the new one in item 19 and in D2.
- [x] 1.2 Prove no stored value on site-4 uses either id (design D4), read-only, through the brief's Drush wrapper: `sql:query` counting rows of `canvas_page_field_revision` whose `canvas_metatag` contains `#return-policy` or `#group"`, and rows of `config` whose `data` does (the templates' third-party settings and `canvas_metatag.site`). Proof: both counts are 0. If either is not, stop and report: the stored item's output changes, and design D4 no longer holds.

## 2. decisions.md (design D3)

- [x] 2.1 Append item 19 to `openspec/decisions.md`, with the text from design D3 and the commits from 1.1. Proof: `grep -c '^19\. close-deferred-proposals' openspec/decisions.md` prints 1. For each commit in item 19, `git show <commit>:openspec/changes/<id>/proposal.md` prints that proposal, starting with "# Proposal".
- [x] 2.2 Add the line "Superseded by item 19." to the end of items 7, 10 and 14, in the wording item 16 uses for item 17. Change no other item. Proof: `git diff openspec/decisions.md` shows only those three lines and item 19.

## 3. Move what lives on (design D6)

- [x] 3.1 In `set-up-types-from-templates`:
  - Add a task group "Link all parts to" before "## 6. Docs and the site", holding what design D6 lists: link-groups' group-1 intro; the line that the reshape writes the value-links delta (a MODIFIED "An address group links to an Address field in one step" for a reference with separate address fields, and an ADDED requirement for the missing-part offer); tasks 1.1 and 1.3 as written; and task 1.2 in the shipped wording (a row "Link all parts to ‹Reference›" at the top of every part's link menu, the bar "Linked to ‹Reference›").
  - Add no spec delta.
  - In the proposal, add one What Changes bullet naming the moved group.

  Proof: `openspec validate set-up-types-from-templates --strict` passes.
- [x] 3.2 In `make-value-sources-clear` task 3.1, append link-groups' tasks 4.3 and 4.4 in the wording of design D6, each with its proof (Playwright `template-complex.spec.ts` for 4.3, `values.test.ts` for 4.4), and keep 4.4's "add the value-links scenarios", so that change's value-links delta owns both halves. Proof: `openspec validate make-value-sources-clear --strict` passes.
- [x] 3.3 Under the title of `test-in-every-engine-and-language/proposal.md`, add one note: the Firefox and WebKit runs, CI tiers, language-domain suite and screen-reader pass are deferred (decisions.md item 19), and this change is to be reshaped as test-a-multilingual-site. Proof: `openspec validate test-in-every-engine-and-language --strict` passes.

## 4. Remove the pointers and the folders (design D1, D8)

- [x] 4.1 Edit the pointers listed in design D8:
  - `make-value-sources-clear`: tasks.md 9.1, and the design.md rows and sentence.
  - `add-structured-data-diff-and-overview`: the proposal's dependency line and task 3.2.
  - `make-the-module-agent-ready`: proposal :142.
  - `set-up-types-from-templates`: proposal :49.
  - The comments in `tests/src/Unit/ValuesTest.php` (:1660-1661), `tests/src/Kernel/RefTargetsTest.php` (:399-400), `tests/src/Unit/CoverageContractTest.php` (:49) and `extension/src/components/SchemaTab.tsx` (:862), in design D8's words. Each says a page pick is refused and points at "decisions.md item 19".
  - The two comments in `tests/e2e/schema-kinds.spec.ts` (:89-90, :121) that said "yet", in design D8's words.
  - Rename `ValuesTest::testIdentityFactOnlyOnRefAndNoPagePickYet` to `testIdentityFactOnlyOnRefAndNoPagePick`; its body is unchanged.
  - Under the titles of `add-structured-data-diff-and-overview/proposal.md` and `make-the-module-agent-ready/proposal.md`, one note each, in design D8's words, saying which parts are deferred with component mappings (decisions.md item 19). Their specs, tasks and design are left for the reshape and the trim.

  Proof: `openspec validate --all --strict` passes.
- [x] 4.2 Run `git rm -r -q` on `openspec/changes/describe-product-variants-and-returns`, `openspec/changes/derive-structured-data-from-components`, `openspec/changes/link-groups-and-pick-pages` and `openspec/changes/serve-each-frontend-its-own-addresses`. Proof: `ls openspec/changes` lists none of the four. `openspec list` no longer shows them.

## 5. Free the ids, and the docs (design D4, D7)

- [x] 5.1 Docs:
  - README.md: drop `#return-policy` from the short-id sentence (:229-230), and drop "A later release replaces both rules with addresses per frontend." (:970-971).
  - README.md: add design D7's preview-deployment paragraph under "Headless delivery", after the paragraph that ends "where it comes from.". The cross-reference names the section that holds the staging `settings.php` override as it stands then.
  - README.md: in the public-address paragraph above it, say "when editors preview in an app on a host of its own" in place of "(a preview app on its own host)", so it is not read as a preview deployment.
  - ARCHITECTURE.md:879-881: drop `return-policy` and `group` from the module ids.

  Proof: `git grep -n -e 'return-policy' -e 'addresses per frontend' -- README.md ARCHITECTURE.md` prints nothing. `grep -c 'send .noindex. itself' README.md` prints 1.
- [x] 5.2 `src/SchemaGraph.php` `MODULE_IDS` and `extension/src/custom/validate.ts` `MODULE_IDS`: remove `return-policy` and `group`. No other code changes (design D4). keep-hand-added-json-ld-literal-and-apart, which deletes the TypeScript list, lands after this change. Proof: 5.3 and 5.4.
- [x] 5.3 PHPUnit:
  - `tests/src/Unit/ModuleIdsTest.php`, `testShortIdsResolve`: a second graph built on `https://www.example.com/shipping`, with hand-added items `#return-policy`, an offer whose `hasMerchantReturnPolicy` is `{"@id": "#return-policy"}`, and `#group`. The output has `https://www.example.com/shipping#return-policy`, the offer points at it, and it has `https://www.example.com/shipping#group` (structured-data "A return policy of the page's own" and "A group id").
  - `testRefused`: `Values::reserved('#return-policy')` and `Values::reserved('#group')` are FALSE. (`testShortIdsResolve` above already passes a hand-added `#group` through `Values::clean()`.)
  - A new `testEveryListedIdIsEmitted` (design D4): one graph with a logo, a page image, a main thing and a breadcrumb trail; the names after `#` of its top-level nodes' `@id`s (not references) equal the keys of `SchemaGraph::MODULE_IDS`. It fails if `return-policy` or `group` is put back.
  - `tests/src/Kernel/ApiTest.php` `testCustomJsonLdErrorPath`: the `module_ids` it expects are the seven ids.
  - `ValuesTest::testIdentityFactOnlyOnRefAndNoPagePick` (renamed in 4.1) still passes. It is the proof of structured-data "A page picked on a Canvas page".

  Proof: run `ModuleIdsTest`, `ValuesTest` and `RefTargetsTest`, then `ApiTest --filter testCustomJsonLdErrorPath`, one at a time with the brief's PHPUnit line. Each prints "OK".
- [x] 5.4 vitest:
  - `extension/src/custom/paste-review.test.ts:9`: the fixture's `module_ids` loses the two ids.
  - `extension/src/custom/validate.test.ts`: a new case, where `reserved('#group')` and `reserved('#return-policy')` are false and `reserved('#identity')` is true, and `check()` finds no problem in a whole item with `"@id": "#return-policy"` or with an absolute `#group` id on the site's origin (what the dialog runs; 6.3 checks it in the browser).

  Proof: `cd extension && npm run verify` passes: type-check, vitest, the build (with `extension/dist` rebuilt while it is still committed) and check-patterns.
- [x] 5.5 Run phpcs with the brief's command. Proof: no errors or warnings in the changed PHP files.

## 6. Verify

- [x] 6.1 Run `openspec validate close-deferred-proposals --strict`, then `openspec validate --all --strict`. Both must report every change valid.
- [x] 6.2 Run `git grep --untracked -n -i -e describe-product-variants-and-returns -e derive-structured-data-from-components -e link-groups-and-pick-pages -e serve-each-frontend-its-own-addresses -e 'page picker' -e 'NoPagePickYet' -e 'pick yet' -- ':!openspec/changes/archive'`. It may list only:
  - openspec/decisions.md;
  - this change's folder;
  - `openspec/changes/close-known-limitations/` (reshaped in alpha2);
  - `openspec/changes/test-in-every-engine-and-language/` (reshaped in beta2);
  - the two shipped spec requirements this change modifies, until the archive.

  `--untracked` makes it see the sibling alpha1 changes before the gate commits them. Their notes that named a closed folder (ready-the-first-release design.md and tasks 2.7, mark-the-headless-contract design.md) are reworded to name none.
- [x] 6.3 Browser check on site-4, as admin, with your own agent-browser session:
  - Open a Canvas page's SEO dialog. Under Code, open "Add your own JSON-LD", JSON tab, and type `{"@type": "MerchantReturnPolicy", "@id": "#return-policy"}`.
  - No "is made by this page" problem shows. Take a screenshot.
  - Close the sheet and the dialog without saving.
  - Proof: `/canvas/api/v0/auto-saves/pending` is `[]` as admin, and the session is closed.
- [x] 6.4 At the gate, run `openspec archive close-deferred-proposals -y`, then `openspec validate --all --strict`. Proof: both pass. The main structured-data and seo-dialog specs then name no closed change: the `git grep --untracked` from 6.2 lists only decisions.md, the archived change, close-known-limitations and test-in-every-engine-and-language.
