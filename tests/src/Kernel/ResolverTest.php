<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\Component;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas\Entity\Page;
use Drupal\canvas\Entity\StagedConfigUpdate;
use Drupal\canvas_metatag\FrontPage;
use Drupal\canvas_metatag\Resolver;
use Drupal\canvas_metatag\Sources;
use Drupal\canvas_metatag\Values;
use Drupal\Core\Breadcrumb\Breadcrumb;
use Drupal\Core\Breadcrumb\ChainBreadcrumbBuilderInterface;
use Drupal\Core\Cache\Cache;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Language\LanguageInterface;
use Drupal\Core\Link;
use Drupal\Core\Url;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\file\Entity\File;
use Drupal\language\Entity\ConfigurableLanguage;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\path_alias\Entity\PathAlias;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\content_translation\Traits\ContentTranslationTestTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use Drupal\user\Entity\Role;
use GuzzleHttp\Client;
use GuzzleHttp\HandlerStack;
use Drupal\Tests\canvas_metatag\Traits\PolicyNamesTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Psr\Log\AbstractLogger;
use Symfony\Component\HttpFoundation\Request;

// cspell:ignore Tarifs tarifs ville amet Canvasville Preise Accueil Résumé
// cspell:ignore Nouvelles nouvelles
// cspell:ignore kauppa lämpö valo Valo
// cspell:ignore مرحبا عنوان शीर्षक
/**
 * Tests ownership, layers, facts, links, URLs, the head and its cacheability.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(Resolver::class)]
#[Group('canvas_metatag')]
final class ResolverTest extends CanvasKernelTestBase {

  use PolicyNamesTrait;
  use ContentTranslationTestTrait;
  use GenerateComponentConfigTrait;
  use SeoFixtureTrait;
  use ShareTestTrait;
  use UserCreationTrait;

  /**
   * Requests the HTTP client was asked to send: none may be.
   *
   * @var list<string>
   */
  public static array $requests = [];

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_test_sdc',
    'node',
    'field',
    'taxonomy',
    'text',
    'datetime',
    'link',
    'options',
    'language',
    'content_translation',
    // Refuses `view` on a field named field_no_view_access.
    'entity_test',
    'field_test',
    'canvas_metatag',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->setUpSite();
    $this->installEntitySchema('taxonomy_term');
    $this->installConfig(['language']);
    ConfigurableLanguage::createFromLangcode('fr')->save();
    ConfigurableLanguage::createFromLangcode('de')->save();
    $this->enableContentTranslation(Page::ENTITY_TYPE_ID, Page::ENTITY_TYPE_ID);
    // The language path processor exists only on a multilingual site.
    $this->container->get('kernel')->rebuildContainer();
    $this->generateComponentConfig();
  }

  /**
   * {@inheritdoc}
   */
  public function register(ContainerBuilder $container): void {
    parent::register($container);
    self::spyOnRenderer($container);
    // The module never fetches an address: any request is recorded.
    $handler = HandlerStack::create(static function ($request): never {
      ResolverTest::$requests[] = (string) $request->getUri();
      throw new \LogicException('No request may be made.');
    });
    $container->register('http_client', Client::class)->setArguments([['handler' => $handler]]);
  }

  /**
   * A page is always ours; a node when its full template is enabled.
   */
  public function testOwnershipAndLayers(): void {
    $resolver = $this->resolver();
    $page = $this->createPage(['canvas_metatag' => '{"title":{"text":"Plans"},"robots":{"noindex":true},"bogus":1,"canonical":"no-slash"}']);
    $node = Node::create(['type' => 'article', 'title' => 'Hello']);
    $node->save();
    NodeType::create(['type' => 'note', 'name' => 'Note'])->save();
    $note = Node::create(['type' => 'note', 'title' => 'A note']);
    $note->save();

    self::assertTrue($resolver->owns($page));
    self::assertFalse($resolver->owns($this->author));
    // No template at all.
    self::assertFalse($resolver->owns($node));
    self::assertFalse($resolver->owns($node, TRUE));
    $cacheability = new CacheableMetadata();
    self::assertSame([], $resolver->layers($node, FALSE, $cacheability)['target']);
    self::assertContains('config:content_template_list', $cacheability->getCacheTags());

    // A template that was never published counts only for a draft preview.
    $template = $this->createTemplate(FALSE, ['title_end' => ['text' => 'Blog'], 'robots' => ['nofollow' => TRUE]]);
    self::assertFalse($resolver->owns($node));
    self::assertTrue($resolver->owns($node, TRUE));
    self::assertFalse($resolver->owns($note, TRUE));
    $template->setStatus(TRUE)->save();
    self::assertTrue($resolver->owns($node));
    self::assertFalse($resolver->owns($note));

    // Page over site. What any other write path stored is cleaned on read.
    $cacheability = new CacheableMetadata();
    $layers = $resolver->layers($page, FALSE, $cacheability);
    self::assertSame(['robots' => ['noindex' => TRUE], 'title' => ['text' => 'Plans']], $layers['target']);
    self::assertSame(['robots' => ['max_image_preview' => 'large']], $layers['site']);
    self::assertSame('|', $layers['identity']['separator']);
    self::assertSame([], $layers['from_default']);
    self::assertContains('config:canvas_metatag.site', $cacheability->getCacheTags());
    self::assertSame(
      ['robots' => ['noindex' => TRUE, 'max_image_preview' => 'large'], 'title' => ['text' => 'Plans']],
      Values::cascade($layers['target'], $layers['site']),
    );

    // Template over site, and the template's draft only when asked for.
    $cacheability = new CacheableMetadata();
    $layers = $resolver->layers($node, FALSE, $cacheability);
    self::assertSame(['robots' => ['nofollow' => TRUE], 'title_end' => ['text' => 'Blog']], $layers['target']);
    self::assertContains('config:canvas.content_template.node.article.full', $cacheability->getCacheTags());
    self::assertNotContains(AutoSaveManager::CACHE_TAG, $cacheability->getCacheTags());
    $draft = clone $template;
    $draft->setThirdPartySetting('canvas_metatag', 'values', ['title_end' => ['text' => 'Draft ending']]);
    $this->container->get(AutoSaveManager::class)->saveEntity($draft);
    self::assertSame(['text' => 'Blog'], $resolver->layers($node, FALSE, new CacheableMetadata())['target']['title_end']);
    $cacheability = new CacheableMetadata();
    self::assertSame(['title_end' => ['text' => 'Draft ending']], $resolver->layers($node, TRUE, $cacheability)['target']);
    self::assertContains(AutoSaveManager::CACHE_TAG, $cacheability->getCacheTags());
    self::assertSame('Hello | Blog', $resolver->resolve($node)['head']['title']);
    $node = Node::load($node->id());
    self::assertSame('Hello | Draft ending', $resolver->resolve($node, TRUE)['head']['title']);

    // A translation that is not the default one inherits three settings of
    // the default one, and nothing else.
    $image = $this->createImage('Shared');
    $page = $this->createPage([
      'path' => ['alias' => '/plans'],
      'canvas_metatag' => Values::encode([
        'canonical' => '/elsewhere',
        'robots' => ['noindex' => TRUE, 'max_snippet' => 50],
        'schema' => ['type' => 'Article', 'props' => ['headline' => ['text' => 'English headline']]],
        'social' => ['image' => ['media' => $image->uuid()], 'title' => ['text' => 'English social title']],
        'title' => ['text' => 'English title'],
      ]),
    ]);
    $french = $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']]);
    // The details of the inherited type are stored without a type.
    $french->set('canvas_metatag', '{"robots":{"max_snippet":-1},"schema":{"props":{"headline":{"text":"Titre"}}},"social":{"title":{"text":"Titre social"}}}');
    $page->save();
    $french = Page::load($page->id())->getTranslation('fr');
    $layers = $resolver->layers($french, FALSE, new CacheableMetadata());
    self::assertSame([
      'robots' => ['max_snippet' => 50, 'noindex' => TRUE],
      'schema' => ['type' => 'Article'],
      'social' => ['image' => ['media' => $image->uuid()]],
    ], $layers['from_default']);
    self::assertSame([
      'robots' => ['max_snippet' => -1],
      'schema' => ['props' => ['headline' => ['text' => 'Titre']]],
      'social' => ['title' => ['text' => 'Titre social']],
    ], $layers['target']);
    self::assertSame([], $resolver->layers($page, FALSE, new CacheableMetadata())['from_default']);

    $resolved = $resolver->resolve($french);
    $meta = self::meta($resolved['head']);
    self::assertSame('Tarifs | Example', $resolved['head']['title']);
    self::assertSame('noindex, max-image-preview:large', $meta['robots']);
    self::assertSame('article', $meta['og:type']);
    self::assertSame('Titre social', $meta['og:title']);
    self::assertSame($this->imageOf($image)['url'], $resolved['image']['url']);
    self::assertSame($this->sharedPhoto($french, $image, TRUE), $meta['og:image']);
    self::assertSame('override', $resolved['image']['source']);
    // Neither the canonical nor the text of the other language.
    self::assertSame('http://localhost/fr/tarifs', $meta['og:url']);
    self::assertSame('Titre', self::graph($resolved['head'])['primary']['headline']);
  }

  /**
   * The facts of a page (stored and draft) and of a node.
   */
  public function testFacts(): void {
    $resolver = $this->resolver();
    $hero = $this->createImage('Pricing hero', ['alt' => 'Pricing table']);
    $page = $this->createPage(['image' => $hero->id()]);
    $cacheability = new CacheableMetadata();
    self::assertSame([
      'title' => ['label' => 'Title', 'kind' => 'text', 'value' => 'Pricing'],
      'description' => ['label' => 'Description', 'kind' => 'text', 'value' => 'Plans and prices for Example.'],
      'site' => ['label' => 'Site name', 'kind' => 'text', 'value' => 'Example'],
      'url' => ['label' => 'Page address', 'kind' => 'address', 'value' => 'http://localhost/pricing'],
      'author' => ['label' => 'Author', 'kind' => 'text', 'value' => 'Ada Writer'],
      // A date also in words, as a place that composes reads it.
      'published' => [
        'label' => 'First published',
        'kind' => 'date',
        'value' => self::PUBLISHED,
        'text' => 'March 2, 2026',
      ],
      'modified' => [
        'label' => 'Last updated',
        'kind' => 'date',
        'value' => self::MODIFIED,
        'text' => 'March 4, 2026',
      ],
      'image' => ['label' => 'Image', 'kind' => 'image', 'value' => '', 'image' => $this->imageOf($hero)],
      // The publisher, for references, by its name.
      'identity' => ['label' => 'This site', 'kind' => 'ref', 'value' => 'Example'],
    ], $resolver->facts($page, $cacheability));
    self::assertSame('|', $resolver->separator(new CacheableMetadata()));
    // The author's name is public although profiles are not: anonymous
    // visitors have no permission to view them here.
    self::assertFalse(Role::load('anonymous')?->hasPermission('access user profiles'));
    self::assertContains('user:' . $this->author->id(), $cacheability->getCacheTags());

    // The identity name wins over the site name. Without an entity, only
    // the site name has a value.
    $this->config('canvas_metatag.site')->set('identity.name', 'Example Ltd')->set('identity.separator', '·')->save();
    $draft = clone $page;
    $draft->set('title', 'Draft title')->set('description', 'Draft description.');
    $facts = $resolver->facts($draft, new CacheableMetadata());
    self::assertSame([
      'Draft title',
      'Draft description.',
      'Example Ltd',
    ], [$facts['title']['value'], $facts['description']['value'], $facts['site']['value']]);
    self::assertSame('·', $resolver->separator(new CacheableMetadata()));
    $empty = $resolver->facts(NULL, new CacheableMetadata());
    self::assertSame(array_keys($facts), array_keys($empty));
    self::assertSame(['', 'Example Ltd'], array_values(array_unique(array_column($empty, 'value'))));
    self::assertNull($empty['image']['image']);

    // A node: the first formatted text with a summary, and the first image
    // that resolves, in the order of the form.
    $this->createField('field_body', 'text_with_summary', 'Body');
    $this->createField('field_photo', 'image', 'Photo');
    $this->createField('field_hero', 'entity_reference', 'Hero image', ['target_type' => 'media'], [
      'handler' => 'default:media',
      'handler_settings' => ['target_bundles' => ['image' => 'image']],
    ]);
    $photo = File::load($this->createImage('Photo')->get('field_media_image')->first()?->get('target_id')->getValue());
    self::assertInstanceOf(File::class, $photo);
    $article_hero = $this->createImage('Article hero', ['alt' => 'A waving hand', 'width' => 800, 'height' => 400]);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello',
      'uid' => $this->author->id(),
      'created' => strtotime(self::CREATED),
      'changed' => strtotime(self::CHANGED),
      'field_body' => ['value' => '<p>' . str_repeat('Lorem ipsum dolor sit amet. ', 10) . '</p>', 'summary' => ''],
      'field_photo' => ['target_id' => $photo->id(), 'alt' => 'A photo', 'width' => 640, 'height' => 480],
      'field_hero' => $article_hero->id(),
    ]);
    $node->save();
    $cacheability = new CacheableMetadata();
    $facts = $resolver->facts($node, $cacheability);
    // No summary: the text, cut at a word boundary within 160 characters.
    // Its text cut to the whole sentences that fit in 160 characters.
    self::assertSame(rtrim(str_repeat('Lorem ipsum dolor sit amet. ', 5)), $facts['description']['value']);
    self::assertSame('Body', $facts['description']['via']);
    // Without a form, the first image by name.
    self::assertSame($this->imageOf($article_hero), $facts['image']['image']);
    self::assertSame('Hero image', $facts['image']['via']);
    // A template of the type with no item to preview names the same fields.
    $none = $resolver->facts(NULL, new CacheableMetadata(), bundle: 'article');
    self::assertSame(['Body', 'Hero image'], [$none['description']['via'], $none['image']['via']]);
    self::assertNull($none['image']['image']);
    self::assertSame('http://localhost/node/' . $node->id(), $facts['url']['value']);
    foreach ([
      'media:' . $article_hero->id(),
      'config:user.role.anonymous',
      'entity_field_info',
      'config:media_type_list',
    ] as $tag) {
      self::assertContains($tag, $cacheability->getCacheTags());
    }
    self::assertSame([], array_filter($cacheability->getCacheContexts(), static fn (string $context): bool => str_starts_with($context, 'user')));

    // A summary wins. When the first image is not usable, the next one; an
    // unpublished image media and a file that is not public are no image.
    $node->set('field_body', ['value' => '<p>Text</p>', 'summary' => 'A <i>short</i> summary.'])->save();
    $article_hero->setUnpublished()->save();
    $this->forgetAccess();
    $facts = $resolver->facts(Node::load($node->id()), new CacheableMetadata());
    self::assertSame('A short summary.', $facts['description']['value']);
    self::assertSame([
      'width' => 640,
      'height' => 480,
      'alt' => 'A photo',
      'name' => 'A photo',
    ], array_intersect_key($facts['image']['image'], ['name' => 1, 'alt' => 1, 'width' => 1, 'height' => 1]));
    self::assertSame('Photo', $facts['image']['via']);
    $photo->setFileUri('temporary://photo.png');
    $photo->save();
    $this->forgetAccess();
    self::assertNull($resolver->facts(Node::load($node->id()), new CacheableMetadata())['image']['image']);

    // The content of script, style and template elements never displays.
    $node->set('field_body', [
      'value' => '<p>Ask us</p><script>alert(1)</script><style>p{color:red}</style><template><p>Later</p></template>',
      'summary' => '',
    ])->save();
    self::assertSame('Ask us', $resolver->facts(Node::load($node->id()), new CacheableMetadata())['description']['value']);

    // The cut never ends inside a character drawn as one.
    $family = "\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}";
    foreach ([
      [str_repeat('a', 157) . $family . ' tail', str_repeat('a', 157) . '…'],
      [str_repeat('a', 159) . "e\u{301} tail", str_repeat('a', 159) . '…'],
    ] as [$body, $description]) {
      $node->set('field_body', ['value' => "<p>$body</p>", 'summary' => ''])->save();
      self::assertSame($description, $resolver->facts(Node::load($node->id()), new CacheableMetadata())['description']['value']);
    }
  }

  /**
   * A text field named for a description gives it when there is no summary.
   */
  public function testNamedDescription(): void {
    $resolver = $this->resolver();
    // The Description fact's value and the field it names, as a visitor's.
    $facts = function (Node $node) use ($resolver): array {
      $description = $resolver->facts($this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($node->id()), new CacheableMetadata())['description'];
      return [$description['value'], $description['via'] ?? NULL];
    };
    // A word inside a label is not the word: no description, from nowhere.
    $this->createField('field_lead_time', 'string', 'Lead time');
    $product = Node::create(['type' => 'article', 'title' => 'Oak desk', 'field_lead_time' => 'Two weeks']);
    $product->save();
    self::assertSame(['', NULL], $facts($product));

    // A Body without a summary and a plain long text labelled Summary. A
    // field the visitor may not view comes first by name and is skipped.
    $this->createField('field_body', 'text_with_summary', 'Body');
    $this->createField('field_post_summary', 'string_long', 'Summary');
    $this->createField('field_no_view_access', 'string', 'Summary');
    $post = Node::create([
      'type' => 'article',
      'title' => 'A year of shipping',
      'field_body' => ['value' => '<p>The long story.</p>', 'summary' => ''],
      'field_post_summary' => 'Ten lessons from a year of shipping.',
      'field_no_view_access' => 'Hidden from visitors.',
    ]);
    $post->save();
    self::assertSame(['Ten lessons from a year of shipping.', 'Summary'], $facts($post));

    // Its label translated for the interface still names it: the stored
    // label decides, so the head and the menu agree in every language. Its
    // source is named in the editor's language.
    $languages = $this->container->get('language_manager');
    $languages->getLanguageConfigOverride('fr', 'field.field.node.article.field_post_summary')->set('label', 'Résumé')->save();
    $languages->setConfigOverrideLanguage($languages->getLanguage('fr'));
    $this->container->get('entity_field.manager')->clearCachedFieldDefinitions();
    self::assertSame('Résumé', (string) FieldConfig::loadByName('node', 'article', 'field_post_summary')?->getLabel());
    self::assertSame(['Ten lessons from a year of shipping.', 'Résumé'], $facts($post));
    self::assertSame(['description'], $this->container->get(Sources::class)->namedFor(FieldConfig::loadByName('node', 'article', 'field_post_summary')));
    $languages->setConfigOverrideLanguage($languages->getDefaultLanguage());
    $this->container->get('entity_field.manager')->clearCachedFieldDefinitions();

    // The Body's own summary still wins, named as the link menu names it.
    $post->set('field_body', ['value' => '<p>The long story.</p>', 'summary' => 'In short.'])->save();
    self::assertSame(['In short.', 'Body › Summary'], $facts($post));

    // An empty Summary: the Body, cut. Nothing at all: the first that could.
    $post->set('field_body', ['value' => '<p>The long story.</p>', 'summary' => ''])->set('field_post_summary', '')->save();
    self::assertSame(['The long story.', 'Body'], $facts($post));
    $post->set('field_body', [])->save();
    self::assertSame(['', 'Body'], $facts($post));

    // A formatted text named by its machine name, read as text.
    $this->createField('field_teaser', 'text_long', 'Short text');
    $post = $this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($post->id());
    \assert($post instanceof Node);
    $post->set('field_teaser', ['value' => '<p>Ten <em>lessons</em>.</p>', 'format' => 'plain_text'])->save();
    self::assertSame(['Ten lessons.', 'Short text'], $facts($post));
    // A type with no item yet: where each would come from, with no value.
    $none = $resolver->facts(NULL, new CacheableMetadata(), bundle: 'article');
    self::assertSame(['', 'Body'], [$none['description']['value'], $none['description']['via']]);
    self::assertSame('', $none['title']['value']);
    // Without a Body, the first field named for it is where it would come
    // from, whether or not the visitor may view it.
    $post->set('field_teaser', [])->save();
    FieldConfig::loadByName('node', 'article', 'field_body')?->delete();
    self::assertSame(['', 'Summary'], $facts($post));
    self::assertSame('Summary', $resolver->facts(NULL, new CacheableMetadata(), bundle: 'article')['description']['via']);
    FieldConfig::loadByName('node', 'article', 'field_post_summary')?->delete();
    self::assertSame(['', 'Summary'], $facts($post));
  }

  /**
   * The first field of a kind is the first on the type's form.
   */
  public function testFormOrder(): void {
    $resolver = $this->resolver();
    $handler = ['handler' => 'default:media', 'handler_settings' => ['target_bundles' => ['image' => 'image']]];
    $this->createField('field_photo', 'entity_reference', 'Photo', ['target_type' => 'media'], $handler);
    $this->createField('field_avatar', 'entity_reference', 'Avatar', ['target_type' => 'media'], $handler);
    $this->createField('field_note', 'string', 'Note');
    $photo = $this->createImage('Photo', ['alt' => 'A photo']);
    $avatar = $this->createImage('Avatar', ['alt' => 'An avatar']);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Ada',
      'field_photo' => $photo->id(),
      'field_avatar' => $avatar->id(),
    ]);
    $node->save();
    $image = fn (): ?array => $resolver->facts(Node::load($node->id()), new CacheableMetadata())['image']['image'];

    // Without a form, by name; the head waits for a form to be created.
    self::assertSame($this->imageOf($avatar), $image());
    $head = fn (): array => $resolver->resolve($this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($node->id()))['cacheability']->getCacheTags();
    self::assertContains('config:entity_form_display_list', $head());

    // The form puts the photo first.
    $display = $this->container->get('entity_display.repository')->getFormDisplay('node', 'article')
      ->setComponent('field_photo', ['weight' => 1])
      ->setComponent('field_avatar', ['weight' => 2])
      ->removeComponent('field_note');
    $display->save();
    self::assertSame($this->imageOf($photo), $image());

    // The head depends on the form.
    self::assertContains('config:core.entity_form_display.node.article.default', $head());

    // Moving the photo below the avatar changes the Image fact.
    $display->setComponent('field_photo', ['weight' => 3])->save();
    self::assertSame($this->imageOf($avatar), $image());
  }

  /**
   * Values linked to fields: their value, else the default.
   */
  public function testLinkedValues(): void {
    $resolver = $this->resolver();
    $this->createArticleFields();
    $writer = Node::create(['type' => 'person', 'title' => 'Ada', 'status' => 1]);
    $writer->save();
    $hero = $this->createImage('Hero', ['alt' => 'A waving hand', 'width' => 800, 'height' => 400]);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello',
      'uid' => $this->author->id(),
      'field_summary' => 'How teams turn output into stories.',
      'field_byline' => '{site}',
      'field_body' => ['value' => '<p>The body.</p>', 'summary' => 'The body summary.'],
      'field_writer' => $writer->id(),
      'field_hero' => $hero->id(),
      'field_no_view_access' => 'Not for visitors',
    ]);
    $node->save();
    $this->createTemplate(TRUE, [
      'title' => $this->linkTo('Byline'),
      'description' => $this->linkTo('Summary'),
      'social' => ['image' => $this->linkTo('Hero › Image', 'image')],
      'schema' => ['type' => 'Article', 'props' => ['author_name' => $this->linkTo('Writer › Title')]],
    ]);
    $head = fn (): array => $resolver->resolve($this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($node->id()));

    // A translation reads its own values, a reference in its language, and
    // an address inside the site in its language.
    $this->enableContentTranslation('node', 'article');
    $this->enableContentTranslation('node', 'person');
    // The objects loaded before have no translation fields yet.
    $this->container->get('entity_field.manager')->clearCachedFieldDefinitions();
    $nodes = $this->container->get('entity_type.manager')->getStorage('node');
    $nodes->resetCache();
    $writer = $nodes->load($writer->id());
    $node = $nodes->load($node->id());
    $writer->addTranslation('fr', ['title' => 'Ada (fr)', 'status' => 1])->save();
    $node->addTranslation('fr', [
      'title' => 'Bonjour',
      'status' => 1,
      'field_summary' => 'Comment les équipes racontent.',
      'field_writer' => $writer->id(),
      'field_more' => ['uri' => 'internal:/node/' . $node->id()],
    ])->save();
    $french = $this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($node->id())->getTranslation('fr');
    $resolved = $resolver->resolve($french);
    self::assertSame('Comment les équipes racontent.', self::meta($resolved['head'])['description']);
    self::assertSame('Ada (fr)', self::graph($resolved['head'])['primary']['author']['name']);
    self::assertSame([
      'ok',
      'http://localhost/fr/node/' . $node->id(),
    ], $resolver->link($this->linkTo('More', 'address')['source'], $french, 'address', new CacheableMetadata()));
    // A reference names its target in the host's language only when
    // visitors may see that translation: an unpublished French translation
    // of a published page is never named, by its title or its address.
    $nodes->load($writer->id())->getTranslation('fr')->setUnpublished()->save();
    $this->container->get('entity_type.manager')->getAccessControlHandler('node')->resetCache();
    $writer = $nodes->loadUnchanged($writer->id());
    self::assertSame('Ada', $resolver->target($writer, 'en', new CacheableMetadata())['name']);
    self::assertNull($resolver->target($writer, 'fr', new CacheableMetadata()));
    self::assertNull($resolver->target($writer->getTranslation('fr'), 'fr', new CacheableMetadata()));

    $resolved = $head();
    $meta = self::meta($resolved['head']);
    // A value that looks like a name is literal text.
    self::assertSame('{site} | Example', $resolved['head']['title']);
    self::assertSame('How teams turn output into stories.', $meta['description']);
    self::assertSame($this->sharedPhoto($node, $hero, FALSE), $meta['og:image']);
    self::assertSame([
      '1200',
      '630',
      'A waving hand',
    ], [$meta['og:image:width'], $meta['og:image:height'], $meta['og:image:alt']]);
    self::assertSame('entity', $resolved['image']['source']);
    self::assertSame('Ada', self::graph($resolved['head'])['primary']['author']['name']);
    // A published head never varies by user: the same cached head for all.
    self::assertSame([], array_filter($resolved['cacheability']->getCacheContexts(), static fn (string $context): bool => str_starts_with($context, 'user')));
    foreach ([
      'config:user.role.anonymous',
      'node:' . $writer->id(),
      'entity_field_info',
      'config:media_type_list',
    ] as $tag) {
      self::assertContains($tag, $resolved['cacheability']->getCacheTags());
    }

    // Empty for this item: the default.
    $node->set('field_summary', NULL)->set('field_byline', NULL)->save();
    $resolved = $head();
    self::assertSame('The body summary.', self::meta($resolved['head'])['description']);
    self::assertSame('Hello | Example', $resolved['head']['title']);
    // Hidden from visitors: the default too.
    $writer->setUnpublished()->save();
    $this->forgetAccess();
    self::assertSame('Ada Writer', self::graph($head()['head'])['primary']['author']['name']);
    self::assertSame([
      'hidden',
      NULL,
    ], $resolver->link($this->linkTo('Notes')['source'], $node, 'text', new CacheableMetadata()));

    // A linked image that is empty for the item: the item's Image fact, here
    // from another image field, before the site's default.
    $this->createField('field_photo', 'entity_reference', 'Photo', ['target_type' => 'media'], [
      'handler' => 'default:media',
      'handler_settings' => ['target_bundles' => ['image' => 'image']],
    ]);
    $photo = $this->createImage('Photo', ['alt' => 'A photo', 'width' => 640, 'height' => 480]);
    $nodes->resetCache();
    $node = $nodes->load($node->id());
    $node->set('field_hero', NULL)->set('field_photo', $photo->id())->save();
    $meta = self::meta($head()['head']);
    self::assertSame([$this->sharedPhoto($node, $photo, FALSE), 'A photo'], [$meta['og:image'], $meta['og:image:alt']]);
    // A linked image whose file is not public gives none: the head falls
    // back the same way.
    $node->set('field_hero', $hero->id())->save();
    $file = $hero->get('field_media_image')->entity;
    \assert($file instanceof File);
    $file->setFileUri('temporary://hero.png');
    $file->save();
    $this->forgetAccess();
    [,
      $value,
    ] = $resolver->link($this->linkTo('Hero › Image', 'image')['source'], Node::load($node->id()), 'image', new CacheableMetadata());
    self::assertNull($value);
    self::assertSame($this->sharedPhoto($node, $photo, FALSE), self::meta($head()['head'])['og:image']);
    $file->setFileUri('public://hero.png');
    $file->save();
    $node->set('field_photo', NULL)->save();
    $this->forgetAccess();

    // A deleted field: the template keeps the link, each item its default;
    // recreating the field heals it.
    $link = $this->linkTo('Summary');
    $node->set('field_summary', 'Back again.')->save();
    FieldConfig::loadByName('node', 'article', 'field_summary')?->delete();
    // Canvas keeps its matches for the rest of a request.
    $this->container->get('cache.static')->deleteAll();
    self::assertSame('The body summary.', self::meta($head()['head'])['description']);
    self::assertSame($link, ContentTemplate::load('node.article.full')?->getThirdPartySetting('canvas_metatag', 'values')['description']);
    self::assertSame(['broken', NULL], $resolver->link($link['source'], $node, 'text', new CacheableMetadata()));
    $this->createField('field_summary', 'string_long', 'Summary');
    $this->container->get('cache.static')->deleteAll();
    $nodes->resetCache();
    $node = $nodes->load($node->id());
    $node->set('field_summary', 'Healed.')->save();
    self::assertSame('Healed.', self::meta($head()['head'])['description']);
    self::assertSame(['ok', 'Healed.'], $resolver->link($link['source'], $node, 'text', new CacheableMetadata()));

    // A value linked to formatted text reads it as sentences, and its start.
    $body = $this->linkTo('Body')['source'];
    foreach ([
      '<h2>Made to last</h2><p>Solid oak.</p><ul><li>Dimmable</li><li>Fabric cable, 3 m.</li></ul>' => 'Made to last. Solid oak. Dimmable. Fabric cable, 3 m.',
      '<p>One</p><p>Two &amp; <b>three</b></p>' => 'One Two & three',
      '<h2>Questions?</h2>' => 'Questions?',
      '<ul><li><a href="/x">Oak.</a></li></ul>' => 'Oak.',
      '<ul><li><h3>Nested</h3></li></ul><dl><dt>Term</dt><dd>Its meaning</dd></dl>' => 'Nested. Term Its meaning.',
      '<ul><li>Features<ul><li>Dimmable</li></ul></li></ul>' => 'Features. Dimmable.',
      '<table><caption>Sizes</caption><tr><th>Height</th><td>45 cm</td></tr><tr><th>Weight</th><td>1.2 kg</td></tr></table>' => 'Sizes. Height 45 cm. Weight 1.2 kg.',
      // Only a sentence or clause mark ends one: a closing bracket does not.
      '<h2>Price (USD)</h2><p>From 49</p>' => 'Price (USD). From 49',
      '<h2>"Made to last."</h2><h2>Oak, ash,</h2>' => '"Made to last." Oak, ash,',
      "<h2>Marked\x01</h2><p>\x01Text</p>" => 'Marked. Text',
      // The text before a heading ends too.
      '<p>Buy now</p><h2>Specs</h2>' => 'Buy now. Specs.',
      // Marks of other scripts, full-width forms included, spare it.
      '<h2>見出し：</h2><p>本文</p><h2>見出し。</h2>' => '見出し： 本文. 見出し。',
      '<h2>مرحبا،</h2><p>x</p><h2>عنوان؟</h2><ul><li>نص،</li></ul>' => 'مرحبا، x. عنوان؟ نص،',
      '<h2>शीर्षक॥</h2><h2>a؛</h2><h2>b；</h2><h2>c．</h2>' => 'शीर्षक॥ a؛ b； c．',
      // A custom element is not a list; its words join as written.
      '<p>Hello <ul-thing>world</ul-thing></p>' => 'Hello world',
      // Script and style never display, also with ">" in an attribute.
      '<p>Ask us</p><script data-x="a>b">alert(1)</script><template><template>Inner</template>Outer</template><p>today</p>' => 'Ask us today',
      // Text that is not valid UTF-8 gives nothing, never a mark.
      "<p>Ask us</p><h2>\xff bad</h2><p>x</p>" => '',
    ] as $html => $text) {
      $node->set('field_body', ['value' => $html, 'summary' => ''])->save();
      [$status, $value] = $resolver->link($body, Node::load($node->id()), 'text', new CacheableMetadata());
      self::assertSame($text, (string) $value, $html);
      self::assertSame($text === '' ? 'empty' : 'ok', $status);
    }
    // A long formatted text gives its start, cut at a word within 160.
    $node->set('field_body', [
      'value' => '<p>' . str_repeat('Lorem ipsum dolor sit amet. ', 40) . '</p>',
      'summary' => '',
    ])->save();
    self::assertSame(str_repeat('Lorem ipsum dolor sit amet. ', 5) . 'Lorem ipsum dolor', $resolver->link($body, Node::load($node->id()), 'text', new CacheableMetadata())[1]);

    // An address: a link inside the site is put on the public base.
    $node->set('field_more', ['uri' => 'internal:/pricing'])->save();
    self::assertSame([
      'ok',
      'http://localhost/pricing',
    ], $resolver->link($this->linkTo('More', 'address')['source'], Node::load($node->id()), 'address', new CacheableMetadata()));
  }

  /**
   * The fallbacks, robots, images, URLs and alternates of the head.
   */
  public function testHead(): void {
    $resolver = $this->resolver();
    $logo = $this->createImage('Logo', ['width' => 512, 'height' => 512]);
    $default = $this->createImage('Default image', ['alt' => 'The default']);
    $hero = $this->createImage('Pricing hero', ['alt' => "Pricing \n table"]);
    $this->config('canvas_metatag.site')
      ->set('identity.logo', $logo->uuid())
      ->set('identity.default_image', $default->uuid())
      ->set('identity.share_fallback', 'image')
      ->set('identity.same_as', ['https://social.example.com/example'])
      ->save();

    // Nothing set on the page: every row of the head, in order.
    $page = $this->createPage(['image' => $hero->id()]);
    $resolved = $resolver->resolve($page);
    $url = 'http://localhost/pricing';
    $image_url = $this->imageOf($hero)['url'];
    self::assertSame('Pricing | Example', $resolved['head']['title']);
    self::assertSame([
      ['name' => 'description', 'content' => 'Plans and prices for Example.'],
      ['name' => 'robots', 'content' => 'max-image-preview:large'],
      ['property' => 'og:type', 'content' => 'website'],
      ['property' => 'og:site_name', 'content' => 'Example'],
      ['property' => 'og:locale', 'content' => 'en_US'],
      ['property' => 'og:title', 'content' => 'Pricing'],
      ['property' => 'og:description', 'content' => 'Plans and prices for Example.'],
      ['property' => 'og:url', 'content' => $url],
      ['property' => 'og:image', 'content' => $this->sharedPhoto($page, $hero, FALSE)],
      ['property' => 'og:image:type', 'content' => 'image/jpeg'],
      ['property' => 'og:image:width', 'content' => '1200'],
      ['property' => 'og:image:height', 'content' => '630'],
      ['property' => 'og:image:alt', 'content' => 'Pricing table'],
      ['name' => 'twitter:card', 'content' => 'summary_large_image'],
    ], $resolved['head']['meta']);
    self::assertSame([['rel' => 'canonical', 'href' => $url]], $resolved['head']['link']);
    // The documented return shape, pinned at run time.
    // @phpstan-ignore staticMethod.alreadyNarrowedType
    self::assertSame(['title', 'meta', 'link', 'script'], array_keys($resolved['head']));
    // @phpstan-ignore staticMethod.alreadyNarrowedType
    self::assertSame(['type', 'textContent'], array_keys($resolved['head']['script'][0]));
    self::assertSame('application/ld+json', $resolved['head']['script'][0]['type']);
    self::assertSame($this->imageOf($hero) + ['source' => 'entity'], $resolved['image']);
    self::assertSame([
      NULL,
      [],
      NULL,
    ], [$resolved['schema']['withheld'], $resolved['schema']['dropped'], $resolved['schema']['unknown_type']]);
    // Delivery computes no verdicts and no rules.
    self::assertArrayNotHasKey('features', $resolved['schema']);
    self::assertArrayNotHasKey('rules', $resolved['schema']);
    self::assertSame([
      '@context' => 'https://schema.org',
      '@graph' => [
        [
          '@type' => 'Organization',
          '@id' => 'http://localhost/#identity',
          'name' => 'Example',
          'url' => 'http://localhost/',
          'logo' => ['@id' => 'http://localhost/#logo'],
          'sameAs' => ['https://social.example.com/example'],
        ],
        [
          '@type' => 'ImageObject',
          '@id' => 'http://localhost/#logo',
          'url' => $this->imageOf($logo)['url'],
          'contentUrl' => $this->imageOf($logo)['url'],
          'width' => 512,
          'height' => 512,
        ],
        [
          '@type' => 'WebSite',
          '@id' => 'http://localhost/#website',
          'url' => 'http://localhost/',
          'name' => 'Example',
          'inLanguage' => 'en',
          'publisher' => ['@id' => 'http://localhost/#identity'],
        ],
        [
          '@type' => 'WebPage',
          '@id' => "$url#webpage",
          'url' => $url,
          'name' => 'Pricing',
          'description' => 'Plans and prices for Example.',
          'inLanguage' => 'en',
          'isPartOf' => ['@id' => 'http://localhost/#website'],
          'datePublished' => self::PUBLISHED,
          'dateModified' => self::MODIFIED,
          'primaryImageOfPage' => ['@id' => "$url#primaryimage"],
        ],
        [
          '@type' => 'ImageObject',
          '@id' => "$url#primaryimage",
          'url' => $image_url,
          'contentUrl' => $image_url,
          'width' => 1200,
          'height' => 630,
          'caption' => 'Pricing table',
        ],
      ],
    ], $resolved['head']['script'][0]['textContent']);
    // The same entity object in the same request is resolved once.
    self::assertSame($resolved['cacheability'], $resolver->resolve($page)['cacheability']);

    // Overrides, an Article with its two extra rows, and the canonical as a
    // path. The structured data keeps the page's own address.
    $small = $this->createImage('Small', ['width' => 200, 'height' => 100]);
    $resolved = $resolver->resolve($this->createPage([
      'title' => 'I <3 Canvas &amp; more',
      'path' => ['alias' => '/love'],
      'canvas_metatag' => Values::encode([
        'canonical' => '/plans?ref=1',
        'robots' => [
          'noindex' => TRUE,
          'nofollow' => FALSE,
          'nosnippet' => TRUE,
          'max_snippet' => 50,
          'max_image_preview' => 'none',
        ],
        'schema' => ['type' => 'Article'],
        'social' => [
          'title' => ['text' => 'Compare plans'],
          'description' => ['text' => 'See every plan.'],
          'image' => ['media' => $small->uuid()],
        ],
      ]),
    ]));
    $meta = self::meta($resolved['head']);
    self::assertSame('I <3 Canvas &amp; more | Example', $resolved['head']['title']);
    self::assertSame('noindex, nosnippet, max-image-preview:none', $meta['robots']);
    self::assertSame('Compare plans', $meta['og:title']);
    self::assertSame('See every plan.', $meta['og:description']);
    self::assertSame('Plans and prices for Example.', $meta['description']);
    self::assertSame('http://localhost/plans?ref=1', $meta['og:url']);
    self::assertSame('http://localhost/plans?ref=1', $resolved['head']['link'][0]['href']);
    self::assertSame('article', $meta['og:type']);
    self::assertSame(self::PUBLISHED, $meta['article:published_time']);
    self::assertSame(self::MODIFIED, $meta['article:modified_time']);
    self::assertSame([
      'og:image:height',
      'article:published_time',
      'article:modified_time',
      'twitter:card',
    ], array_slice(array_keys($meta), -4));
    self::assertSame('override', $resolved['image']['source']);
    // Too small for the large card.
    self::assertSame('summary', $meta['twitter:card']);
    // The large card needs 600 x 157, as the dialog's link preview does. A
    // chosen image from 200 × 200 up is sent as a 1200 × 630 version, a
    // smaller one as it is.
    $cards = [];
    foreach ([[400, 400], [600, 315], [1200, 630], [1200, 150], [599, 630], [600, 157]] as [$width, $height]) {
      $image = $this->createImage("Card $width x $height", ['width' => $width, 'height' => $height]);
      $page = $this->createPage(['canvas_metatag' => Values::encode(['social' => ['image' => ['media' => $image->uuid()]]])]);
      $cards["$width x $height"] = self::meta($resolver->resolve($page)['head'])['twitter:card'];
    }
    self::assertSame([
      '400 x 400' => 'summary_large_image',
      '600 x 315' => 'summary_large_image',
      '1200 x 630' => 'summary_large_image',
      '1200 x 150' => 'summary',
      '599 x 630' => 'summary_large_image',
      '600 x 157' => 'summary_large_image',
    ], $cards);
    self::assertArrayNotHasKey('og:image:alt', $meta);
    $graph = self::graph($resolved['head']);
    self::assertSame('http://localhost/love#webpage', $graph['webpage']['@id']);
    self::assertSame('Article', $graph['primary']['@type']);
    self::assertSame('Ada Writer', $graph['primary']['author']['name']);
    self::assertSame(['@id' => 'http://localhost/love#primary'], $graph['webpage']['mainEntity']);

    // The canonical as a full address is emitted as stored. `false` and -1
    // emit nothing, also over a site default; 0 is a limit.
    $this->config('canvas_metatag.site')->set('values.robots', ['max_snippet' => 160, 'nofollow' => TRUE])->save();
    $resolved = $resolver->resolve($this->createPage(['canvas_metatag' => '{"canonical":"https://other.example.com/x","robots":{"nofollow":false,"max_snippet":-1}}']));
    self::assertSame('https://other.example.com/x', self::meta($resolved['head'])['og:url']);
    self::assertArrayNotHasKey('robots', self::meta($resolved['head']));
    self::assertSame('http://localhost/pricing', self::graph($resolved['head'])['webpage']['url']);
    $resolved = $resolver->resolve($this->createPage(['canvas_metatag' => '{"robots":{"max_snippet":0}}']));
    self::assertSame('nofollow, max-snippet:0', self::meta($resolved['head'])['robots']);
    $resolved = $resolver->resolve($this->createPage());
    self::assertSame('nofollow, max-snippet:160', self::meta($resolved['head'])['robots']);

    // The image chain: an override that is not usable (unpublished, or not a
    // public file) is skipped, then the page image, then the site default.
    $private = $this->createImage('Private', scheme: 'temporary');
    $unpublished = $this->createImage('Unpublished', values: ['status' => FALSE]);
    foreach ([$private, $unpublished] as $unusable) {
      $resolved = $resolver->resolve($this->createPage([
        'image' => $hero->id(),
        'canvas_metatag' => Values::encode(['social' => ['image' => ['media' => $unusable->uuid()]]]),
      ]));
      self::assertSame($this->imageOf($hero) + ['source' => 'entity'], $resolved['image']);
    }
    $resolved = $resolver->resolve($this->createPage(['image' => $private->id()]));
    self::assertSame($this->imageOf($default) + ['source' => 'site'], $resolved['image']);
    self::assertSame('The default', self::meta($resolved['head'])['og:image:alt']);
    $this->config('canvas_metatag.site')->set('identity.default_image', '')->set('identity.logo', $unpublished->uuid())->save();
    $resolved = $resolver->resolve($this->createPage(['description' => '', 'title' => '']));
    self::assertNull($resolved['image']);
    $meta = self::meta($resolved['head']);
    self::assertSame(['robots', 'og:type', 'og:site_name', 'og:locale', 'og:url', 'twitter:card'], array_keys($meta));
    self::assertSame('summary', $meta['twitter:card']);
    // An empty title falls back to the site name. An unusable logo is no logo.
    self::assertSame('Example', $resolved['head']['title']);
    $graph = self::graph($resolved['head']);
    self::assertArrayNotHasKey('logo', $graph);
    self::assertArrayNotHasKey('logo', $graph['identity']);
    self::assertArrayNotHasKey('primaryimage', $graph);

    // The front page is the base itself, whether the setting holds the
    // system path or its alias.
    $home = $this->createPage(['title' => 'Home', 'path' => ['alias' => '/home']]);
    foreach (['/home', '/page/' . $home->id()] as $front) {
      $this->config('system.site')->set('page.front', $front)->save();
      $home = Page::load($home->id());
      self::assertSame('http://localhost/', $resolver->url($home, new CacheableMetadata()), $front);
    }
    self::assertSame('http://localhost/#webpage', self::graph($resolver->resolve($home)['head'])['webpage']['@id']);

    // Alternates: one per published translation, and x-default.
    $page = $this->createPage(['path' => ['alias' => '/prices']]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE, 'path' => ['alias' => '/tarifs']]);
    $page->addTranslation('de', ['title' => 'Preise', 'status' => FALSE]);
    $page->save();
    $page = Page::load($page->id());
    $alternates = [
      ['rel' => 'alternate', 'hreflang' => 'en', 'href' => 'http://localhost/prices'],
      ['rel' => 'alternate', 'hreflang' => 'fr', 'href' => 'http://localhost/fr/tarifs'],
      ['rel' => 'alternate', 'hreflang' => 'x-default', 'href' => 'http://localhost/prices'],
    ];
    self::assertSame([
      ['rel' => 'canonical', 'href' => 'http://localhost/prices'],
      ...$alternates,
    ], $resolver->resolve($page)['head']['link']);
    $resolved = $resolver->resolve($page->getTranslation('fr'));
    self::assertSame([
      ['rel' => 'canonical', 'href' => 'http://localhost/fr/tarifs'],
      ...$alternates,
    ], $resolved['head']['link']);
    self::assertSame('fr', self::graph($resolved['head'])['webpage']['inLanguage']);
    // The translated front page keeps its language prefix.
    self::assertSame('http://localhost/fr', $resolver->url($home->addTranslation('fr', ['title' => 'Accueil']), new CacheableMetadata()));
    // It is still the front page where the site's nodes are judged.
    self::assertTrue($resolver->resolve($home->getTranslation('fr'))['schema']['front']);
    self::assertFalse($resolver->resolve($page->getTranslation('fr'))['schema']['front']);
    // One published translation is no alternate at all.
    $page->getTranslation('fr')->setUnpublished();
    $page->save();
    self::assertSame([[
      'rel' => 'canonical',
      'href' => 'http://localhost/prices',
    ],
    ], $resolver->resolve(Page::load($page->id()))['head']['link']);
  }

  /**
   * The front page per language: its canonical, hreflang and graph.
   *
   * Head-output "The front page is the public base only where it is the
   * front page", "Hreflang links list published translations", "Separate
   * front pages per language are alternates"; structured-data "The front
   * page is about the site".
   */
  public function testFrontPage(): void {
    $resolver = $this->resolver();
    $links = static fn (array $resolved): array => array_column(array_filter($resolved['head']['link'], static fn (array $link): bool => $link['rel'] === 'alternate'), 'href', 'hreflang');
    $about = static fn (array $resolved): ?array => self::graph($resolved['head'])['webpage']['about'] ?? NULL;
    $five = $this->createPage(['title' => 'Home', 'path' => []]);
    $five->addTranslation('fr', ['title' => 'Accueil', 'status' => TRUE])->save();
    PathAlias::create(['path' => '/page/' . $five->id(), 'alias' => '/home', 'langcode' => 'en'])->save();
    PathAlias::create(['path' => '/page/' . $five->id(), 'alias' => '/accueil', 'langcode' => 'fr'])->save();

    // Set by the system path: both translations, on their roots.
    $this->config('system.site')->set('page.front', '/page/' . $five->id())->save();
    $five = Page::load($five->id());
    self::assertSame('http://localhost/', $resolver->url($five, new CacheableMetadata()));
    self::assertSame('http://localhost/fr', $resolver->url($five->getTranslation('fr'), new CacheableMetadata()));
    self::assertSame(['@id' => 'http://localhost/#identity'], $about($resolver->resolve($five->getTranslation('fr'))));

    // Set by the English alias: the French root does not open it, so the
    // French canonical is its own address, never /fr.
    $this->config('system.site')->set('page.front', '/home')->save();
    $this->nextRequest();
    $five = Page::load($five->id());
    $english = $resolver->resolve($five);
    $french = $resolver->resolve($five->getTranslation('fr'));
    self::assertSame('http://localhost/', $english['head']['link'][0]['href']);
    self::assertSame('http://localhost/fr/accueil', $french['head']['link'][0]['href']);
    self::assertSame(['@id' => 'http://localhost/#identity'], $about($english));
    self::assertNull($about($french));
    $expected = ['en' => 'http://localhost/', 'fr' => 'http://localhost/fr/accueil', 'x-default' => 'http://localhost/'];
    self::assertSame($expected, $links($french));
    self::assertContains('route_match', $english['cacheability']->getCacheTags());

    // A page created in French and translated into English: x-default is
    // the site's default language.
    $tarifs = $this->createPage(['title' => 'Tarifs', 'langcode' => 'fr', 'path' => []]);
    $tarifs->addTranslation('en', ['title' => 'Prices', 'status' => TRUE])->save();
    self::assertSame('http://localhost/page/' . $tarifs->id(), $links($resolver->resolve(Page::load($tarifs->id())))['x-default']);

    // One alias, a page per language: the roots list each other.
    $nine = $this->createPage(['title' => 'Bienvenue', 'langcode' => 'fr', 'path' => []]);
    PathAlias::create(['path' => '/page/' . $nine->id(), 'alias' => '/home', 'langcode' => 'fr'])->save();
    $this->nextRequest();
    $cluster = ['en' => 'http://localhost/', 'fr' => 'http://localhost/fr', 'x-default' => 'http://localhost/'];
    $english = $resolver->resolve(Page::load($five->id()));
    self::assertSame($cluster, $links($english));
    self::assertSame($cluster, $links($resolver->resolve(Page::load($nine->id()))));
    self::assertContains('canvas_page:' . $nine->id(), $english['cacheability']->getCacheTags());
    // Page 5's French translation is no front page: the roots list each
    // other, never it, so it lists none either; no pair is one-sided.
    self::assertSame([], $links($resolver->resolve(Page::load($five->id())->getTranslation('fr'))));
    // Page 9 unpublished: one root, no alternates.
    Page::load($nine->id())->setUnpublished()->save();
    $this->nextRequest();
    self::assertSame([], $links($resolver->resolve(Page::load($five->id()))));

    // A page staged as the homepage is not the front page until published.
    $staged = $this->createPage(['title' => 'Next home', 'path' => ['alias' => '/next']]);
    StagedConfigUpdate::createFromClientSide([
      'id' => FrontPage::STAGED,
      'label' => 'Update the front page',
      'target' => 'system.site',
      'actions' => [['name' => 'simpleConfigUpdate', 'input' => ['page.front' => '/page/' . $staged->id()]]],
    ])->save();
    $resolved = $resolver->resolve(Page::load($staged->id()));
    self::assertSame('http://localhost/next', $resolved['head']['link'][0]['href']);
    self::assertNull($about($resolved));
    // Published, as Canvas publishes it: the setting takes the staged value.
    $this->config('system.site')->set('page.front', '/page/' . $staged->id())->save();
    $this->nextRequest();
    $resolved = $resolver->resolve(Page::load($staged->id()));
    self::assertSame('http://localhost/', $resolved['head']['link'][0]['href']);
    self::assertSame(['@id' => 'http://localhost/#identity'], $about($resolved));

    // A language-neutral page is the front page by its system path and by
    // its alias: it is served in the default language.
    $neutral = $this->createPage(['title' => 'Neutral home', 'langcode' => 'und', 'path' => []]);
    PathAlias::create(['path' => '/page/' . $neutral->id(), 'alias' => '/neutral', 'langcode' => 'und'])->save();
    foreach (['/page/' . $neutral->id(), '/neutral'] as $front) {
      $this->config('system.site')->set('page.front', $front)->save();
      $this->nextRequest();
      $resolved = $resolver->resolve(Page::load($neutral->id()));
      self::assertSame('http://localhost/', $resolved['head']['link'][0]['href'], $front);
      self::assertSame(['@id' => 'http://localhost/#identity'], $about($resolved), $front);
    }

    // Three front pages, one per language, the default language's
    // unpublished: the others list each other and name no x-default, so
    // that every member carries the same set.
    $start = [];
    foreach (['en', 'fr', 'de'] as $langcode) {
      $start[$langcode] = $this->createPage(['title' => "Start $langcode", 'langcode' => $langcode, 'path' => []]);
      PathAlias::create(['path' => '/page/' . $start[$langcode]->id(), 'alias' => '/start', 'langcode' => $langcode])->save();
    }
    $start['en']->setUnpublished()->save();
    $this->config('system.site')->set('page.front', '/start')->save();
    $this->nextRequest();
    $members = ['fr' => 'http://localhost/fr', 'de' => 'http://localhost/de'];
    self::assertSame($members, $links($resolver->resolve(Page::load($start['fr']->id()))));
    self::assertSame($members, $links($resolver->resolve(Page::load($start['de']->id()))));
  }

  /**
   * A vaguely named owned front page is titled and shared by the site.
   *
   * Head-output "A vaguely named front page is titled by the site", "A
   * vaguely named front page shares the site card".
   */
  public function testVagueFrontPage(): void {
    $resolver = $this->resolver();
    $this->config('system.site')->set('name', 'Humanify Studio')->save();
    $home = $this->createPage(['title' => 'Home', 'description' => '', 'path' => ['alias' => '/home']]);
    $home->addTranslation('fr', ['title' => 'Accueil', 'status' => TRUE])->save();
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    $words = static function (array $resolved): array {
      $meta = self::meta($resolved['head']);
      return [$resolved['head']['title'], $meta['og:title'] ?? ''];
    };
    $resolve = function () use ($resolver, $home): array {
      $this->nextRequest();
      return $resolver->resolve(Page::load($home->id()));
    };

    $resolved = $resolve();
    self::assertSame(['Humanify Studio', 'Humanify Studio'], $words($resolved));
    // Without an image of its own: the site card, named for the site.
    self::assertSame('site', $resolved['share']['card']['layout']);
    self::assertSame('Humanify Studio', self::meta($resolved['head'])['og:image:alt']);
    self::assertMatchesRegularExpression('#/canvas-metatag/share/en/canvas_page/\d+/[0-9a-f]{16}\.png$#', self::meta($resolved['head'])['og:image']);
    // "Accueil" is vague in French.
    self::assertSame('Humanify Studio', $resolver->resolve(Page::load($home->id())->getTranslation('fr'))['head']['title']);

    // Drupal's slogan ends the title, and is the card's line.
    $this->config('system.site')->set('slogan', 'Human expertise for AI-made work')->save();
    $resolved = $resolve();
    $both = 'Humanify Studio | Human expertise for AI-made work';
    self::assertSame([$both, $both], $words($resolved));
    self::assertSame('Human expertise for AI-made work', $resolved['share']['card']['line']);
    self::assertSame('Humanify Studio: Human expertise for AI-made work', self::meta($resolved['head'])['og:image:alt']);

    // A social title of its own is kept.
    $home = Page::load($home->id());
    $home->set('canvas_metatag', Values::encode(['social' => ['title' => ['text' => 'Studio for AI review']]]))->save();
    self::assertSame(['Humanify Studio | Human expertise for AI-made work', 'Studio for AI review'], $words($resolve()));

    // A search title of its own: links show it, never the vague name; one
    // that is only the site's name shares the site's title.
    $home = Page::load($home->id());
    $home->set('canvas_metatag', Values::encode(['title' => ['text' => 'Studio for AI review']]))->save();
    self::assertSame('Studio for AI review', $words($resolve())[1]);
    $home = Page::load($home->id());
    $home->set('canvas_metatag', Values::encode(['title' => ['text' => 'Humanify Studio']]))->save();
    self::assertSame('Humanify Studio | Human expertise for AI-made work', $words($resolve())[1]);

    // A real name is the page's own, with the site's ending.
    $home = Page::load($home->id());
    $home->set('canvas_metatag', NULL)->set('title', 'Industrial pumps for breweries')->save();
    $resolved = $resolve();
    self::assertSame(['Industrial pumps for breweries | Humanify Studio', 'Industrial pumps for breweries'], $words($resolved));
    self::assertSame('page', $resolved['share']['card']['layout']);

    // A page named Home that is not the front page keeps its name.
    $other = $this->createPage(['title' => 'Home', 'path' => ['alias' => '/other-home']]);
    self::assertSame('Home | Humanify Studio', $resolver->resolve($other)['head']['title']);

    // Named for Drupal's own site name while the identity has another: that
    // is the site's name too.
    $this->config('canvas_metatag.site')->set('identity.name', 'Humanify Studio')->save();
    $this->config('system.site')->set('name', 'Humanify')->save();
    Page::load($home->id())->set('title', 'Humanify')->save();
    self::assertSame('Humanify Studio | Human expertise for AI-made work', $resolve()['head']['title']);
    $this->config('canvas_metatag.site')->set('identity.name', '')->save();
    $this->config('system.site')->set('name', 'Humanify Studio')->save();

    // A node home page: linked to the Title fact, it is titled by the site;
    // a composed main part is the builder's.
    $template = $this->createTemplate(TRUE, ['title' => ['fact' => 'title']]);
    $node = Node::create(['type' => 'article', 'title' => 'Home', 'uid' => $this->author->id(), 'status' => TRUE]);
    $node->save();
    $this->config('system.site')->set('page.front', '/node/' . $node->id())->set('slogan', '')->save();
    $this->nextRequest();
    self::assertSame('Humanify Studio', $resolver->resolve(Node::load($node->id()))['head']['title']);
    $composed = ['title' => ['parts' => [['fact' => 'title'], ['text' => ' in Helsinki']]]];
    $template->setThirdPartySetting('canvas_metatag', 'values', $composed)->save();
    $this->nextRequest();
    self::assertSame('Home in Helsinki | Humanify Studio', $resolver->resolve(Node::load($node->id()))['head']['title']);
  }

  /**
   * The publisher in the head.
   *
   * The home page's description, the card's line, the slogan and the theme's
   * logo.
   *
   * Head-output "The front page falls back to the site's description";
   * structured-data "The identity's logo falls back to the theme's logo" and
   * "Drupal's slogan is the organization's slogan".
   */
  public function testPublisher(): void {
    $resolver = $this->resolver();
    $this->config('system.site')->set('name', 'Humanify Studio')->set('slogan', '')->save();
    $home = $this->createPage(['title' => 'Home', 'description' => '', 'path' => ['alias' => '/home']]);
    $about = $this->createPage(['title' => 'About', 'description' => '', 'path' => ['alias' => '/about']]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();
    $resolve = function (Page $page) use ($resolver): array {
      $this->nextRequest();
      return $resolver->resolve(Page::load($page->id()));
    };

    // Only a slogan: no description anywhere, and the slogan is the
    // publisher's on every page.
    $this->config('system.site')->set('slogan', 'Human expertise for AI-made work')->save();
    foreach ([$home, $about] as $page) {
      $head = $resolve($page)['head'];
      self::assertArrayNotHasKey('description', self::meta($head), (string) $page->label());
      self::assertSame('Human expertise for AI-made work', self::graph($head)['identity']['slogan']);
      self::assertArrayNotHasKey('description', self::graph($head)['identity']);
    }

    // The site's description: the home page's, cut as a derived one; the
    // About page's never.
    $description = 'Human expertise that amplifies what your AI agents can do: creative direction, editorial judgment and strategy.';
    $this->config('canvas_metatag.site')->set('identity.description', $description)->save();
    $this->config('system.site')->set('slogan', '')->save();
    $resolved = $resolve($home);
    $meta = self::meta($resolved['head']);
    self::assertSame([$description, $description], [$meta['description'], $meta['og:description']]);
    self::assertSame($description, self::graph($resolved['head'])['identity']['description']);
    self::assertArrayNotHasKey('description', self::meta($resolve($about)['head']));
    $facts = $resolver->facts(Page::load($home->id()), new CacheableMetadata());
    self::assertTrue($facts['description']['site']);
    // The home page named "Home" shares the site card, its line the
    // description's first clause.
    self::assertSame('Human expertise that amplifies what your AI agents can do', $resolved['share']['card']['line']);
    self::assertSame('Humanify Studio: Human expertise that amplifies what your AI agents can do', $meta['og:image:alt']);
    // A description of one sentence: the line would repeat the description
    // shared beside the card, so the card has none.
    $this->config('canvas_metatag.site')->set('identity.description', 'Human expertise that amplifies what your AI agents can do.')->save();
    self::assertSame('', $resolve($home)['share']['card']['line']);
    // A long description is cut like any derived one: its whole sentences
    // up to 160 characters.
    $first = 'Human expertise that amplifies what your AI agents can do, from creative direction and editorial judgment to strategy for every team.';
    $this->config('canvas_metatag.site')->set('identity.description', "$first We work with studios, publishers and product teams across Europe.")->save();
    self::assertSame($first, self::meta($resolve($home)['head'])['description']);
    $this->config('canvas_metatag.site')->set('identity.description', $description)->save();
    // The site's description is written in the default language: the
    // French front page is not described by it, nor is its card line.
    $home->addTranslation('fr', ['title' => 'Accueil', 'description' => '', 'status' => TRUE])->save();
    $this->nextRequest();
    $french = $resolver->resolve(Page::load($home->id())->getTranslation('fr'));
    self::assertArrayNotHasKey('description', self::meta($french['head']));
    self::assertSame('', $french['share']['card']['line']);
    self::assertArrayNotHasKey('site', $resolver->facts(Page::load($home->id())->getTranslation('fr'), new CacheableMetadata())['description']);
    // Drupal's slogan is read in the page's language.
    $this->config('system.site')->set('slogan', 'Human expertise for AI-made work')->save();
    $this->container->get('language_manager')->getLanguageConfigOverride('fr', 'system.site')->set('slogan', "L'expertise humaine pour le travail fait par l'IA")->save();
    // As the next request reads it.
    $this->container->get('config.factory')->clearStaticCache();
    $this->nextRequest();
    self::assertSame("L'expertise humaine pour le travail fait par l'IA", self::graph($resolver->resolve(Page::load($home->id())->getTranslation('fr'))['head'])['identity']['slogan']);
    self::assertSame('Human expertise for AI-made work', self::graph($resolve($home)['head'])['identity']['slogan']);
    $this->config('system.site')->set('slogan', '')->save();
    $this->container->get('language_manager')->getLanguageConfigOverride('fr', 'system.site')->delete();

    // A node front page: its text cut to sentences is no description of its
    // own, its summary is; another node keeps its text (design D7).
    $this->createField('field_body', 'text_with_summary', 'Body');
    $body = ['value' => '<p>The long story of the studio.</p>', 'summary' => ''];
    $front = Node::create(['type' => 'article', 'title' => 'Welcome', 'status' => 1, 'field_body' => $body]);
    $front->save();
    $news = Node::create(['type' => 'article', 'title' => 'News', 'status' => 1, 'field_body' => $body]);
    $news->save();
    $this->config('system.site')->set('page.front', '/node/' . $front->id())->save();
    $described = function (Node $node) use ($resolver): array {
      $this->nextRequest();
      $facts = $resolver->facts(Node::load($node->id()), new CacheableMetadata());
      return [$facts['description']['value'], $facts['description']['site'] ?? FALSE];
    };
    self::assertSame([$description, TRUE], $described($front));
    self::assertSame(['The long story of the studio.', FALSE], $described($news));
    $front->set('field_body', ['summary' => 'In short.'] + $body)->save();
    self::assertSame(['In short.', FALSE], $described($front));
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();

    // A description of its own wins.
    Page::load($home->id())->set('description', 'Our studio.')->save();
    self::assertSame('Our studio.', self::meta($resolve($home)['head'])['description']);

    // The logo: the theme's own, never core's.
    $public = sys_get_temp_dir() . '/canvas-metatag-public-' . bin2hex(random_bytes(4));
    mkdir($public);
    $this->setSetting('file_public_path', $public);
    $this->container->get('theme_installer')->install(['stark']);
    $this->config('system.theme')->set('default', 'stark')->save();
    $this->config('stark.settings')->set('logo.use_default', TRUE)->save();
    $graph = self::graph($resolve($about)['head']);
    self::assertArrayNotHasKey('logo', $graph);
    self::assertArrayNotHasKey('logo', $graph['identity']);
    imagepng(imagecreatetruecolor(240, 120), 'public://theme-logo.png');
    $this->config('stark.settings')->set('logo.use_default', FALSE)->set('logo.path', 'public://theme-logo.png')->save();
    $resolved = $resolve($about);
    $graph = self::graph($resolved['head']);
    self::assertSame(['@id' => 'http://localhost/#logo'], $graph['identity']['logo']);
    self::assertStringEndsWith('/theme-logo.png', $graph['logo']['url']);
    self::assertSame([240, 120], [$graph['logo']['width'], $graph['logo']['height']]);
    self::assertContains('config:stark.settings', $resolved['cacheability']->getCacheTags());
    // A person's image is never the theme's logo.
    $this->config('canvas_metatag.site')->set('identity.kind', 'person')->save();
    $graph = self::graph($resolve($about)['head']);
    self::assertArrayNotHasKey('logo', $graph);
    self::assertArrayNotHasKey('image', $graph['identity']);
    $this->config('canvas_metatag.site')->set('identity.kind', 'organization')->save();
    // Core's logo, and a path outside the theme and the public files (an
    // image in a module's folder), are refused.
    $this->config('stark.settings')->set('logo.path', 'core/misc/druplicon.png')->save();
    self::assertArrayNotHasKey('logo', self::graph($resolve($about)['head']));
    $elsewhere = $this->container->get('extension.list.module')->getPath('canvas_metatag') . '/tests/fixtures/share-cards/logo.png';
    self::assertFileExists($elsewhere);
    $this->config('stark.settings')->set('logo.path', $elsewhere)->save();
    self::assertArrayNotHasKey('logo', self::graph($resolve($about)['head']));
    // The identity's own logo comes first.
    $this->config('stark.settings')->set('logo.path', 'public://theme-logo.png')->save();
    $logo = $this->createImage('Logo');
    $this->config('canvas_metatag.site')->set('identity.logo', $logo->uuid())->save();
    self::assertStringNotContainsString('theme-logo', self::graph($resolve($about)['head'])['logo']['url']);
    $this->container->get('file_system')->deleteRecursive($public);
  }

  /**
   * Starts a new request: the front page is decided once per request.
   */
  private function nextRequest(): void {
    $stack = $this->container->get('request_stack');
    $request = Request::create('/');
    $request->setSession($stack->getCurrentRequest()->getSession());
    $stack->push($request);
  }

  /**
   * Overrides reach the output; the full cacheability; stored versus draft.
   */
  public function testCacheabilityAndDraft(): void {
    $resolver = $this->resolver();
    $logo = $this->createImage('Logo', ['width' => 512, 'height' => 512]);
    $hero = $this->createImage('Pricing hero');
    $this->config('canvas_metatag.site')->set('identity.logo', $logo->uuid())->save();
    $page = $this->createPage(['image' => $hero->id()]);
    $files = [
      $hero->get('field_media_image')->first()?->get('target_id')->getValue(),
      $logo->get('field_media_image')->first()?->get('target_id')->getValue(),
    ];

    $cacheability = $resolver->resolve($page)['cacheability'];
    $expected = [
      'canvas_page:' . $page->id(),
      // Never the page's chrome: nothing in the head comes from it.
      'config:canvas_headless.settings',
      'config:canvas_metatag.site',
      // URL language negotiation decides the addresses (front-page).
      'config:language.negotiation',
      'config:system.date',
      'config:system.site',
      'config:user.role.anonymous',
      'file:' . $files[0],
      'file:' . $files[1],
      'media:' . $hero->id(),
      'media:' . $logo->id(),
      'user:' . $this->author->id(),
    ];
    sort($expected);
    $tags = $cacheability->getCacheTags();
    sort($tags);
    self::assertSame($expected, $tags);
    // No user context: every access check runs for the anonymous account,
    // so both page caches stay effective. The interface language is what
    // the language module adds to every configuration object it may
    // translate, here the site settings.
    $contexts = $cacheability->getCacheContexts();
    sort($contexts);
    self::assertSame(['languages:language_content', 'languages:language_interface', 'url.site'], $contexts);
    self::assertSame(-1, $cacheability->getCacheMaxAge());

    // A template-rendered node depends on its template as well.
    $this->createTemplate(TRUE, ['title_end' => ['text' => 'Blog']]);
    $node = Node::create(['type' => 'article', 'title' => 'Hello', 'uid' => $this->author->id()]);
    $node->save();
    $resolved = $resolver->resolve($node);
    self::assertSame('Hello | Blog', $resolved['head']['title']);
    $tags = $resolved['cacheability']->getCacheTags();
    foreach ([
      'node:' . $node->id(),
      'config:canvas.content_template.node.article.full',
      'config:canvas_metatag.site',
      'config:canvas_headless.settings',
      'config:user.role.anonymous',
    ] as $tag) {
      self::assertContains($tag, $tags);
    }
    self::assertNotContains(AutoSaveManager::CACHE_TAG, $tags);
    self::assertSame([], array_filter($resolved['cacheability']->getCacheContexts(), static fn (string $context): bool => str_starts_with($context, 'user')));

    // A configuration override of the site settings (a staging site that
    // forces noindex in settings.php) reaches the output.
    $GLOBALS['config']['canvas_metatag.site']['values']['robots']['noindex'] = TRUE;
    $GLOBALS['config']['canvas_metatag.site']['values']['title_end'] = ['text' => 'Staging'];
    $this->container->get('config.factory')->clearStaticCache();
    $page = Page::load($page->id());
    $resolved = $resolver->resolve($this->createPage(['path' => ['alias' => '/other']]));
    self::assertSame('Pricing | Staging', $resolved['head']['title']);
    self::assertSame('noindex, max-image-preview:large', self::meta($resolved['head'])['robots']);
    unset($GLOBALS['config']['canvas_metatag.site']);
    $this->container->get('config.factory')->clearStaticCache();

    // A stored page and its draft share id, langcode and revision id; they
    // are two results in one request.
    $draft = clone $page;
    $draft->set('title', 'Draft title')->set('canvas_metatag', '{"title":{"text":"Draft words"}}');
    $this->container->get(AutoSaveManager::class)->saveEntity($draft);
    $draft = $this->container->get(AutoSaveManager::class)->getAutoSaveEntityForPreview($page)->entity;
    self::assertInstanceOf(Page::class, $draft);
    self::assertSame([$page->id(), $page->getRevisionId()], [$draft->id(), $draft->getRevisionId()]);
    $stored = $resolver->resolve($page);
    $drafted = $resolver->resolve($draft);
    self::assertSame('Pricing | Example', $stored['head']['title']);
    self::assertSame('Draft words | Example', $drafted['head']['title']);
    self::assertSame($stored, $resolver->resolve($page));
    self::assertSame($drafted, $resolver->resolve($draft));

    // The draft flag is part of what is kept.
    $template = ContentTemplate::load('node.article.full');
    self::assertInstanceOf(ContentTemplate::class, $template);
    $template_draft = clone $template;
    $template_draft->setThirdPartySetting('canvas_metatag', 'values', ['title_end' => ['text' => 'Draft ending']]);
    $this->container->get(AutoSaveManager::class)->saveEntity($template_draft);
    $node = Node::load($node->id());
    self::assertSame('Hello | Blog', $resolver->resolve($node)['head']['title']);
    $drafted = $resolver->resolve($node, TRUE);
    self::assertSame('Hello | Draft ending', $drafted['head']['title']);
    self::assertContains(AutoSaveManager::CACHE_TAG, $drafted['cacheability']->getCacheTags());
    self::assertSame('Hello | Blog', $resolver->resolve($node)['head']['title']);
  }

  /**
   * The public base is the first configured headless frontend.
   */
  public function testFrontendBase(): void {
    $modules = ['serialization', 'consumers', 'simple_oauth', 'custom_elements', 'canvas_headless'];
    if (array_diff($modules, array_keys($this->container->get('extension.list.module')->getList()))) {
      self::markTestSkipped('canvas_headless or one of its dependencies is not in the codebase.');
    }
    $page = $this->createPage(['canvas_metatag' => '{"canonical":"/plans"}']);
    $home = $this->createPage(['title' => 'Home', 'path' => ['alias' => '/home']]);
    $this->config('system.site')->set('page.front', '/page/' . $home->id())->save();

    // Without the module: the request's host.
    $cacheability = new CacheableMetadata();
    self::assertSame(['url' => 'http://localhost', 'source' => 'request'], $this->resolver()->origin($cacheability));
    self::assertSame(['config:canvas_headless.settings'], $cacheability->getCacheTags());
    self::assertSame(['url.site'], $cacheability->getCacheContexts());

    $this->enableModules($modules);
    // Installed, no frontend yet: still the request's host.
    self::assertSame('request', $this->resolver()->origin(new CacheableMetadata())['source']);
    // A value that is not an unambiguous base URL is not a frontend.
    $GLOBALS['config']['canvas_headless.settings']['frontends'] = [
      ['url' => 'https://user@www.example.com', 'components' => []],
    ];
    $this->container->get('config.factory')->clearStaticCache();
    self::assertSame('request', $this->resolver()->origin(new CacheableMetadata())['source']);
    unset($GLOBALS['config']['canvas_headless.settings']);
    $this->config('canvas_headless.settings')
      ->set('assertion_expiration', 60)
      ->set('frontends', [
        ['url' => 'https://www.example.com/shop', 'components' => []],
        ['url' => 'https://second.example.com', 'components' => []],
      ])
      ->save();

    $cacheability = new CacheableMetadata();
    self::assertSame([
      'url' => 'https://www.example.com/shop',
      'source' => 'frontend',
    ], $this->resolver()->origin($cacheability));
    self::assertSame(['config:canvas_headless.settings'], $cacheability->getCacheTags());
    self::assertSame([], $cacheability->getCacheContexts());
    // A link field pointing at a page of the site gives its frontend address.
    $this->createArticleFields();
    $node = Node::create([
      'type' => 'article',
      'title' => 'Linked',
      'status' => 1,
      'field_more' => ['uri' => 'entity:canvas_page/' . $page->id()],
    ]);
    $node->save();
    self::assertSame([
      'ok',
      'https://www.example.com/shop/pricing',
    ], $this->resolver()->link($this->linkTo('More', 'address')['source'], $node, 'address', new CacheableMetadata()));
    // The canonical, og:url and every @id are on the frontend.
    $resolved = $this->resolver()->resolve(Page::load($page->id()));
    self::assertSame('https://www.example.com/shop/plans', $resolved['head']['link'][0]['href']);
    self::assertSame('https://www.example.com/shop/plans', self::meta($resolved['head'])['og:url']);
    $graph = self::graph($resolved['head']);
    self::assertSame('https://www.example.com/shop/pricing#webpage', $graph['webpage']['@id']);
    self::assertSame('https://www.example.com/shop/#website', $graph['website']['@id']);
    self::assertSame('https://www.example.com/shop/', $graph['identity']['url']);
    self::assertSame('https://www.example.com/shop/', $this->resolver()->url(Page::load($home->id()), new CacheableMetadata()));

    // The frontend is where the editor previews. Where visitors go may be
    // another address, set per environment; it wins.
    $this->setSetting('canvas_metatag_public_base', 'https://www.example.org/');
    $cacheability = new CacheableMetadata();
    self::assertSame([
      'url' => 'https://www.example.org',
      'source' => 'settings',
    ], $this->resolver()->origin($cacheability));
    // A fresh object: results are kept per entity object for the request.
    $resolved = $this->resolver()->resolve($this->container->get('entity_type.manager')->getStorage(Page::ENTITY_TYPE_ID)->loadUnchanged($page->id()));
    self::assertSame('https://www.example.org/plans', $resolved['head']['link'][0]['href']);
    self::assertSame('https://www.example.org/plans', self::meta($resolved['head'])['og:url']);
    self::assertSame('https://www.example.org/pricing#webpage', self::graph($resolved['head'])['webpage']['@id']);
    // A value that is not a base URL is ignored.
    foreach ([
      '/relative',
      'ftp://www.example.org',
      'https://www.example.org/?a=b',
      'https://user@www.example.org',
    ] as $bad) {
      $this->setSetting('canvas_metatag_public_base', $bad);
      self::assertSame('frontend', $this->resolver()->origin(new CacheableMetadata())['source'], $bad);
    }
  }

  /**
   * A product's image: the one shared, else the page's, never the site's.
   *
   * The site currency is the default currency of its price.
   */
  public function testProductImage(): void {
    $hero = $this->createImage('Hero');
    $shared = $this->createImage('Shared');
    $default = $this->createImage('Default');
    $this->config('canvas_metatag.site')->set('identity.default_image', $default->uuid())->set('identity.share_fallback', 'image')->set('currency', 'EUR')->save();
    $product = ['schema' => ['type' => 'Product', 'props' => ['offers_price' => ['text' => '89']]]];
    $image = function (array $values, array $page = []) use ($product): ?string {
      $graph = self::graph($this->resolver()->resolve($this->createPage($page + [
        'canvas_metatag' => Values::encode(array_replace_recursive($product, $values)),
        'path' => ['alias' => '/lamp-' . $this->randomMachineName()],
      ]))['head']);
      // The page's own image is referenced by its @id.
      $own = $graph['primary']['image'] ?? [];
      return $own['url'] ?? (isset($own['@id']) ? $graph['primaryimage']['url'] : NULL);
    };

    self::assertSame($this->imageOf($hero)['url'], $image([], ['image' => $hero->id()]));
    self::assertSame($this->imageOf($shared)['url'], $image(['social' => ['image' => ['media' => $shared->uuid()]]], ['image' => $hero->id()]));
    // The site's default image is for sharing, never the product's.
    self::assertNull($image([]));
    // Set on the product, its own.
    self::assertSame($this->imageOf($hero)['url'], $image([
      'schema' => ['props' => ['image' => ['media' => $hero->uuid()]]],
      'social' => ['image' => ['media' => $shared->uuid()]],
    ]));

    $offer = self::graph($this->resolver()->resolve($this->createPage([
      'canvas_metatag' => Values::encode($product),
      'path' => ['alias' => '/lamp'],
    ]))['head'])['primary']['offers'];
    self::assertSame('EUR', $offer['priceCurrency']);
  }

  /**
   * Every page's breadcrumb trail, whatever renders on it.
   *
   * Structured-data "Every page describes its place in the site";
   * headless-head "The content API carries the page's breadcrumb trail".
   */
  public function testBreadcrumb(): void {
    $this->setSetting('canvas_metatag_public_base', 'https://www.example.org');
    $shop = $this->createPage(['title' => 'Shop', 'path' => ['alias' => '/shop']]);
    $lamps = $this->createPage(['title' => 'Lamps', 'path' => ['alias' => '/shop/lamps']]);
    $oak = $this->createPage(['title' => 'Oak desk lamp', 'path' => ['alias' => '/shop/lamps/oak']]);
    // A new page object each time: resolve() keeps its result per object.
    $load = function () use ($oak): Page {
      $this->container->get('entity_type.manager')->getStorage(Page::ENTITY_TYPE_ID)->resetCache();
      return Page::load($oak->id());
    };

    // No breadcrumb component anywhere: the page's place in the site, built
    // by Drupal's own breadcrumb, on the public base. It follows the
    // aliases, and leaves out the page itself.
    $path = $this->container->get('router.request_context')->getPathInfo();
    $result = $this->resolver()->resolve($load());
    $nodes = self::graph($result['head']);
    self::assertSame([
      '@type' => 'BreadcrumbList',
      '@id' => 'https://www.example.org/shop/lamps/oak#breadcrumb',
      'itemListElement' => [
        ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => 'https://www.example.org/'],
        ['@type' => 'ListItem', 'position' => 2, 'name' => 'Shop', 'item' => 'https://www.example.org/shop'],
        ['@type' => 'ListItem', 'position' => 3, 'name' => 'Lamps', 'item' => 'https://www.example.org/shop/lamps'],
      ],
    ], $nodes['breadcrumb']);
    self::assertSame(['@id' => 'https://www.example.org/shop/lamps/oak#breadcrumb'], $nodes['webpage']['breadcrumb']);
    // The same crumbs for a frontend to draw, the last one's address null
    // when it has none.
    self::assertSame([
      ['name' => 'Home', 'url' => 'https://www.example.org/'],
      ['name' => 'Shop', 'url' => 'https://www.example.org/shop'],
      ['name' => 'Lamps', 'url' => 'https://www.example.org/shop/lamps'],
    ], $result['breadcrumb']);
    // It starts at the home page, which a result's address says with its
    // host.
    self::assertTrue($result['schema']['trail_home']);
    // The head is rebuilt when a page of the trail changes, and never varies
    // by user or by path.
    $tags = $result['cacheability']->getCacheTags();
    self::assertContains('canvas_page:' . $shop->id(), $tags);
    self::assertContains('canvas_page:' . $lamps->id(), $tags);
    // Every parent is in the trail: no page's save but theirs rebuilds it.
    self::assertNotContains('canvas_page_list', $tags);
    self::assertSame(Cache::PERMANENT, $result['cacheability']->getCacheMaxAge());
    self::assertSame([], array_filter($result['cacheability']->getCacheContexts(), static fn (string $context): bool => str_starts_with($context, 'user') || str_starts_with($context, 'url.path')));
    self::assertSame([], $result['schema']['skipped_parts']);
    // The request's own path is left as it was.
    self::assertSame($path, $this->container->get('router.request_context')->getPathInfo());
    // The dialog's draft save is a PUT: the trail is the one a visitor's
    // request gets, and the request's method is left as it was.
    $this->container->get('router.request_context')->setMethod('PUT');
    self::assertSame(['Home', 'Shop', 'Lamps'], array_column($this->resolver()->resolve($load())['breadcrumb'], 'name'));
    self::assertSame('PUT', $this->container->get('router.request_context')->getMethod());
    $this->container->get('router.request_context')->setMethod('GET');

    // A draft's trail follows the alias it will be published with, as the
    // dialog's address line does.
    $brass = $this->createPage(['title' => 'Brass lamp', 'status' => FALSE, 'path' => ['alias' => '']]);
    $brass->set('path', ['alias' => '/shop/lamps/brass']);
    self::assertSame(['Home', 'Shop', 'Lamps'], array_column(self::graph($this->resolver()->resolve($brass, TRUE)['head'])['breadcrumb']['itemListElement'], 'name'));
    // Also when the stored alias is in other letters: aliases are stored
    // decoded, addresses encoded.
    $valo = $this->createPage(['title' => 'Valo', 'path' => ['alias' => '/kauppa/lämpö']]);
    $valo->set('path', ['alias' => '/shop/lamps/valo']);
    self::assertSame(['Home', 'Shop', 'Lamps'], array_column(self::graph($this->resolver()->resolve($valo, TRUE)['head'])['breadcrumb']['itemListElement'] ?? [], 'name'));

    // A top-level page's trail is "Home" alone: it says nothing, so there is
    // none, and no crumbs for a frontend.
    $this->container->get('entity_type.manager')->getStorage(Page::ENTITY_TYPE_ID)->resetCache();
    $top = $this->resolver()->resolve(Page::load($shop->id()));
    self::assertArrayNotHasKey('breadcrumb', self::graph($top['head']));
    self::assertArrayNotHasKey('breadcrumb', self::graph($top['head'])['webpage']);
    self::assertSame([], $top['breadcrumb']);
    // A path whose parents are no pages: a page without an alias (`/page`
    // has no route) and one under a prefix no page has. No page's save but
    // its own rebuilds their heads.
    foreach (['', '/complex/products/oak-desk-lamp'] as $alias) {
      $loose = $this->resolver()->resolve($this->createPage(['title' => 'Loose', 'path' => ['alias' => $alias]]));
      self::assertSame([], $loose['breadcrumb']);
      $tags = $loose['cacheability']->getCacheTags();
      self::assertSame([], array_intersect(['canvas_page_list', 'node_list'], $tags));
      $checksum = $this->container->get('cache_tags.invalidator.checksum')->getCurrentChecksum($tags);
      $this->createPage(['title' => 'Elsewhere', 'path' => ['alias' => '']]);
      self::assertTrue($this->container->get('cache_tags.invalidator.checksum')->isValid($checksum, $tags));
    }

    // The trail an anonymous visitor gets, whoever asks: an editor who may
    // see the unpublished "Lamps" does not get it in the trail.
    $lamps->setUnpublished()->save();
    $this->forgetAccess();
    $this->setUpCurrentUser([], [Page::EDIT_PERMISSION, 'access content']);
    $result = $this->resolver()->resolve($load());
    self::assertSame(['Home', 'Shop'], array_column(self::graph($result['head'])['breadcrumb']['itemListElement'], 'name'));
    self::assertSame([], array_filter($result['cacheability']->getCacheContexts(), static fn (string $context): bool => str_starts_with($context, 'user')));
    // Access hid a parent without saying which: its address names it, so
    // publishing it rebuilds the head, which then names it. No other page's
    // save does.
    $tags = $result['cacheability']->getCacheTags();
    self::assertContains('canvas_page:' . $lamps->id(), $tags);
    self::assertSame([], array_intersect(['canvas_page_list', 'node_list'], $tags));
    $checksums = $this->container->get('cache_tags.invalidator.checksum');
    $checksum = $checksums->getCurrentChecksum($tags);
    $lamps->setPublished()->save();
    self::assertFalse($checksums->isValid($checksum, $tags));
    $this->forgetAccess();
    self::assertSame(['Home', 'Shop', 'Lamps'], array_column(self::graph($this->resolver()->resolve($load())['head'])['breadcrumb']['itemListElement'], 'name'));

    // A translation's trail is in its language, from a request in another:
    // its aliases, its titles, its "Home" and its addresses.
    $this->setSetting('locale_custom_strings_fr', ['' => ['Home' => 'Accueil']]);
    $translations = [
      [$shop, 'Boutique', '/boutique'],
      [$lamps, 'Lampes', '/boutique/lampes'],
      [$oak, 'Lampe de bureau', '/boutique/lampes/chene'],
    ];
    foreach ($translations as [$page, $title, $alias]) {
      $page->addTranslation('fr', ['title' => $title, 'status' => TRUE, 'path' => ['alias' => $alias]])->save();
    }
    $french = $load()->getTranslation('fr');
    self::assertSame('en', $this->container->get('language_manager')->getCurrentLanguage()->getId());
    // The session is asked before the address, which works only on a
    // request that has one.
    $this->config('language.types')
      ->set('negotiation.language_interface.enabled', ['language-session' => -10, 'language-url' => -8])
      ->save();
    self::assertTrue($this->container->get('request_stack')->getCurrentRequest()->hasSession());
    $resolved = $this->resolver()->resolve($french);
    $crumbs = self::graph($resolved['head'])['breadcrumb']['itemListElement'];
    // Every parent is there: the language's prefix is no missing parent.
    self::assertNotContains('canvas_page_list', $resolved['cacheability']->getCacheTags());
    self::assertSame([
      ['Accueil', 'https://www.example.org/fr'],
      ['Boutique', 'https://www.example.org/fr/boutique'],
      ['Lampes', 'https://www.example.org/fr/boutique/lampes'],
    ], array_map(static fn (array $crumb): array => [$crumb['name'], $crumb['item']], $crumbs));
    // The request's languages are left as they were.
    self::assertSame('en', $this->container->get('language_manager')->getCurrentLanguage()->getId());
    self::assertSame('en', $this->container->get('language_manager')->getCurrentLanguage(LanguageInterface::TYPE_CONTENT)->getId());
    self::assertSame('Home', (string) $this->container->get('string_translation')->translate('Home'));

    // The language picked by the domain: the French address is on its own
    // host, which is not the request's.
    $this->config('language.types')
      ->set('negotiation.language_interface.enabled', ['language-url' => -8])
      ->save();
    $this->config('language.negotiation')
      ->set('url.source', 'domain')
      ->set('url.domains', ['en' => 'localhost', 'fr' => 'fr.example.com', 'de' => 'de.example.com'])
      ->save();
    self::assertSame(['Accueil', 'Boutique', 'Lampes'], array_column(self::graph($this->resolver()->resolve($load()->getTranslation('fr'))['head'])['breadcrumb']['itemListElement'] ?? [], 'name'));
    self::assertSame('en', $this->container->get('language_manager')->getCurrentLanguage()->getId());

    // The front page has no trail.
    $this->config('system.site')->set('page.front', '/page/' . $oak->id())->save();
    $result = $this->resolver()->resolve($load());
    self::assertArrayNotHasKey('breadcrumb', self::graph($result['head']));
    self::assertSame([], $result['breadcrumb']);
  }

  /**
   * The trail does not depend on a breadcrumb being placed.
   *
   * A node shown through a template that places none gets it; a page that
   * places one gets the same one trail.
   */
  public function testBreadcrumbWithoutComponent(): void {
    $this->createPage(['title' => 'Shop', 'path' => ['alias' => '/shop']]);
    $this->createPage(['title' => 'Lamps', 'path' => ['alias' => '/shop/lamps']]);
    $page = $this->createPage([
      'title' => 'Oak desk lamp',
      'path' => ['alias' => '/shop/lamps/oak'],
      'components' => [self::breadcrumb()],
    ]);
    $graph = self::graph($this->resolver()->resolve($page)['head']);
    self::assertSame(['Home', 'Shop', 'Lamps'], array_column($graph['breadcrumb']['itemListElement'] ?? [], 'name'));
    self::assertCount(1, array_filter($graph, static fn (array $node): bool => ($node['@type'] ?? '') === 'BreadcrumbList'));
    ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [self::placed('aaaaaaaa-0000-4000-8000-0000000000d1', 'sdc.canvas_test_sdc.props-no-slots', ['heading' => 'Review'])],
      'status' => TRUE,
    ])->save();
    $node = Node::create([
      'type' => 'article',
      'title' => 'A review',
      'status' => TRUE,
      'path' => ['alias' => '/shop/lamps/review'],
    ]);
    $node->save();
    $result = $this->resolver()->resolve($node);
    self::assertSame(['Home', 'Shop', 'Lamps'], array_column(self::graph($result['head'])['breadcrumb']['itemListElement'] ?? [], 'name'));
    self::assertSame([], $result['schema']['skipped_parts']);
  }

  /**
   * How the crumbs a breadcrumb builder gives become the trail.
   */
  public function testCrumbs(): void {
    $this->setSetting('canvas_metatag_public_base', 'https://www.example.org');
    $page = $this->createPage(['title' => 'Oak desk lamp', 'path' => ['alias' => '/shop/oak']]);
    // A contributed builder: a crumb without a link, a nameless one, one on
    // another site, and the page itself without a link.
    $built = (new Breadcrumb())->setLinks([
      Link::createFromRoute('Home', '<front>'),
      Link::createFromRoute('Catalog', '<nolink>'),
      Link::createFromRoute('', '<front>'),
      Link::fromTextAndUrl('Partner', Url::fromUri('https://partner.example.com/lamps')),
      Link::createFromRoute('Oak desk lamp', '<none>'),
    ]);
    $builder = $this->createMock(ChainBreadcrumbBuilderInterface::class);
    $builder->method('build')->willReturn($built);
    $this->container->set('breadcrumb', $builder);
    $this->container->set(Resolver::class, NULL);
    $result = $this->container->get(Resolver::class)->resolve(Page::load($page->id()));
    self::assertSame([
      ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => 'https://www.example.org/'],
      ['@type' => 'ListItem', 'position' => 2, 'name' => 'Partner', 'item' => 'https://partner.example.com/lamps'],
      ['@type' => 'ListItem', 'position' => 3, 'name' => 'Oak desk lamp'],
    ], self::graph($result['head'])['breadcrumb']['itemListElement']);
    // For a frontend, the same crumbs: a crumb on another site keeps its own
    // address, and the last crumb's is null.
    self::assertSame([
      ['name' => 'Home', 'url' => 'https://www.example.org/'],
      ['name' => 'Partner', 'url' => 'https://partner.example.com/lamps'],
      ['name' => 'Oak desk lamp', 'url' => NULL],
    ], $result['breadcrumb']);
    self::assertTrue($result['schema']['trail_home']);
    // A trail that does not start at the home page says so.
    $builder = $this->createMock(ChainBreadcrumbBuilderInterface::class);
    $builder->method('build')->willReturn((new Breadcrumb())->setLinks([
      Link::fromTextAndUrl('Partner', Url::fromUri('https://partner.example.com/lamps')),
      Link::createFromRoute('Oak desk lamp', '<none>'),
    ]));
    $this->container->set('breadcrumb', $builder);
    $this->container->set(Resolver::class, NULL);
    $result = $this->container->get(Resolver::class)->resolve(Page::load($page->id()));
    self::assertSame(['Partner', 'Oak desk lamp'], array_column(self::graph($result['head'])['breadcrumb']['itemListElement'], 'name'));
    self::assertFalse($result['schema']['trail_home']);

    // A trail that expires would make every page's head expire: it is left
    // out, as a component value is, and reported with no component to name.
    $builder = $this->createMock(ChainBreadcrumbBuilderInterface::class);
    $builder->method('build')->willReturn((new Breadcrumb())->setLinks([
      Link::createFromRoute('Home', '<front>'),
      Link::createFromRoute('Shop', '<front>'),
    ])->mergeCacheMaxAge(60));
    $this->container->set('breadcrumb', $builder);
    $this->container->set(Resolver::class, NULL);
    $result = $this->container->get(Resolver::class)->resolve(Page::load($page->id()));
    self::assertArrayNotHasKey('breadcrumb', self::graph($result['head']));
    self::assertSame([], $result['breadcrumb']);
    self::assertSame(Cache::PERMANENT, $result['cacheability']->getCacheMaxAge());
    self::assertSame([
      ['uuid' => '', 'component' => 'breadcrumb', 'label' => '', 'reason' => 'cacheability'],
    ], $result['schema']['skipped_parts']);
  }

  /**
   * Components that cannot be read cost the head nothing but their values.
   */
  public function testUnreadableComponents(): void {
    // A template whose slot is keyed by a field that is not a component tree:
    // Canvas cannot build the article's tree, and fails its page the same
    // way. Canvas refuses to save one, so it is stored straight into the
    // active configuration.
    $template = ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [self::placed(self::SLOTTED, 'sdc.canvas_test_sdc.props-slots', ['heading' => 'Article'])],
      'exposed_slots' => [
        'title' => ['component_uuid' => self::SLOTTED, 'slot_name' => 'the_body', 'label' => 'Content'],
      ],
      'status' => TRUE,
    ]);
    $name = $template->getConfigDependencyName();
    $this->container->get('config.storage')->write($name, $template->toArray());
    $this->container->get('config.factory')->reset($name);
    $this->container->get('entity_type.manager')->getStorage('content_template')->resetCache();
    self::assertNotNull(ContentTemplate::load($template->id()));
    $this->createPage(['title' => 'Shop', 'path' => ['alias' => '/shop']]);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello',
      'status' => TRUE,
      'path' => ['alias' => '/shop/hello'],
    ]);
    $node->save();
    $result = $this->resolver()->resolve($node);
    self::assertSame('Hello | Example', $result['head']['title']);
    self::assertSame('Hello', self::graph($result['head'])['webpage']['name']);
    self::assertSame([['uuid' => '', 'component' => '', 'label' => '', 'reason' => 'error']], $result['schema']['skipped_parts']);
    // The trail never depended on the components: it is kept.
    self::assertSame(['Home', 'Shop'], array_column(self::graph($result['head'])['breadcrumb']['itemListElement'] ?? [], 'name'));

    // One instance on a version that is gone: it is reported, what is
    // inside it is left out with it, and the rest of the head ships with its
    // trail.
    $broken = 'aaaaaaaa-0000-4000-8000-00000000000b';
    $page = $this->createPage([
      'title' => 'Lamps',
      'path' => ['alias' => '/shop/lamps'],
      'description' => 'Lamps for every desk.',
      'components' => [
        self::placed($broken, 'sdc.canvas_test_sdc.props-slots', ['heading' => 'Lamps']),
        self::placed('aaaaaaaa-0000-4000-8000-00000000000c', 'sdc.canvas_test_sdc.props-no-slots', ['heading' => 'Inside'], $broken, 'the_body'),
      ],
    ]);
    $this->storeInstance($page, $broken, ['component_version' => 'deadbeefdeadbeef']);
    $result = $this->resolver()->resolve(Page::load($page->id()));
    self::assertSame('Lamps | Example', $result['head']['title']);
    self::assertSame('Lamps for every desk.', self::meta($result['head'])['description']);
    self::assertSame(['Home', 'Shop'], array_column(self::graph($result['head'])['breadcrumb']['itemListElement'], 'name'));
    self::assertSame([
      [
        'uuid' => $broken,
        'component' => 'sdc.canvas_test_sdc.props-slots',
        'label' => (string) Component::load('sdc.canvas_test_sdc.props-slots')->label(),
        'owner' => 'page',
        'reason' => 'error',
      ],
    ], $result['schema']['skipped_parts']);
  }

  /**
   * A trail that cannot be built costs the trail only.
   */
  public function testBrokenTrail(): void {
    $this->createPage(['title' => 'Shop', 'path' => ['alias' => '/shop']]);
    $page = $this->createPage([
      'title' => 'Lamps',
      'path' => ['alias' => '/shop/lamps'],
      'components' => [self::placed('aaaaaaaa-0000-4000-8000-0000000000d2', 'sdc.canvas_test_sdc.props-no-slots', ['heading' => 'Lamps'])],
    ]);
    // A builder that fails, as a contributed one may.
    $builder = $this->createMock(ChainBreadcrumbBuilderInterface::class);
    $builder->method('build')->willThrowException(new \RuntimeException('No trail.'));
    $this->container->set('breadcrumb', $builder);
    $this->container->set(Resolver::class, NULL);
    $log = new class() extends AbstractLogger {

      /**
       * Every record, as "channel: message".
       *
       * @var list<string>
       */
      public array $records = [];

      /**
       * {@inheritdoc}
       */
      public function log($level, string|\Stringable $message, array $context = []): void {
        $this->records[] = $context['channel'] . ': ' . strtr((string) $message, array_filter($context, is_scalar(...)));
      }

    };
    $this->container->get('logger.factory')->addLogger($log);
    $result = $this->container->get(Resolver::class)->resolve(Page::load($page->id()));
    self::assertContains('canvas_metatag: The breadcrumb trail of canvas_page ' . $page->id() . ' could not be read: No trail.', $log->records);
    self::assertSame('Lamps | Example', $result['head']['title']);
    self::assertArrayNotHasKey('breadcrumb', self::graph($result['head']));
    self::assertSame([], $result['breadcrumb']);
    // The components were read: only the trail is reported, with no
    // component to name, and logged.
    self::assertSame([
      ['uuid' => '', 'component' => 'breadcrumb', 'label' => '', 'reason' => 'error'],
    ], $result['schema']['skipped_parts']);
  }

  /**
   * The social image chain, and what the head sends of it.
   *
   * Head-output "The social image follows a chain" and "The card hint
   * follows the image size"; share-images "A page without an image shares a
   * card made from its title" and "Without the tools, sharing degrades to
   * the original files".
   */
  public function testShareChain(): void {
    $resolver = $this->resolver();
    $keys = ['og:image', 'og:image:type', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card'];
    $rows = static fn (array $head): array => array_intersect_key(self::meta($head), array_flip($keys));
    $card = '#^http://localhost/canvas-metatag/share/en/canvas_page/%d/[0-9a-f]{16}\.png$#';
    $photo = '#^http://localhost/canvas-metatag/share/en/canvas_page/%d/[0-9a-f]{16}\.jpg$#';
    // The site's image has one address of the site's.
    $site = '#^http://localhost/canvas-metatag/share/site/[0-9a-f]{16}\.jpg$#';

    // A fresh install: a card made from the title, and no image of the page
    // in the structured data.
    $page = $this->createPage(['description' => '']);
    $head = $resolver->resolve($page)['head'];
    $sent = $rows($head);
    self::assertMatchesRegularExpression(sprintf($card, $page->id()), $sent['og:image']);
    self::assertSame(['image/png', '1200', '630', 'Pricing, Example', 'summary_large_image'], array_values(array_slice($sent, 1)));
    self::assertArrayNotHasKey('primaryimage', self::graph($head));
    self::assertNull($resolver->resolve($page)['image']);
    // Building the head drew nothing.
    self::assertSame([], ShareRendererSpy::$drawn);

    // Emoji in a title: the head keeps them; the card is given the same
    // title, and leaves out at drawing only what its fonts can't draw.
    $title = 'Launch week 🚀 five new things for editors ✨';
    $resolved = $resolver->resolve($this->createPage(['title' => $title, 'path' => ['alias' => '/launch']]));
    $meta = self::meta($resolved['head']);
    self::assertStringContainsString('🚀', $meta['og:title']);
    self::assertStringStartsWith($title, $meta['og:title']);
    self::assertSame($meta['og:title'], $resolved['share']['card']['title']);
    self::assertMatchesRegularExpression('#\.png$#', $meta['og:image']);

    // A job posting's small company logo is passed over: the card.
    $logo = $this->createImage('Company logo', ['width' => 400, 'height' => 400]);
    $job = $this->createPage([
      'title' => 'Conductor wanted',
      'image' => $logo->id(),
      'path' => ['alias' => '/conductor'],
      'canvas_metatag' => Values::encode(['schema' => ['type' => 'JobPosting']]),
    ]);
    $resolved = $resolver->resolve($job);
    self::assertMatchesRegularExpression(sprintf($card, $job->id()), self::meta($resolved['head'])['og:image']);
    // The structured data still names it, as the original file.
    self::assertSame($this->imageOf($logo)['url'], self::graph($resolved['head'])['primaryimage']['contentUrl']);

    // An image over 24 megapixels is never decoded (share-images "A huge
    // image"): found, it is passed over and the page shares its card; chosen,
    // the chain goes on to the page's own image, else the card.
    $huge = $this->createImage('Huge', ['width' => 9000, 'height' => 9000]);
    $page = $this->createPage(['image' => $huge->id(), 'path' => ['alias' => '/huge']]);
    $resolved = $resolver->resolve($page);
    self::assertMatchesRegularExpression(sprintf($card, $page->id()), self::meta($resolved['head'])['og:image']);
    self::assertNull($resolved['image']);
    $chosenHuge = Values::encode(['social' => ['image' => ['media' => $huge->uuid()]]]);
    $wide = $this->createImage('Wide', ['width' => 2400, 'height' => 1600]);
    $page = $this->createPage([
      'image' => $wide->id(),
      'canvas_metatag' => $chosenHuge,
      'path' => ['alias' => '/huge-chosen'],
    ]);
    $resolved = $resolver->resolve($page);
    self::assertMatchesRegularExpression(sprintf($photo, $page->id()), self::meta($resolved['head'])['og:image']);
    self::assertSame(['entity', $this->imageOf($wide)['url']], [$resolved['image']['source'], $resolved['image']['url']]);
    $page = $this->createPage(['canvas_metatag' => $chosenHuge, 'path' => ['alias' => '/huge-alone']]);
    self::assertMatchesRegularExpression(sprintf($card, $page->id()), self::meta($resolver->resolve($page)['head'])['og:image']);

    // A Canvas page without an image of its own: its first component image
    // a visitor may see that is large enough, the hero over the second,
    // made 1200 × 630. An icon and an unpublished image above it are passed
    // over.
    $hero = $this->createImage('Hero', ['width' => 2400, 'height' => 1600, 'alt' => 'The choir on stage']);
    $second = $this->createImage('Second', ['width' => 2400, 'height' => 1600]);
    $icon = $this->createImage('Icon', ['width' => 64, 'height' => 64]);
    $hidden = $this->createImage('Hidden', ['width' => 2400, 'height' => 1600]);
    $page = $this->createPage([
      'path' => ['alias' => '/hero'],
      'components' => self::components(
        ['my-hero', ['heading' => 'Midsummer concerts', 'cta1href' => 'https://example.com']],
        ['image', ['image' => ['target_id' => $icon->id()]]],
        ['image', ['image' => ['target_id' => $hidden->id()]]],
        ['image', ['image' => ['target_id' => $hero->id()]]],
        ['image', ['image' => ['target_id' => $second->id()]]],
      ),
    ]);
    // Unpublished once the page is saved: Canvas validates what it stores.
    $hidden->setUnpublished()->save();
    $this->forgetAccess();
    $resolved = $resolver->resolve($page);
    $sent = $rows($resolved['head']);
    self::assertMatchesRegularExpression(sprintf($photo, $page->id()), $sent['og:image']);
    self::assertSame(['image/jpeg', '1200', '630', 'The choir on stage', 'summary_large_image'], array_values(array_slice($sent, 1)));
    self::assertSame('component', $resolved['image']['source']);
    // It is the page's own image.
    self::assertSame($this->imageOf($hero)['url'], self::graph($resolved['head'])['primaryimage']['contentUrl']);
    // An Image field whose image visitors can't see: the dialog is told why
    // the page shares something else.
    $own = $this->createImage('Own', ['width' => 2400, 'height' => 1600]);
    $withOwn = $this->createPage(['image' => $own->id(), 'path' => ['alias' => '/own']]);
    self::assertArrayNotHasKey('hidden', $resolver->facts($withOwn, new CacheableMetadata())['image']);
    $own->setUnpublished()->save();
    $this->forgetAccess();
    $facts = $resolver->facts(Page::load($withOwn->id()), new CacheableMetadata());
    self::assertNull($facts['image']['image']);
    self::assertTrue($facts['image']['hidden']);
    // An image given only as an address is never read, nor requested.
    $page = $this->createPage([
      'path' => ['alias' => '/remote'],
      'components' => self::components(['card-with-remote-image', [
        'heading' => 'Remote',
        'src' => 'https://cdn.example.com/photo.jpg',
        'alt' => 'Remote',
        'width' => 2400,
        'height' => 1600,
      ],
      ]),
    ]);
    self::assertMatchesRegularExpression(sprintf($card, $page->id()), self::meta($resolver->resolve($page)['head'])['og:image']);
    self::assertSame([], self::$requests);

    // A chosen 150 × 150 image is sent as it is: a small card.
    $small = $this->createImage('Small square', ['width' => 150, 'height' => 150]);
    $page = $this->createPage([
      'path' => ['alias' => '/small'],
      'canvas_metatag' => Values::encode(['social' => ['image' => ['media' => $small->uuid()]]]),
    ]);
    $sent = $rows($resolver->resolve($page)['head']);
    self::assertSame([$this->imageOf($small)['url'], 'image/png', '150', '150', 'summary'], [
      $sent['og:image'],
      $sent['og:image:type'],
      $sent['og:image:width'],
      $sent['og:image:height'],
      $sent['twitter:card'],
    ]);

    // "Use this image": the site's image, made 1200 × 630, with its alt.
    $default = $this->createImage('Default image', ['alt' => 'The hall at night']);
    $this->config('canvas_metatag.site')
      ->set('identity.default_image', $default->uuid())
      ->set('identity.share_fallback', 'image')
      ->save();
    $page = $this->createPage(['path' => ['alias' => '/site-image']]);
    $resolved = $resolver->resolve($page);
    $sent = $rows($resolved['head']);
    self::assertMatchesRegularExpression($site, $sent['og:image']);
    self::assertSame(['image/jpeg', '1200', '630', 'The hall at night', 'summary_large_image'], array_values(array_slice($sent, 1)));
    self::assertSame('site', $resolved['image']['source']);
    self::assertArrayNotHasKey('primaryimage', self::graph($resolved['head']));
    // Without its own alt text, the Site name.
    $bare = $this->createImage('Bare default');
    $this->config('canvas_metatag.site')->set('identity.default_image', $bare->uuid())->save();
    self::assertSame('Example', self::meta($resolver->resolve($this->createPage(['path' => ['alias' => '/bare']]))['head'])['og:image:alt']);

    // "No image": nothing, and the small card hint.
    $this->config('canvas_metatag.site')->set('identity.share_fallback', 'none')->save();
    $meta = self::meta($resolver->resolve($this->createPage(['path' => ['alias' => '/none']]))['head']);
    self::assertSame([], array_filter(array_keys($meta), static fn (string $key): bool => str_starts_with($key, 'og:image')));
    self::assertSame('summary', $meta['twitter:card']);

    // A title the fonts can't draw makes no card: the site's image, when
    // the site makes cards.
    $this->config('canvas_metatag.site')->set('identity.share_fallback', 'card')->save();
    $page = $this->createPage(['title' => '湖畔の夏至コンサート', 'path' => ['alias' => '/kohan']]);
    $resolved = $resolver->resolve($page);
    self::assertSame('site', $resolved['image']['source']);
    self::assertMatchesRegularExpression($site, self::meta($resolved['head'])['og:image']);
    // Without a site image: no image at all, and the small card hint.
    $this->config('canvas_metatag.site')->set('identity.default_image', '')->save();
    $resolved = $resolver->resolve($this->createPage(['title' => '湖畔の夏至コンサート', 'path' => ['alias' => '/kohan-plain']]));
    $meta = self::meta($resolved['head']);
    self::assertSame([], array_filter(array_keys($meta), static fn (string $key): bool => str_starts_with($key, 'og:image')));
    self::assertSame('summary', $meta['twitter:card']);
    self::assertNull($resolved['share']);
    self::assertNull($resolved['image']);
    $this->config('canvas_metatag.site')->set('identity.default_image', $bare->uuid())->save();

    // A WebP image this GD can't read is sent as it is, with its stored
    // size; one it reads gets its share version.
    $uri = 'public://hall.webp';
    file_put_contents($uri, base64_decode(self::PIXEL));
    $file = File::create(['uri' => $uri, 'status' => 1]);
    $file->save();
    $webp = $this->createImage('Hall', [
      'target_id' => $file->id(),
      'width' => 2400,
      'height' => 1600,
      'alt' => 'The hall',
    ]);
    ShareRendererSpy::$noWebp = TRUE;
    $sent = $rows($resolver->resolve($this->createPage(['image' => $webp->id(), 'path' => ['alias' => '/webp']]))['head']);
    self::assertSame([$this->imageOf($webp)['url'], 'image/webp', '2400', '1600', 'The hall', 'summary_large_image'], array_values($sent));
    ShareRendererSpy::$noWebp = FALSE;
    $page = $this->createPage(['image' => $webp->id(), 'path' => ['alias' => '/webp-read']]);
    self::assertMatchesRegularExpression(sprintf($photo, $page->id()), self::meta($resolver->resolve($page)['head'])['og:image']);

    // Without FreeType: the original files with their stored sizes, and no
    // card.
    ShareRendererSpy::$unavailable = TRUE;
    $photo1600 = $this->createImage('Wide photo', ['width' => 1600, 'height' => 900, 'alt' => 'A wide photo']);
    $sent = $rows($resolver->resolve($this->createPage(['image' => $photo1600->id(), 'path' => ['alias' => '/plain']]))['head']);
    $original = [$this->imageOf($photo1600)['url'], 'image/png', '1600', '900', 'A wide photo', 'summary_large_image'];
    self::assertSame($original, array_values($sent));
    // A wide banner (head-output "A wide banner"): as it is, and the small
    // card hint.
    $banner = $this->createImage('Banner', ['width' => 1200, 'height' => 150, 'alt' => 'A banner']);
    $sent = $rows($resolver->resolve($this->createPage(['image' => $banner->id(), 'path' => ['alias' => '/banner']]))['head']);
    self::assertSame([$this->imageOf($banner)['url'], 'image/png', '1200', '150', 'A banner', 'summary'], array_values($sent));
    $this->config('canvas_metatag.site')->set('identity.default_image', '')->save();
    $meta = self::meta($resolver->resolve($this->createPage(['path' => ['alias' => '/plain-none']]))['head']);
    self::assertArrayNotHasKey('og:image', $meta);
    self::assertSame('summary', $meta['twitter:card']);
  }

  /**
   * What og:image:alt says.
   *
   * Head-output "The image's alt text says what the image shows".
   */
  public function testImageAlt(): void {
    $resolver = $this->resolver();
    $count = 0;
    $alt = function (array $values) use ($resolver, &$count): string {
      $page = $this->createPage($values + ['path' => ['alias' => '/page-' . ++$count]]);
      return self::meta($resolver->resolve($page)['head'])['og:image:alt'] ?? '';
    };
    $choir = $this->createImage('Choir rehearsing in the old church');
    $version = $this->createImage('Hero final v3');
    $file = $this->createImage('IMG_2034.jpg');
    $title = $this->createImage('Pricing for every team');
    self::assertSame('Choir rehearsing in the old church', $alt(['image' => $choir->id()]));
    self::assertSame('', $alt(['image' => $version->id()]));
    self::assertSame('', $alt(['image' => $file->id()]));
    self::assertSame('', $alt(['image' => $title->id(), 'title' => 'Pricing for every team']));
    // Its own alt text first.
    $described = $this->createImage('Hero final v3 copy', ['alt' => 'The choir on stage']);
    self::assertSame('The choir on stage', $alt(['image' => $described->id()]));
    // A card: the full og:title and the Site name.
    self::assertSame('Pricing that grows with your team, Example', $alt([
      'canvas_metatag' => Values::encode(['social' => ['title' => ['text' => 'Pricing that grows with your team']]]),
    ]));
  }

  /**
   * The page's language as og:locale, and its alternates.
   *
   * Head-output "og:locale names the page's language".
   */
  public function testLocale(): void {
    $resolver = $this->resolver();
    $locales = static fn (array $head): array => array_values(array_map(
      static fn (array $row): string => $row['property'] . ' ' . $row['content'],
      array_filter($head['meta'], static fn (array $row): bool => str_starts_with($row['property'] ?? '', 'og:locale')),
    ));
    $page = $this->createPage();
    self::assertSame(['og:locale en_US'], $locales($resolver->resolve($page)['head']));
    // In the fixed order, after og:site_name.
    $keys = array_keys(self::meta($resolver->resolve($page)['head']));
    self::assertSame(['og:site_name', 'og:locale', 'og:title'], array_slice($keys, array_search('og:site_name', $keys, TRUE), 3));

    // A British site; a translation is an alternate, as hreflang lists it.
    $this->config('system.date')->set('country.default', 'GB')->save();
    $page = $this->createPage(['path' => ['alias' => '/prices']]);
    $page->addTranslation('fr', ['title' => 'Tarifs', 'status' => TRUE])->save();
    $page = Page::load($page->id());
    self::assertSame(['og:locale en_GB', 'og:locale:alternate fr_FR'], $locales($resolver->resolve($page)['head']));
    self::assertSame(['og:locale fr_FR', 'og:locale:alternate en_GB'], $locales($resolver->resolve($page->getTranslation('fr'))['head']));
    // An unpublished translation is no alternate, as it is no hreflang link.
    $page->getTranslation('fr')->setUnpublished()->save();
    self::assertSame(['og:locale en_GB'], $locales($resolver->resolve(Page::load($page->id()))['head']));

    // A regional language code; a language the list does not have.
    ConfigurableLanguage::createFromLangcode('pt-br')->save();
    ConfigurableLanguage::createFromLangcode('eo')->save();
    $page = $this->createPage(['path' => ['alias' => '/precos'], 'langcode' => 'pt-br']);
    self::assertSame(['og:locale pt_BR'], $locales($resolver->resolve($page)['head']));
    $page = $this->createPage(['path' => ['alias' => '/prezoj'], 'langcode' => 'eo']);
    self::assertSame([], $locales($resolver->resolve($page)['head']));

    // Langcodes that share a locale give it once, and never the page's own
    // (the head's meta is the headless head's too, and the coupled head keys
    // its rows by content): on a Brazilian site "en" and "en-x-simple" are
    // both en_US, "pt" and "pt-br" both pt_BR.
    ConfigurableLanguage::createFromLangcode('pt')->save();
    ConfigurableLanguage::createFromLangcode('en-x-simple')->save();
    $this->config('system.date')->set('country.default', 'BR')->save();
    $page = $this->createPage(['path' => ['alias' => '/plans'], 'langcode' => 'pt']);
    foreach (['pt-br', 'en', 'en-x-simple', 'eo'] as $langcode) {
      $page->addTranslation($langcode, ['title' => "Plans $langcode", 'status' => TRUE]);
    }
    $page->save();
    $page = Page::load($page->id());
    self::assertSame(['og:locale pt_BR', 'og:locale:alternate en_US'], $locales($resolver->resolve($page)['head']));
    self::assertSame(['og:locale en_US', 'og:locale:alternate pt_BR'], $locales($resolver->resolve($page->getTranslation('en-x-simple'))['head']));
  }

  /**
   * A page still named with Canvas's placeholder takes its first heading.
   *
   * Dynamic-values "A page still named with the placeholder takes its first
   * heading"; head-output "A page still named with the placeholder".
   */
  public function testPlaceholderTitle(): void {
    $resolver = $this->resolver();
    $this->config('system.site')->set('name', 'Humanify Studio')->save();
    $page = $this->createPage([
      'title' => 'Untitled page',
      'components' => self::components(
        ['heading', ['text' => 'Our services', 'element' => 'h1']],
        ['heading', ['text' => 'A second heading', 'element' => 'h2']],
      ),
    ]);
    $resolved = $resolver->resolve($page);
    self::assertSame('Our services | Humanify Studio', $resolved['head']['title']);
    self::assertSame('Our services', self::meta($resolved['head'])['og:title']);
    self::assertSame('Our services', $resolver->share($page, new CacheableMetadata())['card']['title'] ?? NULL);
    // A page that is named keeps its name.
    $named = $this->createPage([
      'title' => 'Services',
      'path' => ['alias' => '/named'],
      'components' => $page->get('components')->getValue(),
    ]);
    self::assertSame('Services | Humanify Studio', $resolver->resolve($named)['head']['title']);

    // Without a heading it stays the placeholder, with its own card.
    $bare = $this->createPage(['title' => 'Untitled page', 'path' => ['alias' => '/untitled']]);
    self::assertSame('Untitled page | Humanify Studio', $resolver->resolve($bare)['head']['title']);
    self::assertSame('Untitled page', $resolver->share($bare, new CacheableMetadata())['card']['title'] ?? NULL);

    // The placeholder in the page's language. Custom strings are read by a
    // service built with the settings.
    $this->setSetting('locale_custom_strings_fr', [
      '' => [
        'Untitled @singular_entity_type_label' => '@singular_entity_type_label sans titre',
        'page' => 'Page',
      ],
    ]);
    $this->container->get('kernel')->rebuildContainer();
    $resolver = $this->resolver();
    $french = $this->createPage([
      'title' => 'Page sans titre',
      'langcode' => 'fr',
      'path' => ['alias' => '/sans-titre'],
      'components' => self::components(['heading', ['text' => 'Nos services', 'element' => 'h1']]),
    ]);
    self::assertSame('Nos services | Humanify Studio', $resolver->resolve($french)['head']['title']);
  }

  /**
   * A title over 255 characters keeps its ending.
   *
   * Head-output "A cut head text ends at a word".
   */
  public function testLongTitle(): void {
    $resolver = $this->resolver();
    $long = 'An unusually long evening programme of chamber music, songs and readings in which every work is introduced by the musicians themselves, followed by a conversation with the audience about how new music is commissioned, rehearsed and first performed';
    self::assertSame(247, mb_strlen($long));
    $head = $resolver->resolve($this->createPage([
      'title' => $long,
      'canvas_metatag' => Values::encode(['title_end' => ['text' => 'Events']]),
    ]))['head'];
    $title = $head['title'];
    self::assertStringEndsWith('rehearsed and first… | Events', $title);
    // The card's alt text holds the whole title (share-images "A
    // 247-character title").
    self::assertSame("$long, Example", self::meta($head)['og:image:alt']);
    self::assertLessThanOrEqual(255, mb_strlen($title));
    // Without a space to cut at: 255 code points.
    $title = $resolver->resolve($this->createPage(['title' => str_repeat('あ', 300), 'path' => ['alias' => '/kana']]))['head']['title'];
    self::assertSame(str_repeat('あ', 245) . ' | Example', $title);

    // A composed main part leaves out its fields before its words, and
    // never a connector before "…".
    $this->createArticleFields();
    $this->createTemplate(TRUE, [
      'title' => [
        'parts' => [
          ['fact' => 'title'],
          ['text' => ' in '],
          $this->linkTo('Byline'),
          ['text' => ' · '],
          $this->linkTo('When', 'date'),
        ],
      ],
      'title_end' => ['text' => 'Events'],
    ]);
    $event = 'An evening of chamber music, songs and readings in which every work is introduced by the musicians themselves, followed by a long conversation with the audience about how new music is commissioned, rehearsed, recorded and finally performed.';
    self::assertSame(240, mb_strlen($event));
    $node = Node::create([
      'type' => 'article',
      'title' => $event,
      'uid' => $this->author->id(),
      'field_byline' => 'Helsinki',
      'field_when' => '2027-06-19T16:00:00',
    ]);
    $node->save();
    $title = $resolver->resolve($node)['head']['title'];
    self::assertSame("$event | Events", $title);
    self::assertStringNotContainsString(' in …', $title);
    self::assertStringNotContainsString(' · …', $title);
    // The last field goes first: the city stays where it still fits.
    $shorter = 'An evening of chamber music, songs and readings in which every work is introduced by the musicians themselves, followed by a conversation with the audience about how new music is commissioned, rehearsed, recorded and performed.';
    self::assertSame(227, mb_strlen($shorter));
    $node = Node::create([
      'type' => 'article',
      'title' => $shorter,
      'uid' => $this->author->id(),
      'field_byline' => 'Helsinki',
      'field_when' => '2027-06-19T16:00:00',
    ]);
    $node->save();
    self::assertSame("$shorter in Helsinki | Events", $resolver->resolve($node)['head']['title']);
  }

  /**
   * Descriptions derived from text are cut to its sentences.
   *
   * Dynamic-values "A page's and a node's own description and image".
   */
  public function testDerivedDescription(): void {
    $resolver = $this->resolver();
    $this->createArticleFields();
    $description = function (string $body) use ($resolver): string {
      $node = Node::create([
        'type' => 'article',
        'title' => 'Chair',
        'uid' => $this->author->id(),
        'field_body' => ['value' => "<p>$body</p>", 'format' => 'plain_text'],
      ]);
      $node->save();
      return $resolver->facts($node, new CacheableMetadata())['description']['value'];
    };
    self::assertSame(
      'Made to last. Solid oak, finished by hand in our workshop in Tampere, with brass fittings that age well.',
      $description('Made to last. Solid oak, finished by hand in our workshop in Tampere, with brass fittings that age well. Each piece is numbered, signed and registered so that it can be repaired for decades.'),
    );
    $text = $description('Dr. Kallio leads the choir, e.g. on Fridays, when the hall is free and the doors open early for everyone who wants to listen in. Rehearsals start at 18 and run late.');
    self::assertStringStartsWith('Dr. Kallio leads the choir, e.g. on Fridays', $text);
    self::assertStringNotContainsString('Rehearsals', $text);
    self::assertNotSame('Dr.', $text);
    // The text before "e.g." fits, its sentence does not: a cut at a word,
    // never at the abbreviation.
    $text = $description('Dr. Kallio leads the choir, e.g. on Fridays, when the hall is free and the doors open early for everyone who wants to listen in and then stay on for coffee with the singers. Next.');
    self::assertStringStartsWith('Dr. Kallio leads the choir, e.g. on Fridays, when', $text);
    self::assertStringEndsWith('…', $text);
    $sentence = rtrim(str_repeat('word ', 48)) . '.';
    self::assertSame(240, mb_strlen($sentence));
    $text = $description($sentence);
    self::assertStringEndsWith('word…', $text);
    self::assertLessThanOrEqual(160, mb_strlen($text));

    // Only a long text field: its text.
    NodeType::create(['type' => 'place', 'name' => 'Place'])->save();
    FieldStorageConfig::create(['field_name' => 'field_hours', 'entity_type' => 'node', 'type' => 'string_long'])->save();
    FieldConfig::create([
      'field_name' => 'field_hours',
      'entity_type' => 'node',
      'bundle' => 'place',
      'label' => 'Opening hours',
    ])->save();
    $hours = 'Open Monday to Friday. Closed on public holidays.';
    $node = Node::create(['type' => 'place', 'title' => 'Shop', 'uid' => $this->author->id(), 'field_hours' => $hours]);
    $node->save();
    $fact = $resolver->facts($node, new CacheableMetadata())['description'];
    self::assertSame([$hours, 'Opening hours'], [$fact['value'], $fact['via']]);

    // Shown by the page's display: its text. Hidden, as an editorial note
    // is: none, and saving the display changes the head.
    $display = EntityViewDisplay::create([
      'targetEntityType' => 'node',
      'bundle' => 'place',
      'mode' => 'default',
      'status' => TRUE,
    ]);
    $display->setComponent('field_hours', ['type' => 'basic_string'])->save();
    self::assertSame($hours, $resolver->facts($node, new CacheableMetadata())['description']['value']);
    $display->removeComponent('field_hours')->save();
    $cacheability = new CacheableMetadata();
    self::assertSame('', $resolver->facts($node, $cacheability)['description']['value']);
    self::assertContains('config:core.entity_view_display.node.place.default', $cacheability->getCacheTags());
    // An enabled `full` display is the one a page renders with.
    EntityViewDisplay::create(['targetEntityType' => 'node', 'bundle' => 'place', 'mode' => 'full', 'status' => TRUE])
      ->setComponent('field_hours', ['type' => 'basic_string'])
      ->save();
    self::assertSame($hours, $resolver->facts($node, new CacheableMetadata())['description']['value']);

    // A type whose content template renders its pages: only what the
    // template links counts, whatever the displays hold. An internal note
    // Field UI put in the default display is never the description.
    FieldStorageConfig::create(['field_name' => 'field_notes', 'entity_type' => 'node', 'type' => 'string_long'])->save();
    FieldConfig::create([
      'field_name' => 'field_notes',
      'entity_type' => 'node',
      'bundle' => 'place',
      'label' => 'Internal notes',
    ])->save();
    EntityViewDisplay::load('node.place.default')?->setComponent('field_notes', ['type' => 'basic_string'])->save();
    EntityViewDisplay::load('node.place.full')?->removeComponent('field_hours')->setComponent('field_notes', ['type' => 'basic_string'])->save();
    $notes = 'Ask Kim about the broken lock.';
    $node = Node::create(['type' => 'place', 'title' => 'Depot', 'uid' => $this->author->id(), 'field_notes' => $notes]);
    $node->save();
    self::assertSame($notes, $resolver->facts($node, new CacheableMetadata())['description']['value']);
    $heading = Component::load('sdc.canvas_test_sdc.heading');
    \assert($heading instanceof Component);
    $template = ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'place',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [
        [
          'uuid' => '22222222-2222-4222-8222-222222222222',
          'component_id' => 'sdc.canvas_test_sdc.heading',
          'component_version' => $heading->getActiveVersion(),
          'inputs' => [
            'text' => ['sourceType' => 'entity-field', 'expression' => 'ℹ︎␜entity:node:place␝field_hours␞␟value'],
            'element' => 'h2',
          ],
        ],
      ],
      'status' => TRUE,
    ]);
    $template->save();
    $cacheability = new CacheableMetadata();
    $fact = $resolver->facts($node, $cacheability)['description'];
    self::assertSame('', $fact['value']);
    // Where it would come from: the linked field, though the full display
    // hides it.
    self::assertSame('Opening hours', $fact['via']);
    self::assertContains('config:canvas.content_template.node.place.full', $cacheability->getCacheTags());
    $node->set('field_hours', $hours)->save();
    $fact = $resolver->facts($node, new CacheableMetadata())['description'];
    self::assertSame([$hours, 'Opening hours'], [$fact['value'], $fact['via']]);
    // A template that links neither: none, never the display's fields.
    $template->set('component_tree', [])->save();
    $fact = $resolver->facts(Node::load($node->id()), new CacheableMetadata())['description'];
    self::assertSame('', $fact['value']);
    self::assertArrayNotHasKey('via', $fact);
  }

  /**
   * The page node's image keeps a phone photo's upright size.
   *
   * Structured-data "The page node describes the page".
   */
  public function testUprightImage(): void {
    $uri = 'public://phone.jpg';
    copy(dirname(__DIR__, 3) . '/tests/fixtures/share-images/orientation-6.jpg', $uri);
    $file = File::create(['uri' => $uri, 'status' => 1]);
    $file->save();
    // Stored sideways, as core measures it.
    $media = $this->createImage('Phone photo', ['target_id' => $file->id(), 'width' => 840, 'height' => 630]);
    $graph = self::graph($this->resolver()->resolve($this->createPage(['image' => $media->id()]))['head']);
    self::assertSame([630, 840], [$graph['primaryimage']['width'], $graph['primaryimage']['height']]);
  }

  /**
   * The new robots directives and AI use, merged one by one.
   *
   * Head-output "Robots directives are built from fixed names" and "AI use
   * is one tag per directive".
   */
  public function testRobotsExtras(): void {
    $this->config('system.date')->set('timezone.default', 'UTC')->save();
    $robots = static fn (array $head): ?string => self::meta($head)['robots'] ?? NULL;
    $ai = static fn (array $head): array => array_column(array_filter($head['meta'], static fn (array $row): bool => ($row['name'] ?? '') === self::aiUseCrawler()), 'content');
    $page = fn (array $values): array => $this->resolver()->resolve($this->createPage([
      'path' => ['alias' => '/p' . random_int(0, PHP_INT_MAX)],
      'canvas_metatag' => json_encode($values),
    ]))['head'];
    $site = fn (array $robots) => $this->config('canvas_metatag.site')->set('values.robots', $robots)->save();

    // Video, image search and a stop date, after the existing directives.
    $site(['max_image_preview' => 'large', 'max_video_preview' => 0]);
    self::assertSame('max-image-preview:large, max-video-preview:0, noimageindex, unavailable_after:2027-03-12T23:59:59+00:00', $robots($page([
      'robots' => ['noimageindex' => TRUE],
      'expires' => ['text' => '2027-03-12'],
    ])));
    // -1 and false turn a site default off.
    self::assertSame('max-image-preview:large', $robots($page([
      'robots' => ['max_video_preview' => -1, 'noimageindex' => FALSE],
    ])));
    self::assertSame('max-image-preview:large, max-video-preview:30', $robots($page(['robots' => ['max_video_preview' => 30]])));

    // Both AI use directives: their own tags, answers first, never in robots.
    $site(['max_image_preview' => 'large', 'ai_training' => 'deny']);
    $head = $page(['robots' => ['ai_answers' => 'own']]);
    self::assertSame(['ai-grounding:disallowextended', 'ai-training:disallow'], $ai($head));
    self::assertSame(['description', 'robots', self::aiUseCrawler(), self::aiUseCrawler(), 'og:type'], array_slice(array_map(static fn (array $row): string => $row['name'] ?? $row['property'], $head['meta']), 0, 5));
    self::assertSame('max-image-preview:large', $robots($head));
    // Allowed over a site default emits nothing.
    self::assertSame([], $ai($page(['robots' => ['ai_training' => 'allow']])));
    self::assertSame(['ai-grounding:disallow', 'ai-training:disallow'], $ai($page(['robots' => ['ai_answers' => 'deny']])));
    // Stored without the dialog: an unknown value is left out.
    self::assertSame(['ai-training:disallow'], $ai($page(['robots' => ['ai_answers' => 'maybe']])));
  }

  /**
   * The stop date, typed or linked, and the article expiration time.
   *
   * Its end of day and offset.
   *
   * Head-output "The stop date is emitted with its offset" and "The page
   * type sets og:type and the article times"; page-seo "A page may set a
   * stop date"; template-seo "A type may set other tags and a stop date".
   */
  public function testStopDate(): void {
    $resolver = $this->resolver();
    $meta = static fn (array $head): array => self::meta($head);
    // Helsinki: a date is the end of that day, with the offset of that day.
    $page = $this->createPage(['canvas_metatag' => json_encode(['expires' => ['text' => '2027-03-12']])]);
    self::assertStringEndsWith('unavailable_after:2027-03-12T23:59:59+02:00', $meta($resolver->resolve($page)['head'])['robots']);
    $summer = $this->createPage([
      'path' => ['alias' => '/summer'],
      'canvas_metatag' => json_encode(['expires' => ['text' => '2027-06-01T09:30']]),
    ]);
    self::assertStringEndsWith('unavailable_after:2027-06-01T09:30:00+03:00', $meta($resolver->resolve($summer)['head'])['robots']);
    // A web page has no article times.
    self::assertArrayNotHasKey('article:expiration_time', $meta($resolver->resolve($page)['head']));

    // UTC; an article carries the expiration time too.
    $this->config('system.date')->set('timezone.default', 'UTC')->save();
    $article = $this->createPage([
      'path' => ['alias' => '/news'],
      'canvas_metatag' => json_encode(['expires' => ['text' => '2027-03-12'], 'schema' => ['type' => 'Article']]),
    ]);
    $head = $meta($resolver->resolve($article)['head']);
    self::assertSame('2027-03-12T23:59:59+00:00', $head['article:expiration_time']);
    self::assertStringEndsWith('unavailable_after:2027-03-12T23:59:59+00:00', $head['robots']);
    $order = array_keys($head);
    self::assertSame(['article:published_time', 'article:modified_time', 'article:expiration_time', 'twitter:card'], array_slice($order, array_search('article:published_time', $order, TRUE), 4));

    // A translation never inherits the stop date.
    $article->addTranslation('fr', ['title' => 'Nouvelles', 'status' => TRUE, 'path' => ['alias' => '/nouvelles']])->save();
    $french = $resolver->resolve(Page::load($article->id())->getTranslation('fr'))['head'];
    self::assertStringNotContainsString('unavailable_after', $meta($french)['robots'] ?? '');
    self::assertArrayNotHasKey('article:expiration_time', $meta($french));

    // Linked at a type: each node's own date; none for a node without one.
    $this->createArticleFields();
    $this->createTemplate(TRUE, ['expires' => $this->linkTo('When', 'date')]);
    $event = Node::create(['type' => 'article', 'title' => 'Gala', 'field_when' => '2027-05-01T18:00:00', 'status' => 1]);
    $event->save();
    $none = Node::create(['type' => 'article', 'title' => 'No date', 'status' => 1]);
    $none->save();
    self::assertStringEndsWith('unavailable_after:2027-05-01T18:00:00+00:00', $meta($resolver->resolve($event)['head'])['robots']);
    self::assertStringNotContainsString('unavailable_after', $meta($resolver->resolve($none)['head'])['robots'] ?? '');
  }

  /**
   * Other tags: layers, paths, linked and composed rows, stored rows.
   *
   * Other-tags "A content type's rows can follow a field", "Links have four
   * relations", "Stored rows are cleaned again on output" and "The nearest
   * scope wins per key".
   */
  public function testOtherTags(): void {
    $resolver = $this->resolver();
    $meta = static fn (string $key, string $content): array => [
      'element' => 'meta',
      'attr' => 'name',
      'key' => $key,
      'value' => ['text' => $content],
    ];
    $this->config('canvas_metatag.site')->set('values.tags', [
      $meta('dcterms.rights', '© Example Co'),
      ['element' => 'link', 'attr' => 'rel', 'key' => 'me', 'value' => ['text' => 'https://a.example.com/@example']],
      ['element' => 'link', 'attr' => 'rel', 'key' => 'me', 'value' => ['text' => 'https://b.example.com/@example']],
    ])->save();
    // Rows stored without the dialog: a refused key and a script address
    // are left out, the page is served.
    $tags = [
      $meta('rating', 'general'),
      $meta('referrer', 'unsafe-url'),
      $meta('al:web:url', 'javascript:alert(1)'),
      ['element' => 'link', 'attr' => 'rel', 'key' => 'me', 'value' => ['text' => 'https://c.example.com/@page']],
    ];
    $page = $this->createPage(['canvas_metatag' => json_encode(['tags' => $tags])]);
    $resolved = $resolver->resolve($page);
    $added = array_slice($resolved['head']['meta'], -2);
    self::assertSame([
      ['name' => 'dcterms.rights', 'content' => '© Example Co'],
      ['name' => 'rating', 'content' => 'general'],
    ], $added);
    // The page's one `me` link replaces the site's two.
    self::assertSame([['rel' => 'me', 'href' => 'https://c.example.com/@page']], array_values(array_filter($resolved['head']['link'], static fn (array $row): bool => $row['rel'] === 'me')));
    self::assertSame(['site', 'target', 'target'], array_column($resolved['sources'], 'source'));

    // At type scope: a row linked to a field, a composed row, a feed path.
    $this->createArticleFields();
    $field = static fn (string $name): array => [
      'source' => ['expression' => "ℹ︎␜entity:node:article␝{$name}␞␟value", 'sourceType' => 'entity-field'],
    ];
    $writer = Node::create(['type' => 'person', 'title' => 'Ada', 'status' => 1]);
    $writer->save();
    $tags = [
      ['element' => 'meta', 'attr' => 'name', 'key' => 'fediverse:creator', 'value' => $this->linkTo('Byline')],
      [
        'element' => 'meta',
        'attr' => 'name',
        'key' => 'citation_title',
        'value' => ['parts' => [['fact' => 'title'], ['text' => ' – '], $this->linkTo('Writer › Title')]],
      ],
      // Fields and typed text only: nothing when every field gives nothing.
      [
        'element' => 'meta',
        'attr' => 'name',
        'key' => 'citation_author',
        'value' => ['parts' => [$this->linkTo('Byline'), ['text' => ' · '], $this->linkTo('Writer › Title')]],
      ],
      [
        'element' => 'link',
        'attr' => 'rel',
        'key' => 'alternate',
        'type' => 'application/rss+xml',
        'value' => ['text' => '/journal/feed.xml'],
      ],
      ['element' => 'meta', 'attr' => 'name', 'key' => 'dcterms.rights', 'off' => TRUE],
      // A field visitors may not view, and a field that is gone: nothing.
      ['element' => 'meta', 'attr' => 'name', 'key' => 'citation_publisher', 'value' => $field('field_no_view_access')],
      ['element' => 'meta', 'attr' => 'name', 'key' => 'citation_date', 'value' => $field('field_gone')],
    ];
    $this->createTemplate(TRUE, ['tags' => $tags]);
    $node = Node::create([
      'type' => 'article',
      'title' => 'Hello world',
      'field_byline' => '@ada@social.example.com',
      'field_writer' => $writer->id(),
      'field_no_view_access' => 'Secret notes',
      'status' => 1,
    ]);
    $node->save();
    $head = $resolver->resolve($node)['head'];
    $tags = self::meta($head);
    self::assertSame('@ada@social.example.com', $tags['fediverse:creator']);
    self::assertSame('Hello world – Ada', $tags['citation_title']);
    self::assertSame('@ada@social.example.com · Ada', $tags['citation_author']);
    self::assertArrayNotHasKey('dcterms.rights', $tags);
    self::assertArrayNotHasKey('citation_publisher', $tags);
    self::assertArrayNotHasKey('citation_date', $tags);
    self::assertStringNotContainsString('Secret notes', (string) json_encode($head));
    self::assertContains([
      'rel' => 'alternate',
      'type' => 'application/rss+xml',
      'href' => 'http://localhost/journal/feed.xml',
    ], $head['link']);
    // Without the fields: the linked row goes, the composed one keeps what
    // is left.
    $bare = Node::create(['type' => 'article', 'title' => 'Hello world', 'status' => 1]);
    $bare->save();
    $tags = self::meta($resolver->resolve($bare)['head']);
    self::assertArrayNotHasKey('fediverse:creator', $tags);
    self::assertSame('Hello world', $tags['citation_title']);
    self::assertArrayNotHasKey('citation_author', $tags);
  }

}
