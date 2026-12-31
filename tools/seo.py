"""What search engines, share previews and browsers read in the head of the new pages. Called by build.py.

- Share tags and the page's own address, from its <title>, description and first large photo.
- Structured data: the foundation, the three parks, events and breadcrumbs.
- A content security policy: the browser refuses scripts and frames from anywhere not listed in POLICY.
  A new outside service has to be added there first.
- The Google Search Console code from site/data/settings.json, once the site is on its real address.

Everything follows the address the site is built for. When the new pages replace the current ones, set FOLDER to ''."""
import datetime as dt, glob, html, json, os, re, urllib.parse as U
from zoneinfo import ZoneInfo

FOLDER = 'new/'
NAME = 'Sierra Gold Parks Foundation'
DEFAULT_IMAGE = 'assets/img/bridgeport-covered-bridge-1000.jpg'
PACIFIC = ZoneInfo('America/Los_Angeles')
POLICY = '; '.join((
    "default-src 'self'",
    "script-src 'self' https://www.googletagmanager.com",
    "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
    "img-src 'self' https: data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    'frame-src https:',
    "form-action 'self' https://*.list-manage.com",
    "object-src 'none'",
    "base-uri 'self'",
))
PARKS = {
    'page/empire-mine-state-historic-park/': ('Empire Mine State Historic Park', '10791 East Empire Street', 'Grass Valley', '95945', '+1-530-273-8522', '499'),
    'page/south-yuba-river-state-park/': ('South Yuba River State Park', '17660 Pleasant Valley Road', 'Penn Valley', '95946', '+1-530-432-2546', '496'),
    'page/malakoff-diggins-state-historic-park/': ('Malakoff Diggins State Historic Park', '23579 North Bloomfield Road', 'Nevada City', '95959', '+1-530-265-2740', '494'),
}


def esc(s):
    return html.escape(str(s or ''))


def postal(street, city, zip_code, region='CA'):
    return {k: v for k, v in {'@type': 'PostalAddress', 'streetAddress': street, 'addressLocality': city, 'addressRegion': region, 'postalCode': zip_code, 'addressCountry': 'US'}.items() if v}


def event(e, page, image):
    s, f = (dt.datetime.strptime(e[k], '%Y-%m-%d %H:%M') for k in ('start', 'end'))
    stamp = lambda d: f'{d:%Y-%m-%d}' if e['allDay'] else d.replace(tzinfo=PACIFIC).isoformat()
    out = {'@type': 'Event', 'name': e['title'], 'description': re.sub(r'\s*\[(…|&hellip;)\]\s*$', '…', html.unescape(e['excerpt'])), 'url': page, 'image': image,
           'startDate': stamp(s), 'endDate': stamp(f), 'eventStatus': 'https://schema.org/EventScheduled', 'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
           'organizer': [{'@type': 'Organization', 'name': n} for n in e.get('organizer') or [NAME]]}
    v = e.get('venue')
    if v:
        out['location'] = {'@type': 'Place', 'name': v['name'], 'address': postal(v.get('street'), v.get('city'), v.get('postalCode'), v.get('region'))}
    return out


def crumbs(t, page):
    m = re.search(r'<nav class="crumbs"[^>]*>(.*?)</nav>', t, re.S)
    if not m:
        return None
    items = []
    for part in re.split(r'<span\b[^>]*>.*?</span>', m[1]):
        link, name = re.search(r'href="([^"]*)"', part), html.unescape(re.sub(r'<[^>]*>', '', part)).strip()
        items.append({'@type': 'ListItem', 'position': len(items) + 1, 'name': name, 'item': U.urljoin(page, link[1]) if link else page})
    return {'@type': 'BreadcrumbList', 'itemListElement': items}


