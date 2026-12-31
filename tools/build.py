#!/usr/bin/env python3
"""Make the published copy of the site: python3 tools/build.py --out _site --url https://example.org

Copies site/ and adds what depends on the address, the events or the board meetings:
event pages and the board meeting list (see pages.py),
calendar files (.ics), sitemap.xml, robots.txt, and the 404 page's base address.
At a github.io test address every page is marked noindex, so the copy does not
compete with the live site in Google. That stops once the real domain is set.
"""
import argparse, datetime as dt, hashlib, html, json, os, re, shutil
import urllib.parse as U
import pages as made
import redesign
import seo

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='_site')
ap.add_argument('--url', required=True)
a = ap.parse_args()
url = a.url.rstrip('/')
OUT = a.out
DOMAIN = 'https://www.sierragoldparksfoundation.org'
preview = U.urlsplit(url).hostname not in ('www.sierragoldparksfoundation.org', 'sierragoldparksfoundation.org')

if os.path.isdir(OUT):
    shutil.rmtree(OUT)
shutil.copytree('site', OUT)
events = [e for e in json.load(open('site/data/events.json', encoding='utf-8')) if not e.get('hidden')]


# ---------- calendar files ----------
def esc(s):
    return s.replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,').replace('\n', '\\n')


def fold(line):
    out, cur = [], b''
    for ch in line:
        b = ch.encode()
        if len(cur) + len(b) > 73:
            out.append(cur.decode()); cur = b' '
        cur += b
    return '\r\n'.join(out + [cur.decode()])


ZONE = """BEGIN:VTIMEZONE
TZID:America/Los_Angeles
BEGIN:DAYLIGHT
TZOFFSETFROM:-0800
TZOFFSETTO:-0700
TZNAME:PDT
DTSTART:20070311T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0700
TZOFFSETTO:-0800
TZNAME:PST
DTSTART:20071104T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE""".split('\n')


def vevent(e):
    s, f = (dt.datetime.strptime(e[k], '%Y-%m-%d %H:%M') for k in ('start', 'end'))
    out = ['BEGIN:VEVENT', f"UID:{e['id']}@sierragoldparksfoundation.org", 'DTSTAMP:' + s.strftime('%Y%m%dT%H%M%SZ')]
    if e['allDay']:
        out += ['DTSTART;VALUE=DATE:' + s.strftime('%Y%m%d'), 'DTEND;VALUE=DATE:' + (f + dt.timedelta(days=1)).strftime('%Y%m%d')]
    else:
        out += [f'DTSTART;TZID=America/Los_Angeles:{s:%Y%m%dT%H%M%S}', f'DTEND;TZID=America/Los_Angeles:{f:%Y%m%dT%H%M%S}']
    desc = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'</p>|<br ?/?>', '\n', e['description']))).strip()
    out += ['SUMMARY:' + esc(e['title']), 'DESCRIPTION:' + esc(re.sub(r'\n{2,}', '\n', desc)), f"URL:{url}/event/{e['slug']}/"]
    v = e.get('venue')
    if v:
        out.append('LOCATION:' + esc(', '.join(x for x in (v['name'], v['street'], v['city'], v['region'], v['postalCode']) if x)))
    return out + ['END:VEVENT']


def ics(path, evs):
    lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sierra Gold Parks Foundation//Events//EN', 'X-WR-CALNAME:Sierra Gold Parks Foundation'] + ZONE
    for e in evs:
        lines += vevent(e)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8', newline='').write('\r\n'.join(fold(x) for x in lines + ['END:VCALENDAR']) + '\r\n')


for e in events:
    ics(f"{OUT}/event/{e['slug']}/{e['slug']}.ics", [e])
ics(f'{OUT}/events/events.ics', events)

made.write_events(OUT, events, url)
made.write_meetings(OUT)
made.write_page_list(OUT)
redesign.write(OUT, events)
seo.write(OUT, events, url, preview)
# the update page watches this to know when a change is online
json.dump({'version': os.environ.get('GITHUB_SHA', 'local')}, open(f'{OUT}/data/version.json', 'w'))

# ---------- pages ----------
VERSION = {f: hashlib.sha1(open(f'{OUT}/assets/{f}', 'rb').read()).hexdigest()[:8] for f in os.listdir(f'{OUT}/assets') if f.endswith('.js')}
pages = []
for root, _, files in os.walk(OUT):
    if 'index.html' in files:
        pages.append(os.path.relpath(root, OUT).replace('.', '', 1) if root == OUT else os.path.relpath(root, OUT) + '/')
    for f in files:
        if f.endswith('.html'):
            p = os.path.join(root, f); t = open(p, encoding='utf-8').read(); t0 = t
            # a new address whenever our own scripts change, so browsers never keep an old copy
            t = re.sub(r'(src="[^"]*assets/([\w-]+\.js))"', lambda m: f'{m[1]}?v={VERSION[m[2]]}"' if m[2] in VERSION else m[0], t)
            if preview:
                t = re.sub(r"<meta name=['\"]robots['\"][^>]*>", '', t)
                t = re.sub(r'(<head[^>]*>|<!DOCTYPE html>(?=<meta))', r'\1<meta name="robots" content="noindex">', t, count=1)
            if p == os.path.join(OUT, '404.html'):
                t = re.sub(r'<base href="[^"]*">', f'<base href="{url}/">', t)
            if t != t0:
                open(p, 'w', encoding='utf-8').write(t)
skip = re.compile(r'^(admin/|new/|home/|search/|events/(list|month)/|tickets-|\d{4}/)')
with open(f'{OUT}/sitemap.xml', 'w') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    f.writelines(f'<url><loc>{url}/{p}</loc></url>\n' for p in sorted(pages) if not skip.match(p))
    f.write('</urlset>\n')
open(f'{OUT}/robots.txt', 'w').write(f'User-agent: *\nDisallow:\n\nSitemap: {url}/sitemap.xml\n')
open(f'{OUT}/.nojekyll', 'w').close()
redesign.analytics(OUT, preview)
print(len(pages), 'pages,', len(events), 'events,', 'preview (noindex)' if preview else 'live')
