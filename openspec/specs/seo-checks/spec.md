# seo-checks

## Purpose

Tell an editor, without a score, what in a page's or a content type's SEO is
missing or likely wrong, how much it matters, and where to change it. Fix in
place only what is certain, and lead to the field for everything else.

## Requirements

### Requirement: Checks describe the page or template being edited

Checks MUST be computed for the target, a page or a type's template, from
what the dialog shows, unsaved edits and Canvas's live title and description
included. At template scope they MUST be about the previewed node, named once
on one line and called "this ‹type›" in issues; "Show your home page in
search" MUST judge the front node the template renders. A value, or a field of
a composition, empty for that node MUST be a fact, good to know, not counted.
Site scope MUST have no checks.

#### Scenario: Typing changes the checks

- **WHEN** an editor types a title that names the site twice
- **THEN** "Remove the repeated site name" MUST be listed before the change is saved

#### Scenario: A template is checked against its preview

- **WHEN** the dialog edits "Every Article" while the editor previews the article "Hello world"
- **THEN** the Checks sheet MUST say "Checked against Hello world", and a detail that would say "this page" MUST say "this article" instead

#### Scenario: A very long node title

- **WHEN** the editor previews an event whose title is 247 characters long
- **THEN** "Checked against" MUST fit on one line, ending with an ellipsis, with the whole title on hover, and no issue's sentence MUST repeat the title

#### Scenario: A value empty for the previewed node

- **WHEN** "Every Event"'s description is Title, " with ", Performers, and the previewed event has no performers
- **THEN** the issue MUST say "Performers is empty for this event", not "Fill in Performers", and be good to know, not counted in the Checks button; the same MUST hold for a field the title or the social texts hold

#### Scenario: A description linked to a field empty for the previewed node

- **WHEN** "Every Product"'s description is linked to SKU and the previewed product has no SKU and no description of its own
- **THEN** "SKU is empty for this product" MUST be listed as good to know, and "Add a description" MUST NOT be listed or counted

#### Scenario: A structured data property linked to a field empty for the previewed node

- **WHEN** "Every Event" links its Ends property to the field Ends and the previewed event has no end
- **THEN** the issue MUST say "Ends is empty for this event", be good to know, not counted, and "Also helps the event result: Ends." MUST NOT be listed

#### Scenario: Shown in search, not saved yet

- **WHEN** an editor clicks "Show in search results" on "Every Article" and the change is not saved yet
- **THEN** no noindex issue MUST be listed, so nothing says that hiding is set outside SEO: the check that a page is hidden by a setting outside SEO MUST NOT judge an unsaved change by the server's output for the values before it

#### Scenario: A template that is hidden from search

- **WHEN** "Every Article" is set to be hidden from search
- **THEN** the issue MUST say "Show this article in search"

#### Scenario: Site scope and loading

- **WHEN** the dialog shows the Site scope, or the editor's next page is still loading
- **THEN** the Checks button MUST NOT be shown

#### Scenario: Every field of a composition empty

- **WHEN** "Every Event"'s title is Venue › Title, " · ", Starts, and the previewed event has neither
- **THEN** the issue MUST say "Venue › Title and Starts are empty for this event, so the title is its default", good to know and not counted

#### Scenario: A template that renders the home page

- **WHEN** the front page is the article "Welcome", and an editor turns off "Show in search results" for "Every Article" while previewing "Hello world"
- **THEN** "Show your home page in search" MUST be listed to fix, saying "This also applies to your home page Welcome."

#### Scenario: Shared settings on a node home page

- **WHEN** the dialog edits the template that renders the front node
- **THEN** a good-to-know row MUST say that the home page's title and description follow every node of the type, and that a Canvas page can have its own

### Requirement: Some rules describe the saved draft

Rules about the social image, missing structured data details, the emitted
canonical link and a noindex set in configuration MUST use the server's
resolution of the saved draft, and MUST follow a confirmed save.

#### Scenario: A new image

- **WHEN** an editor picks a larger social image
- **THEN** "Use a larger social image" MUST go away once the change is saved to the draft

### Requirement: Three severities, and only two are counted

Every issue MUST have one severity: to fix, to improve, or good to know. The
count MUST include only issues to fix and to improve. Checks MUST NOT show a
score or a percentage.

#### Scenario: Something to fix

- **WHEN** there is at least one issue to fix
- **THEN** the Checks button MUST show a red dot and "N to fix"

#### Scenario: Only things to improve

- **WHEN** there is nothing to fix and at least one issue to improve
- **THEN** the Checks button MUST show an amber dot and "N to improve"

#### Scenario: Nothing counted

- **WHEN** there is nothing to fix or to improve
- **THEN** the Checks button MUST show a check mark and "Checks"

#### Scenario: The accessible name carries the whole count

- **WHEN** there is one issue to fix and two to improve
- **THEN** the button's accessible name MUST be "Checks, 1 to fix, 2 to improve"

#### Scenario: Good to know is never counted

- **WHEN** the only issues are good to know
- **THEN** the count MUST be zero, and the summary MUST read "Nothing to fix"

### Requirement: The Checks sheet groups issues by severity

The Checks button MUST open a sheet titled "Checks". It MUST start with a
summary heading that takes focus, then list "To fix", "To improve" and "Good to
know" in that order, leaving out empty groups. Each row MUST have a short
instruction and MAY have a detail. An "About checks" note MUST say that checks
cover the dialog's settings and the page preview, not robots.txt, speed or
rankings.

#### Scenario: A summary

- **WHEN** there is one issue to fix and two to improve
- **THEN** the heading MUST read "1 to fix · 2 to improve"

#### Scenario: Nothing at all

- **WHEN** no rule fires
- **THEN** the sheet MUST say "Everything this dialog can check looks right."

### Requirement: An issue leads to its field

An issue about a field MUST offer "Show", named for the field. Show MUST close
the sheet, switch to the field's scope and tab, open the disclosure that holds
it, scroll it into view, put focus in it and announce "Moved to" with its name.
An issue about a Site field MUST lead there only for people who can administer
SEO site settings. An issue about the page's content MUST NOT lead to a field.

#### Scenario: Show the title

- **WHEN** an editor presses "Show title" in the Checks sheet
- **THEN** the sheet MUST close, the Search tab MUST be selected, and the Title field MUST have focus

#### Scenario: A setting of the whole site

- **WHEN** the page is hidden by the site's default and the editor may not administer site settings
- **THEN** the issue MUST NOT offer Show

#### Scenario: The page's content

- **WHEN** the page has no main heading
- **THEN** the issue MUST NOT offer Show, and its detail MUST say that this is done in the page, not here

### Requirement: One-click fixes only where the result is certain

A fix MUST be offered only for a value set on the target itself, or by setting
the target's own title ending, and only while the target can be written.
Applying it MUST be an ordinary edit: saved like typing, and undoable from the
action bar, which names what was done. After a fix in the sheet, focus MUST
move to the next row's first button, else to the summary.

#### Scenario: Remove the repeat

- **WHEN** the page's own title is "Example pricing", its ending is the inherited Site name, and the site is named "Example"
- **THEN** "Remove the repeat" MUST set the page's title ending to "No ending", the row MUST go away, and the bar MUST say "Repeat removed" with Undo

#### Scenario: Separators left behind

- **WHEN** "Remove the repeat" has been applied to that page
- **THEN** the title MUST be "Example pricing", with no separator at its end

#### Scenario: Show in search results

- **WHEN** the page's own noindex hides a published page
- **THEN** "Show in search results" MUST turn the page's noindex off

#### Scenario: Allow text previews

- **WHEN** the page itself turns text previews off, by nosnippet or a limit of zero
- **THEN** "Allow text previews" MUST turn nosnippet off and remove the limit

#### Scenario: Allow large previews

- **WHEN** the page itself sets image previews to standard or none
- **THEN** "Allow large previews" MUST set them to large

#### Scenario: A value inherited from the site

- **WHEN** noindex, nosnippet or the image preview size comes from the site's defaults
- **THEN** the issue MUST NOT offer a fix

#### Scenario: A repeat that comes from a dynamic value

- **WHEN** the site name is repeated only because a template's main part is linked to the Title fact and the previewed node's title contains the site name
- **THEN** the issue MUST NOT offer a fix

#### Scenario: Read-only

- **WHEN** the target is read-only
- **THEN** no one-click fix MUST be shown, in the sheet or under a field

#### Scenario: A repeat from the Site name in a composition

- **WHEN** "Every Event"'s title is Title, " at ", Site name, and its ending is the inherited Site name
- **THEN** "Remove the repeat" MUST be offered and MUST set the template's title ending to "No ending"

#### Scenario: The site name typed in a composition

- **WHEN** "Every Event"'s title is Title, " – Example events", its ending is the inherited Site name, and the site is named "Example"
- **THEN** "Remove the repeat" MUST be offered and MUST set the template's title ending to "No ending"

### Requirement: A suggestion can stand in for a fix

When AI suggestions are available and the target is a page, the issues about a
missing or long description MUST offer "Suggest", which leads to the
description and opens its suggestions there when they can be offered
(ai-suggestions). At template scope, and without AI, it MUST NOT be offered.
Under a field, it MUST NOT be offered while the target is read-only.

#### Scenario: A page without a description, with AI

- **WHEN** a page has no description and AI suggestions are available
- **THEN** the issue MUST offer "Suggest a description"

#### Scenario: A template

