# Releasing

The checklist for whoever tags a release, in order.

1. Every CI job is green on the commit to tag, the Canvas floor and
   1.x-dev jobs included once they exist. `build-assets` passing means the
   committed build of the dialog in `extension/dist/` is current.
2. `openspec validate --all --strict` passes. Then read `openspec list`:
   every change still open is one you choose to leave for a later release.
3. In [CHANGELOG.md](CHANGELOG.md), rename "Unreleased" to the version and
   the date, as `## 1.0.0-alpha1 (YYYY-MM-DD)`, and commit.
4. Push a tag of the version, such as `1.0.0-alpha1` (`X.Y.Z`, or
   `X.Y.Z-alphaN`, `-betaN` or `-rcN`). A pushed release tag never moves: if
   something is wrong after pushing it, tag a new version.
5. Create the drupal.org release from the tag, with the CHANGELOG entry as
   its notes.
6. Check the release's archive: it holds the built `extension/dist/`.

## Project page summary

> Search, sharing and structured data for Drupal Canvas. It replaces the
> Metatag module on Canvas pages and on content shown through a Canvas
> content template.
