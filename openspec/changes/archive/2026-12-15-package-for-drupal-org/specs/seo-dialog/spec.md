## MODIFIED Requirements

### Requirement: Editors always get the current build

The extension's address MUST carry a version derived from the built
`extension/dist/index.html`, so that a new build is never served from a browser
cache that still holds the old one.

#### Scenario: An updated module

- **WHEN** the module is updated with a new build of the dialog
- **THEN** the extension's address MUST change, and editors MUST get the new build

#### Scenario: A page template the build cannot version

- **WHEN** `extension/src/index.html` no longer loads `"main.css?v="` or `"main.js?v="`, so the build would write either without its hash
- **THEN** the build MUST fail, naming the file it cannot version

## ADDED Requirements

### Requirement: A copy without the built dialog says so

When `extension/dist/index.html` is missing, as in a git checkout that was
never built, Canvas MUST NOT list the SEO extension, and the status report MUST
show "SEO dialog" as an error with the value "Not built". Its description MUST
name both ways to get the build: install a tagged release, not a `-dev`
release, or run `npm ci` and `npm run build` in the module's extension folder
and clear the caches. The row MUST show until Canvas lists the extension, and
MUST NOT show once it does.

#### Scenario: A copy that was never built

- **WHEN** the module is installed from a git checkout or a `-dev` release without running its build, and the caches are rebuilt
- **THEN** the Canvas editor MUST offer no SEO extension, Page data MUST keep Canvas's description and image inputs, and the status report MUST show "SEO dialog" as an error with the value "Not built", whose description says to install a tagged release, not a -dev release, or to run `npm ci` and `npm run build`

#### Scenario: A tagged release

- **WHEN** the module is installed from a tagged release
- **THEN** the status report MUST NOT show "SEO dialog", and the SEO extension MUST open

#### Scenario: Built, before the caches are cleared

- **WHEN** the build is run in the module's extension folder of a copy whose status report showed the row, and the caches are not cleared yet
- **THEN** the row MUST still show, its description saying the dialog may have been built after the caches were last cleared, and saying to clear them

#### Scenario: Built afterwards

- **WHEN** the build is then run in the module's extension folder and the caches are cleared
- **THEN** the row MUST be gone and the Canvas editor MUST offer the SEO extension
