/*
 * The update page: events and board minutes, for someone who is not technical.
 *
 * Each save is one commit to the website's GitHub repository, which republishes
 * the site. The key comes from a private sign-in link (made at ?setup) and stays
 * in this browser. ?practice works on a copy in memory and saves nothing.
 */
(function () {
  'use strict';
  var CFG = window.ADMIN, STORE = 'sgpf_update_page';
  var API = 'https://api.github.com/repos/' + CFG.owner + '/' + CFG.repo;
  var EVENTS = 'site/data/events.json', MEETINGS = 'site/data/meetings.json';
  var FOUNDATION = 'Sierra Gold Parks Foundation';
  var MONTHS = 'January February March April May June July August September October November December'.split(' ');
  var cat = { em: { slug: 'empire-mine', name: 'Empire Mine' }, sy: { slug: 'south-yuba-river', name: 'South Yuba River' }, br: { slug: 'bridgeport', name: 'Bridgeport' }, md: { slug: 'malakoff-diggins', name: 'Malakoff Diggins' } };
  var PARKS = [
    { cats: [cat.em], v: { name: 'Empire Mine State Historic Park', street: '10791 Empire Street', city: 'Grass Valley', region: 'CA', postalCode: '95945', country: 'United States', phone: '(530) 273-8522' } },
    { cats: [cat.br, cat.sy], v: { name: 'South Yuba River State Park', street: '17660 Pleasant Valley Road', city: 'Penn Valley', region: 'CA', postalCode: '95946', country: 'United States', phone: '(530) 432-2546' } },
    { cats: [cat.md], v: { name: 'Malakoff Diggins State Historic Park', street: '23579 North Bloomfield Road', city: 'Nevada City', region: 'CA', postalCode: '95959', country: 'United States', phone: '(530) 265-2740' } }
  ];
  var S = { key: '', name: '', made: '', practice: false, events: [], meetings: [], editing: null, base: null, photo: null, dirty: false, local: {}, pages: {} };
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  function niceDate(d, noYear) { var p = d.split('-'); return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + (noYear ? '' : ', ' + p[0]); }
  function niceTime(t) { var h = +t.slice(0, 2); return (h % 12 || 12) + ':' + t.slice(3, 5) + (h < 12 ? ' am' : ' pm'); }
  function slug(s) { return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-$/, '') || 'event'; }

  // ---------- messages ----------
  function status(html, kind) { var s = $('status'); s.innerHTML = html; s.className = kind || ''; s.hidden = !html; }
  function showError(id, text) { var e = $(id); e.textContent = text || ''; e.hidden = !text; if (text) e.scrollIntoView({ block: 'nearest' }); }
  // A small window with a question. onYes may return a promise; the window stays open if it fails.
  function ask(o) {
    var d = $('dlg'); $('dlg-title').textContent = o.title; $('dlg-body').innerHTML = o.html || ''; showError('dlg-error', '');
    var box = $('dlg-buttons'); box.innerHTML = '';
    (o.buttons || [{ text: o.yes, run: o.onYes, cls: o.danger ? 'danger' : '' }]).concat([{ text: o.cancel || 'Cancel', cls: 'sec' }]).forEach(function (b) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.cls || ''); el.textContent = b.text;
      el.onclick = function () {
        if (!b.run) return d.close();
        showError('dlg-error', ''); var all = box.querySelectorAll('button'), was = el.textContent;
        all.forEach(function (x) { x.disabled = true; }); el.textContent = 'One moment…';
        Promise.resolve().then(b.run).then(function () { d.close(); }, function (e) { showError('dlg-error', e.message); })
          .then(function () { all.forEach(function (x) { x.disabled = false; }); el.textContent = was; });
      };
      box.appendChild(el);
    });
    d.showModal();
  }
  $('dlg').addEventListener('cancel', function (ev) { if ($('dlg-buttons').querySelector(':disabled')) ev.preventDefault(); });
  $('dlg').querySelector('form').addEventListener('submit', function (ev) { ev.preventDefault(); });

  // ---------- GitHub ----------
  function fail(text, code) { var e = new Error(text); e.code = code; return e; }
  function gh(path, method, body, raw) { // raw: true for a data file, 'text' for a page
    return fetch(API + path, { method: method || 'GET', cache: 'no-store', body: body ? JSON.stringify(body) : undefined, headers: { Authorization: 'Bearer ' + S.key, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } })
      .catch(function () { throw fail('The internet connection dropped. Nothing was changed. Please try again.', 0); })
      .then(function (r) {
        if (r.ok) return raw === 'text' ? r.text() : r.json();
        if (r.status === 401) throw fail('Your sign-in link has stopped working. Ask the person who looks after the website for a new one.', 401);
        if (r.status === 403 || r.status === 404) throw fail('Your sign-in link is not allowed to change the website. Ask the person who looks after the website for a new one.', r.status);
        throw fail('GitHub, which holds the website, had a problem (' + r.status + '). Please try again in a few minutes.', r.status);
      });
  }
  function readAt(path, ref) { return gh('/contents/' + path + '?ref=' + ref, 'GET', null, /\.html$/.test(path) ? 'text' : true); }

  // Take the newest copy of a data file, apply one change, and save it with any new files as a single commit.
  // If someone else saved in between, start again from their version.
  // For a page (.html), change gets the page's text and returns the new text.
  function save(path, message, files, change) {
    var page = /\.html$/.test(path);
    if (S.practice && page) return Promise.resolve().then(function () { return { data: change(S.pages[path]) }; });
    if (S.practice) {
      var copy = JSON.parse(JSON.stringify(path === EVENTS ? S.events : S.meetings));
      return Promise.resolve().then(function () { change(copy); return { data: copy }; });
    }
    var tree;
    return Promise.all(files.map(function (f) {
      return gh('/git/blobs', 'POST', { content: f.base64, encoding: 'base64' }).then(function (b) { return { path: 'site/' + f.path, mode: '100644', type: 'blob', sha: b.sha }; });
    })).then(function (t) { tree = t; return attempt(1); });
    function attempt(n) {
      var head, data;
      return gh('/git/ref/heads/' + CFG.branch).then(function (r) { head = r.object.sha; return Promise.all([gh('/git/commits/' + head), readAt(path, head)]); })
        .then(function (r) {
          data = page ? change(r[1]) : (change(r[1]), r[1]);
          return gh('/git/trees', 'POST', { base_tree: r[0].tree.sha, tree: tree.concat([{ path: path, mode: '100644', type: 'blob', content: page ? data : JSON.stringify(data, null, 1) + '\n' }]) });
        }).then(function (t) { return gh('/git/commits', 'POST', { message: message + (S.name ? ' (' + S.name + ')' : ''), tree: t.sha, parents: [head] }); })
        .then(function (c) {
          return gh('/git/refs/heads/' + CFG.branch, 'PATCH', { sha: c.sha, force: false }).then(function () { return { data: data, version: c.sha }; }, function (e) {
            if ((e.code === 409 || e.code === 422) && n < 4) return attempt(n + 1);
            throw e;
          });
        });
    }
  }

  // After a save, watch the website until the new version is online.
  var watching = 0;
  function saved(version, see) {
    var me = ++watching, tries = 0;
    if (S.practice) return status('Practice mode: that worked, but nothing was changed on the website.');
    status('Saved. It will be on the website in a minute or two…', 'wait');
    (function look() {
      setTimeout(function () {
        if (me !== watching) return;
        fetch('../data/version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (v) {
          if (me !== watching) return;
          if (v.version === version) return status('It is on the website now.' + (see ? ' <a href="' + esc(see) + '?v=' + version.slice(0, 7) + '" target="_blank">See it</a>' : ''));
          if (++tries < 60) return look();
          status('Your change is saved, but it is taking longer than usual to appear. If it is not on the website in an hour, tell the person who looks after it.', 'wait');
        });
      }, 8000);
    })();
  }

  // ---------- signing in ----------
  function view(name) { ['v-login', 'v-setup', 'v-app'].forEach(function (v) { $(v).hidden = v !== name; }); $('signout').hidden = name !== 'v-app' || S.practice; }
  function packKey(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function openKey(s) { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); }

  function start() {
    if (window.top !== window.self) return;  // never inside another website's frame, where clicks could be tricked
    var q = new URLSearchParams(location.search), m = location.hash.match(/^#signin=([\w-]+)/), who = null;
    if (m) {
      try { who = openKey(m[1]); localStorage.setItem(STORE, JSON.stringify(who)); } catch (e) { status('That sign-in link looks incomplete. Open it straight from the email, or copy all of it.', 'bad'); }
      history.replaceState(null, '', location.pathname);
    }
    if (!m && q.has('setup')) return view('v-setup');
    S.practice = !m && q.has('practice');
    if (!S.practice) {
      try { who = who || JSON.parse(localStorage.getItem(STORE)); } catch (e) { /* signed out */ }
      if (!who || !who.k) return view('v-login');
      S.key = who.k; S.name = who.n || ''; S.made = who.d || '';
    }
    load();
  }
  function load() {
    status('Opening…', 'wait');
    var get = S.practice
      ? Promise.all(['events', 'meetings'].map(function (f) { return fetch('../data/' + f + '.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }); }))
      : gh('/git/ref/heads/' + CFG.branch).then(function (r) { return Promise.all([readAt(EVENTS, r.object.sha), readAt(MEETINGS, r.object.sha)]); });
    get.then(function (r) {
      S.events = r[0]; S.meetings = r[1]; status('');
      $('practice').hidden = !S.practice;
      if (S.made) {
        var left = Math.round((new Date(S.made).getTime() + 365 * 864e5 - Date.now()) / 864e5);
        $('expiring').hidden = left > 30;
        $('expiring').textContent = 'Your sign-in link stops working in about ' + Math.max(left, 0) + ' days. Please ask the person who looks after the website for a new one.';
      }
      view('v-app'); drawEvents(); drawYears();
    }).catch(function (e) { view('v-login'); status(esc(e.message), 'bad'); });
  }
  $('signout').onclick = function () { localStorage.removeItem(STORE); S.key = ''; status(''); view('v-login'); };

  $('repo-name').textContent = CFG.repo;
  $('make-key').href = 'https://github.com/settings/personal-access-tokens/new?name=Website+update+page&description=Lets+one+person+update+events+and+board+minutes&target_name=' + CFG.owner + '&expires_in=365&contents=write';
  $('k-go').onclick = function () {
    var btn = this, key = $('k-key').value.trim(), name = $('k-name').value.trim();
    $('k-out').hidden = true;
    if (!key || !name) return status('Paste the key and type a first name.', 'bad');
    btn.disabled = true; S.key = key; status('Checking the key…', 'wait');
    // Storing an unused scrap of text proves the key may write, without changing the website.
    gh('/git/blobs', 'POST', { content: 'key check', encoding: 'utf-8' }).then(function () {
      status(''); $('k-who').textContent = name; $('k-out').hidden = false;
      $('k-link').value = location.origin + location.pathname + '#signin=' + packKey({ k: key, n: name, d: today() });
      $('k-key').value = '';
    }, function (e) { status(e.code ? 'GitHub did not accept that key. Check that you picked the ' + esc(CFG.repo) + ' repository and copied the whole key.' : esc(e.message), 'bad'); })
      .then(function () { btn.disabled = false; S.key = ''; });
  };
  $('k-copy').onclick = function () { var b = this; $('k-link').select(); navigator.clipboard.writeText($('k-link').value).then(function () { b.textContent = 'Copied'; }, function () { document.execCommand('copy'); }); };

  // ---------- tabs ----------
  function tab(name) { ['events', 'minutes', 'pages'].forEach(function (t) { $('tab-' + t).setAttribute('aria-selected', t === name); $('t-' + t).hidden = t !== name; }); document.querySelector('main').classList.toggle('wide', name === 'pages'); }
  $('tab-events').onclick = function () { tab('events'); };
  $('tab-minutes').onclick = function () { tab('minutes'); };
  $('tab-pages').onclick = function () { tab('pages'); window.UPDATE.pagesTab(); };
  window.addEventListener('beforeunload', function (ev) { if (S.dirty) ev.preventDefault(); });

  // ---------- list of events ----------
  function whenText(e) {
    var a = e.start.slice(0, 10), b = e.end.slice(0, 10), t = niceDate(a) + (b !== a ? ' to ' + niceDate(b) : '');
    return e.allDay ? t : t + ', ' + niceTime(e.start.slice(11)) + (e.end !== e.start ? ' to ' + niceTime(e.end.slice(11)) : '');
  }
  function drawEvents() {
    var now = today();
    function rows(list, buttons) {
      return list.map(function (e) {
        return '<div class="item"><div class="what"><b>' + esc(e.title) + '</b>' + esc(whenText(e)) + (e.venue ? '<br><span class="hint">' + esc(e.venue.name) + '</span>' : '') + '</div><div class="btns">' +
          buttons.map(function (b) { return '<button class="btn sec small" data-act="' + b[0] + '" data-id="' + e.id + '" aria-label="' + b[1] + ': ' + esc(e.title) + '">' + b[1] + '</button>'; }).join('') + '</div></div>';
      }).join('');
    }
    var on = S.events.filter(function (e) { return !e.hidden; }), off = S.events.filter(function (e) { return e.hidden; });
    var up = on.filter(function (e) { return e.end.slice(0, 10) >= now; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var past = on.filter(function (e) { return e.end.slice(0, 10) < now; }).sort(function (a, b) { return a.start < b.start ? 1 : -1; });
    $('ev-up').innerHTML = rows(up, [['edit', 'Change']]) || '<p class="hint">Nothing coming up yet.</p>';
    $('ev-past').innerHTML = rows(past, [['again', 'Use again'], ['edit', 'Change']]); $('n-past').textContent = past.length;
    $('ev-removed').innerHTML = rows(off, [['back', 'Put back']]); $('n-removed').textContent = off.length; $('box-removed').hidden = !off.length;
  }
  $('ev-list').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]'); if (!b) return;
    var e = S.events.filter(function (x) { return x.id === +b.dataset.id; })[0];
    if (b.dataset.act === 'edit') return openForm(e, e);
    if (b.dataset.act === 'again') return openForm(null, e);
    b.disabled = true; status('Saving…', 'wait');
    hide(e, false).catch(function (x) { b.disabled = false; status(esc(x.message), 'bad'); });
  });
  function hide(e, off) {
    return save(EVENTS, (off ? 'Remove event: ' : 'Put back event: ') + e.title, [], function (list) {
      list.forEach(function (x) { if (x.id === e.id) { if (off) x.hidden = true; else delete x.hidden; } });
    }).then(function (r) { S.events = r.data; closeForm(); saved(r.version, off ? '' : '../event/' + e.slug + '/'); });
  }

  // ---------- the event form ----------
  $('f-venue').innerHTML = '<option value="">Choose a place…</option>' + PARKS.map(function (p, i) { return '<option value="' + i + '">' + esc(p.v.name) + '</option>'; }).join('') + '<option value="other">Somewhere else</option><option value="none">No place to show</option>';
  $('ev-add').onclick = function () { openForm(null, null); };

  // editing: the event being changed, or null for a new one. from: the event to fill the form with.
  function openForm(editing, from) {
    S.editing = editing; S.base = from; S.photo = null; S.dirty = false; showError('ev-error', '');
    $('ev-heading').textContent = editing ? 'Change this event' : from ? 'Use “' + from.title + '” again' : 'Add an event';
    $('ev-save').textContent = editing ? 'Save the changes' : 'Put it on the website';
    $('ev-remove').hidden = !editing; $('again-note').hidden = !!editing || !from;
    $('f-title').value = from ? from.title : '';
    $('f-date').value = editing ? from.start.slice(0, 10) : '';
    $('f-start').value = from && !from.allDay ? from.start.slice(11) : ''; $('f-end').value = from && !from.allDay ? from.end.slice(11) : '';
    $('f-allday').checked = !!(from && from.allDay);
    $('f-multi').checked = !!(from && from.start.slice(0, 10) !== from.end.slice(0, 10)); $('f-last').value = editing ? from.end.slice(0, 10) : '';
    var v = from && from.venue, park = -1;
    if (v) PARKS.forEach(function (p, i) { if (p.v.name === v.name) park = i; });
    $('f-venue').value = !from ? '' : !v ? 'none' : park >= 0 ? park : 'other';
    var o = park < 0 && v || {};
    $('p-name').value = o.name || ''; $('p-street').value = o.street || ''; $('p-city').value = o.city || ''; $('p-zip').value = o.postalCode || '';
    $('f-desc').innerHTML = from ? clean(from.description) : '<p><br></p>';
    $('f-cost').value = from ? from.cost : ''; $('f-web').value = from ? from.website : '';
    $('f-photo').value = ''; preview(from && from.image ? S.local[from.image.src] || '../' + from.image.src : '');
    toggles(); $('ev-list').hidden = true; $('ev-form').hidden = false; window.scrollTo(0, 0);
    if (!editing) (from ? $('f-date') : $('f-title')).focus();
  }
  function closeForm() { S.dirty = false; $('ev-form').hidden = true; $('ev-list').hidden = false; drawEvents(); window.scrollTo(0, 0); }
  function toggles() {
    document.querySelectorAll('.timed').forEach(function (x) { x.hidden = $('f-allday').checked; });
    $('last-day').hidden = !$('f-multi').checked; $('other-place').hidden = $('f-venue').value !== 'other';
  }
  $('ev-form').addEventListener('input', function () { S.dirty = true; });
  $('ev-form').addEventListener('change', toggles);
  $('ev-cancel').onclick = function () { if (S.dirty) ask({ title: 'Leave without saving?', html: '<p>What you typed will be lost.</p>', yes: 'Leave without saving', danger: true, cancel: 'Keep working', onYes: closeForm }); else closeForm(); };
  $('ev-remove').onclick = function () { var e = S.editing; ask({ title: 'Remove “' + e.title + '”?', html: '<p>It comes off the website. You can put it back later from “Removed events”.</p>', yes: 'Remove it', danger: true, onYes: function () { return hide(e, true); } }); };

  // description: keep paragraphs, bold, italics, lists, small headings and links; drop everything else (such as Word's styling)
  function clean(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html'), KEEP = { P: 1, BR: 1, STRONG: 1, EM: 1, UL: 1, OL: 1, LI: 1, H3: 1, H4: 1, A: 1 };
    var SWAP = { B: 'STRONG', I: 'EM', DIV: 'P', H1: 'H3', H2: 'H3', H5: 'H4', H6: 'H4' }, BLOCK = 'P,UL,OL,H3,H4,DIV,H1,H2,H5,H6,TABLE,BLOCKQUOTE';
    function walk(node, out) {
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) return out.appendChild(document.createTextNode(n.data));
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|TITLE|META|LINK|TEMPLATE|SVG)$/i.test(n.tagName)) return;
        var tag = SWAP[n.tagName] || n.tagName;
        if (tag === 'P' && n.querySelector(BLOCK)) tag = '';
        if (tag === 'A' && !/^(https?:|mailto:|tel:)/i.test(n.getAttribute('href') || '')) tag = '';
        if (!KEEP[tag]) return walk(n, out);
        var el = document.createElement(tag); if (tag === 'A') el.setAttribute('href', n.getAttribute('href'));
        walk(n, el); out.appendChild(el);
      });
    }
    var box = document.createElement('div'), res = document.createElement('div'), para = null;
    walk(doc.body, box);
    // loose text becomes paragraphs; empty ones go
    Array.prototype.slice.call(box.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && /^(P|UL|OL|H3|H4)$/.test(n.tagName)) { para = null; if (n.textContent.replace(/\u00a0/g, ' ').trim()) res.appendChild(n); return; }
      if (!para) { if (!n.textContent.trim()) return; para = document.createElement('p'); res.appendChild(para); }
      para.appendChild(n);
    });
    return Array.prototype.map.call(res.children, function (x) { return x.outerHTML; }).join('\n');
  }
  function plain(html) { var d = new DOMParser().parseFromString(html.replace(/<\/(p|li|h\d)>|<br>/g, ' $&'), 'text/html'); return d.body.textContent.replace(/\s+/g, ' ').trim(); }
  document.execCommand('defaultParagraphSeparator', false, 'p');
  $('f-desc').addEventListener('paste', function (ev) {
    var h = ev.clipboardData.getData('text/html'), t = ev.clipboardData.getData('text/plain'); ev.preventDefault();
    document.execCommand('insertHTML', false, h ? clean(h) : t.split(/\n\s*\n/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join(''));
  });
  document.querySelector('.tools').addEventListener('mousedown', function (ev) { ev.preventDefault(); });
  document.querySelector('.tools').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.do !== 'link') { $('f-desc').focus(); return document.execCommand(b.dataset.do); }
    var sel = getSelection(), range = sel.rangeCount && $('f-desc').contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null, words = range ? range.toString() : '';
    ask({
      title: 'Add a link', html: '<label for="l-text">Words to show</label><input type="text" id="l-text" value="' + esc(words) + '"><label for="l-url">Web address</label><input type="text" id="l-url" inputmode="url" placeholder="www.example.org">', yes: 'Add the link',
      onYes: function () {
        var u = address($('l-url').value), w = $('l-text').value.trim(); if (!u) throw new Error('Please type the web address, such as www.example.org.');
        $('dlg').close(); $('f-desc').focus(); sel.removeAllRanges();
        if (!range) { range = document.createRange(); range.selectNodeContents($('f-desc').lastElementChild || $('f-desc')); range.collapse(false); }
        sel.addRange(range); document.execCommand('insertHTML', false, '<a href="' + esc(u) + '">' + esc(w || u) + '</a>'); S.dirty = true;
      }
    });
  });
  function address(s) {
    s = s.trim(); if (!s) return '';
    if (/^[^\s@\/]+@[^\s@]+\.\w+$/.test(s)) return 'mailto:' + s;
    if (!/^(https?:\/\/|mailto:)/i.test(s)) s = 'https://' + s;
    try { var u = new URL(s); return u.protocol === 'mailto:' || /\.\w/.test(u.hostname) ? u.href : ''; } catch (e) { return ''; }
  }

  // ---------- pictures ----------
  function preview(src) { $('f-preview').hidden = $('f-nophoto').hidden = !src; if (src) $('f-preview').src = src; else $('f-preview').removeAttribute('src'); }
  function shrink(img, max) {
    var k = Math.min(1, max / img.naturalWidth, max * 1.4 / img.naturalHeight), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return { url: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height };
  }
  $('f-photo').onchange = function () {
    var f = this.files[0]; if (!f) return; showError('ev-error', '');
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () { S.photo = { big: shrink(img, 1500), small: shrink(img, 705) }; URL.revokeObjectURL(url); preview(S.photo.big.url); };
    img.onerror = function () { $('f-photo').value = ''; showError('ev-error', 'This page cannot read that file as a picture. Please choose a JPG or PNG. If your flyer is a PDF, take a screenshot of it and use that.'); };
    img.src = url;
  };
  $('f-nophoto').onclick = function () { S.photo = 'none'; $('f-photo').value = ''; S.dirty = true; preview(''); };
  function folder() { return 'wp-content/uploads/' + today().slice(0, 4) + '/' + today().slice(5, 7) + '/'; }
  function stamp() { return Date.now().toString(36).slice(-5); }

  // ---------- saving an event ----------
  function collect() {
    var title = $('f-title').value.trim(), date = $('f-date').value, all = $('f-allday').checked, last = $('f-multi').checked ? $('f-last').value : date, place = $('f-venue').value;
    var a = $('f-start').value, b = $('f-end').value || ($('f-multi').checked ? '' : a), old = S.editing || {}, base = S.base || {}, web = $('f-web').value.trim();
    if (!title) throw new Error('Please type the name of the event.');
    if (!date) throw new Error('Please choose the date.');
    if (!/^20\d\d-/.test(date) || (last && !/^20\d\d-/.test(last))) throw new Error('Please check the year of the date.');
    if (!last) throw new Error('Please choose the last day.');
    if (last < date) throw new Error('The last day is before the first day.');
    if (!all && !a) throw new Error('Please type the time it starts, or tick “All day”.');
    if (!all && !b) throw new Error('Please type the time it ends on the last day.');
    if (!all && last === date && b < a) throw new Error('The event ends before it starts. Check am and pm.');
    if (place === '') throw new Error('Please choose where the event is.');
    if (place === 'other' && !$('p-name').value.trim()) throw new Error('Please type the name of the place.');
    if (web && !address(web)) throw new Error('That website address does not look right. It should look like www.example.org.');
    var desc = clean($('f-desc').innerHTML), text = plain(desc), words = text.split(' ');
    if (!text) throw new Error('Please type a description.');
    var venue = place === 'none' ? null : place === 'other' ? { name: $('p-name').value.trim(), street: $('p-street').value.trim(), city: $('p-city').value.trim(), region: 'CA', postalCode: $('p-zip').value.trim(), country: 'United States', phone: '' } : PARKS[place].v;
    if (base.venue && venue && base.venue.name === venue.name && place !== 'other') venue = base.venue;
    var samePlace = (base.venue && base.venue.name) === (venue && venue.name) && S.base;
    return {
      id: old.id || Math.floor(Date.now() / 1000), slug: old.slug || '', title: title,
      start: date + ' ' + (all ? '00:00' : a), end: last + ' ' + (all ? '23:59' : b), allDay: all, featured: !!old.featured,
      cost: $('f-cost').value.trim(), website: web ? address(web) : '',
      categories: samePlace ? base.categories || [] : PARKS[place] ? PARKS[place].cats : [], tags: base.tags || [],
      venue: venue, organizer: base.organizer || [FOUNDATION], image: S.photo ? null : base.image || null,
      excerpt: words.slice(0, 55).join(' ') + (words.length > 55 ? ' […]' : ''), description: desc, generated: true, updated: today()
    };
  }
  $('ev-form').addEventListener('submit', function (ev) {
    ev.preventDefault(); showError('ev-error', '');
    var item, files = [], btn = $('ev-save'), was = btn.textContent, isNew = !S.editing;
    try { item = collect(); } catch (e) { return showError('ev-error', e.message); }
    if (S.photo && S.photo !== 'none') {
      var stem = folder() + slug(item.title) + '-' + stamp(), big = S.photo.big, small = S.photo.small, sets = [[stem + '.jpg', big.w + 'w']];
      files.push({ path: stem + '.jpg', base64: big.url.split(',')[1] });
      if (small.w < big.w) { var p = stem + '-' + small.w + 'x' + small.h + '.jpg'; files.push({ path: p, base64: small.url.split(',')[1] }); sets.unshift([p, small.w + 'w']); }
      item.image = { src: stem + '.jpg', srcset: sets, width: big.w, height: big.h, title: item.title }; S.local[item.image.src] = big.url;
    }
    btn.disabled = true; btn.textContent = 'Saving…'; status('Saving…', 'wait');
    save(EVENTS, (isNew ? 'Add event: ' : 'Change event: ') + item.title, files, function (list) {
      if (!item.slug) {
        var base = slug(item.title), year = item.start.slice(0, 4), n = 2, used = list.map(function (e) { return e.slug; });
        if (base.indexOf(year) < 0) base += '-' + year;
        for (item.slug = base; used.indexOf(item.slug) >= 0; n++) item.slug = base + '-' + n;
      }
      var at = -1; list.forEach(function (e, i) { if (e.id === item.id) at = i; });
      if (at >= 0) list[at] = item; else list.push(item);
      list.sort(function (x, y) { return x.start < y.start ? -1 : x.start > y.start ? 1 : 0; });
    }).then(function (r) { S.events = r.data; closeForm(); saved(r.version, '../event/' + item.slug + '/'); }, function (e) { status(''); showError('ev-error', e.message + ' What you typed is still here.'); })
      .then(function () { btn.disabled = false; btn.textContent = was; });
  });

  // ---------- board meetings ----------
  var KIND = { minutes: 'Minutes', financials: 'Financials' };
  function years() { var y = {}; S.meetings.forEach(function (m) { y[m.date.slice(0, 4)] = 1; }); return Object.keys(y).sort().reverse(); }
  function drawYears() {
    var open = {}; document.querySelectorAll('#years details').forEach(function (d) { open[d.dataset.year] = d.open; });
    var list = years(), next = String(+(list[0] || +today().slice(0, 4) - 1) + 1), offer = +next <= +today().slice(0, 4) + 1;
    $('years').innerHTML = (offer ? '<p><button class="btn sec" data-newyear="' + next + '">Set up the ' + next + ' meeting dates</button></p>' : '') + list.map(function (y, i) {
      var isOpen = y in open ? open[y] : i === 0 || y === today().slice(0, 4);
      return '<details class="card" data-year="' + y + '"' + (isOpen ? ' open' : '') + '><summary>' + y + ' board meetings</summary>' + S.meetings.filter(function (m) { return m.date.slice(0, 4) === y; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (m) {
        return '<div class="meet"><b class="d">' + niceDate(m.date, true) + '</b>' + Object.keys(KIND).map(function (k) {
          var f = m[k], label = KIND[k] + ' for ' + niceDate(m.date);
          return '<span class="f"><span class="k">' + KIND[k] + '</span>' + (f ? '<a href="' + esc(S.local[f] || '../' + encodeURI(f)) + '" target="_blank" aria-label="View ' + label + '">View</a><button class="plain" data-change="' + k + '" data-date="' + m.date + '" aria-label="Change ' + label + '">Change</button>' : '<button class="btn small" data-pdf="' + k + '" data-date="' + m.date + '" aria-label="Add ' + label + '">Add</button>') + '</span>';
        }).join('') + '<button class="plain e" data-date="' + m.date + '" data-meeting aria-label="Edit the date ' + niceDate(m.date) + '">Edit date</button></div>';
      }).join('') + '<p><button class="btn sec small" data-addmeeting="' + y + '">+ Add a meeting date</button></p></details>';
    }).join('');
  }
  function saveMeetings(message, files, change) {
    return save(MEETINGS, message, files, function (list) { change(list); list.sort(function (a, b) { return a.date < b.date ? -1 : 1; }); })
      .then(function (r) { S.meetings = r.data; drawYears(); saved(r.version, '../about/'); });
  }
  function find(list, date) { var m = list.filter(function (x) { return x.date === date; })[0]; if (!m) throw new Error('Someone else changed that meeting. Reload this page and try again.'); return m; }
  function checkDate(d, list) { if (!/^20\d\d-/.test(d)) throw new Error('Please choose a date.'); if (list.some(function (m) { return m.date === d; })) throw new Error('There is already a meeting on ' + niceDate(d) + '.'); }

  var target = null;
  function pick(kind, date) { target = { kind: kind, date: date }; $('pdf').value = ''; $('pdf').click(); }
  $('pdf').onchange = function () {
    var f = this.files[0], t = target; if (!f) return;
    var what = KIND[t.kind].toLowerCase() + ' for ' + niceDate(t.date);
    f.slice(0, 1024).text().then(function (head) {
      if (head.indexOf('%PDF') < 0) return ask({ title: 'That is not a PDF', html: '<p>Please save the document as a PDF first. In Word, use File, then Save As or Export, and choose PDF.</p>', buttons: [], cancel: 'OK' });
      if (f.size > 25e6) return ask({ title: 'That file is too big', html: '<p>It is ' + Math.round(f.size / 1e6) + ' MB and the limit is 25 MB. Scanning at a lower quality makes it smaller.</p>', buttons: [], cancel: 'OK' });
      var url = URL.createObjectURL(f);
      ask({
        title: 'Put this on the website?', html: '<p>These are the <b>' + what + '</b>:</p><p><a href="' + url + '" target="_blank">' + esc(f.name) + '</a></p><p class="hint">Click the file name to check it first. Anyone will be able to read it.</p>', yes: 'Yes, put it on the website',
        onYes: function () {
          var path = folder() + t.date + '-board-' + (t.kind === 'minutes' ? 'minutes' : 'financials') + '-' + stamp() + '.pdf';
          return base64(f).then(function (b) { S.local[path] = url; return saveMeetings('Add ' + what, [{ path: path, base64: b }], function (list) { find(list, t.date)[t.kind] = path; }); });
        }
      });
    });
  };
  function base64(f) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result.split(',')[1]); }; r.onerror = function () { no(new Error('That file could not be read. Please choose it again.')); }; r.readAsDataURL(f); }); }

  $('years').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; var d = b.dataset, date = d.date;
    if (d.pdf) return pick(d.pdf, date);
    if (d.change) {
      var what = KIND[d.change].toLowerCase() + ' for ' + niceDate(date);
      return ask({ title: 'Change the ' + what, cancel: 'Cancel', buttons: [
        { text: 'Choose a different file', run: function () { $('dlg').close(); pick(d.change, date); } },
        { text: 'Take it off the website', cls: 'danger', run: function () { return saveMeetings('Take off ' + what, [], function (list) { find(list, date)[d.change] = ''; }); } }] });
    }
    if ('meeting' in d) {
      return ask({ title: 'Meeting on ' + niceDate(date), html: '<label for="m-date">Date</label><input type="date" id="m-date" value="' + date + '">', buttons: [
        { text: 'Save the date', run: function () { var n = $('m-date').value; if (n === date) return; checkDate(n, S.meetings); return saveMeetings('Move meeting ' + date + ' to ' + n, [], function (list) { find(list, date).date = n; }); } },
        { text: 'Remove this meeting', cls: 'danger', run: function () { return saveMeetings('Remove meeting ' + date, [], function (list) { list.splice(list.indexOf(find(list, date)), 1); }); } }] });
    }
    if (d.addmeeting) {
      return ask({ title: 'Add a meeting date', html: '<label for="m-date">Date</label><input type="date" id="m-date" min="' + d.addmeeting + '-01-01">', yes: 'Add this date', onYes: function () { var n = $('m-date').value; checkDate(n, S.meetings); return saveMeetings('Add meeting ' + n, [], function (list) { checkDate(n, list); list.push({ date: n, minutes: '', financials: '' }); }); } });
    }
    if (d.newyear) {
      var y = +d.newyear, inputs = MONTHS.map(function (m, i) {
        var first = new Date(y, i, 1).getDay(), third = 1 + (4 - first + 7) % 7 + 14;
        return '<div><label for="y-' + i + '">' + m + '</label><input type="date" id="y-' + i + '" value="' + y + '-' + pad(i + 1) + '-' + pad(third) + '"></div>';
      }).join('');
      ask({ title: y + ' board meetings', html: '<p>These are the third Thursdays. Change any that are different. Clear a date if there is no meeting that month.</p><div class="grid">' + inputs + '</div>', yes: 'Put these on the website', onYes: function () {
        var dates = MONTHS.map(function (m, i) { return $('y-' + i).value; }).filter(Boolean);
        if (!dates.length) throw new Error('Please choose at least one date.');
        dates.forEach(function (x, i) { if (dates.indexOf(x) !== i) throw new Error(niceDate(x) + ' is in the list twice.'); if (x.slice(0, 4) !== String(y)) throw new Error(niceDate(x) + ' is not in ' + y + '.'); });
        return saveMeetings('Set up ' + y + ' board meetings', [], function (list) { dates.forEach(function (x) { if (!list.some(function (m) { return m.date === x; })) list.push({ date: x, minutes: '', financials: '' }); }); });
      } });
    }
  });

  // shared with pages.js
  window.UPDATE = { S: S, $: $, esc: esc, ask: ask, status: status, save: save, saved: saved, clean: clean, address: address, slug: slug, folder: folder, stamp: stamp, base64: base64, readPage: function (path) { return gh('/git/ref/heads/' + CFG.branch).then(function (r) { return readAt(path, r.object.sha); }); } };
  start();
})();
