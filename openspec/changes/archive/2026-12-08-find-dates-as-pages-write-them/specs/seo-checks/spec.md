## ADDED Requirements

### Requirement: A date is found however the page writes it

A date detail, alone or as a field of a composition, MUST count as on the
page when the page shows the same day in any common writing: the month in
words before or after the day, with or without a weekday, an ordinal, the
language's own connector word or the year; either end of a range; year first;
digits in either order; or a time element naming that day. The time of day
MUST NOT be compared. Another day, month or year MUST NOT count, nor a time
written after the month.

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

#### Scenario: Accepted looseness

- **WHEN** an Event starts on 2 December 2027 and its page shows only "12/02/2027", or starts on 3 February 2027 and its page shows only "Room 3, 12 February 2027", or starts on 12 February 2027 and its page shows only "Fri 12 Feb 26"
- **THEN** the date MUST count as on the page: digits count in either order, a number may stand before a day-first date as the start of a range, and two digits after a month in words are read as a time, not a year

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
