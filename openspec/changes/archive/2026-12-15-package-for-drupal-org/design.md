# Design

## Context

The owner's decisions 7 and 22 (PLAN.md section 2, owner block of
2026-12-13) set the direction: build `extension/dist` at tag time and gitignore
it, as Canvas does; keep the OpenSpec text in the repository, export-ignored;
move its images to the `pr-screenshots` branch; keep the OFL fonts; rewrite no
history. This design settles how, one question at a time. The rule for each
answer is the least code that works.

What the code does today, re-confirmed on this branch (re-checked on
2026-12-15 at task 1.1, after the earlier alpha1 changes landed; the line
numbers below are that check's):

| Where | What |
|---|---|
| repository root | No `.gitattributes`. `.gitignore` has 5 lines; the build's only one is `extension/dist/*.map`. |
| `git ls-files` | 784 files, 433 under `openspec/` (22,397,302 bytes). 101 images there (94 PNG, 7 JPG, 18,195,145 bytes) in six folders. The only tracked file over 1 MB is `openspec/changes/make-value-sources-clear/reference/renders/render-full.png` (7,339,599 bytes). `.cspell-project-words.txt` is tracked. |
| `canvas_metatag.canvas_extension.yml:4` | `url: extension/index.html`. |
| `extension/index.html` | Committed. The build rewrites its two `?v=` hashes in place. |
| `extension/tsup.config.ts:6-20, :37` | `versionAssets()`, run `onSuccess`, reads and rewrites `index.html`. `clean: true` (:33) empties `dist/` before each build. `:45-47` is the only banner, a `process` shim. |
| `extension/check-patterns.mjs:23-41, :43-48` | Walks every non-test file in `src/` (TS and `styles.css`) with the code rules; then reads `index.html` and refuses a load from another origin. The gzip budget is `:76`. |
| `extension/tsconfig.json` | Strict, no `allowJs`; `include: ["src", "*.config.ts"]`, so `tsup.config.ts` is type-checked. |
| `src/Hook/CanvasMetatagHooks.php:575-587` | `canvasExtensionInfoAlter()` appends `?v=` and the first 8 hex digits of the `xxh64` of `extension/index.html`. If the file is missing, `hash_file()` warns, the address gets no version, and Canvas still lists an extension whose page is missing. |
| `src/Hook/CanvasMetatagHooks.php:464-502` | `runtimeRequirements()` builds its rows, merges ShareHooks' with `+=`, and has no early return. |
| `src/Hook/CanvasMetatagHooks.php:341-346` | Page data already keeps Canvas's own inputs when Canvas lists no SEO extension. |
| `.gitlab-ci.yml:52-63` | `frontend`: `npm ci && npm run verify` (which builds). |
| `.gitlab-ci.yml:65-86` | `build-assets`: rebuilds and fails on a diff of `extension/dist` and `extension/index.html`. |
| `.gitlab-ci.yml:13-19, :101` | Includes only the drupal.org template, whose `include.drupalci.main.yml` defines the stages `build`, `validate` and `test`; `include.drupalci.workflows.yml` starts pipelines for tags (`if: $CI_COMMIT_TAG && $CI_PROJECT_ROOT_NAMESPACE == "project"`). `registry-strings` runs `git config --global --add safe.directory $CI_PROJECT_DIR` before using git. |
| `.gitlab-ci.yml:170, :179-184` | `playwright` needs only `composer`; its comment says no build is needed. |
| `tests/e2e/host-contract.spec.ts:148` | Expects the extension's address to match `/\/extension\/index\.html/`. |
| `tests/src/Kernel/PageDataFormTest.php:87, :185` | :87 expects the extension's address to match `#/extension/index\.html(\?\|$)#`. :185: a test hook removes the extension for one case; the other cases need the module's extension listed. |
| `tests/src/Kernel/StatusReportTest.php:38-45` | `setUp()` skips the whole class when canvas_headless is not in the codebase. |
| `extension/dist/main.js` | Its "Bundled license information" block names scheduler, react-dom and classnames. `main.css` and `Composer-*.js` contain no licence line. |
| `README.md:818-819, :1058-1061` | Links `examples/headless-next/canvas-head.tsx` and its pinned versions; "Development" says the build is committed. |

A scratch esbuild build of `src/main.tsx` with a metafile lists 63 bundled
packages: 62 MIT and `tslib` (0BSD). Only `react-remove-scroll-bar` has no
licence file; its `package.json` says MIT and names its author.

`origin/pr-screenshots` exists only on the development mirror (the fork the
PR-per-spec stack is reviewed on), with one folder per change at its root. No
local `pr-screenshots` branch exists, and drupal.org's repository has none.

## Decisions

### D1. A release leaves out openspec/, examples/, tests/e2e/ and the spell list

`.gitattributes`:

```
/openspec export-ignore
/examples export-ignore
/tests/e2e export-ignore
/.cspell-project-words.txt export-ignore
```

- `openspec/` is process history. It stays in the repository for maintainers
  (decision 22) and never reaches a site.
- `tests/e2e/` needs its own `npm ci`, a browser and a seeded site. Nobody runs
  it from a release. `tests/src` and `tests/fixtures` stay, as Drupal modules
  ship their PHPUnit tests.
- `.cspell-project-words.txt` is read by drupal.org's CI from the repository,
  never from a release.
- `examples/` is left out, as PLAN section 5 says. It is a framework app
  for the headless tests and CI, not part of a Drupal site. The one file a
  site needs from it, the helper `examples/headless-next/canvas-head.tsx`,
  is quoted in full in the README between `<!-- canvas-head.tsx -->` markers,
  and the README says a release leaves `examples/` out and that the helper's
  link and pinned versions are in the module's Git repository.
  mark-the-headless-contract already builds on this (its design: "the
  schema reaches integrators who install from drupal.org, while the example
  does not").
- **`extension/src`, `extension/package.json` and `extension/package-lock.json`
  stay in.** They are the source of the built dialog, which the GPL asks to
  ship with it, and what a site needs to rebuild it.

### D2. The images go to pr-screenshots at the same paths

The 101 images move to the `pr-screenshots` branch of the development mirror
under the same paths (`openspec/changes/…`), next to that branch's per-change
screenshot folders. The same path on both branches makes each one easy to find
again, and leaves nothing to look up. drupal.org's repository gets no copy:
the images are review material for the stack, and 18 MB of them would only
grow every clone of the project. decisions.md records that they live on the
mirror only.

- The gate makes the commit in a second worktree in the scratchpad, so this
  worktree and site-4 stay as they are, and with plain git commands only (the
  brief allows no environment prefix, pipe or compound git, which rules out a
  temporary `GIT_INDEX_FILE`). The blobs are already in the object store:
  1. `git worktree add -b pr-screenshots <scratch>/shots origin/pr-screenshots`;
  2. `git -C <scratch>/shots checkout <this branch> -- ':(glob)openspec/**/*.png' ':(glob)openspec/**/*.jpg'`,
     which stages the 101 images from this branch's commit (it has no `jpeg`,
     `gif`, `webp` or `avif`);
  3. `git -C <scratch>/shots commit -m "…"`;
  4. `git worktree remove <scratch>/shots`.

  Task 1.3 rehearses the four commands on a throwaway branch before any edit.
  If the harness refuses any of them, the gate writes them into its handoff
  and the human or Ship runs them. Ship pushes `pr-screenshots` to the mirror
  before the stack.
- The four Markdown image links
  (`2026-11-17-extend-structured-data-by-id/reference/reference.md`, the
  `](img/….png)` lines) become plain code-span paths. A dead relative link
  helps no one.
- The images sit in six folders of five changes. Each of the five changes
  gets one line, in the document that names them (its
  `reference/reference.md`, or `tasks.md` where there is none): "The images
  are on the `pr-screenshots` branch of the development mirror, at the same
  paths." add-advanced-meta-tags gets one line that covers both its `mockups`
  and `screenshots` folders. Prose that names a file stays as it is. The line
  names no code host, so the module's text depends on no one host's address.
- With no history rewrite, every image is also still in the commits before
  this one.

After the move, `openspec/` is about 4.2 MB (4,159,391 bytes of text; the
largest file is `make-value-sources-clear/reference/prototype.html`, 463 KB).

### D3. One script checks the package; CI runs it as repo-hygiene

`scripts/check-package.sh [--release] [commit]` (POSIX sh, default `HEAD`)
checks one commit, so it gives the same answer locally and in CI:

1. no image (`png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`) under `openspec/` in
   `git ls-tree -r <commit>`;
2. no blob over 1,048,576 bytes in `git ls-tree -r -l <commit>` outside
   `extension/dist/`, which a release commit tracks. The 9 MB limit of item 5
   bounds it: the extension's gzip budget limits only `main.js`, the chunks
   it imports and the composer chunk, not `main.css` (785 KB on disk) or the
   notices file;
3. `git archive <commit> | tar -t` lists nothing under `openspec/`,
   `examples/` or `tests/e2e/` and no `.cspell-project-words.txt`, and does
   list `extension/src/index.html`, `extension/package.json` and
   `extension/package-lock.json`;
4. the build. A branch commit, the default, must track nothing under
   `extension/dist/`: `.gitignore` stops a plain `git add`, not `git add -f`.
   With `--release`, as the release job runs it, the commit must list
   `extension/dist/index.html`, `main.js`, `main.css` and
   `THIRD-PARTY-NOTICES.txt`. A release commit that tracks no build at all
   never reaches the check: with nothing staged, the job's `git commit` fails
   first;
5. the archive's byte count, plus a tar of `extension/dist` when the commit
   does not track it and it exists on disk, is at most 9,437,184 (9 MB).
   Measured on 2026-12-13, with the build and without `openspec/`,
   `tests/e2e/` and the spell list: 8,663,040 bytes, which leaves 774,144
   bytes. The notices file takes about 70 KB of that, and the sibling alpha1
   changes some more. Raising the limit is a decision recorded in the change
   that needs it, not a quiet edit to the script.

Each failure prints the paths it found and exits 1. On success it prints one
line: the file count, the bytes with the build, and the limit. `git ls-tree`
reports blob sizes, so no `stat` flags differ between GNU and BSD.

The `repo-hygiene` CI job (`stage: validate`) runs
`git config --global --add safe.directory $CI_PROJECT_DIR`, as
`registry-strings` does, and then the script, with `needs: [frontend]`, so that
the size includes a fresh build. The release job runs it again, with
`--release`, on the commit that holds the build (D4).

`tests/src/Unit/CheckPackageTest.php` runs the script on throwaway
repositories, one per case: a passing branch commit, a left-out path and the
missing helper, an image and a 2 MB fixture, a forced build on a branch, a
partial and a whole release build, and the size with a build on disk. It
also parses `.gitlab-ci.yml`: every job's stage is the template's, the
release job's one rule matches `v1.0.0-alpha1` and not `1.0.0-alpha1`, and
both jobs run the script. It is a unit test, so the template's PHPUnit jobs
run it; it needs only `git` and `sh`, which their image has.

### D4. The build is made when a version tag is pushed

- `.gitignore`: `extension/dist/` replaces `extension/dist/*.map`.
  `git rm -r --cached extension/dist` untracks the four built files and leaves
  them on disk.
- The `release` job is modelled on Canvas's (`canvas/.gitlab-ci.yml`,
  `release:`), with these differences:
  - **Its stage is `test`.** Canvas's job uses `stage: publish`, which Canvas
    declares in its own `stages:`. This repository includes only the drupal.org
    template, which defines `build`, `validate` and `test`. An undefined stage
    is a configuration error that breaks every pipeline, merge requests
    included. With `needs: []` the stage decides nothing about ordering, so no
    `stages:` override is needed.
  - **It extends `.custom-job` for the image and replaces the rules.** Canvas's
    job inherits Canvas's own `default:` image. Here `.custom-job` gives the
    template's PHP image, which has Node, npm and git. The job's own `rules:`,
    only `if: '$CI_COMMIT_TAG =~ /^v\d+\.\d+\.\d+(-(alpha|beta|rc)\d+)?$/'`,
    replace `.custom-job`'s merge-request and default-branch rules, as GitLab
    replaces arrays on `extends`. The tag it pushes has no `v`, so it starts
    no second release.
  - It runs for `v` tags with or without a pre-release suffix. Canvas's
    pattern has no suffix, so it would never run for `v1.0.0-alpha1`.
  - It runs `npm ci && npm run verify`, not just the build, so a release has
    passed the type check, the unit tests, the budget and the notices.
  - It uses `git tag "$VERSION"`, not `git tag -f`. A drupal.org release tag
    never moves. If a run fails after pushing, the fix is a new tag.
