# Proposal

## Why

The first drupal.org release would ship the repository as it is: no
`.gitattributes` exists, so nothing is left out of the archive. Measured on
this branch on 2026-12-13:

- **The process documents outweigh the module.** 441 of the 793 tracked files
  are under `openspec/`, 22.4 MB in all. 18.2 MB of that is 101 images (94 PNG,
  7 JPG) in six folders, one of them 7.3 MB
  (`openspec/changes/make-value-sources-clear/reference/renders/render-full.png`).
  Everything that is not under `openspec/` comes to 8.3 MB, the build included.
  `git archive HEAD` today is a 20.7 MB tar.gz.
- **The built dialog drops licence notices.** `extension/dist` bundles 63 npm
  packages (62 MIT, `tslib` 0BSD). esbuild keeps only the legal comments it
  finds, so the tail of `dist/main.js` names scheduler, react-dom and
  classnames, and the bundled chunk with React carries React's notice.
  `dist/main.css` is all of Radix Themes, and the Composer chunk holds Lexical;
  neither has a single licence line. No notices file exists anywhere. The MIT
  licence asks for its notice to go with every substantial copy.
- **The committed build conflicts on every stacked branch.** `extension/dist`
  (1.8 MB) and the `?v=` hashes in `extension/index.html` are committed and
  guarded by the `build-assets` CI job. 19 of the branch's 23 commits touch
  `extension/dist`, so each rebase of the PR-per-spec stack conflicts on
  generated files.

Findings `repo-packaging` (medium, partly confirmed),
`bundle-missing-mit-notices` (low) and the generated-files half of
`build-ratchet-and-generated-files` (low). REPORT top-10 item 8. A 1.0
blocker: no release is tagged before this lands.

The owner settled the open questions on 2026-12-13 (PLAN.md section 2, owner
block): decision 7, build `extension/dist` at tag time and gitignore it, as
Canvas does; decision 22, keep the OpenSpec text in the repository but out of
the release, move its images to the `pr-screenshots` branch, keep the OFL fonts
bundled, and rewrite no history.

## What changes

- **The release leaves out what is not the module.** `.gitattributes` marks
  `/openspec`, `/examples`, `/tests/e2e` and `/.cspell-project-words.txt`
  export-ignore, as the plan says. The README quotes the one example file a
  site needs, the headless helper, in full (design D1).
- **The OpenSpec images move out.** The 101 images go to the `pr-screenshots`
  branch of the development mirror, at the same paths; drupal.org's
  repository gets no copy. The four Markdown links to them become plain
  paths, and each of the five changes that held images (six folders) says
  where they are. `openspec/` drops to about 4.2 MB.
- **A check keeps it that way.** `scripts/check-package.sh` fails on an image
  under `openspec/`, on a tracked file over 1 MB outside the build, on a
  left-out path in the archive or a missing required one, on a build tracked on a branch or a partial one in
  a release commit, or on an archive over 9 MB with the build. The new
  `repo-hygiene` CI job runs it, and a unit test runs each of its checks.
- **The dialog is built for a release, never committed.** `extension/dist` is
  gitignored and untracked. `extension/index.html` moves to
  `extension/src/index.html`, and the build writes `extension/dist/index.html`
  from it with the `?v=` hashes. The extension's address becomes
  `extension/dist/index.html`. A `release` CI job, modelled on Canvas's but in
  a stage the drupal.org template defines, builds the dialog when a
  `v1.0.0-alpha1`-style tag is pushed, commits the build on top and pushes the
  `1.0.0-alpha1` tag that drupal.org releases from.
- **A copy without the build says so.** When `extension/dist/index.html` is
  missing, Canvas is not offered a dialog that would not load, and the status
  report shows an error row, "SEO dialog: Not built", that says how to get it:
  a tagged release (a `-dev` release has no build), or `npm ci` and
  `npm run build`. The README's Requirements say the same.