- **WHEN** a template's description is missing and AI suggestions are available
- **THEN** the issue MUST NOT offer Suggest

### Requirement: An issue also shows under its field

Each field of the target MUST show under its control the first issue to fix or
to improve that is about it, with its fix or Suggest button. Good-to-know issues
MUST NOT be shown under fields. A missing required structured-data detail MUST
show the field's own "Needed for" line instead. Length MUST NOT be a warning on
a field at rest.

#### Scenario: The fix behind the sheet

- **WHEN** the title repeats the site name
- **THEN** the Title field MUST show "Remove the repeated site name" with "Remove the repeat"

#### Scenario: A long title at rest

- **WHEN** the title may be cut off and the Title field does not have focus
- **THEN** the field MUST NOT show a warning

### Requirement: Title rules

The checks MUST judge the resolved search title: whether it exists, says
something, repeats the site name, matches the main heading, and fits. Comparing
text MUST ignore case and punctuation. When the title may be cut off inside its
ending, the detail MUST say that the ending is the part that gets lost. On the
front page the front page title rule MUST replace "Make the title specific",
and while the site's name titles it the title MUST NOT be compared with the
main heading.

#### Scenario: No title

- **WHEN** the resolved title is empty
- **THEN** "Add a title" MUST be listed to fix

#### Scenario: A generic title

- **WHEN** content in a language whose code starts with "en" has a title that, without the site name and separators, is "home", "homepage", "untitled", "page", "new page" or "welcome"
- **THEN** "Make the title specific" MUST be listed to improve

#### Scenario: Generic titles outside English

- **WHEN** a Finnish page is titled "Home"
- **THEN** "Make the title specific" MUST NOT be listed

#### Scenario: The site name twice

- **WHEN** the site name appears twice in the resolved title
- **THEN** "Remove the repeated site name" MUST be listed to improve

#### Scenario: Title and heading differ

- **WHEN** the preview has exactly one main heading, neither it nor the title contains the other, and they share no word
- **THEN** "Match the title to the main heading" MUST be listed to improve

#### Scenario: A heading that shares a word

- **WHEN** the title is "Team plans" and the main heading "Plans for teams"
- **THEN** "Match the title to the main heading" MUST NOT be listed

#### Scenario: Short words

- **WHEN** a Latin-script title and heading share only words under four letters
- **THEN** they MUST count as sharing no word, while in other scripts two characters MUST count as a word

#### Scenario: Several main headings

- **WHEN** the preview has two main headings
- **THEN** the title MUST NOT be compared with either

#### Scenario: A long title

- **WHEN** the title may be cut off on desktop or on phones
- **THEN** "Shorten the title" MUST be listed as good to know, with the last words that fit

#### Scenario: Text that cannot be measured

- **WHEN** the dialog cannot measure text
- **THEN** "Shorten the title" MUST NOT be listed

#### Scenario: The ending is cut off

- **WHEN** the title may be cut off after its main part, inside the ending "Journal"
- **THEN** the detail of "Shorten the title" MUST say "The ending “Journal” is the part that gets lost."

#### Scenario: A generic title on the home page

- **WHEN** the front page in English is titled "Home"
- **THEN** "Make the title specific" MUST NOT be listed, and "Say what the site offers" MUST be

#### Scenario: A home page the site titles

- **WHEN** the front page named "Home" is titled "Example" by the site and its main heading is "Plans for every team"
- **THEN** "Match the title to the main heading" MUST NOT be listed, and "Say what the site offers" MUST be

#### Scenario: A home page titled with the brand

- **WHEN** the front page's search title is set to "Example", the site's name, and its main heading is "Plans for every team"
- **THEN** "Match the title to the main heading" MUST NOT be listed, and "Say what the site offers" MUST be

### Requirement: Description rules

The checks MUST judge the resolved search description: whether it exists, fits,
and says more than the title. On the front page, the missing-description row
MUST ask for a description of the whole site, and a description that comes
from the identity MUST be named as the site's description.

#### Scenario: No description

- **WHEN** the resolved description is empty
- **THEN** "Add a description" MUST be listed to improve

#### Scenario: A long description

- **WHEN** the description may be cut off
- **THEN** "Shorten the description" MUST be listed as good to know

#### Scenario: A description of ordinary length

- **WHEN** a typed description is "Our everyday cup from a cone dripper: 18 g of coffee, 300 g of water and four minutes. Clear, sweet and quick." (110 characters)
- **THEN** "Shorten the description" MUST NOT be listed: a phone result wraps it over several lines

#### Scenario: Repeating the title

- **WHEN** the description equals the title without the site name, or one contains the other as whole words and the two differ by fewer than 20 letters, ignoring case and punctuation
- **THEN** "Make the description say more" MUST be listed to improve

#### Scenario: A description that holds the title

- **WHEN** "Every Event"'s description is Title, " in ", City, "." and its title is Title
- **THEN** "Make the description say more" MUST be listed to improve

#### Scenario: A description that names the title and goes on

- **WHEN** a page or a template is titled "Pricing" and its description is "Pricing for teams of every size, billed monthly or yearly, with every feature included and a free month to try it before you decide which plan fits."
- **THEN** "Make the description say more" MUST NOT be listed

#### Scenario: A description written from the page's text

- **WHEN** no description is typed and the module writes it from the page's own text, cut at whole sentences
- **THEN** "Shorten the description" MUST NOT be listed: the editor never wrote it

#### Scenario: The site's description on the home page

- **WHEN** the front page has no description of its own and the identity has a description
- **THEN** "Add a description" MUST NOT be listed, and the description field MUST say "From the site's description"

#### Scenario: No description on the home page

- **WHEN** the front page has no description, the identity has none, and no text of its own gives one (its resolved description is empty)
- **THEN** "Add a description" MUST be listed to improve, with "Describe the whole site: what it offers and who it's for. Without one, search engines pick text from the page."

### Requirement: Search visibility rules

The checks MUST say when a published target is hidden from search engines and
where that is set, when hiding and a canonical address are combined, when
search engines are sent elsewhere, and when text or large image previews are
off. On the front page, the front page visibility rules MUST replace the rows
for a hidden page, a canonical address elsewhere and text previews off.

#### Scenario: A hidden page

- **WHEN** a published page is hidden by its own setting
- **THEN** "Show this page in search" MUST be listed to improve, with "Hidden from search engines. Set on this page."

#### Scenario: An unpublished page

- **WHEN** a page that was never published is hidden
- **THEN** "Show this page in search" MUST NOT be listed

#### Scenario: Where it is set

- **WHEN** the noindex comes from the content type, the default-language version or the site
- **THEN** the detail MUST say "Set for every Article.", "Set on the English version." or "Set for the whole site."

#### Scenario: Hidden by configuration

- **WHEN** no SEO layer hides the page but the emitted robots tag says noindex
- **THEN** the detail MUST say "Set in site configuration outside SEO.", and no fix MUST be offered

#### Scenario: Hidden and canonical

- **WHEN** a hidden page also has a canonical address
- **THEN** the checks MUST say to use one or the other, to improve

#### Scenario: Sent elsewhere

- **WHEN** the emitted canonical link differs from the page's own address
- **THEN** a good-to-know row MUST say that search engines are asked to show that address instead

#### Scenario: Text previews off

- **WHEN** nosnippet is set, or the text limit is zero
- **THEN** "Text previews are off" MUST be listed as good to know

#### Scenario: Image previews not large

- **WHEN** image previews are standard, none, or not set at all
- **THEN** "Large image previews are off" MUST be listed as good to know

#### Scenario: The home page is hidden

- **WHEN** the published front page is hidden by its own setting
- **THEN** "Show this page in search" MUST NOT be listed, and "Show your home page in search" MUST be

### Requirement: Social image rules

When the server has resolved the page, the checks MUST judge the image a shared link shows: whether there is one, the source's size, ratio, weight and format, and its alt text, saying what the module does with it. A card made from the title MUST be listed only on Article, Event, Product and Recipe pages, to improve. Without a resolution no social image rule MUST be listed. Sizes MUST be written "1200 × 630", never broken across lines.

#### Scenario: No image

- **WHEN** no social image resolves because the site's choice is "No image"
- **THEN** "Add a social image" MUST be listed to improve

#### Scenario: A card on an event

- **WHEN** an event without an image shares a card made from its title
- **THEN** "Add a photo of this event" MUST be listed to improve, with "Choose image", and its detail MUST say that links show a card made from the title

#### Scenario: A card on a landing page

- **WHEN** a Canvas landing page without an image shares a card made from its title
- **THEN** no social image row MUST be listed

#### Scenario: A small image

- **WHEN** a found image is 500 × 300 and the page shares a card instead
- **THEN** "Use a larger social image" MUST be listed to improve, its detail MUST say that the image is too small to share and that 1200 × 630 fills the card

#### Scenario: An image that already makes a large card

- **WHEN** the found image is 1000 × 525, cropped with at most 1.25× enlargement
- **THEN** "The social image could be sharper" MUST be listed as good to know, not counted, its detail MUST say that it is shared cropped to 1200 × 630 and that 1200 × 630 looks sharper

#### Scenario: A large card that is cropped

- **WHEN** the image is 1600 × 1200
- **THEN** one good-to-know row "The social image is cropped" MUST say that it is shared cropped to 1200 × 630 around its centre, and "The social image will be cropped" MUST NOT be listed; a 16:9 image (1770 × 996) MUST list none, since cropping takes little of it

