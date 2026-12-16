# Proposal

## Why

Profiles and Email in Site can follow the links of one component that renders
with the front page. The stored link is
`identity.links.same_as: {source, uuid, props, hosts?}`, plus
`identity.links.email: {source, uuid, prop}`. Three things are wrong with it.

1. **It drops profiles.** Profiles follow a single component instance
   (`extension/src/types.ts:155-159`, `src/Values.php:553-584`). On the demo
   site the footer is two Button components, each linking one network
   profile. The follow menu shows three groups that all read "Links
   in the button on every page" (`extension/src/components/Publisher.tsx:26`,
   `:300-305`). The second profile shows ticked but is not followed (`tickedProps()`,
   `extension/src/publisher.ts:104-109`, ticks every profile link of a
   component that is not followed). The summary says "with a profile on one
   network". Checked on site-4 today: the stored config is
   `links.same_as: {source: region, uuid: ‹one button›, props: [href]}` and
   the front page's `sameAs` lists the first profile only. The field's source reads "From the button"
   (`Publisher.tsx:349-351`), and the legal name reads "The text says …"
   (`Publisher.tsx:615`). Both name a component type the editor can't place.
   (findings `profiles-follow-one-component`, `ambiguous-copy`)
2. **It is a lot of machinery for an optional feature.** `src/Publisher.php`
   (552 lines) keeps the followed values per language in `cache.default` under
   the tag `canvas_metatag:identity`. It recomputes them on every insert,
   update and delete of any entity through `src/Hook/PublisherHooks.php` (44
   lines), and on a theme or Canvas settings save through an event subscriber
   (`Publisher::onConfigSave()`, `:293-297`). It also keeps a second cache
   entry of the tags it read from (`DEPENDS`, `readFrom()`). The dialog side
   is about 270 lines of follow menu and linked box
   (`Publisher.tsx:233-510`), plus the follow logic in `publisher.ts:43-112`
   and `:183-209`. (finding `publisher-follows-footer`)
3. **It stores a component instance UUID in exported configuration.**
   `canvas_metatag.site:identity.links` names an instance of the front page
   or of a page region. A config import onto a site whose regions were built
   separately follows nothing, and nothing says so. Renaming or dropping this
   is free only before the first release.

The parked fix on `origin/spec/follow-every-profile-link` (257af1d) makes
following work across components. It is +2,457/−496 lines. It sits on the
demo commit 30f32af, which is not in HEAD, and it carries a post_update and
recipe hunks. The owner chose decision 4 of the plan, "suggest once, and
delete following". This change does that, and keeps the branch's place words
and URL normalisation.

## What changes

- **Profiles and email no longer follow anything.** They are typed values in
  `canvas_metatag.site:identity`, like every other identity member. A footer
  edit, a region save or a theme switch never changes them, and heads no
  longer depend on the front page, a region or a template for them (the
  `canvas_metatag:identity` tag goes).
- **Site suggests them instead.** For administrators, Site reads the links
  the site renders with the front page, as anonymous visitors see it in the
  site's default language, with the server's existing reader
  (`Publisher::components()`). The suggestion is the profile pages (pages on
  a host in `data/profile-hosts.json`) linked in page regions. When no
  region links one, it is the profile pages linked on the front page. Each
  address is listed once.
  - While the Profiles field holds no text, it says "Every page links
    ‹address› and ‹address›." with "Use these profiles", which types them in
    and focuses the field. With more than ten, Profiles' limit, it names
    them with no button. Nothing is stored until Site is saved.
  - While Email is empty, the first `mailto:` address in page regions, else
    on the front page, is offered the same way, with "Use it", which focuses
    Email.
  - On the demo, "Use these profiles" lists both footer profiles.
- **Place words, not component types.** The suggestions say "Every page
  links …" or "Your home page links …". The legal name proposal says "A
  line on every page says “…”." or "A line on your home page says “…”.".
- **Checks.**
  - The good-to-know identity row ("Search engines know little about who
    runs this site: … no profile link.") names the site's profile links
    while no profile is typed. It offers "Use these profiles" and leads to
    Profiles. It is still never counted.
  - "Match your footer's profiles" (counted, and it linked Profiles to a
    component) is replaced by "Match the profiles your site links", a row to
    improve shown only while Profiles holds an address. It names the site's
    profile links that Profiles misses, and the typed profiles on a host the
    site links a profile on but at an address it doesn't link (a changed
    handle). Its "Use these profiles" adds the missing ones and drops those.
    Typed profiles on other hosts, such as a knowledge base entry, are never
    reported.
