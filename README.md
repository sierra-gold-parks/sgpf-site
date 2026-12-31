# Sierra Gold Parks Foundation website

A static copy of the foundation's WordPress site, published with GitHub Pages. No WordPress, database or plugins.

Every page keeps its old address: `site/about/index.html` is `/about/`, `site/event/<name>/index.html` is `/event/<name>/`. The page markup, styles and scripts are the ones WordPress produced (Enfold theme and The Events Calendar), so it looks and moves the same.

## Where things are
| Path | What it is |
|---|---|
| `site/` | The website, exactly as published |
| `site/data/events.json` | All events. The events list, month calendar and calendar files (.ics) are made from this |
| `site/data/search.json` | What the site search looks through |
| `site/assets/events-render.js` | Draws the events list and month calendar |
| `site/assets/site.js` | Site search, park weather box, "Subscribe to calendar" menu |
| `site/wp-content/uploads/` | Photos, board minutes, treasurer's reports and other documents |
| `site/vendor/` | Fonts and scripts that used to load from other websites |
| `tools/build.py` | Runs on every publish: calendar files, sitemap, robots.txt, 404 page |

## Publishing
Every change to `main` is published by `.github/workflows/deploy.yml`, usually within a few minutes. At a github.io address all pages are marked `noindex`, so the preview does not compete with the live site in Google. That stops by itself once the real domain is set in Settings → Pages.

To try it locally: `python3 tools/build.py --out _site --url http://localhost:8000`, then `python3 -m http.server -d _site`.

## Events
Past and upcoming sort themselves by date (Pacific time). `"hidden": true` hides an event from the list, calendar and calendar files, but not its own page.
An event's own page is a separate file in `site/event/`. Adding an event to `events.json` alone does not make that page yet; that comes with the admin page.

## Services the site still uses
- Donations and memberships: Square
- Newsletter form: Mailchimp
- Maps: Google. The maps on the About and park pages use the foundation's Google key, which only works on the real domain. Anywhere else `site/assets/site.js` shows Google's plain map instead.
- Weather box on the park pages: National Weather Service (free, no key)
- Facebook box in the footer

## Differences from the WordPress site
- `empiremine.org` has been taken over by a gambling site. Photos loaded from it and links to it were removed; one photo was replaced with the site's own copy.
- Video pictures on the bridge restoration page came from `southyubariverstatepark.org`, which is offline. They now use each video's YouTube picture.
- The home page headline "Open year round!" led to a missing page. It now leads to Parks.
- The old Google Analytics tag (switched off by Google) and WordPress statistics were removed.
- The ticket pages are copied as they looked, but nothing can be bought.