#### Scenario: A very small chosen image

- **WHEN** the chosen image is 150 × 150
- **THEN** "Use a larger social image" MUST be listed to fix, and its detail MUST say that it is too small to share large and that 1200 × 630 fills the card

#### Scenario: A square chosen image

- **WHEN** the chosen image is 800 × 800
- **THEN** "The social image is shown whole" MUST be listed as good to know, its detail MUST say that it is shown whole on its own colours and that 1200 × 630 fills the card

#### Scenario: Ratio, weight and alt text

- **WHEN** a made share version crops a noticeable part of its image (a ratio under 1.6 or over 2.3) or shows it whole; or, on a site that makes no share images, an original file of at least 1200 × 630 is outside 1.85 to 2 in ratio; or the original file sent is over 5 MB (a made share version is never judged by its source's weight), or it has no alt text
- **THEN** each MUST be listed as good to know, the ratio row saying whether it is cropped or shown whole

#### Scenario: Format

- **WHEN** the chosen image is not JPEG, PNG, GIF or WebP
- **THEN** "Use JPEG, PNG or WebP" MUST be listed to improve, naming its format as people know it ("BMP", not "X-MS-BMP")

#### Scenario: Weight in one unit

- **WHEN** the image file is 10,665,459 bytes
- **THEN** the weight row and the image field MUST both say "10.2 MB", counted as the 5 MB rule counts

### Requirement: Content rules read the editor's preview

Rules about the page's content MUST read the page as Canvas's preview renders
it. When the preview cannot be read, they MUST stay silent, and one good-to-know
row MUST say "Content checks need the page preview, which cannot be read here."

#### Scenario: No main heading

- **WHEN** the preview has no h1
- **THEN** "Add a main heading" MUST be listed to improve, saying to set one heading to Heading 1 in the page, or in the template

#### Scenario: Images without alt text

- **WHEN** five images in the preview have no alt attribute
- **THEN** "5 images on the page have no alternative text." MUST be listed to improve, naming three files "and 2 more"

#### Scenario: An empty alt

- **WHEN** an image has an empty alt attribute
- **THEN** it MUST NOT be counted

#### Scenario: The preview cannot be read

- **WHEN** the editor's preview document is not available
- **THEN** the heading, image, title-to-heading and structured-data-on-page rules MUST NOT be listed

### Requirement: Structured data rules

The checks MUST judge the page's structured data with the verdicts' own words
(search-features): a withheld main node (also when a required detail is linked
to a field the previewed item has empty), a feature that needs a fact, dates in
the wrong order, facts that are not on the page, an unknown stored type, and
a page's product or service named after its title.

#### Scenario: A required detail is missing

- **WHEN** an Event has no start date
- **THEN** "Add a start date" MUST be listed to fix, saying the event is left out until it is filled in, and leading to that detail in the Schema tab

#### Scenario: A required detail linked to a field this item has empty

- **WHEN** "Every Event" links Starts to a field and the previewed event has no start
- **THEN** "Starts is empty for this event" MUST be listed to fix, saying the event is left out for this event, not "Add a start date"

#### Scenario: A feature needs a fact

- **WHEN** a product bought here has no image
- **THEN** "Add an image for merchant listings" MUST be listed to improve, with "Choose an image" and "Show"

#### Scenario: Recommended details are missing

- **WHEN** an Event has no end date and no venue name
- **THEN** one row "Also helps the event result: Ends, Venue." MUST be listed as good to know, naming the facts in the form's order, with the reason "Adding them gives the event result more to show."

#### Scenario: Dates in the wrong order

- **WHEN** an article's "Updated" is before its "Published", or an event's "Ends" before its "Starts", after linked values are resolved
- **THEN** that MUST be listed to improve

#### Scenario: A venue that is not on the page

- **WHEN** an Event's venue is typed as "The New Mill" and the page never mentions it
- **THEN** "Couldn't find “The New Mill” on this page" MUST be listed to improve

#### Scenario: A linked value that is not on the page

- **WHEN** an article's author is linked to the field Byline, whose value "Ada Lovelace" the page never shows
- **THEN** "Couldn't find “Ada Lovelace” on this page" MUST be listed to improve, saying that it comes from Byline

#### Scenario: What is not compared with the page

- **WHEN** a detail has a fixed format such as a currency, an identifier or a code
- **THEN** it MUST NOT be compared with the page's text

### Requirement: What a structured data rule counts

A fact set in site settings MUST be listed only for those who may change
them, and a rule's words MUST come from its own feature. "Doesn't fit",
"Only if people buy it here", retired features and "No search feature" MUST
be good to know and never counted.

#### Scenario: A recurring price

- **WHEN** a product's merchant listing reads "Doesn't fit: a recurring price"
- **THEN** Checks MUST list it as good to know, and the count MUST NOT change

### Requirement: Site identity is reported only to those who can fix it

For people who can administer SEO site settings, the checks MUST list as good to
know what search engines do not know about who runs the site: no name, no logo,
no profile link. A name is the identity's, else Drupal's Site name. While no
profile is typed and Site suggests profiles, the row MUST also name them,
offer to type them into Profiles while they are at most ten, and lead to
Profiles; otherwise
it MUST lead to the first gap in Site settings. Others MUST NOT see it.

#### Scenario: An incomplete identity

- **WHEN** the site has a name but no logo and no profile link, and links no profile
- **THEN** the row MUST say "Search engines know little about who runs this site: no logo, no profile link." and MUST lead to the logo in Site settings

#### Scenario: The site name stands in

- **WHEN** the identity has no name but the site has one
- **THEN** a missing name MUST NOT be reported

#### Scenario: Only the website's own name

- **WHEN** the identity has no name, Drupal's Site name is empty and the identity's site name is set
- **THEN** a missing name MUST be reported

#### Scenario: Profiles the site links

- **WHEN** no profile is typed, the site has no logo, and two components in a page region each link one network profile
- **THEN** the row MUST say "Search engines know little about who runs this site: no logo, no profile link. Every page links ‹address› and ‹address›." with "Use these profiles", MUST lead to Profiles, and MUST NOT be counted

#### Scenario: One profile linked

- **WHEN** no profile is typed and the page regions link one network profile
- **THEN** the row MUST name it and offer "Use this profile", which types it into Profiles

#### Scenario: More than ten profiles linked

- **WHEN** no profile is typed and the page regions link eleven network profiles
- **THEN** the row MUST name them, say "Profiles hold at most ten.", and MUST offer no fix

#### Scenario: Profiles that follow the footer

- **WHEN** no profile is typed and the stored site settings hold an `identity.links` key from an earlier build
- **THEN** a missing profile link MUST be reported: that key ships nothing

#### Scenario: An editor without site permission

- **WHEN** the site has no logo and the editor may not administer site settings
- **THEN** the identity row MUST NOT be listed

### Requirement: Show buttons are told apart

Each Show in the Checks sheet MUST be named "Show ‹field›" and described by its
issue's sentence, so that no two Show buttons on the sheet share both name and
description.

#### Scenario: Three issues about the description

- **WHEN** the Checks sheet lists three issues that each lead to the description
- **THEN** their Show buttons MUST each be named "Show description" and MUST each be described by a different issue

### Requirement: A broken link is listed to fix

A value linked to a field that no longer exists or no longer fits MUST be
listed to fix as "Link the ‹field› again", and a field of a composition as
"Replace ‹machine name› in the ‹field›". The detail MUST name the lost field's
machine name and say what each item gets until it is replaced. The action
MUST be "Link another field" or "Replace field", which leads to the field and
opens its menu, with a composition's lost field selected.

#### Scenario: A deleted summary field

- **WHEN** the Article template's description is linked to `field_summary` and that field was deleted
- **THEN** "Link the description again" MUST be listed to fix, its detail MUST name `field_summary`, and "Link another field" MUST put focus in the description and open its link menu

#### Scenario: A deleted field in a composed title

- **WHEN** "Every Event"'s title is Title, " in ", City, and `field_city` was deleted
- **THEN** "Replace field_city in the title" MUST be listed to fix, its detail MUST say "It no longer exists, so each event's title leaves it out.", and "Replace field" MUST select it in the title and open "Replace field_city"

### Requirement: A link hidden from visitors is listed to improve

A value linked to a field that anonymous visitors may not view, alone or in a
composition, MUST be listed to improve as "‹Source› is hidden from visitors",
with Show and a detail that says what is used instead or left out. Links hidden
by one reference MUST be one row, "‹Reference› is hidden from visitors for this
‹type›", naming the affected values ("and N more" after two), advising to
publish it or preview another item. A link only empty for the item MUST NOT be
listed.

#### Scenario: A hidden field

- **WHEN** the Article template links the description to a field that anonymous visitors may not view
- **THEN** "Notes is hidden from visitors" MUST be listed to improve, for a field labelled Notes, leading to Description

#### Scenario: A hidden field in a composition

- **WHEN** "Every Event"'s title is Title, " · ", Notes, and visitors may not view Notes
- **THEN** "Notes is hidden from visitors" MUST be listed to improve, its detail MUST say "So it is left out of every event's title.", and Show MUST lead to Title

### Requirement: Required details hidden by a reference are said once

When a required structured data detail is among the links one reference hides,
the row MUST say once that the type's details are left out for this item and
why, instead of naming each detail.

#### Scenario: A hidden venue

- **WHEN** "Every Event" links Venue name, Street address, City and Postal code through Venue, and the previewed event's venue is unpublished
- **THEN** one row "Venue is hidden from visitors for this event" MUST be listed to improve, saying "Event details are left out for this event, because visitors can't see its venue. Publish the venue or preview another event.", and no "Add Street address" row MUST be listed

#### Scenario: Empty for this article

- **WHEN** the description is linked to Summary and the previewed article has no summary
- **THEN** no issue about the link MUST be listed

### Requirement: Hand-added text nobody can see is to fix

Text in a hand-added item that is not on the page MUST be listed to fix,
saying that search engines ask that structured data only describes what
visitors can see and that pages that break this can lose their search
features. It MUST offer "Leave it out until it's on the page", while the
JSON-LD still holds the item, and "Check again", and MUST never delete
anything by itself. A hand-added breadcrumb trail's names MUST NOT be looked
for: a trail need not show on the page (decisions.md, item 18).

#### Scenario: A question that is not on the page

- **WHEN** a hand-added FAQ asks "Is the shade dimmable?" and the page never shows it
- **THEN** "Couldn't find the question “Is the shade dimmable?” on this page" MUST be listed to fix

#### Scenario: A trail added by hand

- **WHEN** a hand-added breadcrumb trail names "Careers" and the page never shows it
- **THEN** no row MUST say it couldn't be found

#### Scenario: Checking again

- **WHEN** the editor presses "Check again" and the question is still not on the page
- **THEN** the bar MUST say "Still not on the page"; once it is there, the row MUST go and the bar MUST say "Found on the page"

#### Scenario: Leaving it out

- **WHEN** the editor presses "Leave it out until it's on the page"
- **THEN** the item MUST be left out of the graph, the row MUST go away, and the custom JSON-LD MUST be unchanged, from Checks as from the sheet; in Checks, focus MUST move to the next row's sentence, never onto the same action there

### Requirement: Reviews of your own organization are reported

Over the whole graph, a review or an aggregate rating whose subject is the
site's identity, or an organization of any type (a restaurant or a hotel
is one; a page or a product is not) whose address or profiles match the
identity's, MUST be listed to fix with "No review stars for reviews of your
own organization." An employer rating, or a rating of
any other organization, MUST NOT be. A rating value or count that is not on
the page MUST be listed to improve.

