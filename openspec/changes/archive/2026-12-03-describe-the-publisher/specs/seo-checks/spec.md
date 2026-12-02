## MODIFIED Requirements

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

### Requirement: Site identity is reported only to those who can fix it

For people who can administer SEO site settings, the checks MUST list as good to
know what search engines do not know about who runs the site: no name, no logo,
no profile link. A name is the identity's, else Drupal's Site name, never the
website's own site name; profiles that follow a component count by what they
ship now. It MUST lead to the first gap in Site settings. Others MUST NOT
see it.

#### Scenario: An incomplete identity

- **WHEN** the site has a name but no logo and no profile link
- **THEN** the row MUST say "Search engines know little about who runs this site: no logo, no profile link."

#### Scenario: The site name stands in

- **WHEN** the identity has no name but the site has one
- **THEN** a missing name MUST NOT be reported

#### Scenario: Only the website's own name

- **WHEN** the identity has no name, Drupal's Site name is empty and the identity's site name is set
- **THEN** a missing name MUST be reported

#### Scenario: Profiles that follow the footer

- **WHEN** no profile is typed and Profiles follow the footer's two profile links
- **THEN** a missing profile link MUST NOT be reported, and the Site stage MUST NOT ask to add one

#### Scenario: An editor without site permission

- **WHEN** the site has no logo and the editor may not administer site settings
- **THEN** the identity row MUST NOT be listed

## ADDED Requirements

### Requirement: Typed profiles that differ from the footer are reported

For people who can administer SEO site settings, when the identity's typed
profiles differ from the profile links of the last component that renders
with the front page and has some (the footer, mostly), a row to improve MUST
say so, naming that component by its label, and offer "Use the ‹label›'s
profiles", which links Profiles to those links. Only links that would be
ticked as profiles MUST be compared.

#### Scenario: A missing profile

- **WHEN** the typed profiles are one network profile and the footer links two network profiles and a partner agency
- **THEN** "Match your footer's profiles" MUST be listed, saying "Your footer links ‹host› and ‹host›. Follow the footer so your profiles stay in step." with the two profiles' hosts only, and "Use the footer's profiles"

#### Scenario: Linked profiles

- **WHEN** Profiles is linked to the footer
- **THEN** the row MUST NOT be listed
