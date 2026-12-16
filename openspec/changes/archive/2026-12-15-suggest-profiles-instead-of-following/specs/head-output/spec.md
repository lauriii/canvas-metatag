## REMOVED Requirements

### Requirement: A linked identity invalidates heads only when it changes

**Reason**: No identity value follows a component any more. Profiles and
email are typed values in the site settings, whose cache tag every head
already carries, so a save of the front page, a page region, a page variant
or a content template, or a theme switch, never touches the identity. The
`canvas_metatag:identity` tag, its cache entries and the hook that refreshed
them on every entity save are gone.

**Migration**: None. See site-seo "Saved profiles and email never follow the
site's links".
