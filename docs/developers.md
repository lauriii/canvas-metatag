# Canvas Metatag for developers

Headless delivery, the hooks, scripting the dialog, deployment, other
modules and development. What the dialog sets is in
[Using Canvas Metatag](editors.md), and how the module is built in
[ARCHITECTURE.md](../ARCHITECTURE.md).

## Headless delivery

With `canvas_headless`, the same head is the `head` member of the content API
response (`title`, `meta`, `link`, `script`), for published content and for
draft previews of the full view. Addresses in it (the canonical link, `og:url`,
hreflang, every JSON-LD `@id`) use the public address, and the page on Drupal's
own address declares that copy canonical. Image addresses, made share images
included, stay on Drupal, where the files are. When the frontend fetches
Drupal at an address visitors cannot reach (`http://cms:8080`), Checks tell
site administrators so, on a site whose `trusted_host_patterns` checked that
host; without them any visitor could name a host, so none is recorded.

Beside `head`, the response carries the page's breadcrumb trail as
`breadcrumb`: the crumbs of its `BreadcrumbList`, in order, each a `name` and
a `url` on the public address for the site's own pages (a crumb a contributed
builder links to another site keeps its address; `null` for a last crumb
without one). It is an empty list for the front page, a top-level page, a
trail that could not be built, a page whose structured data was left out, and
a page without addresses (a public address no visitor can reach, see
Deployment). Draw the visible trail from it, and it matches the page's own
`BreadcrumbList`. It is always the page's own trail: a trail an editor added
by hand to the structured data is not in it (Checks asks them to remove one
beside the page's own). Canvas's own `context.page.breadcrumbs` is built for
whoever asks, with Drupal's paths: for an editor it can list a parent
visitors cannot see.
`breadcrumb` is the trail visitors and search engines get, on the frontend's
addresses:

```json
"breadcrumb": [
  { "name": "Home", "url": "https://www.example.com/" },
  { "name": "Shop", "url": "https://www.example.com/shop" }
]
```

The member is there only where the module gives the head; everything else in
the response is Canvas's own.

The public address is, in this order: the `canvas_metatag_public_base` setting,
the first configured headless frontend, else the address of the request. The
first frontend is where the editor previews; when visitors use another address
(a preview app on its own host), set it per environment in `settings.php`, so
that a configuration import cannot move it:

```php
$settings['canvas_metatag_public_base'] = 'https://www.example.com';
```

Rebuild caches after changing it. Site › Identity shows the address in use and
where it comes from.

The frontend serves `/` with the front page's head (`requestUri=/`) and
redirects the front page's alias to `/`; it renders `head.script` on the
server, where search engines read it. A frontend that paginates with its own
query parameter sets its own canonical on those pages: the module keeps only
Drupal's `page` parameter, of a listing it can see in the page's components.

The headless head depends on Canvas resolving this module's content
controller. If a Canvas update changes that, the status report shows an error
for "SEO for headless content".

What reaches visitors is the frontend's decision. This is what the Canvas SDK
packages do with `head`:

| Package | What it renders from `head` |
|---|---|
| `@drupal-canvas/headless-next` (`toNextMetadata()`) | Title, description, robots, canonical, hreflang, the card hint, and Open Graph title, description, URL, type, site name and image. It loses `og:image:type`, `og:image:width`, `og:image:height`, `og:image:alt`, `article:published_time`, `article:modified_time` and the JSON-LD, and a page without a description or a canonical keeps its layout's. A test checks that list against the Canvas release it runs on; the recipe below fills the gaps |
| `@drupal-canvas/headless-tanstack-start` (`toTanStackHead()`) | Everything, including JSON-LD. Read in the Canvas 1.x-dev source, not tested |
| `@drupal-canvas/headless-angular` (`CanvasDocumentHead`) | Everything, including JSON-LD. Read in the source, not tested |
| `@drupal-canvas/headless-nuxt`, `@drupal-canvas/headless-astro`, `@drupal-canvas/headless-react` | Nothing by themselves: the app passes `head` to its own head manager. Read in the source, not tested |

### With `@drupal-canvas/headless-next`

Set the app up as the adapter's own README says first (its `withCanvas()`
in the framework's config, and its proxy): the recipe adds to that app. On
the framework's 16.x, a proxy file that only re-exports `canvasMiddleware`
fails the build ("must export a function"); declare the function:

```ts
// proxy.ts
import { canvasMiddleware } from '@drupal-canvas/headless-next/middleware';
import type { NextRequest } from 'next/server';

export default function proxy(request: NextRequest) {
  return canvasMiddleware(request);
}
```

The page's metadata function returns `canvasMetadata(page.head)`, and the
page renders `<CanvasJsonLd head={page.head} />` beside its content:

```tsx
// app/[[...slug]]/page.tsx
import { fetchPage, isPageRedirect } from '@drupal-canvas/headless-next';
import { CanvasComponentTree } from '@drupal-canvas/headless-next/CanvasComponentTree';
import type { Metadata } from 'next';
import { notFound, permanentRedirect, redirect } from 'next/navigation';

import { CanvasJsonLd, canvasMetadata } from '../../canvas-head';

type Props = { params: Promise<{ slug?: string[] }> };

async function load({ params }: Props) {
  const { slug = [] } = await params;
  const page = await fetchPage(`/${slug.join('/')}`);
  if (!page) notFound();
  // Drupal's redirects, as the adapter's README says: 301 and 308 are
  // permanent.
  if (isPageRedirect(page)) {
    const { url, statusCode } = page.redirect;
    if (statusCode === 301 || statusCode === 308) permanentRedirect(url);
    redirect(url);
  }
  return page;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return canvasMetadata((await load(props)).head);
}

export default async function Page(props: Props) {
  const page = await load(props);
  return (
    <>
      <CanvasJsonLd head={page.head} />
      <CanvasComponentTree tree={page.content} context={page.context} />
    </>
  );
}
```

The helper is
[`examples/headless-next/canvas-head.tsx`](../examples/headless-next/canvas-head.tsx).
It is tested with the exact versions in that folder's `package.json`:
`@drupal-canvas/headless-next` 0.8.0, `@drupal-canvas/headless` 0.11.0, the
framework 16.4.6 and React 19.3.0.

<!-- canvas-head.tsx -->
```tsx
import { serializeJsonForHtml, type PageHead } from '@drupal-canvas/headless';
import { toNextMetadata } from '@drupal-canvas/headless-next';
import type { Metadata } from 'next';

// The CMS head is the page's whole head. A member it leaves out means none,
// never "inherit the layout's": a page without a description or a canonical
// gets an empty description and no alternates, not the layout's.

/** The page's metadata: toNextMetadata() plus the rows it drops. */
export function canvasMetadata(head: PageHead): Metadata {
  const metadata = toNextMetadata(head);
  const images: Record<string, string>[] = [];
  const locales: string[] = [];
  const times: Record<string, string> = {};
  for (const { property = '', content = '' } of head.meta ?? []) {
    if (property === 'og:image' || property === 'og:image:url') {
      images.push({ url: content });
    } else if (property.startsWith('og:image:') && images.length > 0) {
      // og:image:width, height, alt, type and secure_url describe the
      // og:image before them.
      const key = property.slice('og:image:'.length);
      images[images.length - 1][key === 'secure_url' ? 'secureUrl' : key] = content;
    } else if (property === 'og:locale:alternate') {
      locales.push(content);
    } else if (property === 'article:published_time') {
      times.publishedTime = content;
    } else if (property === 'article:modified_time') {
      times.modifiedTime = content;
    }
  }
  return {
    ...metadata,
    description: metadata.description ?? '',
    alternates: metadata.alternates ?? null,
    openGraph: {
      ...metadata.openGraph,
      ...(images.length > 0 ? { images } : {}),
      ...(locales.length > 0 ? { alternateLocale: locales } : {}),
      ...times,
    } as Metadata['openGraph'],
  };
}

/** The page's structured data, serialized so that no value ends the script. */
export function CanvasJsonLd({ head }: { head: PageHead }) {
  return head.script?.map((script, index) => (
    <script
      key={index}
      type={script.type}
      dangerouslySetInnerHTML={{ __html: serializeJsonForHtml(script.textContent) }}
    />
  ));
}
```
<!-- /canvas-head.tsx -->

The empty description and the null alternates are there on purpose. The
framework merges metadata page over layout, one member at a time. Without
them, a page whose head has no description keeps the layout's, and the
framework copies it into the share card's description too; a page whose head
has no canonical keeps the layout's, so a layout's
`alternates: { canonical: '/' }` would point it at the home page.

Structured data needs no library. The module's graph already holds the site's
organization or person (`#identity`) and its website (`#website`), so a layout
must not add its own; a frontend that adds other nodes references the module's
`@id`s.

Verification codes, AI use, other tags, the Metatag module's tags and rows a
module adds are plain entries of `head.meta` and `head.link`, in the coupled
order, each an object of its attributes (a feed link with its `type`). A
frontend that maps a fixed set of head keys to its framework's metadata loses
them: render `head.meta` and `head.link` on the server as elements, one per
entry, the way the recipe below renders the gaps.

### With the other packages

Where JSON-LD is not rendered for you, render `head.script` yourself, with the
SDK's serializer, never with plain `JSON.stringify()`:

```tsx
import { serializeJsonForHtml } from '@drupal-canvas/headless';

{page.head.script?.map((script, index) => {
  const json = serializeJsonForHtml(script.textContent);
  return (
    <script
      key={index}
      type={script.type}
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
})}
```

Robots and the canonical link must be in the HTML the server sends. Search
engines do not reliably pick them up when they are added in the browser.

The canonical link is written into `head.link` by this module directly:
Canvas's own head builder drops canonical links, and this one must reach the
frontend.

Notes for Canvas. In the code, places that exist only until Canvas changes are
marked `UPSTREAM(canvas)`; ARCHITECTURE.md lists every ask:

- A head alter hook in the `canvas_headless` head builder would replace this
  module's decorator of the content controller.
- `@drupal-canvas/headless-next` should map `og:image:*` and `article:*`,
  treat an absent description and canonical as none, and export a JSON-LD
  component. Then the recipe above shrinks to `toNextMetadata()` and that
  component, and its example file goes.

## Hooks

[`canvas_metatag.api.php`](../canvas_metatag.api.php) documents the two
hooks, `hook_canvas_metatag_capabilities_alter()` and
`hook_canvas_metatag_head_alter()`. Its "Stable surface" section lists what
a release keeps working; every PHP class is internal and may change in any
release.

## Scripting the dialog

The SEO dialog is a Canvas extension in its own frame, titled "SEO", so a
script that queries Canvas's page finds none of its controls: reach the frame
by its title first. Inside it, roles and accessible names are the supported
hooks, the same ones the module's own tests use. The few `data-testid` and
`data-path` attributes are the module's own and may change without notice.
For example, the description's link menu on a content type's template, from
a browser test:

```ts
const seo = page.frameLocator('iframe[title="SEO"]');
await seo.getByRole('button', { name: 'Change the link for Description' }).click();
const menu = seo.getByRole('dialog', { name: 'Link Description' });
await menu.getByRole('textbox', { name: 'Find a field' }).fill('summary');
await menu.getByRole('group', { name: 'Article' }).getByRole('option', { name: /^Summary, / }).click();
await expect(seo.getByRole('combobox', { name: 'Description', exact: true })).toContainText('Summary');
```

Each group of a link menu is named by its heading: the type's fields under
the type's name, the values the module works out under "Automatic".

## Deployment

- Site settings are the configuration object `canvas_metatag.site`. A content
  type's settings are a third-party setting of its content template. Both
  export and import like any other configuration.
- A configuration import that changes a template's SEO setting discards that
  template's unpublished Canvas draft on the target site, as Canvas does for
  any other change to a template.
- When updating from an earlier version: a content type whose form shows
  its fields in another order than their machine names may now take another
  field for its description or page image (see
  [The three scopes](editors.md#the-three-scopes)). The
  dialog's previews show it before anything is published, and cached pages
  are refreshed when the form changes. An event's organizer was the site
  unless a name was typed; it now is by default on Canvas pages only, so the
  update stores the site as the organizer of every event content type that
  never set one (and of its draft): their heads stay as they were.
- Composed values (release note). No stored value changes, but some output
  does, as fixes: in a template's title, description, social texts and
  free-text details, a text list gives its label instead of its key, a field
  with several values gives every item visitors may see (at most two and
  "and ‹n› more" in a title-like place) instead of its first, and dates and
  numbers can be linked there and read as words. A composition is stored as a
  list of `parts` in the template's configuration: internal configuration that
  frontends never need, because the content API carries the joined head.
  Brace values of earlier releases are now converted whole on templates, but
  only on sites that had not yet run the update; on a site that already did,
  only a database backup has the words it dropped.
- Going back to a release before composed values needs the configuration
  restored from before the update: the earlier schema refuses `parts`, and the
  earlier dialog's first save deletes every composition.
- The status report's "SEO public addresses" row is an error when the public
  address from the setting or the first frontend is plain http or on a host
  visitors cannot reach, such as `http://localhost:3000` (a warning on a
  development copy, and nothing when both are local). Until
  `canvas_metatag_public_base` is set for the environment, pages served on a
  production host leave out what would point there: the canonical,
  `og:url`, hreflang and JSON-LD. A later release replaces both rules with
  addresses per frontend. Drupal's host is a development host when it is
  `localhost`, a loopback address, a name under `.localhost`, `.test` or
  `.invalid`, or under a known local development suffix (listed in
  `Values::isDevelopmentHost()`). Any other name counts as production, a
  name under `.local` (`mysite.local`) included: a local frontend that
  fetches pages from Drupal at an internal name (`http://web`,
  `host.docker.internal`) gets them without those tags, and Drush reports
  the error unless given `--uri`. A value of `canvas_metatag_public_base`
  that is not an absolute http or https address is ignored, and the row
  says so.
- Share images (release note). A site with a default social image keeps
  sharing it ("Use this image" in Site › Sharing), now as a 1200 × 630
  version; a site without one now shares a card made from each page's title.
  The update refreshes cached pages. A Canvas page still named "Untitled
  page" now shares under its first heading, and a cut title keeps its ending.
- The home page (release note). Addresses no longer carry `index.php` when a
  visitor requests `/index.php/…`; `x-default` points at the default
  language's translation; a translation the front page setting does not find
  keeps its own canonical instead of a language root that does not open; a
  paged listing keeps its page in the canonical; the home page's structured
  data says it is about the site; a home page named only "Home" is titled by
  the site. The update refreshes cached pages.
- To keep a staging site out of search engines, override the site setting in
  its `settings.php`. The dialog shows such pages as hidden and says the
  setting comes from outside:

  ```php
  $config['canvas_metatag.site']['values']['robots']['noindex'] = TRUE;
  ```

## Other modules

What this module does, and does not do, beside the modules Drupal sites
pair with it:

- **Simple XML Sitemap.** This module writes no sitemap, and tells no
  sitemap module which pages the SEO dialog hides from search or points
  elsewhere with a canonical. Exclude such pages in the sitemap module's own
  settings.
- **Pathauto.** The canonical, `og:url` and hreflang use the page's current
  address, alias included, so they follow a new alias. Set the front page by
  the page's permanent address (see
  [The home page](editors.md#the-home-page)).
- **Redirect.** This module redirects nothing. A changed alias leaves the
  old address to whatever the site does with it; the canonical names the new
  one.
- **RobotsTxt.** Crawler rules, and an AI-training opt-out for every
  crawler, belong in `robots.txt`. This module never writes it, and offers
  only the page-level AI use choices (see
  [Advanced tags](editors.md#advanced-tags)). A module such as RobotsTxt
  edits the file in the admin UI.
- **AI.** The `canvas_metatag_ai` submodule adds
  `_entity_access: ai_prompt.delete` to the AI module's
  `entity.ai_prompt.delete_form` route, so the Prompt Library's delete form
  also asks for the prompt's own delete access. For a prompt no module
  protects, that is the permission the route already asks for, "Create,
  Edit, and Delete AI Prompts". The submodule's three default prompts can no
  longer be deleted by their address. The change goes once the AI module
  checks this itself.

## Development

The extension is a React app in `extension/`. Its build output in
`extension/dist/` and the asset hashes in `extension/index.html` are committed.

```bash
cd extension
npm install
npm run verify   # Type check, unit tests, forbidden-pattern check, build.
npm run dev      # Rebuild on change.
```

A release follows [RELEASING.md](../RELEASING.md).

Run the PHPUnit tests with Canvas's configuration, from the Drupal root:

```bash
vendor/bin/phpunit --configuration web/modules/contrib/canvas/phpunit.xml.dist \
  web/modules/contrib/canvas_metatag/tests \
  web/modules/contrib/canvas_metatag/modules/canvas_metatag_ai/tests
```

Playwright end-to-end tests live in `tests/e2e/`. Every spec file installs a
seeded site of its own (`tests/src/TestSite/CanvasMetatagTestSetup.php`), so run
them where the Drupal command line and the web server share a file system, for
example inside the web container of a local development site. The `headless`,
`headless-frontend` and `ai` projects need `canvas_headless` with its
dependencies and the `ai` module in the codebase.

```bash
cd tests/e2e
npm install
npx playwright install chromium
DRUPAL_TEST_BASE_URL=https://drupal.example.com npx playwright test
npx playwright test --project=coupled --no-deps page.spec.ts   # One spec.
```

`host-contract` runs first and every other project depends on it;
`--no-deps` skips it. The `headless-frontend` project runs the recipe of
"Headless delivery" on the module's heads, with the packages pinned in
`examples/headless-next`: run `npm ci` there first. Running the recipe needs
Node 22.15 or later (the Canvas SDK asks for 22.19); on an older Node those
tests are skipped locally and fail in CI.
The environment variables, including the one for running Playwright outside the
web container, are listed at the top of `tests/e2e/fixture.ts`.
