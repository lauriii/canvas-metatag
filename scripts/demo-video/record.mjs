#!/usr/bin/env node
/**
 * Records the Canvas Metatag demo video on the Halla Coffee Roasters demo site
 * (recipes/canvas_metatag_demo). See README.md in this folder.
 *
 * Every interaction here is one the e2e suite proves (tests/e2e/fixture.ts and
 * the *.spec.ts flows); the script only adds a visible cursor, click ripples,
 * captions and title cards on top, and paces the steps for a viewer.
 *
 * Usage: node scripts/demo-video/record.mjs [--dry] [--only=S03,S05] [--no-warm] [--keep]
 */
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');
const require = createRequire(join(REPO, 'tests/e2e/package.json'));
const { chromium } = require('playwright');
const run = promisify(execFile);

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const args = new Set(process.argv.slice(2));
const flag = (name) => args.has(`--${name}`);
const only = [...args].find((a) => a.startsWith('--only='))?.slice(7).split(',');
const DRY = flag('dry');

const SITE = (process.env.DEMO_BASE_URL ?? '').replace(/\/$/, '');
if (!SITE) {
  console.error('Set DEMO_BASE_URL to the demo site, for example http://halla.ddev.site');
  process.exit(2);
}
// Served under a reserved demo name (recipe README, "Recording under a demo
// hostname"), so no development hostname appears in the video.
const PUBLIC_HOST = process.env.DEMO_PUBLIC_HOST ?? '';
const HOST = PUBLIC_HOST ? `https://${PUBLIC_HOST}` : SITE;
const DRUSH = (process.env.DEMO_DRUSH ?? '').trim();
const OUT = resolve(process.env.DEMO_OUT_DIR ?? join(tmpdir(), 'canvas-metatag-demo'));
const SPEED = Number(process.env.DEMO_SPEED ?? (DRY ? 0.25 : 1));
const VIEW = { width: 1920, height: 1080 };

mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
/** DEMO_DEBUG=1 logs each step. */
const debug = (...a) => process.env.DEMO_DEBUG && log('  ', ...a.map((x) => String(x).slice(0, 160)));

// ---------------------------------------------------------------------------
// Drush: snapshot, prepare and restore what the recording changes
// ---------------------------------------------------------------------------

