// The sandbox and safety rules of the extension, as a grep. Part of `verify`.
// Test files are not shipped and are skipped.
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
  // Static imports, and import() of anything but the sheet, in every file:
  // App.tsx's import('./custom/CustomSheet') is the one way in.
  [/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](?:\.\.?\/)+custom\/(?!CustomSheet['"]\s*\))/, "nothing outside custom/ imports it; the sheet is loaded with import('./custom/CustomSheet')", []],
];

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : [join(dir, entry.name)],
  );

const found = [];
for (const file of files('src')) {
  if (/\.test\.tsx?$/.test(file)) continue;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      for (const [pattern, why, allowed] of RULES) {
        if (pattern.test(line) && !allowed.some((name) => file.endsWith(name)))
          found.push(`${file}:${index + 1}: ${pattern.source} (${why})`);
      }
    });
}
// index.html loads nothing from another origin.
readFileSync('index.html', 'utf8')
  .split('\n')
  .forEach((line, index) => {
    if (/(?:src|href)\s*=\s*["']?(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(line))
      found.push(`index.html:${index + 1}: loads from another origin`);
  });

// What the dialog downloads, gzipped, against budget.json, which says why
// each budget is what it is. Every opening loads main.js and the chunks it
// imports. The composer and the hand-added sheet are each one chunk, loaded
// with import() where they are needed and never imported statically; each
// counts the chunks it imports that the opening doesn't.
const { budgets } = JSON.parse(readFileSync('budget.json', 'utf8'));
const read = (file) => readFileSync(`dist/${file}`, 'utf8');
const size = (file) => gzipSync(readFileSync(`dist/${file}`), { level: 9 }).length;
const sum = (files) => [...files].reduce((total, file) => total + size(file), 0);
/** The chunks a file imports statically, and the chunks they import. */
const statics = (file, seen = new Set()) => {
  for (const [, chunk] of read(file).matchAll(/(?:from|import)"\.\/([\w-]+\.js)"/g)) {
    if (!seen.has(chunk)) statics(chunk, seen.add(chunk));
  }
  return seen;
};
const opening = statics('main.js');
const measured = { main: size('main.js') + sum(opening), css: size('main.css') };
for (const [budget, name, why] of [
  ['composer', 'Composer', 'the composer must be one chunk that main.js loads only when it is needed'],
  ['custom', 'CustomSheet', 'the hand-added sheet must be one chunk that is loaded only when it is opened'],
]) {
  const lazy = ['main.js', ...opening].flatMap((file) => [...read(file).matchAll(new RegExp(`import\\("\\./(${name}-[\\w-]+\\.js)"\\)`, 'g'))].map((match) => match[1]));
  if (lazy.length !== 1 || [...opening].some((file) => file.startsWith(`${name}-`))) {
    found.push(`dist: ${why}`);
    measured[budget] = 0;
  } else {
    measured[budget] = sum([...statics(lazy[0], new Set([lazy[0]]))].filter((file) => !opening.has(file)));
  }
}
// Every measurement has a budget, and every budget a measurement.
for (const name of new Set([...Object.keys(budgets), ...Object.keys(measured)])) {
  if (!(name in measured)) found.push(`budget.json: ${name} is no measurement (${Object.keys(measured).join(', ')})`);
  else if (!(name in budgets)) found.push(`budget.json: no budget for ${name}`);
  else if (measured[name] > budgets[name].bytes) found.push(`${name}: ${measured[name]} bytes gzipped, over its budget of ${budgets[name].bytes} in budget.json`);
}

if (found.length) {
  console.error(`Forbidden patterns:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`No forbidden patterns. Gzipped bytes against their budgets: ${Object.entries(budgets).map(([name, { bytes }]) => `${name} ${measured[name]} of ${bytes}`).join(', ')}.`);
