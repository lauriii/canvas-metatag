// The sandbox and safety rules of the extension, as a grep. Part of `verify`.
// Test files are not shipped and are skipped; the page template,
// src/index.html, gets only its own check below.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// [pattern, why, files that may contain it]
const RULES = [
  [/onSubmit/, 'the sandbox never fires submit: use onClick and onKeyDown', []],
  [/_blank/, 'links open through host.openExternal', ['host.ts']],
  [/window\.open\b/, 'links open through host.openExternal', []],
  [/\bconfirm\(/, 'confirmations are inline', []],
  [
    /dangerouslySetInnerHTML|innerHTML|outerHTML|document\.write/,
    'text is rendered as React text nodes only',
    [],
  ],
  [/\.parent\b/, 'only host.ts touches the parent window', ['host.ts']],
  [/prefers-color-scheme/, 'the theme is forced to light', []],
  [/DOMParser/, 'pasted markup is read in one place, in an inert document', ['paste.ts']],
];

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : [join(dir, entry.name)],
  );

const found = [];
for (const file of files('src')) {
  if (/\.test\.tsx?$|\.html$/.test(file)) continue;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      for (const [pattern, why, allowed] of RULES) {
        if (pattern.test(line) && !allowed.some((name) => file.endsWith(name)))
          found.push(`${file}:${index + 1}: ${pattern.source} (${why})`);
      }
    });
}
// The page loads nothing from another origin.
readFileSync('src/index.html', 'utf8')
  .split('\n')
  .forEach((line, index) => {
    if (/(?:src|href)\s*=\s*["']?(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(line))
      found.push(`src/index.html:${index + 1}: loads from another origin`);
  });

// The budget of what every opening loads, gzipped: main.js and the chunks it
// imports. 243,711 bytes before compose-values-from-fields; 256,426 after it
// (+5.2 %, within design D10's 15 %: the composing rules in values.ts, words
// in model.ts and checks.ts, and the composer's place in Value.tsx; the
// editor library is its own chunk below), plus 5 KB; 263,165 after
// strengthen-zero-config-defaults (Site › Sharing with its colour sheet, the
// image field's source lines and the sharing checks), plus 3 KB; 266,459 with
// read-page-components built beside it (the breadcrumb in the Schema view and
// the search preview, the skipped component rows), plus 3 KB; 280,209 after
// add-advanced-meta-tags and its review rounds (+5.2 %: the Advanced rows for video, image
// search, the stop date and AI use, Site › Services, the Other tags sheet
// with its paste review, the tag policy's mirror and four Checks rules; a
// chunk of its own saved 2 KB and moved main.js into a shared chunk, so it
// stays in), plus 3 KB; 283,777 after add-home-page-defaults (+1.3 %: the
// home page rules in Checks, Site's Home page row and sheet, the home
// captions and the other names field; the vague words come with the state,
// one language's, not in the bundle), plus 3 KB; 290,953 after
// describe-the-publisher (+2.5 %: the publisher's sentence and verdict lines,
// its kind, contact and address fields, the menu that follows a component's
// links, the site's opening hours sheet and the profile drift row), plus
// 3 KB; 294,178 after read-address-fields (the Address fields of the link
// menu, "Link all parts to" and the linked address's tag), plus
// 3 KB; 297,490 after build-breadcrumbs-from-the-api (the trail's proof and
// rows, a hand-added trail beside the page's own as "Not needed" with its
// one-click removal, the host-only loading address), plus 3 KB. Raise it on
// purpose, never by accident.
const BUDGET = 297490 + 3 * 1024;
const size = (file) => gzipSync(readFileSync(`dist/${file}`), { level: 9 }).length;
const main = readFileSync('dist/main.js', 'utf8');
const imported = [...main.matchAll(/from"\.\/([\w-]+\.js)"/g)].map((match) => match[1]);
const gzipped = size('main.js') + imported.reduce((sum, file) => sum + size(file), 0);
if (gzipped > BUDGET) {
  found.push(`dist/main.js and its chunks: ${gzipped} bytes gzipped, over the budget of ${BUDGET}`);
}
// The composer and its editor library load only where a value composes, as
// their own chunk, never with every opening (design D10: at most 45 KB).
const COMPOSER_BUDGET = 45 * 1024;
const lazy = [...main.matchAll(/import\("\.\/(Composer-[\w-]+\.js)"\)/g)].map((match) => match[1]);
if (lazy.length !== 1 || imported.some((file) => file.startsWith('Composer-'))) {
  found.push('dist/main.js: the composer must be one chunk that main.js loads only when it is needed');
}
const composer = lazy.length === 1 ? size(lazy[0]) : 0;
if (composer > COMPOSER_BUDGET) {
  found.push(`dist/${lazy[0]}: ${composer} bytes gzipped, over the composer's budget of ${COMPOSER_BUDGET}`);
}

// The notices name the dialog's own dependencies and the packages they bring
// (project-health "The notices of today's dialog"). notices() itself refuses
// a bundled package without an allowed licence and its text.
const notices = readFileSync('dist/THIRD-PARTY-NOTICES.txt', 'utf8');
const NAMED = ['react', 'react-dom', 'scheduler', 'classnames', '@radix-ui/themes', 'lexical', '@lexical/history', '@lexical/plain-text', '@lexical/utils', 'jsonc-parser'];
for (const [name, licence] of [...NAMED.map((name) => [name, 'MIT']), ['tslib', '0BSD']]) {
  if (!notices.split('\n').some((line) => line.startsWith(`${name} `) && line.includes(`, ${licence}, in `))) {
    found.push(`dist/THIRD-PARTY-NOTICES.txt: no ${licence} entry for ${name}`);
  }
}

if (found.length) {
  console.error(`Forbidden patterns:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`No forbidden patterns. Every opening loads ${gzipped} bytes gzipped (budget ${BUDGET}); the composer ${composer} (budget ${COMPOSER_BUDGET}).`);
