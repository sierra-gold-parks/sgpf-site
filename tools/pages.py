"""Makes the parts of the site that the update page (/admin/) can change:
an event's own page, the links between events, search entries, and the board meeting list."""
import datetime as dt, glob, html, json, os, re, shutil
import urllib.parse as U
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
PACIFIC = ZoneInfo('America/Los_Angeles')
NAME = 'Sierra Gold Parks Foundation'
DOMAIN = 'https://www.sierragoldparksfoundation.org'
CATEGORY_PATHS = {'bridgeport': 'south-yuba-river/bridgeport'}  # the only category that sits inside another
UP = '../../'  # from an event's page to the top of the site


def read(name):
    return open(os.path.join(HERE, name), encoding='utf-8').read()


def esc(s):
    return html.escape(str(s or ''), quote=True)


def when(e):
    return tuple(dt.datetime.strptime(e[k], '%Y-%m-%d %H:%M') for k in ('start', 'end'))


def day(d):
    return f'{d:%B} {d.day}, {d.year}'


def clock(d):
    return f"{d.hour % 12 or 12}:{d:%M} {'am' if d.hour < 12 else 'pm'}"


def plain(h):
    text = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'</(p|li|h\d)>|<br ?/?>', '\n', h)))
    return re.sub(r'\n\s*\n+', '\n', text.replace('\xa0', ' ')).strip()


def address(v):
    return [x for x in (v.get('street'), v.get('city'), v.get('region'), v.get('postalCode'), v.get('country')) if x]


# ---------- one event's page ----------
def li(label, value, extra=''):
    return f'<li class="tribe-events-meta-item"> <span class="tribe-events-{extra}-label tribe-events-meta-label">{label}</span> <span class="tribe-events-meta-value">{value}</span></li>'


def details(e):
    s, f = when(e)
    abbr = lambda d, text, k: f' <abbr class="tribe-events-abbr tribe-events-{k} published dtstart" title="{d:%Y-%m-%d}"> {text} </abbr> '
    out = []
    if s.date() == f.date():
        out.append(li('Date:', abbr(s, day(s), 'start-date'), 'start-date'))
        if not e['allDay']:
            times = clock(s) if s == f else f'{clock(s)} - {clock(f)}'
            out.append(li('Time:', f'<div class="tribe-events-abbr tribe-events-start-time published dtstart" title="{s:%Y-%m-%d}"> {times}</div> ', 'start-time'))
    else:
        text = (lambda d: day(d)) if e['allDay'] else (lambda d: f'{day(d)} @ {clock(d)}')
        out += [li('Start:', abbr(s, text(s), 'start-datetime'), 'start-datetime'), li('End:', abbr(f, text(f), 'end-datetime'), 'end-datetime')]
    if e.get('cost'):
        out.append(li('Cost:', f' {esc(e["cost"])} ', 'event-cost'))
    cats, tags = e.get('categories') or [], e.get('tags') or []
    if cats:
        links = ', '.join(f'<a href="{UP}events/category/{CATEGORY_PATHS.get(c["slug"], c["slug"])}/" rel="tag">{esc(c["name"])}</a>' for c in cats)
        out.append(li('Event Category:' if len(cats) == 1 else 'Event Categories:', links, 'event-categories'))
    if tags:
        out.append(li('Event Tags:', ', '.join(f'<a href="{UP}events/tag/{c["slug"]}/" rel="tag">{esc(c["name"])}</a>' for c in tags), 'event-tags'))
    if e.get('website'):
        out.append(li('Website:', f' <a href="{esc(e["website"])}" rel="external">{esc(e["website"])}</a> ', 'event-url'))
    return '<div class="tribe-events-meta-group tribe-events-meta-group-details"><h2 class="tribe-events-single-section-title"> Details</h2><ul class="tribe-events-meta-list">' + ''.join(out) + '</ul></div>'


