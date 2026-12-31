"""The new design in site/new/: event pages, board meetings, search list, Google Analytics.
Called by build.py. Nothing here changes the current pages, except that Google Analytics
is added to all public pages once an ID is set in site/data/settings.json."""
import datetime as dt, glob, hashlib, html, json, os, re, urllib.parse as U

NAME = 'Sierra Gold Parks Foundation'
# goes on the privacy page together with the measuring itself
PRIVACY = '<h3>Visitor statistics</h3><p>We use Google Analytics to see how many people visit and which pages they read. It sets cookies and sends Google technical details such as your browser and approximate location. It stays off if your browser sends a “Global Privacy Control” or “Do Not Track” signal.</p>'
SHELL = 'site/new/page/hiking/index.html'  # an ordinary page, two folders deep like the event pages


def esc(s):
    return html.escape(str(s or ''))


def when(e):
    s, f = (dt.datetime.strptime(e[k], '%Y-%m-%d %H:%M') for k in ('start', 'end'))
    day = lambda d: f'{d:%A}, {d:%B} {d.day}, {d.year}'
    clock = lambda d: f"{d.hour % 12 or 12}{'' if not d.minute else f':{d:%M}'} {'am' if d.hour < 12 else 'pm'}"
    if s.date() != f.date():
        return f'{day(s)} to {day(f)}'
    return day(s) if e['allDay'] else f"{day(s)}, {clock(s)}" + ('' if s == f else f' to {clock(f)}')


def shell():
    t = open(SHELL, encoding='utf-8').read()
    i, j = t.index('<main id="main">') + len('<main id="main">'), t.index('</main>')
    return t[:i], t[j:]


def fill(top, title, desc):
    top = re.sub(r'<title>.*?</title>', lambda m: f'<title>{esc(title)} - {NAME}</title>', top, flags=re.S)
    top = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + esc(desc), top)
    return top


def description(h):
    """The words, links and pictures of an event, without WordPress's inline styles and picture placeholders."""
    h = re.sub(r'<noscript>.*?</noscript>', '', h, flags=re.S)
    h = re.sub(r'<img[^>]*?src="data:[^>]*?data-src="([^"]*)"', r'<img loading="lazy" src="\1"', h)
    h = re.sub(r'\s(style|class|srcset|sizes|decoding|data-[\w-]+)="[^"]*"', '', h)
    h = re.sub(r'(\b(?:href|src)=")(?:/|\.\./\.\./)(?!/)', r'\1../../../', h)
    h = re.sub(r'href="\.\./\.\./\.\./((?:about|support|parks|events|activities|programs)/|")', r'href="../../\1', h)
    h = re.sub(r'</?span>', '', h)
    h = re.sub(r'(?:&nbsp;|\xa0)+', ' ', h)  # unbreakable spaces pushed text off small screens
    h = re.sub(r'<(/?)h1>', r'<\1h2>', h)
    return re.sub(r'<(p|h\d)>(\s|&nbsp;|<br ?/?>)*</\1>', '', h)


def event_page(e):
    v, facts = e.get('venue'), [f'<dt>When</dt><dd>{esc(when(e))}</dd>']
    if v:
        lines = [v['name'], v['street'], ' '.join(x for x in (f"{v['city']}," if v['city'] else '', v['region'], v['postalCode']) if x)]
        q = U.quote_plus(', '.join(x for x in lines if x))
        facts.append('<dt>Where</dt><dd>' + '<br>'.join(esc(x) for x in lines if x) + f'<br><a href="https://www.google.com/maps/dir/?api=1&amp;destination={q}">Directions</a></dd>')
        if v.get('phone'):
            facts.append(f"<dt>Phone</dt><dd><a href=\"tel:{re.sub(r'[^0-9+]', '', v['phone'])}\">{esc(v['phone'])}</a></dd>")
    if e.get('cost'):
        facts.append(f"<dt>Cost</dt><dd>{esc(e['cost'])}</dd>")
    if e.get('organizer'):
        facts.append(f"<dt>Organizer</dt><dd>{esc(', '.join(e['organizer']))}</dd>")
    if e.get('website'):
        facts.append(f"<dt>Website</dt><dd><a href=\"{esc(e['website'])}\">{esc(re.sub(r'^https?://(www[.])?|/$', '', e['website']))}</a></dd>")
    im = e.get('image')
    picture = f"<img src=\"../../../{esc(im['src'])}\" width=\"{im['width']}\" height=\"{im['height']}\" alt=\"\">" if im else ''
    text = description(e['description'])
    return f'''
<section class="head"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="../../">Home</a><span>›</span><a href="../../events/">Events</a><span>›</span>{esc(e['title'])}</nav><h1>{esc(e['title'])}</h1><p class="lead">{esc(when(e))}</p></div></section>
<section class="sec"><div class="wrap split top event"><div class="prose">{picture}{text}</div><div><dl class="details">{''.join(facts)}</dl><a class="pill ghost" href="../../../event/{esc(e['slug'])}/{esc(e['slug'])}.ics">Add to calendar</a></div></div></section>
'''