- Its steps, with `VERSION` the tag without its `v`: stop with a clear message
  when `GITLAB_CI_RELEASE_TOKEN` is empty, build, set the CI user,
  `git add -f extension/dist`, commit "Add the built SEO dialog for
  $VERSION", run `scripts/check-package.sh --release`, set the remote with the
  token, tag `$VERSION` and push only that tag. The commit is on no branch, so
  `extension/dist` stays untracked on `1.x`.
- **The build never holds the token.** `npm ci` and the build run code from
  every package in the dialog's dependency tree, and this is the one job that
  can push to the drupal.org project. So the build runs in parentheses with
  the variable unset, `npm ci --ignore-scripts` skips every install script
  (esbuild finds its binary in the platform package npm installs beside it,
  so it needs none; rehearsed on 2026-12-15 with a clean install and
  `npm run verify`), and the token reaches `.git/config` only after the build,
  just before the tag. `CheckPackageTest` asserts the order.
- The token is a masked, protected variable, and GitLab passes a protected
  variable only to protected branches and tags. So `v*` must be a protected
  tag pattern. Without it the variable is empty, and the job's first line
  says so, rather than building for minutes and failing at the push with an
  authentication error.
- `needs: []` and `interruptible: false`, as in Canvas.

### D5. The dialog's page is a template in src/, built into dist/

