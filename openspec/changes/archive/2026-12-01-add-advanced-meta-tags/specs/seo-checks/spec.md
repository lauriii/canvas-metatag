## ADDED Requirements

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
