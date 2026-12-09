# Design

## Context

See proposal.md for why. A job posting's `description` is the one registry
prop marked `"html": true` (`data/schema-types.json`). The value emitter in
`SchemaGraph` passes the resolved field value, as stored in the field, to
`SchemaGraph::filterHtml()`, the trust boundary for the only markup the
module emits inside a string. It keeps `p ul ol li br strong em a`, rebuilt
without attributes, except `a`, which keeps its own `href` (read attribute
by attribute) only when `Values::isHttpUrl()` accepts it. Any other `a` is
rebuilt as a bare `<a>`. After the 20,000-character cut, every `<` that does
not start one of the exact rebuilt tags (a bare `a>` among them) is escaped.

The coupled script is JSON-encoded with `<`, `>`, `&`, `'` and `"` as
escapes, so no `href` can end the script element whatever it holds. The
remaining risk is a consumer that renders the description as HTML: a kept
address must not run anything there.

Reproduced on site-4 (anonymous fetch of `/careers/barista-halla-kallio`,
and `filterHtml()` called directly): `mailto:`, `tel:`, `/careers`,
`//example.com/x`, `javascript:` and an `a` with no `href` all came out as
`<a>…</a>`; only `https://example.com/apply` kept its address.

Primary sources read for this design: the job posting structured-data
guidelines of a major search engine (the description is "the full
description of the job in HTML format", a complete representation of the
job; it recognizes `p`, `ul` and `li`, says other tags are safe to include,
and says nothing about links; an email address or phone number on the
posting is an accepted way to apply; the markup must match what the page
shows), schema.org (`description` is Text), and Drupal core's
`filter_protocols` parameter (the schemes core's own HTML filtering keeps:
http, https, ftp, news, nntp, tel, telnet, mailto, irc, ssh, sftp, webcal,
rtsp).

## Goals / Non-Goals

**Goals:** a job description never holds an `a` that links nowhere; the
links a reader needs to apply or learn more (web, email, phone) keep their
address; the trust boundary stays as strict; the module never emits an
address it built itself here.

**Non-Goals:** keeping links anywhere the module emits plain text; making
site paths absolute (proposal, Out of scope); any dialog change.

## Decisions

### D1. Keep safe links, unwrap the rest

A link keeps its `href` when the address is safe (D2); any other `a` loses
the element and keeps its words.

Alternatives:

- **A. Unwrap every link** (drop `a` from the kept tags). Least code, and
  the search feature named above ignores `a` anyway. Rejected: it removes the
  https links kept today, and "email Sanna" loses its only target for every
  other reader of the description.
- **B. Unwrap only the links rejected today.** Small, and ends the empty
  anchor. Rejected: the demo's email link, the finding itself, would still
  lose its address.
- **C. Keep every scheme in core's `filter_protocols`.** Rejected: `ftp:`,
  `news:`, `irc:`, `webcal:` and the like are no way to apply for or read
  about a job, and each one kept is surface at a trust boundary for no
  reader's gain.

### D2. What a safe address is

On the `href` after entity decoding and `trim()` (a browser ignores the
whitespace around an address), in this order:

1. An absolute http(s) address that `Values::isHttpUrl()` accepts (as
   today: a host, no login).
2. `mailto:` followed by a recipient, an address with an `@` and no `?` in
   it: `~^mailto:[^\s@<>"?]+@[^\s<>"?]+(?:\?[^\s<>"]*)?$~iu` (a subject or
   body after `?` is kept; `mailto:?subject=x@y` has no recipient). With
   `u`, `\s` also matches a non-breaking space, so no kept email address
   holds whitespace of any kind.
3. `tel:` followed by a number: `~^tel:\+?[0-9][0-9\s().-]*$~i`.

Everything else is unwrapped: a site path (`/careers`), `javascript:`,
`data:`, protocol-relative `//host`, a fragment (`#pay`), a relative path
(`careers`, `../x`), a query (`?page=2`), other schemes, and an `a` with no
`href`. `mailto:` and `tel:` run nothing in any reader and are in core's own
safe list, so they are as safe to keep as https. The kept address is the
trimmed one, written back with `htmlspecialchars()` in the one exact form
`<a href="…">`, as today. Whitespace runs inside it then collapse to one
space, as everywhere in the description (`tel:+358  40` and a tab or line
break in the number give `tel:+358 40`); the number and its meaning do not
change. A kept email address holds no whitespace, so it never changes.

