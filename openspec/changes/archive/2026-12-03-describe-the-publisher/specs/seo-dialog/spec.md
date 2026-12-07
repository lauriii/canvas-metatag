## MODIFIED Requirements

### Requirement: Site settings save explicitly and apply at once

Site changes MUST NOT be saved until "Save and apply", or Ctrl/Cmd+Enter.
While unsaved, the bar MUST say "Live on every page when saved" with
"Discard" and "Save and apply", whatever the change: every Site setting
applies to every page. Only a warning of its own replaces that line (the site
hidden from search, a removed code, structured data changed elsewhere), and
the button still says what applies. Discard MUST return to the saved settings, with Undo
until the next edit or for ten seconds while the focus is elsewhere; Undo
MUST bring back the refused fields' reasons too. Refused Site fields MUST
show their reasons and stay unsaved, and the button MUST still read "Save
and apply". Unsaved Site changes MUST survive the editor moving on and the
dialog closing.

#### Scenario: Saving

- **WHEN** an administrator presses Save and apply
- **THEN** the status MUST say "Saved · live now" for two seconds, then "Live site settings"

#### Scenario: One wording

- **WHEN** an administrator changes the separator, or the identity's name
- **THEN** the bar MUST say "Live on every page when saved" with "Save and apply" for both

#### Scenario: A side-menu click closes the dialog

- **WHEN** an administrator changes the site's name and a side-menu click closes the dialog
- **THEN** reopening MUST show the changed name, still unsaved, with Save and apply

#### Scenario: The editor moves on

- **WHEN** the editor opens another page while Site has unsaved changes
- **THEN** the Site changes MUST stay, unsaved

### Requirement: Site has a Services group for verification codes

Site MUST have a group "Services" after Visibility, listing each verification
code with its tag name, the code and a Remove button, then an input "Paste a
verification tag or code", then an "Other tags" row. A pasted whole tag MUST
become a code row; every verification tag of a paste MUST become one, up to
the limit of 10 codes, and the dialog MUST say what was not added. A bare code
MUST ask which tag it is for, until the input changes. Codes MUST save with
Site's Save and apply.

#### Scenario: Pasting a whole tag

- **WHEN** an administrator pastes a verification meta tag into the input and presses Enter
- **THEN** a new row MUST show the tag's name and code, the input MUST be empty, and the bar MUST say "Live on every page when saved"

#### Scenario: Pasting a bare code

- **WHEN** an administrator pastes a code without a tag
- **THEN** the dialog MUST ask at once "Which tag is this code for?" with the verification names, in sight, and add the row once one is picked

#### Scenario: The code is cleared

- **WHEN** an administrator clears the input while "Which tag is this code for?" is asked
- **THEN** the question MUST go, and nothing MUST be added

#### Scenario: Several tags pasted at once

- **WHEN** an administrator pastes two verification tags and an `og:title` tag in one snippet
- **THEN** both codes MUST be added, and the dialog MUST say under the input, quietly and not as an error, "Added 2 codes. The other tags aren't verification codes; paste them in Other tags to see what can be added." (meta and link tags alike are other tags), until the input changes or the site settings are saved or discarded

#### Scenario: A code already listed

- **WHEN** an administrator pastes a verification tag whose name and code are already listed
- **THEN** nothing MUST be added, and the dialog MUST say "Already here."

#### Scenario: Removing a code

- **WHEN** an administrator removes a saved code
- **THEN** the bar MUST say "Removing a code can disconnect the site from that service." with "Discard" and "Save and apply"

#### Scenario: Without the site permission

- **WHEN** an editor without the administrative permission opens Site
- **THEN** the codes MUST be shown without Remove, and the input MUST be replaced by "Only people who administer SEO site settings can add codes."

## ADDED Requirements

### Requirement: A place's hours and a workplace can be the publisher's

Once the identity has opening hours, the opening hours sheet of a place MUST offer "Same as ‹Site›", which copies them. Once the identity's address is complete, a job's workplace MUST offer "At ‹Site›'s address". (Handed over by `populate-every-schema-type`, H2.)

#### Scenario: Same hours as the site

- **WHEN** the identity is open Mon–Fri 09:00–17:00 and an editor presses "Same as Humanify Studio" in a place's hours sheet
- **THEN** the week MUST read Mon–Fri 09:00–17:00
