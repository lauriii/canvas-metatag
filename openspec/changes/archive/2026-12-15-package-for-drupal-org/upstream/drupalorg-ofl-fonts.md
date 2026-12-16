# drupal.org: bundled OFL fonts in a contrib module

**Draft — not posted.** For the drupal.org Licensing Working Group's issue
queue. Search the queue first for an existing answer about SIL Open Font
License fonts in contributed projects. If one exists, link it from the
project page instead. A person posts it. No agent does.

What the module does with the answer:

- Yes: nothing changes. The README's Licences section links the answer.
- No: a later change takes the fonts out of the repository and decides how a
  site gets them. Nothing changes before that answer.

```markdown
Title: Are SIL OFL 1.1 font files allowed in a contributed module's repository?

Description:

<h3 id="question">Question</h3>

The contributed module Canvas Metatag draws share images (1200 × 630 link preview cards) on the server with PHP GD. To draw titles in Latin, Greek, Cyrillic, Arabic and Hebrew script, it bundles subsets of four font families: Inter, Noto Sans Arabic, Noto Sans Hebrew and Noto Emoji. All four are licensed under the SIL Open Font License 1.1 with no Reserved Font Name.

Can these font files be committed to the project's drupal.org repository and included in its releases?

<h3 id="how">How they are included</h3>

<ul>
<li>The fonts are data the module reads at runtime to draw images. They are not code and are never linked into PHP or JavaScript.</li>
<li>Each family's OFL text, with its copyright notice, sits beside its font files as <code>fonts/&lt;Family&gt;-OFL.txt</code>, as the OFL requires.</li>
<li>The fonts are subset with a script in the repository (<code>fonts/build.sh</code>). It downloads each family from its upstream release and checks a checksum. The subsets keep their names, which the OFL allows when a font has no Reserved Font Name.</li>
</ul>

<h3 id="precedent">Precedent</h3>

Drupal core's Olivero theme ships Metropolis, an OFL font, in <code>core/themes/olivero/fonts/metropolis</code>.

<h3 id="ask">What we are asking</h3>

Please confirm that SIL OFL 1.1 fonts, kept with their licence texts as described, are acceptable in a contributed project's repository and its drupal.org releases. If they are not, please say what the project should do instead (for example, a download step at install).
```