`extension/index.html` moves to `extension/src/index.html` (`git mv`). Its
asset addresses become `main.css?v=` and `main.js?v=`, relative to `dist/`.
`versionAssets(dist, template)` in `extension/scripts/version-assets.ts`,
imported by `tsup.config.ts` beside `notices()`, reads the template and writes
`dist/index.html` with each file's hash. It fails the build when `main.css` or
`main.js` is left without its hash, as a template whose addresses no longer
read `"main.js?v="` would leave it: the page's own hash would then stop
following the build, and editors would keep a cached dialog. Its own vitest
(`scripts/version-assets.test.ts`, in a temporary folder) proves both: two
8-hex hashes from a good template, and the error for `main.js` in single
quotes or without `?v=`. It already runs after the build has
written the files, so `clean: true` stays. `check-patterns.mjs` reads `src/index.html`, and its
walker skips `.html` files, so the template gets the HTML check only and not
the rules written for code. The walker keeps `styles.css`, which the code
rules cover today.
`canvas_metatag.canvas_extension.yml` points at `extension/dist/index.html`.
`canvasExtensionInfoAlter()` hashes that file, so the address's version still
changes with every build (seo-dialog "Editors always get the current build").

The tracked tree then holds no generated file of the dialog. The address
changes from `extension/index.html` to `extension/dist/index.html`. No release
exists, so no stored address or link needs an update.

