<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\canvas\Entity\Page;
use Drupal\canvas_metatag\Hook\CanvasMetatagHooks;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Cache\CacheableDependencyInterface;
use Drupal\Core\Routing\RouteObjectInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Tests\canvas\Kernel\CanvasKernelTestBase;
use Drupal\Tests\canvas\Kernel\Traits\RequestTrait;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\Routing\Route;

/**
 * Who may read and write a page's stored SEO field.
 *
 * Seo-access "The stored overrides are not public" and "Writing the stored
 * overrides through an API needs the edit permission". Canvas's publish
 * stays open: PageDraftTest::testPublish.
 */
#[RunTestsInSeparateProcesses]
#[CoversClass(CanvasMetatagHooks::class)]
#[Group('canvas_metatag')]
final class SeoAccessTest extends CanvasKernelTestBase {

  use RequestTrait;
  use UserCreationTrait;

  private const STORED = '{"title":{"text":"Before"}}';
  private const SENT = '{"canonical":{"text":"https://elsewhere.example/"}}';

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    ...CanvasKernelTestBase::CANVAS_KERNEL_TEST_MINIMAL_MODULES,
    'serialization',
    'jsonapi',
    'canvas_metatag',
  ];

  /**
   * The page whose field is read and written.
   */
  private Page $page;

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('path_alias');
    $this->installEntitySchema(Page::ENTITY_TYPE_ID);
    $this->installConfig(['canvas_metatag']);
    $this->config('jsonapi.settings')->set('read_only', FALSE)->save();
    // Burn uid 1, which bypasses access checks.
    $this->createUser();
    $this->page = Page::create(['title' => 'Pricing', 'status' => TRUE, 'canvas_metatag' => self::STORED]);
    $this->page->save();
  }

  /**
   * Reading the field needs either SEO permission, cached per permissions.
   */
  public function testStoredFieldIsNotPublic(): void {
    $access = function (array $permissions): AccessResultInterface {
      $account = $this->createUser([Page::EDIT_PERMISSION, ...$permissions]);
      return $this->page->get('canvas_metatag')->access('view', $account, TRUE);
    };
    $none = $access([]);
    self::assertTrue($none->isForbidden());
    self::assertInstanceOf(CacheableDependencyInterface::class, $none);
    self::assertContains('user.permissions', $none->getCacheContexts());
    self::assertTrue($access(['edit canvas metatag'])->isAllowed());
    self::assertTrue($access(['administer canvas metatag'])->isAllowed());
  }

  /**
   * JSON:API and REST writes of the field need the edit permission.
   *
   * The same request without the field, and Canvas's publish, are open.
   */
  public function testApiWritesNeedPermission(): void {
    $editor = $this->createUser([Page::EDIT_PERMISSION]);
    $this->setCurrentUser($editor);
    self::assertSame(Response::HTTP_FORBIDDEN, $this->answer($this->patch(...), ['canvas_metatag' => self::SENT]));
    self::assertSame(self::STORED, $this->stored()->get('canvas_metatag')->value);

    $response = $this->patch(['title' => 'Plans']);
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());
    self::assertSame('Plans', $this->stored()->label());

    $this->setCurrentUser($this->createUser([Page::EDIT_PERMISSION, 'edit canvas metatag']));
    $response = $this->patch(['canvas_metatag' => self::SENT]);
    self::assertSame(Response::HTTP_OK, $response->getStatusCode(), (string) $response->getContent());
    self::assertSame(self::SENT, $this->stored()->get('canvas_metatag')->value);

    // Core REST gives every resource route this default.
    $rest = new Route('/canvas_page/{canvas_page}', ['_rest_resource_config' => 'entity.canvas_page']);
    self::assertTrue($this->editAccess($rest, 'rest.entity.canvas_page.PATCH', $editor)->isForbidden());
    $admin = $this->createUser([Page::EDIT_PERMISSION, 'edit canvas metatag']);
    self::assertFalse($this->editAccess($rest, 'rest.entity.canvas_page.PATCH', $admin)->isForbidden());

    $publish = $this->container->get('router.route_provider')->getRouteByName('canvas.api.auto-save.post');
    self::assertFalse($this->editAccess($publish, 'canvas.api.auto-save.post', $editor)->isForbidden());
  }

  /**
   * Sends a JSON:API PATCH of the page's attributes.
   */
  private function patch(array $attributes): Response {
    $document = [
      'data' => [
        'type' => 'canvas_page--canvas_page',
        'id' => $this->page->uuid(),
        'attributes' => $attributes,
      ],
    ];
    $request = Request::create('/jsonapi/canvas_page/canvas_page/' . $this->page->uuid(), 'PATCH', content: (string) json_encode($document));
    $request->headers->set('Content-Type', 'application/vnd.api+json');
    $request->headers->set('Accept', 'application/vnd.api+json');
    return $this->request($request);
  }

  /**
   * The status a request answers with, also when it throws.
   *
   * The test's kernel passes exceptions on instead of answering with them.
   */
  private function answer(callable $send, array $attributes): int {
    try {
      return $send($attributes)->getStatusCode();
    }
    catch (HttpExceptionInterface $e) {
      return $e->getStatusCode();
    }
  }

  /**
   * The page as stored.
   */
  private function stored(): Page {
    $page = $this->container->get('entity_type.manager')->getStorage(Page::ENTITY_TYPE_ID)->loadUnchanged($this->page->id());
    \assert($page instanceof Page);
    return $page;
  }

  /**
   * Field edit access to the page's SEO field on a route.
   */
  private function editAccess(Route $route, string $name, AccountInterface $account): AccessResultInterface {
    $request = Request::create('/');
    $request->attributes->set(RouteObjectInterface::ROUTE_OBJECT, $route);
    $request->attributes->set(RouteObjectInterface::ROUTE_NAME, $name);
    $stack = $this->container->get(RequestStack::class);
    $stack->push($request);
    try {
      return $this->stored()->get('canvas_metatag')->access('edit', $account, TRUE);
    }
    finally {
      $stack->pop();
    }
  }

}
