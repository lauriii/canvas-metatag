## ADDED Requirements

### Requirement: A job description reads as the head's words

Where the dialog shows or compares a job description as text, it MUST read it
as the head's plain text does: inline markup joins its words as written, and
the end of a paragraph, list item or heading ends a sentence, with a full stop
unless a mark is there.

#### Scenario: A link and a list

- **WHEN** a job's description is `<p>Apply to <a href="mailto:jobs@example.com">jobs@example.com</a>, or call.</p><ul><li>Lunch and coffee</li><li>Paid time off</li></ul>`
- **THEN** the dialog MUST read it as "Apply to jobs@example.com, or call. Lunch and coffee. Paid time off."