### D6. Without the build, the dialog is not offered and the status report says why

When `extension/dist/index.html` is missing:

- `canvasExtensionInfoAlter()` removes `canvas_metatag` from the definitions.
  Canvas never opens a frame on a missing page. Page data already falls back to
  Canvas's own inputs (CanvasMetatagHooks.php:341-346, page-seo "Page data
  points to the SEO dialog").
- `runtimeRequirements()` adds `canvas_metatag_dialog`: title "SEO dialog",
  value "Not built", severity Error, description "This copy of the module has
  no built SEO dialog, or it was built after the caches were last cleared, so
  Canvas does not offer it. Install a tagged release
  (not a -dev release) of the module, or run npm ci and npm run build in its
  extension folder, then clear the caches." `npm ci` and `npm run build` are
  passed as the placeholders `@install` and `@build`, so translators leave the
  commands alone.
- With the file present, there is no row, as for the module's other rows.
- drupal.org packages a `-dev` release from the branch tip, which tracks no
  build, so `composer require drupal/canvas_metatag:1.x-dev` gives a site this
  row. The words "tagged" and "not a -dev release" say so, and the README's
  Requirements section says it once more.

Error, not warning: the module's editing surface is missing, and the row
appears only on a copy from git that was never built, or built since the
caches were last cleared. The extension list is cached, so the row shows
while the file is missing **or** Canvas does not list `canvas_metatag`: only
this module's alter removes it. Someone who runs the build then still sees the
row, whose words say to clear the caches, until Canvas offers the dialog. Its
description therefore reads "…has no built SEO dialog, or it was built after
the caches were last cleared, so Canvas does not offer it. …". One private
method, `dialog(): ?string`, returns the file's path or NULL, and both hooks
use it.

