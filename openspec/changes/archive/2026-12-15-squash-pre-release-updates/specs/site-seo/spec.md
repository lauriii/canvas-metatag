## REMOVED Requirements

### Requirement: Upgraded sites keep their site image

**Reason**: Only development copies stored a site image before the sharing
choice existed. No release did. The update that chose "Use this image" for
them is deleted and listed in `canvas_metatag_removed_post_updates()`.

**Migration**: None for released sites. A new site shares a card made from
the title ("The identity holds the sharing choices"). Configuration without
a stored choice still reads as the site's image where one is set.
