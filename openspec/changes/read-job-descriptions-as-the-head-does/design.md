# Design

## Context

See proposal.md. `plainText()` replaces each tag with a space, decodes five
entities and collapses whitespace. `Values::fromHtml()` marks the end of each
block (`li`, `dd`, `tr`, `caption`, headings, and before `ul`, `ol`, `dl`),
spaces block tags apart, strips the rest with nothing in its place, decodes
every entity, and turns each end with no mark before it into a full stop.

## Decisions

### D1. One reading, the head's

`plainText()` follows the same steps as `Values::fromHtml()`, so the dialog
quotes the words the head writes. The block and end-mark lists are copied
once, with a comment naming the PHP twin, and one table of inputs and words
is run by both a vitest and a PHPUnit unit test, so neither drifts.

Alternatives:

- **Inline tags as nothing, block tags as a space.** Least code, and ends
  "example ." Rejected alone: list items still run into the next sentence,
  and the two readings would still differ.
- **Ask the server for the words.** Rejected: the dialog reads the editor's
  unsaved typing, which the server has not seen.

## Risks / Trade-offs

- The Checks comparison of formatted text against the page changes its
  input; a full stop the reading adds is ignored there, as the comparison
  reads normalized words.