def organizer(e):
    names = e.get('organizer') or []
    if not names:
        return ''
    items = ''.join(f'<li class="tribe-events-meta-item tribe-organizer"> {esc(n)}</li>' for n in names)
    if NAME in names:
        email = ''.join(f'&#{ord(c)};' for c in 'SierraGoldParks@gmail.com')
        items += li(' Email ', f' {email} ', 'organizer-email')
        items += f'<li class="tribe-events-meta-item"> <span class="tribe-organizer-url tribe-events-meta-value"> <a href="{UP}" target="_blank" rel="noopener noreferrer">View Organizer Website</a> </span></li>'
    return f'<div class="tribe-events-meta-group tribe-events-meta-group-organizer"><h2 class="tribe-events-single-section-title">Organizer</h2><ul class="tribe-events-meta-list">{items}</ul></div>'


def venue(e):
    v = e.get('venue')
    if not v:
        return ''
    out = f'<li class="tribe-events-meta-item tribe-venue"> {esc(v["name"])}</li>'
    where = ' '.join(address(v))
    mapped = ''
    if v.get('street') or v.get('city'):
        q = U.quote_plus(where)
        street = f'<span class="tribe-street-address">{esc(v["street"])}</span> <br> ' if v.get('street') else ''
        city = f'<span class="tribe-locality">{esc(v["city"])}</span><span class="tribe-delimiter">,</span> ' if v.get('city') else ''
        out += (f'<li class="tribe-events-meta-item tribe-venue-location"> <address class="tribe-events-address"> <span class="tribe-address"> {street}{city}'
                f'<abbr class="tribe-region tribe-events-abbr" title="California">{esc(v.get("region"))}</abbr> <span class="tribe-postal-code">{esc(v.get("postalCode"))}</span> <span class="tribe-country-name">{esc(v.get("country"))}</span> </span> '
                f'<a class="tribe-events-gmap" href="https://maps.google.com/maps?q={q}" title="Click to view a Google Map" target="_blank" rel="noreferrer noopener">+ Google Map</a> </address></li>')
        mapped = (f'<div class="tribe-events-venue-map"> <iframe title="Google maps iframe displaying the address to {esc(v["name"])}" aria-label="Venue location map" width="100%" height="350px" '
                  f'frameborder="0" style="border:0" src="https://www.google.com/maps?q={q}&#038;z=10&#038;output=embed" allowfullscreen> </iframe></div>')
    if v.get('phone'):
        out += li('Phone', f' {esc(v["phone"])} ', 'venue-tel')
    return ('<div class="tribe-events-single-section tribe-events-event-meta secondary tribe-clearfix"><div class="tribe-events-meta-group tribe-events-meta-group-venue"><h2 class="tribe-events-single-section-title"> Venue</h2>'
            f'<ul class="tribe-events-meta-list">{out}</ul></div>{mapped}</div>')


def picture(e):
    im = e.get('image')
    if not im:
        return ''
    src, w, h = im['src'], im['width'], im['height']
    # Pictures from the old site have a wide cut made for event pages. New ones are shown whole, so flyers stay readable.
    if h > w > 600:
        w, h = 600, round(h * 600 / w)
    stem = os.path.splitext(src)[0]
    for f in glob.glob('site/' + glob.escape(stem) + '-*x321.*'):
        m = re.search(r'-(\d+)x321\.\w+$', f)
        if m:
            src, w, h = f[5:].replace(os.sep, '/'), m[1], 321
    return f'<div class="tribe-events-event-image"><img src="{UP}{esc(src)}" width="{w}" height="{h}" class="attachment-entry_with_sidebar size-entry_with_sidebar wp-post-image" style="height:auto" alt="" decoding="async"></div>'