#### Scenario: A rating on the identity

- **WHEN** the home address is `https://example.com/` and a hand-added `Review` has `itemReviewed` `{"@id": "https://example.com/#identity"}`
- **THEN** the row MUST be listed to fix with that sentence

#### Scenario: A copy of the site's organization

- **WHEN** a hand-added `AggregateRating` reviews an `Organization` whose `url` is the identity's
- **THEN** the row MUST be listed to fix with that sentence

#### Scenario: A rating of a restaurant at the site's address

- **WHEN** a hand-added `Restaurant` whose `url` is the identity's has an `aggregateRating`
- **THEN** the row MUST be listed to fix with that sentence

#### Scenario: A rating of another company

- **WHEN** a hand-added `EmployerAggregateRating` or `AggregateRating` reviews an `Organization` named "Acme Logistics" with its own `url`
- **THEN** no review-of-yourself row MUST be listed

#### Scenario: A rating not on the page

- **WHEN** a hand-added aggregate rating says 4.8 and the page never shows 4.8
- **THEN** "Couldn't find the rating 4.8 on this page" MUST be listed to improve

#### Scenario: A rating written oddly

- **WHEN** a hand-added rating's value is "(4.5"
- **THEN** it MUST be looked for as written, and the dialog MUST keep working

### Requirement: Parts left out of structured data are reported

Checks MUST list an incomplete group and dropped list items as to improve,
naming what is missing by its own name ("the name", "how often it is paid")
or why items were dropped. A list over its maximum, a reference that fell
back to a name and a closed job MUST be good to know. Pay whose From is above
its Up to MUST be to fix, and said under the Pay box. A list page short of
complete pages MUST say how many count.

#### Scenario: A venue without a country

- **WHEN** an event's venue has no country
- **THEN** Checks MUST list "Add the country to the venue's address" to improve, with "An address needs a street or city, and a country."

#### Scenario: A list page of courses

- **WHEN** a list page links five pages, two of them complete courses
- **THEN** Checks MUST list "Course list: 2 of the 5 linked pages are complete courses" to improve

#### Scenario: Pay in the wrong order

- **WHEN** a job's linked pay has From 5000 and Up to 4200
- **THEN** Checks MUST list it to fix, and no `baseSalary` MUST be emitted

### Requirement: A part is asked for once

What a feature asks more of a group that is incomplete MUST be in the
group's row, with what it is needed for; a part asked for there MUST NOT be
asked for again for a feature. A part whose stored value does not fit (a
country typed as a name) MUST be asked for only where it is dropped.

#### Scenario: A venue with a street only

- **WHEN** an event's venue has a name and a street, and no city or country
- **THEN** Checks MUST list "Add the city and the country to the venue's address" to improve, with "Needed for event listings.", and no other row for the city or the country

#### Scenario: An organizer with only a website

- **WHEN** an event page's organizer is someone else with only a website
- **THEN** Checks MUST list "Add the name to the organizer"

#### Scenario: A country stored as a name

- **WHEN** a venue's country is stored as "Finland"
- **THEN** Checks MUST list "Choose the country from the list" once, and not "Add the country to the venue's address"

### Requirement: Recipe times are checked as a pair and in their unit

A recipe with a prep time and no cook time, or the reverse, MUST be listed to
improve as "Add the cook time, or give a total time instead". A linked
recipe time that reads as more than a day MUST be listed to improve with
"Change the unit".

#### Scenario: Minutes read as hours

- **WHEN** Prep time links to a field answered as hours and a recipe holds 45
- **THEN** Checks MUST ask "Is Prep time in hours or minutes?", and "Change the unit" MUST answer minutes

### Requirement: Facts that speak for the site are noted

On a Canvas page, an organizer or recipe author that is the publisher only
by default MUST be good to know until the editor changes or confirms the
field; choosing "Someone else" changes it, before any name is typed. A byline linked as text that holds " and ", "&" or a
comma MUST be good to know with "If this names several people, link a field
with one person per value."

#### Scenario: The default organizer

- **WHEN** an event page's organizer was never touched
- **THEN** Checks MUST list "The organizer is your site" as good to know, and touching the field MUST remove it

### Requirement: Clashes with added details are listed

Each added detail the module's own value overrides MUST be listed to improve,
naming the path and where the kept value comes from, and leading to the Add
details sheet.

#### Scenario: A price clash

- **WHEN** added details set `offers.price` and the Price field sets the price
- **THEN** "“offers.price” comes from the Price field, so the added value isn't used" MUST be listed to improve

### Requirement: Hand-added links that can't fill are listed

A field or media name inside other text in a hand-added item MUST be listed
to improve with "This name is only filled when it is the whole value." A
hand-added value left out because its link is empty, hidden or gone for the
item being checked MUST be listed to improve with its path, leading to that
row in "Add your own JSON-LD".

#### Scenario: A byline inside text

- **WHEN** a template's hand-added item has `"name": "By {field.field_byline}"`
- **THEN** Checks MUST list it to improve with that sentence

#### Scenario: A review without a score

- **WHEN** the previewed book review has no Score and its hand-added rating links to it
- **THEN** "No Score for this book review, so its rating is left out." MUST be listed to improve

### Requirement: Structured data left out of the head is to fix

When the structured data is left out of the head because it can't be encoded
or would exceed 256 KB, Checks MUST list it to fix, say that the other tags
are still output, and name hand-added JSON-LD or added details when they are
the cause.

#### Scenario: Too much hand-added JSON-LD

- **WHEN** linked values make a page's structured data exceed 256 KB
- **THEN** Checks MUST list "Your own JSON-LD was left out: the structured data would be over 256 KB." to fix

### Requirement: A translation missing hand-added items is good to know

When the source version of a page has hand-added items and a translation
has none, Checks MUST list it as good to know, leading to the translation's
"Add your own JSON-LD".

#### Scenario: French without the rating

- **WHEN** the English page has two hand-added items and its French translation none
- **THEN** "The English version has 2 hand-added items this translation doesn't." MUST be listed as good to know on the French page

### Requirement: Words typed in a composition are noted on a multilingual site

When the site has more than one language and a composition on the template
holds typed letters, Checks MUST note once per value, good to know and not
counted, that those words are the same in every language, whatever item is
previewed, with the detail "Translations of each ‹type› keep these words." No
fix MUST be offered.

#### Scenario: A multilingual site

- **WHEN** "Every Event"'s title is Title, " in ", City, on a site with English and French
- **THEN** "The words typed in the title are the same in every language" MUST be listed as good to know, with the detail "Translations of each event keep these words."

#### Scenario: Punctuation only

- **WHEN** the title is Title, " · ", City
- **THEN** nothing MUST be listed about its words

### Requirement: Checks help write a good composition

Checks MUST list to improve, for a composition on a template: a description
mostly made of typed letters; a title main part whose lead-in holds letters; a
composed name or headline detail of the item itself that holds the Site
name, or a date when the type has a date detail other than its publication date. When "Shorten the title" finds the
cut inside a composed main part, its detail MUST name the field that is cut.

#### Scenario: A boilerplate description

- **WHEN** "Every Event"'s description is Title, ". Book tickets for the best events in town with free delivery!", so that typed letters are more than half of its result
- **THEN** "Most of this description is the same on every event" MUST be listed to improve

