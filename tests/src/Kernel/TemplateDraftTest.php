<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\Component;
use Drupal\canvas\Entity\ContentTemplate;
use Drupal\canvas_metatag\Controller\ApiController;
use Drupal\canvas_metatag\Resolver;
use Drupal\canvas_metatag\Sources;
use Drupal\canvas_metatag\Values;
use Drupal\Core\Config\Entity\ConfigEntityStorageInterface;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\node\NodeInterface;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\AutoSaveRequestTestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\ConfigTestTrait;
use Drupal\Tests\node\Traits\ContentTypeCreationTrait;
use Drupal\Tests\node\Traits\NodeCreationTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

// cspell:ignore خواهم Affichage complet Contenus
/**
 * Pins how type-level settings ride the content template's Canvas draft.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(ApiController::class)]
#[CoversClass(Resolver::class)]
#[Group('canvas_metatag')]
final class TemplateDraftTest extends CanvasKernelTestBase {

  use RequestTrait;
  use AutoSaveRequestTestTrait;
  use ConfigTestTrait;
  use ContentTypeCreationTrait;
  use GenerateComponentConfigTrait;
  use NodeCreationTrait;
  use UserCreationTrait;

  private const EDITOR = '0b6c7f0e-6c1f-4a53-9f0b-1c2f3d4e5a6b';
  private const OTHER = '9d2e4c1a-3b5f-4e7a-8c6d-0f1a2b3c4d5e';
  private const HEADING = '11111111-1111-4111-8111-111111111111';
  private const ID = 'node.article.full';
  private const KEY = 'content_template:node.article.full';
  private const VALUES = [
    'schema' => [
      'props' => [
        'author_name' => [
          'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'],
        ],
      ],
      'type' => 'BlogPosting',
    ],
    'title_end' => ['text' => 'Blog'],
  ];

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_test_sdc',
    'node',
    'field',
    'datetime',
    'canvas_metatag',
  ];

  /**
   * The article the template is previewed with.
   */
  private NodeInterface $node;

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('media');
    $this->installEntitySchema('node');
    $this->installEntitySchema('path_alias');
    $this->installConfig(['node', 'filter', 'canvas_metatag']);
    $this->createContentType(['type' => 'article', 'name' => 'Article']);
    FieldStorageConfig::create(['field_name' => 'field_byline', 'entity_type' => 'node', 'type' => 'string'])->save();
    FieldConfig::create([
      'field_name' => 'field_byline',
      'entity_type' => 'node',
      'bundle' => 'article',
      'label' => 'Byline',
    ])->save();
    FieldStorageConfig::create([
      'field_name' => 'field_end',
      'entity_type' => 'node',
      'type' => 'datetime',
      'settings' => ['datetime_type' => 'date'],
    ])->save();
    FieldConfig::create([
      'field_name' => 'field_end',
      'entity_type' => 'node',
      'bundle' => 'article',
      'label' => 'End date',
    ])->save();
    $this->generateComponentConfig();
    $this->setUpCurrentUser(permissions: [
      ContentTemplate::ADMIN_PERMISSION,
      AutoSaveManager::PUBLISH_PERMISSION,
      'access content',
      'edit any article content',
      'edit canvas metatag',
    ]);
    $this->node = $this->createNode([
      'type' => 'article',
      'title' => 'Hello',
      'field_byline' => 'Ada Writer',
      'field_end' => '2030-06-19',
    ]);

    $heading = Component::load('sdc.canvas_test_sdc.heading');
    self::assertInstanceOf(Component::class, $heading);
    // Not enabled yet: this is a template that was never published.
    ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'full',
      'component_tree' => [
        [
          'uuid' => self::HEADING,
          'component_id' => 'sdc.canvas_test_sdc.heading',
          'component_version' => $heading->getActiveVersion(),
          'inputs' => ['text' => 'Hello', 'element' => 'h1'],
        ],
      ],
      'status' => FALSE,
    ])->save();
  }

  /**
   * Our write lands in the template draft and the editor's saves carry it.
   */
  public function testWriteThenEditorSaves(): void {
    $layout = $this->getLayout();
    self::assertSame([self::KEY], array_keys($layout['autoSaves']));

    // A field of the bundle may be linked here; one the menu does not offer
    // is refused.
    $response = $this->put([
      'title' => [
        'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_nope␞␟value', 'sourceType' => 'entity-field'],
      ],
    ], self::EDITOR);
    self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
    self::assertSame(['title'], array_keys(self::decodeResponse($response)['error']['fields']));
    self::assertNull($this->draft());

    $response = $this->put(array_reverse(self::VALUES, TRUE), self::EDITOR, $layout['autoSaves']);
    self::assertSame(Response::HTTP_OK, $response->getStatusCode());
    self::assertSame(['values' => self::VALUES], json_decode((string) $response->getContent(), TRUE));
    self::assertSame(self::VALUES, $this->draft()?->getThirdPartySetting('canvas_metatag', 'values'));
    self::assertSame(self::EDITOR, $this->autoSave()->getAutoSaveEntity($this->template(), TRUE)->clientId);
    // The stored template is never saved by us.
    self::assertSame([], $this->template()->getThirdPartySettings('canvas_metatag'));

    // The state names the draft as "Review changes" lists it: by the label
    // Canvas stored with its auto-save entry.
    $state = self::decodeResponse($this->request(Request::create('/canvas-metatag/api/state?entity_type=content_template&id=' . self::ID . '&preview=' . $this->node->id())));
    $entry = $this->autoSave()->getAllAutoSaveList(FALSE, FALSE)[self::KEY] ?? NULL;
    self::assertSame($entry['label'] ?? NULL, $state['target']['canvas_label']);
    self::assertSame('Article content items — Full content view', $state['target']['canvas_label']);
    // A draft written in another interface language keeps the label it was
    // stored with, whatever the language of this request.
    $store = $this->container->get('keyvalue')->get(AutoSaveManager::AUTO_SAVE_STORE);
    $stored = $store->get(self::KEY);
    $store->set(self::KEY, ['label' => 'Contenus Article — Affichage complet'] + $stored);
    $state = self::decodeResponse($this->request(Request::create('/canvas-metatag/api/state?entity_type=content_template&id=' . self::ID . '&preview=' . $this->node->id())));
    self::assertSame('Contenus Article — Affichage complet', $state['target']['canvas_label']);
    $store->set(self::KEY, $stored);

    // The editor's whole-tree save, with the hash it had before our write.
    self::assertSame(Response::HTTP_OK, $this->request($this->layoutRequest('POST', [
      'layout' => $layout['layout'],
      'model' => $layout['model'],
    ], $layout['autoSaves'], self::EDITOR))->getStatusCode());
    self::assertSame(self::VALUES, $this->draft()?->getThirdPartySetting('canvas_metatag', 'values'));

    // The editor's single-component save.
    $model = $layout['model'][self::HEADING];
    $model['resolved']['text'] = 'Changed';
    $patch = [
      'componentInstanceUuid' => self::HEADING,
      'componentType' => 'sdc.canvas_test_sdc.heading@' . $this->template()->getComponentTree()->get(0)?->getComponentVersion(),
      'model' => $model,
    ];
    self::assertSame(Response::HTTP_OK, $this->request($this->layoutRequest('PATCH', $patch, $layout['autoSaves'], self::EDITOR))->getStatusCode());
    $draft = $this->draft();
    self::assertSame(self::VALUES, $draft?->getThirdPartySetting('canvas_metatag', 'values'));
    self::assertStringContainsString('Changed', (string) json_encode($draft->getComponentTree()->getValue()));

    // Another client is in conflict, as for any draft.
    $this->assertRequestAutoSaveConflict($this->layoutRequest('PATCH', $patch, $layout['autoSaves'], self::OTHER));
    $response = $this->put(['title' => ['text' => 'Mine']], self::OTHER, $layout['autoSaves']);
    self::assertSame(Response::HTTP_CONFLICT, $response->getStatusCode());
    self::assertSame('conflict', self::decodeResponse($response)['error']['code']);
    self::assertSame(self::VALUES, $this->draft()?->getThirdPartySetting('canvas_metatag', 'values'));

    // Clearing every override removes the setting from the draft; the layout
    // change keeps the draft alive.
    self::assertSame('{"values":{}}', $this->put([], self::EDITOR)->getContent());
    self::assertSame([], $this->draft()?->getThirdPartySettings('canvas_metatag'));
  }

  /**
   * Publish stores the setting with the template; the config stays valid.
   */
  public function testPublish(): void {
    // A joined emoji, a non-joiner and a direction mark: core's `label` and
    // `text` config types refuse these, and a Canvas publish is all or
    // nothing. Our keys are plain strings.
    $values = [
      'description' => ['text' => "می\u{200C}خواهم \u{200F}{field.field_byline}"],
      'robots' => ['max_snippet' => -1, 'noindex' => FALSE],
      'schema' => [
        'custom' => '{"@type":"Thing","name":"👨‍👩"}',
        'props' => [
          'author_name' => [
            'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'],
          ],
        ],
        'type' => 'BlogPosting',
      ],
      'social' => ['image' => ['fact' => 'image']],
      'title' => ['text' => "Team 👨\u{200D}👩"],
      'title_end' => ['text' => ''],
    ];
    self::assertSame(Response::HTTP_OK, $this->put($values, self::EDITOR)->getStatusCode());
    $response = $this->makePublishAllRequest();
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());

    self::assertNull($this->draft());
    $template = $this->template();
    // The config system stores the keys in schema order; ours is canonical.
    self::assertSame($values, $this->stored($template));
    // Publishing enables the template, which is also what makes a node owned.
    self::assertTrue($template->status());
    self::assertContains('canvas_metatag', $template->getDependencies()['module']);
    self::assertEntityIsValid($template);
    $raw = $this->config('canvas.content_template.' . self::ID)->getRawData();
    self::assertEquals(['values' => $values], $raw['third_party_settings']['canvas_metatag']);
    self::assertSame(-1, $raw['third_party_settings']['canvas_metatag']['values']['robots']['max_snippet']);

    // A change, then the stored value back: Canvas deletes the draft.
    self::assertSame(Response::HTTP_OK, $this->put(['title' => ['text' => 'Other']], self::EDITOR)->getStatusCode());
    self::assertNotNull($this->draft());
    self::assertSame(Response::HTTP_OK, $this->put(array_reverse($values, TRUE), self::EDITOR)->getStatusCode());
    self::assertNull($this->draft());

    // Export, lose the setting, import: it is back.
    $this->copyConfig($this->container->get('config.storage'), $this->container->get('config.storage.sync'));
    $template->unsetThirdPartySetting('canvas_metatag', 'values')->save();
    self::assertNotContains('canvas_metatag', $this->template()->getDependencies()['module'] ?? []);
    $this->configImporter()->import();
    self::assertSame($values, $this->stored($this->template()));
    self::assertEntityIsValid($this->template());
  }

  /**
   * This change's keys travel in the draft and publish as valid config.
   *
   * Template-seo "A type may set other tags and a stop date".
   */
  public function testTags(): void {
    $byline = [
      'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_byline␞␟value', 'sourceType' => 'entity-field'],
    ];
    // The stop date follows a date field, as its link menu offers it.
    $end = NULL;
    foreach ($this->container->get(Sources::class)->vocabulary('article') as $expression => $row) {
      if ($row['label'] === 'End date' && in_array('date', $row['kinds'], TRUE)) {
        $end = ['source' => ['expression' => $expression, 'sourceType' => 'entity-field']];
        break;
      }
    }
    self::assertNotNull($end);
    $values = [
      'expires' => $end,
      'robots' => ['ai_answers' => 'own', 'ai_training' => 'deny', 'max_video_preview' => 30, 'noimageindex' => TRUE],
      'tags' => [
        ['attr' => 'name', 'element' => 'meta', 'key' => 'fediverse:creator', 'value' => $byline],
        [
          'attr' => 'name',
          'element' => 'meta',
          'key' => 'citation_title',
          'value' => ['parts' => [['fact' => 'title'], ['text' => ' – '], $byline]],
        ],
        [
          'attr' => 'rel',
          'element' => 'link',
          'key' => 'alternate',
          'type' => 'application/rss+xml',
          'value' => ['text' => '/journal/feed.xml'],
        ],
        ['attr' => 'name', 'element' => 'meta', 'key' => 'dcterms.rights', 'off' => TRUE],
      ],
    ];
    self::assertSame(Response::HTTP_OK, $this->put($values, self::EDITOR)->getStatusCode());
    // Not published: visitors get none of it, the editor's previews do.
    $resolver = $this->container->get(Resolver::class);
    self::assertNotContains('citation_title', array_column($resolver->resolve($this->node)['head']['meta'], 'name'));
    self::assertContains('citation_title', array_column($resolver->resolve($this->node, TRUE)['head']['meta'], 'name'));

    $response = $this->makePublishAllRequest();
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());
    self::assertSame($values, $this->stored($this->template()));
    self::assertEntityIsValid($this->template());
    $meta = array_column($resolver->resolve($this->container->get('entity_type.manager')->getStorage('node')->loadUnchanged($this->node->id()))['head']['meta'], 'content', 'name');
    self::assertSame('Ada Writer', $meta['fediverse:creator']);
    self::assertSame('Hello – Ada Writer', $meta['citation_title']);
    self::assertStringContainsString('unavailable_after:2030-06-19T23:59', $meta['robots']);
  }

  /**
   * A row whose stored link is broken, sent back, keeps its place.
   *
   * Other-tags "A refused row keeps the saved one": a stored source is kept
   * wherever its row is sent, with the rows around it in their order (how a
   * row refused on write is carried is ApiCarryTest).
   */
  public function testStoredRowKeepsItsPlace(): void {
    $gone = [
      'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_gone␞␟value', 'sourceType' => 'entity-field'],
    ];
    $row = static fn (string $key, array $value): array => [
      'attr' => 'name',
      'element' => 'meta',
      'key' => $key,
      'value' => $value,
    ];
    $values = [
      'tags' => [
        $row('citation_title', ['text' => 'First']),
        $row('fediverse:creator', $gone),
        $row('dcterms.rights', ['text' => 'Third']),
      ],
    ];
    $this->template()->setThirdPartySetting('canvas_metatag', 'values', $values)->save();
    // Sent back with another change, so that there is a draft to read.
    $values['title_end'] = ['text' => 'Blog'];
    $response = $this->put($values, self::EDITOR);
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());
    self::assertSame($values, self::decodeResponse($response)['values']);
    $draft = $this->draft();
    self::assertNotNull($draft);
    self::assertSame($values, $this->stored($draft));

    // A row may not link to a missing field that was never stored.
    $values['tags'][1] = $row('citation_author', [
      'source' => ['expression' => 'ℹ︎␜entity:node:article␝field_never␞␟value', 'sourceType' => 'entity-field'],
    ]);
    $response = $this->put($values, self::EDITOR);
    self::assertSame(422, $response->getStatusCode());
    self::assertSame(['tags.1.value'], array_keys(self::decodeResponse($response)['error']['fields']));
  }

  /**
   * A composition is valid configuration, also with a broken field in it.
   *
   * Template-seo "A composition": published through Canvas, exported and
   * imported, the space between two fields kept.
   */
  public function testComposition(): void {
    foreach (['field_first' => 'First name', 'field_last' => 'Last name'] as $name => $label) {
      FieldStorageConfig::create(['field_name' => $name, 'entity_type' => 'node', 'type' => 'string'])->save();
      FieldConfig::create(['field_name' => $name, 'entity_type' => 'node', 'bundle' => 'article', 'label' => $label])->save();
    }
    $field = static fn (string $name): array => [
      'source' => ['expression' => "ℹ︎␜entity:node:article␝{$name}␞␟value", 'sourceType' => 'entity-field'],
    ];
    $values = ['title' => ['parts' => [$field('field_first'), ['text' => ' '], $field('field_last')]]];
    self::assertSame(Response::HTTP_OK, $this->put($values, self::EDITOR)->getStatusCode());
    FieldConfig::loadByName('node', 'article', 'field_last')?->delete();
    $this->container->get('cache.static')->deleteAll();
    $response = $this->makePublishAllRequest();
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());
    self::assertSame($values, $this->stored($this->template()));
    self::assertEntityIsValid($this->template());

    $this->copyConfig($this->container->get('config.storage'), $this->container->get('config.storage.sync'));
    $this->template()->unsetThirdPartySetting('canvas_metatag', 'values')->save();
    $this->configImporter()->import();
    self::assertSame($values, $this->stored($this->template()));
    self::assertSame([' '], array_column($this->template()->getThirdPartySetting('canvas_metatag', 'values')['title']['parts'], 'text'));
    self::assertEntityIsValid($this->template());
  }

  /**
   * A malformed composition fails validation at its path.
   *
   * Template-seo "A malformed composition": Canvas's and recipes' validation
   * of the template refuse it, naming the path.
   */
  public function testMalformedComposition(): void {
    $title = static fn (array $parts): array => ['title' => ['parts' => $parts]];
    $fact = ['fact' => 'title'];
    $base = 'third_party_settings.canvas_metatag.values.title';
    foreach ([
      'a part with two keys' => [$title([$fact, ['text' => 'a', 'fact' => 'site']]), "$base.parts.1"],
      'nested parts' => [$title([$fact, ['parts' => [$fact]]]), "$base.parts.1.parts"],
      'no parts' => [$title([]), $base],
      'nine fields' => [$title(array_fill(0, 9, $fact)), $base],
      'an image in a part' => [$title([$fact, ['fact' => 'image']]), "$base.parts.1.fact"],
      'two keys in a value' => [['title' => ['text' => 'a', 'fact' => 'title']], $base],
    ] as $case => [$values, $path]) {
      $template = $this->template()->setThirdPartySetting('canvas_metatag', 'values', $values);
      $paths = array_map(static fn ($violation): string => $violation->getPropertyPath(), iterator_to_array($template->getTypedData()->validate()));
      self::assertContains($path, $paths, "$case: " . implode(', ', $paths));
    }
  }

  /**
   * Only the full template of a node type has SEO settings.
   */
  public function testOtherTemplates(): void {
    ContentTemplate::create([
      'content_entity_type_id' => 'node',
      'content_entity_type_bundle' => 'article',
      'content_entity_type_view_mode' => 'teaser',
      'component_tree' => [],
      'status' => FALSE,
    ])->save();
    $teaser = ContentTemplate::load('node.article.teaser');
    self::assertInstanceOf(ContentTemplate::class, $teaser);
    $response = $this->put(self::VALUES, self::EDITOR, template: $teaser);
    self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
    self::assertSame('not_found', self::decodeResponse($response)['error']['code']);
    self::assertTrue($this->autoSave()->getAutoSaveEntity($teaser, TRUE)->isEmpty());

    $response = $this->request(Request::create('/canvas-metatag/api/draft/content_template/' . self::ID, 'PUT', content: (string) json_encode([
      'values' => self::VALUES,
      'auto_saves' => [],
    ])));
    self::assertSame(Response::HTTP_BAD_REQUEST, $response->getStatusCode());
    self::assertNull($this->draft());
  }

  /**
   * The Canvas auto-save manager of the current container.
   */
  private function autoSave(): AutoSaveManager {
    return $this->container->get(AutoSaveManager::class);
  }

  /**
   * The stored template, without configuration overrides.
   */
  private function template(): ContentTemplate {
    $storage = $this->container->get('entity_type.manager')->getStorage(ContentTemplate::ENTITY_TYPE_ID);
    \assert($storage instanceof ConfigEntityStorageInterface);
    $template = $storage->loadOverrideFree(self::ID);
    \assert($template instanceof ContentTemplate);
    return $template;
  }

  /**
   * The setting of a stored template, read the way the resolver reads it.
   */
  private function stored(ContentTemplate $template): array {
    return Values::clean($template->getThirdPartySetting('canvas_metatag', 'values', []), 'template', NULL)[0];
  }

  /**
   * The template's draft entity, read from the store.
   */
  private function draft(): ?ContentTemplate {
    $entity = $this->autoSave()->getAutoSaveEntity($this->template(), TRUE)->entity;
    \assert($entity === NULL || $entity instanceof ContentTemplate);
    return $entity;
  }

  /**
   * Sends our draft write.
   *
   * @param array $values
   *   The whole values object.
   * @param string $client
   *   The client instance id.
   * @param array|null $auto_saves
   *   The editor's auto-save map; by default what the server holds right now.
   * @param \Drupal\canvas\Entity\ContentTemplate|null $template
   *   The template to write to; by default the article's full template.
   */
  private function put(array $values, string $client, ?array $auto_saves = NULL, ?ContentTemplate $template = NULL): Response {
    $template ??= $this->template();
    return $this->request(Request::create('/canvas-metatag/api/draft/content_template/' . $template->id(), 'PUT', content: (string) json_encode([
      'values' => (object) $values,
      'client_instance_id' => $client,
      'auto_saves' => $auto_saves ?? [AutoSaveManager::getAutoSaveKey($template) => $this->autoSave()->getClientAutoSaveData($template)],
    ])));
  }

  /**
   * The editor's template layout GET, with the article as the preview entity.
   */
  private function getLayout(): array {
    return self::decodeResponse($this->request(Request::create($this->layoutUrl())));
  }

  /**
   * An editor save of the template: a whole-tree POST or a component PATCH.
   */
  private function layoutRequest(string $method, array $body, array $auto_saves, string $client): Request {
    $request = Request::create($this->layoutUrl(), $method, content: (string) json_encode($body + [
      'autoSaves' => $auto_saves,
      'clientInstanceId' => $client,
    ]));
    $request->headers->set('Content-Type', 'application/json');
    return $request;
  }

  /**
   * The template layout route, with the article as the preview entity.
   */
  private function layoutUrl(): string {
    return '/canvas/api/v0/layout-content-template/' . self::ID . '/' . $this->node->id();
  }

}
