<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\Publisher;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;

/**
 * Which links Site may suggest as the publisher's profiles.
 *
 * Site-seo "Site suggests profiles from the site's own links": links on a
 * registrable domain of the site's own hosts, addresses by number, a
 * network's own home page and mailto: links are never suggested; only a
 * page on a listed host is.
 */
#[CoversClass(Publisher::class)]
#[Group('canvas_metatag')]
final class PublisherTest extends UnitTestCase {

  /**
   * The first listed profile host: the test names none itself.
   */
  private static function listed(): string {
    return json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/data/profile-hosts.json'), TRUE)['hosts'][0];
  }

  /**
   * Links on the site, its subdomains and frontends are never offered.
   */
  public function testOffered(): void {
    $hosts = ['www.humanify.example', 'shop.example.co.uk', 'front.studio.example', 'www.abc.fi', 'shop.xyz.de'];
    foreach ([
      'https://www.humanify.example/about',
      // A short name under a country's suffix is the site's own domain.
      'https://abc.fi/about',
      'https://xyz.de/x',
      // An address by number, and a network's own home page.
      'http://192.0.2.1/humanify',
      'http://[2001:db8::1]/humanify',
      'https://' . self::listed(),
      'https://www.' . self::listed() . '/',
      'https://humanify.example/',
      'https://blog.humanify.example/post',
      'http://example.co.uk/',
      'https://shop.example.co.uk/basket',
      'https://studio.example/',
      'https://cdn.front.studio.example/x',
      'mailto:hello@humanify.example',
      '/privacy',
      'internal:/privacy',
    ] as $url) {
      self::assertFalse(Publisher::offered($url, $hosts), $url);
    }
    foreach ([
      'https://partner-agency.example.net/',
      'https://other.co.uk/',
      'https://def.fi/',
      'https://' . self::listed() . '/humanify',
    ] as $url) {
      self::assertTrue(Publisher::offered($url, $hosts), $url);
    }
    // Hosts are compared in lower case and punycode, whichever way each is
    // written.
    self::assertFalse(Publisher::offered('https://xn--bcher-kva.example/x', ['bücher.example']));
    self::assertFalse(Publisher::offered('https://bücher.example/x', ['www.xn--bcher-kva.example']));
    self::assertFalse(Publisher::offered('https://shop.example/x', ['WWW.Shop.Example']));
    self::assertTrue(Publisher::offered('https://xn--bcher-kva.example/x', ['buecher.example']));
  }

  /**
   * A page on a listed host, or a subdomain of one, is a profile.
   */
  public function testProfile(): void {
    $listed = self::listed();
    self::assertTrue(Publisher::isProfile("https://$listed/humanify"));
    self::assertTrue(Publisher::isProfile("https://www.$listed/company/humanify/"));
    self::assertTrue(Publisher::isProfileHost("https://fi.$listed/"));
    // A network's own home page is the network.
    self::assertFalse(Publisher::isProfile("https://www.$listed"));
    self::assertFalse(Publisher::isProfile("https://$listed/"));
    // A look-alike host is not a subdomain of a listed one.
    self::assertFalse(Publisher::isProfileHost("https://not$listed/humanify"));
    self::assertFalse(Publisher::isProfile('https://partner-agency.example.net/humanify'));
  }

}