### D7. Tests point the module at a stand-in file through a container parameter

The kernel tests must see both states without touching the real build. On
site-4 the worktree is the live site, and in CI it is the only copy. So:

```yaml
# canvas_metatag.services.yml
parameters:
  # The built dialog's page, relative to the module. Tests point it elsewhere.
  canvas_metatag.dialog: extension/dist/index.html
```

`CanvasMetatagHooks` takes it as
`#[Autowire(param: 'canvas_metatag.dialog')] private readonly string $dialogPath`
(not `$dialog`, which would share its name with the method `dialog()`).

- `DialogBuildTest` (new kernel class, without the canvas_headless guard that
  skips StatusReportTest) overrides the parameter in `register()`, choosing
  the path from `$this->name()`: `testUnbuilt` gets a missing file, every
  other method `extension/src/index.html`, a file every checkout has. Each
  test method boots a kernel of its own, so each gets its own container and
  an empty extension discovery cache, with no rebuild or cache clear in the
  test. Pointed at the template, the extension is listed with an address
  ending `extension/dist/index.html?v=` and the 8 hex digits of that file's
  hash, and there is no row. Pointed at the missing file,
  `getDefinition('canvas_metatag', FALSE)` is NULL and the row is exactly as
  in D6.
- `PageDataFormTest` points the parameter at `extension/src/index.html`, so it
  passes on an unbuilt checkout, and its address assertion (:87) becomes
  `#/extension/dist/index\.html\?v=[0-9a-f]{8}$#`.
- PHPUnit then needs no build anywhere. The MR's PHPUnit jobs prove it, since
  CI has no build. Task 3.5 checks it locally on the classes that read the
  extension or the status report.
- The hooks class's constructor gains an argument, and site-4's compiled
  container predates it, so site-4 fails until one cache rebuild. Task 3.2
  ends with that rebuild, which also picks up the extension's new address.

A container parameter is nothing a site builder sees or configures, unlike a
`settings.php` key. Renaming files under a live module is not an option.

### D8. CI tests a fresh build of the same commit

- `frontend` keeps `npm ci && npm run verify` and saves `extension/dist/` as an
  artifact for one day.
- `playwright` needs `composer` and `frontend`. `repo-hygiene` needs
  `frontend`. The template restores the artifact into `$CI_PROJECT_DIR`, which
  the template links into the site's modules folder.
- Every job this change adds or keeps uses a stage the template defines:
  `frontend` and `repo-hygiene` `validate`, `release` `test`.
- `build-assets` is deleted: nothing is committed to compare against. The
  `frontend` build is the same build.
- The template's PHPUnit jobs are unchanged (D7). `_CSPELL_IGNORE_PATHS` keeps
  `extension/dist/*` for tag pipelines, where the build is tracked. phpcs
  needs no such exclusion: the repository has no `phpcs.xml.dist`, so the
  template's own applies, and its extensions (`engine`, `inc`, `info`,
  `install`, `module`, `php`, `profile`, `test`, `theme`, `yml`, checked on
  2026-12-15) take in no file of the build (`html`, `js`, `css`, `txt`).

### D9. The notices come from the build's own metafile

The build already knows every input it bundled. tsup's `metafile: true` writes
`dist/metafile-esm.json`. `extension/scripts/notices.ts` exports
`notices(dist)`, and `onSuccess` calls it after `versionAssets()`. It is
TypeScript, not `.mjs`, because `tsup.config.ts` is type-checked under a
strict tsconfig without `allowJs`: importing an `.mjs` fails
`npm run type-check` with TS7016. `extension/tsconfig.json` adds `scripts` to
its `include`; tsup bundles the config's TS imports, and vitest's default
include finds `scripts/notices.test.ts`.

- Every output's inputs under `node_modules/` are grouped by package folder
  (the path up to and including the name after the last `node_modules/`,
  scoped names kept whole), so two copies of one package at different
  versions are two entries. The package is read from that folder's
  `package.json`: name, version and licence.
