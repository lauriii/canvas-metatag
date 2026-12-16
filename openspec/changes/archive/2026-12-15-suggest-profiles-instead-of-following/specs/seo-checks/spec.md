## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Typed profiles that differ from the footer are reported

**Reason**: It compared typed profiles with the links of one component, was
counted even when no profile was typed, and its fix linked Profiles to that
component, which no longer exists.

**Migration**: See "Profiles that differ from the site's links are reported",
"One fix matches the site's profiles", and the identity row in "Site identity
is reported only to those who can fix it".

## ADDED Requirements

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
