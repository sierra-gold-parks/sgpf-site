/* New design: menu, header video, events, trail map, search. */
(function () {
  'use strict';
  var script = document.currentScript, NEW = script.getAttribute('data-new'), TOP = script.getAttribute('data-top');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // whole cards are links on the site, but not in the update page, which leaves this script out so words and photos can be clicked
  document.documentElement.classList.add('js');

  // ---------- header video: shown once its first picture is loaded, in one soft fade (header photos: early.js) ----------
  (function () {
    var film = $('.hero video'), pic = new Image(); if (!film) return;
    pic.src = film.poster;
    var on = function (now) { if (now) film.classList.add('now'); film.classList.add('on'); };
    if (pic.complete && pic.naturalWidth) on(true);
    else pic.decode().then(function () { on(); }, function () { on(); });
  })();

  // Pointing at a link to another page of the site fetches that page and its header photo a moment early.
  (function () {
    var done = {};
    if (navigator.connection && navigator.connection.saveData) return;
    function warm(ev) {
      var a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
      var u = a.href.split('#')[0];
      if (done[u] || a.origin !== location.origin || u === location.href.split('#')[0] || !/\/$/.test(a.pathname)) return;
      done[u] = 1;
      fetch(u).then(function (x) { return x.text(); }).then(function (t) {
        var d = new DOMParser().parseFromString(t, 'text/html'), im = d.querySelector('.head .pic img'), film = d.querySelector('.hero video');
        var abs = function (s) { return new URL(s, u).href; }, n = new Image();
        if (im) {
          n.sizes = im.getAttribute('sizes') || '';
          n.srcset = (im.getAttribute('srcset') || '').split(',').map(function (s) { var q = s.trim().split(/\s+/); return q[0] ? abs(q[0]) + ' ' + (q[1] || '') : ''; }).join(', ');
          n.src = abs(im.getAttribute('src'));
        } else if (film) n.src = abs(film.getAttribute('poster'));
        // and the first row of photos
        $$('main .card .ph img', d).slice(0, 4).forEach(function (c) { if (c.getAttribute('srcset')) return; (new Image()).src = abs(c.getAttribute('src')); });
      }).catch(function () {});
    }
    ['pointerover', 'touchstart', 'focusin'].forEach(function (k) { document.addEventListener(k, warm, { passive: true }); });
  })();

  // ---------- sections and cards fade in as they come into view ----------
  // Only parts below the first screen are ever hidden, and only here: without this script everything simply shows.
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A photo is only faded in once it is loaded and decoded, so it never pops in or paints in strips halfway through.
  function ready(el) {
    var pics = $$('img', el).concat(el.tagName === 'IMG' ? [el] : []);
    return Promise.race([
      Promise.all(pics.map(function (im) { im.loading = 'eager'; return im.decode ? im.decode().catch(function () {}) : null; })),
      new Promise(function (go) { setTimeout(go, 2500); })
    ]);
  }
  var seen = !calm && 'IntersectionObserver' in window && new IntersectionObserver(function (list) {
    var now = list.filter(function (x) { return x.isIntersecting; }).map(function (x) { seen.unobserve(x.target); return x.target; });
    // neighbours that arrive together wait for each other, then follow in order
    Promise.all(now.map(ready)).then(function () {
      now.forEach(function (el, n) {
        el.style.setProperty('--rd', Math.min(n, 4) * 0.09 + 's');
        el.classList.add('rv-in');
        setTimeout(function () { el.classList.remove('rv', 'rv-in'); el.style.removeProperty('--rd'); }, 1500);
      });
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  function reveal(root) {
    if (!seen) return;
    var fold = window.innerHeight;
    // photos on the first screen that are not here yet fade in once loaded, instead of popping in
    $$('.card .ph img', root).forEach(function (im) {
      if ((im.complete && im.naturalWidth) || im.closest('[data-trails]') || im.getBoundingClientRect().top >= fold) return;
      im.classList.add('wait');
      ready(im).then(function () { im.classList.add('here'); im.classList.remove('wait'); setTimeout(function () { im.classList.remove('here'); }, 700); });
    });
    $$('.sec-h, .split > *, .cols > *, .grid > *, .parks > a, .board > *, .spot, .gallery > *, .feed, .note, .news, .banner .wrap', root).filter(function (el) {
      return el.getBoundingClientRect().top >= fold && !el.closest('.acc') && !el.closest('[data-trails]');
    }).forEach(function (el) {
      if (el.closest('.rv')) return;
      el.classList.add('rv');
      seen.observe(el);
    });
  }
  reveal(document);

  // ---------- phone menu ----------
  var nav = $('.nav'), burger = $('.burger');
  if (burger) $('svg', burger).innerHTML = '<line x1="2" y1="5" x2="20" y2="5"/><line x1="2" y1="11" x2="20" y2="11"/><line x1="2" y1="17" x2="20" y2="17"/>';
  if (burger) burger.addEventListener('click', function () {
    burger.setAttribute('aria-expanded', String(nav.classList.toggle('open')));
  });
  // Escape closes the phone menu, or a drop-down opened by mouse or keyboard
  if (nav) document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (nav.classList.contains('open')) { nav.classList.toggle('open', false); burger.setAttribute('aria-expanded', 'false'); return burger.focus(); }
    $$('.menu > li', nav).forEach(function (li) {
      var sub = $('.sub', li); if (!sub || !(li.matches(':hover') || li.contains(document.activeElement))) return;
      if (sub.contains(document.activeElement)) $('a', li).focus();
      li.classList.add('shut');
    });
  });
  if (nav) $$('.menu > li', nav).forEach(function (li) {
    li.addEventListener('mouseleave', function () { li.classList.toggle('shut', false); });
    li.addEventListener('focusout', function (ev) { if (!li.contains(ev.relatedTarget)) li.classList.toggle('shut', false); });
  });

  // Choosing from the menu closes the drop-down once. It opens again only after the pointer has left it.
  if (nav) nav.addEventListener('click', function (ev) {
    var a = ev.target.closest('.menu a[href]'), li = a && a.closest('.menu > li');
    if (!a || !$('.sub', li) || a.target || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    li.classList.add('shut');
    if (a.href.split('#')[0] !== location.href.split('#')[0]) try { sessionStorage.setItem('menu-shut', '1'); } catch (e) {}
  });
  (function () {
    var root = document.documentElement, first = null, kinds = ['pointerover', 'touchstart', 'keydown'];
    if (!root.classList.contains('menu-shut')) return;
    function free(ev) {
      var li = ev.type === 'pointerover' && ev.target.closest('.menu > li');
      if (li && (!first || li === first)) { first = li; return; } // still resting on the item just used
      root.classList.toggle('menu-shut', false);
      kinds.forEach(function (k) { document.removeEventListener(k, free, true); });
    }
    kinds.forEach(function (k) { document.addEventListener(k, free, true); });
  })();
  // The Back button can show a page exactly as it was left, so undo the closing.
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) $$('.menu > li.shut', nav).forEach(function (li) { li.classList.toggle('shut', false); }); });

  // ---------- header video ----------
  var video = $('.hero video'), button = $('.vbtn');
  if (video && button) {
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
    if (still) { video.removeAttribute('autoplay'); video.pause(); }
    var show = function () {
      button.classList.toggle('paused', video.paused);
      button.setAttribute('aria-label', video.paused ? 'Play video' : 'Pause video');
    };
    button.addEventListener('click', function () { if (video.paused) video.play(); else video.pause(); });
    video.addEventListener('play', show); video.addEventListener('pause', show); show();
    // The caption names the park on screen. data-scenes is "start second:park" for each scene.
    var caption = $('.showing a'), names = { e: ['Empire Mine', 'empire-mine-state-historic-park'], y: ['South Yuba River', 'south-yuba-river-state-park'], m: ['Malakoff Diggins', 'malakoff-diggins-state-historic-park'] };
    var scenes = (video.getAttribute('data-scenes') || '').split(' ').filter(Boolean).map(function (x) { return x.split(':'); }), last = '';
    if (caption && scenes.length) video.addEventListener('timeupdate', function () {
      var now = scenes[0][1];
      scenes.forEach(function (s) { if (video.currentTime >= +s[0]) now = s[1]; });
      if (now !== last) { last = now; caption.textContent = names[now][0]; if (!calm && caption.animate) caption.animate([{ opacity: 0 }, { opacity: 1 }], 500); caption.href = NEW + 'page/' + names[now][1] + '/'; }
    });
  }

  // ---------- events ----------
  var MONTHS = 'January February March April May June July August September October November December'.split(' ');
  function parkNow() {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute;
  }
  function clock(t) { var h = +t.slice(11, 13); return (h % 12 || 12) + (t.slice(14, 16) === '00' ? '' : ':' + t.slice(14, 16)) + (h < 12 ? ' am' : ' pm'); }
  function day(t) { return MONTHS[+t.slice(5, 7) - 1] + ' ' + (+t.slice(8, 10)) + ', ' + t.slice(0, 4); }
  function card(e) {
    var same = e.start.slice(0, 10) === e.end.slice(0, 10);
    var when = day(e.start) + (same ? (e.allDay ? '' : ', ' + clock(e.start) + (e.start === e.end ? '' : ' to ' + clock(e.end))) : ' to ' + day(e.end));
    var im = e.image, src = im ? im.src : 'new/assets/img/lawn-picnic-560.jpg';
    if (im) (im.srcset || []).forEach(function (s) { if (parseInt(s[1], 10) >= 600 && parseInt(s[1], 10) < 800) src = s[0]; });
    return '<div class="card evt' + (im && im.height > im.width ? ' flyer' : '') + '"><div class="ph"><img loading="lazy" alt="" src="' + esc(TOP + src) + '"></div>' +
      '<p class="date">' + esc(when) + '</p><h3>' + esc(e.title) + '</h3><p>' + esc(e.venue ? e.venue.name : '') + '</p>' +
      '<a class="more" href="' + NEW + 'event/' + esc(e.slug) + '/">Event details</a></div>';
  }
  var spots = $$('[data-events]');
  if (spots.length) fetch(TOP + 'data/events.json').then(function (r) { return r.json(); }).then(function (all) {
    var now = parkNow();
    all = all.filter(function (e) { return !e.hidden; });
    var next = all.filter(function (e) { return e.end >= now; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var past = all.filter(function (e) { return e.end < now; }).sort(function (a, b) { return a.start < b.start ? 1 : -1; });
    spots.forEach(function (box) {
      var kind = box.getAttribute('data-events'), n = +box.getAttribute('data-count') || 999, park = box.getAttribute('data-park');
      var mine = function (e) { return !park || (e.categories || []).some(function (c) { return park.split(' ').indexOf(c.slug) >= 0; }); };
      var list = (kind === 'past' ? past : next).filter(mine), note = '';
      if (kind !== 'past' && !list.length) {
        note = '<p class="empty">The next events are still being planned. New dates appear here as soon as they are set.' + (kind === 'next-or-past' ? ' Here is what you missed most recently.' : '') + '</p>';
        if (kind === 'next-or-past') list = past.filter(mine);
      }
      var html = list.slice(0, n).map(card).join('');
      // the site was built with this same list in place: only draw it again when an event has passed since
      var key = kind + ':' + list.slice(0, n).map(function (e) { return e.slug; }).join(' ') + (note ? ':none' : '');
      if (box.getAttribute('data-built') !== key) {
      box.innerHTML = note + (html ? '<div class="grid" ' + (note ? 'style="margin-top:28px"' : '') + '>' + html + '</div>' : '');
      reveal(box);
      }
      if (kind === 'past' && list.length > n) {
        var b = document.createElement('button'); b.className = 'pill ghost'; b.style.marginTop = '34px'; b.textContent = 'Show all past events';
        b.onclick = function () { $('.grid', box).innerHTML = list.map(card).join(''); b.remove(); };
        box.appendChild(b);
      }
    });
  });

  // ---------- trail cards ----------
  var list = $('[data-trails]'), press = $$('[data-filter]'), sort = $('#sort'), map, layers = {}, pins = {};
  function applyFilters() {
    var on = press.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }).map(function (b) { return b.getAttribute('data-filter'); });
    var parks = on.filter(function (f) { return f.indexOf('park-') === 0; }), rest = on.filter(function (f) { return f.indexOf('park-') !== 0; }), n = 0;
    $$('[data-tags]', list).forEach(function (c) {
      var t = c.getAttribute('data-tags').split(' '), has = function (f) { return t.indexOf(f) >= 0; };
      c.hidden = !((!parks.length || parks.some(has)) && rest.every(has)); if (!c.hidden) n++;
    });
    if (list) { list.classList.remove('swap'); void list.offsetWidth; list.classList.add('swap'); }
    $('#count').textContent = n + (n === 1 ? ' trail' : ' trails');
    if (map) { var b = L.latLngBounds([]); $$('[data-tags]', list).forEach(function (c) { if (!c.hidden && pins[c.id]) b.extend(pins[c.id].getLatLng()); }); if (b.isValid()) map.fitBounds(b, { padding: [46, 46], maxZoom: 14 }); }
  }
  if (list) {
    $('#count').setAttribute('role', 'status');  // read aloud when the filters change it
    press.forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); applyFilters(); }); });
    sort.addEventListener('change', function () {
      var k = sort.value;
      $$('[data-tags]', list).sort(function (a, b) {
        if (k === 'short') return a.getAttribute('data-miles') - b.getAttribute('data-miles');
        if (k === 'name') return $('h3', a).textContent.localeCompare($('h3', b).textContent);
        return a.getAttribute('data-n') - b.getAttribute('data-n');
      }).forEach(function (c) { list.appendChild(c); });
    });
  }

  // ---------- map (trails, or places to reach the river) ----------
  var box = $('.map');
  if (box) {
    box.setAttribute('role', 'region');
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = NEW + 'assets/leaflet/leaflet.css'; document.head.appendChild(css);
    var js = document.createElement('script'); js.src = NEW + 'assets/leaflet/leaflet.js'; js.onload = draw; document.head.appendChild(js);
  }
  function draw() {
    box.innerHTML = '';
    map = L.map(box, { scrollWheelZoom: false }).setView([39.29, -121.05], 10);
    L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}', { maxZoom: 17, maxNativeZoom: 16, attribution: 'Map: USGS. Trail lines: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    var bounds = L.latLngBounds([]);
    $$('[data-at]').forEach(function (c) {
      var at = c.getAttribute('data-at').split(',').map(Number), n = c.getAttribute('data-n'), title = $('h3', c).textContent;
      pins[c.id] = L.marker(at, { title: title, alt: title, icon: L.divIcon({ className: 'pin', html: '<b>' + n + '</b>' }) }).addTo(map)
        .bindPopup('<b>' + esc(title) + '</b><br>' + esc(($('.meta', c) || { textContent: '' }).textContent) + '<br><a href="#' + c.id + '">Details</a> &nbsp; <a href="https://www.google.com/maps/dir/?api=1&destination=' + at.join(',') + '" target="_blank" rel="noopener">Directions</a>');
      pins[c.id].on('click', function () { lit(c.id); });
      bounds.extend(at);
    });
    map.fitBounds(bounds, { padding: [40, 40] });
    if (list) fetch(NEW + 'data/trails.geojson').then(function (r) { return r.json(); }).then(function (g) {
      L.geoJSON(g, { style: { color: '#8f3a1c', weight: 3, opacity: .85 }, onEachFeature: function (f, l) { layers[f.properties.id] = l; l.on('click', function () { if (pins[f.properties.id]) { pins[f.properties.id].openPopup(); lit(f.properties.id); } }); } }).addTo(map);
    });
    function lit(id) { for (var k in layers) layers[k].setStyle({ color: k === id ? '#26452f' : '#8f3a1c', weight: k === id ? 6 : 3 }); }
    $$('[data-goto]').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        var id = a.getAttribute('data-goto'); if (!pins[id]) return;
        ev.preventDefault();
        if (layers[id]) map.fitBounds(layers[id].getBounds(), { padding: [40, 40], maxZoom: 15 }); else map.setView(pins[id].getLatLng(), 14);
        pins[id].openPopup(); lit(id); box.scrollIntoView({ block: 'nearest' });
      });
    });
  }

  // ---------- search ----------
  var results = $('#results');
  if (results) {
    results.setAttribute('role', 'status');
    var q = (new URLSearchParams(location.search).get('s') || '').trim(); $('#q').value = q;
    if (q) fetch(NEW + 'data/search.json').then(function (r) { return r.json(); }).then(function (pages) {
      var words = q.toLowerCase().split(/\s+/), hits = [];
      pages.forEach(function (p) {
        var t = p.title.toLowerCase(), all = t + ' ' + p.text.toLowerCase();
        if (!words.every(function (w) { return all.indexOf(w) >= 0; })) return;
        var i = Math.max(0, p.text.toLowerCase().indexOf(words[0]) - 70);
        hits.push([words.filter(function (w) { return t.indexOf(w) >= 0; }).length, p, (i ? '… ' : '') + p.text.slice(i, i + 210) + ' …']);
      });
      hits.sort(function (a, b) { return b[0] - a[0]; });
      results.innerHTML = '<p>' + (hits.length ? hits.length + (hits.length === 1 ? ' page' : ' pages') + ' found for' : 'Nothing found for') + ' “' + esc(q) + '”</p>' + hits.map(function (h) {
        return '<h3><a href="' + NEW + esc(h[1].path) + '">' + esc(h[1].title) + '</a></h3><p>' + esc(h[2]) + '</p>';
      }).join('');
    });
  }
})();
