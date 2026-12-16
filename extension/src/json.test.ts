import { describe, expect, it } from 'vitest';
import { set, value } from './json';

const RATING = `[
  {
    "@type": "EmployerAggregateRating",
    "@id": "#employer-rating",
    "itemReviewed": { "@id": "#acme-logistics" },
    "ratingValue": 4.2,
    "ratingCount": 318,
    "x-internal": "keep me",
    "bestRating": 5
  }
]`;

describe('one text, two views', () => {
  it('R2, R6: a form edit changes only its value’s bytes, and keeps unknown keys in place', () => {
    const next = set(RATING, [0, 'ratingValue'], 4.5);
    expect(next).toBe(RATING.replace('4.2', '4.5'));
    expect(next.indexOf('"x-internal": "keep me"')).toBe(RATING.indexOf('"x-internal": "keep me"'));
  });

  it('R3: a new detail goes at the end of its item; R13: a second item makes a list', () => {
    const one = '{\n  "@type": "Rating",\n  "ratingValue": 4\n}';
    expect(set(one, ['bestRating'], 5)).toBe('{\n  "@type": "Rating",\n  "ratingValue": 4,\n  "bestRating": 5\n}');
    expect(value(set(`[${one}]`, [1], { '@type': 'Thing' }))).toEqual([{ '@type': 'Rating', ratingValue: 4 }, { '@type': 'Thing' }]);
  });

  it('R4, R5: numbers keep their spelling and strings stay strings until edited', () => {
    const text = '{"@type": "Rating", "ratingValue": "4.2", "worstRating": 1.0e0, "bestRating": 5}';
    expect(set(text, ['bestRating'], 10)).toBe('{"@type": "Rating", "ratingValue": "4.2", "worstRating": 1.0e0, "bestRating": 10}');
  });
});
