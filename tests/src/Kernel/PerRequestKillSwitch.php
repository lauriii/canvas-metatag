<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Kernel;

use Drupal\Core\PageCache\ResponsePolicy\KillSwitch;

/**
 * Core's page cache kill switch, for a process that handles many requests.
 *
 * Once triggered, core's switch stays on for the life of the container,
 * which is right when one process serves one request. A kernel test sends
 * many through the same container: after one failing request, both page
 * caches would refuse every later one.
 *
 * @see \Drupal\Tests\canvas_metatag\Kernel\SeoFixtureTrait::allowPageCaches()
 * @see \Drupal\Tests\canvas_metatag\Kernel\PerRequestPageCache::handle()
 */
final class PerRequestKillSwitch extends KillSwitch {

  /**
   * Turns the switch off, as the start of a request does in production.
   */
  public function reset(): void {
    $this->kill = FALSE;
  }

}
