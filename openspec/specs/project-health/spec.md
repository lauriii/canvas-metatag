# project-health Specification

## Purpose
How Canvas Metatag is updated, packaged and checked as a project: update
policy, release packaging and supported Canvas versions.

## Requirements

### Requirement: Updates start at the first release

Canvas Metatag and Canvas Metatag AI MUST each list every update they removed
in their `hook_removed_post_updates()`, with `1.0.0-alpha1` as the version
that removed it. A fresh install MUST then have no pending update. Core's
update check reads that list: on a site that never ran a removed update,
the update requirements report an error naming the module and the missing
update. update.php refuses to continue; drush reports the error and asks
whether to continue.

#### Scenario: A fresh install

- **WHEN** Canvas Metatag is installed, with or without Canvas Metatag AI
- **THEN** `drush updatedb:status` MUST report no update of either module, and the removed updates MUST be recorded as run

#### Scenario: A development copy that missed an update

- **WHEN** a site's record of run updates lacks `canvas_metatag_post_update_values_as_parts`
- **THEN** Canvas Metatag's list of removed updates MUST hold `canvas_metatag_post_update_values_as_parts` with 1.0.0-alpha1, so core's update requirements report "Missing updates for: Canvas Metatag" as an error naming that update: update.php refuses to continue, and drush reports it and asks whether to continue

#### Scenario: A site that ran every removed update

- **WHEN** a site that ran all eight removed Canvas Metatag updates gets this code
- **THEN** the removed updates MUST all be recorded as run, so the database update reports no Canvas Metatag update to run and none missing

### Requirement: A release holds only the module

The archive a release is made from (`git archive` of the release tag) MUST NOT
contain `openspec/`, `examples/`, `tests/e2e/` or `.cspell-project-words.txt`.
It MUST contain the built dialog and its source: `extension/dist/`,
`extension/src/`, `extension/package.json` and `extension/package-lock.json`.
With the build, it MUST be at most 9 MB (9,437,184 bytes) uncompressed.

#### Scenario: The files of a release

- **WHEN** the archive of a release tag is listed
- **THEN** it MUST list `extension/dist/index.html` and `extension/src/index.html`, and nothing under `openspec/`, `examples/` or `tests/e2e/`

#### Scenario: A release with the examples

- **WHEN** a commit's `.gitattributes` does not leave `examples/` out of the archive
- **THEN** the package check MUST fail and name `examples/headless-next/canvas-head.tsx`

#### Scenario: The size of a release

- **WHEN** a change makes the archive of a commit, plus its fresh build, larger than 9,437,184 bytes
- **THEN** the package check MUST fail, printing the size and the limit

### Requirement: The package check finds a partial package

The package check MUST fail, naming each missing file, when a commit's archive
lacks `extension/src/index.html`, `extension/package.json` or
`extension/package-lock.json`, or when, run for a release commit, it lacks `index.html`, `main.js`, `main.css`
or `THIRD-PARTY-NOTICES.txt` under `extension/dist/`.

#### Scenario: A release commit with part of the build

- **WHEN** the package check runs for a release on a commit that tracks `extension/dist/index.html` but not `extension/dist/THIRD-PARTY-NOTICES.txt`
- **THEN** it MUST fail and name `extension/dist/THIRD-PARTY-NOTICES.txt`

#### Scenario: A branch commit without the build

- **WHEN** the package check runs on a branch commit that tracks nothing under `extension/dist/`
- **THEN** it MUST NOT ask for the built files

### Requirement: The repository keeps no large files

Images (`png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`) MUST NOT be tracked
under `openspec/`, and a tracked file outside `extension/dist/` MUST NOT be
larger than 1 MB (1,048,576 bytes). The package check MUST fail on either,
naming each file. Screenshots and renders for a change belong on the
`pr-screenshots` branch of the development mirror, never in drupal.org's
repository.

#### Scenario: A screenshot committed with a change

- **WHEN** a commit adds `openspec/changes/some-change/after.png`
- **THEN** the package check MUST fail and name that file

#### Scenario: A large fixture

- **WHEN** a commit adds a 2 MB file under `tests/fixtures/`
- **THEN** the package check MUST fail and name that file with its size

### Requirement: The dialog is built for each release, never committed

`extension/dist/` MUST NOT be tracked on any branch. Pushing a tag
`v<version>`, where the version is `<major>.<minor>.<patch>` with an optional
`-alpha<n>`, `-beta<n>` or `-rc<n>`, MUST type-check, test and build the dialog,
commit the build on top of the tagged commit, pass the package check, and push
the tag `<version>` that drupal.org releases from. That tag MUST NOT be moved
once pushed. CI MUST run the browser tests against a fresh build of the commit
under test.

