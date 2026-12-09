## MODIFIED Requirements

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
