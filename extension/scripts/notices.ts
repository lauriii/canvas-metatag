// Writes dist/THIRD-PARTY-NOTICES.txt from the build's esbuild metafile: every
// bundled package, its licence and the licence's text, which MIT and the
// other permissive licences ask to go with every copy. Run by the build.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** The first line of every built JS and CSS file. */
export const BANNER =
  '/*! canvas_metatag SEO dialog. Bundled packages and their licences: THIRD-PARTY-NOTICES.txt */';

// The permissive licences a GPL-2.0-or-later module can bundle. Another one
// is a decision of the change that brings it (package-for-drupal-org D10).
const ALLOWED = ['MIT', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause'];

const MIT = (holder: string) => `MIT License

Copyright (c) ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

export interface Notice {
  name: string;
  version: string;
  license: string;
  /** The built files it is in. */
  files: string[];
  text: string;
}

/**
 * Writes the notices of the build in `dist` and deletes its metafile.
 *
 * The metafile's paths are relative to the folder that holds `dist`, where
 * the build runs. Throws, naming the package or file, on a licence outside
 * the list, a licence with no text to copy, or a built file without BANNER,
 * and when the build wrote no metafile.
 */
export function notices(dist: string): Notice[] {
  const root = dirname(dist);
  const folders = new Map<string, Set<string>>();
  const metafiles = readdirSync(dist).filter((file) => /^metafile-.*\.json$/.test(file));
  if (!metafiles.length) {
    throw new Error(`No metafile in ${dist}: the build must run with metafile: true.`);
  }
  for (const metafile of metafiles) {
    const { outputs } = JSON.parse(readFileSync(join(dist, metafile), 'utf8')) as {
      outputs: Record<string, { inputs: Record<string, unknown> }>;
    };
    rmSync(join(dist, metafile));
    for (const [output, { inputs }] of Object.entries(outputs)) {
      if (!/\.(js|css)$/.test(output)) continue;
      if (!readFileSync(join(root, output), 'utf8').startsWith(BANNER)) {
        throw new Error(`${output} does not start with the notices banner.`);
      }
      for (const input of Object.keys(inputs)) {
        // The folder after the last node_modules/, a scoped name whole.
        const folder = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input)?.[1];
        if (folder) folders.set(folder, (folders.get(folder) ?? new Set()).add(basename(output)));
      }
    }
  }
  const entries = [...folders].map(([folder, files]): Notice => {
    const path = join(root, folder);
    const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
    const { name, version, license, author } = pkg;
    const label = `${name} ${version} (${folder})`;
    if (!ALLOWED.includes(license)) {
      throw new Error(`${label}: its licence, ${JSON.stringify(license ?? pkg.licenses ?? null)}, is not one of ${ALLOWED.join(', ')}.`);
    }
    const file = readdirSync(path, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort()
      .find((name) => /^(licence|license|copying)/i.test(name));
    const holder = typeof author === 'string' ? author : author?.name;
    if (!file && (license !== 'MIT' || !holder)) {
      throw new Error(`${label}: no licence file, and no ${license} text with an author to write for it.`);
    }
    const text = file ? readFileSync(join(path, file), 'utf8') : MIT(holder);
    return { name, version, license, files: [...files].sort(), text };
  });
  entries.sort((a, b) =>
    a.name === b.name ? a.version.localeCompare(b.version, 'en', { numeric: true }) : a.name < b.name ? -1 : 1,
  );
  writeFileSync(
    join(dist, 'THIRD-PARTY-NOTICES.txt'),
    [
      'The packages bundled into the canvas_metatag SEO dialog, with their licences.',
      "The dialog's source is in extension/src; npm ci && npm run build in extension/ rebuilds it.",
      '',
      ...entries.map(
        ({ name, version, license, files, text }) =>
          `${name} ${version}, ${license}, in ${files.join(', ')}\n\n${text.trim()}\n\n${'-'.repeat(78)}\n`,
      ),
    ].join('\n'),
  );
  return entries;
}
