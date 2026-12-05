<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\SchemaGraph;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;

/**
 * Tests the verdict of each search feature on a built graph.
 */
#[CoversClass(SchemaGraph::class)]
#[Group('canvas_metatag')]
final class SearchFeaturesTest extends UnitTestCase {

  private const HOME = 'https://example.com/';

  private const URL = 'https://example.com/shop/lamp';

  private const IMAGE = ['url' => 'https://example.com/files/lamp.jpg', 'width' => 1200, 'height' => 1200, 'alt' => ''];

  /**
   * The verdicts of a page, built the way the resolver builds it.
   *
   * @param array $schema
   *   The effective `schema` value; props are typed text, `image` an image.
   * @param array $ctx
   *   Overrides of the context.
   * @param bool $node
   *   Keep the node each verdict is on.
   *
   * @return array<string, array>
   *   Feature (and the node, for a hand-added one) => verdict.
   */
  private static function verdicts(array $schema, array $ctx = [], bool $node = FALSE): array {
    $keyed = [];
    foreach (self::judge($schema, $ctx)[1] as $verdict) {
      $on = $verdict['node'] ?? '';
      $keyed[$verdict['feature'] . (str_starts_with($on, self::URL . '#') && !str_ends_with($on, '#primary') && !str_ends_with($on, '#webpage') ? ' ' . substr($on, strlen(self::URL)) : '')] = array_diff_key($verdict, ['feature' => TRUE] + ($node ? [] : ['node' => TRUE]));
    }
    return $keyed;
  }

  /**
   * The graph of a page and its verdicts, as the resolver builds them.
   *
   * @param array $schema
   *   The effective `schema` value (verdicts()).
   * @param array $ctx
   *   Overrides of the context.
   *
   * @return array{0: array, 1: list<array>}
   *   The built graph and the verdicts, in order.
   */
  private static function judge(array $schema, array $ctx = []): array {
    $ctx += [
      'home' => self::HOME,
      'url' => self::URL,
      'langcode' => 'en',
      'title' => 'Oak desk lamp',
      'description' => 'A lamp.',
      'timezone' => 'UTC',
      'identity' => ['kind' => 'organization', 'name' => 'Humanify Studio', 'same_as' => []],
    ];
    $schema['props'] = array_map(static fn (string $text): array => $text === 'image' ? ['media' => 'image'] : ['text' => $text], $schema['props'] ?? []);
    $built = SchemaGraph::build($ctx, $schema, static fn (array $value): string|array|null => match (array_key_first($value)) {
      'text' => $value['text'],
      'media' => self::IMAGE,
      'fact' => $value['fact'] === 'title' ? $ctx['title'] : NULL,
      default => NULL,
    });
    $verdicts = SchemaGraph::features($built['graph'], [
      'home' => $ctx['home'],
      'url' => $ctx['url'],
      'front' => $ctx['url'] === $ctx['home'],
      'type' => $built['type'],
      'gates' => $built['gates'],
      'extra' => isset($built['withheld']['node']) ? [$built['withheld']['node']] : [],
      'judged' => $built['judged'],
      'incomplete' => $built['incomplete'],
      'items' => $built['items'],
      'today' => $ctx['today'] ?? '',
      'hand' => array_column(array_filter($built['nodes'], static fn (array $one): bool => $one['origin'] === 'hand' && isset($one['at'])), 'at'),
    ]);
    return [$built['graph'], $verdicts];
  }

  /**
   * The props of a product with everything both product features need.
   */
  private const PRODUCT = [
    'offers_price' => '89',
    'offers_priceCurrency' => 'EUR',
    'sold_here' => 'yes',
    'image' => 'image',
    'offers_availability' => 'InStock',
    'brand_name' => 'Humanify',
    'sku' => 'LAMP-1',
    'description' => 'A lamp.',
  ];