def event_page(e, url, template, menu, site_info):
    s, f = when(e)
    title, page = e['title'], f"{url}/event/{e['slug']}/"
    text = plain(e['description'])
    one_line = re.sub(r'\s+', ' ', text)
    place = ', '.join([e['venue']['name']] + address(e['venue'])) if e.get('venue') else ''
    s_z, f_z = (d.replace(tzinfo=PACIFIC) for d in (s, f))

    heading = day(s) if e['allDay'] else f'{day(s)} @ {clock(s)}'
    if s.date() != f.date():
        until = day(f) if e['allDay'] else f'{day(f)} @ {clock(f)}'
        heading = f'<span class="tribe-event-date-start">{heading}</span> - <span class="tribe-event-date-end">{until}</span>'
    elif e['allDay'] or s == f:
        heading = f'<span class="tribe-event-date-start">{heading}</span>'
    else:
        heading = f'<span class="tribe-event-date-start">{heading}</span> - <span class="tribe-event-time">{clock(f)}</span>'
    cost = f' <span class="tribe-events-divider">-</span> <span class="tribe-events-cost">{esc(e["cost"])}</span>' if e.get('cost') else ''

    # calendar links
    if e['allDay']:
        g_dates = f'{s:%Y%m%d}/{f + dt.timedelta(days=1):%Y%m%d}'
    else:
        g_dates = f'{s:%Y%m%dT%H%M%S}/{f:%Y%m%dT%H%M%S}'
    short = one_line[:800] + f' (More: {page})'
    google = 'https://www.google.com/calendar/event?' + U.urlencode({'action': 'TEMPLATE', 'dates': g_dates, 'text': title, 'details': short, 'location': place, 'ctz': 'America/Los_Angeles'})
    outlook = '/owa/?' + U.urlencode({'path': '/calendar/action/compose', 'rrv': 'addevent', 'startdt': s_z.isoformat(), 'enddt': f_z.isoformat(), 'location': place, 'subject': title, 'body': short}, quote_via=U.quote)
    for key, link in (('{{GOOGLE}}', google), ('{{ICS}}', f"{page}{e['slug']}.ics"), ('{{OUTLOOK365}}', 'https://outlook.office.com' + outlook), ('{{OUTLOOK}}', 'https://outlook.live.com' + outlook)):
        menu = menu.replace(key, esc(link))

    primary = details(e) + organizer(e)
    meta = f'<!-- Event meta  --><div class="tribe-events-single-section tribe-events-event-meta primary tribe-clearfix">{primary}</div>{venue(e)} <!-- Event meta  -->'
    cls = ' '.join(['post-' + str(e['id']), 'tribe_events type-tribe_events status-publish', 'has-post-thumbnail' if e.get('image') else '', 'hentry']
                   + ['tag-' + t['slug'] for t in e.get('tags') or []] + ['tribe_events_cat-' + c['slug'] for c in e.get('categories') or []])
    # "This event has passed" shows itself once the event is over, so nobody has to republish the site.
    body = (f'<p class="tribe-events-back"><a href="{UP}events/"> &laquo; All Events</a></p> <!-- Notices --><div class="tribe-events-notices" id="event-passed" hidden><ul><li>This event has passed.</li></ul></div>'
            f'<script>if(Date.now()>{int(f_z.timestamp() * 1000)})document.getElementById("event-passed").hidden=false;</script>'
            f'<div id="post-{e["id"]}" class="{cls}"><div class=\'av-single-event-content\'><h2 class=\'tribe-events-single-event-title summary entry-title \'>{esc(title)}</h2>'
            f'<div class="tribe-events-schedule updated published tribe-clearfix"><h3>{heading}</h3>{cost}</div> <!-- Event content -->'
            f'<div class="tribe-events-single-event-description tribe-events-content entry-content description">{picture(e)}{e["description"]}</div><!-- .tribe-events-single-event-description -->'
            f"<div class='av-single-event-meta-bar av-single-event-meta-bar-mobile'><div class='av-single-event-meta-bar-inner'> {meta}</div></div>{menu}</div> <!-- av-single-event-content -->"
            f"<div class='av-single-event-meta-bar av-single-event-meta-bar-desktop'><div class='av-single-event-meta-bar-inner'> {meta}</div></div></div> <!-- #post-x -->")

    # what Google, Facebook and text messages show
    og = {'og:locale': 'en_US', 'og:type': 'article', 'og:title': f'{title} - {NAME}', 'og:description': e['excerpt'], 'og:url': page, 'og:site_name': NAME}
    tags = f'<link rel="canonical" href="{esc(page)}" />' + ''.join(f'<meta property="{k}" content="{esc(v)}" />' for k, v in og.items())
    data = {'@type': 'Event', 'name': title, 'description': e['excerpt'], 'url': page, 'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode', 'eventStatus': 'https://schema.org/EventScheduled',
            'startDate': f'{s:%Y-%m-%d}' if e['allDay'] else s_z.isoformat(), 'endDate': f'{f:%Y-%m-%d}' if e['allDay'] else f_z.isoformat(),
            'organizer': [{'@type': 'Organization', 'name': n} for n in e.get('organizer') or []]}
    if e.get('image'):
        im = e['image']; src = f"{url}/{im['src']}"
        tags += f'<meta property="og:image" content="{esc(src)}" /><meta property="og:image:width" content="{im["width"]}" /><meta property="og:image:height" content="{im["height"]}" />'
        data['image'] = src
    tags += '<meta name="twitter:card" content="summary_large_image" />'
    if e.get('venue'):
        v = e['venue']
        data['location'] = {'@type': 'Place', 'name': v['name'], 'telephone': v.get('phone', ''), 'address': {'@type': 'PostalAddress', 'streetAddress': v.get('street', ''), 'addressLocality': v.get('city', ''), 'addressRegion': v.get('region', ''), 'postalCode': v.get('postalCode', ''), 'addressCountry': v.get('country', '')}}
    graph = json.dumps({'@context': 'https://schema.org', '@graph': site_info + [data]}, ensure_ascii=False).replace('<', '\\u003c')

    values = {'TITLE_TAG': f'<title>{esc(title)} - {NAME}</title>', 'SHARE_TAGS': tags, 'ID': str(e['id']), 'EVENT': body,
              'LD_JSON': f'<script type="application/ld+json">{graph}</script>'}
    return re.sub(r'\{\{([A-Z_]+)\}\}', lambda m: values[m[1]], template)