async function drush(...rest) {
  if (!DRUSH) throw new Error('DEMO_DRUSH is not set');
  const [cmd, ...pre] = DRUSH.split(/\s+/);
  const { stdout } = await run(cmd, [...pre, ...rest], { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

/** Runs PHP with a JSON payload, and returns what it echoes as JSON. */
async function php(code, payload = null) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64');
  const out = await drush('php:eval', `$in = json_decode(base64_decode('${data}'), TRUE); ${code}`);
  const line = out.trim().split('\n').reverse().find((l) => l.startsWith('{') || l.startsWith('['));
  return line ? JSON.parse(line) : null;
}

/**
 * What the recording changes: Site settings, the content templates, and the
 * Canvas pages it publishes (by their default and latest revision).
 */
const SNAPSHOT_PHP = `
$out = ['site' => \\Drupal::config('canvas_metatag.site')->getRawData(), 'templates' => [], 'pages' => []];
foreach (\\Drupal::configFactory()->listAll('canvas.content_template.') as $name) {
  $out['templates'][$name] = \\Drupal::config($name)->getRawData();
}
$pages = \\Drupal::entityTypeManager()->getStorage('canvas_page');
foreach ($pages->loadMultiple() as $page) {
  $out['pages'][$page->id()] = [(int) $page->getRevisionId(), (int) $pages->getLatestRevisionId($page->id())];
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`;

/** Writes config back through the entity API, as a config import does. */
const WRITE_PHP = `
if (!empty($in['site'])) {
  \\Drupal::configFactory()->getEditable('canvas_metatag.site')->setData($in['site'])->save();
}
$storage = \\Drupal::entityTypeManager()->getStorage('content_template');
foreach ($in['templates'] ?? [] as $name => $data) {
  $id = substr($name, strlen('canvas.content_template.'));
  $entity = $storage->load($id);
  $entity = $storage->updateFromStorageRecord($entity, $data);
  $entity->setSyncing(TRUE);
  $entity->save();
}
// A page published on camera: its earlier revision becomes the default again,
// as it was, and the revisions after it go.
$pages = \\Drupal::entityTypeManager()->getStorage('canvas_page');
foreach ($in['pages'] ?? [] as $id => [$vid]) {
  $old = $pages->loadRevision($vid);
  $old->isDefaultRevision(TRUE);
  $old->setNewRevision(FALSE);
  $old->setSyncing(TRUE);
  $old->save();
  $all = $pages->getQuery()->allRevisions()->accessCheck(FALSE)->condition('id', $id)->execute();
  foreach (array_keys($all) as $later) {
    if ($later > $vid) $pages->deleteRevision($later);
  }
}
echo json_encode(['ok' => TRUE]);`;

/** Deletes every Canvas draft (auto-save) of templates, pages and the page template. */
const CLEAR_DRAFTS_PHP = `
$manager = \\Drupal::service(\\Drupal\\canvas\\AutoSave\\AutoSaveManager::class);
$n = 0;
foreach (['content_template', 'canvas_page', 'page_variant'] as $type) {
  foreach (\\Drupal::entityTypeManager()->getStorage($type)->loadMultiple() as $entity) {
    $manager->delete($entity);
    $n++;
  }
}
echo json_encode(['cleared' => $n]);`;

const SNAPSHOT_FILE = join(OUT, 'snapshot.json');
const PRODUCT = 'canvas.content_template.node.product.full';

/** What differs between two snapshots, by config name. */
function changed(before, now) {
  const diff = { site: null, templates: {}, pages: {} };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(before.site, now.site)) diff.site = before.site;
  for (const [name, data] of Object.entries(before.templates)) {
    if (!same(data, now.templates[name])) diff.templates[name] = data;
  }
  for (const [id, revisions] of Object.entries(before.pages ?? {})) {
    if (!same(revisions, now.pages?.[id])) diff.pages[id] = revisions;
  }
  return diff;
}

/** What differs, by name, for the log. */
const differing = (diff) => [
  diff.site ? 'canvas_metatag.site' : null,
  ...Object.keys(diff.templates),
  ...Object.keys(diff.pages).map((id) => `canvas_page ${id}`),
].filter(Boolean);

async function restore() {
  if (!existsSync(SNAPSHOT_FILE)) return;
  const before = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8'));
  const now = await php(SNAPSHOT_PHP);
  const diff = changed(before, now);
  const names = differing(diff);
  if (names.length) {
    log('restore:', names.join(', '));
    await php(WRITE_PHP, diff);
  }
  log('drafts:', JSON.stringify(await php(CLEAR_DRAFTS_PHP)));
  const left = differing(changed(before, await php(SNAPSHOT_PHP)));
  if (left.length) throw new Error(`Not restored: ${left.join(', ')}`);
  log('restored: the site is as it was before the recording');
}

// ---------------------------------------------------------------------------
// Browser and overlay
// ---------------------------------------------------------------------------

const dataUri = (file, type) => `data:${type};base64,${readFileSync(join(REPO, file)).toString('base64')}`;
const FONTS = {
  serif: dataUri('recipes/canvas_metatag_demo_base/content/file/fraunces-latin.woff2', 'font/woff2'),
  sans: dataUri('recipes/canvas_metatag_demo_base/content/file/inter-latin.woff2', 'font/woff2'),
};
const LOGO = dataUri('recipes/canvas_metatag_demo/content/file/halla-logo.png', 'image/png');

/**
 * The overlay, installed in every top-level document: cursor, ripple, caption
 * bar, highlight and full-screen card. Its state lives in sessionStorage, so a
 * new document (a navigation) shows the same caption and cursor at once.
 */
function overlay({ fonts }) {
  if (window.top !== window) return;
  const KEY = '__demo_overlay';
  const read = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { return {}; }
  };
  const write = (patch) => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch })); } catch { /* private mode */ }
  };
  const css = `
@font-face { font-family: DemoSerif; src: url(${fonts.serif}) format('woff2'); font-weight: 300 800; font-display: block; }
@font-face { font-family: DemoSans; src: url(${fonts.sans}) format('woff2'); font-weight: 100 900; font-display: block; }
#__demo { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; font-family: DemoSans, system-ui, sans-serif; }
#__demo * { box-sizing: border-box; }
#__demo .cur { position: absolute; left: 0; top: 0; width: 34px; height: 34px; transform: translate(-100px, -100px);
  transition-property: transform; transition-timing-function: cubic-bezier(.45,.05,.25,1); will-change: transform;
  filter: drop-shadow(0 2px 3px rgba(40,25,15,.35)); }
#__demo .ripple { position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%;
  border: 3px solid oklch(0.55 0.13 42); background: oklch(0.55 0.13 42 / .18); animation: __demo-ripple .6s ease-out forwards; }
@keyframes __demo-ripple { from { transform: scale(.6); opacity: 1 } to { transform: scale(3.4); opacity: 0 } }
#__demo .cap { position: absolute; left: 50%; bottom: 44px; transform: translate(-50%, 16px); opacity: 0; width: max-content; max-width: 1240px;
  padding: 18px 34px 20px; border-radius: 18px; background: oklch(0.24 0.025 50 / .94); color: oklch(0.975 0.012 80);
  box-shadow: 0 18px 50px -12px rgba(40,25,15,.55), 0 0 0 1px rgba(255,255,255,.06) inset; text-align: center;
  transition: opacity .35s ease, transform .35s ease; z-index: 2; }
#__demo .cap.top { bottom: auto; top: 62px; transform: translate(-50%, -16px); }
#__demo .cap.left { left: 380px; transform: translate(0, 16px); max-width: 760px; text-align: left; }
#__demo .cap.right { left: auto; right: 48px; transform: translate(0, 16px); max-width: 760px; text-align: left; }
/* Compact, in a corner: over the visitor site, clear of the copy in focus. */
#__demo .cap.br, #__demo .cap.tr { left: auto; right: 40px; transform: translate(0, 16px); max-width: 600px; padding: 14px 24px 16px; text-align: left; }
#__demo .cap.br { bottom: 36px; }
#__demo .cap.tr { bottom: auto; top: 100px; }
#__demo .cap.br .k, #__demo .cap.tr .k { font-size: 13px; }
#__demo .cap.br .t, #__demo .cap.tr .t { font-size: 25px; }
#__demo .cap.on { opacity: 1; transform: translate(-50%, 0); }
#__demo .cap.left.on, #__demo .cap.right.on, #__demo .cap.br.on, #__demo .cap.tr.on { transform: translate(0, 0); }
#__demo .cap .k { display: block; margin-bottom: 4px; font: 600 15px/1.2 DemoSans, system-ui; letter-spacing: .14em; text-transform: uppercase;
  color: oklch(0.78 0.09 55); }
#__demo .cap .t { display: block; font: 500 31px/1.32 DemoSans, system-ui; letter-spacing: -.005em; }
#__demo .spot { position: absolute; border-radius: 12px; border: 3px solid oklch(0.58 0.14 42); opacity: 0;
  box-shadow: 0 0 0 6px oklch(0.58 0.14 42 / .16), 0 0 0 4000px rgba(30,20,12,.18); transition: opacity .3s ease; }
#__demo .spot.on { opacity: 1; }
#__demo .card { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; align-items: center;
  background: oklch(0.975 0.012 80); color: oklch(0.24 0.025 50); opacity: 0; transition: opacity .7s ease; text-align: center; z-index: 1; }
#__demo .card.on { opacity: 1; }
#__demo .card img { height: 92px; margin-bottom: 46px; }
#__demo .card h1 { margin: 0; font: 600 104px/1.02 DemoSerif, Georgia, serif; letter-spacing: -.02em; font-optical-sizing: auto; }
#__demo .card h2 { margin: 26px 0 0; font: 400 40px/1.3 DemoSans, system-ui; color: oklch(0.45 0.025 55); }
#__demo .card p { margin: 60px 0 0; font: 500 22px/1.4 DemoSans, system-ui; color: oklch(0.47 0.12 42); letter-spacing: .02em; }
#__demo .card ul { list-style: none; margin: 40px 0 0; padding: 0; text-align: left; }
#__demo .card li { position: relative; margin: 0 0 22px; padding-left: 44px; font: 400 34px/1.35 DemoSans, system-ui; }
#__demo .card li::before { content: ''; position: absolute; left: 6px; top: 15px; width: 14px; height: 14px; border-radius: 50%; background: oklch(0.47 0.12 42); }
#__demo .card .kick { margin: 0 0 22px; font: 600 20px/1.2 DemoSans, system-ui; letter-spacing: .16em; text-transform: uppercase; color: oklch(0.47 0.12 42); }
#__demo .card .ch { font-size: 78px; max-width: 1400px; }
#__demo .card .rule { width: 72px; height: 4px; border-radius: 2px; background: oklch(0.47 0.12 42); margin: 34px auto 0; }
`;
  const CURSOR = `<svg viewBox="0 0 32 32" width="34" height="34"><path d="M6 3 L6 25 L11.5 19.8 L15.4 28.6 L19.4 26.8 L15.6 18.2 L23 18.2 Z" fill="#fff" stroke="#2b1d14" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

  let root;
  const el = (cls, html = '') => {
    const node = document.createElement('div');
    node.className = cls;
    node.innerHTML = html;
    root.appendChild(node);
    return node;
  };
  function install() {
    if (document.getElementById('__demo') || !document.documentElement) return;
    const style = document.createElement('style');
    style.textContent = css;
    document.documentElement.appendChild(style);
    root = document.createElement('div');
    root.id = '__demo';
    document.documentElement.appendChild(root);
    api.cur = el('cur', CURSOR);
    api.spotEl = el('spot');
    api.capEl = el('cap', '<span class="k"></span><span class="t"></span>');
    api.cardEl = el('card');
    const s = read();
    if (s.x != null) api.cursor(s.x, s.y, 0);
    if (s.card) api.card(s.card, 0);
    if (s.caption) api.caption(s.caption, s.kicker, s.pos, true);
  }
  const api = {
    cursor(x, y, ms = 0) {
      write({ x, y });
      if (!api.cur) return;
      api.cur.style.transitionDuration = `${ms}ms`;
      api.cur.style.transform = `translate(${x - 6}px, ${y - 3}px)`;
    },
    ripple(x, y) {
      if (!root) return;
      const r = el('ripple');
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      setTimeout(() => r.remove(), 700);
    },
    caption(text, kicker = '', pos = 'bottom', instant = false) {
      write({ caption: text, kicker, pos });
      if (!api.capEl) return;
      const show = () => {
        api.capEl.className = `cap ${pos}`;
        api.capEl.querySelector('.k').textContent = kicker || '';
        api.capEl.querySelector('.k').style.display = kicker ? '' : 'none';
        api.capEl.querySelector('.t').textContent = text || '';
        if (text) requestAnimationFrame(() => api.capEl.classList.add('on'));
      };
      if (instant || !api.capEl.classList.contains('on')) {
        show();
        if (instant && text) api.capEl.classList.add('on');
      } else {
        api.capEl.classList.remove('on');
        setTimeout(show, 260);
      }
    },
    spot(box) {
      if (!api.spotEl) return;
      if (!box) { api.spotEl.classList.remove('on'); return; }
      const pad = 8;
      Object.assign(api.spotEl.style, { left: `${box.x - pad}px`, top: `${box.y - pad}px`, width: `${box.width + pad * 2}px`, height: `${box.height + pad * 2}px` });
      api.spotEl.classList.add('on');
    },
    card(html, fade = 700) {
      write({ card: html || '' });
      if (!api.cardEl) return;
      api.cardEl.style.transitionDuration = `${fade}ms`;
      if (html) {
        api.cardEl.innerHTML = html;
        if (!fade) api.cardEl.classList.add('on');
        else requestAnimationFrame(() => api.cardEl.classList.add('on'));
      } else {
        api.cardEl.classList.remove('on');
      }
    },
  };
  window.__demo = api;
  // At once, not on DOMContentLoaded: a card that is up must cover the new
  // document from its first paint, or Canvas's grey loading shell shows.
  install();
  document.addEventListener('DOMContentLoaded', install);
  // Some pages replace the document element's children: put it back.
  setInterval(install, 500);
}

// ---------------------------------------------------------------------------
// Pacing and gestures
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pause = (ms) => sleep(ms * SPEED);
const words = (text) => text.split(/\s+/).filter(Boolean).length;
/** About one second per three words, plus one. */
const readTime = (text) => (words(text) / 3 + 1) * 1000;

let page;
let video0 = 0;
let caption = { text: '', at: 0, need: 0 };
const marks = [];
const shots = [];

async function ov(fn, ...a) {
  try {
    await page.evaluate(([name, rest]) => window.__demo?.[name]?.(...rest), [fn, a]);
  } catch { /* mid-navigation */ }
}

/** Waits until the caption on screen has been up long enough to read. */
async function settle() {
  const left = caption.at + caption.need * SPEED - Date.now();
  if (left > 0) await sleep(left);
}

/** Shows a caption (after the previous one had its reading time). */
async function say(text, { kicker = '', pos = 'bottom', extra = 0 } = {}) {
  debug('say', text);
  await settle();
  await ov('caption', text, kicker, pos);
  caption = { text, at: Date.now(), need: readTime(text) + extra };
  if (DRY) await shot('say');
}

async function shot(kind) {
  await sleep(450);
  const file = join(OUT, 'dry', `${String(shots.length).padStart(2, '0')}-${scene.id}-${kind}.png`);
  await page.screenshot({ path: file }).catch(() => undefined);
  shots.push(file);
}

async function hideCaption() {
  await settle();
  await ov('caption', '', '', 'bottom');
  caption = { text: '', at: Date.now(), need: 0 };
}

/** Stretches of the raw video to drop: a chapter card held while the next screen loads. */
const cuts = [];
let coveredAt = 0;

/** Shows a chapter card; what loads under it is cut from the video, all but its first moments. */
async function cover(kicker, title) {
  await settle();
  await ov('caption', '', '', 'bottom');
  caption = { text: '', at: Date.now(), need: 0 };
  await ov('spot', null);
  await ov('card', `<p class="kick">${kicker}</p><h1 class="ch">${title}</h1>`, 450);
  await sleep(450 + 1100 * SPEED);
  coveredAt = Date.now();
}

/** A blank card, briefly: the next screen loads under it, within a scene. */
async function veil() {
  await settle();
  // The caption goes with the screen it was about.
  await ov('caption', '', '', 'top');
  caption = { text: '', at: Date.now(), need: 0 };
  await ov('spot', null);
  await ov('card', '<span></span>', 350);
  await sleep(400);
  coveredAt = Date.now();
}

async function uncover() {
  // After a navigation the new document paints (Canvas's grey loading shell)
  // before the overlay puts the card back: wait for the card, hold it, and end
  // the cut well before the fade, so no loading frame survives the cut.
  await page.waitForFunction(() => window.__demo?.cardEl?.classList.contains('on'), null, { timeout: 5000 }).catch(() => undefined);
  await sleep(500);
  const now = Date.now();
  if (now - coveredAt > 150) cuts.push([coveredAt, now - 300]);
  await ov('card', '', 550);
  await sleep(550);
}

let cursor = { x: VIEW.width / 2, y: VIEW.height / 2 };

/**
 * Moves the visible cursor and the real mouse together, eased. With
 * `real: false` only the visible one moves: it points without hovering
 * (a hover outlines components in the preview, and shows tooltips).
 */
async function moveTo(x, y, ms, { real = true } = {}) {
  const dist = Math.hypot(x - cursor.x, y - cursor.y);
  const dur = ms ?? Math.min(1100, Math.max(380, dist * 0.9));
  const d = dur * Math.min(1, SPEED * 2);
  await ov('cursor', x, y, d);
  if (real) await page.mouse.move(x, y, { steps: Math.max(8, Math.round(d / 30)) });
  else await sleep(d);
  cursor = { x, y };
  if (real) await sleep(Math.max(0, d - 120));
}

/** Where the mouse rests out of the way: the empty Extensions panel. */
const REST = { x: 190, y: 640 };

/** Puts the real mouse (and, under a card, the visible cursor) at rest. */
async function rest({ visible = false } = {}) {
  await page.mouse.move(REST.x, REST.y);
  if (visible) {
    await ov('cursor', REST.x, REST.y, 0);
    cursor = { ...REST };
  }
}

async function center(locator, scroll = true) {
  debug('center', String(locator));
  await locator.waitFor({ state: 'visible', timeout: 60_000 });
  if (scroll) await locator.scrollIntoViewIfNeeded().catch(() => undefined);
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No box for ${locator}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

async function hover(locator, ms) {
  const { x, y } = await center(locator);
  await moveTo(x, y, ms);
  await locator.hover().catch(() => undefined);
}

async function click(locator, { after = 500, press } = {}) {
  const { x, y } = await center(locator);
  await moveTo(x, y);
  await pause(160);
  await ov('ripple', x, y);
  if (press) await locator.press(press);
  else await locator.click();
  await pause(after);
}

/** Types like a person: a little uneven. */
async function type(text, { locator } = {}) {
  if (locator) await locator.focus();
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep((55 + Math.random() * 70) * Math.min(1, SPEED * 1.5));
  }
}

async function key(name, after = 250) {
  await page.keyboard.press(name);
  await pause(after);
}

/** The part of an element's box that is in sight: inside the SEO dialog when it is in it. */
async function visibleBox(locator, scroll = true) {
  const { box } = await center(locator, scroll);
  let clip = { x: 0, y: 0, width: VIEW.width, height: VIEW.height };
  const frame = (await page.locator(IFRAME).count()) ? await page.locator(IFRAME).boundingBox().catch(() => null) : null;
  const cx = box.x + box.width / 2;
  if (frame && cx > frame.x && cx < frame.x + frame.width && box.y < frame.y + frame.height && box.y + box.height > frame.y) {
    // The dialog's scrolling body starts under its header.
    clip = { x: frame.x, y: frame.y + 4, width: frame.width, height: frame.height - 8 };
  }
  const x = Math.max(box.x, clip.x);
  const y = Math.max(box.y, clip.y);
  return { x, y, width: Math.min(box.x + box.width, clip.x + clip.width) - x, height: Math.min(box.y + box.height, clip.y + clip.height) - y };
}

/**
 * Rings an element for a moment: where to look. The visible cursor glides to
 * its right edge while the ring fades in, so the screen never sits still.
 */
async function spot(locator, ms = 2200, { point = true } = {}) {
  const box = await visibleBox(locator);
  await ov('spot', box);
  const t0 = Date.now();
  if (point) {
    const x = Math.min(VIEW.width - 30, box.x + box.width + 16);
    const y = box.y + Math.min(box.height / 2, 26);
    await moveTo(x, y, undefined, { real: false });
  }
  if (DRY) await shot('spot');
  await sleep(Math.max(0, ms * SPEED - (Date.now() - t0)));
  await ov('spot', null);
  await pause(250);
}

async function spotOn(locator, scroll = true) {
  await ov('spot', await visibleBox(locator, scroll));
}
const spotOff = () => ov('spot', null);

/** Scrolls the window smoothly to a position, in the page itself. */
async function scrollTo(y, ms) {
  await page.evaluate(([to, dur]) => new Promise((done) => {
    const from = window.scrollY;
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + (to - from) * ease(t));
      if (t < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  }), [y, ms * SPEED]);
}

// ---------------------------------------------------------------------------
// The Canvas editor and the SEO dialog (fixture.ts, with visible gestures)
// ---------------------------------------------------------------------------

const IFRAME = 'iframe#canvas-extension-iframe-canvas_metatag';
const seo = () => page.frameLocator(IFRAME);
/** A structured data field of the Schema tab, by its property. */
const prop = (key) => seo().locator(`[data-path="schema.props.${key}"]`).first();
const btn = (name) => seo().getByRole('button', { name, exact: true });

/** Every image of the editor's preview loaded (Canvas renders it twice; a fresh derivative can 503 once). */
async function previewImages() {
  debug('previewImages');
  for (let round = 0; round < 4; round++) {
    await sleep(round ? 2000 : 800);
    let broken = 0;
    for (const frame of page.frames()) {
      if (!frame.url().startsWith('about:srcdoc')) continue;
      broken += await frame.evaluate(async () => {
        const imgs = [...document.images].filter((i) => !(i.loading === 'lazy' && !i.currentSrc && !i.complete));
        await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 10000); }))));
        const bad = imgs.filter((i) => !(i.complete && i.naturalWidth > 0));
        for (const i of bad) { const s = i.src; i.src = ''; i.src = s; }
        return bad.length;
      }).catch(() => 0);
    }
    if (!broken) return;
  }
}

async function go(path) {
  await page.goto(HOST + path, { waitUntil: 'domcontentloaded' });
}

async function openPage(id) {
  await go(`/canvas/editor/canvas_page/${id}`);
  await page.getByTestId('canvas-publish-review').waitFor({ timeout: 90_000 });
  await page.waitForFunction((want) => window.drupalSettings?.canvas?.store?.getState().pageDataOwner?.entityId === want, String(id), { timeout: 90_000 });
  // Page data is built: its one line points to the SEO dialog.
  await page.getByText('Search and sharing settings for this page are in SEO.', { exact: true }).waitFor({ timeout: 30_000 });
  await previewImages();
}

async function openTemplate(bundle, id) {
  await go(`/canvas/template/node/${bundle}/full/${id}`);
  await page.getByTestId('canvas-publish-review').waitFor({ timeout: 90_000 });
  await page.getByTestId('select-content-preview-item').waitFor({ timeout: 90_000 });
  await previewImages();
}

async function openSeo({ quiet = false } = {}) {
  const launcher = page.getByTestId('canvas-primary-panel').getByRole('button', { name: /SEO/ });
  const press = quiet ? (locator) => locator.click() : (locator, after) => click(locator, { after });
  if (!(await launcher.isVisible())) {
    await press(page.getByTestId('canvas-side-menu').getByLabel('Extensions'), 400);
  }
  await press(launcher, 200);
  await page.locator(IFRAME).waitFor({ state: 'attached', timeout: 60_000 });
  await seo().locator('.seo-body').first().waitFor({ timeout: 60_000 });
  // Off the launcher, so its tooltip does not show; under a card, the
  // visible cursor rests too.
  await rest({ visible: quiet });
  await pause(600);
}

/** Switches tabs out of sight (under a card). */
async function quietTab(name) {
  await seo().getByRole('tab', { name, exact: true }).click();
  await seo().getByRole('tab', { name, exact: true, selected: true }).waitFor({ timeout: 30_000 });
  await rest();
}

async function tab(name) {
  await click(seo().getByRole('tab', { name, exact: true }), { after: 700 });
}

/** Links a value to an entry of its link menu (template.spec.ts linkTo). */
async function linkTo(field, entry) {
  await click(seo().getByRole('button', { name: `Link ${field} to a field` }).or(seo().getByRole('button', { name: `Change the link for ${field}` })).first(), { after: 700 });
  const menu = seo().getByRole('dialog', { name: `Link ${field}` });
  await click(menu.getByRole('option', { name: entry }).first(), { after: 900 });
}

/** Switches the template preview to another node (fixture.ts previewNode). */
async function previewNode(bundle, id) {
  await click(page.getByTestId('select-content-preview-item'), { press: 'Enter', after: 600 });
  await click(page.getByTestId(`preview-item-${id}`), { after: 300 });
  await page.waitForURL(new RegExp(`/canvas/template/node/${bundle}/full/${id}$`));
  await page.getByTestId(/^preview-item-/).first().waitFor({ state: 'detached', timeout: 30_000 }).catch(() => undefined);
  await page.waitForFunction(() => getComputedStyle(document.body).pointerEvents !== 'none');
  await previewImages();
  // Out of the picker's tooltip.
  await page.evaluate(() => document.activeElement?.blur());
}

/**
 * The changes waiting for review, by pointer (with a conflict, Canvas wraps
 * them in `data`), or null when they could not be read.
 */
async function pendingChanges() {
  const pending = await getJson(page, '/canvas/api/v0/auto-saves/pending').catch(() => null);
  return pending && (pending.data ?? pending);
}

/**
 * Publishes only the change of the page or template on screen, by its row in
 * Review changes: a draft the scene did not make keeps waiting for review
 * (fixture.ts publishShown).
 */
async function publishShown() {
  const path = new URL(page.url()).pathname;
  const pageId = path.match(/\/canvas\/editor\/canvas_page\/(\d+)(?:\/|$)/)?.[1];
  const bundle = path.match(/\/canvas\/template\/node\/([^/]+)\/full(?:\/|$)/)?.[1];
  if (!pageId && !bundle) throw new Error(`publish: no page or template on screen at ${path}`);
  const [type, id, group] = pageId ? ['canvas_page', pageId, 'Pages'] : ['content_template', `node.${bundle}.full`, 'Content templates'];
  const own = (pending) => Object.entries(pending).filter(([, change]) => change.entity_type === type && String(change.entity_id) === id);
  const trigger = page.getByTestId('canvas-publish-review');
  // Once Canvas counts every change the server holds, this one among them.
  let before = {};
  for (let i = 0; ; i++) {
    before = (await pendingChanges()) ?? {};
    const count = Object.keys(before).length;
    if (own(before).length === 1 && (await trigger.textContent()) === (count === 1 ? 'Review 1 change' : `Review ${count} changes`)) break;
    if (i >= 60) throw new Error(`publish: no change of ${type} ${id} to publish`);
    await sleep(500);
  }
  const [[pointer, { label }]] = own(before);
  const panel = page.getByTestId('canvas-publish-reviews-content');
  // A click while the button re-renders (a draft still saving) can be lost: try again.
  for (let attempt = 0; ; attempt++) {
    await click(trigger, { after: 900 });
    try {
      await panel.waitFor({ timeout: attempt < 2 ? 6_000 : 30_000 });
      break;
    } catch (e) {
      if (attempt >= 2) throw e;
      log('publish: the review panel did not open, clicking again');
    }
  }
  // The selection lasts while the page does: start from none.
  const publish = panel.getByRole('button', { name: /^(No items selected|Publish \d+ selected)/ });
  const caption = (await publish.textContent())?.trim();
  if (caption !== 'No items selected') throw new Error(`publish: changes are already selected (${caption})`);
  const row = page
    .getByTestId('pending-change-group')
    .filter({ has: page.getByLabel(`Select all changes in ${group}`, { exact: true }) })
    .getByLabel(`Select change ${label}`, { exact: true });
  // One row with that label, or nothing is guessed.
  await row.first().waitFor({ timeout: 10_000 }).catch(() => undefined);
  if ((await row.count()) !== 1) throw new Error(`publish: ${await row.count()} rows for “${label}” in ${group}`);
  await click(row, { after: 500 });
  await panel.getByRole('button', { name: 'Publish 1 selected', exact: true }).waitFor({ timeout: 10_000 });
  await click(publish, { after: 200 });
  // Gone, and every other change still waiting. A failed read is "not yet":
  // it says nothing of what was published.
  for (let i = 0; ; i++) {
    const now = await pendingChanges();
    if (now) {
      const missing = Object.keys(before).filter((key) => key !== pointer && !(key in now));
      if (missing.length) throw new Error(`publish: also published ${missing.map((key) => before[key].label ?? key).join(', ')}`);
      if (!own(now).length) {
        log(`publish: ${label} (${type} ${id}), ${Object.keys(now).length} other changes left waiting`);
        break;
      }
    }
    if (i >= 120) throw new Error(`publish: ${label} (${type} ${id}) is still waiting`);
    await sleep(500);
  }
  return panel;
}

async function closeReview() {
  const panel = page.getByTestId('canvas-publish-reviews-content');
  if (await panel.isVisible()) {
    await click(panel.getByLabel('Close'), { after: 300 }).catch(() => undefined);
  }
  await panel.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Content of the demo site, found by path (the content API names each entity)
// ---------------------------------------------------------------------------

const PATHS = {
  home: '/',
  ourStory: '/about',
  privacy: '/privacy',
  visit: '/visit',
  sourcing: '/about/sourcing',
  guji: '/shop/guji-natural-ethiopia',
  kiambu: '/shop/kiambu-aa-kenya',
  kallio: '/visit/kallio',
  punavuori: '/visit/punavuori',
  latte: '/events/latte-art-evening',
  pourOver: '/brew-guides/cone-pour-over',
  barista: '/careers/barista-halla-kallio',
};

/** Fetches JSON from the site inside a page, so it takes the page's route and cookies. */
async function getJson(p, path) {
  return p.evaluate(async (url) => {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res.json();
  }, path);
}

async function resolveIds(p) {
  const ids = {};
  for (const [name, path] of Object.entries(PATHS)) {
    ids[name] = Number((await getJson(p, `/canvas/content-api?requestUri=${encodeURIComponent(path)}`)).route.entity.id);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Scenes
// ---------------------------------------------------------------------------

let scene = { id: 'S00' };
let IDS;
let loginCookies = [];

const TITLE_CARD = `<img src="${LOGO}" alt=""><h1>Canvas Metatag</h1><h2>Search, sharing and structured data for Drupal Canvas</h2><div class="rule"></div><p>Shown on Halla Coffee Roasters, a fictional Helsinki roaster</p>`;
const END_CARD = `<h1 style="font-size:72px">Canvas Metatag</h1><ul>
<li>Pages share and show in search with nothing set up.</li>
<li>Link a template once, and every item fills itself in.</li>
<li>Checks say what to fix, in plain words.</li>
<li>Products, places, events, recipes, jobs, breadcrumbs, publisher.</li>
<li>One head for Drupal pages and headless frontends.</li></ul>
<p>drupal.org/project/canvas_metatag</p>`;

const SCENES = [
  {
    id: 'S01',
    title: 'Title card',
    async run() {
      await go('/');
      await page.waitForLoadState('load');
      await ov('card', TITLE_CARD, 0);
      await sleep(300);
      marks.push({ name: 'start', t: Date.now() });
      await pause(7500);
    },
  },
  {
    id: 'S02',
    title: 'The site as visitors see it',
    async run() {
      const k = 'The demo site';
      await ov('card', '', 900);
      await pause(900);
      await moveTo(1500, 560, 800);
      // On the visitor site captions sit in a corner, over a photo, and are
      // gone while the page scrolls: never over its copy, a name or a price.
      await say('Halla Coffee Roasters: a fictional Helsinki roaster with two cafés.', { kicker: k, pos: 'br' });
      await hideCaption();
      const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      await scrollTo(Math.min(height, 1100), 3200);
      await pause(400);
      await scrollTo(Math.min(height, 2700), 3400);
      await pause(500);
      await scrollTo(0, 1500);
      await say('A shop, cafés, events, brew guides and a journal.', { kicker: k, pos: 'br' });
      // Along the menu that lists them, to the shop.
      const menu = page.locator('header, nav').first();
      for (const name of ['Brew guides', 'Journal', 'Events', 'Visit us']) {
        await hover(menu.getByRole('link', { name, exact: true }).first(), 520);
        await pause(260);
      }
      await settle();
      await click(menu.getByRole('link', { name: 'Shop', exact: true }).first(), { after: 300 });
      await page.waitForLoadState('load');
      await say('Every page and every kind of content is laid out in Canvas.', { kicker: k, pos: 'tr' });
      await hover(page.getByRole('link', { name: /Guji Natural/ }).first(), 900);
      await hideCaption();
      await scrollTo(560, 1400);
      await click(page.getByRole('link', { name: /Guji Natural/ }).first(), { after: 300 });
      await page.waitForLoadState('load');
      await pause(1800);
    },
  },
  {
    id: 'S03',
    title: 'Nothing set up, already good',
    async run() {
      const k = 'Zero configuration';
      await cover(k, 'Nothing set up, and already in shape');
      await page.context().addCookies(loginCookies);
      await openPage(IDS.ourStory);
      await rest({ visible: true });
      await uncover();
      await say('Open any page in Canvas, then SEO.', { kicker: k, pos: 'top' });
      await openSeo();
      const preview = seo().getByTestId('seo-search-preview');
      await say('Nothing is typed for this page, and it is already in shape.', { kicker: k, pos: 'top' });
      await spot(preview, 2400);
      await say('The title follows the page, with the site name as its ending.', { kicker: k, pos: 'top' });
      await spot(seo().locator('.seo-field[data-path="title"]'), 2000);
      await say('The description is drawn from the page’s own text.', { kicker: k, pos: 'top' });
      await spot(seo().locator('.seo-field[data-path="description"]'), 2000);
      await tab('Social');
      await say('Shared links get a 1200 × 630 image from the page.', { kicker: k, pos: 'top' });
      await spot(seo().getByTestId('seo-social-preview'), 2400);
      // Privacy: a page of text with no image at all, opened directly (the
      // page navigator lists the home page by its system path).
      await veil();
      await openPage(IDS.privacy);
      await openSeo({ quiet: true });
      await quietTab('Social');
      const card = seo().getByTestId('seo-social-preview');
      await card.locator('.seo-social-image img').first().waitFor({ timeout: 30_000 });
      await pause(300);
      await uncover();
      await say('No image on the page? A card is drawn from its title and the logo.', { kicker: k, pos: 'top' });
      await spot(card, 2600);
      await spot(seo().locator('.seo-field[data-path="social.image"] .seo-image-name'), 1600);
    },
  },
  {
    id: 'S04',
    title: 'The publisher, in one sentence',
    async run() {
      const k = 'Site settings';
      await cover(k, 'Who publishes the site');
      // On the home page, with the dialog's Site scope (scope menu › Site)
      // chosen under the card: the home page's own rows are not this scene.
      await openPage(IDS.home);
      await openSeo({ quiet: true });
      await seo().getByRole('button', { name: /^(This page|Every \w+|Site)$/ }).click();
      await seo().getByRole('menuitemradio', { name: 'Site', exact: true }).click();
      await seo().getByRole('button', { name: 'Site', exact: true }).waitFor({ timeout: 30_000 });
      await rest();
      await sleep(800);
      await uncover();
      await say('Site settings say who publishes the site, read back in one sentence.', { kicker: k, pos: 'top' });
      const stage = seo().locator('.seo-stage').filter({ hasText: 'Publisher' });
      await spot(stage, 3000);
      await say('The legal name is proposed from the footer’s copyright line.', { kicker: k, pos: 'top' });
      const row = btn('Business and contact');
      if ((await row.getAttribute('aria-expanded')) !== 'true') await click(row, { after: 700 });
      const legal = seo().locator('.seo-field[data-path="identity.legal_name"]');
      await spot(legal, 1800);
      await click(legal.getByRole('button', { name: /^Use “.+” as the legal name$/ }), { after: 1000 });
      await say('Pages without an image share a card in the colours of the logo.', { kicker: k, pos: 'top' });
      const sample = seo().getByRole('radiogroup', { name: 'Sample' });
      await click(sample.getByRole('radio', { name: 'Page without image' }), { after: 800 });
      await spot(sample.locator('xpath=..'), 2800);
      await say('Saved once, it applies to every page.', { kicker: k, pos: 'top' });
      // The bar that says so, and its Save button, in sight before the click.
      const bar = seo().locator('.seo-bar');
      await spot(bar, 2000);
      await click(bar.getByRole('button', { name: /^Save( and apply)?$/ }), { after: 300 });
      await bar.waitFor({ state: 'hidden', timeout: 30_000 });
      await pause(500);
      // The payoff: the saved legal name.
      await say('Saved, and live on every page: Halla Coffee Oy is the legal name.', { kicker: k, pos: 'top' });
      await spot(legal, 2600);
    },
  },
  {
    id: 'S05',
    title: 'Every product, linked once',
    async run() {
      const k = 'Content templates';
      await cover(k, 'Every product, set up once');
      await openTemplate('product', IDS.guji);
      // The dialog open on its Schema tab under the card: never filmed empty.
      await openSeo({ quiet: true });
      await quietTab('Schema');
      await btn('What this page is').waitFor({ timeout: 30_000 });
      await uncover();
      await say('Set up once for every product, in the product’s template.', { kicker: k, pos: 'top' });
      await spot(btn('Every Product'), 1600);
      await say('Say what the page is, in plain words: a product.', { kicker: k, pos: 'top' });
      await click(btn('What this page is'), { after: 900 });
      await click(seo().getByRole('radio', { name: 'A product' }), { after: 700 });
      await click(btn('Change to a product'), { after: 900 });
      await say('Price and stock link to the product’s own fields.', { kicker: k, pos: 'top' });
      await linkTo('Price', /^Price, /);
      await click(seo().getByRole('combobox', { name: 'Bought on this page', exact: true }), { after: 600 });
      await click(seo().getByRole('option', { name: 'No', exact: true }), { after: 700 });
      await click(seo().getByRole('button', { name: 'More details' }), { after: 800 });
      await linkTo('Availability', /^Stock, /);
      await linkTo('SKU', /^SKU, /);
      const stage = seo().getByRole('region', { name: 'Understood as' });
      await stage.scrollIntoViewIfNeeded();
      await say('It reads back what search engines will understand.', { kicker: k, pos: 'top' });
      await spot(stage, 3400);
      await say('Another product: its own price and stock. Nothing retyped.', { kicker: k, pos: 'top' });
      await previewNode('product', IDS.kiambu);
      await stage.scrollIntoViewIfNeeded().catch(() => undefined);
      await spot(seo().getByRole('region', { name: 'Understood as' }), 3200);
      await say('Publish the template, and every product page carries it.', { kicker: k, pos: 'top' });
      await publishShown();
      await pause(1600);
      await closeReview();
    },
  },
  {
    id: 'S06',
    title: 'Checks catches a mistake',
    async run() {
      const k = 'Checks';
      await cover(k, 'A mistake, caught in plain words');
      await openPage(IDS.visit);
      await openSeo({ quiet: true });
      const preview = seo().getByTestId('seo-search-preview');
      await preview.waitFor({ timeout: 30_000 });
      await uncover();
      await say('An editor adds the shop name to the title, out of habit.', { kicker: k, pos: 'top' });
      const title = seo().getByRole('textbox', { name: 'Title', exact: true });
      await click(title, { after: 300 });
      // The page's own heading, so the repeat is the only thing wrong.
      await type('Visit us | Halla Coffee Roasters');
      await pause(900);
      await spot(preview, 2400);
      await say('Checks spots the repeat, and says what to do about it.', { kicker: k, pos: 'top' });
      await click(seo().getByRole('button', { name: /^Checks/ }), { after: 900 });
      const panel = seo().getByRole('region', { name: 'Checks', exact: true });
      await panel.getByText('Remove the repeated site name').first().waitFor({ timeout: 60_000 });
      await spot(panel.getByRole('listitem').filter({ hasText: 'Remove the repeated site name' }).first(), 2600);
      await click(panel.getByRole('button', { name: 'Remove the repeat', exact: true }), { after: 300 });
      // The bar's "Repeat removed · Undo": the caption waits for it.
      const done = seo().locator('.seo-bar').filter({ hasText: 'Repeat removed' }).first();
      await done.waitFor({ timeout: 30_000 });
      await say('One click fixes it, with Undo beside it.', { kicker: k, pos: 'top' });
      await spot(done, 2200);
      const clear = panel.getByText('Nothing to fix', { exact: true }).first();
      await clear.waitFor({ timeout: 30_000 });
      await say('Nothing left to fix.', { kicker: k, pos: 'top' });
      await spot(clear, 1800);
      await click(btn('Back'), { after: 900 });
      await spot(preview, 2000);
      await say('Publish, and the fixed title is live.', { kicker: k, pos: 'top' });
      await publishShown();
      await pause(1400);
      await closeReview();
      await pause(600);
    },
  },
  {
    id: 'S07',
    title: 'A café is a place',
    async run() {
      const k = 'Places';
      await cover(k, 'A café, with its address');
      await openTemplate('venue', IDS.kallio);
      await openSeo({ quiet: true });
      await quietTab('Schema');
      await prop('address').waitFor({ timeout: 30_000 });
      await uncover();
      await say('Each café page describes a café.', { kicker: k, pos: 'top' });
      await spot(seo().getByRole('region', { name: 'Understood as' }), 2000);
      await say('The address comes from the Address field.', { kicker: k, pos: 'top' });
      await spot(prop('address'), 2200);
      await say('Opening hours are set once, for every café.', { kicker: k, pos: 'top' });
      await spot(prop('openingHoursSpecification'), 2000);
      await say('Preview the other café: its own address fills in.', { kicker: k, pos: 'top' });
      await previewNode('venue', IDS.punavuori);
      await spot(prop('address'), 2400);
    },
  },
  {
    id: 'S08',
    title: 'An event at a café',
    async run() {
      const k = 'Events';
      await cover(k, 'An event at a café');
      await openTemplate('event', IDS.latte);
      await openSeo({ quiet: true });
      await quietTab('Schema');
      await prop('location').waitFor({ timeout: 30_000 });
      await uncover();
      await say('Every event points at the café it is held at.', { kicker: k, pos: 'top' });
      await spot(prop('location'), 2200);
      await say('The venue’s name and city come from that café’s page.', { kicker: k, pos: 'top' });
      await spot(seo().getByRole('region', { name: 'Understood as' }), 2600);
      await tab('Search');
      await say('Titles can mix words and fields, such as the city.', { kicker: k, pos: 'top' });
      // compose.spec.ts composeByKeyboard: focus the box, End opens it for
      // typing. Only the city: with the date too, the title is cut off in
      // search results.
      const box = seo().getByRole('combobox', { name: 'Title', exact: true });
      await hover(box);
      await box.focus();
      await pause(300);
      await key('End');
      await seo().getByRole('textbox', { name: 'Title', exact: true }).waitFor({ timeout: 10_000 });
      await type(' in ');
      await type('{');
      await pause(500);
      await type('city');
      await pause(900);
      await key('Enter', 600);
      await seo().locator('body').evaluate(() => document.activeElement?.blur());
      await rest();
      await pause(800);
      await spot(seo().getByTestId('seo-search-preview'), 2800);
      await say('Publish the template, and every event title follows it.', { kicker: k, pos: 'top' });
      await publishShown();
      await pause(1400);
      await closeReview();
      await pause(400);
    },
  },
  {
    id: 'S09',
    title: 'Recipes and jobs',
    async run() {
      const k = 'Recipes and jobs';
      await cover(k, 'Brew guides, jobs and more');
      await openTemplate('recipe', IDS.pourOver);
      await openSeo({ quiet: true });
      await quietTab('Schema');
      await prop('recipeIngredient').waitFor({ timeout: 30_000 });
      await uncover();
      await say('Brew guides read as recipes.', { kicker: k, pos: 'top' });
      await spot(seo().getByRole('region', { name: 'Understood as' }), 2200);
      await say('Ingredients and steps come from their fields, in order.', { kicker: k, pos: 'top' });
      await spot(prop('recipeIngredient'), 2200);
      await spot(prop('recipeInstructions'), 1800);
      await veil();
      await openTemplate('job_posting', IDS.barista);
      await openSeo({ quiet: true });
      await quietTab('Schema');
      await seo().getByRole('region', { name: 'Understood as' }).waitFor({ timeout: 30_000 });
      await uncover();
      await say('Job postings, people and articles work the same way.', { kicker: k, pos: 'top' });
      await spot(seo().getByRole('region', { name: 'Understood as' }), 3000);
    },
  },
  {
    id: 'S10',
    title: 'Breadcrumbs from the site structure',
    async run() {
      const k = 'Breadcrumbs';
      await cover(k, 'From the site’s own structure');
      await openPage(IDS.sourcing);
      await openSeo({ quiet: true });
      await quietTab('Schema');
      const understood = seo().getByRole('region', { name: 'Understood as' });
      const line = understood.locator('[data-line^="breadcrumb|"]');
      await line.waitFor({ timeout: 30_000 });
      await pause(300);
      await uncover();
      await say('Every page says where it sits, from the site’s own structure.', { kicker: k, pos: 'top' });
      await spot(line, 2400);
      await say('Drupal builds the trail. No breadcrumb block needed.', { kicker: k, pos: 'top' });
      // The trail itself: the graph's BreadcrumbList, named by its crumbs.
      await click(understood.getByRole('button', { name: 'Code', exact: true }), { after: 1000 });
      const output = seo().getByRole('region', { name: 'Output', exact: true });
      const trail = output.getByRole('list', { name: 'Structured data' }).getByRole('listitem').filter({ hasText: 'BreadcrumbList' }).first();
      await trail.waitFor({ timeout: 30_000 });
      await say('Home › Our story: the trail above this page, as search engines read it.', { kicker: k, pos: 'top' });
      await spot(trail, 3400);
    },
  },
  {
    id: 'S11',
    title: 'The output, for Drupal and headless',
    async run() {
      const k = 'Output';
      await cover(k, 'For Drupal pages and headless frontends');
      await openTemplate('product', IDS.guji);
      await openSeo({ quiet: true });
      await quietTab('Schema');
      await seo().getByRole('region', { name: 'Understood as' }).waitFor({ timeout: 30_000 });
      await uncover();
      await click(btn('Code'), { after: 1000 });
      const output = seo().getByRole('region', { name: 'Output', exact: true });
      await say('One structured data graph per page.', { kicker: k, pos: 'top' });
      await spot(output.getByRole('list', { name: 'Structured data' }), 2600);
      await say('Product, page, breadcrumb and publisher, all linked.', { kicker: k, pos: 'top' });
      await click(output.getByRole('button', { name: 'Show JSON-LD', exact: true }), { after: 1000 });
      await spot(output.getByRole('group', { name: 'Structured data JSON' }), 2600);
      await cover('Headless', 'The content API');
      await go(`/canvas/content-api?requestUri=${encodeURIComponent(PATHS.guji)}`);
      await page.waitForLoadState('load');
      // The response as a JSON viewer shows it: pretty-printed, tags one per
      // line, the page's own markup (`content`) folded.
      await page.evaluate(() => {
        const data = JSON.parse(document.body.innerText);
        const J = (v) => JSON.stringify(v);
        const list = (items, indent) => items.map((item, i) => `${indent}${J(item)}${i < items.length - 1 ? ',' : ''}`).join('\n');
        const graph = (data.head.script ?? []).map((s) => JSON.stringify(s, null, 2).replace(/\n/g, '\n      ')).join(',\n      ');
        const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const html = [
          `<span class="dim">GET /canvas/content-api?requestUri=${esc(data.route?.requestUri ?? '')}</span>`,
          '',
          '{',
          '  "content": <span class="dim">{ … the page, for the frontend to render }</span>,',
          `<span id="bc">  "breadcrumb": [\n${esc(list(data.breadcrumb ?? [], '    '))}\n  ],</span>`,
          '  "head": {',
          `<span id="ht">    "title": ${esc(J(data.head.title))},</span>`,
          `<span id="hm">    "meta": [\n${esc(list(data.head.meta, '      '))}\n    ],</span>`,
          `    "link": [\n${esc(list(data.head.link, '      '))}\n    ],`,
          `<span id="hs">    "script": [\n      ${esc(graph)}\n    ]</span>`,
          '  }',
          '}',
        ].join('\n');
        document.head.innerHTML = '<meta charset="utf-8"><title>Content API</title>';
        document.body.innerHTML = `<pre>${html}</pre>`;
        const style = document.createElement('style');
        style.textContent = `body{margin:0;background:#fbf8f3} pre{margin:0;padding:48px 64px 220px;font:16px/1.55 ui-monospace,Menlo,monospace;color:#2b1d14;white-space:pre-wrap;word-break:normal;overflow-wrap:normal} .dim{color:#8a7565} #bc,#ht,#hm,#hs{display:inline-block}`;
        document.head.appendChild(style);
      });
      await sleep(300);
      await uncover();
      await say('Headless frontends get the same head as JSON, from the content API.', { kicker: k });
      if (DRY) await shot('json');
      await pause(800);
      await spot(page.locator('#bc'), 2400, { point: false });
      await spot(page.locator('#hm'), 2600, { point: false });
      const top = await page.locator('#hs').evaluate((el) => el.getBoundingClientRect().top + scrollY - 120);
      await scrollTo(top, 2400);
      await pause(500);
      await spotOn(page.locator('#hs'), false);
      if (DRY) await shot('json');
      await pause(2800);
      await spotOff();
    },
  },
  {
    id: 'S12',
    title: 'Summary',
    async run() {
      await hideCaption();
      await ov('card', END_CARD, 900);
      await pause(9500);
    },
  },
];

