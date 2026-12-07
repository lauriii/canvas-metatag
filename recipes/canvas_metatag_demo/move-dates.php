<?php

/**
 * @file
 * Moves the demo's events and job postings to dates after today.
 *
 * The recipe's content has fixed dates: events from January to March 2027,
 * job postings that close in January and February 2027. Run this once after
 * the recipe, from the project root:
 *
 * @code
 * drush php:script web/modules/contrib/canvas_metatag/recipes/canvas_metatag_demo/move-dates.php
 * @endcode
 *
 * Every event and job posting moves by the same whole number of weeks, so the
 * first event is at least five weeks away and each keeps its weekday and its
 * time of day in Helsinki. The text fields that repeat a date ("Date as
 * shown", "Listing line", the closing date in a posting's body) are rewritten
 * to match. Running it again moves nothing until the dates come close again.
 */

declare(strict_types=1);

use Drupal\node\NodeInterface;

$helsinki = new \DateTimeZone('Europe/Helsinki');
$utc = new \DateTimeZone('UTC');
$now = new \DateTimeImmutable('now', $utc);
$storage = \Drupal::entityTypeManager()->getStorage('node');

// Events and job postings.
$events = $storage->loadByProperties(['type' => 'event']);
$jobs = $storage->loadByProperties(['type' => 'job_posting']);
if (!$events) {
  echo "No events: nothing to move.\n";
  return;
}

$starts = array_map(fn (NodeInterface $event) => new \DateTimeImmutable($event->get('field_starts')->value, $utc), $events);
$first = min($starts);
$lead = $now->modify('+35 days');
$weeks = (int) ceil(($lead->getTimestamp() - $first->getTimestamp()) / (7 * 86400));
if ($weeks <= 0) {
  echo "The first event is more than five weeks away: nothing to move.\n";
  return;
}
$shift = "+$weeks weeks";

// A stored UTC value moved by whole weeks in Helsinki time, so 10:00 on a
// Saturday stays 10:00 on a Saturday across a change of daylight saving time.
$move = fn (string $value): \DateTimeImmutable => (new \DateTimeImmutable($value, $utc))->setTimezone($helsinki)->modify($shift);
$stored = fn (\DateTimeImmutable $date): string => $date->setTimezone($utc)->format('Y-m-d\TH:i:s');
// Content written before today stays written before today.
$created = fn (NodeInterface $node): int => min((int) $node->getCreatedTime() + $weeks * 7 * 86400, $now->getTimestamp() - 86400);

foreach ($events as $event) {
  $start = $move($event->get('field_starts')->value);
  $end = $move($event->get('field_ends')->value);
  $venue = $event->get('field_venue')->entity;
  $event->set('field_starts', $stored($start));
  $event->set('field_ends', $stored($end));
  $event->set('field_when', $start->format('l j F Y') . ', ' . $start->format('G:i') . '–' . $end->format('G:i'));
  $line = [$start->format('D j F'), $start->format('G:i'), $venue?->label()];
  $event->set('field_card_line', implode(' · ', array_filter($line)));
  $time = $created($event);
  $event->setCreatedTime($time)->setChangedTime($time)->setSyncing(TRUE);
  $event->save();
  echo $event->label(), ': ', $event->get('field_when')->value, "\n";
}

foreach ($jobs as $job) {
  $old = new \DateTimeImmutable($job->get('field_valid_through')->value, $helsinki);
  $new = $old->modify($shift);
  $job->set('field_valid_through', $new->format('Y-m-d'));
  $body = $job->get('body')->first()?->getValue() ?? [];
  if ($body) {
    $body['value'] = str_replace($old->format('j F Y'), $new->format('j F Y'), $body['value']);
    $job->set('body', $body);
  }
  $time = $created($job);
  $job->setCreatedTime($time)->setChangedTime($time)->setSyncing(TRUE);
  $job->save();
  echo $job->label(), ': open until ', $new->format('j F Y'), "\n";
}

echo "Moved by $weeks weeks.\n";
