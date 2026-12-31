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
| `site/data/meetings.json` | Board meetings, with their minutes and financials. The list on the About page is made from this |
| `site/admin/` | The update page, for changing events and board minutes without any code |
| `tools/build.py` | Runs on every publish: calendar files, sitemap, robots.txt, 404 page |
| `tools/pages.py` | Used by the build: event pages, links between events, event search entries, board meeting list |
| `tools/event-*` | The pieces an event page is made from, taken from the WordPress pages |

## Publishing
Every change to `main` is published by `.github/workflows/deploy.yml`, usually within a few minutes. At a github.io address all pages are marked `noindex`, so the preview does not compete with the live site in Google. That stops by itself once the real domain is set in Settings → Pages.

To try it locally: `python3 tools/build.py --out _site --url http://localhost:8000`, then `python3 -m http.server -d _site`.

## Events
Past and upcoming sort themselves by date (Pacific time). `"hidden": true` (Remove on the update page) takes an event and its page off the website. The repository is public, so it is not secret.
An event with `"generated": true` gets its page from the build. The update page sets this on everything it adds or changes. Events without it keep the page copied from WordPress, in `site/event/`.

## The update page
`/admin/` is a form page for adding, changing and removing events and for adding board minutes and financials (PDF). Each save is one commit to `main`, and the page says when the change is online. There is no server or extra service.

The Pages tab changes the words, links and photos on any page. It can only touch what is marked in the page's own HTML:

- `data-edit="id"` on an element that holds text, on an `<img>` (real `src`, `width`, `height`, `alt`), on a button link (`avia-button` or `data-edit-button`) or on an accordion title (`toggler`).
- `data-edit-list="id"` on the wrapper of things that repeat, with `data-edit-item` on each child, for adding, removing and moving them.
- Ids are unique in a page and stay the same once published. Marked elements need well-formed tags, and must be visible without JavaScript.
- Menus, the footer, videos and background pictures are not editable there. `data/pages.json`, the list of pages, is made by the build.

- **Try it:** `/admin/?practice` works like the real thing and saves nothing.
- **Give someone access:** open `/admin/?setup`, follow the steps to make a GitHub key that can only change this repository's files, and send the person the sign-in link it makes. They need no GitHub account. The link works for a year; the page warns 30 days before.
- **The link is a password.** Whoever has it can change the website. Make one per person, and delete the key at GitHub (Settings, Developer settings, Fine-grained tokens) to switch it off.
- Commits show the key owner's GitHub account, with the editor's first name at the end of the message.
- **When the web address changes**, everyone needs to open a new link made at the new address.
- **Undo a mistake:** removed events can be put back on the page itself. For anything else, revert the commit.

## The new design (site/new/)
A redesign waiting for approval, shown at `new/` on the preview. The current pages are untouched.

- The pages are ordinary HTML files with the same addresses as the current ones (`new/about/` will replace `about/`). Their words and photos can be changed on the update page, where they are listed as "New design: ...". New pages: `trails/`, `water-access/`, `families/`.
- Styles and script: `site/new/assets/redesign.css` and `redesign.js`. Trail lines on the map: `site/new/data/trails.geojson` (OpenStreetMap, ODbL). Map pictures come from the U.S. Geological Survey.
- `tools/redesign.py` makes the event pages, the event lists, the board meeting list and the search list from the same data as the current site. The search engines are told to skip `new/`.
- Instagram and Facebook posts are shown with their own free embeds, with no plugin and no key.
- Photos marked "Kial James" in the footer come from the foundation's collection.
- **Google Analytics:** put the ID (it looks like `G-XXXXXXXXXX`) in `site/data/settings.json`. It is added to every page except the update page, and only once the site is on its real address. It stays off in browsers signed in to the update page and for visitors who ask not to be tracked (`site/assets/analytics.js`). The privacy page mentions it by itself once it is on.
- **Google Search Console:** choose "HTML tag" there and put only the code from `content="..."` in `site/data/settings.json` as `googleSearchConsole`.
- **Head of the pages:** `tools/seo.py` adds share previews, structured data, each page's own address, and a content security policy. A new outside script, frame host or data source must be added to `POLICY` in that file, or browsers will block it. `<title>` and the description are written for Google; the update page and the site search use the `<h1>`.
- **Accessibility rules to keep:** one `<h1>`, then `<h2>`, then `<h3>` with none skipped (`class="sr"` hides a heading visually, `<h3 class="h4">` makes it small); `alt` on every photo that carries information; captions for films with speech (`assets/video/foundation-film.en.vtt`).
- **To make it the real site:** move the pages from `site/new/` over the current ones, correct the `../` in links that point to `wp-content` and `data`, and remove the `new/` exceptions in `tools/pages.py`, `tools/build.py` and `tools/redesign.py`, and set `FOLDER = ''` in `tools/seo.py`. Until then search engines are told to skip the new pages.

## Services the site still uses
- Donations and memberships: Square
- Newsletter form: Mailchimp
- Maps: Google. The About and park pages show Google's standard embedded map, which needs no key. WordPress used a Google key for a blue-tinted map; that key was taken out on purpose. Never put a key in this public repository.
- Weather box on the park pages: National Weather Service (free, no key)
- Facebook box in the footer

## Differences from the WordPress site
- `empiremine.org` has been taken over by a gambling site. Photos loaded from it and links to it were removed; one photo was replaced with the site's own copy.
- Video pictures on the bridge restoration page came from `southyubariverstatepark.org`, which is offline. They now use each video's YouTube picture.
- The home page headline "Open year round!" led to a missing page. It now leads to Parks.
- The old Google Analytics tag (switched off by Google) and WordPress statistics were removed.
- The ticket pages are copied as they looked, but nothing can be bought.
- The board meeting list is made from a data file. An extra gap in the 2025 list and a misplaced bracket were tidied.
