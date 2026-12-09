<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\Page;
use Drupal\canvas\Extension\CanvasExtensionPluginManager;
use Drupal\canvas_metatag\Hook\CanvasMetatagHooks;
use Drupal\Core\Extension\ThemeInstallerInterface;
use Drupal\Core\Form\FormBuilderInterface;
use Drupal\Core\Form\FormState;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\canvas\Traits\GenerateComponentConfigTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Canvas's Page data points an SEO editor to the SEO dialog.
 *
 * Page-seo "Page data points to the SEO dialog": no input in sight for a
 * value the dialog edits, one line and "Open SEO". The form is Canvas's: each
 * key read here is one Canvas could rename (ARCHITECTURE.md §11).
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(CanvasMetatagHooks::class)]
#[Group('canvas_metatag')]
final class PageDataFormTest extends CanvasKernelTestBase {

  use GenerateComponentConfigTrait;
  use RequestTrait;
  use SeoFixtureTrait;
  use UserCreationTrait;

  private const EDITOR = ['access content', 'view media', Page::EDIT_PERMISSION];
  private const CLIENT = '0b6c7f0e-6c1f-4a53-9f0b-1c2f3d4e5a6b';

  /**
   * Whether Canvas lists no SEO extension.
   */
  private bool $withoutExtension = FALSE;

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'canvas_test_sdc',
    'node',
    'field',
    'canvas_metatag',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->setUpSite();
    $this->generateComponentConfig();
    // The theme Canvas renders its forms with.
    $this->container->get(ThemeInstallerInterface::class)->install(['canvas_stark']);
  }

  /**
   * An SEO editor's Page data of a page without an image of its own.
   */
  public function testSeoEditor(): void {
    $page = $this->createPage();
    $this->setUpCurrentUser(permissions: [...self::EDITOR, 'edit canvas metatag']);
    $section = $this->form($page)['seo_settings'];

    self::assertSame('container', $section['#type']);
    self::assertContains('canvas-metatag-page-seo', $section['#attributes']['class']);
    self::assertContains('canvas_metatag/open-seo', $section['#attached']['library']);
    // What Canvas's own Extensions button opens the dialog with.
    $entry = json_decode($section['open']['#attributes']['data-canvas-metatag-extension'], TRUE, flags: JSON_THROW_ON_ERROR);
    self::assertSame(['id', 'name', 'description', 'icon', 'url', 'type', 'api_version'], array_keys($entry));
    self::assertSame('canvas_metatag', $entry['id']);
    self::assertMatchesRegularExpression('#/extension/index\.html(\?|$)#', $entry['url']);
    // The description and the empty image stay in the form, out of sight.
    self::assertSame('hidden', $section['description']['#attributes']['hidden']);
    self::assertNotFalse($section['description']['#access'] ?? TRUE);
    self::assertNotFalse($section['description']['widget'][0]['value']['#access'] ?? TRUE);
    self::assertSame('hidden', $section['image']['#attributes']['hidden']);
    self::assertNotFalse($section['image']['#access'] ?? TRUE);

    $html = $this->html($page);
    self::assertSame(1, $this->found($html, '//*[contains(@class, "canvas-metatag-page-seo")]//p[normalize-space()="Search and sharing settings for this page are in SEO."]'));
    self::assertSame(1, $this->found($html, '//button[@type="button" and contains(@class, "canvas-metatag-page-seo__open") and normalize-space()="Open SEO" and @data-canvas-metatag-extension]'));
    // The id the description input names when it shows again (open-seo.js).
    self::assertSame(1, $this->found($html, '//p[@id="canvas-metatag-page-seo-where" and contains(@class, "canvas-metatag-page-seo__where")]'));
    // A non-empty value: Canvas hands the attribute's text to React, which
    // drops an empty `hidden`.
    self::assertSame(1, $this->found($html, '//*[@hidden="hidden"]//textarea[@name="description[0][value]"]'));
    self::assertSame(1, $this->found($html, '//*[@hidden="hidden"]//fieldset[contains(normalize-space(), "Image")]'));
    self::assertStringNotContainsString('SEO settings', $html);
    self::assertStringNotContainsString('Shared when no image is chosen in SEO.', $html);

    // Canvas still saves the description it is handed.
    self::assertContains('description[0][value]', array_keys($this->layout($page)['entity_form_fields']));
  }

  /**
   * A page with an image of its own keeps the input until it is removed.
   */
  public function testOwnImage(): void {
    $media = $this->createImage('Hero');
    $page = $this->createPage(['image' => $media->id()]);
    $this->setUpCurrentUser(permissions: [...self::EDITOR, 'edit canvas metatag']);
    $section = $this->form($page)['seo_settings'];
    self::assertArrayNotHasKey('hidden', $section['image']['#attributes'] ?? []);
    self::assertSame(1, $this->found($this->html($page), '//fieldset[not(ancestor::*[@hidden]) and contains(normalize-space(), "Shared when no image is chosen in SEO.")]'));

    // The media library's Remove rebuilds the form from an entity that has
    // lost the image: the input stays, so that the removal is saved.
    $loaded = Page::load($page->id());
    self::assertInstanceOf(Page::class, $loaded);
    $form_object = $this->container->get('entity_type.manager')->getFormObject(Page::ENTITY_TYPE_ID, 'default')->setEntity($loaded);
    $form_state = new FormState();
    $form_builder = $this->container->get(FormBuilderInterface::class);
    $form = $form_builder->buildForm($form_object, $form_state);
    $loaded->set('image', NULL);
    // Posted, as the media library's AJAX is: Drupal caches no form on GET.
    $form_state->setRequestMethod('POST');
    $form = $form_builder->rebuildForm($form_object->getFormId(), $form_state, $form);
    self::assertArrayNotHasKey('hidden', $form['seo_settings']['image']['#attributes'] ?? []);
    self::assertSame('Shared when no image is chosen in SEO.', (string) $form['seo_settings']['image']['widget']['#description']);

    // Removed and saved: out of sight the next time Page data is built.
    $page->set('image', NULL)->save();
    self::assertSame('hidden', $this->form($page)['seo_settings']['image']['#attributes']['hidden']);
  }

  /**
   * A reference to deleted media is no image, and the next save drops it.
   */
  public function testDeletedImage(): void {
    $media = $this->createImage('Gone');
    $page = $this->createPage(['image' => $media->id()]);
    $media->delete();
    $this->container->get('entity_type.manager')->getStorage(Page::ENTITY_TYPE_ID)->resetCache();
    $this->setUpCurrentUser(permissions: [...self::EDITOR, 'edit canvas metatag']);
    $section = $this->form($page)['seo_settings'];
    self::assertSame('hidden', $section['image']['#attributes']['hidden']);
    self::assertNotFalse($section['image']['#access'] ?? TRUE);

    // Any save of the page, here a description handed over by the dialog,
    // drops the reference, so the draft passes Canvas's publish validation.
    // The hidden description input still carries the description.
    $draft = $this->save($page, ['description[0][value]' => 'Handed over by the dialog.']);
    self::assertSame('Handed over by the dialog.', $draft->get('description')->value);
    self::assertNull($draft->get('image')->target_id);
    self::assertCount(0, $draft->validate());
  }

  /**
   * Without Canvas's SEO extension, Page data is as Canvas builds it.
   */
  public function testWithoutExtension(): void {
    $this->withoutExtension = TRUE;
    $this->container->get(CanvasExtensionPluginManager::class)->clearCachedDefinitions();
    $page = $this->createPage();
    $this->setUpCurrentUser(permissions: [...self::EDITOR, 'edit canvas metatag']);
    $section = $this->form($page)['seo_settings'];
    self::assertSame('details', $section['#type']);
    self::assertArrayNotHasKey('hidden', $section['description']['#attributes'] ?? []);
    self::assertArrayNotHasKey('hidden', $section['image']['#attributes'] ?? []);
    self::assertFalse($section['serp_preview']['#access']);
    self::assertArrayNotHasKey('open', $section);
    self::assertStringNotContainsString('canvas-metatag-page-seo', $this->html($page));
  }

  /**
   * Implements hook_canvas_extension_info_alter().
   */
  #[Hook('canvas_extension_info_alter')]
  public function canvasExtensionInfoAlter(array &$definitions): void {
    if ($this->withoutExtension) {
      unset($definitions['canvas_metatag']);
    }
  }

  /**
   * Without the permission, Page data is as Canvas builds it.
   */
  public function testWithoutPermission(): void {
    $page = $this->createPage();
    $this->setUpCurrentUser(permissions: self::EDITOR);
    $section = $this->form($page)['seo_settings'];
    self::assertSame('details', $section['#type']);
    self::assertSame('SEO settings', (string) $section['#title']);
    self::assertNotFalse($section['description']['#access'] ?? TRUE);
    self::assertArrayNotHasKey('hidden', $section['description']['#attributes'] ?? []);
    self::assertNotFalse($section['image']['#access'] ?? TRUE);
    self::assertArrayNotHasKey('hidden', $section['image']['#attributes'] ?? []);
    self::assertFalse($section['serp_preview']['#access']);
    self::assertArrayNotHasKey('line', $section);
    self::assertArrayNotHasKey('open', $section);

    $html = $this->html($page);
    self::assertStringNotContainsString('canvas-metatag-page-seo', $html);
    self::assertSame(0, $this->found($html, '//*[@hidden]//textarea[@name="description[0][value]"]'));
    // The page has no image: its input is in sight all the same.
    self::assertGreaterThan(0, $this->found($html, '//fieldset[contains(normalize-space(), "Image")]'));
    self::assertSame(0, $this->found($html, '//*[@hidden]//fieldset[contains(normalize-space(), "Image")]'));
  }

  /**
   * Auto-saves the page as the editor does, with changed Page data values.
   *
   * @return \Drupal\canvas\Entity\Page
   *   The page's draft.
   */
  private function save(Page $page, array $values): Page {
    $layout = $this->layout($page);
    $layout['entity_form_fields'] = $values + $layout['entity_form_fields'];
    unset($layout['isNew'], $layout['isPublished'], $layout['html'], $layout['hasUnsavedStatusChange'], $layout['translations']);
    $request = Request::create("/canvas/api/v0/layout/canvas_page/{$page->id()}", 'POST', content: (string) json_encode(['clientInstanceId' => self::CLIENT] + $layout));
    $request->headers->set('Content-Type', 'application/json');
    self::assertSame(Response::HTTP_OK, $this->request($request)->getStatusCode());
    $draft = $this->container->get(AutoSaveManager::class)->getAutoSaveEntity($page, TRUE)->entity;
    self::assertInstanceOf(Page::class, $draft);
    return $draft;
  }

  /**
   * Canvas's page form for the current user, as a render array.
   */
  private function form(Page $page): array {
    $loaded = Page::load($page->id());
    self::assertInstanceOf(Page::class, $loaded);
    return $this->container->get('entity.form_builder')->getForm($loaded);
  }

  /**
   * The Page data form's HTML, as the editor fetches it.
   */
  private function html(Page $page): string {
    $response = self::decodeResponse($this->request(Request::create("/canvas/api/v0/form/content-entity/canvas_page/{$page->id()}/default")));
    self::assertIsString($response['html']);
    return $response['html'];
  }

  /**
   * The editor's layout GET.
   */
  private function layout(Page $page): array {
    return self::decodeResponse($this->request(Request::create("/canvas/api/v0/layout/canvas_page/{$page->id()}")));
  }

  /**
   * How many elements of an HTML fragment an XPath expression finds.
   */
  private function found(string $html, string $xpath): int {
    $document = new \DOMDocument();
    @$document->loadHTML('<?xml encoding="utf-8"?><body>' . $html . '</body>');
    $found = (new \DOMXPath($document))->query($xpath);
    self::assertNotFalse($found);
    return $found->length;
  }

}
