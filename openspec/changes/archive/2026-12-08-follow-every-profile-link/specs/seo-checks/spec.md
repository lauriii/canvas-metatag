## RENAMED Requirements

- FROM: `### Requirement: Typed profiles that differ from the footer are reported`
- TO: `### Requirement: Profile links the identity misses are reported`

## MODIFIED Requirements

### Requirement: Profile links the identity misses are reported

For people who can administer SEO site settings, while profiles are typed,
each of the site's profile links (in page regions, else on the front page)
missing from them MUST be named in one row to improve, by where it is and
its host. Typed profiles the site does not link MUST NOT be reported.
While no profile ships, these links MUST be named in the identity row
instead, never counted, with "Use these profiles"; while it offers that,
the row MUST lead to Profiles, not to the first gap.

#### Scenario: A profile in each of two components

- **WHEN** the typed profiles are one network profile, and two components in a page region each link one network profile, one of them the typed one
- **THEN** "Match the profiles your site links" MUST be listed, saying "Every page links ‹host›, which Profiles don't list." with the missing profile's host only, and "Use these profiles", which makes Profiles follow both links

#### Scenario: A missing profile

- **WHEN** the typed profiles are one network profile and the footer links two network profiles and a partner agency
- **THEN** the row MUST name the other profile's host only, never the partner's

#### Scenario: The same profile written differently

- **WHEN** a profile is typed as `https://` without `www.` and the footer links it with `http://www.`, its host in capitals and a trailing slash
- **THEN** it MUST NOT be reported as missing, and no fix MUST add it again; a path in other capitals MUST count as another profile

#### Scenario: A video on the home page

- **WHEN** the typed profiles hold every profile link of a page region, and the front page's content links a video on a listed profile host
- **THEN** the row MUST NOT be listed

#### Scenario: More typed than linked

- **WHEN** the typed profiles hold every profile link of the site and a knowledge base entry
- **THEN** the row MUST NOT be listed

#### Scenario: A typed profile the site does not link

- **WHEN** the typed profiles are a knowledge base entry and one of the site's two profile links
- **THEN** the row MUST offer "Add these profiles", which adds the missing link to the typed profiles and keeps the entry

#### Scenario: Too many to add

- **WHEN** nine typed profiles are none of the site's, and the site links two network profiles
- **THEN** the row MUST offer no fix, and Site › Profiles MUST still say "Every page links ‹host› and ‹host›, which Profiles don't list."

#### Scenario: On the home page only

- **WHEN** the missing profile link is in a component on the front page, and none is in a page region
- **THEN** the row MUST say "Your home page links ‹host›, which Profiles don't list."

#### Scenario: Nothing set up

- **WHEN** no profile is typed or followed and two components in a page region each link one network profile
- **THEN** no row to improve MUST be listed for profiles, the count MUST NOT include them, and the identity row MUST add "Every page links ‹host› and ‹host›." with "Use these profiles", and MUST lead to Profiles even when the logo is missing too

#### Scenario: Followed links all gone

- **WHEN** Profiles follow links whose components the site no longer has, and the site links two other network profiles
- **THEN** no row to improve MUST be listed, and the identity row MUST name the two profiles with "Use these profiles"

#### Scenario: Linked profiles

- **WHEN** Profiles follow some of the site's links and at least one ships
- **THEN** the row MUST NOT be listed
