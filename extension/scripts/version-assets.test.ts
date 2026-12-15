import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';

import { versionAssets } from './version-assets';

/** A build in a folder of its own, with the page's template beside it. */
function build(template: string): { dist: string; template: string } {
  const root = mkdtempSync(join(tmpdir(), 'version-assets-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'dist'));
  writeFileSync(join(root, 'src/index.html'), template);
  writeFileSync(join(root, 'dist/main.css'), 'css');
  writeFileSync(join(root, 'dist/main.js'), 'js');
  return { dist: join(root, 'dist'), template: join(root, 'src/index.html') };
}

const PAGE = '<link rel="stylesheet" href="main.css?v=" />\n<script type="module" src="main.js?v="></script>';

describe('versionAssets', () => {
  it('versions both files the page loads', () => {
    const { dist, template } = build(PAGE);
    versionAssets(dist, template);
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    expect(html.match(/\?v=[0-9a-f]{8}"/g)).toHaveLength(2);
    expect(html).toContain('href="main.css?v=');
    expect(html).toContain('src="main.js?v=');
  });

  it.each([
    ['in single quotes', PAGE.replace('"main.js?v="', "'main.js?v='")],
    ['without ?v=', PAGE.replace('main.js?v=', 'main.js')],
  ])('refuses a template that loads main.js %s', (_, page) => {
    const { dist, template } = build(page);
    expect(() => versionAssets(dist, template)).toThrow(/src\/index\.html must load "main\.js\?v="/);
  });
});
