# Tasks

Run PHPUnit one class at a time on the dev site with its own SQLite file,
and Playwright one project at a time with one worker. Never run Playwright
while a browser session is open. The dev site holds the demo site: run Drush
there only through the run's wrapper, which checks the database first (exit
99 means stop and report). Leave the dev site with no Canvas draft and no
test edit.
Screenshots stay outside the repository and go with the PR.

## 1. Before

- [x] 1.1 Re-confirm the references design.md cites, at the base commit. Each command prints the line quoted:
  - `grep -n "entriesFor('title_end'" extension/src/components/Value.tsx` gives one line, `:1503`, ending in `.filter((one) => 'source' in one.value && !one.disabled)`;
  - `grep -n "^export const rowOf\|^export const TOO_LONG\|^export const entriesIn" extension/src/values.ts` gives `:407`, `:655` and `:904`;
  - `grep -n "accepts(\$item, \$composes ? 'words' : \$kind, \$path)" src/Values.php` gives `:1728`;
  - `grep -n "\$path !== 'title_end' || \$scope === 'template' || \$item === 'site'" src/Values.php` gives `:1714`;
  - `grep -n "'line' => !isset(\$row\['html'\])" src/Sources.php` gives `:324`;
  - `grep -n "private static function carry" src/Controller/ApiController.php` gives `:980`.

  If a line has moved, update design.md's numbers before going on.
- [x] 1.2 Before screenshot on the dev site (agent-browser, own session, closed afterwards). Open the Event template ("Every Event"), SEO › Search, and open the Title ending's menu. Description is listed at the top and can be picked. Save `ending-menu-before.png`. Close the menu with Escape and leave the dialog without saving. Then, as admin, `/canvas/api/v0/auto-saves/pending` returns `{}` or `[]`.
- [x] 1.3 Save the heads for 4.3: `curl -s` the dev site's `/page/2` and one event page, each to a file outside the repository.

## 2. The dialog (design D1, D2)

- [x] 2.1 `extension/src/values.ts`: add `endingEntries(lookup, label)` after `entriesIn()`, exactly as design D1 shows, with its doc comment: `entriesFor('title_end', 'text', 'template', lookup, label)`, then only sources that fit (not `disabled`) are kept, then a long row (`rowOf(lookup, one.value)?.long`) gets `disabled: TOO_LONG`. `entriesFor()` and `entriesIn()` do not change.
- [x] 2.2 `extension/src/components/Value.tsx`, `Ending`: `const entries = template ? endingEntries(lookup, target!.label) : [];`, imported from `../values`. Each menu row from `menuRows()` gets `disabled: entry.disabled`. The comment above `entries` becomes: the type's text fields, in the link menu's levels; long text waits in the last row with its reason. Its `LinkMenu` gets the link menu's `levelTitle` (`level === FOLD ? "Can't be linked here" : level`), hoisted to one module-level `levelTitle` that both menus pass, so the opened last row is headed as in every other menu, not by its internal key `#fold` (found in the 4.2 screenshot: the ending's menu never had a fold before).
- [x] 2.3 `extension/src/values.test.ts`, in "the menu of a place that composes", a new case "keeps long text out of the title ending, and dates still out". With `const ending = endingEntries(lookup, 'Event')`:
  - Body's `disabled` is `'Too long for a title'`, and `levelOf()` gives `FOLD` for it;
  - Starts and Tickets are not in `ending` (a date and an address are no ending);
  - Performers › Title is in it with no `disabled`;
  - no entry is a fact.

  Verify with `cd extension && npm run verify`. It exits 0: type-check, vitest with the new case passing, build, `check-patterns.mjs` inside its bundle budget.

## 3. The server (design D4, D5)

- [x] 3.1 `src/Values.php`, `value()`:
  - source case: one arm after the kind check, `$path === 'title_end' && $accepts !== NULL && !$accepts($item, 'line', $path) => self::FIELD`, with the comment "The ending is title-like but never composes: no long text either.";
  - fact case: the last condition of `$fits` becomes `($path !== 'title_end' || ($scope === 'template' && ($item !== 'description' || $accepts === NULL)) || $item === 'site')`, and the comment above it adds that a write never takes the Description fact, long text, as an ending, while one already stored is read, as a stored long field is (design D4: read mode, `$accepts === NULL`, keeps it, so the head and `carry()` are unchanged).

  Nothing else in `Values.php` changes.