def meetings_list():
    meetings = sorted(json.load(open('site/data/meetings.json', encoding='utf-8')), key=lambda m: m['date'])
    out = ''
    for n, y in enumerate(sorted({m['date'][:4] for m in meetings}, reverse=True)):
        rows = ''
        for m in meetings:
            if m['date'][:4] != y:
                continue
            d, links = dt.date.fromisoformat(m['date']), ''
            for key, label in (('minutes', 'Minutes'), ('financials', 'Financials')):
                f = m.get(key)
                links += f' <a href="../../{esc(U.quote(f))}">{label}</a>' if f and os.path.exists('site/' + f) else ''
            rows += f'<li><span>{d:%B} {d.day}</span>{links}</li>'
        out += f'<details{" open" if not n else ""}><summary>{y}</summary><ul class="meetings">{rows}</ul></details>'
    return f'<div class="acc">{out}</div>'


def write(out, events):
    if not os.path.exists(SHELL):
        return
    top, bottom = shell()
    for e in events:
        os.makedirs(f"{out}/new/event/{e['slug']}", exist_ok=True)
        named = e['title'] if e['start'][:4] in e['title'] else f"{e['title']} {e['start'][:4]}"  # yearly events: one title each in Google
        excerpt = re.sub(r'\s*\[(…|&hellip;)\]\s*$', '…', e['excerpt'])
        open(f"{out}/new/event/{e['slug']}/index.html", 'w', encoding='utf-8').write(fill(top, named, excerpt) + event_page(e) + bottom)

    p = f'{out}/new/about/index.html'
    t, n = re.subn(r'<!-- board meetings:.*?-->', lambda m: meetings_list(), open(p, encoding='utf-8').read())
    if n != 1:
        raise SystemExit('site/new/about/index.html must contain the "board meetings" marker once')
    open(p, 'w', encoding='utf-8').write(t)

    # "More to do" on the activity pages shows the pictures chosen on the Activities page
    acts = open(f'{out}/new/activities/index.html', encoding='utf-8').read()
    pics = {}
    for card in acts.split('data-edit-item>')[1:]:
        im, link = re.search(r'<img\b[^>]*>', card), re.search(r'href="\.\./page/([\w-]+)/"', card)
        if im and link:
            pics[link[1]] = re.sub(r'(?<![./])\.\./', '../../', re.sub(r' data-edit="[^"]*"', '', im[0]))
    for p in glob.glob(f'{out}/new/page/*/index.html'):
        t = open(p, encoding='utf-8').read()
        t = re.sub(r'<img\b[^>]*>(</div><h3>[^<]*</h3><a class="more" href="\.\./\.\./page/([\w-]+)/">)', lambda m: pics.get(m[2], '') + m[1] if m[2] in pics else m[0], t)
        open(p, 'w', encoding='utf-8').write(t)

    # search list, and a new address for styles and scripts whenever they change
    tag = {f: hashlib.sha1(open(f'{out}/new/assets/{f}', 'rb').read()).hexdigest()[:8] for f in ('redesign.css', 'redesign.js')}
    found = []
    for p in sorted(glob.glob(f'{out}/new/**/index.html', recursive=True)):
        t = open(p, encoding='utf-8').read()
        path = os.path.relpath(p, f'{out}/new')[:-len('index.html')].replace(os.sep, '/')
        if path != 'search/':
            main = re.sub(r'<(script|style|svg|nav)\b.*?</\1>|<!--.*?-->', ' ', t[t.index('<main'):t.index('</main>')], flags=re.S)
            words = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', ' ', main))).strip()
            title = NAME if not path else html.unescape(re.sub(r'<[^>]*>', '', re.search(r'<h1\b[^>]*>(.*?)</h1>', t, re.S)[1])).strip()
            found.append({'path': path, 'title': title, 'text': words})
        t = re.sub(r'(redesign\.(?:css|js))"', lambda m: f'{m[1]}?v={tag[m[1]]}"', t)
        # not for search engines while the current pages are still the real ones
        if 'name="robots"' not in t:
            t = t.replace('<meta charset', '<meta name="robots" content="noindex"><meta charset', 1)
        open(p, 'w', encoding='utf-8').write(t)
    json.dump(found, open(f'{out}/new/data/search.json', 'w', encoding='utf-8'), ensure_ascii=False)


def analytics(out, preview):
    """Google Analytics on every public page, only when an ID is set and the site is on its real address."""
    try:
        gid = json.load(open('site/data/settings.json', encoding='utf-8')).get('googleAnalytics', '').strip()
    except FileNotFoundError:
        gid = ''
    if not gid:
        return
    if not re.fullmatch(r'G-[A-Z0-9]+', gid):
        raise SystemExit(f'site/data/settings.json: "{gid}" is not a Google Analytics ID. It looks like G-XXXXXXXXXX.')
    if preview:
        print('Google Analytics is set, and starts when the site is on its real address')
        return
    for p in glob.glob(f'{out}/**/*.html', recursive=True):
        if not p.startswith(f'{out}/admin/'):
            t = open(p, encoding='utf-8').read()
            up = '../' * os.path.relpath(p, out).count(os.sep)
            t = t.replace('</head>', f'<script defer src="{up}assets/analytics.js" data-id="{gid}"></script></head>', 1)
            open(p, 'w', encoding='utf-8').write(t.replace('<!-- analytics -->', PRIVACY))
