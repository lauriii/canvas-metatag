# Tasks

## 1. The reading

- [ ] 1.1 `plainText()` in `extension/src/controls.ts` reads formatted text as
  `Values::fromHtml()` does (design D1). Proved by a vitest table: `<p>Apply
  to <a href="mailto:jobs@example.com">jobs@example.com</a>, or
  call.</p><ul><li>Lunch and coffee</li><li>Paid time off</li></ul>` reads
  "Apply to jobs@example.com, or call. Lunch and coffee. Paid time off.";
  the same table run by a PHPUnit unit test against `Values::fromHtml()`.
- [ ] 1.2 The Schema tab value line and the Checks comparison use it. Proved
  by the existing `checks.test.ts` cases staying green and the Schema tab
  Playwright spec that reads a job description's value.

## 2. Integration

- [ ] 2.1 `npm run verify` (rebuilds `extension/dist`); `openspec validate
  --all --strict`.
- [ ] 2.2 On site-4, the barista template's SEO dialog, Schema tab, Job
  posting proof reads "…jobs@halla-coffee.example." with no stray space and
  each benefit as its own sentence; screenshot; the dialog closed with
  nothing changed and no draft left.
