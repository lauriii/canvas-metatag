<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\Resolver;
use Drupal\canvas_metatag\SchemaGraph;
use Drupal\canvas_metatag\Sources;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityInterface;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\node\NodeInterface;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

// cspell:ignore Mannerheimvägen Rantakonserttitalo Tapiontori Vantaa
/**
 * Address fields: their parts as links, the whole address and its default.
 *
 * The complex fixture's Venue gets an Address field, `field_address`, beside
 * its separate fields when the Address module is enabled; Event reaches it
 * through Venue, Job posting through Location. Canvas offers none of the
 * field's parts (its properties lack Canvas's string semantics), so the
 * module offers them itself (read-address-fields).
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(Sources::class)]
#[CoversClass(SchemaGraph::class)]
#[CoversClass(Resolver::class)]
#[Group('canvas_metatag')]
#[Group('canvas_metatag_canvas_contract')]
final class AddressFieldsTest extends CanvasKernelTestBase {

  use ComplexContentTrait;
  use RequestTrait;
  use UserCreationTrait;

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'node',
    'field',
    'taxonomy',
    'canvas_metatag',
    'entity_test',
    'field_test',
  ];

  /**
   * A field of the Venue type, as Canvas writes its expression.
   */
  private const VENUE = 'ℹ︎␜entity:node:venue␝';

  /**
   * Through an event's Venue field to a field of the venue.
   */
  private const EVENT_VENUE = 'ℹ︎␜entity:node:event␝field_venue␞␟entity␜␜entity:node:venue␝';

  /**
   * An event's venue's title: a base field, on any bundle.
   */
  private const VENUE_TITLE = 'ℹ︎␜entity:node:event␝field_venue␞␟entity␜␜entity:node␝title␞␟value';

  /**
   * The address shape's parts, by the Address field's property each reads.
   */
  private const PARTS = [
    'streetAddress' => 'address_line1',
    'postalCode' => 'postal_code',
    'addressLocality' => 'locality',
    'addressRegion' => 'administrative_area',
    'addressCountry' => 'country_code',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    if (!$this->container->get('extension.list.module')->exists('address')) {
      $this->markTestSkipped('The Address module (drupal/address) is not available: composer require --dev drupal/address.');
    }
    $this->enableModules(['address']);
    $this->setUpComplexContent();
  }

  /**
   * A stored field link.
   */
  private static function link(string $expression): array {
    return ['source' => ['expression' => $expression, 'sourceType' => 'entity-field']];
  }

  /**
   * Describes a content type: its full template's structured data.
   */
  private static function describe(string $bundle, array $schema, bool $enabled = TRUE): ContentTemplate {
    $template = ContentTemplate::load("node.$bundle.full") ?? ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => $bundle,
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [],
    ]);
    \assert($template instanceof ContentTemplate);
    $template->setThirdPartySetting('canvas_metatag', 'values', ['schema' => $schema]);
    $template->setStatus($enabled)->save();
    return $template;
  }

  /**
   * A fixture node, read afresh.
   */
  private function node(string $key): NodeInterface {
    $this->container->get('cache.static')->deleteAll();
    $node = $this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($this->complex['node'][$key]);
    \assert($node instanceof NodeInterface);
    return $node;
  }

  /**
   * The graph a visitor's head carries, by id suffix, and the report.
   *
   * @return array{0: array<string, array>, 1: array}
   *   The nodes ("primary", "webpage" and so on), and the report.
   */
  private function read(ContentEntityInterface $node): array {
    $this->forgetAccess();
    $result = $this->container->get(Resolver::class)->report($node);
    $nodes = [];
    foreach ($result['head']['script'][0]['textContent']['@graph'] as $one) {
      $nodes[substr($one['@id'], strrpos($one['@id'], '#') + 1)] = $one;
    }
    return [$nodes, $result['schema'] + ['cacheability' => $result['cacheability']]];
  }

  /**
   * Adds an Address field to a type.
   */
  private static function addressField(string $entityTypeId, string $bundle, string $name, string $label): void {
    if (!FieldStorageConfig::loadByName($entityTypeId, $name)) {
      FieldStorageConfig::create(['field_name' => $name, 'entity_type' => $entityTypeId, 'type' => 'address'])->save();
    }
    FieldConfig::create(['field_name' => $name, 'entity_type' => $entityTypeId, 'bundle' => $bundle, 'label' => $label])->save();
  }

  /**
   * The parts are rows of the vocabulary, on the type and one hop away.
   */
  public function testVocabulary(): void {
    $sources = $this->container->get(Sources::class);
    $rows = $sources->vocabulary('venue');
    $own = array_filter($rows, static fn (array $row): bool => isset($row['address']));
    // Every one is labelled by the module: the day Canvas suggests an
    // Address property itself, its row is kept (and marked), its label is
    // Canvas's and this fails. The module's address rows can then go (the
    // upstream note).
    self::assertSame([
      self::VENUE . 'field_address␞␟address_line1' => ['Address › Street address', 'streetAddress'],
      self::VENUE . 'field_address␞␟address_line2' => ['Address › Street address line 2', 'line2'],
      self::VENUE . 'field_address␞␟postal_code' => ['Address › Postal code', 'postalCode'],
      self::VENUE . 'field_address␞␟locality' => ['Address › City', 'addressLocality'],
      self::VENUE . 'field_address␞␟administrative_area' => ['Address › Region', 'addressRegion'],
      self::VENUE . 'field_address␞␟country_code' => ['Address › Country', 'addressCountry'],
    ], array_map(static fn (array $row): array => [$row['label'], $row['address']], $own));
    foreach ($own as $row) {
      self::assertSame(['text'], $row['kinds']);
      self::assertSame('field_address', $row['field']);
      self::assertFalse($row['hop']);
    }
    // After the venue's separate fields, in the form's order.
    self::assertSame('Country', $rows[array_keys($rows)[array_search(self::VENUE . 'field_address␞␟address_line1', array_keys($rows), TRUE) - 1]]['label']);

    // One reference away: the Venue level of Event, the Location of a job.
    $event = $sources->vocabulary('event');
    $city = $event[self::EVENT_VENUE . 'field_address␞␟locality'];
    self::assertSame(
      ['Venue › Address › City', 'field_venue', TRUE, 'addressLocality'],
      [$city['label'], $city['field'], $city['hop'], $city['address']],
    );
    self::assertSame('Location › Address › Country', $sources->vocabulary('job_posting')['ℹ︎␜entity:node:job_posting␝field_location␞␟entity␜␜entity:node:venue␝field_address␞␟country_code']['label']);
    // A type that reaches no Address field has no such row.
    self::assertSame([], array_filter($sources->vocabulary('product'), static fn (array $row): bool => isset($row['address'])));

    // Never through an account: an Address field on users is not offered
    // through a reference to users that lists their bundle.
    self::addressField('user', 'user', 'field_home', 'Home');
    FieldStorageConfig::create([
      'field_name' => 'field_contact',
      'entity_type' => 'node',
      'type' => 'entity_reference',
      'settings' => ['target_type' => 'user'],
    ])->save();
    FieldConfig::create([
      'field_name' => 'field_contact',
      'entity_type' => 'node',
      'bundle' => 'event',
      'label' => 'Contact',
      'settings' => ['handler' => 'default:user', 'handler_settings' => ['target_bundles' => ['user' => 'user']]],
    ])->save();
    $this->container->get('cache.static')->deleteAll();
    $through = array_filter($sources->vocabulary('event'), static fn (array $row): bool => isset($row['address']) && $row['field'] === 'field_contact');
    self::assertSame([], $through);

    // Canvas's own suggester still offers no other part of the field (the
    // gap the module fills).
    $offered = array_filter(array_keys($sources->vocabulary('venue')), static fn (string $expression): bool => str_contains($expression, 'field_address') && !isset($sources->vocabulary('venue')[$expression]['address']));
    self::assertSame([], $offered);

    // An Address field of several addresses is one of several values, also
    // behind the Venue reference of one: its first is used, and the dialog
    // offers no whole address from it.
    self::assertArrayNotHasKey('many', $city);
    FieldStorageConfig::loadByName('node', 'field_address')->setCardinality(2)->save();
    $this->container->get('entity_field.manager')->clearCachedFieldDefinitions();
    $this->container->get('cache.static')->deleteAll();
    self::assertTrue($sources->vocabulary('venue')[self::VENUE . 'field_address␞␟locality']['many'] ?? FALSE);
    self::assertTrue($sources->vocabulary('event')[self::EVENT_VENUE . 'field_address␞␟locality']['many'] ?? FALSE);
  }

  /**
   * Parts are read as an anonymous visitor, as stored, in the item's language.
   */
  public function testRead(): void {
    $sources = $this->container->get(Sources::class);
    $evaluate = fn (string $expression, NodeInterface $host, string $kind = 'text'): array => $sources->evaluate(self::link($expression)['source'], $host, $kind, new CacheableMetadata());

    // Through a published venue; an unpublished one gives nothing.
    self::assertSame(['ok', 'Helsinki'], $evaluate(self::EVENT_VENUE . 'field_address␞␟locality', $this->node('event_full')));
    self::assertSame(['ok', 'FI'], $evaluate(self::EVENT_VENUE . 'field_address␞␟country_code', $this->node('event_full')));
    self::assertSame('hidden', $evaluate(self::EVENT_VENUE . 'field_address␞␟locality', $this->node('event_hidden_refs'))[0]);

    // A region and a country as stored: codes.
    $office = $this->node('venue_office');
    $office->set('field_address', [
      'country_code' => 'US',
      'administrative_area' => 'CA',
      'locality' => 'Sacramento',
      'postal_code' => '95814',
      'address_line1' => '1 Example Way',
    ])->save();
    self::assertSame(['ok', 'CA'], $evaluate(self::VENUE . 'field_address␞␟administrative_area', $this->node('venue_office')));
    self::assertSame(['ok', 'US'], $evaluate(self::VENUE . 'field_address␞␟country_code', $this->node('venue_office')));
    // A part nobody filled is empty, in words too.
    self::assertSame('empty', $evaluate(self::VENUE . 'field_address␞␟address_line2', $this->node('venue_office'))[0]);
    self::assertSame('empty', $evaluate(self::VENUE . 'field_address␞␟address_line2', $this->node('venue_office'), 'line')[0]);
    self::assertSame(['ok', ['items' => ['Sacramento'], 'as' => 'text', 'scale' => 0]], $evaluate(self::VENUE . 'field_address␞␟locality', $this->node('venue_office'), 'words'));

    // A partial address: a city and a country, no street and no postal
    // code. The place keeps what it has.
    self::describe('venue', ['type' => 'LocalBusiness']);
    $office->set('field_address', ['country_code' => 'SE', 'locality' => 'Stockholm'])->save();
    [$graph] = $this->read($this->node('venue_office'));
    self::assertSame(['@type' => 'PostalAddress', 'addressLocality' => 'Stockholm', 'addressCountry' => 'SE'], $graph['primary']['address']);

    // A translated address: the translation's own.
    $this->enableModules(['language']);
    $this->installConfig(['language']);
    ConfigurableLanguage::createFromLangcode('fi')->save();
    $field = FieldConfig::loadByName('node', 'venue', 'field_address');
    \assert($field instanceof FieldConfig);
    $field->setTranslatable(TRUE)->save();
    $hall = $this->node('venue_hall');
    $hall->addTranslation('fi', [
      'title' => 'Rantakonserttitalo',
      'status' => 1,
      'field_address' => [
        'country_code' => 'FI',
        'locality' => 'Helsingfors',
        'address_line1' => 'Mannerheimvägen 13e',
        'postal_code' => '00100',
      ],
    ])->save();
    [$english] = $this->read($this->node('venue_hall'));
    [$finnish] = $this->read($this->node('venue_hall')->getTranslation('fi'));
    $street_and_city = static fn (array $graph): array => [
      $graph['primary']['address']['streetAddress'],
      $graph['primary']['address']['addressLocality'],
    ];
    self::assertSame(['Mannerheimintie 13e', 'Helsinki'], $street_and_city($english));
    self::assertSame(['Mannerheimvägen 13e', 'Helsingfors'], $street_and_city($finnish));
  }

  /**
   * A head that reads a venue's address carries the venue's cache tag.
   *
   * Saving the venue invalidates it, so the head is rebuilt; also where the
   * event reads the venue's address by default, with no link at all.
   */
  public function testCacheability(): void {
    $venue = 'node:' . $this->complex['node']['venue_hall'];
    // A type with no address never lists what its bundle offers for one
    // (nor keeps the short max-age of a list Canvas could not make).
    self::describe('venue', ['type' => 'WebPage']);
    $cid = 'canvas_metatag:sources:node:venue:en';
    $this->container->get('cache.default')->delete($cid);
    $this->container->get('cache.memory')->delete($cid);
    $this->read($this->node('venue_hall'));
    self::assertFalse($this->container->get('cache.default')->get($cid));
    // Without the address: nothing of the venue is read.
    self::describe('event', [
      'type' => 'Event',
      'props' => ['startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value')],
    ]);
    [, $report] = $this->read($this->node('event_full'));
    self::assertNotContains($venue, $report['cacheability']->getCacheTags());
    // Its city and country only, through Venue › Address.
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location_address_addressLocality' => self::link(self::EVENT_VENUE . 'field_address␞␟locality'),
        'location_address_addressCountry' => self::link(self::EVENT_VENUE . 'field_address␞␟country_code'),
      ],
    ]);
    [, $report] = $this->read($this->node('event_full'));
    $tags = $report['cacheability']->getCacheTags();
    self::assertContains($venue, $tags);
    // A field added or removed may change what an address follows.
    self::assertContains('entity_field_info', $tags);
    // Read as an anonymous visitor: the head varies by nobody.
    self::assertNotContains('user', $report['cacheability']->getCacheContexts());

    // The venue page, its address by default: no link reads the address,
    // and the venue's tag is still there.
    self::describe('venue', ['type' => 'LocalBusiness']);
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location' => self::link(self::VENUE_TITLE),
      ],
    ]);
    [$event, $report] = $this->read($this->node('event_full'));
    self::assertSame('Helsinki', $event['primary']['location']['address']['addressLocality']);
    $tags = $report['cacheability']->getCacheTags();
    self::assertContains($venue, $tags);
    self::assertContains('entity_field_info', $tags);
    // A head kept with those tags goes when the venue's address is saved,
    // and is built again with the new city.
    $cache = $this->container->get('cache.render');
    $cache->set('canvas_metatag_head', TRUE, tags: $tags);
    $moved = ['country_code' => 'FI', 'locality' => 'Espoo', 'address_line1' => 'Tapiontori 1'];
    $this->node('venue_hall')->set('field_address', $moved)->save();
    self::assertFalse($cache->get('canvas_metatag_head'));
    [$event] = $this->read($this->node('event_full'));
    self::assertSame('Espoo', $event['primary']['location']['address']['addressLocality']);
  }

  /**
   * A place follows the type's one Address field; a referencing event too.
   */
  public function testDefault(): void {
    // A restaurant with no settings at all: the title names it, the
    // Address field places it.
    self::describe('venue', ['type' => 'LocalBusiness', 'props' => ['placeKind' => ['text' => 'Restaurant']]]);
    [$graph, $report] = $this->read($this->node('venue_hall'));
    self::assertSame('Restaurant', $graph['primary']['@type']);
    self::assertSame([
      '@type' => 'PostalAddress',
      'streetAddress' => 'Mannerheimintie 13e',
      'postalCode' => '00100',
      'addressLocality' => 'Helsinki',
      'addressCountry' => 'FI',
    ], $graph['primary']['address']);
    self::assertSame('default', $report['sources']['address_addressLocality']);

    // A part set by hand wins alone: linked to the venue's separate City
    // field, or typed.
    $street_city_country = static fn (array $address): array => [
      $address['streetAddress'],
      $address['addressLocality'],
      $address['addressCountry'],
    ];
    $city = static fn (array $value): array => [
      'type' => 'LocalBusiness',
      'props' => ['address_addressLocality' => $value],
    ];
    $city_field = self::link(self::VENUE . 'field_locality␞␟value');
    $this->node('venue_hall')->set('field_locality', 'Espoo')->save();
    self::describe('venue', $city($city_field));
    [$graph] = $this->read($this->node('venue_hall'));
    self::assertSame(['Mannerheimintie 13e', 'Espoo', 'FI'], $street_city_country($graph['primary']['address']));
    self::describe('venue', $city(['text' => 'Vantaa']));
    [$graph] = $this->read($this->node('venue_hall'));
    self::assertSame(['Mannerheimintie 13e', 'Vantaa', 'FI'], $street_city_country($graph['primary']['address']));

    // That City field empty for this venue: the link gives nothing, and the
    // part follows its default, on the venue's own page and in an event
    // that names the venue alike.
    $this->node('venue_hall')->set('field_locality', NULL)->save();
    self::describe('venue', $city($city_field));
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location' => self::link(self::VENUE_TITLE),
      ],
    ]);
    [$graph, $report] = $this->read($this->node('venue_hall'));
    self::assertSame(['Mannerheimintie 13e', 'Helsinki', 'FI'], $street_city_country($graph['primary']['address']));
    self::assertSame('default', $report['sources']['address_addressLocality']);
    [$event] = $this->read($this->node('event_full'));
    self::assertSame($graph['primary']['address'], $event['primary']['location']['address']);

    // An event at that venue: its location is the venue's place, with the
    // address the venue's own page gives.
    self::describe('venue', ['type' => 'LocalBusiness']);
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location' => self::link(self::VENUE_TITLE),
      ],
    ]);
    [$event] = $this->read($this->node('event_full'));
    $hall = 'http://localhost' . $this->complex['path']['venue_hall'];
    self::assertSame($hall . '#primary', $event['primary']['location']['@id']);
    self::assertSame('Lakeside Concert Hall', $event['primary']['location']['name']);
    self::assertSame('Helsinki', $event['primary']['location']['address']['addressLocality']);

    // An Event type with an Address field of its own: the venue page still
    // wins over the parts that follow it.
    self::addressField('node', 'event', 'field_where', 'Where');
    $where = ['country_code' => 'SE', 'locality' => 'Stockholm', 'address_line1' => 'Kungsgatan 1'];
    $this->node('event_full')->set('field_where', $where)->save();
    $this->container->get('cache.static')->deleteAll();
    $parts = array_keys($this->container->get(Sources::class)->addressDefault('event'));
    self::assertSame(['streetAddress', 'postalCode', 'addressLocality', 'addressRegion', 'addressCountry'], $parts);
    [$event] = $this->read($this->node('event_full'));
    self::assertSame($hall . '#primary', $event['primary']['location']['@id']);
    self::assertSame('Helsinki', $event['primary']['location']['address']['addressLocality']);

    // The venue's name and street linked through Venue: the event's own
    // Address field fills no other part of that address, which never mixes
    // the venue's street with the event's own city.
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location_name' => self::link(self::VENUE_TITLE),
        'location_address_streetAddress' => self::link(self::EVENT_VENUE . 'field_address␞␟address_line1'),
      ],
    ]);
    $this->container->get('cache.static')->deleteAll();
    [$event] = $this->read($this->node('event_full'));
    $location = $event['primary']['location'];
    self::assertSame('Lakeside Concert Hall', $location['name']);
    // A street alone is no address, so the location has none; above all,
    // none of Stockholm.
    self::assertArrayNotHasKey('address', $location);
    // Its parts on the event itself: the rest follows the event's field.
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location_name' => ['text' => 'Main stage'],
        'location_address_streetAddress' => ['text' => 'Kungsgatan 2'],
      ],
    ]);
    [$event] = $this->read($this->node('event_full'));
    $own = $event['primary']['location']['address'];
    self::assertSame(['Kungsgatan 2', 'Stockholm'], [$own['streetAddress'], $own['addressLocality']]);

    // An Address field of several addresses: a part of each would mix
    // them, so none is followed.
    $storage = FieldStorageConfig::loadByName('node', 'field_where');
    \assert($storage instanceof FieldStorageConfig);
    $storage->setCardinality(2)->save();
    $this->container->get('cache.static')->deleteAll();
    self::assertSame([], $this->container->get(Sources::class)->addressDefault('event'));

    // Two Address fields: no guess. The place, whose address is required,
    // is withheld.
    self::addressField('node', 'venue', 'field_postal_address', 'Postal address');
    $this->container->get('cache.static')->deleteAll();
    self::assertSame([], $this->container->get(Sources::class)->addressDefault('venue'));
    [$graph, $report] = $this->read($this->node('venue_hall'));
    self::assertArrayNotHasKey('primary', $graph);
    self::assertContains('address', $report['withheld']['missing']);

    // A Canvas page has no Address field to follow: a place described
    // with no address misses it.
    $page = Page::create([
      'title' => 'Lakeside',
      'status' => 1,
      'canvas_metatag' => json_encode(['schema' => ['type' => 'LocalBusiness']], JSON_THROW_ON_ERROR),
    ]);
    $page->save();
    [$graph, $report] = $this->read($page);
    self::assertArrayNotHasKey('primary', $graph);
    self::assertContains('address', $report['withheld']['missing']);
  }

  /**
   * An event's venue linked part by part through Venue › Address.
   */
  public function testLinkedEvent(): void {
    $parts = [];
    foreach (self::PARTS as $part => $property) {
      $parts["location_address_$part"] = self::link(self::EVENT_VENUE . "field_address␞␟$property");
    }
    self::describe('event', [
      'type' => 'Event',
      'props' => [
        'startDate' => self::link('ℹ︎␜entity:node:event␝field_starts␞␟value'),
        'location_name' => self::link(self::VENUE_TITLE),
      ] + $parts,
    ]);
    [$event] = $this->read($this->node('event_full'));
    self::assertSame([
      '@type' => 'Place',
      'name' => 'Lakeside Concert Hall',
      'address' => [
        '@type' => 'PostalAddress',
        'streetAddress' => 'Mannerheimintie 13e',
        'postalCode' => '00100',
        'addressLocality' => 'Helsinki',
        'addressCountry' => 'FI',
      ],
    ], $event['primary']['location']);
    // At an unpublished venue: nothing of it, and the event is withheld.
    [$hidden] = $this->read($this->node('event_hidden_refs'));
    self::assertArrayNotHasKey('primary', $hidden);
  }

  /**
   * The dialog gets the default with a template's registry; writes link parts.
   */
  public function testStateAndWrites(): void {
    $this->setUpCurrentUser(permissions: ['access content', ContentTemplate::ADMIN_PERMISSION, 'edit canvas metatag']);
    $template = self::describe('venue', ['type' => 'LocalBusiness'], FALSE);
    $state = $this->state('node.venue.full', 'venue_hall');
    $props = array_column($state['registry']['LocalBusiness']['props'], NULL, 'key');
    self::assertSame(self::link(self::VENUE . 'field_address␞␟locality'), $props['address_addressLocality']['default']);
    // Line 2 fills no part; a static default stays.
    self::assertSame(self::link(self::VENUE . 'field_address␞␟address_line1'), $props['address_streetAddress']['default']);
    self::assertSame(['fact' => 'title'], $props['name']['default']);
    $rows = array_column($state['sources'], NULL, 'label');
    self::assertSame('addressLocality', $rows['Address › City']['address']);
    self::assertSame('Helsinki', $rows['Address › City']['value']);
    // The event's registry: its type has no Address field of its own.
    self::describe('event', ['type' => 'Event'], FALSE);
    $event = $this->state('node.event.full', 'event_full');
    $event_props = array_column($event['registry']['Event']['props'], NULL, 'key');
    self::assertArrayNotHasKey('default', $event_props['location_address_addressLocality']);
    self::assertSame('addressCountry', array_column($event['sources'], NULL, 'label')['Venue › Address › Country']['address']);

    // Every part linked in one write, the country to a code-giving part.
    $linked = [
      'type' => 'LocalBusiness',
      'props' => [
        'address_streetAddress' => self::link(self::VENUE . 'field_address␞␟address_line1'),
        'address_postalCode' => self::link(self::VENUE . 'field_address␞␟postal_code'),
        'address_addressLocality' => self::link(self::VENUE . 'field_address␞␟locality'),
        'address_addressRegion' => self::link(self::VENUE . 'field_address␞␟administrative_area'),
        'address_addressCountry' => self::link(self::VENUE . 'field_address␞␟country_code'),
      ],
    ];
    $response = $this->putDraft($template, ['schema' => $linked]);
    self::assertSame(200, $response->getStatusCode(), (string) $response->getContent());

    // The field is removed: each part reads as missing; the rest stays
    // savable, the links carried as they are.
    FieldConfig::loadByName('node', 'venue', 'field_address')?->delete();
    $this->container->get('cache.static')->deleteAll();
    $state = $this->state('node.venue.full', 'venue_hall');
    foreach (array_keys($linked['props']) as $key) {
      self::assertSame('missing', $state['broken']["schema.props.$key"]['reason'] ?? NULL, $key);
    }
    $response = $this->putDraft($template, ['schema' => $linked, 'title_end' => ['text' => 'Venues']]);
    self::assertSame(200, $response->getStatusCode(), (string) $response->getContent());
    // Through a reference that is still there: the venue's field is the one
    // named as gone.
    self::describe('event', [
      'type' => 'Event',
      'props' => ['location_address_addressLocality' => self::link(self::EVENT_VENUE . 'field_address␞␟locality')],
    ], FALSE);
    $event = $this->state('node.event.full', 'event_full');
    self::assertSame(
      [
        'path' => 'schema.props.location_address_addressLocality',
        'field' => 'Venue › field_address',
        'reason' => 'missing',
        'host' => 'field_venue',
      ],
      $event['broken']['schema.props.location_address_addressLocality'] ?? NULL,
    );
  }

  /**
   * A linked or defaulted address is judged as a typed one.
   */
  public function testVerdict(): void {
    self::describe('venue', ['type' => 'LocalBusiness', 'props' => ['placeKind' => ['text' => 'Restaurant']]]);
    [, $following] = $this->read($this->node('venue_hall'));
    self::describe('venue', [
      'type' => 'LocalBusiness',
      'props' => [
        'placeKind' => ['text' => 'Restaurant'],
        'address_streetAddress' => ['text' => 'Mannerheimintie 13e'],
        'address_postalCode' => ['text' => '00100'],
        'address_addressLocality' => ['text' => 'Helsinki'],
        'address_addressCountry' => ['text' => 'FI'],
      ],
    ]);
    [, $typed] = $this->read($this->node('venue_hall'));
    self::assertSame($typed['features'], $following['features']);
    self::assertSame('local-business', $following['features'][0]['feature']);
    // Linked to it, part by part: the same.
    $linked = ['placeKind' => ['text' => 'Restaurant']];
    foreach (self::PARTS as $part => $property) {
      $linked["address_$part"] = self::link(self::VENUE . "field_address␞␟$property");
    }
    self::describe('venue', ['type' => 'LocalBusiness', 'props' => $linked]);
    [, $linked_report] = $this->read($this->node('venue_hall'));
    self::assertSame($typed['features'], $linked_report['features']);

    // An empty Address field: the address is what the place misses.
    self::describe('venue', ['type' => 'LocalBusiness', 'props' => ['placeKind' => ['text' => 'Restaurant']]]);
    $this->node('venue_office')->set('field_address', [])->save();
    [, $empty] = $this->read($this->node('venue_office'));
    self::assertContains('address', $empty['withheld']['missing']);
    self::assertSame('local-business', $empty['features'][0]['feature']);
    self::assertSame('needs', $empty['features'][0]['verdict']);
    $missing = array_map(static fn (array $one): string => $one['path'] ?? '', $empty['features'][0]['missing']);
    self::assertNotEmpty(array_filter($missing, static fn (string $path): bool => str_starts_with($path, 'address')), (string) json_encode($empty['features'][0]));
  }

  /**
   * The dialog's state of a template, previewed with a fixture node.
   */
  private function state(string $template, string $preview): array {
    $response = $this->request(Request::create('/canvas-metatag/api/state?entity_type=content_template&id=' . $template . '&preview=' . $this->complex['node'][$preview]));
    self::assertSame(200, $response->getStatusCode(), (string) $response->getContent());
    return self::decodeResponse($response);
  }

  /**
   * Writes a template's draft as the editor's client.
   */
  private function putDraft(EntityInterface $template, array $values): Response {
    $auto_save = $this->container->get(AutoSaveManager::class);
    return $this->request(Request::create('/canvas-metatag/api/draft/content_template/' . $template->id(), 'PUT', content: (string) json_encode([
      'values' => (object) $values,
      'client_instance_id' => '0b6c7f0e-6c1f-4a53-9f0b-1c2f3d4e5a6b',
      'auto_saves' => [AutoSaveManager::getAutoSaveKey($template) => $auto_save->getClientAutoSaveData($template)],
    ])));
  }

}
