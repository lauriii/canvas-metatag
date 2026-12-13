## ADDED Requirements

### Requirement: Page data points to the SEO dialog

While Canvas lists the SEO dialog, Page data of an editor with `edit canvas
metatag` MUST show no description input, and no image input while the page
has none of its own. Its SEO section MUST add no input, MUST NOT fold, and
MUST start with "Search and sharing settings for this page are in SEO." and
"Open SEO", which opens the dialog or, if Canvas does not, says where SEO is
and shows the description input. Otherwise Page data MUST keep Canvas's
description and image inputs.

#### Scenario: A page on a fresh site

- **WHEN** an editor with `edit canvas metatag` opens Page data of a page without an image of its own
- **THEN** it MUST show no description or image input, and MUST show the line with "Open SEO", and the title, URL alias and page template MUST stay as Canvas shows them

#### Scenario: Opening the dialog

- **WHEN** the editor presses "Open SEO", by mouse, or by keyboard with Enter or Space
- **THEN** the SEO dialog MUST open on the page being edited, and once it is closed, focus MUST be back on "Open SEO" unless the editor moved it elsewhere; pressing "Open SEO" while the dialog is open MUST leave it open, still following the page

#### Scenario: After a publish

- **WHEN** the editor publishes the page and Canvas builds Page data again
- **THEN** the SEO section MUST still be the line and "Open SEO", with nothing to fold, and "Open SEO" MUST still open the dialog

#### Scenario: The description is still saved

- **WHEN** the editor changes the description in the dialog, then the title in Page data, and reloads the editor
- **THEN** the page's draft MUST hold both, and the description MUST still have no input in Page data

#### Scenario: A page with an image of its own

- **WHEN** an editor with `edit canvas metatag` opens Page data of a page whose Image field holds an image that still exists
- **THEN** the image input MUST stay, saying "Shared when no image is chosen in SEO.", and MUST stay while the editor removes the image; the removal MUST be saved, and once the page is published, Page data MUST no longer show it

#### Scenario: An image that no longer exists

- **WHEN** the page's Image field refers to media that was deleted
- **THEN** Page data MUST show no image input for an editor with `edit canvas metatag`, and the page's next save MUST drop the reference, so that the page can be published

#### Scenario: Without the permission

- **WHEN** an editor who may edit the page but lacks `edit canvas metatag` opens Page data
- **THEN** Canvas's "SEO settings" section MUST show its description and image inputs, without the line

#### Scenario: When Canvas does not open the dialog from the button

- **WHEN** the editor presses "Open SEO" and Canvas does not open the SEO dialog
- **THEN** the button and the line MUST be hidden, the section MUST say SEO is under Extensions, and the description input MUST show again, with focus, its screen reader description saying where SEO is

#### Scenario: Without the SEO dialog

- **WHEN** Canvas lists no SEO extension and an editor with `edit canvas metatag` opens Page data
- **THEN** Canvas's "SEO settings" section MUST show its description and image inputs, without the line
