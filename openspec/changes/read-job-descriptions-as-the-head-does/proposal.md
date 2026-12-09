# Proposal

## Why

Found in the review of `keep-links-in-structured-text`, on the demo site's
barista template (SEO dialog, Schema tab, the "Job posting" proof). The
dialog reads a job description as plain text by turning every tag into a
space (`plainText()` in `extension/src/controls.ts`). So an inline element
followed by punctuation gets a stray space, and list items run into the next
sentence:

- "…apply to jobs@halla-coffee.example ." where the page says
  "jobs@halla-coffee.example."
- "…collective agreement Lunch and coffee", "…every week Paid time off".

The head's own plain-text reading of the same body (`Values::fromHtml()`,
which builds the meta description) reads it right: "Apply to
jobs@halla-coffee.example, or call. Lunch and coffee. Paid time off." The
dialog and the head then say different words for one description, and the
dialog's "on the page" comparison of formatted text (`checks.ts`) reads the
stray spaces too. `keep-links-in-structured-text` makes it more common:
every email or phone link in a job description is now an `a` element.

## What Changes

- The dialog reads formatted text (a job description) as the head does:
  inline markup joins its words as written, and the end of a paragraph, list
  item or heading ends a sentence (a full stop unless one is there).
- The Schema tab's value line and the Checks comparison of formatted text
  use that one reading.

## Out of scope

- The head's plain-text reading (`Values::fromHtml()`) does not change, except
  as the hand-off below allows.
- No change to the JSON-LD description, which stays markup.

No README non-goal is reopened.

## Hand-off from keep-links-in-structured-text

The same review found two flaws in the head's plain-text reading, reached only
by hostile input, which this change MAY fix while it aligns the two readings:
everything after a lone `<` is lost (`a < b and 5<6 7 <` reads `a < b and
5`), and a script, style or template tag split by a comment leaks its pieces
as words (`<sty<!--x-->le>p{}</style>` reads `lep{}`). The fix is the steps
`SchemaGraph::filterHtml()` already takes: comments first, then those
elements, and a lone `<` kept as text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `seo-dialog`: a job description reads as the head's words.

## Impact

- `extension/src/controls.ts` (`plainText()`), its callers in
  `extension/src/checks.ts` and `extension/src/components/SchemaTab.tsx`,
  `extension/dist`. `find-dates-as-pages-write-them` also edits `checks.ts`;
  whichever lands second rebases.
- Tests: vitest for `plainText()`; the Schema tab Playwright spec that reads
  a job description's value.