// ---------------------------------------------------------------------------
// Warm-up: every derivative and share card exists before the camera rolls
// ---------------------------------------------------------------------------

async function warm(context) {
  const p = await context.newPage();
  const seen = new Set(['/']);
  const queue = ['/'];
  while (queue.length && seen.size < 120) {
    const path = queue.shift();
    try {
      await p.goto(HOST + path, { waitUntil: 'load', timeout: 60_000 });
      const links = await p.evaluate(async () => {
        for (const img of document.images) img.loading = 'eager';
        await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 15000); }))));
        return [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0]);
      });
      for (const href of links) {
        if (href && !seen.has(href) && !/^\/(user|canvas|admin|sites|core)/.test(href)) {
          seen.add(href);
          queue.push(href);
        }
      }
    } catch (e) {
      log('warm: failed', path, String(e).split('\n')[0]);
    }
  }
  log(`warm: ${seen.size} front-end pages`);
  page = p;
  for (const id of [IDS.home, IDS.ourStory, IDS.privacy, IDS.visit, IDS.sourcing]) {
    await openPage(id);
  }
  for (const [bundle, id] of [['product', IDS.guji], ['product', IDS.kiambu], ['venue', IDS.kallio], ['venue', IDS.punavuori], ['event', IDS.latte], ['recipe', IDS.pourOver], ['job_posting', IDS.barista]]) {
    await openTemplate(bundle, id);
  }
  // The share cards drawn for pages without an image.
  for (const id of [IDS.ourStory, IDS.privacy]) {
    await openPage(id);
    const launcher = p.getByTestId('canvas-primary-panel').getByRole('button', { name: /SEO/ });
    if (!(await launcher.isVisible())) await p.getByTestId('canvas-side-menu').getByLabel('Extensions').click();
    await launcher.click();
    await seo().getByRole('tab', { name: 'Social', exact: true }).click();
    await seo().getByTestId('seo-social-preview').locator('img').first().waitFor({ timeout: 60_000 }).catch(() => undefined);
    await sleep(1500);
  }
  await p.close();
  log('warm: editor pages and templates');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function newContext(browser, options = {}) {
  const context = await browser.newContext({ viewport: VIEW, ignoreHTTPSErrors: true, locale: 'en-GB', ...options });
  if (PUBLIC_HOST) {
    await context.route(`${HOST}/**`, async (route) => {
      const request = route.request();
      const url = SITE + request.url().slice(HOST.length);
      const response = await route.fetch({ url, headers: { ...request.headers(), forwarded: `host=${PUBLIC_HOST};proto=https` }, maxRedirects: 0 });
      await route.fulfill({ response });
    });
  }
  return context;
}