- **Deleted.**
  - `src/Hook/PublisherHooks.php`.
  - Publisher's follow methods (`followed`, `linked`, `refresh`,
    `readFrom`, `getSubscribedEvents`, `onConfigSave`, `links`, `isFront`,
    `key`, `ships`, `compute`, `TAG`, `DEPENDS`), its cache and invalidator
    dependencies, and its event subscriber tag. `host()` stays, private,
    because `domain()` uses it.
  - From the dialog's state: each component's instance UUID, label, link
    prop and `offered` flag, and links that are neither profile pages nor
    `mailto:`.
  - `Resolver`'s Publisher dependency.
  - `identity.links` in the config schema, the installed config,
    `Values::cleanIdentity()` and the API answers.
  - The dialog's follow menu, the linked Profiles and Email boxes, and their
    styles and types.
- **Kept, read-only, for administrators.** `Publisher::components()`
  (now `{source, links: [{url, profile, email}], legal}` per component),
  `offered()`, `isProfile()`, `isProfileHost()`, `legalName()` and
  `email()`, and `data/profile-hosts.json`. Editors without
  `administer canvas metatag` no longer receive any of the site's links.

### Out of scope

- Automatic `sameAs` of any kind: nothing is ever emitted that an
  administrator did not save.
- A post_update. No release exists. A stored `identity.links` is ignored on
  read and dropped by the next Site save (design D6).
- Suggesting other identity members (telephone, address) from the site's
  components.
- The tab and label renames of say-where-changes-go (25). The "Sharing" name
  and the logo's move stay there.
- The other alpha1 changes' scope. This change does not touch the
  title-ending menu (1), head-failure handling (2), the post_updates (3),
  the closed proposals (4), packaging and `extension/dist` (5), hand-added
  JSON-LD (7), the headless member (8) or the README split and configure
  page (9).
- No v1 non-goal is reopened.

## Impact

- **Capabilities:**
  - site-seo: two requirements modified (the identity, the legal name),
    three removed, four added.
  - seo-checks: one requirement modified, one removed, two added.
  - head-output: one requirement removed.
  - page-components: one requirement modified (the page's chrome is read
    only by Site's suggestions).
  - seo-dialog has no requirement about following, so it gets no delta
    (design D9).
- **Code:**
  - `src/Publisher.php`, `src/Hook/PublisherHooks.php` (deleted),
    `src/Resolver.php`, `src/Values.php`,
    `src/Controller/ApiController.php`, `canvas_metatag.services.yml`,
    `src/Sources.php` (a comment),
    `config/schema/canvas_metatag.schema.yml`,
    `config/install/canvas_metatag.site.yml`, `data/profile-hosts.json`
    (its comment).
  - `extension/src/publisher.ts`, `extension/src/checks.ts`,
    `extension/src/types.ts`, `extension/src/model.ts`,
    `extension/src/components/Publisher.tsx`,
    `extension/src/components/SiteTab.tsx`,
    `extension/src/components/Field.tsx` (the issue line's description and
    its wait while text is held),
    `extension/src/components/ChecksSheet.tsx` (no Site fix over unsaved
    Site edits), `extension/src/components/Value.tsx` (one filter),
    `extension/src/styles.css`.
- **Tests:**
  - `tests/src/Kernel/IdentityLinkTest.php` becomes `SiteLinksTest.php`.
  - Updated: `tests/src/Unit/PublisherTest.php`,
    `tests/src/Unit/ValuesTest.php`, `tests/src/Kernel/ApiTest.php`,
    `tests/src/Kernel/InstallTest.php`, `tests/src/Kernel/SourcesTreeTest.php`
    (a comment), `extension/src/publisher.test.ts`,
    `extension/src/checks.test.ts`, `extension/src/model.test.ts`,
    `tests/e2e/publisher.spec.ts`, `tests/e2e/constants.ts`.
- **Docs:**
  - README "Profiles" paragraph.
  - ARCHITECTURE §4, §7, the page-components section, §11, §13 and §17
    rows.
  - A new `openspec/decisions.md` item.
  - The open deltas that quote the old text:
    `make-the-module-agent-ready/specs/seo-checks/spec.md` and the
    describe-the-publisher row of `make-value-sources-clear/design.md`.
- **Stored data:** dev sites that follow a component, site-4 among them, emit
  no `sameAs` from it after this change. Their administrator runs `drush
  cr`, then presses "Use these profiles" once and saves, which also drops the
  stale `identity.links`. The PR body says so.
- **Size:** net at least −700 lines outside `openspec/` and `extension/dist`.
