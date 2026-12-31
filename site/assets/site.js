/* Subscribe menu on the events pages, park weather box, and site search. */
(function () {
  'use strict';
  var ROOT = document.currentScript.getAttribute('data-root');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // "Subscribe to calendar" / "Add to calendar" menu
  document.addEventListener('click', function (ev) {
    // (event pages have the calendar plugin's own script for this; here it is for the list and month)
    var btn = ev.target.closest('.tribe-events-c-subscribe-dropdown__button');
    document.querySelectorAll('.tribe-events-view .tribe-events-c-subscribe-dropdown__content').forEach(function (menu) {
      var own = menu.parentNode.querySelector('.tribe-events-c-subscribe-dropdown__button');
      var open = own === btn && menu.style.display !== 'block';
      if (own !== btn && menu.contains(ev.target)) return;
      menu.style.display = open ? 'block' : '';
      own.classList.toggle('tribe-events-c-subscribe-dropdown__button--active', open);
      own.querySelector('button').setAttribute('aria-expanded', String(open));
    });
  });

  // Google refuses the foundation's map key on any address but the real one. There,
  // show Google's plain map of the same place from the start. Google also calls
  // gm_authFailure if it ever refuses the key on the real address.
  function plainMaps() {
    document.querySelectorAll('.avia-google-map-container').forEach(function (old) {
      var map = (window.av_google_map || {})[old.getAttribute('data-mapid')], m = map && map.marker && map.marker[0];
      if (!m) return;
      var box = old.cloneNode(false), where = [m.address, m.city, m.state, m.postcode].join(' ').replace(/\s+/g, ' ').trim();
      box.removeAttribute('id');
      box.style.position = 'relative';
      box.innerHTML = '<iframe title="Map of ' + esc(where) + '" src="https://www.google.com/maps?q=' + encodeURIComponent(where) + '&z=' + (map.zoom || 11) + '&output=embed" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;filter:saturate(.5)" allowfullscreen></iframe>';
      old.replaceWith(box);
    });
  }
  window.gm_authFailure = plainMaps;
  if (!/(^|\.)sierragoldparksfoundation\.org$/.test(location.hostname)) plainMaps();

  // Weather box on the park pages. WordPress used to fetch this; now it comes
  // straight from the National Weather Service. data-weather is its grid square.
  document.querySelectorAll('[data-weather]').forEach(function (box) {
    var api = 'https://api.weather.gov/gridpoints/' + box.getAttribute('data-weather') + '/forecast';
    var get = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { return j.properties.periods; }); };
    Promise.all([get(api + '/hourly'), get(api)]).then(function (all) {
      var now = all[0].filter(function (h) { return new Date(h.endTime) > new Date(); })[0] || all[0][0], days = {}, order = [];
      all[1].forEach(function (p) {
        var d = p.startTime.slice(0, 10);
        if (!days[d]) { days[d] = {}; order.push(d); }
        days[d][p.isDaytime ? 'hi' : 'lo'] = p.temperature;
      });
      var today = now.startTime.slice(0, 10), t = all[0].filter(function (h) { return h.startTime.slice(0, 10) === today; }).map(function (h) { return h.temperature; });
      var hi = days[today] && days[today].hi != null ? days[today].hi : Math.max.apply(null, t), lo = days[today] && days[today].lo != null ? days[today].lo : Math.min.apply(null, t);
      var next = order.filter(function (d) { return d > today && days[d].hi != null; }).slice(0, 5);
      box.innerHTML = '<div class="custom-bg-color awesome-weather-wrap awecf awe_with_stats awe_without_icons awe_with_forecast awe_basic" style="background-color: #c3b386; color: #ffffff;"><span class="awesome-weather-current-temp">' + now.temperature + '<sup>°</sup></span> <span class="awe_desc">' + esc(now.shortForecast.toLowerCase()) + '</span> <div class="awesome-weather-todays-stats"> <span class="awe_humidty">' + now.relativeHumidity.value + '% humidity</span> <span class="awe_wind">wind: ' + esc(now.windSpeed + ' ' + now.windDirection) + '</span> <span class="awe_highlow">H ' + hi + ' • L ' + lo + '</span> </div> <div class="awesome-weather-forecast-text awe_days_5 awecf"> ' + next.map(function (d) {
        return '<span class="awesome-weather-forecast-day-text"> <span class="awesome-weather-forecast-day-temp-text">' + days[d].hi + '<sup>°</sup></span> <span class="awesome-weather-forecast-day-abbr-text">' + new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }) + '</span> </span>';
      }).join(' ') + ' </div></div>';
    }).catch(function () { box.innerHTML = ''; });
  });

  // Search page: search/?s=words
  var list = document.querySelector('.template-search');
  if (!list) return;
  var q = (new URLSearchParams(location.search).get('s') || '').trim();
  list.querySelectorAll('input[name="s"]').forEach(function (i) { i.value = q; });
  document.title = (q ? 'You searched for ' + q : 'Search') + ' - Sierra Gold Parks Foundation';
  fetch(ROOT + 'data/search.json').then(function (r) { return r.json(); }).then(function (pages) {
    var words = q.toLowerCase().split(/\s+/).filter(Boolean);
    var hits = !words.length ? [] : pages.map(function (p) {
      var title = p.title.toLowerCase(), body = p.text.toLowerCase();
      if (!words.every(function (w) { return title.indexOf(w) >= 0 || body.indexOf(w) >= 0; })) return null;
      return { p: p, inTitle: words.every(function (w) { return title.indexOf(w) >= 0; }) };
    }).filter(Boolean).sort(function (a, b) { return b.inTitle - a.inTitle || (a.p.date < b.p.date ? 1 : -1); });
    document.getElementById('search-count').innerHTML = hits.length + ' search result' + (hits.length === 1 ? '' : 's') + ' for: ' + esc(q);
    document.getElementById('search-results').innerHTML = hits.map(function (h, i) {
      var p = h.p, d = p.date ? new Date(p.date + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
      return '<article class="post-entry post-entry-type-standard post-loop-' + (i + 1) + ' post-parity-' + (i % 2 ? 'even' : 'odd') + ' blog-grid"><div class="entry-content-wrapper clearfix standard-content"><header class="entry-content-header"><span class="search-result-counter ">' + (i + 1) + '</span><h2 class="post-title entry-title "><a title="' + esc(p.title) + '" href="' + ROOT + p.path + '">' + esc(p.title) + '</a></h2>' + (d ? '<span class="post-meta-infos"><time class="date-container minor-meta updated">' + d + '</time></span>' : '') + '</header><div class="entry-content"><p>' + esc(p.excerpt) + '</p></div></div><footer class="entry-footer"></footer></article>';
    }).join('');
  });
})();
