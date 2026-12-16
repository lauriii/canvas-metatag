<?php

declare(strict_types=1);

namespace Drupal\canvas_metatag\Hook;

use Drupal\canvas_metatag\Publisher;
use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Hook\Attribute\Hook;

/**
 * Keeps identity values linked to the site's components up to date.
 *
 * A save of the front page, of a page region, of a page variant, of a
 * content template or of anything else they were read from (an entity a
 * link follows) reads them again; heads are invalidated only when they
 * changed (Publisher).
 *
 * @internal
 */
final class PublisherHooks {

  public function __construct(
    private readonly Publisher $publisher,
  ) {}

  /**
   * Implements hook_entity_insert(), hook_entity_update(), hook_entity_delete().
   */
  #[Hook('entity_insert')]
  #[Hook('entity_update')]
  #[Hook('entity_delete')]
  public function save(EntityInterface $entity): void {
    // Nothing follows a component: no save needs a look at the front page.
    if ($this->publisher->links() === []) {
      return;
    }
    // The chrome, and the content template a node front page renders with.
    $chrome = in_array($entity->getEntityTypeId(), ['page_region', 'page_variant', 'content_template'], TRUE);
    if ($chrome || $this->publisher->readFrom($entity) || ($entity instanceof ContentEntityInterface && $this->publisher->isFront($entity))) {
      $this->publisher->refresh();
    }
  }

}