  /**
   * Products: both features, what makes them not fit, and the question.
   */
  public function testProduct(): void {
    $product = static fn (array $props, string $custom = ''): array => self::verdicts([
      'type' => 'Product',
      'props' => $props + self::PRODUCT,
      'custom' => $custom,
    ]);
    self::assertSame([
      'product-snippet' => ['verdict' => 'ready'],
      'merchant-listing' => ['verdict' => 'ready'],
    ], $product([]));

    // A missing required fact is named, with the detail that sets it.
    $without = self::PRODUCT;
    unset($without['image']);
    self::assertSame([
      'verdict' => 'needs',
      'missing' => [['path' => 'image', 'prop' => 'image']],
    ], self::verdicts(['type' => 'Product', 'props' => $without])['merchant-listing']);

    // A price above zero; either path of `a|b` will do.
    self::assertSame([[
      'path' => 'offers.price',
      'prop' => 'offers_price',
      'rule' => 0,
    ],
    ], $product(['offers_price' => '0'])['merchant-listing']['missing']);
    $without = self::PRODUCT;
    unset($without['offers_priceCurrency']);
    self::assertSame([[
      'path' => 'offers.priceCurrency',
      'prop' => 'offers_priceCurrency',
    ],
    ], self::verdicts(['type' => 'Product', 'props' => $without])['merchant-listing']['missing']);

    // The listing fits only what is bought here, once, at one price.
    self::assertSame([
      'verdict' => 'not_fit',
      'reason' => 'recurring',
    ], $product(['billing' => 'P1M'])['merchant-listing']);
    self::assertSame(['verdict' => 'ready'], $product(['billing' => 'once'])['merchant-listing']);
    self::assertSame([
      'verdict' => 'not_fit',
      'reason' => 'not_sold_here',
    ], $product(['sold_here' => 'no'])['merchant-listing']);
    $without = self::PRODUCT;
    unset($without['sold_here']);
    self::assertSame(['verdict' => 'unanswered'], self::verdicts([
      'type' => 'Product',
      'props' => $without,
    ])['merchant-listing']);
    // A product result does not ask who sells it.
    self::assertSame('ready', self::verdicts(['type' => 'Product', 'props' => $without])['product-snippet']['verdict']);

    // Recommended facts that are missing help.
    self::assertSame(
      [['path' => 'brand.name', 'prop' => 'brand_name'], ['path' => 'sku', 'prop' => 'sku']],
      self::verdicts([
        'type' => 'Product',
        'props' => array_diff_key(self::PRODUCT, ['brand_name' => TRUE, 'sku' => TRUE]),
      ])['merchant-listing']['helps'],
    );

    // A withheld product is judged as it would ship.
    $withheld = self::verdicts([
      'type' => 'Product',
      'props' => ['sold_here' => 'yes', 'image' => 'image'],
    ])['merchant-listing'];
    self::assertSame('needs', $withheld['verdict']);
    self::assertSame([
      ['path' => 'offers.price', 'prop' => 'offers_price'],
      ['path' => 'offers.priceCurrency', 'prop' => 'offers_priceCurrency'],
    ], $withheld['missing']);
  }

