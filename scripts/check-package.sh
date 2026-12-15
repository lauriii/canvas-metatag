#!/bin/sh
# Checks what a release of one commit holds:
# scripts/check-package.sh [--release] [commit]
#
# drupal.org makes a release from `git archive` of its tag, so this checks
# that archive (project-health "A release holds only the module", "The package
# check finds a partial package", "The repository keeps no large files" and
# "The dialog is built for each release, never committed"):
#
# 1. no image under openspec/: screenshots and renders belong on the
#    development mirror's pr-screenshots branch;
# 2. no tracked file over 1 MB outside extension/dist/, which a release
#    commit tracks and check 5 bounds;
# 3. the archive leaves out openspec/, examples/, tests/e2e/ and the spell
#    list (.gitattributes), and holds the dialog's source;
# 4. a branch commit tracks nothing under extension/dist/ (.gitignore does
#    not stop `git add -f`); a release commit (--release, the release job)
#    holds all of the build;
# 5. the archive, with the build on disk when the commit tracks none, is at
#    most 9 MB. Raising the limit is a decision of the change that needs it.
#
# Prints what it finds and exits 1, or prints one line and exits 0. The same
# answer locally and in CI (the repo-hygiene job, and the release job).
# tests/src/Unit/CheckPackageTest.php runs each check on a throwaway repository.
set -eu

release=
[ "${1:-}" != --release ] || { release=1; shift; }
commit=${1:-HEAD}
limit=9437184
cd "$(git rev-parse --show-toplevel)"
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
failed=0
fail() {
  echo "$1" >&2
  failed=1
}

images=$(git ls-tree -r --name-only "$commit" -- openspec | grep -iE '\.(png|jpe?g|gif|webp|avif)$' || true)
[ -z "$images" ] || fail "Images under openspec/ (they belong on the pr-screenshots branch):
$images"

large=$(git ls-tree -r -l "$commit" | awk -F '\t' '{ split($1, f, " +"); if (f[4] > 1048576 && $2 !~ /^extension\/dist\//) print $2 " (" f[4] " bytes)" }')
[ -z "$large" ] || fail "Files over 1 MB (1,048,576 bytes):
$large"

git archive --format=tar "$commit" > "$archive"
listed=$(tar -tf "$archive")
left=$(printf '%s\n' "$listed" | grep -E '^(openspec/|examples/|tests/e2e/|\.cspell-project-words\.txt$)' || true)
[ -z "$left" ] || fail "In the archive, but left out of a release (.gitattributes):
$left"

required="extension/src/index.html extension/package.json extension/package-lock.json"
built=$(git ls-tree -r --name-only "$commit" -- extension/dist)
if [ -n "$release" ]; then
  required="$required extension/dist/index.html extension/dist/main.js extension/dist/main.css extension/dist/THIRD-PARTY-NOTICES.txt"
elif [ -n "$built" ]; then
  fail "Tracked under extension/dist/, which only a release commit holds (git rm -r --cached extension/dist):
$built"
fi
for file in $required; do
  # Not grep -q: it closes the pipe early, and printf then prints 'Broken pipe' to stderr.
  printf '%s\n' "$listed" | grep -xF "$file" > /dev/null || fail "Missing from the archive: $file"
done

files=$(printf '%s\n' "$listed" | grep -cv '/$' || true)
bytes=$(($(wc -c < "$archive")))
if [ -z "$built" ] && [ -d extension/dist ]; then
  files=$((files + $(find extension/dist -type f | wc -l)))
  bytes=$((bytes + $(tar -cf - extension/dist | wc -c)))
fi
[ "$bytes" -le "$limit" ] || fail "The archive with the build is $bytes bytes, over the limit of $limit."

[ "$failed" -eq 0 ] || exit 1
echo "check-package: $commit holds $files files, $bytes bytes with the build (limit $limit)."
