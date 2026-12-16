# Changelog

## Unreleased

The first release. For a copy installed from the development branch, these
change what it does:

- Writing a page's SEO values through JSON:API or core REST needs "Edit SEO
  settings in Canvas". A request without it that sets them is refused.
  Canvas's own publish is not affected.
- Configuration › Search and metadata lists **SEO for Canvas**, which opens
  the site settings in the Canvas editor. Extend links it as "Configure".
- Installing the module during a configuration import indexes the pages'
  own text on cron, not in the import.
- A title ending can no longer be linked to formatted text or its summary.
