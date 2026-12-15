## MODIFIED Requirements

### Requirement: Sharing problems are reported to site administrators

Only users who may change site settings MUST see, as good to know: that shared images can't be made on this server and why; that the images' host is not reachable from outside or is http on an https site; that the logo is an SVG; that titles in a language can't be drawn; that pages without an image all share one site image; that the site's image has no alt text.

#### Scenario: No FreeType

- **WHEN** GD on the server has no FreeType support
- **THEN** a site administrator MUST see "Shared images can't be made on this server" with "Its image library has no font support, so links use the site's image." (or "no image") and an editor MUST NOT

#### Scenario: An internal host

- **WHEN** a headless frontend fetches the content API from `http://cms:8080`, on a site whose trusted host patterns checked that host (without them any visitor could name a host, so none is recorded), and the share image addresses use that host
- **THEN** a site administrator MUST see that visitors' apps can't reach the images, naming the address and how to give Drupal its public one (the frontend fetching Drupal there, or Drupal's reverse proxy settings)

#### Scenario: A production site fetched through localhost

- **WHEN** the site's public origin is a production address and its frontend fetches the content API from `http://localhost:8080`
- **THEN** a site administrator MUST see that visitors' apps can't reach the images: only a site whose public origin is itself a development host is exempt

#### Scenario: Titles in an uncovered script

- **WHEN** a Japanese page's title can't be drawn
- **THEN** a site administrator MUST see "Shared images can't be made for Japanese titles yet"; for a title in no script the dialog names (emoji the fonts don't have, say) it MUST say "this title" instead

#### Scenario: Every page shares one image

- **WHEN** a site that chose "Use this image" in Site → Sharing shares its site image on pages without one
- **THEN** a site administrator MUST see "Pages without an image share the same image" with "Make one from the title", which selects that choice in Site → Sharing
