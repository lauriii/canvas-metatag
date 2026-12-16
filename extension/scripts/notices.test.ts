import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

import { BANNER, notices } from './notices';

type Files = Record<string, string>;

/** The packages of a fake node_modules, by folder, with their files. */
const PACKAGES: Record<string, Files> = {
  'node_modules/a': {
    'package.json': '{"name": "a", "version": "1.0.0", "license": "MIT"}',
    LICENSE: 'The licence of a.',
  },
  'node_modules/a/node_modules/d': {
    'package.json': '{"name": "d", "version": "2.0.0", "license": "ISC"}',
    LICENSE: 'The licence of d 2.',
  },
  'node_modules/@scope/b': {
    'package.json': '{"name": "@scope/b", "version": "3.1.0", "license": "0BSD"}',
    // A folder whose name looks like a licence file's, sorted first.
    'LICENSES/other.txt': 'Not the licence of b.',
    'licence.md': 'The licence of b.',
  },
  'node_modules/c': {
    'package.json': '{"name": "c", "version": "0.2.0", "license": "MIT", "author": "Ada Example"}',
  },
  'node_modules/d': {
    'package.json': '{"name": "d", "version": "1.0.0", "license": "ISC"}',
    LICENSE: 'The licence of d 1.',
  },
  'node_modules/e': {
    'package.json':
      '{"name": "e", "version": "4.0.0", "license": "MIT", "author": {"name": "Bo Example", "email": "bo@example.com"}}',
  },
};

/** What each built file bundles, as esbuild's metafile lists it. */
const OUTPUTS: Record<string, string[]> = {
  'dist/main.js': [
    'node_modules/a/index.js',
    'node_modules/a/node_modules/d/index.js',
    'node_modules/c/index.js',
    'src/x.ts',
  ],
  'dist/chunk-X.js': [
    'node_modules/a/lib/more.js',
    'node_modules/d/index.js',
    'node_modules/e/index.js',
  ],
  'dist/main.css': ['node_modules/@scope/b/styles.css'],
};

/** A build in a folder of its own: its node_modules, outputs and metafile. */
function build(packages: Record<string, Files> = PACKAGES, outputs: Files = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'notices-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const [folder, files] of Object.entries(packages)) {
    for (const [name, text] of Object.entries(files)) write(`${folder}/${name}`, text);
  }
  for (const output of Object.keys(OUTPUTS)) write(output, outputs[output] ?? `${BANNER}\nbody`);
  const metafile = {
    inputs: {},
    outputs: Object.fromEntries(
      Object.entries(OUTPUTS).map(([output, inputs]) => [
        output,
        { inputs: Object.fromEntries(inputs.map((input) => [input, { bytesInOutput: 1 }])) },
      ]),
    ),
  };
  write('dist/metafile-esm.json', JSON.stringify(metafile));
  return join(root, 'dist');
}

describe('notices', () => {
  it('lists each bundled package folder with its licence and the files it is in', () => {
    const dist = build();
    const entries = notices(dist);
    expect(entries.map(({ name, version, license, files }) => [name, version, license, files])).toEqual([
      ['@scope/b', '3.1.0', '0BSD', ['main.css']],
      ['a', '1.0.0', 'MIT', ['chunk-X.js', 'main.js']],
      ['c', '0.2.0', 'MIT', ['main.js']],
      ['d', '1.0.0', 'ISC', ['chunk-X.js']],
      ['d', '2.0.0', 'ISC', ['main.js']],
      ['e', '4.0.0', 'MIT', ['chunk-X.js']],
    ]);
    const text = readFileSync(join(dist, 'THIRD-PARTY-NOTICES.txt'), 'utf8');
    expect(text).toContain('a 1.0.0, MIT, in chunk-X.js, main.js\n\nThe licence of a.');
    expect(text).toContain('The licence of b.');
    expect(text).not.toContain('Not the licence of b.');
    expect(text).toContain('The licence of d 1.');
    expect(text).toContain('The licence of d 2.');
    expect(text).not.toContain('src/x.ts');
    expect(text.split('\n')[1]).toContain('npm ci && npm run build');
  });

  it('gives a package without a licence file the MIT text with its author', () => {
    const entries = notices(build());
    const text = (name: string) => entries.find((entry) => entry.name === name)?.text;
    expect(text('c')).toMatch(/^MIT License\n\nCopyright \(c\) Ada Example\n\nPermission is hereby granted/);
    expect(text('e')).toContain('Copyright (c) Bo Example\n');
    expect(text('e')).not.toContain('bo@example.com');
  });

  it('refuses a licence a GPL-2.0-or-later module cannot bundle', () => {
    const packages = {
      ...PACKAGES,
      'node_modules/c': { 'package.json': '{"name": "c", "version": "0.2.0", "license": "GPL-3.0-only"}', LICENSE: 'GPL' },
    };
    expect(() => notices(build(packages))).toThrow(/c 0\.2\.0.*GPL-3\.0-only/);
    // No licence named at all, even with a licence file.
    const unnamed = { ...PACKAGES, 'node_modules/d': { 'package.json': '{"name": "d", "version": "1.0.0"}', LICENSE: 'd' } };
    expect(() => notices(build(unnamed))).toThrow(/d 1\.0\.0.*null, is not one of/);
  });

  it('refuses a package with no licence text to copy', () => {
    // An allowed licence with no file, and no standard text the script keeps.
    const packages = { ...PACKAGES, 'node_modules/d': { 'package.json': '{"name": "d", "version": "1.0.0", "license": "ISC"}' } };
    expect(() => notices(build(packages))).toThrow(/d 1\.0\.0 \(node_modules\/d\): no licence file/);
  });

  it('refuses a built file without the banner', () => {
    expect(() => notices(build(PACKAGES, { 'dist/chunk-X.js': 'body' }))).toThrow(/chunk-X\.js/);
  });

  it('refuses a build without a metafile', () => {
    const dist = build();
    rmSync(join(dist, 'metafile-esm.json'));
    expect(() => notices(dist)).toThrow(/No metafile/);
    expect(existsSync(join(dist, 'THIRD-PARTY-NOTICES.txt'))).toBe(false);
  });

  it('deletes the metafile', () => {
    const dist = build();
    notices(dist);
    expect(existsSync(join(dist, 'metafile-esm.json'))).toBe(false);
    expect(existsSync(join(dist, 'THIRD-PARTY-NOTICES.txt'))).toBe(true);
  });
});