### D3. Site paths become their words

A link to a page of the site (`/careers`) is unwrapped like any other
address the rule does not keep. Today it is a bare `<a>`, so no address is
lost that the description had.

Alternatives:

- **Join the path onto the public base** (`$ctx['home']`, with the base's
  own path not repeated). Rejected: it adds a second, string-built way to
  make a page address, beside `Resolver::publicUrl()`, which strips Drupal's
  base path rather than the public base's. The two disagree for a site
  served under a path; the queued `serve-each-frontend-its-own-addresses`
  then moves every root-relative path through one builder (language address
  per frontend, trailing slash), and a string join would disagree with that
  too (a body link `/fi/ura` against a canonical on `https://fi.example.com`).
  It also reads the path as stored, while the page shows what the text
  format renders (an entity-link filter stores `/node/6` and shows the
  alias), so the result could be a duplicate or a missing page. A wrong
  absolute address is worse than the link's words.
- **Route the path through Drupal** (`Url::fromUserInput()` and
  `Resolver::publicUrl()`). Rejected for this change: more code in the
  resolver for a string the graph emits, and a language-prefixed path routed
  with its language gets the prefix twice. It belongs with the one address
  builder (Hand-off).

### D4. Unwrap with its close tag

The tag callback keeps the open link (`use (&$open)`): none, kept or
unwrapped. An opening `a` emits `<a href="…">` or nothing; a closing `</a>`
emits `</a>` only when the open link was kept, and leaves none open. A stray
`</a>` (nothing open) is dropped. A link that opens while another is open
first ends that one (`</a>` when it was kept), as a browser reads it: a new
`a` ends the current one. So the description links only the words the page
links (`<a href="https://x.example/">a <a href="#y">b</a> c</a> d` gives
`<a href="https://x.example/">a </a>b c d`), and links are never nested. A
kept link the body never closes (`<p><a href="mailto:…">x</p>`, or a
self-closed `<a … />`) is closed at the end of the description, so the
output never leaves an `a` open. Should the pass fail (a PCRE limit on a huge
body), the description is empty, with no closer added. Every other kept tag
is rebuilt as today.

### D5. Every other `<` is text, in the same pass

The tag callback's pattern gains a second alternative, a lone `<`, which it
escapes as `&lt;`. Removing a tag in a single left-to-right pass could
otherwise join a stray `<` to the text after it
(`<<span>a href="javascript:…">` gave a working `<a href="javascript:…">`,
already so before this change); now no `<` is left for a removal to join.
The escape after the cut stays for a tag the cut splits, and drops its `a>`
alternative: it allows `p ul ol li br strong em` open and closed, `</a>` and
`<a href="…">` only.

### D6. What stays plain text