  /**
   * Hand-added products: several offers, an aggregate offer, one-of paths.
   */
  public function testHandAddedProducts(): void {
    $seller = ['@id' => self::HOME . '#identity'];
    $plans = static fn (array $prices, string $type = 'Product'): array => self::verdicts([
      'custom' => (string) json_encode([
        '@type' => $type,
        '@id' => '#plans',
        'name' => 'Plans',
        'image' => self::IMAGE['url'],
        'offers' => array_map(static fn (string $price): array => [
          '@type' => 'Offer',
          'price' => $price,
          'priceCurrency' => 'EUR',
          'seller' => $seller,
        ], $prices),
      ]),
    ]);
    $several = $plans(['25', '45', '95']);
    self::assertSame(['verdict' => 'not_fit', 'reason' => 'several_offers'], $several['merchant-listing #plans']);
    self::assertSame(['verdict' => 'not_fit', 'reason' => 'several_offers'], $several['product-snippet #plans']);
    // One price in several offers is one price.
    self::assertSame('ready', $plans(['25', '25'])['merchant-listing #plans']['verdict']);

    // An aggregate offer is not one offer; a hand-added product without a
    // seller is not bought here.
    $aggregate = self::verdicts([
      'custom' => (string) json_encode([
        '@type' => 'Product',
        '@id' => '#range',
        'name' => 'Range',
        'image' => self::IMAGE['url'],
        'offers' => ['@type' => 'AggregateOffer', 'price' => '25', 'priceCurrency' => 'EUR', 'seller' => $seller],
      ]),
    ]);
    self::assertSame([['path' => 'offers.@type', 'rule' => 1]], $aggregate['merchant-listing #range']['missing']);
    $no_seller = self::verdicts(['custom' => '{"@type":"Product","@id":"#x","name":"X","offers":{"@type":"Offer","price":"5","priceCurrency":"EUR"}}']);
    self::assertSame(['verdict' => 'not_fit', 'reason' => 'not_sold_here'], $no_seller['merchant-listing #x']);
    // A price written as an object is no price, and no warning.
    $object = self::verdicts(['custom' => '{"@type":"Product","@id":"#o","name":"O","offers":[{"@type":"Offer","price":{"@value":5}},{"@type":"Offer","price":{"@value":6}}]}']);
    self::assertSame(['verdict' => 'not_fit', 'reason' => 'not_sold_here'], $object['merchant-listing #o']);

    // A product result needs a price, a review or a rating: any one of them.
    self::assertSame('ready', self::verdicts(['custom' => '{"@type":"Product","@id":"#r","name":"R","aggregateRating":{"@type":"AggregateRating","ratingValue":"4.8","reviewCount":"12"}}'])['product-snippet #r']['verdict']);
    self::assertSame([['path' => 'offers.price']], self::verdicts(['custom' => '{"@type":"Product","@id":"#n","name":"N"}'])['product-snippet #n']['missing']);
  }

  /**
   * The dialog gives the same verdicts while the editor types (features.ts).
   *
   * @param array{graph: list<array>, item: int, verdicts: list<array>} $case
   *   One case of tests/fixtures/features/.
   */
  #[DataProvider('providerSharedFixtures')]
  public function testSharedFixtures(array $case): void {
    $url = strstr((string) $case['graph'][$case['item']]['@id'], '#', TRUE);
    $verdicts = SchemaGraph::features(['@graph' => $case['graph']], [
      'home' => 'https://example.com/',
      'url' => $url,
      'hand' => array_keys($case['graph']),
    ]);
    // The item's own verdicts: a typed object inside it is judged too.
    $item = $case['graph'][$case['item']];
    $features = SchemaGraph::searchFeatures()['features'];
    $own = array_values(array_filter($verdicts, static fn (array $verdict): bool => $verdict['node'] === $item['@id']
      && $verdict['feature'] !== NULL && array_intersect((array) $item['@type'], $features[$verdict['feature']]['on']) !== []));
    self::assertSame($case['verdicts'], $own);
  }

  /**
   * Data provider for testSharedFixtures().
   */
  public static function providerSharedFixtures(): \Generator {
    foreach (glob(dirname(__DIR__, 3) . '/tests/fixtures/features/*.json') as $file) {
      foreach (json_decode((string) file_get_contents($file), TRUE, 64, JSON_THROW_ON_ERROR) as $case) {
        yield basename($file, '.json') . ': ' . $case['name'] => [$case];
      }
    }
  }

