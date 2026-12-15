# Product decisions

The product owner's decisions that the open changes in `openspec/changes/`
rely on, recorded on 2026-11-13 and 2026-11-14 for the implementation run.
The product owner asked for everything to be done with high quality and said
"experience needs to be clean even though we're making this more powerful".
Where a change left a decision open, the lead took the recommended option
below.

Each item names the change that implements it, and that change's
`proposal.md` records the decision it relies on. Item numbers are stable:
specs and proposals cite them as "(decisions.md, item N)". Add new items at
the end; never renumber.

The SEO dialog's visual rules (tokens, components, review checklist) are in
`design-system.md`.

1. link-values-to-fields: FULL PLAN (Canvas entity-field prop sources at
   template scope, contained in one Sources class, pinning tests, and a CI
   job against Canvas's development branch). Not the fallback.
2. Naming search engines / platforms in UI copy: NO. Keep neutral wording
   ("In search results", raw tag names in Services). Repo rule stands.
   Documentation links in the rules file may keep their URLs only in a data
   file, never in UI copy. Applies to every change (cited by
   populate-every-schema-type and extend-structured-data-by-id).
3. Reopened README non-goals (record in README "Non-goals" edits):
   - head alter hook for developers (hook_canvas_metatag_head_alter): yes
     (add-advanced-meta-tags);
   - page-level AI directives for the one crawler that reads them, two fixed
     choices: yes (date-sensitive, 1 Feb 2027) (add-advanced-meta-tags);
   - breadcrumb structured data, only where a breadcrumb block shows: yes
     (read-page-components);
   - repeating structured data, only for lists from set-up components or
     multi-value fields mapped by populate-every-schema-type: yes.
   Everything else stays closed (sitemaps, redirects, robots.txt/llms.txt
   management, keyword scoring, bulk editing, per-node overrides, metatag
   import, search-console integration).
4. Front pages the module does not own: no output there (keep closed);
   Checks explains. Revisit later as an opt-in. (add-home-page-defaults)
5. Vague home-page title check: a small per-language word list in a data
   file. (add-home-page-defaults)
6. "Plans for a service" is the default kind for pricing components;
   memberships/subscriptions are not steered to merchant listings.
   (populate-every-schema-type, derive-structured-data-from-components)
7. Components bet (derive-structured-data-from-components): GO, gated on the
   kernel test that component values are read as an anonymous visitor and on
   the budgets: +10 ms warm on page delivery, +300 ms cold on the dialog's
   state route for 20 mapped components, 10,000 nodes for reach.
   Superseded by item 19.
8. Phase order as written (rethink first). The human usability gate (4 of 5
   marketers) cannot run here: replace it with a simulated first-time-user
   walkthrough by an independent agent and record that it is a substitute.
   Applies to every change with a usability gate.
9. AI: never call a paid provider. Kernel and e2e tests use the echo/test
   providers only; any agent-capable test must fail if another provider is
   called. Applies to every change (cited by populate-every-schema-type and
   extend-structured-data-by-id).
10. The automatic main-thing choice for components: default "Ask whoever
    edits the page", never automatic for products.
    (derive-structured-data-from-components)
    Superseded by item 19.
11. Hand-added JSON-LD can be filled as a form or as JSON (product owner,
    2026-11-13: "make it easier to fill the custom json-ld, you should either
    fill as form or as json (if you want to just copy paste)"; plus "take
    inspiration from" a schema editor plugin for another site builder:
    learned from, improved on, never copied or named). Built in
    extend-structured-data-by-id (amended before the workflow reaches it);
    design and review resolution in that change's `design.md`. The lead took
    the recommended option for each question:
    - REOPENS extend's "a visual builder for arbitrary schema.org types" (out
      of scope) and "no schema.org vocabulary at runtime" (non-goal, also in
      rethink): yes, inside the two expert sheets only ("Add your own
      JSON-LD", "Add details"). The main path stays kinds, verdicts and the
      read-back.
    - NARROWS populate's "no general nested-object editor" and "no Add item
      repeater" to the registry's facts.
    - Vocabulary: the site downloads schema.org's release with
      `drush canvas-metatag:vocabulary` (CC BY-SA 3.0, not redistributed);
      the module ships only its own one-line descriptions of documented
      types. No in-dialog download button.
    - Hand-added JSON-LD is stored as written (keys no longer sorted), with a
      re-encode probe, non-finite numbers refused, and the 32 KB cap counted
      minified (64 KB raw).
    - `@type` may be a list of 1-4 types; a schema.org `@context` is accepted
      and left out of the output.
    - Decision 3 ("typed lines of repeating content are never allowed")
      governs the module's own facts only; hand-added JSON-LD may repeat.
    - Field links inside hand-added items on templates: yes, whole values
      only (`{field.x}`, one hop), filled through Sources; images by
      `{media.uuid}`. This reverses link-values' "field names in hand-added
      JSON-LD are no longer filled" for whole values only; mixed text stays
      literal.
    - Module ids are reserved: a hand-added item can't take one and two can't
      share one (refused at save); `#identity`, `#logo`, `#website`,
      `#return-policy` point at the site's own items; a post-update renames
      old collisions without changing any page's output.
    - Rethink's "reviews of your own organization" (G7) narrowed: only the
      identity or an organization matching its address or profiles; an
      employer rating of another company is not flagged.
    - Sheet name stays "Add your own JSON-LD"; Form is the default tab,
      remembered per viewer. No AI on hand-added items (decision 9 stands).
    - Cut to keep it clean: no repair library, no Rename @id or Duplicate,
      no JSON value menu, no cross-page references, no multi-step undo.
      Reach counts for hand-added items come with set-up-types.
12. Strong zero-config sharing defaults (product owner, 2026-11-14: "make
    sure the defaults are really strong ... whenever it's being reference in
    social media etc everything just look good"). Built as the new change
    `strengthen-zero-config-defaults`, inserted right after
    `read-page-components`; design and review resolution in that change's
    `design.md`. The lead took the recommended option for each question:
    - 12.1 REOPENS the README non-goal "image upload or image styles" for
      made share images only: a card drawn from the title and a 1200 x 630
      version of a page's own image, served by a module route. No upload UI,
      no core image styles, no focal point.
    - 12.2 REOPENS the README non-goal `og:locale` (with alternates).
    - 12.3 New installs share a card made from the title; upgraded sites with
      a default image keep "Use this image"; a third choice is "No image".
    - 12.4 A page still named with Canvas's placeholder takes its first
      heading; without one it keeps the placeholder and its own card, never
      the home page's title or card. "Name this page" is fix once published.
    - 12.5 A Canvas page without a description uses its own text after its
      first heading, never text another published page also offers; a node
      with only a long text field gets a description from it.
    - 12.6 Site icons on the owned front page only, while the theme uses
      core's default favicon. Icons on every route and a theme-color tag stay
      out ("head output on routes it does not own" stays closed).
    - 12.7 Bundle open-licence (OFL) fonts, subset; the font family names
      appear in the repo because their licences must ship with them.
    - 12.8 A cut title keeps its ending and loses words from its main part
      (reverses harden-template-scope's "the cut removes the ending").
    - 12.9 Home page (amends add-home-page-defaults, replacing its D10 "no
      home rules"): a vaguely named owned front page is titled "{Site name}"
      plus " | {slogan}" when Drupal has a slogan, its og:title is the same,
      it shares the site card when it has no image, and it falls back to the
      identity description (front page only; the slogan is never a
      description).
    - 12.10 describe-the-publisher: the organization logo falls back to the
      theme's own logo (not core's); Drupal's slogan is the organization's
      `slogan`. No derived alternate name.
    - 12.11 Card look: no host line; a small line only for article, event,
      product, recipe, job posting and person kinds (date without time, the
      kind's own name, a person's job title), none for page-like types, no
      prices or durations; no per-type label setting. Colours stay the
      brand's: text contrast 5.5:1 for titles and 4.5:1 for small text
      (measured), instead of darkening every brand to 7:1.
    - 12.12 Logos: SVG logos give the card's colour and a monogram mark; SVG
      is never rasterised (one engine, no external fetches). Site > Sharing
      asks for a PNG version in words.
    - 12.13 Made images are served by a module route outside the files path
      (no web-server rule), stored, immutable-cached, cards with
      `X-Robots-Tag: noindex`; no lock, no flood control, no cron pruning.
    - 12.14 The dialog stays clean: one Site > Sharing section (two-option
      sample, Logo, Colour in words, "When a page has no image"); the Social
      view shows the real image once; a card is an improve Check only on
      article, event, product and recipe pages.
    - Deferred: theme-color and icons on every route, a CJK/Indic/Thai font
      pack, focal point, hyphenation, a Chat / Feed / Search preview switch
      (offered to refine-seo-dialog).
13. make-the-module-agent-ready (coding agents use the module from a shell)
    - Writes: pages go to the Canvas draft; site and content-type settings
      are stored live so config export sees them; `--to` overrides.
    - Config import / recipes: refuse bad shapes, naming config and path.
    - No installable agent skill for now; commands + README + paste-in block.
    - Preview-only checks (headings, alt text, measured lengths) are listed as
      "not checked" from the shell; revisit after the acceptance run.
    - One change, landing last in the queue (after describe-the-publisher).
14. serve-each-frontend-its-own-addresses (headless frontends on other domains)
    - Every address is built for the frontend rendering the page, never the
      first configured one; a frontend names itself in the content API path.
    - Preview deployments with unknown addresses match configured patterns,
      get `noindex`, and are never stored in shared caches.
    - Images can go through the frontend's own image pipeline, so the Drupal
      host need never appear in public output.
    - No new image member in the content API; the image template covers it.
    - No settings UI; configuration and settings.php, shown in the status
      report.
    - Drupal's own copy keeps a canonical to the first frontend, no `noindex`.
    - A preview pattern match is enough; no preview token required.
    - With several frontends, an unnamed request gets no addresses.
    - Lands last, after make-the-module-agent-ready.
    - Superseded by item 19.
15. close-known-limitations (the README's known limitations)
    - An unpublished media translation moves on to the next image and says
      why; it does not fall back to another translation.
    - An overridden template SEO field shows the value that applies, locked,
      and says where it can be changed.
    - Private and undeclared file systems: an information row in the status
      report, not a warning.
    - A dialog write that crosses a publish is written again once, into a new
      draft.
    - Browser, language and screen-reader coverage is its own change,
      test-in-every-engine-and-language, queued right after.
    - Canvas proposals stay drafts in the change; nothing is posted upstream.
16. complete-the-headless-frontend (feedback from a real headless frontend)
    - The computed values in the link menu are grouped as "Automatic".
    - A status report row for the public address ships here, before
      serve-each-frontend-its-own-addresses.
    - Page addresses on a non-public host are left out on a production-like
      site; plain http on a public host is only reported.
    - The README names no JSON-LD library; the module's graph is complete.
    - The frontend recipe is proved by a contract test plus a manual check.
    - Runs first after the JSON-LD form pause. Superseded by item 17:
      it now lands right after compose-values-from-fields.
    - Built in parallel with compose-values-from-fields and put on top of
      it: the composer's parts of the link menu are finished on that merge
      (the change's proposal, "Built on merge onto
      compose-values-from-fields"). Its amendments are still in
      strengthen-zero-config-defaults, serve-each-frontend-its-own-addresses
      and test-in-every-engine-and-language.
17. compose-values-from-fields (owner: "connect multiple fields or add hard
    coded text"; accepted 2026-11-17, recommended option of every open
    decision taken)
    - A field with several values gives, in text, every item visitors may
      see, joined with the language's list separator; title-like places
      give at most two plus a translatable, plural-aware "and ‹n› more".
      Release note names the changed output; the archived "Ada" scenario is
      reversed.
    - Empty fields: the fixed join rule (design D4), made visible by the
      tint and the "Without ‹Field›" line. No per-chip choice, no fallback
      text.
    - `{` opens the field menu at the caret; `{{` types a brace.
    - No composition inside hand-added JSON-LD; whole-value names only.
    - Editor library: lexical first, then ProseMirror. If neither passes
      the spike's automated criteria, stop and report. Never hand-write a
      contenteditable editor.
    - Screen readers: none on the farm. Phase 3 starts on the automated
      criteria (keys, caret, input-method composition in Chromium, axe,
      accessibility tree snapshots, live-region log). The screen reader
      steps go in the PR body as the owner's merge check; a failure is a
      blocking follow-up before merge.
    - Typed words are shared by all languages, with a good-to-know check
      on multilingual sites.
    - Lands right after extend-structured-data-by-id and before
      complete-the-headless-frontend, superseding item 16's "Runs first
      after the JSON-LD form pause". The amendments to
      complete-the-headless-frontend, strengthen-zero-config-defaults,
      add-advanced-meta-tags, add-home-page-defaults,
      make-the-module-agent-ready, set-up-types-from-templates and
      test-in-every-engine-and-language are in those changes.
18. build-breadcrumbs-from-the-api (owner: "can we not make things like
    breadcrumb more solid by not relying on the block being rendered but by
    having a direct call to the APIs to get the data?"; approved: "do it",
    "implement it"): every page but the front page describes its trail from
    Drupal's breadcrumb builder, whatever renders on it, and the headless
    content API carries the same crumbs as `breadcrumb`. No detection and no
    setting. Supersedes item 3's "only where a breadcrumb block shows".
19. close-deferred-proposals (deep review of 2026-12-13; the review plan's
    decision 18, owner-approved 2026-12-13). Proposals that steer other work
    but will not land before 1.0 are closed. Each one's full text is in git:
    `git show <commit>:openspec/changes/<id>/proposal.md` (and design.md,
    tasks.md, specs/).
    - describe-product-variants-and-returns (5ba1751): killed. Product
      variants and a return policy are merchant-feed work, and Canvas pages
      were left out anyway. `#return-policy` and `#group` are no longer
      module ids, so hand-added items may use them; this ends item 11's
      `#return-policy` short id. Reopen: only by an owner decision naming
      a site that needs it. A return policy would then come back as one
      optional publisher field, not a node of its own.
    - derive-structured-data-from-components (bac9cbf): deferred past 1.0.
      Its payoffs were FAQs (that rich result is retired), plans (no search
      feature of their own) and video, and it costs a config entity and
      component selection through Canvas internals. Items 7 and 10 lapse,
      and so do item 3's "lists from set-up components" and item 6's
      "for pricing components" (its rule that memberships are not steered
      to merchant listings stays). The `c-` id prefix stays reserved.
      Reopen: when video matters, as a Video type on templates linked to
      fields, through set-up-types-from-templates.
    - serve-each-frontend-its-own-addresses (0889cb0): deferred. Nothing on
      a content request names the frontend; that is a canvas_headless gap,
      and the requests for it (U1-U6) are in the folder's design.md. Item 14
      lapses. The README's known limitations about language domains and
      the public-base cache rebuild stay. The README tells a preview
      deployment to send noindex itself. Reopen: when canvas_headless names
      the frontend on content requests, or when a site with several
      frontends or a private CMS asks.
    - link-groups-and-pick-pages (2df72cc): split. "Link all parts to" for
      a reference with separate address fields, and "Link to ‹Reference› ›
      ‹Field›" for a missing part (tasks 1.1-1.3), went to
      set-up-types-from-templates. The two link menu defects (tasks
      4.3-4.4) went to make-value-sources-clear task 3.1. Deferred: the
      page picker on Canvas pages (with its `{node}` value), readings
      ("raw → reading", stacked pairs), decimal fields one reference away,
      and leaving references of another kind out of a reference's menu.
      Reopen: the page picker when an owner decision asks for venue or
      workplace pages on Canvas pages; the rest with
      set-up-types-from-templates or on a user's request.
    - From test-in-every-engine-and-language, deferred: the Firefox and
      WebKit runs and their triage (tasks 1, 5), the CI tiers (task 2),
      the language-domain suite (tasks 3.2, 3.4) and the scripted
      screen-reader pass (task 6). The rest becomes
      test-a-multilingual-site. Reopen: after 1.0, when an editor reports
      an engine or screen-reader defect or CI time allows a nightly run.
    - Frozen for 1.0, reopened by the 1.0 tag:
      - Checks: no new rule without a seo-checks spec change. The
        preview-only heuristics (home-page rules, date matching, writing
        advice) are not extended.
      - No new schema kinds before 1.0, except through
        set-up-types-from-templates.
20. package-for-drupal-org (the review plan's owner decisions 7 and 22,
    2026-12-13), as that change applies them:
    - The SEO dialog is built when a `v` tag is pushed and never committed:
      `extension/dist/` is ignored, and CI's `release` job commits the build
      on top of the tagged commit and pushes the tag without the `v`. A
      copy without the build offers no dialog and says so in the status
      report.
    - The OpenSpec text stays in the repository, export-ignored, so no
      release carries it. Its images are kept only on the development
      mirror's `pr-screenshots` branch, at the same paths; drupal.org's
      repository gets no copy.
    - The fonts stay, under the SIL Open Font License; a question to the
      Licensing Working Group is drafted in the change, not posted.
    - History is not rewritten: the images stay in the commits before it.
    - The dialog bundles only packages under MIT, ISC, 0BSD, BSD-2-Clause or
      BSD-3-Clause, the permissive licences a GPL-2.0-or-later module can
      bundle. Another licence is a decision of the change that brings it.
    - `examples/` is left out of a release, as the plan says. The README
      quotes its one file a site needs, the headless helper, in full.
    Reopen: if drupal.org's packager ignores export-ignore (the first
    tarball has `openspec/`), or if the Licensing Working Group says no to
    the fonts.