`Values::fromHtml()`, `Values::items()`, `Publisher::legalName()`,
`Vocabulary`, the plain-text reading of the description in the dialog and
the 2,000-character text values all make text of markup by design (spec:
"Text MUST be plain"; "The module's own texts MUST be normalized as plain
text, except a job description"). A link there keeps its words, which is
what a plain-text value can hold; none emits an empty element. They do not
change, and neither does custom JSON-LD, which is kept as typed.

### D7. Markup with no words is no description

The emitter leaves the description out when the filtered markup holds no
words (tags stripped, entities decoded, only whitespace left):
`<p><a href="/careers"> </a></p>` and `<p></p>` then behave as an empty
field does, and the job's verdict asks for a description. Before, they were
emitted as `<p> </p>` and `<p></p>`, while `<a href="/careers"> </a>` alone
dropped the description; unwrapping links made the first easier to reach.

## Zero-config result

A fresh site (a Mercury-style theme, nothing set up) emits no job posting:
the type is offered on templates only and its description is linked only.
Once a site builder describes a content type's template as a job posting
and links Description to the body, as the demo does, every email, phone and
full web link in the body keeps its address with no setting, and every
other link becomes its words. Nothing is added to the dialog.

## Hand-off

- `serve-each-frontend-its-own-addresses` (queued): its address audit (D6,
  "Every call site the audit found goes through it") should add "site-path
  links in a job description" as a call site, so they can become absolute
  through the one address builder, from the link as the text format renders
  it. This change writes only its own folder, so the line is recorded here
  for whoever revises that change.
- `read-job-descriptions-as-the-head-does` (queued by this change's second
  review): the dialog reads a job description by turning each tag into a
  space, so "jobs@halla-coffee.example ." gets a stray space and list items
  run into the next sentence, while the head's meta description reads it
  right. That change aligns the two readings, and may also fix the head's
  plain-text reading for a lone `<` and comment-split tags (D6 keeps
  `Values` out of this change).

## Risks / Trade-offs

- **A reader that renders the description as HTML gets working email and
  phone links.** That is the intent; neither runs code, and the visible page
  has the same links.
- **Site paths lose their address.** They had none in the output before
  (a bare `<a>`), and the visible page keeps them. Accepted until the
  hand-off above.
- **Links whose address is only made on render are words.** The description
  is read as stored, so a bare email address that a URL filter turns into a
  link on the page stays plain words in the description. Nothing is lost
  that the description had.
- **Some working links are unwrapped:** a `mailto:` whose subject holds a
  literal space (`?subject=Barista application`, where `%20` passes), and a
  `tel:` with letters (`tel:+1-800-FLOWERS`) or an encoded plus
  (`tel:%2B358…`). Their words stay. Accepted: rare in body text, and
  loosening the patterns at a trust boundary for them is not worth it.
- **The cut at 20,000 characters can leave a kept `a` open**, as it can any
  kept tag today. Unchanged: the closing `</a>` for a link the body never
  closed is added before the cut.
- **A link the body never closes ends at the description's end**, not at
  its paragraph's end as the visible page's rendering ends it. A reader that
  renders the description as HTML may link the rest of that text. Accepted:
  the output is balanced, the address is safe, and closing at block ends
  would mis-nest the rare link that wraps a paragraph.
- **Output changes for existing sites:** an unsafe link was `<a>apply</a>`,
  now `apply`, which anyone diffing JSON-LD will see. No reader can follow
  either, so nothing is lost. Cached heads (render and page cache) keep the
  old output until the usual cache rebuild after a deploy; there is no
  saved config, so no update hook is needed.

## Review decisions

From the plan's review:

- **Accepted:** the golden JobPosting graph fixture is named in the tasks
  and gains a `mailto:` and a site-path link; site paths are dropped (D3),
  which also removes the `$home` parameter, the base-path boundary test, the
  public-base scenarios and the accepted `/shop/x` risk; the "as the visible
  page links it" claim is replaced by "as stored in the field" with a Risks
  entry for links made on render; the href is trimmed; the
  component-description claim cites the archived hand-off; cached heads and
  the `tel:`/`mailto:` losses have Risks lines.
- **Moot once site paths are dropped:** the query or fragment right after
  the base path (`/shop?page=2`), non-ASCII site paths failing
  `Values::isHttpUrl()`, a required `$home`, and a kernel test with a public
  base under a path.
- **Not done here, recorded instead:** adding the job-description call site
  to `serve-each-frontend-its-own-addresses` D6. This revision writes only
  this change's folder; see Hand-off.
- **Rejected:** percent-encoding spaces in a `mailto:` query and accepting
  `%2B` in `tel:`. Each widens a pattern at the trust boundary for a rare
  form; the link's words stay, and Risks says so.

From the change's second review:

- **Accepted:** a `mailto:` needs a recipient with no `?` before its `@`
  (D2); a non-breaking space unwraps an email link rather than being
  rewritten; a tab or line break in a phone number is allowed and collapses
  (D2); a new link ends the open one, so a kept link around an unwrapped one
  no longer links words the page does not (D4); a failed pass gives an empty
  description, not a lone `</a>` (D4); markup with no words is left out
  (D7); the scenarios' exact inputs, the self-closed link and the collapsed
  number are pinned in the unit test; the proposal names the lone `<` rule.
- **Handed off:** the dialog's plain-text reading and the head's plain-text
  reading of hostile input, to `read-job-descriptions-as-the-head-does`
  (Hand-off).