  /**
   * Ratings, reviews and discussions added by hand, with what needs must be.
   */
  public function testHandAddedTypes(): void {
    $rating = static fn (array $item): array => self::verdicts([
      'custom' => (string) json_encode(['@type' => 'EmployerAggregateRating', '@id' => '#rating'] + $item),
    ])['employer-rating #rating'];
    $acme = ['@type' => 'Organization', 'name' => 'Acme Logistics', 'sameAs' => 'https://acme-logistics.example'];
    self::assertSame([
      'verdict' => 'ready',
      'helps' => [['path' => 'bestRating'], ['path' => 'worstRating']],
    ], $rating(['itemReviewed' => $acme, 'ratingValue' => 4.2, 'ratingCount' => 318]));
    // A company given only as a name: the need names the shape.
    self::assertSame(
      [['path' => 'itemReviewed', 'expects' => ['is' => 'item:Organization', 'needs' => ['name']]]],
      $rating(['itemReviewed' => 'Acme Logistics', 'ratingValue' => 4.2, 'ratingCount' => 318])['missing'],
    );
    // Either count.
    self::assertSame([['path' => 'ratingCount']], $rating(['itemReviewed' => $acme, 'ratingValue' => 4.2])['missing']);
    self::assertSame('ready', $rating(['itemReviewed' => $acme, 'ratingValue' => '85%', 'reviewCount' => 12])['verdict']);
    // A subtype of organization is an organization.
    self::assertSame('ready', $rating([
      'itemReviewed' => ['@type' => 'Restaurant', 'name' => 'Kala'],
      'ratingValue' => 4,
      'ratingCount' => 3,
    ])['verdict']);

    // A review: an author given only as a name.
    $review = self::verdicts([
      'custom' => (string) json_encode([
        '@type' => 'Review',
        '@id' => '#review',
        'itemReviewed' => ['@type' => 'Book', 'name' => 'The Quiet Orchard'],
        'author' => 'Mia Virtanen',
        'reviewRating' => ['@type' => 'Rating', 'ratingValue' => 4],
      ]),
    ])['review-snippet #review'];
    self::assertSame([['path' => 'author', 'expects' => ['is' => 'item:Person|Organization', 'needs' => ['name']]]], $review['missing']);

    // A dataset has no search feature; the module's own image nodes are not
    // judged as image credits.
    self::assertSame(['' => ['verdict' => 'none']], self::verdicts(['custom' => '{"@type": "Dataset", "@id": "#data", "name": "Rain"}']));
    self::assertArrayNotHasKey('image-metadata', self::verdicts([], ['image' => self::IMAGE + ['source' => 'entity']]));

    // A Q&A page: the page's own type, with a question as its main thing.
    $qa = self::verdicts([
      'extend' => ['#webpage' => '{"@type": ["WebPage", "QAPage"]}'],
      'custom' => '{"@type": "Question", "@id": "#q", "name": "Can I return it?", "answerCount": 1, "acceptedAnswer": {"@type": "Answer", "text": "Yes."}}',
      'main' => '#q',
    ]);
    self::assertSame('ready', $qa['qa']['verdict']);
  }

  /**
   * Articles are complete, never ready; events need a town and a country.
   */
  public function testArticleAndEvent(): void {
    $article = self::verdicts([
      'type' => 'Article',
      'props' => [
        'image' => 'image',
        'datePublished' => '2026-03-02T09:00:00+02:00',
        'author_name' => 'Ada',
        'author_url' => 'https://example.com/ada',
        'dateModified' => '2026-03-03',
      ],
    ]);
    self::assertSame(['article' => ['verdict' => 'complete']], $article);
    $bare = self::verdicts(['type' => 'BlogPosting']);
    self::assertSame('needs', $bare['article']['verdict']);
    self::assertSame(['image', 'datePublished'], array_column($bare['article']['missing'], 'path'));

    $event = static fn (array $props): array => self::verdicts([
      'type' => 'Event',
      'props' => $props + [
        'startDate' => '2026-07-01',
        'location_name' => 'The New Mill',
        'location_address_streetAddress' => '1 Mill Lane',
        'location_address_addressLocality' => 'Leeds',
      ],
    ]);
    // It ships, and the event result needs the country.
    self::assertSame([[
      'path' => 'location.address.addressCountry',
      'prop' => 'location_address_addressCountry',
    ],
    ], $event([])['event']['missing']);
    self::assertSame('ready', $event(['location_address_addressCountry' => 'GB'])['event']['verdict']);
  }

  /**
   * A profile is judged on the page, which names its person.
   */
  public function testProfile(): void {
    self::assertSame([
      'profile-page' => ['node' => self::URL . '#webpage', 'verdict' => 'ready'],
    ], self::verdicts(['type' => 'ProfilePage'], [], TRUE));
    // A hand-added profile whose person has no name.
    $hand = self::verdicts(['custom' => '{"@type":"ProfilePage","@id":"#prof","mainEntity":{"@type":"Person","jobTitle":"Chef"}}']);
    self::assertSame(['verdict' => 'needs', 'missing' => [['path' => 'mainEntity.name']]], $hand['profile-page #prof']);
    // An alternate name is enough.
    self::assertSame('ready', self::verdicts(['custom' => '{"@type":"ProfilePage","@id":"#prof","mainEntity":{"@type":"Person","alternateName":"Ada"}}'])['profile-page #prof']['verdict']);
  }