#### Scenario: A lead-in before the title

- **WHEN** "Every Event"'s title is "Tickets: ", Title
- **THEN** "Start the title with what differs per event" MUST be listed to improve

#### Scenario: A date in an event's name

- **WHEN** "Every Event"'s name detail is Title, " · ", Starts
- **THEN** "Keep the date out of the event's name" MUST be listed to improve, with the detail "Starts already gives it."

#### Scenario: A cut inside the composition

- **WHEN** the title is Title, " · ", Starts, and it may be cut off inside the date
- **THEN** the detail of "Shorten the title" MUST say "Starts is cut off."

### Requirement: A composed detail is looked for on the page field by field

A composed detail MUST NOT be looked for on the page as joined text: each of
its fields that gives a value MUST be looked for on its own (a date in any of
its written forms, a field of several values by its first item too), typed
words never, and only the fields not found MUST be named, with their values.
A field another detail holds whole MUST be named by that detail only, once.

#### Scenario: A composed name whose fields are on the page

- **WHEN** "Every Event"'s name detail is Title, " with ", Performers, and the page shows the title and each performer but never the joined text
- **THEN** no "Couldn't find" issue MUST be listed for the name

#### Scenario: A field of a composed name not on the page

- **WHEN** the name detail is Title, " in ", City, and the page never mentions "Helsinki"
- **THEN** "Couldn't find City (Helsinki) on this page" MUST be listed to improve

#### Scenario: A date in a composed name and in its own detail

- **WHEN** "Every Event"'s name detail is Title, " · ", Starts, its start date detail is Starts, and the page never shows the date
- **THEN** only the start date detail MUST say "Couldn't find the date …", never the name too

### Requirement: A missing description on a headless site names the frontend

When `canvas_headless` has a frontend, every variant of "Add a description"
MUST say "No description sent. The frontend decides what to show." in place of
its sentence about what search engines pick. Its level,
its other sentences and its fix MUST stay the same.

#### Scenario: A headless page without a description

- **WHEN** a page has no description and the first frontend is `https://www.example.com`
- **THEN** "Add a description" MUST be listed to improve, with "No description sent. The frontend decides what to show."

#### Scenario: A coupled page

- **WHEN** a page has no description and `canvas_headless` has no frontend
- **THEN** "Add a description" MUST say "Without one, search engines pick text from the page."

### Requirement: A type whose items can't have a description says so

At template scope, when the description follows its default and no field of
the type can give one, Checks MUST say "No ‹type› has a description" as good
to know, with no sentence about items that have one.

#### Scenario: A type with only a title and a link

- **WHEN** "Every Bookmark", whose type has only a title and a link field, follows the default description
- **THEN** Checks MUST list "No bookmark has a description" as good to know, saying "Search engines pick text from the page." on a coupled site and "No description sent. The frontend decides what to show." on a headless one

### Requirement: Pages without an address say why

When the head leaves out page addresses because the public base is on a host
no visitor reaches (headless-head), Checks MUST list one issue to fix, "Page
addresses are left out", in two short sentences an editor can read: what is
left out, and that an administrator can fix it, with the status report saying
how. It MUST NOT name the setting: the status report row does.

#### Scenario: A development frontend in production

- **WHEN** an editor opens the dialog at `https://cms.example.com`, no public base is set, and the first frontend is `http://localhost:3000`
- **THEN** Checks MUST list "Page addresses are left out" to fix, saying "Visitors can't reach the site's public address, so links to this page, share links, language links and structured data are left out. An administrator can fix this; the status report says how."

#### Scenario: A page with hand-added JSON-LD

- **WHEN** the same editor opens a page that has hand-added JSON-LD
- **THEN** the dialog MUST open and Checks MUST list "Page addresses are left out", with no rule about the hand-added items, whose graph is left out
- **AND** the search preview and the link preview MUST show no address

#### Scenario: The Structured data view

- **WHEN** the same editor opens the Structured data view
- **THEN** it MUST say "No structured data is sent: page addresses are left out." with a way to Checks, and show no search features
- **AND** Checks MUST NOT list "No search feature for ‹kind›" as good to know: no structured data reaches search engines

### Requirement: Values from components are compared with the page

When the report marks a structured data value as coming from a component
(`from_components`), the dialog MUST compare it with the page like a typed
value, because a component can hold a value it does not show. A value not
found MUST be listed to improve, naming the component, with Show leading to
the detail it fills when the page's kind has a field for it, and no Show
otherwise.

#### Scenario: A hidden plan

- **WHEN** the report says a plan "Starter" comes from the Pricing table component, and the page does not show it
- **THEN** "Couldn't find “Starter” on this page" MUST be listed to improve, its detail saying it comes from the Pricing table component

#### Scenario: Nothing marked yet

- **WHEN** a page is resolved before components are mapped to structured data (this change defines the contract only)
- **THEN** the report MUST mark no value as coming from a component, and no such row MUST be listed

### Requirement: Skipped components are reported to builders

A component the report lists as skipped (`skipped_parts`: missing prop,
error, access or cacheability) MUST be listed under Good to know, never
counted, for people who can administer SEO site settings and for nobody
else. A personalization case other than the default one MUST NOT be listed:
only the default case is ever read, by design.

#### Scenario: What reaches the report in this change

- **WHEN** a page is resolved before component values are read for structured data
- **THEN** only `error` and `personalized` MUST reach `skipped_parts`; missing prop, access and cacheability come with reading component values

#### Scenario: An editor who does not build the site

- **WHEN** someone who cannot administer SEO site settings opens Checks on a page with a skipped component
- **THEN** no row about skipped components MUST be listed

### Requirement: Skipped component rows say what and where once

