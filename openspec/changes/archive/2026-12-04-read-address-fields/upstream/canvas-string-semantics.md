# Canvas: string properties of contributed field types never match

**Draft — not posted.** For the Canvas issue queue on drupal.org. Search the
queue for an existing issue about `StringSemantics` and contributed field
types first. A person posts it. No agent does.

What the module does once this lands:

- `Sources::build()` loses its address rows (`addressRows()` and the
  `ADDRESS` map); Canvas's suggestions give the same expressions.
  `AddressFieldsTest::testVocabulary` fails on that release, which is the
  signal.
- `Sources::addressDefault()`, the dialog's "Link all parts to ‹Field›" and
  the `address` marker stay: they need to know which property fills which
  part, which Canvas does not say. The marker is then added to Canvas's rows
  by expression.
- The Canvas version constraint is raised in the same release.

```markdown
Title: String properties of contributed field types are never offered for a plain string prop

Description:

<h3 id="overview">Overview</h3>

<code>EntityFieldPropSourceMatcher</code> matches a component prop of <code>type: string</code> (with no <code>format</code> or <code>contentMediaType</code>) only to a field property that carries the <code>StringSemantics</code> constraint (<code>JsonSchemaType::toDataTypeShapeRequirements()</code>). Canvas adds that constraint to core's string field types only, through its field type overrides (<code>StringItemOverride</code>, <code>StringLongItemOverride</code>, <code>TextItemOverride</code> and their siblings).

A contributed field type whose properties are plain <code>DataDefinition::create('string')</code> never matches. The Address module's field is the common case: <code>address_line1</code>, <code>locality</code>, <code>postal_code</code>, <code>administrative_area</code> and <code>country_code</code> are never offered when linking a text prop in a content template, on the content type or through a reference ("Venue → Address → City"). Site builders who keep places in an Address field cannot link any part of it.

Canvas evaluates such an expression without trouble: <code>ℹ︎␜entity:node:venue␝field_address␞␟locality</code> and the same through an entity reference both evaluate through <code>PropSource::parse()->evaluate()</code>. Only the suggester leaves them out.

<h3 id="steps">Steps to reproduce</h3>

<ol>
<li>Install the Address module and add an Address field to a content type.</li>
<li>Open that type's content template and place a component with a plain <code>string</code> prop.</li>
<li>Open the prop's field linker: no part of the Address field is listed.</li>
</ol>

<h3 id="proposed-resolution">Proposed resolution</h3>

One of:

<ul>
<li>Treat a <code>string</code> property with no <code>StringSemantics</code> constraint as <code>PROSE</code> when matching a plain string prop (the constraint then narrows only where a field type says otherwise), or</li>
<li>add <code>StringSemantics: prose</code> in <code>hook_field_info_alter()</code> to every <code>string</code> property of every field type that does not set it, as the overrides do for core's.</li>
</ul>

Either way, add a kernel test with a contributed field type of plain string properties (a test module's field type is enough) that expects its properties to be suggested for a <code>type: string</code> prop, on the host and through a reference.

<h3 id="remaining-tasks">Remaining tasks</h3>

<ul>
<li>Agree on the rule.</li>
<li>Patch and test.</li>
</ul>

<h3 id="user-interface-changes">User interface changes</h3>

The field linker lists the parts of contributed fields such as Address.

<h3 id="api-changes">API changes</h3>

None.
```