  /**
   * Site nodes are judged on the home page only.
   */
  public function testSiteNodes(): void {
    $logo = ['url' => 'https://example.com/files/logo.png', 'width' => 512, 'height' => 512];
    $front = ['url' => self::HOME, 'logo' => $logo];
    self::assertSame([
      'organization-logo' => ['verdict' => 'ready'],
      'site-name' => ['verdict' => 'ready'],
    ], self::verdicts([], $front));
    // A logo too small.
    self::assertSame([[
      'path' => 'logo.width',
      'site' => 'identity.logo',
      'rule' => 0,
    ],
    ], self::verdicts([], ['logo' => ['width' => 64] + $logo] + $front)['organization-logo']['missing']);
    // In a subdirectory.
    self::assertSame([
      'verdict' => 'not_fit',
      'reason' => 'subdirectory',
    ], self::verdicts([], [
      'home' => 'https://example.com/shop/',
      'url' => 'https://example.com/shop/',
    ] + $front)['site-name']);
    // A person runs the site: no logo verdict.
    self::assertArrayNotHasKey('organization-logo', self::verdicts([], $front + [
      'identity' => [
        'kind' => 'person',
        'name' => 'Ada',
        'same_as' => [],
      ],
    ]));
    // Any other page: a plain web page has no search feature.
    self::assertSame(['' => ['verdict' => 'none']], self::verdicts([], ['logo' => $logo]));
    // A hand-added website is not where the site name is read.
    self::assertSame(['verdict' => 'not_here'], self::verdicts(['custom' => '{"@type":"WebSite","@id":"#site","name":"Shop"}'])['site-name #site']);
  }

  /**
   * Business details: a local business identity, judged on the home page.
   *
   * Search-features "Business details are a search feature".
   */
  public function testBusinessDetails(): void {
    $logo = ['url' => 'https://example.com/files/logo.png', 'width' => 512, 'height' => 512];
    $address = ['street' => 'Mill Road 4', 'postal_code' => '33100', 'locality' => 'Tampere'];
    $address += ['region' => '', 'country' => 'FI'];
    $store = static fn (array $more): array => [
      'url' => self::HOME,
      'logo' => $logo,
      'identity' => $more + [
        'kind' => 'organization',
        'name' => 'Humanify Studio',
        'same_as' => [],
        'subtype' => 'Store',
        'address' => $address,
      ],
    ];
    // A store with an address but no hours: it can show, and the hours help.
    $plain = self::verdicts([], $store([]));
    self::assertSame('ready', $plain['business-details']['verdict']);
    self::assertSame([
      ['path' => 'telephone', 'site' => 'identity.telephone'],
      ['path' => 'openingHoursSpecification', 'site' => 'identity.opening_hours'],
    ], $plain['business-details']['helps']);
    // The publisher is no place a page is about; it is an organization, and
    // its logo is judged as one.
    self::assertArrayNotHasKey('local-business', $plain);
    self::assertSame(['verdict' => 'ready'], $plain['organization-logo']);
    // With hours and a telephone, nothing more helps.
    $full = self::verdicts([], $store(['opening_hours' => 'Mo-Fr 09:00-17:00', 'telephone' => '+1 555 0100']));
    self::assertSame(['verdict' => 'ready'], $full['business-details']);
    // Without an address it needs one.
    $nowhere = self::verdicts([], $store(['address' => []]));
    self::assertSame([['path' => 'address', 'site' => 'identity.address']], $nowhere['business-details']['missing']);
    // An organization with an address is not evaluated, nor is a person.
    self::assertArrayNotHasKey('business-details', self::verdicts([], $store(['subtype' => 'Organization'])));
    self::assertArrayNotHasKey('business-details', self::verdicts([], $store(['kind' => 'person'])));
    // Any other page: not judged there.
    self::assertArrayNotHasKey('business-details', self::verdicts([], ['url' => self::URL] + $store([])));
  }