def write_events(out, events, url):
    """Events carrying "generated": true (added or edited on the update page) get a page made here.
    The others keep the page copied from WordPress. Removed events lose their page."""
    template, menu, site_info = read('event-template.html'), read('event-calendar-menu.html'), json.loads(read('event-site-info.json'))
    slugs = {e['slug'] for e in events}
    for d in os.listdir(f'{out}/event'):
        if d not in slugs and os.path.isdir(f'{out}/event/{d}'):
            shutil.rmtree(f'{out}/event/{d}')
    for e in events:
        if e.get('generated'):
            os.makedirs(f"{out}/event/{e['slug']}", exist_ok=True)
            open(f"{out}/event/{e['slug']}/index.html", 'w', encoding='utf-8').write(event_page(e, url, template, menu, site_info))
    # previous / next links at the bottom of each event
    order = sorted(events, key=lambda e: (e['start'], e['id']))
    for i, e in enumerate(order):
        p = f"{out}/event/{e['slug']}/index.html"
        if not os.path.exists(p):
            raise SystemExit(f"The event \"{e['title']}\" has no page: add \"generated\": true to it in site/data/events.json")
        nav = '<ul class="tribe-events-sub-nav">'
        nav += '<li class="tribe-events-nav-previous">' + (f'<a href="{UP}event/{order[i-1]["slug"]}/"><span>&laquo;</span> {esc(order[i-1]["title"])}</a>' if i else '') + '</li>'
        nav += '<li class="tribe-events-nav-next">' + (f'<a href="{UP}event/{order[i+1]["slug"]}/">{esc(order[i+1]["title"])} <span>&raquo;</span></a>' if i + 1 < len(order) else '') + '</li></ul>'
        t = open(p, encoding='utf-8').read()
        t = re.sub(r'<ul class="tribe-events-sub-nav">.*?</ul>', lambda m: nav, t, flags=re.S)
        open(p, 'w', encoding='utf-8').write(t)
    json.dump(events, open(f'{out}/data/events.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)

    # site search
    made = {f"event/{e['slug']}/": e for e in events if e.get('generated')}
    keep = {f'event/{s}/' for s in slugs}
    entries = [x for x in json.load(open('site/data/search.json', encoding='utf-8')) if x['path'] not in made and (not x['path'].startswith('event/') or x['path'] in keep)]
    for path, e in made.items():
        entries.append({'path': path, 'title': e['title'], 'date': e.get('updated', e['start'][:10]), 'excerpt': e['excerpt'], 'text': re.sub(r'\s+', ' ', plain(e['description']))})
    json.dump(entries, open(f'{out}/data/search.json', 'w', encoding='utf-8'), ensure_ascii=False)


# ---------- board meetings on the About page ----------
def write_meetings(out):
    meetings = sorted(json.load(open('site/data/meetings.json', encoding='utf-8')), key=lambda m: m['date'])
    years = sorted({m['date'][:4] for m in meetings}, reverse=True)
    block = ''
    for y in years:
        lines = []
        for m in meetings:
            if m['date'][:4] != y:
                continue
            d = dt.date.fromisoformat(m['date'])
            links = []
            for key, label in (('minutes', 'Minutes'), ('financials', 'Financials')):
                f = m.get(key)
                if f and not os.path.exists('site/' + f):
                    print(f'::warning::Missing file for {m["date"]}: {f}')
                    f = ''
                links.append(f'(<a href="../{esc(U.quote(f))}">{label}</a>)' if f else f'({label})')
            lines.append(f'{d:%B} {d.day} ' + ' '.join(links))
        block += f'<p style="text-align: center;">{y} Board Meeting Schedule</p><p style="text-align: center;">' + '<br /> '.join(lines) + '</p>'
    p = f'{out}/about/index.html'
    t = open(p, encoding='utf-8').read()
    t, n = re.subn(r'<!-- board meetings:.*?-->', lambda m: block, t)
    if n != 1:
        raise SystemExit('site/about/index.html must contain the "board meetings" marker once')
    open(p, 'w', encoding='utf-8').write(t)


# ---------- pages the update page can change ----------
def write_page_list(out):
    """data/pages.json lists every page carrying data-edit marks. Their search entries follow their current words."""
    entries = json.load(open(f'{out}/data/search.json', encoding='utf-8'))
    known, listed = {x['path']: x for x in entries}, []
    for p in sorted(glob.glob('site/**/index.html', recursive=True)):
        path = os.path.relpath(p, 'site')[:-len('index.html')].replace(os.sep, '/')
        t = open(p, encoding='utf-8').read()
        if path.startswith(('admin/', 'event/')) or ' data-edit=' not in t:
            continue
        m = re.search(r'<title>(.*?)</title>', t, re.S)
        title = re.sub(r'\s+[-\u2013|]\s+' + NAME + r'.*', '', html.unescape(m[1])).strip() if m else path
        h1 = re.search(r'<h1\b[^>]*>(.*?)</h1>', t, re.S)
        if path.startswith('new/') and h1:  # the new pages' <title> is written for Google; the heading is what editors know
            title = html.unescape(re.sub(r'<[^>]*>', '', h1[1])).strip()
        name = title if path not in ('', 'new/') else 'Home page'
        listed.append({'path': path, 'title': 'New design: ' + name if path.startswith('new/') else name})
        main = re.sub(r'<!--.*?-->|<(script|style|nav|header|footer|noscript|svg)\b.*?</\1>', ' ', t[t.find('<body'):], flags=re.S)
        i, j = re.search(r'id=[\'"]main[\'"]|<main\b', main), re.search(r'id=[\'"]footer[\'"]', main)
        if not i or path.startswith('new/'):  # the redesign stays out of the search until it replaces the current pages
            continue
        words = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', ' ', main[main.find('>', i.start()) + 1:main.rfind('<', 0, j.start()) if j else None]))).strip()
        entry = known.get(path)
        if not entry:
            entry = {'path': path, 'title': title, 'date': ''}
            entries.append(entry)
        first = words.split(' ')
        entry.update(excerpt=' '.join(first[:55]) + (' […]' if len(first) > 55 else ''), text=words)
    listed.sort(key=lambda x: (x['path'].startswith('new/'), x['path'].count('/'), x['title'].lower()))
    json.dump(listed, open(f'{out}/data/pages.json', 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(entries, open(f'{out}/data/search.json', 'w', encoding='utf-8'), ensure_ascii=False)