async function login(browser) {
  let path = process.env.DEMO_LOGIN_PATH ?? '';
  if (!path && DRUSH) {
    path = new URL((await drush('user:login', '--uid=1', '--no-browser')).trim()).pathname;
  }
  if (!path) throw new Error('Set DEMO_LOGIN_PATH (from drush user:login) or DEMO_DRUSH');
  const context = await newContext(browser);
  const p = await context.newPage();
  await p.goto(HOST + path);
  if (/\/user\/reset\//.test(p.url())) throw new Error('The login link did not sign in: get a fresh one with drush user:login');
  return { context, p };
}

(async () => {
  const browser = await chromium.launch({ args: PUBLIC_HOST ? [`--host-resolver-rules=MAP ${PUBLIC_HOST} 127.0.0.1`] : [] });
  let context;
  let failed = null;
  const keep = flag('keep');
  try {
    // 1. Snapshot what the recording changes, and start from it.
    if (DRUSH) {
      const snap = await php(SNAPSHOT_PHP);
      if (!existsSync(SNAPSHOT_FILE)) writeFileSync(SNAPSHOT_FILE, JSON.stringify(snap, null, 1));
      else log('snapshot: kept the one from an earlier run', SNAPSHOT_FILE);
      await restore();
      // The Product template starts undescribed, to be set up on camera.
      const prepared = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8')).templates[PRODUCT];
      const cleared = structuredClone(prepared);
      delete cleared.third_party_settings?.canvas_metatag?.values?.schema;
      if (cleared.third_party_settings?.canvas_metatag?.values && !Object.keys(cleared.third_party_settings.canvas_metatag.values).length) {
        delete cleared.third_party_settings.canvas_metatag;
      }
      await php(WRITE_PHP, { templates: { [PRODUCT]: cleared } });
      log('prepared: the Product template has no structured data');
    } else {
      log('DEMO_DRUSH not set: nothing is snapshotted or restored');
    }

    // 2. Sign in, find the content, warm up.
    const { context: admin, p: adminPage } = await login(browser);
    loginCookies = await admin.cookies();
    IDS = await resolveIds(adminPage);
    log('ids', JSON.stringify(IDS));
    if (!flag('no-warm')) await warm(admin);
    await admin.close();

    // 3. Record.
    mkdirSync(join(OUT, DRY ? 'dry' : 'raw'), { recursive: true });
    context = await newContext(browser, DRY ? {} : { recordVideo: { dir: join(OUT, 'raw'), size: VIEW } });
    await context.addInitScript(overlay, { fonts: FONTS });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    page = await context.newPage();
    video0 = Date.now();
    page.on('pageerror', (e) => log('page error:', String(e).split('\n')[0]));
    for (const s of SCENES) {
      if (only && !only.includes(s.id) && !['S01'].includes(s.id)) {
        if (s.id === 'S02') await ov('card', '', 0);
        if (s.id === 'S03') await page.context().addCookies(loginCookies);
        continue;
      }
      scene = s;
      marks.push({ name: s.id, title: s.title, t: Date.now() });
      log('scene', s.id, s.title);
      await s.run();
    }
    marks.push({ name: 'end', t: Date.now() });
  } catch (e) {
    failed = e;
    log('FAILED in', scene.id, String(e).split('\n').slice(0, 3).join(' | '));
    if (page) await page.screenshot({ path: join(OUT, `failed-${scene.id}.png`) }).catch(() => undefined);
  } finally {
    const videoPath = page && !DRY ? await page.video()?.path() : null;
    if (context) await context.close();
    await browser.close();
    if (DRUSH && !keep) {
      await restore().then(() => rmSync(SNAPSHOT_FILE, { force: true })).catch((e) => { log('RESTORE FAILED', String(e)); failed ??= e; });
    }
    writeFileSync(join(OUT, 'marks.json'), JSON.stringify({ video0, videoPath, marks, cuts }, null, 1));
    if (videoPath && !failed) await encode(videoPath);
  }
  if (failed) process.exit(1);
})();

/** H.264 mp4 from the raw video: from the title card on, without the cuts; a poster from the title card. */
async function encode(raw) {
  const sec = (t) => (t - video0) / 1000;
  const start = marks.find((m) => m.name === 'start');
  const drop = [[0, start ? Math.max(0, sec(start.t) - 0.15) : 0], ...cuts.map(([a, b]) => [sec(a), sec(b)])].filter(([a, b]) => b > a);
  /** A time of the raw video on the cut one. */
  const onCut = (t) => t - drop.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, t) - a), 0);
  const keep = drop.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+');
  const mp4 = join(OUT, 'canvas-metatag-demo.mp4');
  const poster = join(OUT, 'poster.png');
  log('encode: dropping', drop.reduce((sum, [a, b]) => sum + b - a, 0).toFixed(1), 's in', drop.length, 'cuts');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', `fps=30,select='not(${keep})',setpts=N/30/TB`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4], { maxBuffer: 1 << 26 });
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '3', '-i', mp4, '-frames:v', '1', poster]);
  const scenes = marks.filter((m) => /^S\d+$/.test(m.name)).map((m) => ({ id: m.name, title: m.title, start: Math.round(onCut(sec(m.t)) * 10) / 10 }));
  scenes[0].start = 0;
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]);
  const result = { video: mp4, poster, duration: Number(stdout.trim()), scenes };
  writeFileSync(join(OUT, 'scenes.json'), JSON.stringify(result, null, 1));
  log('done', JSON.stringify(result));
}