  /**
   * A breadcrumb trail can show from two items.
   */
  public function testBreadcrumb(): void {
    $trail = [
      ['name' => 'Home', 'url' => self::HOME],
      ['name' => 'Shop', 'url' => self::HOME . 'shop'],
      ['name' => 'Lamps', 'url' => self::HOME . 'shop/lamps'],
      ['name' => 'Oak desk lamp', 'url' => ''],
    ];
    self::assertSame(['verdict' => 'ready'], self::verdicts([], ['breadcrumb' => $trail])['breadcrumb #breadcrumb']);
    // Only the current page: it needs a second named item.
    self::assertSame([
      'verdict' => 'needs',
      'missing' => [['path' => 'itemListElement.name', 'rule' => 0]],
    ], self::verdicts([], ['breadcrumb' => [['name' => 'Home', 'url' => self::HOME]]])['breadcrumb #breadcrumb']);
    self::assertSame('a second named item', SchemaGraph::searchFeatures()['features']['breadcrumb']['rules'][0]['need']);
    // A trail added by hand, without an @id, of two items and only one with
    // a name: it needs a second named item.
    $one = '{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home"},{"@type":"ListItem","position":2}]}';
    self::assertSame([
      'verdict' => 'needs',
      'missing' => [['path' => 'itemListElement.name', 'rule' => 0]],
    ], array_diff_key(self::verdicts(['custom' => $one])['breadcrumb'], ['at' => TRUE]));
    // No item with a name: no items, an unnamed item, or no list. It needs
    // named items (seo-checks words it so).
    foreach (['[]', '[{"@type":"ListItem","position":1}]', '"x"'] as $items) {
      self::assertSame([
        'verdict' => 'needs',
        'missing' => [['path' => 'itemListElement.name'], ['path' => 'itemListElement.name', 'rule' => 0]],
      ], array_diff_key(self::verdicts(['custom' => '{"@type":"BreadcrumbList","itemListElement":' . $items . '}'])['breadcrumb'], ['at' => TRUE]), $items);
    }
    // Two trails without an @id are told apart by their place in the graph:
    // each verdict is of its own trail.
    $two = '{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Shop"},{"@type":"ListItem","position":2,"name":"Lamps"}]}';
    [$graph, $verdicts] = self::judge(['custom' => "[$one,$two]"]);
    $trails = array_values(array_filter($verdicts, static fn (array $verdict): bool => $verdict['feature'] === 'breadcrumb'));
    self::assertSame([NULL, NULL], array_column($trails, 'node'));
    self::assertSame(['needs', 'ready'], array_column($trails, 'verdict'));
    self::assertSame(['Home'], array_values(array_filter(array_column($graph['@graph'][$trails[0]['at']]['itemListElement'], 'name'))));
    self::assertSame(['Shop', 'Lamps'], array_column($graph['@graph'][$trails[1]['at']]['itemListElement'], 'name'));
    // An item with an @id is named by it, and has no place.
    self::assertArrayNotHasKey('at', self::verdicts(['custom' => '{"@type":"BreadcrumbList","@id":"#trail","itemListElement":[]}'], [], TRUE)['breadcrumb #trail']);
  }