- [x] 3.2 `tests/src/Unit/ValuesTest.php`:
  - a `BODY` constant (`ℹ︎␜entity:node:article␝body␞␟value`) that `accepts()` takes for `text` and `words` but not `line`;
  - `providerRefused`: "a long text as the title ending", `['template', ['title_end' => ['source' => self::BODY]], 'title_end', $field, TRUE]`, and "the Description fact as the title ending", `['template', ['title_end' => ['fact' => 'description']], 'title_end', $list, TRUE]` (both kept in read mode);
  - `providerAccepted`: "the title linked whole to long text", `['template', ['title' => ['source' => self::BODY]]]`, "the description linked to long text", `['template', ['description' => ['source' => self::BODY]]]`, and "a template ending linked to a text fact", `['template', ['title_end' => ['fact' => 'author']]]` (the new fact condition's accepted side: `site` is let through whatever that condition says).

  Verify with PHPUnit in the dev site's web container (`vendor/bin/phpunit -c modules/contrib/canvas/phpunit.xml.dist modules/contrib/canvas_metatag/tests/src/Unit/ValuesTest.php`, run from `web/` with `SIMPLETEST_DB` an SQLite file of its own, `ltte-values.sqlite`), which prints `OK`.
- [x] 3.3 `tests/src/Kernel/ComposeTest.php`, `testState()`, after "The title ending never composes" and the carried reordered title that follows it (a PUT of the ending alone replaces the draft, so placed earlier it would drop the stored title that check relies on), through `put()` and so through the real `accepts`:
  - PUT `title_end => self::source(self::PERFORMERS)`: 200, and the response's `values.title_end` equals it;
  - then PUT `title_end` linked to the Event's `ℹ︎␜entity:node:event␝body␞␟value`: 422 with `error.fields.title_end` = "Choose a field from the list.", and the template's auto-save draft still holds the Performers ending;
  - then PUT `title` and `description` both linked to that body, newly (neither the draft nor the template holds it there): 200, and the response's values hold both links, so the dynamic-values scenario's accepted half is proven through the real `accepts` too.
- [x] 3.4 `tests/src/Kernel/ComposeTest.php`, at the end of `testStoredSourceAsPart()` (design D5): store `title_end => ['source' => $body]` with `values()`. PUT it back unchanged: 200 (carried), and the response's `values.title_end` is still `['source' => $body]`. Then PUT `title_end` linked to another long source from the same `state()['sources']` list (a row with `long` whose source is not `$body`, such as Description's Summary): 422 with "Choose a field from the list.". Update the method's doc comment to say it covers a stored long ending too.

  Last, store `title_end => ['fact' => 'description']` and PUT it back unchanged: 200, and the response keeps it.

  Verify 3.3 and 3.4 with the 3.2 command on `tests/src/Kernel/ComposeTest.php` and its own SQLite file (`ltte-compose.sqlite`), run in the background with a timeout of at least 40 minutes (a full run took 27 on the loaded box) and waited on, which prints `OK (10 tests, …)`. At the gate, run the whole class once more the same way before committing.

## 4. End to end

- [x] 4.1 `tests/e2e/template-complex.spec.ts`, a new test "the title ending keeps long text in its last row" on "Every Event", as an editor:
  - open the Title ending's menu. Status is an option at the top, and no top-level option is named Description or Starts;
  - open the Venue level: About the venue is not an option there. Go back;
  - close the menu, and at window heights 750, 600 and 900 (1440 wide) open it again and its last row from the keys (End, then Enter). Each time the first option, Description, is active and its top is at or below the Back row's bottom. At 900 the last row holds six options (Description, its Summary, Venue › About the venue and its Summary, Performers › Biography and its Summary, as `ComplexContent.php` gives them), each with "Too long for a title" and `aria-disabled="true"`. Pressing Enter on Description, then ArrowDown and Enter on Description › Summary, leaves the button "Title ending: ‹the draft's ending›" and the dialog's status unchanged;
  - type "desc". Description is listed with "Too long for a title" and is disabled, and the last option is "Use “desc” as the ending";
  - close with Escape. The test writes nothing.

  Verify with `pw.sh ltte --project=complex template-complex.spec.ts`, whose log ends in `exit 0`, then `cd tests/e2e && npx tsc --noEmit`, which exits 0.
