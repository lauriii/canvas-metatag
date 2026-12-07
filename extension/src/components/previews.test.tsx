import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SearchSkeleton } from './Previews';

describe('the search result while it loads', () => {
  it('shows the host and waits for the rest of the address', () => {
    // The loaded result may show the page's trail there: no path segment
    // appears that the trail then replaces.
    const html = renderToStaticMarkup(<SearchSkeleton host="www.example.com" description="Plans for teams." />);
    const address = html.match(/<div class="seo-result-address">(.*?)<\/div>/)?.[1] ?? '';
    expect(address).toContain('www.example.com');
    expect(address).toContain('seo-sk');
    expect(address).not.toContain('›');
    // Without a host, nothing at all.
    expect(renderToStaticMarkup(<SearchSkeleton host="" />)).not.toContain('seo-sk" style="width:96px');
  });
});
