// Writes the dialog's page into the build, with the version of each file it
// loads. Run by the build.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Writes `dist`/index.html from `template`, with each file's ?v= set to its
 * hash: browsers fetch a changed one. Throws when main.css or main.js is left
 * without its hash, as a template that stops loading "main.js?v=" would
 * leave it, and the page's own version would stop following the build.
 */
export function versionAssets(dist: string, template: string): void {
  const hash = (file: string) =>
    createHash('sha256')
      .update(readFileSync(join(dist, file)))
      .digest('hex')
      .slice(0, 8);
  const html = readFileSync(template, 'utf8').replace(
    /"([\w.-]+)\?v="/g,
    (_: string, file: string) => `"${file}?v=${hash(file)}"`,
  );
  for (const file of ['main.css', 'main.js']) {
    if (!html.includes(`"${file}?v=${hash(file)}"`)) {
      throw new Error(`${template} must load "${file}?v=", which the build versions.`);
    }
  }
  writeFileSync(join(dist, 'index.html'), html);
}