- [x] 4.2 After screenshots on the dev site, the same steps as 1.2 with the final build (after 4.4 and the last `npm run verify`). Description and the other long fields are gone from the top and from their levels, and wait in the last row ("6 fields that can't be linked here"). Opened from the keys (End, then Enter), that row is headed "Can't be linked here", Description sits just below Back, and each of the six says "Too long for a title". From the top, "desc" lists Description and its Summary with that reason, then "Use “desc” as the ending". Save `ending-menu-after.png`, `ending-menu-fold-after.png` and `ending-menu-filter-after.png`; these, not earlier ones, are the PR's after images. Leave without saving. Then, as admin, `/canvas/api/v0/auto-saves/pending` lists nothing.
- [x] 4.3 The dev site's head is unchanged: the two pages from 1.3, fetched again on the final build. Their `<title>`, `<meta`, canonical and `ld+json` lines (`grep -E '<title>|<meta |rel="canonical"|ld\+json'` on each file) are identical before and after (`cmp` prints nothing), because no stored ending changes.

- [x] 4.4 `extension/src/components/LinkMenu.tsx`, `showActive()`: the peek nudge's guard ("never so far that a group's first row loses its heading") measures from below the rows pinned at the top, the list's top plus its computed `scroll-padding-top` (the pinned steps' `pinRef` and the Back row's CSS set it), not from the list's top. Opened from the keys, the ending's six-row last row scrolled 10 px (22 px at 200 % zoom) and hid Description under Back; in the e2e fixture it does so at a 750 px window. 4.1's position check fails without this ("at 750 px", 581 against 593) and passes with it.

## 5. Docs and gate

- [x] 5.1 `ARCHITECTURE.md`, Compositions: after "title-like (at most two items of a field, no long text)", add one sentence: the title ending never composes, but takes no long text either (no formatted text and no Description fact). Its menu folds long text away and a write refuses it (`Values::value()`); one already stored, a field or the fact, is still read, and carried until it is changed. Verify with `grep -n "takes no long text either" ARCHITECTURE.md` (one line).
- [x] 5.2 CHANGELOG.md does not exist yet: ready-the-first-release, last in alpha1, writes it, with this change's line "The title ending no longer offers or accepts long text fields." taken from the proposal. `extension/dist` is still committed at this point (package-for-drupal-org untracks it later), so the dist rebuilt by `npm run verify` is committed with this change. Verify with `git status --short extension/dist`, which lists the rebuilt files before the gate commits.
- [x] 5.3 phpcs, from the dev site's project root: `vendor/bin/phpcs --standard=Drupal,DrupalPractice --extensions=php,module,inc,install,info,yml,md web/modules/contrib/canvas_metatag --ignore='*/node_modules/*,*/extension/dist/*,*/CLAUDE.local.md'` reports no errors in the files this change touches.
- [x] 5.4 `openspec validate keep-long-text-out-of-title-endings --strict` and `openspec validate --all --strict` both pass.
- [x] 5.5 At the gate, before committing, check once as admin that `/canvas/api/v0/auto-saves/pending` lists nothing. Before archiving, check make-value-sources-clear's value-links delta. If it still MODIFIES "The title ending has its own menu", the PR says that its re-cut (change 26) must keep this change's long-text rule. (At the gate the deltas became ADDED requirements, "The title ending's menu keeps long text out" and "A write takes no long text as the title ending": as MODIFIED blocks they made that change's delta drop the new scenarios and grew past the validator's 500 characters, so `openspec validate --all --strict` failed after archiving.) The PR also says that name-sources-on-every-field-kind (change 27) takes the plain-long-text gap (proposal, Out of scope), with its example: the filter "summ" on "Every Event" offers Summary and greys out Description › Summary as "Too long for a title", the same sentence on the demo event. Then `openspec archive keep-long-text-out-of-title-endings -y`, and `openspec/specs/value-links/spec.md` contains "Too long for a title" in the added requirement.
