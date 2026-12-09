## MODIFIED Requirements

### Requirement: A job description keeps only basic markup

A job description MUST keep only `p`, `ul`, `ol`, `li`, `br`, `strong`, `em`
and `a` with its own `href` attribute when that is an absolute http(s)
address, a `mailto:` address with a recipient or a `tel:` number. Any other
link, a site path included, MUST be unwrapped to its words. A `<` that starts
no tag MUST stay text. Script, style and template elements MUST be removed
with their content, also when a comment splits their tag. A description with
no words MUST be left out.

#### Scenario: A hostile job description

- **WHEN** a job's linked description holds `<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">apply</a><ul><li>Design</li></ul>`
- **THEN** its `description` MUST be `<p>Hi</p>apply<ul><li>Design</li></ul>`
- **AND** the HTML MUST contain exactly one JSON-LD script element, which MUST decode to the graph

#### Scenario: Apply by email or phone

- **WHEN** a job's linked description holds `<p>Write to <a href="mailto:jobs@example.com">jobs@example.com</a> or <a href="tel:+358401234567">call us</a>.</p>`
- **THEN** its `description` MUST keep both links with their addresses as written

#### Scenario: Links with no safe address

- **WHEN** a job's linked description holds `<a href="/careers">our careers page</a>`, `<a href="//example.org/x">x</a>`, `<a href="#pay">pay</a>`, `<a href="careers">careers</a>` and `<a name="top">top</a>`
- **THEN** its `description` MUST hold the words "our careers page", "x", "pay", "careers" and "top" as text, with no `a` element around them
- **AND** `<a href="mailto:?subject=x@y">x</a>` and `<a href="tel:call-us">call us</a>` MUST give the words "x" and "call us" as text

#### Scenario: A tag forged from pieces

- **WHEN** a job's linked description holds `<<span>a href="javascript:alert(1)">click</a>`
- **THEN** its `description` MUST be `&lt;a href="javascript:alert(1)">click`, with no `a` element

#### Scenario: A description with no words

- **WHEN** a job's linked description holds `<p><a href="/careers"> </a></p>`
- **THEN** the job MUST have no `description`