Every row MUST be one statement of what is left out (or couldn't be read)
and where the component is placed (on the page or the previewed item, in the
template), naming it once, a prop in words, never a version hash; its detail
gives the reason and any remedy. Copies skipped for one reason in one place
MUST be one row with the count. A value visitors cannot see MUST be worded
as its outcome, never as an instruction to publish the prop.

#### Scenario: A renamed prop

- **WHEN** a Pricing table on the page is an older version without the prop `monthlyPrice` a later change maps
- **THEN** the row under Good to know MUST say "The Pricing table's monthly price on this page is left out", its detail "The component is an older version without “Monthly price”. Replace it with the current version.", and never show the version

#### Scenario: Three copies

- **WHEN** three Cards on a page show an image visitors cannot see
- **THEN** one row MUST say "The Card's image on this page is left out in 3 places", its detail "Visitors can't see it."

#### Scenario: One component in two places

- **WHEN** a Card whose content changes for each visitor is placed in the Article template and in the previewed article's own slot
- **THEN** there MUST be two rows: "The Card on this article is left out" and "The Card in the Article template is left out"

### Requirement: The page's own breadcrumb trail is not a Check

The breadcrumb trail is the page's place in the site: nothing in the dialog
sets it. The page's own trail has two items or more, so it never needs
anything; it MUST NOT be listed in Checks, and a page without one MUST show
no "Breadcrumb" line. Its proof MUST say where it comes from. A breadcrumb
builder that fails, or gives a trail that is left out because it expires, MUST
be one row for site builders. A template's view speaks of the previewed
article's trail.

#### Scenario: A trail of one

- **WHEN** a top-level page's trail is only "Home"
- **THEN** the Schema view MUST show no "Breadcrumb" line and Checks MUST list nothing about it

#### Scenario: The trail's proof

- **WHEN** an editor opens the proof of the page's own "Breadcrumb" line
- **THEN** below "Where the page sits in your site…" it MUST say "It changes when the page moves." ("the article" in both, in a template's view) and offer no Edit button

#### Scenario: A builder that fails

- **WHEN** the breadcrumb builder throws for a page a site builder opens
- **THEN** Checks MUST list "This page's breadcrumb trail couldn't be read" ("This article's" in a template's view) with the detail "Details are in the site log. The rest of the page is described as usual.", and an editor who does not build the site MUST NOT see it

#### Scenario: A trail that expires

- **WHEN** the breadcrumb builder gives a trail with a max-age for a page a site builder opens
- **THEN** Checks MUST list "This page's breadcrumb trail is left out" with the detail "What it shows changes for each visitor, or over time."

### Requirement: A second trail added by hand is reported

Beside the page's own breadcrumb trail, a trail added by hand is not needed.
Each MUST be one row to improve, "Remove the breadcrumb trail added by hand",
its detail "This page already describes its trail, from where it sits in your
site." ("This article" in a template's view), with the fix "Remove it" and
Show. What it would need MUST NOT be asked, nor that it can show. A page
without its own trail MUST NOT get the row.

#### Scenario: A page under another with a pasted trail

- **WHEN** a page under "About us" also has a breadcrumb trail of one item added by hand
- **THEN** Checks MUST list "Remove the breadcrumb trail added by hand" to improve, and nothing about a second named item, and the Schema view MUST show only the page's own "Breadcrumb · Can show"

#### Scenario: Two pasted trails

- **WHEN** a page under "About us" has two breadcrumb trails added by hand
- **THEN** each row MUST name its trail by its crumbs: "Remove the breadcrumb trail “Jobs › Open roles” added by hand"

#### Scenario: In the hand-added JSON-LD

- **WHEN** the editor opens that trail in the hand-added JSON-LD
- **THEN** its line MUST read "Not needed: the page already describes its trail", and its form MUST offer "Remove this trail"

#### Scenario: Removing it

- **WHEN** the editor presses "Remove it" on that row
- **THEN** the trail MUST be gone from the hand-added JSON-LD, the rest of it kept, and the bar MUST say "Removed the breadcrumb trail added by hand" with Undo

#### Scenario: A top-level page with a pasted trail

- **WHEN** a top-level page has a breadcrumb trail added by hand
- **THEN** Checks MUST NOT list the row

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

- **WHEN** an upgraded site shares its site image on pages without one
- **THEN** a site administrator MUST see "Pages without an image share the same image" with "Make one from the title", which selects that choice in Site → Sharing

### Requirement: A page still named with the placeholder is named

A Canvas page whose name is still Canvas's placeholder for a new page MUST list "Name this page": to improve while it has never been published, to fix once published. Its detail MUST say where the name is given: the page's Title in Page data.

#### Scenario: A published page

- **WHEN** a published Canvas page is still named "Untitled page"
- **THEN** "Name this page" MUST be listed to fix

### Requirement: Links already shared keep their old preview

On a published page whose draft changes the shared title or image, "Links already shared keep their old preview for a while" MUST be listed as good to know, not counted.

#### Scenario: A new social title

- **WHEN** an editor changes the social title of a published page
- **THEN** that row MUST be listed until the change is published or undone

### Requirement: Stop date rules

The checks MUST say when a published target's typed stop date has passed, as
a fix that removes the stop date, and when a stop date is still ahead, as good
to know: a date passes at the end of its day, a date and time at that minute,
in the site's time zone. A template's rule MUST use the date of the node it
previews. The date MUST be written as the dialog writes every date
(seo-dialog), with its time of day when it has one; the scenarios assume a
site whose English dates read day first.

#### Scenario: A passed stop date

- **WHEN** a published page's stop date is 1 Mar 2026 and today is later
- **THEN** "Remove the stop date" MUST be listed to fix, saying "This page stopped showing in search after 1 March 2026.", with the fix "Remove the stop date"

#### Scenario: A stop date ahead

- **WHEN** a page's stop date is 12 Mar 2027 and today is earlier
- **THEN** "Stops showing after 12 March 2027" MUST be listed as good to know, with "Show stop date"

#### Scenario: A time earlier today

- **WHEN** a published page's stop date is today at 09:00 and it is now 15:00 in the site's time zone
- **THEN** the stop date MUST be listed to fix as passed, not as ahead

### Requirement: A linked stop date passes item by item

When a content type's stop date is linked to a field, a date the previewed
node has passed MUST be listed as good to know, with no fix and not counted:
each item leaving search after its own date is what the link asks for.

#### Scenario: A linked stop date the previewed item has passed

- **WHEN** "Every Event" links its stop date to End date and the previewed, published event ended on 1 Mar 2026
- **THEN** "Stopped showing after 1 March 2026" MUST be listed as good to know, with no fix and nothing counted
- **AND** "Remove the stop date" MUST NOT be listed

### Requirement: AI use is not read before its date

Until 1 February 2027, when the target's effective AI answers or AI training is not
"Allowed", the checks MUST list as good to know that AI use is read from that
date. The date MUST be one constant in the dialog.

#### Scenario: Before the date

- **WHEN** a page sets AI training "Not allowed" on 13 Nov 2026
- **THEN** "AI use is read from 1 February 2027" MUST be listed as good to know, and nothing MUST be counted

#### Scenario: After the date

- **WHEN** the same page is checked on 2 Feb 2027
- **THEN** that row MUST NOT be listed

### Requirement: Tags from the Metatag module are reported

When the target's head carries tags that come from the Metatag module, the
checks MUST list once, as good to know, how many and which, with a way to the
Output sheet.

#### Scenario: One tag from Metatag

- **WHEN** a page's head carries a theme colour from Metatag's defaults
- **THEN** "1 tag comes from the Metatag module" MUST be listed as good to know, naming `theme-color`

### Requirement: Verification missing from the home page is reported

When the site has verification codes and the front page is not a route the
module owns, the checks MUST say, as good to know and only to people who may
administer site settings, that the codes are not on the home page.

#### Scenario: A front page from Views

- **WHEN** an administrator opens Checks on a page, the site has a code and the front page is a Views page
- **THEN** "Verification codes are not on the home page" MUST be listed as good to know

#### Scenario: An editor without the site permission

- **WHEN** an editor without the administrative permission opens the same Checks
- **THEN** that row MUST NOT be listed

### Requirement: A Metatag default image is offered as the site's image

When Metatag's global defaults hold an `og:image` that owned pages no longer carry, site administrators MUST see, as good to know, that the module shares its own images, with "Use it for pages without an image", which selects "Use this image" in Site › Sharing with that image when it is a media item, and otherwise selects "Use this image" there for the image to be chosen. Once the site uses an image for pages without one, the row MUST NOT be listed.

#### Scenario: A site that relied on Metatag's image

- **WHEN** Metatag's global defaults hold an `og:image` from a media item and the module is enabled
- **THEN** a site administrator MUST see the row, and its action MUST select that image in Site › Sharing without saving

#### Scenario: The site already uses an image

- **WHEN** Site › Sharing uses an image for pages without one
- **THEN** the row MUST NOT be listed

### Requirement: The checks' front page includes a staged one

In the checks, "the front page" MUST include a page staged to become it when
Canvas publishes and MUST NOT include one staged to stop being it. The address
rules ("The home page's address keeps working") judge only a front page that
is not staged to change: neither a page staged to become it nor one staged to
stop being it. A page staged to stop being it that the site titles MUST be
asked to be renamed before publishing.

#### Scenario: A page staged as the homepage

- **WHEN** a page named "Home" is staged as the homepage
- **THEN** "Say what the site offers" MUST be listed for it, and "Your home page will show “Page not found”" MUST NOT, whatever its alias

#### Scenario: A page staged to stop being the homepage

- **WHEN** another page is staged as the homepage
- **THEN** the current home page MUST NOT list "Say what the site offers" or "Show your home page in search"

#### Scenario: Leaving with a vague name

- **WHEN** another page is staged as the homepage and the current one, named "Home", is titled by the site
- **THEN** "Rename the page before you publish" MUST be listed to improve, and its detail, and the line under the Title field, MUST be "This page stops being the home page when you publish, and its name, “Home”, then titles it. Rename the page in Page data to say what it is."

### Requirement: Hiding the home page is graded by where it is set

On the front page, published or staged to become it, a noindex MUST be listed
as "Show your home page in search": to fix when it comes from the page, its
content type, its default-language version or the site settings; to improve
when only a configuration override explains it. The detail MUST say what search
engines read from the home page, as true for the site's setup (seo-dialog).

#### Scenario: Hidden on the page

- **WHEN** the published front page sets noindex
- **THEN** "Show your home page in search" MUST be listed to fix, with "Show in search results" as its fix

#### Scenario: Hidden for the whole site

- **WHEN** the site settings set noindex and the front page is published
- **THEN** the row MUST be listed to fix, with "Set for the whole site.", leading to the setting for people who may administer site settings

#### Scenario: Hidden by a settings file

- **WHEN** only a configuration override makes the front page's robots tag say noindex
- **THEN** the row MUST be listed to improve, saying the setting applies to this environment only and does not travel with configuration

#### Scenario: About to become the home page

- **WHEN** a hidden page is staged as the homepage
- **THEN** the row MUST be listed to fix, saying "This page becomes your home page when you publish."

#### Scenario: A site in a subdirectory

- **WHEN** the public base is `https://www.example.com/shop` and the front page is hidden
- **THEN** the detail MUST NOT say that search engines read the site name from the home page

### Requirement: Sending search engines away from the home page is to fix

On the front page, an emitted canonical link that is not exactly the front
page's own address MUST be listed to fix, with no normalisation of scheme,
host or trailing slash. When the canonical is the target's own value, the fix
MUST remove it.

#### Scenario: An override on the home page

- **WHEN** the front page sets the canonical `/welcome`
- **THEN** "Your home page sends search engines to another address" MUST be listed to fix, with "Remove" as its fix

#### Scenario: An insecure address

- **WHEN** the public base is `https://www.example.com` and the front page sets the canonical `http://www.example.com/`
- **THEN** the row MUST be listed to fix

### Requirement: Home page previews and links are judged by their cost

On the front page, text previews off (nosnippet, or a text limit of zero) and
links not followed MUST each be listed to improve. The text preview row MUST
say that brand searches then show no description and that AI answers in
search cannot quote the page.

#### Scenario: Text previews off on the home page

- **WHEN** the front page sets nosnippet
- **THEN** "Text previews are off on your home page" MUST be listed to improve, and "Text previews are off" MUST NOT

#### Scenario: Links not followed

- **WHEN** the front page sets nofollow
- **THEN** "Search engines won't follow links from your home page" MUST be listed to improve

### Requirement: The home page's name says what the site offers

On the front page, the checks MUST list "Say what the site offers" to improve
when the page's name, the title without the site name and separators, or the
shared title is empty, a name of the site, or a vague word of the translation's
language. Its detail MUST name the vague part: the page's name, renamed in Page
data, with no suggestion and no field to show (with a vague title set too,
both); else a social title of its own; else the title, which a suggestion may
fix.

#### Scenario: The page is named Home

- **WHEN** the English front page is named "Home" and has no title or social title of its own, whether the front page setting names its alias or its permanent address
- **THEN** "Say what the site offers" MUST be listed to improve, and its detail, and the line under the Title field, MUST be "This page is called “Home”, so your site name titles it. Rename the page in Page data to say what the site offers.", with no "Suggest" and no "Show"

#### Scenario: Named Home, with the brand as its title

- **WHEN** the front page is named "Home" and its search title is set to "Example Studio", the site's name
- **THEN** the detail MUST be "This page is called “Home”, and the title set here is only your site's name. Rename the page in Page data, then rewrite or clear the title.", and "Show" MUST lead to the title

#### Scenario: A title that is only the brand

- **WHEN** the front page's title is "Example Studio" and the site is named "Example Studio"
- **THEN** "Say what the site offers" MUST be listed to improve, and a suggested title that says what the site offers MUST clear it

#### Scenario: A vague word as the title

- **WHEN** the front page is named "Pricing for teams" and its search title is "Welcome"
- **THEN** the detail MUST say "“Welcome” says nothing about the site.", never that the title is only the site's name

#### Scenario: Drupal's site name

- **WHEN** the identity is named "Humanify Studio", Drupal's site name is "Humanify" and the front page is named "Humanify"
- **THEN** "Say what the site offers" MUST be listed, and the site's name MUST title the page

#### Scenario: A vague word in another language

- **WHEN** the Finnish front page is named "Etusivu"
- **THEN** "Say what the site offers" MUST be listed to improve

#### Scenario: A word vague only in another language

- **WHEN** the German front page is named "Start Up Labs" and only English lists "start"
- **THEN** "Say what the site offers" MUST NOT be listed

#### Scenario: Only the shared title is vague

- **WHEN** the front page is named "Accounting software for small firms" and its social title is "Home"
- **THEN** "Say what the site offers" MUST be listed to improve, leading to the social title

#### Scenario: A node home page

- **WHEN** the front page is a node named "Home" rendered by a template
- **THEN** the row MUST say the name is the node's title and to rename the node, never Page data, and MUST NOT offer to set a title for this node alone

### Requirement: The home page's address keeps working

On the front page, the checks MUST list to fix: a front page setting, as the
translation's language reads it, that holds the alias Page data shows while the
draft alias differs (ignoring case; a cleared one too); a language in which the
front page has a published translation but the setting finds no front page.
Fixes MUST point a site administrator to the page's permanent address, or to
Basic site settings when there is none (a page per language).

#### Scenario: A new alias for the home page

- **WHEN** the front page setting is `/home` and an editor changes the page's alias to `/start` in Canvas
- **THEN** "Your home page will show “Page not found”" MUST be listed to fix before publishing, naming the permanent address `/page/5`

#### Scenario: A cleared alias

- **WHEN** the front page setting is `/home` and an editor clears the page's alias in Canvas
- **THEN** the row MUST be listed to fix, saying the page may have no address of its own once published

#### Scenario: A language without a home page

- **WHEN** the front page setting is page 5's English alias and page 5 has a published Finnish translation
- **THEN** "/fi doesn't open your home page" MUST be listed to fix

#### Scenario: Another case

- **WHEN** the front page setting is `/Home` and the page's alias is `/home`
- **THEN** "Your home page will show “Page not found”" MUST NOT be listed

#### Scenario: An older alias the page keeps

- **WHEN** the front page setting is `/start`, an older alias of the page, and Page data shows its newer alias `/home`
- **THEN** "Your home page will show “Page not found”" MUST NOT be listed, before or after an editor changes `/home`

#### Scenario: Set by its permanent address

- **WHEN** the front page setting is `/page/5`
- **THEN** neither row MUST be listed, whatever the page's aliases

#### Scenario: An editor without the site permission

- **WHEN** an editor who may not administer site configuration sees either row, also when each language has its own home page
- **THEN** the detail MUST say that a site administrator can fix it, and offer no action

### Requirement: A prefixed default language is reported on the home page

On a site that negotiates the content language by URL path prefix and gives the
default language a prefix, the front page MUST list to improve that `/` and the
prefixed root show the same page while the site's markup names `/` as the home
page.

#### Scenario: English under /en

- **WHEN** the default language English has the prefix `en`
- **THEN** the row MUST be listed to improve, recommending to remove the prefix, or else to redirect `/` to `/en`

#### Scenario: Languages by domain

- **WHEN** languages are negotiated by domain
- **THEN** the row MUST NOT be listed

### Requirement: A home page that lists things is not one item

On a Canvas page that is the front page, a structured data type of Product,
or of Article or its kinds, MUST be listed to improve, saying to describe each
item on its own page. A node home page MUST NOT list it: its type is set for
every item of its kind.

#### Scenario: A home page typed as an article

- **WHEN** the front page's type is Blog post
- **THEN** "Your home page lists articles" MUST be listed to improve

#### Scenario: A home page typed as a product

- **WHEN** the front page's type is Product
- **THEN** "Your home page shows many products" MUST be listed to improve

### Requirement: The home page's share image is chosen on purpose

On the front page, when the shared image is the site card, a good-to-know row
MUST say so and lead to the social image. A page's own image shared MUST NOT
be listed: links show what the page shows.

#### Scenario: The hero image is shared

- **WHEN** the front page has no social image and its page image resolves
- **THEN** no row about the shared image MUST be listed

#### Scenario: The site card is shared

- **WHEN** the front page named "Home" has no image and shares the site card
- **THEN** "Links to your home page show your logo and site name" MUST be listed as good to know

### Requirement: The site name is one name

For people who can administer SEO site settings, the front page MUST list as
good to know when the identity name differs from the site name in the default
language without overrides, unless the site name is already one of its
alternate names, or, with no identity name, when the site name's translations
differ.

#### Scenario: Two names

- **WHEN** the identity is named "Example Studio" and the site "Example"
- **THEN** the row MUST offer to add "Example" as an alternate name while the identity has fewer than five, with five MUST only advise one name in both, and once "Example" is one, the row MUST NOT be listed

#### Scenario: A translated site name

- **WHEN** the identity has no name and the site name is translated differently in Finnish
- **THEN** the row MUST say that search engines use one site name per site and lead to the identity name

#### Scenario: Same name in another language

- **WHEN** the identity name equals the default-language site name and the editor works in Finnish
- **THEN** the row MUST NOT be listed

### Requirement: An address from an Address field is judged as its default

A part of an address linked to the very field part it follows by default
MUST be judged as that default is: never compared with the page's text.
Following the field by default and linking every part to it MUST give the
same checks.

#### Scenario: The recommended step

- **WHEN** "Every Venue" follows its Address field by default, and each part is then linked to its counterpart in Address
- **THEN** the count of issues MUST stay the same, and no "Couldn't find" issue MUST name the address or a part of it

### Requirement: An address is looked for once, by its street or city

Any other set part of an address (another field, another part of the
field, a field through a reference, typed) MUST be judged with its
address, once: "Couldn't find the address on this page" ("the venue's
address" for a venue's), to improve, only when its street or city is set
so and neither, as the head reads them, is on the page. A postal code, a
region or a country alone MUST never be looked for.

#### Scenario: Another field

- **WHEN** the city is linked to a separate City field, and the page shows neither that city nor the venue's street
- **THEN** "Couldn't find the address on this page" MUST be listed to improve, once

#### Scenario: The street on the page

- **WHEN** the city is linked to a separate City field whose value the page never shows, and the page shows the venue's street
- **THEN** no "Couldn't find" issue MUST name the address

#### Scenario: A venue's address through a reference

- **WHEN** "Every Event"'s venue address is linked part by part to "Venue › Address" and the page shows neither the venue's street nor its city
- **THEN** "Couldn't find the venue's address on this page" MUST be listed to improve, once, leading to the venue's Street address: the event has no default it matches

#### Scenario: The step the guidance asks for

- **WHEN** "Every Event" asks for the venue's city and country, an editor uses "Link all parts to Venue › Address", and the event page shows the venue's street but not its postal code or city
- **THEN** the count of issues MUST NOT rise

### Requirement: An address whose field is gone is one issue

The parts of one address linked to the same field that no longer exists
MUST be listed as one issue to fix, "Link the address again", on the first
of them, whose "Link another field" opens that part's link menu, where the
whole address can be linked again in one step.

#### Scenario: The Address field is deleted

- **WHEN** "Every Venue"'s street, city and country are linked to its Address field and the field is deleted
- **THEN** Checks MUST list one "Link the address again" for them, not one issue per part

#### Scenario: Link another field

- **WHEN** the editor activates "Link another field" on that issue, by mouse or keyboard
- **THEN** the Address sheet MUST open with Street address's link menu open

### Requirement: A date is found however the page writes it

A date detail, alone or in a composition, MUST count as on the page when the
page shows the same day in any common writing: the month in words before or
after the day, with or without a weekday, an ordinal, the language's connector
word or the year; either end of a range, with weekdays or in digits; year
first; digits in either order; or a time element naming that day. The time of
day MUST NOT be compared. Another day, month or year MUST NOT count, nor a
time's hours or minutes.

#### Scenario: Day first on an English site with no country

- **WHEN** the site's language is English with no default country, an Event starts on 12 February 2027 at 18:00, and its page shows "Friday 12 February 2027, 18.00–20.30"
- **THEN** no "Couldn't find the date" issue MUST be listed, in Checks, under Starts or on the stage's line

#### Scenario: Other common writings

- **WHEN** the same Event's page shows only one of "Fri, 12 Feb 2027 - 18:00", "February 12th, 2027 at 6pm", "Fri 12 February · 18:00" or "2027-02-12"
- **THEN** the date MUST count as on the page

#### Scenario: Another of the site's languages

- **WHEN** the site has English and Finnish, and the English Event's page shows only "perjantai 12. helmikuuta 2027 klo 18"
- **THEN** the date MUST count as on the page

#### Scenario: A connector word between the parts

- **WHEN** the site's language is Spanish and the Event's page shows only "12 de febrero de 2027"
- **THEN** the date MUST count as on the page
- **AND** a page that shows only "12 de febrero de 2026" MUST get a "Couldn't find the date" issue

#### Scenario: Digits in either order

- **WHEN** the site has no default country and the page shows only "12/02/2027", or only "2/12/2027"
- **THEN** the date MUST count as on the page
- **AND** an Event starting on 2 March 2027 whose page shows only "13/02/2027" MUST get a "Couldn't find the date" issue

#### Scenario: A range written day first

- **WHEN** the Event starts on 12 February 2027 and its page shows only "12–14 February 2027"
- **THEN** the date MUST count as on the page
- **AND** an Event starting on 13 February 2027 with the same page MUST get a "Couldn't find the date" issue

#### Scenario: A range with weekdays

- **WHEN** the Event starts on 12 February 2027 and its page shows only "Friday 12 – Saturday 13 February 2027", or, on a Finnish site, only "perjantai 12. – lauantai 13. helmikuuta 2027", or, on a Portuguese site, only "sexta-feira, 12 – sábado, 13 de fevereiro de 2027", or, on a Spanish site, only "lun. 12 – mar. 13 de feb. de 2027"
- **THEN** the date MUST count as on the page
- **AND** an Event starting on 14 February 2027 with the same page MUST get a "Couldn't find the date" issue, and so MUST a page that shows only "Room 12, floor 13 February 2027"

#### Scenario: A range in digits

- **WHEN** a Finnish site's Event starts on 12 February 2027 and its page shows only "12.–13.2.2027", or only "pe 12.–la 13.2.2027"
- **THEN** the date MUST count as on the page
- **AND** an Event starting on 14 February 2027 with the same page MUST get a "Couldn't find the date" issue

#### Scenario: The end of a range written month first

- **WHEN** an Event's end date is 14 February 2027 and its page shows only "February 12–14, 2027", or only "Jan 30 – Feb 14, 2027"
- **THEN** the end date MUST count as on the page

#### Scenario: A number before a month-first date

- **WHEN** an English site's Event starts on 12 February 2027 and its page shows only "Tickets $15 · February 12, 2027", or only "Doors 19:00 · February 12, 2027"
- **THEN** the date MUST count as on the page

#### Scenario: An ordinal with "of"

- **WHEN** a British site's Event starts on 20 May 2027 and its page shows only "Join us on the 20th of May 2027."
- **THEN** the date MUST count as on the page
- **AND** a page that shows only "the 20th of May 2026" MUST get a "Couldn't find the date" issue

#### Scenario: A time after the month

- **WHEN** the Event starts on 18 February 2027 and its page shows only "Fri 12 February · 18:00"
- **THEN** a "Couldn't find the date" issue MUST be listed

#### Scenario: A time's minutes are not a day

- **WHEN** an Event starts on 30 March 2027 and its page shows only "Doors 18:30 · March 12, 2027", or only "18:30 March 2027", or, on a Finnish site, only "klo 18.30, 12. maaliskuuta 2027"
- **THEN** a "Couldn't find the date" issue MUST be listed
- **AND** an Event starting on 12 February 2027 whose page shows only "Doors 18:30 · February 12" MUST NOT get one

#### Scenario: Accepted looseness

- **WHEN** an Event starts on 2 December 2027 and its page shows only "12/02/2027", or starts on 3 February 2027 and its page shows only "Room 3, 12 February 2027" or "Room 3, 12.2.2027", or starts on 12 February 2027 and its page shows only "Room 12, Saturday 13 February 2027" or "Fri 12 Feb 26"
- **THEN** the date MUST count as on the page: digits count in either order, a number may stand before a day-first date as the start of a range, also when a weekday stands before the range's second day, and two digits after a month in words are read as a time, not a year

#### Scenario: Another day that contains the day

- **WHEN** a British site's Event starts on 2 February 2027 and its page shows only "Friday 12 February 2027"
- **THEN** "Couldn't find the date 2 February 2027 on this page" MUST be listed to improve

#### Scenario: Another year

- **WHEN** the Event starts on 12 February 2027 and its page shows only "12 February 2026"
- **THEN** a "Couldn't find the date" issue MUST be listed
- **AND** so MUST a page that shows only "February 12–14, 2026", "February 12 and 19, 2026" or "February 12, 6 pm, 2026": a range end, a list or a time before another year does not hide it

#### Scenario: A time element

- **WHEN** the Event starts on 12 February 2027 at 18:00 at +02:00, and the page's only date is `<time datetime="2027-02-12T16:00:00Z">` around text the check cannot read
- **THEN** the date MUST count as on the page

#### Scenario: A time element and a start typed without an offset

- **WHEN** a site in Helsinki has an Event whose typed start is 31 July 2027 at 01:30, with no offset, and the page's only date is `<time datetime="2027-07-30T22:30:00Z">`, the same moment
- **THEN** the date MUST count as on the page: the element is read in the site's time zone, where the head prints the start
- **AND** a start typed as 30 July 2027 at 01:30 MUST get a "Couldn't find the date" issue

#### Scenario: A date in a composed name

- **WHEN** "Every Event"'s name is Title, " · ", Starts, the page shows the title and "Fri 12 February · 18:00", and no other detail holds Starts
- **THEN** no "Couldn't find" issue MUST be listed for the name

### Requirement: A date not found is named as the dialog writes every date

Every issue that names a date not found on the page MUST write it as the
dialog writes every date (seo-dialog), in the locale of the server's words
for the item, without its time of day: in Checks, under its field and on the
stage's line alike. A date field of a composition MUST be named the same way.

#### Scenario: One style on a site with no country

- **WHEN** an English site with no default country has an Event starting on 12 May 2027 at 18:00, and the page never shows that day
- **THEN** Checks, the Starts field and the stage's line MUST all say "Couldn't find the date May 12, 2027 on this page"
- **AND** the read-back sentence MUST write the start as "May 12, 2027, 18:00"

#### Scenario: A composed date field

- **WHEN** "Every Event"'s name is Title, " · ", Starts on a British site, no other detail holds Starts, and the page never shows the start's day
- **THEN** "Couldn't find Starts (12 May 2027) on this page" MUST be listed to improve

### Requirement: Profiles that differ from the site's links are reported

For people who can administer SEO site settings, while the saved Profiles hold
an address, a row to improve, "Match the profiles your site links", MUST name
each suggested profile that no typed one matches, and each typed profile on a
suggested profile's host that matches none of them, compared as Site compares
them. Typed profiles on other hosts MUST NOT be reported. The row MUST lead to
Profiles.

#### Scenario: A profile the typed list misses

- **WHEN** Profiles hold one network profile, and two components in a page region link that profile and another
- **THEN** the row MUST say "Every page links ‹address›, which Profiles don't list." with the other profile's short address only

#### Scenario: A changed handle

- **WHEN** Profiles hold `https://‹host›/@old` and the footer links `https://‹host›/@new`
- **THEN** the row MUST say "Every page links ‹host›/@new, which Profiles don't list. Profiles list ‹host›/@old, which your site doesn't link."

#### Scenario: A knowledge base entry

- **WHEN** Profiles hold a knowledge base entry and both of the site's profile links, and the site links nothing on the knowledge base's host
- **THEN** the row MUST NOT be listed

#### Scenario: The same profile written differently

- **WHEN** a profile is typed as `https://‹host›/Example` and the footer links it as `http://WWW.‹host›/Example/`
- **THEN** the row MUST NOT be listed; a path in other capitals MUST count as another profile

#### Scenario: Nothing typed

- **WHEN** no profile is typed and the site links two network profiles
- **THEN** this row MUST NOT be listed, and the count MUST NOT include them

#### Scenario: An editor without site permission

- **WHEN** the typed profiles miss one of the site's and the editor may not administer site settings
- **THEN** the row MUST NOT be listed

### Requirement: One fix matches the site's profiles

The row "Match the profiles your site links" MUST offer "Use these profiles",
which keeps the other typed profiles in their order, puts a missing one on
the same host in the place of each it names as not linked (dropping it where
there is none), and adds the other missing ones at the end, only while the
result holds at most ten addresses; otherwise it MUST offer no fix.

#### Scenario: Adding the missing profile

- **WHEN** the row names one missing profile and the administrator presses "Use these profiles"
- **THEN** Profiles MUST hold the typed profile and the missing one, in that order, unsaved

#### Scenario: Replacing a changed handle

- **WHEN** Profiles hold `https://‹host›/@old` and a knowledge base entry, the footer links `https://‹host›/@new`, and the administrator presses "Use these profiles"
- **THEN** Profiles MUST hold `https://‹host›/@new` and the knowledge base entry, in that order

#### Scenario: Too many to add

- **WHEN** Profiles hold nine addresses on hosts the site doesn't link, and the site links two network profiles
- **THEN** the row MUST be listed with no fix