def picture(t, page, site):
    """The first large photo of the page, or the poster of its video."""
    main = t[t.index('<main'):t.index('</main>')]
    poster = re.search(r'<video[^>]*\sposter="([^"]+)"', main)
    if poster:
        return U.urljoin(page, poster[1])
    for tag in re.findall(r'<img\b[^>]*>', main):
        src, w = re.search(r'\ssrc="([^"]+\.(?:jpe?g|png))"', tag), re.search(r'\swidth="(\d+)"', tag)
        if src and w and int(w[1]) >= 600:
            return U.urljoin(page, html.unescape(src[1]))
    return site + DEFAULT_IMAGE


def write(out, events, url, preview):
    try:
        code = json.load(open('site/data/settings.json', encoding='utf-8')).get('googleSearchConsole', '').strip()
    except FileNotFoundError:
        code = ''
    if code and not re.fullmatch(r'[\w-]{20,80}', code):
        raise SystemExit('site/data/settings.json: googleSearchConsole should be only the code from content="...", not the whole tag.')
    site, by_slug = f'{url}/{FOLDER}', {e['slug']: e for e in events}
    foundation = {'@type': 'NGO', '@id': site + '#foundation', 'name': NAME, 'url': site, 'logo': site + 'assets/img/logo.png', 'email': 'SierraGoldParks@gmail.com',
                  'areaServed': 'Nevada County, California', 'sameAs': ['https://www.facebook.com/SierraGoldParksFoundation/', 'https://www.instagram.com/sierragoldparksfoundation/']}
    for p in glob.glob(f'{out}/{FOLDER}**/index.html', recursive=True):
        t = open(p, encoding='utf-8').read()
        if 'redesign.js' not in t:  # not one of the new pages
            continue
        path = os.path.relpath(p, f'{out}/{FOLDER}' if FOLDER else out)[:-len('index.html')].replace(os.sep, '/')
        page = site + U.quote(path)
        title = html.unescape(re.search(r'<title>(.*?)</title>', t, re.S)[1])
        desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', t)[1])
        image, graph = picture(t, page, site), []
        slug = path[6:-1] if path.startswith('event/') else ''
        if not path:
            graph += [foundation, {'@type': 'WebSite', 'name': NAME, 'url': site, 'publisher': {'@id': site + '#foundation'}}]
        if path in PARKS:
            name, street, city, zip_code, phone, number = PARKS[path]
            graph.append({'@type': ['Park', 'TouristAttraction'], 'name': name, 'description': desc, 'url': page, 'image': image, 'telephone': phone,
                          'address': postal(street, city, zip_code), 'sameAs': f'https://www.parks.ca.gov/?page_id={number}'})
        if slug in by_slug:
            graph.append(event(by_slug[slug], page, image))
        trail = crumbs(t, page)
        if trail:
            graph.append(trail)
        tags = [f'<meta http-equiv="Content-Security-Policy" content="{POLICY}">', '<meta name="referrer" content="strict-origin-when-cross-origin">',
                f'<link rel="canonical" href="{esc(page)}">']
        share = {'og:site_name': NAME, 'og:locale': 'en_US', 'og:type': 'article' if slug else 'website', 'og:title': title.replace(f' - {NAME}', ''), 'og:description': desc, 'og:url': page, 'og:image': image}
        tags += [f'<meta property="{k}" content="{esc(v)}">' for k, v in share.items()] + ['<meta name="twitter:card" content="summary_large_image">']
        if code and not preview and not path:
            tags.append(f'<meta name="google-site-verification" content="{code}">')
        if graph:
            tags.append('<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False).replace('<', '\\u003c') + '</script>')
        # the policy counts only for what comes after it, so it goes straight after the character set
        t, n = re.subn(r'<meta charset="utf-8">', lambda m: m[0] + tags[0], t, count=1)
        if not n:
            raise SystemExit(f'{p}: <meta charset="utf-8"> is missing')
        t = t.replace('</head>', '\n'.join(tags[1:]) + '\n</head>', 1)
        open(p, 'w', encoding='utf-8').write(t)