  /**
   * Retired features, and references inside the graph.
   */
  public function testRetiredAndReferences(): void {
    $faq = self::verdicts(['custom' => '{"@type":"FAQPage","@id":"#faq","mainEntity":[]}']);
    self::assertSame(['faq #faq' => ['verdict' => 'retired']], $faq);
    // A search action inside a hand-added website is found where it is.
    self::assertSame('retired', self::verdicts(['custom' => '{"@type":"Thing","@id":"#t","potentialAction":{"@type":"SearchAction","target":"x"}}'])['sitelinks-search-box #t']['verdict']);

    // A review that names what it reviews counts as that item's review: a
    // hand-added product with no price has a product result only with it.
    $product = '{"@type":"Product","@id":"#p","name":"P"}';
    self::assertSame('needs', self::verdicts(['custom' => $product])['product-snippet #p']['verdict']);
    $verdicts = self::verdicts([
      'custom' => "[$product," . '{"@type":"Review","@id":"#review","itemReviewed":{"@id":"#p"},"reviewRating":{"@type":"Rating","ratingValue":"5"},"author":{"@type":"Person","name":"Ada"}}]',
    ]);
    self::assertSame('ready', $verdicts['product-snippet #p']['verdict']);
    // A review of a withheld main product ships without the reference and
    // counts for no product: the product still needs its price.
    $built = SchemaGraph::build([
      'home' => self::HOME,
      'url' => self::URL,
      'langcode' => 'en',
      'title' => 'Oak desk lamp',
      'description' => '',
      'timezone' => 'UTC',
      'identity' => ['kind' => 'organization', 'name' => 'Humanify Studio', 'same_as' => []],
    ], [
      'type' => 'Product',
      'custom' => '{"@type":"Review","@id":"#r","itemReviewed":{"@id":"#primary"},"reviewRating":{"@type":"Rating","ratingValue":"5"},"author":{"@type":"Person","name":"Ada"}}',
    ], static fn (): NULL => NULL);
    self::assertContains('offers_price', $built['withheld']['missing']);
    $review = array_values(array_filter($built['graph']['@graph'], static fn (array $node): bool => $node['@type'] === 'Review'))[0];
    self::assertArrayNotHasKey('itemReviewed', $review);
    $verdicts = self::verdicts([
      'type' => 'Product',
      'custom' => '{"@type":"Review","@id":"#r","itemReviewed":{"@id":"#primary"},"reviewRating":{"@type":"Rating","ratingValue":"5"},"author":{"@type":"Person","name":"Ada"}}',
    ]);
    self::assertSame('needs', $verdicts['product-snippet']['verdict']);
    self::assertContains(['path' => 'offers.price', 'prop' => 'offers_price'], $verdicts['product-snippet']['missing']);
    // Followed both ways: a reference resolves to the node in the graph.
    $verdicts = self::verdicts([
      'custom' => '[{"@type":"Product","@id":"#p","name":"P","image":"https://example.com/p.jpg","offers":{"@id":"#offer"}},{"@type":"Offer","@id":"#offer","price":"5","priceCurrency":"EUR","seller":{"@id":"https://example.com/#identity"}}]',
    ]);
    self::assertSame('ready', $verdicts['merchant-listing #p']['verdict']);
  }

  /**
   * A fact whose value the feature does not accept counts as missing.
   */
  public function testUnacceptedValueIsMissing(): void {
    $job = static fn (string $where): array => self::verdicts([
      'custom' => (string) json_encode([
        '@type' => 'JobPosting',
        '@id' => '#job',
        'title' => 'Translator',
        'description' => '<p>Translate concert notes.</p>',
        'datePosted' => '2026-11-01',
        'hiringOrganization' => ['@type' => 'Organization', 'name' => 'Example'],
        'jobLocationType' => $where,
        'applicantLocationRequirements' => ['@type' => 'Country', 'name' => 'FI'],
      ]),
    ])['job-posting #job'];
    self::assertSame('needs', $job('Remote')['verdict']);
    self::assertSame([['path' => 'jobLocationType']], $job('Remote')['missing']);
    self::assertSame('where the work is', SchemaGraph::searchFeatures()['facts']['jobLocationType']['need']);
    self::assertSame('ready', $job('TELECOMMUTE')['verdict']);
  }

  /**
   * Job postings: closed, a repeated title, remote without countries.
   */
  public function testJobPosting(): void {
    $job = static fn (array $more = [], array $ctx = []): array => self::verdicts([
      'custom' => (string) json_encode($more + [
        '@type' => 'JobPosting',
        '@id' => '#job',
        'title' => 'Senior developer',
        'description' => '<p>Build editorial tools.</p>',
        'datePosted' => '2026-11-01',
        'hiringOrganization' => ['@type' => 'Organization', 'name' => 'Example'],
        'jobLocation' => [
          '@type' => 'Place',
          'address' => ['@type' => 'PostalAddress', 'addressLocality' => 'Tampere', 'addressCountry' => 'FI'],
        ],
      ]),
    ], $ctx + ['today' => '2026-11-13'])['job-posting #job'];
    self::assertSame('ready', $job()['verdict']);
    // Closed: still shipped, said in gray with its date.
    self::assertSame(['verdict' => 'closed', 'date' => '2026-10-31'], $job(['validThrough' => '2026-10-31T23:59:00+02:00']));
    self::assertSame('ready', $job(['validThrough' => '2026-11-13'])['verdict']);
    // A description that only repeats the title.
    $same = $job(['description' => '<p>Senior developer</p>']);
    self::assertSame('needs', $same['verdict']);
    self::assertSame('a full job description', SchemaGraph::searchFeatures()['features']['job-posting']['rules'][$same['missing'][0]['rule']]['need']);
    // Fully remote without the countries people can apply from.
    $remote = $job(['jobLocation' => NULL, 'jobLocationType' => 'TELECOMMUTE']);
    self::assertSame([['path' => 'applicantLocationRequirements', 'rule' => 1]], $remote['missing']);
  }