- Its licence text is the first file (never a folder, such as a `licenses/`
  some packages ship) in the package folder named `LICENSE*`, `LICENCE*` or
  `COPYING*`, in any case, copied as it is.
- A package with no such file gets the standard text of its licence, with
  `Copyright (c)` and the `author` from its `package.json` (`author.name` when
  `author` is an object). The script keeps one
  standard text, MIT's, which `react-remove-scroll-bar` needs today. Any other
  licence without a file fails the build.
- `dist/THIRD-PARTY-NOTICES.txt` opens with two lines: what the file is, and
  "The dialog's source is in extension/src; npm ci && npm run build in
  extension/ rebuilds it." `check-patterns.mjs` then checks that it names the
  packages of project-health "The notices of today's dialog" with their
  licences. Then, sorted by name and version, one entry per package folder:
  `name version, licence, in main.js, main.css`, its text, and a separator.
- Every output gets a banner from tsup's `banner` option, for `js` and `css`:
  `/*! canvas_metatag SEO dialog. Bundled packages and their licences:
  THIRD-PARTY-NOTICES.txt */`. In JS it comes before the existing `process`
  shim. esbuild puts the banner on every output file, chunks included.
  `notices()` checks that every `.js` and `.css` output starts with it, so the
  claim is tested, not assumed.
- `notices()` deletes the metafile once read, so it never ships. With no
  metafile at all, as after a tsup upgrade or a config change that stops
  writing it, it throws: a notices file with only its header would otherwise
  ship the bundle without its licences.
- Any failure throws, and `onSuccess` fails the build with the package's name
  and the reason.

This is about 70 lines and has no dependency. esbuild's `legalComments` only
moves comments packages already carry, and Radix Themes and Lexical carry
none. A licence plugin would add a dependency to do the same job.

### D10. Only licences a GPL-2.0-or-later module can bundle

The allowlist is `MIT`, `ISC`, `0BSD`, `BSD-2-Clause` and `BSD-3-Clause`. It is
the permissive set that is compatible with GPL-2.0-or-later, which is the
module's licence (composer.json). Apache-2.0 is left out: it is compatible
with GPLv3 only, and it adds NOTICE duties. A dependency under another licence
needs a decision in the change that brings it, which adds it to the list on
purpose. `package.json` `license` strings are compared exactly. A legacy
`licenses` array or an SPDX expression fails, so that it gets read by a human.

### D11. The fonts stay; drupal.org is asked, in a draft

The fonts are OFL 1.1, with each family's licence beside its files
(`fonts/*-OFL.txt`). Core's Olivero theme also ships an OFL font, Metropolis.
`fonts/build.sh` already keeps the licence texts as they are.
`upstream/drupalorg-ofl-fonts.md` asks the Licensing Working Group to confirm
this, in case a reviewer raises it. It is a draft that no agent posts. The
README's Licences section names the fonts' licence and where its texts are.

### D12. Where the rules live in the specs