#### Scenario: Tagging the first alpha

- **WHEN** a maintainer pushes the tag `v1.0.0-alpha1`
- **THEN** CI MUST push the tag `1.0.0-alpha1`, whose tree holds `extension/dist/index.html` and `extension/dist/THIRD-PARTY-NOTICES.txt`, and the `1.x` branch MUST still track no file under `extension/dist/`

#### Scenario: A build forced onto a branch

- **WHEN** a branch commit tracks `extension/dist/index.html`, added with `git add -f` past `.gitignore`
- **THEN** the package check, and so the merge request's pipeline, MUST fail and name that file

#### Scenario: A release tag that already exists

- **WHEN** the release job runs again for a version whose tag was already pushed
- **THEN** it MUST fail and MUST NOT move that tag

#### Scenario: A merge request

- **WHEN** CI runs for a merge request
- **THEN** the browser tests MUST run on the build that the same pipeline's frontend job made, and the pipeline MUST NOT contain a job that compares a build with committed files

### Requirement: The release build never holds the release token

The release job's token can push to the drupal.org project, and installing
and building the dialog runs code from every package it depends on. So the
token MUST NOT reach those commands, install scripts MUST NOT run, and the
token MUST reach the repository's remote only after the build.

#### Scenario: Building with the release token at hand

- **WHEN** the release job installs the dialog's packages and builds it
- **THEN** `GITLAB_CI_RELEASE_TOKEN` MUST be unset for those commands, install scripts MUST NOT run, and the remote MUST get the token only after the build

### Requirement: CI jobs use the template's stages

Every job in `.gitlab-ci.yml` MUST use a stage that the included drupal.org
template defines (`build`, `validate` or `test`), so that no job, the release
job included, turns a pipeline into a configuration error.

#### Scenario: The release job

- **WHEN** `.gitlab-ci.yml` is parsed
- **THEN** the `release` job's stage MUST be `build`, `validate` or `test`, and its rules MUST match only `v` tags

### Requirement: Bundled code carries its licences

Every build of the dialog MUST write `extension/dist/THIRD-PARTY-NOTICES.txt`,
listing every npm package bundled into the built files with its version, its
licence, the built files it is in and its licence text. Every built JavaScript
and CSS file MUST begin with a comment that names `THIRD-PARTY-NOTICES.txt`. A
bundled package whose licence is not MIT, ISC, 0BSD, BSD-2-Clause or
BSD-3-Clause MUST fail the build, naming the package and its licence.

#### Scenario: The notices of today's dialog

- **WHEN** the dialog is built
- **THEN** `THIRD-PARTY-NOTICES.txt` MUST list every package under `node_modules` that the build's metafile names, among them react, react-dom, scheduler, classnames, @radix-ui/themes, lexical, every @lexical package bundled, jsonc-parser, and tslib under 0BSD

#### Scenario: Built files point to the notices

- **WHEN** any built `.js` or `.css` file in `extension/dist/` is opened, the lazily loaded chunks included
- **THEN** it MUST begin with the comment naming `THIRD-PARTY-NOTICES.txt`

#### Scenario: A package without a licence file

- **WHEN** a bundled MIT package ships no licence file
- **THEN** its entry MUST carry the MIT text with "Copyright (c)" and the author its `package.json` names, as a string or as an object's `name`

#### Scenario: Two versions of one package

- **WHEN** the build bundles one package from two folders at two versions
- **THEN** `THIRD-PARTY-NOTICES.txt` MUST list each version as its own entry

#### Scenario: A dependency under another licence

- **WHEN** a bundled package's licence is GPL-3.0-only
- **THEN** the build MUST fail, naming the package and "GPL-3.0-only"

### Requirement: The README states every licence

The README MUST have a Licences section that names the module's licence
(GPL-2.0-or-later), the dialog's notices file and its source in
`extension/src`, the SIL Open Font License of the bundled fonts with its texts
in `fonts/`, and the schema.org vocabulary (CC BY-SA 3.0), which the site
downloads and the module does not ship, with the test files that quote a few
of its definitions under that licence.

#### Scenario: Someone checks what they may redistribute

- **WHEN** a site builder reads the README's Licences section
- **THEN** it MUST name GPL-2.0-or-later, `extension/dist/THIRD-PARTY-NOTICES.txt`, `extension/src`, the SIL Open Font License 1.1 with `fonts/`, the schema.org vocabulary as downloaded and not shipped, and `tests/fixtures/vocabulary/release.jsonld` as quoting it under CC BY-SA 3.0