  /**
   * Where the work is: the verdict asks for what the answer leaves open.
   *
   * On site with no workplace asks for the workplace's address; no answer
   * asks where the work is.
   */
  public function testJobWhereTheWorkIs(): void {
    $job = static fn (array $props): array => self::verdicts([
      'type' => 'JobPosting',
      'props' => $props + [
        'description' => '<p>Build editorial tools for newsrooms.</p>',
        'datePosted' => '2026-11-01',
        'hiringOrganization' => 'Example',
      ],
    ], ['scope' => 'template', 'title' => 'Senior developer', 'today' => '2026-11-13'])['job-posting'];
    self::assertSame([['path' => 'jobLocation.address', 'prop' => 'jobLocation_address']], $job(['work' => 'onsite'])['missing']);
    self::assertSame([['path' => 'jobLocationType', 'prop' => 'work']], $job([])['missing']);
    $address = ['jobLocation_address_addressLocality' => 'Tampere', 'jobLocation_address_addressCountry' => 'FI'];
    self::assertSame('ready', $job(['work' => 'onsite'] + $address)['verdict']);
    // Work that may be remote also asks where people can apply from, beside
    // a workplace with its address.
    $hybrid = $job(['work' => 'both'] + $address);
    self::assertSame('needs', $hybrid['verdict']);
    self::assertSame([
      ['path' => 'applicantLocationRequirements', 'prop' => 'applicantLocationRequirements', 'rule' => 1],
    ], $hybrid['missing']);
    self::assertSame('ready', $job(['work' => 'both', 'applicantLocationRequirements' => 'FI,SE'] + $address)['verdict']);
  }

  /**
   * Recipes, places, venues and courses.
   */
  public function testRecipePlaceAndCourse(): void {
    self::assertSame('needs', self::verdicts(['type' => 'Recipe', 'props' => []])['recipe']['verdict']);
    self::assertSame('ready', self::verdicts(['type' => 'Recipe', 'props' => ['image' => 'image']])['recipe']['verdict']);
    $place = static fn (string $kind): array => self::verdicts([
      'type' => 'LocalBusiness',
      'props' => [
        'placeKind' => $kind,
        'address_addressLocality' => 'Tampere',
        'address_addressCountry' => 'FI',
      ],
    ]);
    self::assertSame('ready', $place('Restaurant')['local-business']['verdict']);
    // A place is never the publisher: no "Business details · Not shown
    // here" beside its own line.
    self::assertArrayNotHasKey('business-details', $place('Restaurant'));
    // An address without its country is no address: the verdict names it.
    $incomplete = self::verdicts(['type' => 'LocalBusiness', 'props' => ['address_addressLocality' => 'Tampere']]);
    self::assertSame('needs', $incomplete['local-business']['verdict']);
    self::assertContains(['path' => 'address.addressCountry', 'prop' => 'address_addressCountry'], $incomplete['local-business']['missing']);
    // A venue that is not a business earns no search feature.
    self::assertSame(['' => ['verdict' => 'none']], $place('EventVenue'));
    // A course alone shows only from a list page.
    self::assertSame(['verdict' => 'elsewhere'], self::verdicts(['type' => 'Course'])['course-list']);
    self::assertSame('a list page with at least 3 courses', SchemaGraph::searchFeatures()['features']['course-list']['elsewhere']);
  }

}