project-health is the process capability (PLAN.md section 5: "Process rules go
in one capability, project-health"). On main, this change creates it, with
its Purpose; squash-pre-release-updates adds "Updates start at the first
release" to it. This change adds eight requirements, with different names, so
the two ADDED deltas merge at archive in either order. The dialog's own behaviour stays in seo-dialog: the built page's
new path, and what a copy without the build does.

## Where the plan differs from the code

- **`.cspell-project-words.txt` is tracked.** The finding's verifier note says
  it is gitignored. It is not: `git ls-files` lists it and `git check-ignore`
  matches nothing. Export-ignoring it, as the plan says, is right.
- **101 images, not 94**: 94 PNG and 7 JPG, 18.2 MB.
- **63 bundled packages, not the 8 the plan names.** The acceptance becomes
  "every package the metafile lists", and the plan's eight (react, react-dom,
  scheduler, classnames, @radix-ui/themes, lexical, @lexical/*, jsonc-parser)
  are among them. `tslib` is 0BSD, so the allowlist is not MIT alone.
- **The plan's `StatusReportTest::testUnbuiltDialog` would be skipped**
  wherever canvas_headless is missing, because `setUp()` skips the whole class
  (StatusReportTest.php:38-45). The test is its own class, `DialogBuildTest`
  (D7).
- **PHPUnit would have needed the build.** The plan gives the build artifact to
  Playwright only, but `PageDataFormTest` needs the extension listed. The
  container parameter keeps PHPUnit independent of the build (D7).
- **Today's code already half-handles a missing file.** `hash_file()` warns and
  the address loses its version (CanvasMetatagHooks.php:582-587), and Page
  data already handles a missing extension (:341-346). D6 adds only the
  removal and the row.
- **Canvas's release pattern would not run for an alpha tag, and its
  `publish` stage does not exist here** (D4).
- **The notices script is TypeScript**, not the plan's `.mjs` (D9).
- **Files the plan does not list:** `canvas_metatag.services.yml`,
  `extension/tsconfig.json`,
  `scripts/check-package.sh`, `tests/src/Kernel/DialogBuildTest.php`,
  `tests/src/Kernel/PageDataFormTest.php`, `tests/e2e/host-contract.spec.ts`
  (:148), ARCHITECTURE.md, `openspec/decisions.md` and the five pointer lines.
- The budget line is `check-patterns.mjs:76`, as the plan says. The finding's
  verifier gives :78.

## Considered and rejected

- **Keep committing dist, marked `linguist-generated` with `merge=ours`.**
  Every build would still add 1.8 MB to history, and `merge=ours` needs a
  driver set up in each clone. Owner decision 7.
- **Move `openspec/` to its own repository.** Owner decision 22.
- **Delete the images and rely on history.** The owner chose the branch.
  History keeps a copy anyway.
- **Absolute links to the images on the code host.** That ties the module's
  docs to one fork's address. A path plus the branch name is enough.
- **esbuild `legalComments: 'linked'`, or a licence plugin** (D9).
- **A `settings.php` key for the dialog's path, or renaming the real build in
  a test** (D7).
- **A warning instead of an error for the missing build** (D6).
- **Hiding the extension from the browser when its files fail to load.** Canvas
  would still list it and open the frame.
- **`git tag -f` in the release job** (D4).
- **Canvas's `stage: publish`, or a `stages:` override that adds it** (D4).
  `test` works with `needs: []` and repeats nothing of the template.
- **A temporary index and 101 `update-index --cacheinfo` calls for the
  `pr-screenshots` commit** (D2). Every call needs a `GIT_INDEX_FILE` prefix,
  which the brief's git rule does not allow.
- **Shipping `examples/`** so the README's relative link to the helper
  works in an installed copy. That departs from PLAN section 5's acceptance,
  which the owner approved, and the README already quotes the whole file
  (D1).
- **Generating `src/RegistryStrings.php` at release.** Translation extraction
  reads it from the release, it changes only with the data files, and its CI
  diff job stays. Out of scope.
- **Importing only the Radix CSS in use.** It saves bytes but changes nothing
  about licences or packaging. keep-hand-added-json-ld-literal-and-apart adds a
  CSS budget line first.

## Risks

- **drupal.org's packager may ignore export-ignore.** Moving the images is most
  of the saving either way. The owner checks the first tarball (task 7.5). If
  it ignores the attributes, a later change moves `openspec/` out.
- **Tag pipelines start (closed).** The template's
  `include.drupalci.workflows.yml` has
  `if: $CI_COMMIT_TAG && $CI_PROJECT_ROOT_NAMESPACE == "project"`, so a tag
  pushed to the drupal.org project starts a pipeline. No workflow rule is
  added.
- **The release job needs the owner's token** (`GITLAB_CI_RELEASE_TOKEN`, api
  scope, as Canvas's).
- **Every checkout after this commit needs a build**, development sites
  included. The status row says so on a site, and the README says so to a
  developer. The rule "run `npm ci && npm run build` in `extension/` before
  any browser check" (PLAN.md section 5) covers automated checkouts.
- **The `pr-screenshots` commit must be pushed to the mirror before the stack
  merges.** History keeps the images if it is not, but the pointer lines would
  then point at nothing. Someone working only from drupal.org finds the images
  in the history before this commit, not on a branch.

## Review decisions

From the review of 2026-12-13. Applied: the release job's stage and image
(D4), the notices script in TypeScript (D9), PageDataFormTest's address
assertion and a grep that finds escaped paths (tasks 3.3, 6.2), the built
files required in a release commit (D3), the `-dev` release wording (D6), the
images kept on the mirror only (D2), a `pr-screenshots` commit made with plain
git and rehearsed in task 1 (D2), `$this->name()` for DialogBuildTest's cases
(D7), a narrower task 3.5, "five changes, six folders", RFC wording in
project-health, grouping notices by package folder and reading `author.name`,
the `safe.directory` line, the closed tag-pipeline risk, and the measured
headroom (D3). Found while applying them: site-4 needs one cache rebuild
right after the hooks' constructor changes (D7, task 3.2). Partly applied or
rejected:

- **"Skip non-TS files in the pattern walker (`/\.tsx?$/`)."** Partly. The
  walker skips `.html` instead. `src/styles.css` is walked today and the code
  rules cover it (the forced light theme); a TS-only filter would silently
  stop checking it.
- **"Name the mirror's code host in the pointer line."** Rejected in that form.
  Nothing committed names a commercial host (the brief's publishing rule), so
  the line says "the development mirror", and decisions.md records that the
  images are kept there only.
- **"`git read-tree --index-output` plus one `update-index --index-info`."**
  Rejected for a second worktree and a pathspec checkout (D2).
  `update-index` still needs `GIT_INDEX_FILE` to work on a temporary index,
  and `--index-info` reads standard input, which the brief's one-plain-command
  rule makes awkward. The worktree route uses four plain git commands.
- **"Drop task 3.5 and point to the MR's PHPUnit jobs."** Not taken alone.
  The MR's jobs are named as the full proof (D7), and 3.5 stays, narrowed to
  the seven classes that read the extension or the status report, with the
  site's parameter checked before and after.

From the review of the build, 2026-12-15 (round 1). Applied: the build fails
when the template's addresses stop being versioned (D5, seo-dialog); the
script gains `--release`, so a branch commit
that tracks the build fails (D3, project-health); `CheckPackageTest` covers
every scenario of the script and the CI jobs' stages and release rule (D3);
`notices()` throws without a metafile (D9); the release job stops early
without its token and says why `v*` tags must be protected (D4); the README
says the tests quote a few schema.org definitions under CC BY-SA 3.0, and
project-health follows it; the hooks' property is `$dialogPath` (D7). Not
changed:

- **"Rewrite the vocabulary fixture's definitions in our own words."** Not
  taken. `VocabularyTest` asserts the first-sentence cut on those texts and
  quotes more inline, so a rewrite touches both files and proves nothing new.
  The README now says what the tests quote and under which licence.
- **examples/ ships, against PLAN section 5's acceptance** ("no examples/"
  in the archive, `/examples` in `.gitattributes`). Kept then, and reverted
  after the first gate (see the repair below).

From the review of the build, 2026-12-15 (round 2). Applied: the release job
builds without the token and without install scripts, and sets the remote
only before the tag (D4); `versionAssets()` moved to `extension/scripts/` with
its own vitest (D5); the status row also shows while Canvas does not list the
extension, and says the build may postdate the last cache clear (D6); the
notices take a licence file, never a folder, and their second line names the
dialog (D9); `check-patterns.mjs` checks the notices name the dialog's main
packages; `CheckPackageTest` asserts that the tag is never forced, the build
order, that `playwright` needs `frontend` and that no `build-assets` job
exists; `PageDataFormTest` reaches Page data without the extension through a
missing build, not a test hook; D3 says the 9 MB limit bounds
`extension/dist`; D8 records why phpcs needs no exclusion. Not changed:

- **Owner sign-off on shipping `examples/`.** Not something an agent can
  give; see the repair below.
- **The site-4 checks (tasks 8.8, 9.8).** The database container was still
  stopped in round 2, so no curl, Drush or browser check of site-4 was made.

Repair after the first gate, 2026-12-15. The gate stopped because shipping
`examples/` waited on an owner sign-off no agent can give. The owner
approved PLAN section 5, whose acceptance leaves `examples/` out, and decided
that every decision not overridden follows the plan, so the change now does:
`/examples export-ignore`, the package check names anything under
`examples/` in the archive and no longer requires the helper, and the README
says a release leaves `examples/` out and quotes the helper in full. Tasks
8.7 and 9.6 no longer wait on the owner.
