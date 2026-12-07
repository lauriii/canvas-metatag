# Proposal

## Why

The product owner read "A product people buy" and asked why it isn't just
"Product": the extra words read as filler. Each kind already has a line saying
what it is not for, and that line is where the qualifier belongs.

## What Changes

- **Kind labels:** "A product people buy" becomes "A product", "An event
  people attend in person" becomes "An event", and "A place people visit"
  becomes "A place" (its type label becomes "Place"). Their "Not for …" lines
  stay as they are and still say which pages don't fit.
- **Type descriptions:** "Something people buy, with its price and stock."
  becomes "A product, with its price and stock.", "A service people can buy."
  becomes "A service, with its prices." and "A course people can take."
  becomes "A course."
- **A place's fallback sentence:** "{name}, a place people visit." becomes
  "{name}, a place."
- "Plans for a service" stays: it says the page carries prices, and it is
  the deliberate default for pricing components (decision 6).

## Impact

- `data/schema-types.json`, `data/search-features.json` and the generated
  `src/RegistryStrings.php`. Sites that translated the old strings need to
  translate the new ones.
- Tests that name the labels, README and the specs.
