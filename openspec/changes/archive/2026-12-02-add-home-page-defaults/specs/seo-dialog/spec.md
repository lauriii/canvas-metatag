## ADDED Requirements

### Requirement: The dialog says when the target is the home page

On the front page (front-page), the search and social captions MUST say "Home
page" before what they show, the Schema tab's sentence MUST call a web page the
site's home page, and the scope menu MUST say "home page" after the page's
name, or "Your home page" alone when the site's name titles it. A page that
becomes or stops being the home page when published MUST say so instead. The
scope MUST stay "This page" or "Every <Type>".

#### Scenario: The home page

- **WHEN** an editor opens the dialog on the Canvas page that is the front page
- **THEN** the search caption MUST read "Home page · Search result", and the scope button MUST still read "This page"

#### Scenario: Shared and understood as the home page

- **WHEN** the Social and Schema tabs of the front page named "Home" are opened
- **THEN** Social's caption MUST read "Home page · When shared", and Schema's sentence "Home, the home page of Example Studio", its name from the page's name

#### Scenario: A home page named Home

- **WHEN** the front page is named "Home" and the site's name titles it
- **THEN** the scope menu MUST say "Your home page" under "This page", not "Home · home page"

#### Scenario: Staged as the homepage

- **WHEN** the page is staged as the homepage in Canvas, with the dialog open
- **THEN** the dialog MUST read its state again once Canvas has stored the staged update, and the captions MUST start with "Becomes the home page when you publish"

#### Scenario: Leaving

- **WHEN** another page is staged as the homepage
- **THEN** the current home page's captions MUST start with "Stops being the home page when you publish", and its Title field and search preview MUST both show the title it has until then

#### Scenario: A template previewing the home node

- **WHEN** the dialog edits "Every Article" while previewing the article that is the front page
- **THEN** the search caption MUST read "Previewing" with the article's name and "Home page", the social caption "Home page · When shared", and the Title field MUST say that the site's name and slogan title it, not the ending set for every Article

#### Scenario: A translation that is not the home page

- **WHEN** the front page setting misses the Finnish translation of the front page
- **THEN** the Finnish caption MUST NOT say "Home page"

### Requirement: The search preview shows the home address

The search result preview of the front page MUST show the home address that
the canonical link uses, with its language prefix, whatever the page's alias,
and MUST NOT guess the home page from the address in the browser.

#### Scenario: A Finnish home page

- **WHEN** the Finnish translation of the front page is edited
- **THEN** the preview's address MUST be the public base followed by `/fi`

#### Scenario: Staged to stop being the home page

- **WHEN** another page is staged as the homepage and the current one, with the alias `/pumps`, is edited
- **THEN** the preview's address MUST stay the public base followed by `/` until Canvas publishes

#### Scenario: A public base with a path

- **WHEN** the public base is `https://www.example.com/shop` and the front page has the alias `/home`
- **THEN** the preview's address MUST be `https://www.example.com/shop/`, not `https://www.example.com/shop/home`

### Requirement: Home page sentences are true for the site's setup

On the front page, the dialog MUST say what search engines read from it (the
site name, the site icon, verification codes) only where that is true: not the
site name or icon when the public base has a path, verification codes only
when some are set, and only on condition when a headless frontend serves the
site.

#### Scenario: A site at the host root

- **WHEN** the public base is `https://www.example.com` and the front page is edited
- **THEN** the search preview's "About this preview" note MUST say "Search engines read your site name and icon from this page.", or, with verification codes set, "Search engines read your site name from this page, with its icon and verification codes."

#### Scenario: A site in a subdirectory

- **WHEN** the public base is `https://www.example.com/shop`
- **THEN** the dialog MUST say that search engines read site names and icons from `https://www.example.com/`, which this site does not control, and MUST NOT say they read them from this page

#### Scenario: A headless frontend

- **WHEN** the public base comes from a headless frontend
- **THEN** the sentence MUST begin "If your frontend serves this page at its home address"

#### Scenario: Said away from the home page

- **WHEN** Site's Home page sheet is opened while another page is edited, or Checks says why the home page must be shown in search
- **THEN** the sentence MUST name "your home page", never "this page"

### Requirement: The dialog writes only into the translation being edited

When Canvas's Page data holds another translation than the one being edited,
the dialog MUST NOT show, judge or write that translation's title, alias or
description: the Description field MUST show the edited translation's stored
description, read-only, saying why.

#### Scenario: Page data of the default language

- **WHEN** the Finnish translation is edited while Page data holds the English form
- **THEN** the Description field MUST show the Finnish description, read-only, with no suggestion, and nothing MUST be written into the English form
