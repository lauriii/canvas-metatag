# Demo video recorder

`record.mjs` records the five-minute Canvas Metatag demo on the Halla Coffee
Roasters demo site (`recipes/canvas_metatag_demo`), so it can be recorded again
after the module or the site changes. It drives a real browser through the
same steps the e2e suite proves (`tests/e2e/fixture.ts` and the `*.spec.ts`
flows), and adds only a visible cursor, click ripples, captions and title cards
on top. It is not a test: the e2e suite only runs `*.spec.ts` files under
`tests/e2e`, so it never picks this script up.

## What it shows

| Scene | What happens |
|---|---|
| Title card | |
| The demo site | The home page, the shop and a product, as a visitor sees them. Captions sit in a corner and are gone while the page scrolls. |
| Zero configuration | Our story with nothing typed: title, description from the page's text, share image; Privacy, a page with no image, gets a card made from its title. |
| Site settings | From the home page: the publisher read back in one sentence, the legal name proposed from the footer, the share card's colours; saved. |
| Content templates | The Product template is described on camera: a product, price and stock linked to fields; Kiambu previews out of stock; published. |
| Checks | Visit us gets the site name typed into its title; Checks says so and removes the repeat, with Undo, leaving nothing to fix; published. |
| Places | The Café template: the address from the Address field, opening hours; the other café previewed. |
| Events | The venue from the café's page; a title composed of words and the city field, short enough to show whole; published. |
| Brew guides, jobs and more | A brew guide read as a recipe; a job posting. |
| Breadcrumbs | The trail of a page under another: the Breadcrumb line, then its BreadcrumbList in Output, with no breadcrumb block placed. |
| Output | The structured data graph and its JSON-LD; the content API's head for headless frontends. |
| Summary card | With where to get the module. |

The demo site starts with nothing for Checks to count on any page (its
profiles follow the footer's Bluesky button), so the only finding on camera is
the one the Checks scene makes.

On camera, the editor shows one SEO screen: a Canvas page's Page data panel
holds one line pointing to SEO, with an "Open SEO" button. The SEO dialog is
opened, and its tab chosen, under a chapter card, so it is never filmed
loading, and the mouse then rests off the launcher. Highlights move the
visible cursor beside what they ring, without hovering it.

## Requirements

- The demo site installed from the recipe (see `recipes/canvas_metatag_demo/README.md`).
- Node and the e2e suite's dependencies: `npm ci` in `tests/e2e` (the script
  loads Playwright from there), and its Chromium
  (`npx playwright install chromium` there).
- `ffmpeg` and `ffprobe` on the `PATH`.
- The site's database must be one you may change: the recording publishes the
  Product and Event templates and the Visit us page, and saves Site settings,
  then puts them all back.

## Run it

```sh
DEMO_BASE_URL=http://halla.ddev.site \
DEMO_PUBLIC_HOST=halla-coffee.example \
DEMO_DRUSH="ddev drush" \
node scripts/demo-video/record.mjs
```

| Variable | |
|---|---|
| `DEMO_BASE_URL` | Required. Where the site answers. |
| `DEMO_PUBLIC_HOST` | Optional. A reserved name to show instead of the site's host, in previews and URLs. Requests to `https://<host>` are routed to `DEMO_BASE_URL` with a `Forwarded` header, which the site must trust: see "Recording under a demo hostname" in the recipe's README. Without it the video shows `DEMO_BASE_URL`'s host. |
| `DEMO_DRUSH` | A command that runs Drush on the site, such as `ddev drush` or a wrapper script. Used to snapshot and restore what the recording changes, to clear Canvas drafts, and for a login link when `DEMO_LOGIN_PATH` is not set. Without it nothing is snapshotted or restored, and the Product template is not cleared first. |
| `DEMO_LOGIN_PATH` | Optional. A one-time login path for user 1, from `drush user:login --no-browser` (only its path is used). |
| `DEMO_OUT_DIR` | Optional. Where the video, the poster and the logs go. Defaults to `canvas-metatag-demo` in the system's temporary folder. Keep it outside the repository. |
| `DEMO_SPEED` | Optional. Multiplies every pause (default 1). |
| `DEMO_DEBUG` | Optional. `1` logs each step. |

Flags:

- `--dry`: no video, pauses at a quarter, and a screenshot at every caption and
  highlight in `<out>/dry`, to check a change quickly.
- `--only=S05,S07`: only these scenes (the title card always runs).
- `--no-warm`: skip the warm-up.
- `--keep`: leave the site as the recording left it.

## What it changes on the site, and how it puts it back

1. **Snapshot.** Before anything else it saves `canvas_metatag.site`, every
   `canvas.content_template.*` config, and the default and latest revision of
   every Canvas page to `<out>/snapshot.json`. If that file is already there
   (an earlier run stopped before it could restore), it restores from it first.
2. **Prepare.** It removes the Product template's structured data, so the
   template can be described on camera, and deletes every Canvas draft (of
   pages, templates and the page template).
3. **Warm-up.** It opens every page of the site once with all images loaded,
   and every editor screen the video uses, so image derivatives and share
   cards exist before the camera rolls (a derivative made while the editor
   renders its preview twice can show as broken once).
4. **Record.** The video saves Site settings and publishes the Product
   template, the Visit us page and the Event template, so each scene starts
   with no changes waiting for review. Each publish selects only the scene's
   page or template in Review changes, and the log names it: a draft the
   recording did not make (of a content item, a region or the brand kit)
   keeps waiting for review.
5. **Restore.** At the end, or when a step fails, it writes back every config
   that differs from the snapshot through the entity API, makes a published
   page's earlier revision the default again and deletes the revisions after
   it, deletes the Canvas drafts, checks that nothing differs any more, and
   removes the snapshot.

## Output

In `DEMO_OUT_DIR`:

- `canvas-metatag-demo.mp4`: H.264, 1920 × 1080, 30 fps, `yuv420p`, CRF 22,
  `faststart`. It starts at the title card. While a chapter card covers a
  screen that is loading, only its first moments are kept; the rest is cut.
- `poster.png`: a frame of the title card.
- `scenes.json`: the duration and each scene's start time in the mp4.
- `raw/`: Playwright's own recording, before the cuts.
- `marks.json`: the timeline the cuts and scene times are computed from.

## When the UI changes

Selectors are the e2e suite's: roles and accessible names from
`tests/e2e/constants.ts`, the dialog's test ids, and `data-path` attributes of
fields. When a spec changes a name, change it here too, then run `--dry` and
look at the screenshots before recording again.
