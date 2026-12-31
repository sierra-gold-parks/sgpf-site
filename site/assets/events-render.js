/*
 * Events list and month calendar.
 *
 * The old site asked WordPress for each view. Here the same markup is built in
 * the browser from data/events.json, and handed to the calendar's own scripts,
 * so the date picker, tooltips and phone layout behave as they did.
 *
 * Addresses: ?view=month&date=2026-08   ?past=1&page=2   ?search=picnic   ?date=2026-08-22
 */
(function () {
  'use strict';
  var ROOT = document.currentScript.getAttribute('data-root');
  var PER_PAGE = 12;
  var MONTHS = 'January February March April May June July August September October November December'.split(' ');
  var DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
  var TITLE_END = ' – Sierra Gold Parks Foundation';

  // ---------- small helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // Dates are plain "YYYY-MM-DD HH:MM" text in park (Pacific) time, so they compare as text.
  function nowText() {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute;
  }
  function parts(t) {
    return { y: +t.slice(0, 4), m: +t.slice(5, 7), d: +t.slice(8, 10), h: +t.slice(11, 13), min: t.slice(14, 16) };
  }
  function dow(day) { var p = parts(day); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); }
  function addDays(day, n) {
    var p = parts(day);
    return new Date(Date.UTC(p.y, p.m - 1, p.d + n)).toISOString().slice(0, 10);
  }
  function addMonths(ym, n) {
    var p = parts(ym + '-01');
    return new Date(Date.UTC(p.y, p.m - 1 + n, 1)).toISOString().slice(0, 7);
  }
  function dayLabel(t, withYear) {
    var p = parts(t);
    return MONTHS[p.m - 1] + ' ' + p.d + (withYear ? ', ' + p.y : '');
  }
  function clock(t) { var p = parts(t); return (p.h % 12 || 12) + ':' + p.min + (p.h < 12 ? ' am' : ' pm'); }
  // "August 29 @ 11:00 am - 4:00 pm", with the year only when it is not this year
  function schedule(e, now) {
    var y = now.slice(0, 4);
    var s = dayLabel(e.start, e.start.slice(0, 4) !== y), f = dayLabel(e.end, e.end.slice(0, 4) !== y);
    var oneDay = e.start.slice(0, 10) === e.end.slice(0, 10);
    var out = '<span class="tribe-event-date-start">' + s + (e.allDay ? '' : ' @ ' + clock(e.start)) + '</span>';
    if (!oneDay) out += ' - <span class="tribe-event-date-end">' + f + (e.allDay ? '' : ' @ ' + clock(e.end)) + '</span>';
    else if (!e.allDay && e.start !== e.end) out += ' - <span class="tribe-event-time">' + clock(e.end) + '</span>';
    return out;
  }
  function svg(kind, cls) {
    var d = {
      left: ['0 0 10 16', '<path d="M9.7 14.4l-1.5 1.5L.3 8 8.2.1l1.5 1.5L3.3 8l6.4 6.4z"/>', 'caret-left'],
      right: ['0 0 10 16', '<path d="M.3 1.6L1.8.1 9.7 8l-7.9 7.9-1.5-1.5L6.7 8 .3 1.6z"/>', 'caret-right'],
      down: ['0 0 10 7', '<path fill-rule="evenodd" clip-rule="evenodd" d="M1.008.609L5 4.6 8.992.61l.958.958L5 6.517.05 1.566l.958-.958z" class="tribe-common-c-svgicon__svg-fill"/>', 'caret-down'],
      none: ['0 0 21 23', '<g fill-rule="evenodd"><path d="M.5 2.5h20v20H.5z"/><path stroke-linecap="round" d="M7.583 11.583l5.834 5.834m0-5.834l-5.834 5.834" class="tribe-common-c-svgicon__svg-stroke"/><path stroke-linecap="round" d="M4.5.5v4m12-4v4"/><path stroke-linecap="square" d="M.5 7.5h20"/></g>', 'messages-not-found'],
      star: ['0 0 8 10', '<path fill-rule="evenodd" clip-rule="evenodd" d="M0 0h8v10L4.049 7.439 0 10V0z"/>', 'featured']
    }[kind];
    return '<svg class="tribe-common-c-svgicon tribe-common-c-svgicon--' + d[2] + ' ' + cls + '" aria-hidden="true" viewBox="' + d[0] + '" xmlns="http://www.w3.org/2000/svg">' + d[1] + '</svg>';
  }
  function featured(e, p) {
    return e.featured ? '<em class="' + p + '-featured-icon"> ' + svg('star', p + '-featured-icon-svg') + ' </em> <span class="' + p + '-featured-text tribe-common-a11y-visual-hide"> Featured</span> ' : '';
  }
  function link(e) { return ROOT + 'event/' + e.slug + '/'; }
  function classes(e) {
    return ['post-' + e.id, 'tribe_events type-tribe_events status-publish', e.image ? 'has-post-thumbnail' : '', 'hentry']
      .concat(e.tags.map(function (t) { return 'tag-' + t.slug; }),
        e.categories.map(function (c) { return 'tribe_events_cat-' + c.slug; }),
        e.categories.map(function (c) { return 'cat_' + c.slug; })).filter(Boolean).join(' ');
  }
  function srcset(im) {
    return im.srcset && im.srcset.length ? ' srcset="' + im.srcset.map(function (s) { return esc(ROOT + s[0]) + ' ' + s[1]; }).join(', ') + '"' : '';
  }
  function img(e, cls) {
    var im = e.image;
    return '<img class="' + cls + '" src="' + esc(ROOT + im.src) + '"' + srcset(im) + ' alt="" title="' + esc(im.title) + '" width="' + im.width + '" height="' + im.height + '" />';
  }
  function cost(e, cls) {
    return e.cost ? '<div class="tribe-events-c-small-cta tribe-common-b3 ' + cls + '"> <span class="tribe-events-c-small-cta__price"> ' + esc(e.cost) + ' </span></div>' : '';
  }

  // ---------- which view ----------
  // The page's folder says which events (all, one category or one tag).
  function baseOf(pathname) {
    return pathname.replace(/index\.html$/, '').replace(/(list|month)\/$/, '');
  }
  function readState(url) {
    var u = new URL(url, location.href), q = u.searchParams, p = u.pathname.replace(/index\.html$/, '');
    var scope = p.match(/\/events\/(category|tag)\/(?:[\w-]+\/)*?([\w-]+)\/$/);
    var view = q.get('view') || (/\/month\/$/.test(p) ? 'month' : 'list');
    return {
      base: baseOf(u.pathname), view: view === 'month' ? 'month' : 'list',
      kind: scope && scope[1], slug: scope && scope[2],
      date: /^\d{4}-\d\d(-\d\d)?$/.test(q.get('date') || '') ? q.get('date') : '',
      past: q.get('past') === '1', page: Math.max(1, parseInt(q.get('page'), 10) || 1), search: (q.get('search') || '').trim()
    };
  }
  function urlFor(st, change) {
    var s = Object.assign({}, st, change), q = [];
    if (s.view === 'month') q.push('view=month');
    if (s.date) q.push('date=' + s.date);
    if (s.view === 'list' && s.past) q.push('past=1');
    if (s.view === 'list' && s.page > 1) q.push('page=' + s.page);
    if (s.search) q.push('search=' + encodeURIComponent(s.search));
    return s.base + (q.length ? '?' + q.join('&') : '');
  }
  function matches(e, st) {
    if (st.kind) {
      var set = st.kind === 'tag' ? e.tags : e.categories;
      if (!set.some(function (c) { return c.slug === st.slug; })) return false;
    }
    if (st.search) {
      var hay = (e.title + ' ' + e.description.replace(/<[^>]+>/g, ' ') + ' ' + e.excerpt).toLowerCase();
      return st.search.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    }
    return true;
  }

  // ---------- shared pieces ----------
  function messageBox(text, extra) {
    var icon = extra.icon ? svg('none', 'tribe-events-c-messages__message-icon-svg') + '<span class="tribe-common-a11y-visual-hide"> Notice</span>' : '';
    return '<div class="tribe-events-header__messages tribe-events-c-messages tribe-common-b2 ' + extra.cls + '"><div class="tribe-events-c-messages__message tribe-events-c-messages__message--notice" tabindex="0" role="alert" aria-live="assertive">' + icon + '<div>' + text + '</div></div></div>';
  }
  function header(st, o) {
    var v = function (id, label) {
      var on = st.view === id;
      return '<li class="tribe-events-c-view-selector__list-item tribe-events-c-view-selector__list-item--' + id + (on ? ' tribe-events-c-view-selector__list-item--active' : '') + '"><a href="' + esc(urlFor(st, { view: id, date: '', past: false, page: 1 })) + '" class="tribe-events-c-view-selector__list-item-link" data-js="tribe-events-view-link" aria-label="Display Events in ' + label + ' View"' + (on ? ' aria-current="true"' : '') + '><span class="tribe-events-c-view-selector__list-item-icon">' + ICONS[id] + '</span><span class="tribe-events-c-view-selector__list-item-text"> ' + label + ' </span></a></li>';
    };
    var arrow = function (dir, href, label) {
      var cls = 'tribe-common-c-btn-icon tribe-common-c-btn-icon--caret-' + (dir === 'prev' ? 'left' : 'right') + ' tribe-events-c-top-bar__nav-link tribe-events-c-top-bar__nav-link--' + dir;
      var icon = svg(dir === 'prev' ? 'left' : 'right', 'tribe-common-c-btn-icon__icon-svg tribe-events-c-top-bar__nav-link-icon-svg');
      return '<li class="tribe-events-c-top-bar__nav-list-item">' + (href
        ? '<a href="' + esc(href) + '" class="' + cls + '" aria-label="' + label + '" title="' + label + '" data-js="tribe-events-view-link">' + icon + '</a>'
        : '<button class="' + cls + '" aria-label="' + label + '" title="' + label + '" disabled>' + icon + '</button>') + '</li>';
    };
    var time = function (t) {
      return '<time datetime="' + t.iso + '" class="tribe-events-c-top-bar__datepicker-time"><span class="tribe-events-c-top-bar__datepicker-mobile"> ' + t.small + ' </span><span class="tribe-events-c-top-bar__datepicker-desktop tribe-common-a11y-hidden"> ' + t.big + ' </span></time>';
    };
    var label = st.view === 'month' ? 'month' : 'Events';
    return '<header class="tribe-events-header tribe-events-header--has-event-search">' +
      (!st.kind && o.latest ? '' : st.kind ? '<div class="tribe-events-header__title"><h1 class="tribe-events-header__title-text"> ' + esc(o.scopeName) + '</h1></div><nav class="tribe-events-header__breadcrumbs tribe-events-c-breadcrumbs" aria-label="Breadcrumb"><ol class="tribe-events-c-breadcrumbs__list"></ol></nav>' : '<div class="tribe-events-header__content-title"><h1 class="screen-reader-text tec-a11y-title-hidden">Events</h1></div>') +
      (o.message ? messageBox(o.message, { cls: '', icon: o.icon }) + messageBox(o.message, { cls: 'tribe-events-header__messages--mobile', icon: o.icon }) : '') +
      '<div class="tribe-events-header__events-bar tribe-events-c-events-bar tribe-events-c-events-bar--border" data-js="tribe-events-events-bar"><h2 class="tribe-common-a11y-visual-hide"> Events Search and Views Navigation</h2>' +
      '<button class="tribe-events-c-events-bar__search-button" aria-controls="tribe-events-search-container" aria-expanded="false" data-js="tribe-events-search-button">' + ICONS.search + '<span class="tribe-events-c-events-bar__search-button-text tribe-common-a11y-visual-hide"> Search </span></button>' +
      '<div class="tribe-events-c-events-bar__search-container" id="tribe-events-search-container" data-js="tribe-events-search-container"><div class="tribe-events-c-events-bar__search" id="tribe-events-events-bar-search" data-js="tribe-events-events-bar-search"><form class="tribe-events-c-search tribe-events-c-events-bar__search-form" method="get" data-js="tribe-events-view-form" role="search"><div class="tribe-events-c-search__input-group"><div class="tribe-common-form-control-text tribe-events-c-search__input-control tribe-events-c-search__input-control--keyword" data-js="tribe-events-events-bar-input-control"><label class="tribe-common-form-control-text__label" for="tribe-events-events-bar-keyword"> Enter Keyword. Search for Events by Keyword. </label><input class="tribe-common-form-control-text__input tribe-events-c-search__input" data-js="tribe-events-events-bar-input-control-input" type="text" id="tribe-events-events-bar-keyword" name="tribe-events-views[tribe-bar-search]" value="' + esc(st.search) + '" placeholder="Search for events" aria-label="Enter Keyword. Search for events by Keyword." />' + ICONS.input + '</div></div><button class="tribe-common-c-btn tribe-events-c-search__button" type="submit" name="submit-bar"> Find Events</button></form></div></div>' +
      '<div class="tribe-events-c-events-bar__views"><h3 class="tribe-common-a11y-visual-hide"> Event Views Navigation</h3><div class="tribe-events-c-view-selector tribe-events-c-view-selector--labels tribe-events-c-view-selector--tabs" data-js="tribe-events-view-selector"><button class="tribe-events-c-view-selector__button tribe-common-c-btn__clear" data-js="tribe-events-view-selector-button" aria-current="true" aria-description="Select Calendar View"><span class="tribe-events-c-view-selector__button-icon">' + ICONS[st.view] + '</span><span class="tribe-events-c-view-selector__button-text tribe-common-a11y-visual-hide"> ' + (st.view === 'month' ? 'Month' : 'List') + ' </span>' + svg('down', 'tribe-events-c-view-selector__button-icon-caret-svg') + '</button><div class="tribe-events-c-view-selector__content" id="tribe-events-view-selector-content" data-js="tribe-events-view-selector-list-container"><ul class="tribe-events-c-view-selector__list">' + v('list', 'List') + v('month', 'Month') + '</ul></div></div></div></div>' +
      '<div class="tribe-events-c-top-bar tribe-events-header__top-bar"><nav class="tribe-events-c-top-bar__nav tribe-common-a11y-hidden" aria-label="Events Pagination"><ul class="tribe-events-c-top-bar__nav-list">' + arrow('prev', o.prev, 'Previous ' + label) + arrow('next', o.next, 'Next ' + label) + '</ul></nav>' +
      '<a href="' + esc(o.today) + '" class="tribe-common-c-btn-border-small tribe-events-c-top-bar__today-button tribe-common-a11y-hidden" data-js="tribe-events-view-link" aria-description="Click to select ' + (st.view === 'month' ? 'the current month' : 'today&#039;s date') + '"> ' + (st.view === 'month' ? 'This Month' : 'Today') + '</a>' +
      '<div class="tribe-events-c-top-bar__datepicker"><button class="tribe-common-c-btn__clear tribe-common-h3 tribe-common-h--alt tribe-events-c-top-bar__datepicker-button" data-js="tribe-events-top-bar-datepicker-button" type="button" aria-description="Click to toggle datepicker">' + o.range.map(time).join('<span class="tribe-events-c-top-bar__datepicker-separator"> - </span>') + svg('down', 'tribe-events-c-top-bar__datepicker-button-icon-svg') + '</button><label class="tribe-events-c-top-bar__datepicker-label tribe-common-a11y-visual-hide" for="tribe-events-top-bar-date"> Select date. </label><input type="text" class="tribe-events-c-top-bar__datepicker-input tribe-common-a11y-visual-hide" data-js="tribe-events-top-bar-date" id="tribe-events-top-bar-date" name="tribe-events-views[tribe-bar-date]" value="' + o.pick + '" tabindex="-1" autocomplete="off" readonly="readonly" /><div class="tribe-events-c-top-bar__datepicker-container" data-js="tribe-events-top-bar-datepicker-container"></div><template class="tribe-events-c-top-bar__datepicker-template-prev-icon">' + svg('left', 'tribe-events-c-top-bar__datepicker-nav-icon-svg') + '</template><template class="tribe-events-c-top-bar__datepicker-template-next-icon">' + svg('right', 'tribe-events-c-top-bar__datepicker-nav-icon-svg') + '</template></div><div class="tribe-events-c-top-bar__actions tribe-common-a11y-hidden"></div></div></header>';
  }
  function bottomNav(o, month) {
    var big = month ? '' : ' tribe-common-b1--min-medium';
    var item = function (dir, href) {
      var icon = svg(dir === 'prev' ? 'left' : 'right', 'tribe-events-c-nav__' + dir + '-icon-svg');
      var label = month ? ' ' + o[dir + 'Label'] + ' ' : ' <span class="tribe-events-c-nav__' + dir + '-label"> ' + (dir === 'prev' ? 'Previous' : 'Next') + ' <span class="tribe-events-c-nav__' + dir + '-label-plural tribe-common-a11y-visual-hide">Events</span></span> ';
      var name = (dir === 'prev' ? 'Previous ' : 'Next ') + (month ? 'month, ' + o[dir + 'Label'] : 'Events');
      var inner = dir === 'prev' ? icon + label : label + icon;
      return '<li class="tribe-events-c-nav__list-item tribe-events-c-nav__list-item--' + dir + '">' + (href
        ? '<a href="' + esc(href) + '" rel="' + dir + '" class="tribe-events-c-nav__' + dir + ' tribe-common-b2' + big + '" data-js="tribe-events-view-link" aria-label="' + name + '" title="' + name + '">' + inner + '</a>'
        : '<button class="tribe-events-c-nav__' + dir + ' tribe-common-b2' + big + '" aria-label="' + name + '" title="' + name + '" disabled>' + inner + '</button>') + '</li>';
    };
    return '<nav class="tribe-events-calendar-' + (month ? 'month' : 'list') + '-nav tribe-events-c-nav" aria-label="Bottom events pagination"><ul class="tribe-events-c-nav__list">' + item('prev', o.prev) +
      '<li class="tribe-events-c-nav__list-item tribe-events-c-nav__list-item--today"><a href="' + esc(o.today) + '" class="tribe-events-c-nav__today tribe-common-b2" data-js="tribe-events-view-link"> ' + (month ? 'This Month' : 'Today') + ' </a></li>' + item('next', o.next) + '</ul></nav>';
  }
  function subscribe() {
    var ics = new URL(ROOT + 'events/events.ics', location.href).href, web = ics.replace(/^https?:/, 'webcal:'), enc = encodeURIComponent(web);
    var li = function (id, href, label) {
      return '<li class="tribe-events-c-subscribe-dropdown__list-item tribe-events-c-subscribe-dropdown__list-item--' + id + '"><a href="' + esc(href) + '" class="tribe-events-c-subscribe-dropdown__list-item-link" target="_blank" rel="noopener noreferrer nofollow noindex"> ' + label + ' </a></li>';
    };
    var name = '&name=' + encodeURIComponent('Sierra Gold Parks Foundation Events');
    return '<div class="tribe-events-c-subscribe-dropdown__container"><div class="tribe-events-c-subscribe-dropdown"><div class="tribe-common-c-btn-border tribe-events-c-subscribe-dropdown__button"><button class="tribe-events-c-subscribe-dropdown__button-text tribe-common-c-btn--clear" aria-expanded="false" aria-controls="tribe-events-subscribe-dropdown-content"> Subscribe to calendar </button>' + svg('down', 'tribe-events-c-subscribe-dropdown__button-icon') + '</div><div id="tribe-events-c-subscribe-dropdown-content" class="tribe-events-c-subscribe-dropdown__content"><ul class="tribe-events-c-subscribe-dropdown__list">' +
      li('gcal', 'https://www.google.com/calendar/render?cid=' + enc, 'Google Calendar') + li('ical', web, 'iCalendar') +
      li('outlook-365', 'https://outlook.office.com/owa?path=/calendar/action/compose&rru=addsubscription&url=' + enc + name, 'Outlook 365') +
      li('outlook-live', 'https://outlook.live.com/owa?path=/calendar/action/compose&rru=addsubscription&url=' + enc + name, 'Outlook Live') +
      li('ics', ics, 'Export .ics file') + li('outlook-ics', ics, 'Export Outlook .ics file') + '</ul></div></div></div>';
  }
  function venue(e, prefix, full) {
    if (!e.venue) return '';
    var v = e.venue, line = (full ? [v.street, v.city, v.region, v.country] : [v.street, v.city]).filter(Boolean).join(', ');
    return '<address class="' + prefix + 'event-venue tribe-common-b2"><span class="' + prefix + 'event-venue-title tribe-common-b2--bold"> ' + esc(v.name) + ' </span> <span class="' + prefix + 'event-venue-address"> ' + esc(line) + ' </span></address>';
  }

  // ---------- list ----------
  function listRow(e, now) {
    var c = classes(e), p = 'tribe-events-calendar-list__', day = e.start.slice(0, 10);
    return '<li class="tribe-common-g-row ' + p + 'event-row' + (e.featured ? ' ' + p + 'event-row--featured' : '') + '"><div class="' + p + 'event-date-tag tribe-common-g-col ' + c + '"><time class="' + p + 'event-date-tag-datetime" datetime="' + day + '" aria-hidden="true"><span class="' + p + 'event-date-tag-weekday"> ' + DAYS[dow(day)].slice(0, 3) + ' </span><span class="' + p + 'event-date-tag-daynum tribe-common-h5 tribe-common-h4--min-medium"> ' + parts(day).d + ' </span></time></div>' +
      '<div class="' + p + 'event-wrapper tribe-common-g-col"><article class="' + p + 'event tribe-common-g-row tribe-common-g-row--gutters ' + c + '">' +
      (e.image ? '<div class="' + p + 'event-featured-image-wrapper tribe-common-g-col">' + img(e, p + 'event-featured-image') + '</div>' : '') +
      '<div class="' + p + 'event-details tribe-common-g-col"><header class="' + p + 'event-header"><h4 class="' + p + 'event-title tribe-common-h6 tribe-common-h4--min-medium"><a href="' + link(e) + '" title="' + esc(e.title) + '" rel="bookmark" class="' + p + 'event-title-link tribe-common-anchor-thin"> ' + esc(e.title) + ' </a></h4><div class="' + p + 'event-datetime-wrapper tribe-common-b2">' + featured(e, p + 'event-datetime') + '<time class="' + p + 'event-datetime" datetime="' + day + '">' + schedule(e, now) + '</time></div>' + venue(e, p, true) + '</header><div class="' + p + 'event-description tribe-common-b2 tribe-common-a11y-hidden"><p>' + esc(e.excerpt) + '</p></div>' + cost(e, p + 'event-cost') + '</div></article></div></li>';
  }
  function pastRow(e, now) {
    var c = classes(e), p = 'tribe-events-calendar-latest-past__', d = parts(e.start), day = e.start.slice(0, 10);
    var a = '<a href="' + link(e) + '" title="' + esc(e.title) + '" rel="bookmark" class="' + p;
    return '<div class="tribe-common-g-row ' + p + 'event-row"><div class="' + p + 'event-date-tag tribe-common-g-col"><time class="' + p + 'event-date-tag-datetime" datetime="' + day + '" aria-hidden="true"><span class="' + p + 'event-date-tag-month"> ' + MONTHS[d.m - 1].slice(0, 3) + ' </span><span class="' + p + 'event-date-tag-daynum tribe-common-h5 tribe-common-h4--min-medium"> ' + d.d + ' </span><span class="' + p + 'event-date-tag-year"> ' + d.y + ' </span></time></div>' +
      '<div class="' + p + 'event-wrapper tribe-common-g-col"><article class="' + p + 'event tribe-common-g-row tribe-common-g-row--gutters ' + c + '">' +
      (e.image ? '<div class="' + p + 'event-featured-image-wrapper tribe-common-g-col">' + a + 'event-featured-image-link" tabindex="-1" aria-hidden="true">' + img(e, p + 'event-featured-image') + '</a></div>' : '') +
      '<div class="' + p + 'event-details tribe-common-g-col"><header class="' + p + 'event-header"><div class="' + p + 'event-datetime-wrapper tribe-common-b2">' + featured(e, p + 'event-datetime') + '<time class="' + p + 'event-datetime" datetime="' + day + '">' + schedule(e, now) + '</time></div><h3 class="' + p + 'event-title tribe-common-h6 tribe-common-h4--min-medium">' + a + 'event-title-link tribe-common-anchor-thin"> ' + esc(e.title) + ' </a></h3>' + venue(e, p, false) + '</header><div class="' + p + 'event-description tribe-common-b2 tribe-common-a11y-hidden"><p>' + esc(e.excerpt) + '</p></div>' + cost(e, p + 'event-cost') + '</div></article></div></div>';
  }
  function listView(st, events, now) {
    var from = st.date ? (st.date.length === 7 ? st.date + '-01' : st.date) + ' 00:00' : now;
    var upcoming = events.filter(function (e) { return e.end >= from; });
    var past = events.filter(function (e) { return e.end < from; }).reverse();
    var pool = st.past ? past : upcoming, at = (st.page - 1) * PER_PAGE;
    var shown = pool.slice(at, at + PER_PAGE), more = pool.length > at + PER_PAGE;
    if (st.past) shown = shown.slice().reverse();
    var o = { today: urlFor(st, { date: '', past: false, page: 1 }), pick: from.slice(0, 10) };
    if (st.past) {
      o.prev = more && urlFor(st, { page: st.page + 1 });
      o.next = st.page > 1 ? urlFor(st, { page: st.page - 1 }) : urlFor(st, { past: false, page: 1 });
    } else {
      o.prev = st.page > 1 ? urlFor(st, { page: st.page - 1 }) : past.length && urlFor(st, { past: true, page: 1 });
      o.next = more && urlFor(st, { page: st.page + 1 });
    }
    var stamp = function (t) { return { iso: t.slice(0, 10), small: t.slice(0, 10), big: dayLabel(t, true) }; };
    if (st.past && shown.length) {
      o.range = [stamp(shown[0].start), st.page === 1 && !st.date ? { iso: now.slice(0, 10), small: now.slice(0, 10), big: 'Now' } : stamp(shown[shown.length - 1].start)];
      o.pick = shown[0].start.slice(0, 10);
    } else o.range = [{ iso: from.slice(0, 10), small: 'Upcoming', big: 'Upcoming' }];
    var body = '', last = '';
    shown.forEach(function (e) {
      var ym = e.start.slice(0, 7), d = parts(e.start);
      if (ym !== last) body += '<li class="tribe-events-calendar-list__month-separator"><h3><time class="tribe-events-calendar-list__month-separator-text tribe-common-h7 tribe-common-h6--min-medium tribe-common-h--alt"> ' + MONTHS[d.m - 1] + ' ' + d.y + ' </time></h3></li>';
      last = ym; body += listRow(e, now);
    });
    var latest = '';
    if (!shown.length) {
      if (st.search) { o.message = 'There were no results found for <strong>"' + esc(st.search) + '"</strong>.'; o.icon = true; } else {
        o.message = st.past ? 'There are no past events.' : 'There are no upcoming events.';
        if (past.length) latest = '<div class="tribe-events-calendar-latest-past"><h2 class="tribe-events-calendar-latest-past__heading tribe-common-h5 tribe-common-h3--min-medium"> Latest Past Events</h2>' + past.slice(0, 3).map(function (e) { return pastRow(e, now); }).join('') + '</div>';
      }
    }
    o.latest = !!latest;
    o.body = '<ul class="tribe-events-calendar-list" aria-label="List of Events">' + body + '</ul>' + (latest || bottomNav(o, false) + subscribe());
    o.title = shown.length && st.past ? 'Events from ' + dayLabel(shown[0].start, true) : 'Upcoming Events';
    return o;
  }

  // ---------- month ----------
  function tooltip(e, now) {
    var p = 'tribe-events-calendar-month__calendar-event-tooltip', im = e.image;
    return '<div class="' + p + '-template tribe-common-a11y-hidden"><div class="' + p + '" id="tribe-events-tooltip-content-' + e.id + '" role="tooltip">' +
      (im ? '<div class="' + p + '-featured-image-wrapper"><img class="' + p + '-featured-image" loading="lazy" src="' + esc(ROOT + im.src) + '"' + srcset(im) + ' alt="" /></div>' : '') +
      '<div class="' + p + '-datetime">' + featured(e, p + '-datetime') + '<time datetime="' + e.start.slice(0, 10) + '">' + schedule(e, now) + '</time></div><div class="' + p + '-title tribe-common-h7"><a href="' + link(e) + '" title="' + esc(e.title) + '" rel="bookmark" class="' + p + '-title-link tribe-common-anchor-thin"> ' + esc(e.title) + ' </a></div><div class="' + p + '-description tribe-common-b3"><p>' + esc(e.excerpt) + '</p></div>' + cost(e, p + '-cost') + '</div></div>';
  }
  var TIP = function (e) { return ' data-js="tribe-events-tooltip" data-tooltip-content="#tribe-events-tooltip-content-' + e.id + '" aria-describedby="tribe-events-tooltip-content-' + e.id + '"'; };
  function dayEvent(e, now) {
    var p = 'tribe-events-calendar-month__calendar-event';
    return '<article class="' + p + ' ' + classes(e) + (e.featured ? ' ' + p + '--featured ' + p + '--sticky' : '') + '">' + (e.featured && e.image ? '<div class="' + p + '-featured-image-wrapper">' + img(e, p + '-featured-image') + '</div>' : '') + '<div class="' + p + '-details"><div class="' + p + '-datetime">' + featured(e, p + '-datetime') + '<time datetime="' + e.start.slice(11) + '"> ' + clock(e.start) + ' </time><span class="' + p + '-datetime-separator"> - </span><time datetime="' + e.end.slice(11) + '"> ' + clock(e.end) + ' </time></div><div class="' + p + '-title tribe-common-h8 tribe-common-h--alt"><a href="' + link(e) + '" title="' + esc(e.title) + '" rel="bookmark" class="' + p + '-title-link tribe-common-anchor-thin"' + TIP(e) + '> ' + esc(e.title) + ' </a></div>' + tooltip(e, now) + '</div></article>';
  }
  function barEvent(e, day, weekEnd, now) {
    var p = 'tribe-events-calendar-month__multiday-event', s = e.start.slice(0, 10), f = e.end.slice(0, 10);
    var show = day === s || dow(day) === 1, stop = f < weekEnd ? f : weekEnd, width = 1;
    for (var x = day; x < stop; x = addDays(x, 1)) width++;
    var c = classes(e) + ' ' + p + '--width-' + width + (show ? ' ' + p + '--display' : '') + (s >= addDays(weekEnd, -6) ? ' ' + p + '--start' : '') + (f <= weekEnd ? ' ' + p + '--end' : '') + (e.end < now ? ' ' + p + '--past' : '');
    return '<div class="' + p + '-wrapper"><article class="' + p + ' ' + c + '" data-event-id="' + e.id + '"><div class="' + p + '-hidden"><time datetime="' + s + '" class="tribe-common-a11y-visual-hide"> ' + s + '</time><a href="' + link(e) + '" class="' + p + '-hidden-link"' + TIP(e) + '><div class="' + p + '-hidden-title tribe-common-h8"> ' + esc(e.title) + '</div></a></div>' +
      (show ? '<div class="' + p + '-bar"><div class="' + p + '-bar-inner"><div class="' + p + '-bar-title tribe-common-h8"> ' + esc(e.title) + '</div></div></div>' + tooltip(e, now) : '') + '</article></div>';
  }
  function monthView(st, events, now) {
    var ym = (st.date || now).slice(0, 7), today = now.slice(0, 10), first = ym + '-01', p = 'tribe-events-calendar-month__';
    var start = addDays(first, -((dow(first) + 6) % 7)), last = addDays(addMonths(ym, 1) + '-01', -1), cells = '', phone = '', any = false;
    for (var week = start; week <= last; week = addDays(week, 7)) {
      var end = addDays(week, 6), rows = [];
      // bars keep the same line all week
      var bars = events.filter(function (e) { return (e.allDay || e.start.slice(0, 10) !== e.end.slice(0, 10)) && e.start.slice(0, 10) <= end && e.end.slice(0, 10) >= week; });
      bars.forEach(function (b) {
        var r = 0;
        while (rows[r] && rows[r].some(function (o) { return o.start.slice(0, 10) <= b.end.slice(0, 10) && o.end.slice(0, 10) >= b.start.slice(0, 10); })) r++;
        (rows[r] = rows[r] || []).push(b);
      });
      cells += '<tr class="' + p + 'week" data-js="tribe-events-month-grid-row">';
      for (var i = 0; i < 7; i++) {
        var day = addDays(week, i), n = parts(day).d, here = events.filter(function (e) { return e.start.slice(0, 10) <= day && e.end.slice(0, 10) >= day; });
        var singles = here.filter(function (e) { return bars.indexOf(e) < 0; }), count = here.length + (here.length === 1 ? ' event' : ' events');
        var other = day.slice(0, 7) !== ym, when = day < today ? 'past day' : day === today ? 'today' : '', H = here.length ? 'h3' : 'div', id = day.slice(0, 8) + n;
        if (here.length && !other) any = true;
        var cls = p + 'day' + (day < today ? ' ' + p + 'day--past' : day === today ? ' ' + p + 'day--current' : '') + (other ? ' ' + p + 'day--other-month ' + p + 'day--' + (day < first ? 'past' : 'next') + '-month' : '');
        var used = -1;
        rows.forEach(function (r, k) { if (r.some(function (e) { return here.indexOf(e) >= 0; })) used = k; });
        var lines = rows.slice(0, used + 1).map(function (r) {
          var e = r.filter(function (x) { return here.indexOf(x) >= 0; })[0];
          return e ? barEvent(e, day, end, now) : '<div class="' + p + 'multiday-event-wrapper ' + p + 'multiday-event--empty"></div>';
        }).join('');
        cells += '<td class="' + cls + '" aria-labelledby="tribe-events-calendar-day-' + day + '" data-js="tribe-events-month-grid-cell"><button aria-expanded="' + (day === today) + '" aria-controls="tribe-events-calendar-mobile-day-' + id + '" aria-label="' + dayLabel(day) + ', ' + count + (when ? ', ' + when : '') + '" class="' + p + 'day-cell ' + p + 'day-cell--mobile' + (day === today ? ' ' + p + 'day-cell--selected' : '') + '" data-js="tribe-events-calendar-month-day-cell-mobile"><' + H + ' class="' + p + 'day-date tribe-common-h6 tribe-common-h--alt"><span class="tribe-common-a11y-visual-hide"> ' + count + ' </span><time class="' + p + 'day-date-daynum" datetime="' + day + '"> ' + n + ' </time></' + H + '>' +
          (!here.length ? '' : here.some(function (e) { return e.featured; }) ? '<span class="' + p + 'mobile-events-icon ' + p + 'mobile-events-icon--featured">' + svg('star', p + 'mobile-events-icon-svg') + '</span>' : '<span class="' + p + 'mobile-events-icon ' + p + 'mobile-events-icon--event"></span>') + '</button><div id="tribe-events-calendar-day-' + day + '" class="' + p + 'day-cell ' + p + 'day-cell--desktop tribe-common-a11y-hidden"><' + H + ' class="' + p + 'day-date tribe-common-h4"><span class="tribe-common-a11y-visual-hide"> ' + count + ', </span><time class="' + p + 'day-date-daynum" datetime="' + day + '"> ' +
          (here.length ? '<a href="' + esc(urlFor(st, { view: 'list', date: day, past: false, page: 1 })) + '" class="' + p + 'day-date-link" data-js="tribe-events-view-link" aria-label="' + dayLabel(day) + '"> ' + n + ' </a>' : n) + ' </time></' + H + '><div class="' + p + 'events">' + lines + singles.map(function (e) { return dayEvent(e, now); }).join('') + '</div></div></td>';
        var mp = 'tribe-events-calendar-month-mobile-events__';
        phone += '<div class="' + mp + 'mobile-day' + (day === today ? ' ' + mp + 'mobile-day--show' : '') + '" id="tribe-events-calendar-mobile-day-' + id + '">' + (here.length
          ? '<div class="tribe-events-c-day-marker ' + mp + 'day-marker"><time class="tribe-events-c-day-marker__date tribe-common-h7 tribe-common-h--alt" datetime="' + day + '"> ' + dayLabel(day) + ' </time></div>' + here.map(function (e) {
            return '<article class="' + mp + 'mobile-event ' + classes(e) + (e.featured ? ' ' + mp + 'mobile-event--featured' : '') + '"><div class="' + mp + 'mobile-event-details"><div class="' + mp + 'mobile-event-datetime tribe-common-b2">' + featured(e, mp + 'mobile-event-datetime') + '<time datetime="' + e.start.slice(0, 10) + '">' + schedule(e, now) + '</time></div><h3 class="' + mp + 'mobile-event-title tribe-common-h7"><a href="' + link(e) + '" title="' + esc(e.title) + '" rel="bookmark" class="' + mp + 'mobile-event-title-link tribe-common-anchor"> ' + esc(e.title) + ' </a></h3></div></article>';
          }).join('')
          : messageBox('There are no events on this day.', { cls: 'tribe-events-header__messages--mobile tribe-events-header__messages--day', icon: true })) + '</div>';
      }
      cells += '</tr>';
    }
    var a = addMonths(ym, -1), b = addMonths(ym, 1), P = parts(first), name = function (x) { return MONTHS[+x.slice(5, 7) - 1].slice(0, 3); };
    var o = {
      prev: urlFor(st, { date: a }), next: urlFor(st, { date: b }), prevLabel: name(a), nextLabel: name(b), today: urlFor(st, { date: '' }), pick: first,
      range: [{ iso: ym, small: first, big: MONTHS[P.m - 1] + ' ' + P.y }], title: 'Events for ' + MONTHS[P.m - 1] + ' ' + P.y
    };
    if (st.search && !any) { o.message = 'There were no results found for <strong>"' + esc(st.search) + '"</strong>.'; o.icon = true; }
    o.body = '<h2 class="tribe-common-a11y-visual-hide" id="tribe-events-calendar-header"> Calendar of Events</h2><table class="tribe-events-calendar-month" data-js="tribe-events-month-grid"><thead class="' + p + 'header"><tr>' + [1, 2, 3, 4, 5, 6, 0].map(function (k) {
      return '<th class="' + p + 'header-column" scope="col" abbr="' + DAYS[k].slice(0, 3) + '"><div class="' + p + 'header-column-title tribe-common-b3"><span aria-hidden="true"> ' + DAYS[k][0] + ' </span><span class="screen-reader-text"> ' + DAYS[k] + ' </span></div></th>';
    }).join('') + '</tr></thead><tbody class="' + p + 'body">' + cells + '</tbody></table><section class="tribe-events-calendar-month-mobile-events" data-js="tribe-events-calendar-month-mobile-events">' + phone + bottomNav(o, true) + '</section>' + subscribe();
    return o;
  }

  // ---------- put it together ----------
  var ICONS = {};
  function collectIcons(box) {
    var pick = function (sel) { var n = box.querySelector(sel + ' svg'); return n ? n.outerHTML : ''; };
    ICONS.list = pick('.tribe-events-c-view-selector__list-item--list');
    ICONS.month = pick('.tribe-events-c-view-selector__list-item--month');
    ICONS.search = pick('.tribe-events-c-events-bar__search-button');
    ICONS.input = pick('.tribe-events-c-search__input-control');
    ICONS.loader = (box.querySelector('.tribe-events-view-loader') || {}).outerHTML || '';
  }
  function render(st, all) {
    var now = nowText(), events = all.filter(function (e) { return !e.hidden && matches(e, st); });
    var o = (st.view === 'month' ? monthView : listView)(st, events, now), scopeName = '';
    if (st.kind) all.some(function (e) { return (st.kind === 'tag' ? e.tags : e.categories).some(function (c) { if (c.slug === st.slug) { scopeName = c.name; return true; } }); });
    o.scopeName = scopeName || document.body.getAttribute('data-scope') || '';
    var data = {
      slug: st.view, title: o.title + (o.scopeName ? ' › ' + o.scopeName : '') + TITLE_END, url: urlFor(st, {}), prev_url: '', home_url: '', today: now.slice(0, 10) + ' 00:00:00', start_of_week: '1',
      date_formats: { compact: 'Y-m-d' }, breakpoints: { xsmall: 500, medium: 768, full: 960 }
    };
    return '<div class="tribe-common tribe-events tribe-events-view tribe-events-view--' + st.view + '" data-js="tribe-events-view" data-view-rest-url="" data-view-manage-url="1" role="main"><section class="tribe-common-l-container tribe-events-l-container">' + ICONS.loader +
      '<script data-js="tribe-events-view-data" type="application/json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</' + 'script>' + header(st, o) + o.body + '</section></div>';
  }

  function calendar(all) {
    var $ = window.jQuery, manager = window.tribe && window.tribe.events && window.tribe.events.views && window.tribe.events.views.manager;
    if (window.tec && !(manager && manager.request)) return;
    var box = document.querySelector('[data-js="tribe-events-view"]');
    if (!box) return;
    collectIcons(box);
    var state = readState(location.href);
    function show(st, $box, push) {
      state = st;
      manager.doingPopstate = !push;
      manager.ajaxSuccess.call($box, { html: render(st, all) }, 'success', null);
      manager.doingPopstate = false;
      manager.lastLocation = { origin: location.origin, pathname: location.pathname };
    }
    // The calendar's scripts call this for every click, search and picked date.
    manager.request = async function (data, $box) {
      var form = data.view_data, st;
      if (form) {
        st = Object.assign({}, state, { page: 1 });
        if ('tribe-bar-search' in form) st.search = String(form['tribe-bar-search'] || '').trim();
        if (form['tribe-bar-date']) { st.date = form['tribe-bar-date']; st.past = false; }
        if (st.view === 'month') st.date = st.date.slice(0, 7);
      } else st = readState(data.url);
      show(st, $box, true);
    };
    window.addEventListener('popstate', function () { show(readState(location.href), manager.$lastContainer, false); });
    $(function () {
      var $box = $(document.querySelector('[data-js="tribe-events-view"]'));
      manager.$lastContainer = $box;
      show(state, $box, false);
    });
  }

  // ---------- one event's page: year in the date, "has passed" note ----------
  function single(all) {
    var m = location.pathname.match(/\/event\/([\w-]+)\/(?:index\.html)?$/), now = nowText();
    var e = m && all.filter(function (x) { return x.slug === m[1]; })[0];
    if (!e) return;
    var h = document.querySelector('.tribe-events-schedule h3'), y = e.start.slice(0, 4) !== now.slice(0, 4);
    if (h) h.innerHTML = schedule(e, now);
    document.querySelectorAll('.tribe-events-start-date').forEach(function (n) { n.textContent = dayLabel(e.start, y) + (n.textContent.indexOf('@') > 0 ? ' @ ' + clock(e.start) : ''); });
    var note = document.querySelector('.tribe-events-notices');
    if (note && e.end >= now && /has passed/.test(note.textContent)) note.remove();
  }

  fetch(ROOT + 'data/events.json').then(function (r) { return r.json(); }).then(function (all) {
    all.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
    calendar(all); single(all);
  }).catch(function (err) { console.error('Events could not be loaded', err); });
})();
