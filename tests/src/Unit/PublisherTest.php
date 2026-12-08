<?php

declare(strict_types=1);

namespace Drupal\Tests\canvas_metatag\Unit;

use Drupal\canvas_metatag\Publisher;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;

/**
 * Which links may be the publisher's profiles.
 *
 * Site-seo "Profiles and email can follow the site's components": links on a
 * registrable domain of the site's own hosts and mailto: links are never
 * offered; only a page on a listed host is ticked; a ticked link that moves
 * to a partner's site is dropped (design D2).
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

  /**
   * A ticked link ships while it is a profile or on a host ticked by hand.
   */
  public function testShips(): void {
    $listed = self::listed();
    self::assertTrue(Publisher::ships(['url' => "https://$listed/humanify", 'profile' => TRUE], []));
    // Moved to a partner's site: dropped.
    self::assertFalse(Publisher::ships(['url' => 'https://partner-agency.example.net/', 'profile' => FALSE], []));
    // A host the administrator ticked by hand stays, whatever its path.
    self::assertTrue(Publisher::ships(['url' => 'https://social.example.org/@humanify', 'profile' => FALSE], ['social.example.org']));
    self::assertFalse(Publisher::ships(['url' => 'https://partner-agency.example.net/', 'profile' => FALSE], ['social.example.org']));
    // A host written in Unicode ships when the dialog ticked it, as browsers
    // read it, in punycode.
    self::assertTrue(Publisher::ships(['url' => 'https://bücher.example/humanify', 'profile' => FALSE], ['xn--bcher-kva.example']));
  }

  /**
   * An editor who may not change Site reads only what the identity follows.
   *
   * The followed links, with the component's label kept in the payload; no
   * other component, link or legal name.
   */
  public function testFollowed(): void {
    $link = fn (string $prop, string $url, ?string $email = NULL): array => [
      'prop' => $prop,
      'url' => $url,
      'profile' => $email === NULL,
      'offered' => $email === NULL,
      'email' => $email,
    ];
    $footer = [
      'source' => 'region',
      'uuid' => 'f1',
      'label' => 'Footer',
      'links' => [
        $link('first', 'https://social.example.com/humanify'),
        $link('second', 'https://videos.example.org/humanify'),
        $link('mail', 'mailto:hello@humanify.example', 'hello@humanify.example'),
      ],
      'legal' => 'Humanify Oy',
    ];
    $header = ['uuid' => 'h1', 'label' => 'Header'] + $footer;
    $other = ['uuid' => 'o1', 'label' => 'Other'] + $footer;
    $links = [
      'same_as' => ['links' => [['source' => 'region', 'uuid' => 'f1', 'prop' => 'first']]],
      'email' => ['source' => 'region', 'uuid' => 'f1', 'prop' => 'mail'],
    ];
    self::assertSame([
      [
        'links' => [$footer['links'][0], $footer['links'][2]],
        'legal' => NULL,
        'source' => 'region',
        'uuid' => 'f1',
        'label' => 'Footer',
      ],
    ], Publisher::followed([$header, $footer], $links));
    // A followed component whose links are gone keeps its label.
    self::assertSame([['links' => [], 'legal' => NULL] + $footer], Publisher::followed([['links' => []] + $footer], $links));
    self::assertSame([], Publisher::followed([$header, $footer], []));
    // Profiles that follow links in two components: each gives only its
    // followed link.
    $two = [
      'same_as' => [
        'links' => [
          ['source' => 'region', 'uuid' => 'h1', 'prop' => 'second'],
          ['source' => 'region', 'uuid' => 'f1', 'prop' => 'first'],
        ],
      ],
    ];
    self::assertSame([
      ['links' => [$footer['links'][1]], 'legal' => NULL] + $header,
      ['links' => [$footer['links'][0]], 'legal' => NULL] + $footer,
    ], Publisher::followed([$header, $other, $footer], $two));
  }

}