- **CI tests a fresh build.** The `frontend` job keeps `npm run verify`, which
  builds, and hands `extension/dist` to Playwright as an artifact.
  `build-assets` and its diff go. PHPUnit no longer needs a build.
- **Every bundled licence ships.** `extension/scripts/notices.ts` reads the
  build's esbuild metafile and writes `extension/dist/THIRD-PARTY-NOTICES.txt`:
  each bundled package with its version, licence, the files it is in and its
  licence text. A licence outside MIT, ISC, 0BSD, BSD-2-Clause and
  BSD-3-Clause fails the build. Every built JS and CSS file starts with a
  comment that points to the notices.
- **The README has a Licences section** (the module, the dialog's packages and
  its source, the OFL fonts, the schema.org vocabulary the site downloads), and
  its Development section says the build is not committed.
- **A drupal.org question, drafted.** `upstream/drupalorg-ofl-fonts.md` asks the
  Licensing Working Group to confirm that the bundled OFL fonts are fine, as
  core's Olivero theme ships one. Draft — not posted.

## Capabilities

- **project-health** (new on main with this change, which gives it its
  Purpose; squash-pre-release-updates adds its own requirement to the same
  capability, under a different name): ADDED "A
  release holds only the module", "The package check finds a partial
  package", "The repository keeps no large files", "The dialog is built for
  each release, never committed", "The release build never holds the
  release token", "CI jobs use the template's stages",
  "Bundled code carries its licences" and "The README states every
  licence".
- **seo-dialog**: MODIFIED "Editors always get the current build" (the built
  file's new path); ADDED "A copy without the built dialog says so".

## Impact

- New: `.gitattributes`, `scripts/check-package.sh`,
  `extension/scripts/notices.ts` and `version-assets.ts` with their tests,
  `extension/src/index.html` (moved), `tests/src/Kernel/DialogBuildTest.php`,
  `tests/src/Unit/CheckPackageTest.php`.
- Changed: `.gitignore`, `.gitlab-ci.yml` (`frontend` artifact, `build-assets`
  removed, `repo-hygiene` and `release` added, `playwright` needs the build),
  `extension/tsup.config.ts`, `extension/tsconfig.json` (`scripts` included),
  `extension/check-patterns.mjs`,
  `canvas_metatag.canvas_extension.yml`, `canvas_metatag.services.yml` (one
  parameter), `src/Hook/CanvasMetatagHooks.php` (the extension alter and one
  status row), `tests/src/Kernel/PageDataFormTest.php`,
  `tests/e2e/host-contract.spec.ts`, README.md, ARCHITECTURE.md,
  `openspec/decisions.md`, and a pointer line in each of the five changes
  that held images.
- Removed from the index: `extension/dist/*` (4 files) and the 101 images under
  `openspec/`.
- Page heads, stored data and the dialog's behaviour do not change.
- **Developers** run `npm ci && npm run build` in `extension/`
  after checking out any commit from this one on. A site whose checkout lacks
  the build shows the status row instead of a broken dialog.
- **The owner** creates the `GITLAB_CI_RELEASE_TOKEN` CI variable and makes
  `v*` a protected tag pattern before the first tag, pushes the `pr-screenshots` commit to the development mirror with
  the stack, posts the fonts
  question if they want to, and checks the first drupal.org tarball.

## Out of scope

- Rewriting history. Clones keep the images in old commits.
- Moving `openspec/` to another repository.
- Downloading fonts at install, or any change to the fonts.
- The bundle budget file and a CSS budget: keep-hand-added-json-ld-literal-and-apart
  moves the budget to `extension/budget.json` and adds the CSS line. Importing
  only the Radix CSS in use is not planned before 1.0.
- `src/RegistryStrings.php` stays committed with its CI diff job. Translation
  extraction reads it from the release, and it changes only when the data
  files do.
- RELEASING.md and the README cut: ready-the-first-release writes the release
  checklist and keeps this change's Licences section when it splits the README.
- No README non-goal is reopened.
