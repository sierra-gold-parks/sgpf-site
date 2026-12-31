/*
 * The Pages tab: change the words and photos of any page.
 *
 * What can be changed is marked in the page's own HTML:
 *   data-edit="id"        on an element that holds text, on an <img>, on a button link (class avia-button or
 *                         data-edit-button), or on an accordion title (class toggler)
 *   data-edit-list="id"   on the wrapper of things that repeat, with data-edit-item on each child
 *
 * The page is shown from its source, without scripts. Every change is a small step ("op") that is
 * applied to the source text, so only the changed part of the file changes, Undo drops the last
 * step, and the steps can be repeated on a newer copy if someone else saved in between.
 */
(function () {
  'use strict';
  var U = window.UPDATE, $ = U.$, esc = U.esc, S = U.S, MARKER = /<!-- board meetings:[\s\S]*?-->/;
  var list = null, page = null, base = '', ops = [], editing = null, scroll = 0, drawn = 0;

  // ---------- finding things in the page's text ----------
  function tags() { return /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g; }
  function closing(t, from, name) { // where the element that opens at "from" ends
    var re = tags(), m, d = 0; re.lastIndex = from;
    while ((m = re.exec(t))) if (m[3] && m[3].toLowerCase() === name) { d += m[2] ? -1 : 1; if (!d) return { start: m.index, end: re.lastIndex }; }
    throw new Error('This part of the page could not be read. Nothing was changed.');
  }
  function find(t, test) { // every opening tag that passes the test
    var re = tags(), m, out = [];
    while ((m = re.exec(t))) if (m[3] && !m[2] && test(m[4], m[3].toLowerCase())) {
      var o = { start: m.index, open: re.lastIndex, name: m[3].toLowerCase(), tag: m[0] };
      if (o.name === 'img') o.close = o.end = o.open; else { var c = closing(t, o.start, o.name); o.close = c.start; o.end = c.end; }
      out.push(o);
    }
    return out;
  }
  function attr(tag, name) { var m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')')); return m ? (m[1] != null ? m[1] : m[2]) : null; }
  function setAttr(tag, name, value) { // null takes it off
    tag = tag.replace(new RegExp('\\s' + name + '\\s*=\\s*(?:"[^"]*"|\'[^\']*\')', 'g'), '');
    return value == null ? tag : tag.replace(/\s*\/?>$/, function (e) { return ' ' + name + '="' + esc(value) + '"' + e.trim(); });
  }
  function region(t, id) {
    var r = find(t, function (a) { return attr(a, 'data-edit') === id; })[0];
    if (!r) throw new Error('This page was changed by someone else in the meantime. Go back to “All pages” and open it again.');
    return r;
  }
  function item(t, id) { // the repeating item around a marked element, and its neighbours
    var at = region(t, id).start, items = find(t, function (a) { return /\sdata-edit-item(?=[\s=\/]|$)/.test(a); });
    var me = items.filter(function (x) { return x.start <= at && x.end > at; }).pop(); if (!me) return null;
    var box = find(t, function (a) { return attr(a, 'data-edit-list') != null; }).filter(function (x) { return x.start < me.start && x.end >= me.end; }).pop();
    if (!box) return null;
    var all = items.filter(function (x) { return x.start > box.start && x.end <= box.end; }), i = all.indexOf(me);
    return { me: me, before: all[i - 1], after: all[i + 1], count: all.length };
  }
  function put(t, r, s) { return t.slice(0, r.start) + s + t.slice(r.end); }

  // ---------- the steps ----------
  var STEP = {
    text: function (t, o) {
      var r = region(t, o.id), keep = t.slice(r.open, r.close).match(MARKER), html = o.html;
      if (keep && !MARKER.test(html)) html += keep[0]; // the build puts the meeting list here
      return t.slice(0, r.open) + html + t.slice(r.close);
    },
    photo: function (t, o) {
      var r = region(t, o.id), tag = r.tag, old = attr(tag, 'width');
      if (!o.src) return put(t, r, setAttr(tag, 'alt', o.alt));
      var links = find(t, function (a, n) { return n === 'a'; }).filter(function (a) { return a.start < r.start && a.end > r.start && /\.(jpe?g|png|webp|gif)$/i.test(attr(a.tag, 'href') || ''); });
      var shown = +old || o.w;
      ['title', 'data-src', 'data-srcset', 'srcset', 'sizes'].forEach(function (n) { tag = setAttr(tag, n, null); });
      [['src', page.up + o.src], ['width', shown], ['height', Math.round(shown * o.h / o.w)], ['alt', o.alt]].forEach(function (x) { tag = setAttr(tag, x[0], x[1]); });
      if (o.small) { tag = setAttr(tag, 'srcset', page.up + o.small + ' ' + o.sw + 'w, ' + page.up + o.src + ' ' + o.w + 'w'); tag = setAttr(tag, 'sizes', '(max-width: ' + shown + 'px) 100vw, ' + shown + 'px'); }
      t = put(t, r, tag);
      links.slice(-1).forEach(function (a) { // the large copy that opens when the photo is clicked
        var x = setAttr(a.tag, 'href', page.up + o.src);
        ['data-srcset', 'data-sizes', 'title', 'aria-label'].forEach(function (n) { x = setAttr(x, n, null); });
        if (attr(x, 'data-prev-img') != null) x = setAttr(x, 'data-prev-img', page.up + (o.small || o.src));
        var body = t.slice(a.open, closing(t, a.start, 'a').start).replace(/(<div class=["']big-prev-fake["'][^>]*>\s*)<img\b[^>]*>/, function (m, d) { return d + '<img loading="lazy" src="' + page.up + (o.small || o.src) + '" width="495" height="400" alt="">'; });
        t = t.slice(0, a.start) + setAttr(x, 'title', o.alt) + body + t.slice(closing(t, a.start, 'a').start);
      });
      return t;
    },
    button: function (t, o) {
      var r = region(t, o.id), inner = t.slice(r.open, r.close), was = attr(r.tag, 'aria-label'), tag = r.tag;
      var spans = find(inner, function (a, n) { return n === 'span' && /avia_iconbox_title/.test(a); })[0];
      inner = spans ? inner.slice(0, spans.open) + esc(o.text) + inner.slice(spans.close) : esc(o.text);
      if (was != null) tag = setAttr(tag, 'aria-label', o.text);
      if (o.href != null) tag = setAttr(tag, 'href', o.href);
      return put(t, r, tag + inner + t.slice(r.close, r.end));
    },
    panel: function (t, o) {
      var r = region(t, o.id), inner = t.slice(r.open, r.close), tag = r.tag;
      var i = inner.indexOf('<span class="toggle_icon"'), text = i < 0 ? '' : inner.slice(i);
      if (attr(tag, 'data-title') != null) tag = setAttr(tag, 'data-title', o.text);
      if (attr(tag, 'data-aria_collapsed') != null) tag = setAttr(setAttr(tag, 'data-aria_collapsed', 'Click to expand: ' + o.text), 'data-aria_expanded', 'Click to collapse: ' + o.text);
      return put(t, r, tag + esc(o.text) + text + t.slice(r.close, r.end));
    },
    add: function (t, o) {
      var x = item(t, o.id), copy = t.slice(x.me.start, x.me.end).replace(/(\sdata-edit(?:-list)?=["'])([^"']+)/g, function (m, a, id) { return a + id.replace(/~\w+$/, '') + '~' + o.tail; }).replace(/\sid\s*=\s*("[^"]*"|'[^']*')/g, '');
      return t.slice(0, x.me.end) + copy + t.slice(x.me.end);
    },
    remove: function (t, o) { var x = item(t, o.id); if (x.count < 2) throw new Error('This is the last one, so it has to stay. You can change it instead.'); return put(t, x.me, ''); },
    move: function (t, o) {
      var x = item(t, o.id), a = o.back ? x.before : x.me, b = o.back ? x.me : x.after; if (!a || !b) return t;
      return t.slice(0, a.start) + t.slice(b.start, b.end) + t.slice(a.end, b.start) + t.slice(a.start, a.end) + t.slice(b.end);
    }
  };
  function number(t) { // galleries count their photos: data-onclick is the photo's place in the enlarged view
    find(t, function (a) { return attr(a, 'data-edit-list') != null; }).reverse().forEach(function (l) {
      var n = 0; t = t.slice(0, l.open) + t.slice(l.open, l.close).replace(/data-onclick=(["'])\d+\1/g, function () { return 'data-onclick="' + (++n) + '"'; }) + t.slice(l.close);
    });
    return t;
  }
  function apply(t) { return ops.reduce(function (x, o) { x = STEP[o.do](x, o); return /add|remove|move/.test(o.do) ? number(x) : x; }, t); }
  function step(o) { // try it first, so that a step that cannot work is never kept
    ops.push(o); try { apply(base); } catch (e) { ops.pop(); throw e; }
    if (o.do !== 'text') draw(); buttons();
  }
  function buttons() { S.dirty = !!(ops.length || editing); $('pg-undo').disabled = !ops.length; $('pg-save').disabled = !S.dirty; }

  // ---------- list of pages ----------
  U.pagesTab = function () {
    if (list) return;
    fetch('../data/pages.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (x) {
      list = x; $('pg-names').innerHTML = x.map(function (p, i) { return '<button data-page="' + i + '">' + esc(p.title) + '</button>'; }).join('');
    }).catch(function () { $('pg-names').textContent = 'The list of pages could not be loaded. Please reload this page.'; });
  };
  $('pg-names').addEventListener('click', function (ev) { var b = ev.target.closest('[data-page]'); if (b) open(list[+b.dataset.page]); });
  function open(p) {
    var path = 'site/' + p.path + 'index.html';
    page = { path: path, title: p.title, url: new URL('../' + p.path, location.href).href, up: new Array(p.path.split('/').length).join('../'), see: '../' + p.path };
    U.status('Opening…', 'wait');
    (S.pages[path] ? Promise.resolve(S.pages[path]) : S.practice ? fetch(page.url, { cache: 'no-cache' }).then(function (r) { return r.text(); }) : U.readPage(path)).then(function (t) {
      if (S.practice) S.pages[path] = t;
      base = t; ops = []; editing = null; scroll = 0; U.status(''); $('pg-title').textContent = p.title;
      $('pg-list').hidden = true; $('pg-edit').hidden = false; draw(); buttons(); $('pg-edit').scrollIntoView();
    }).catch(function (e) { U.status(esc(e.message), 'bad'); });
  }
  function leave() { drawn++; ops = []; editing = null; S.dirty = false; $('pg-edit').hidden = true; $('pg-list').hidden = false; $('pg-tools').hidden = true; $('pg-frame').srcdoc = ''; }
  $('pg-back').onclick = function () { finish(); if (ops.length) U.ask({ title: 'Leave without saving?', html: '<p>Your changes to this page will be lost.</p>', yes: 'Leave without saving', danger: true, cancel: 'Keep working', onYes: leave }); else leave(); };
  $('pg-undo').onclick = function () { finish(); ops.pop(); draw(); buttons(); };
  $('pg-save').onclick = function () {
    finish(); if (!ops.length) return; var btn = this, files = [], mine = apply(base);
    ops.forEach(function (o) { (o.files || []).forEach(function (f) { if (mine.indexOf(f.path) >= 0) files.push(f); }); });
    pdfs.forEach(function (f) { if (mine.indexOf(f.path) >= 0) files.push(f); });
    btn.disabled = true; U.status('Saving…', 'wait');
    U.save(page.path, 'Change page: ' + page.title, files, apply).then(function (r) {
      base = r.data; ops = []; if (S.practice) S.pages[page.path] = base; draw(); buttons(); U.saved(r.version, page.see);
    }, function (e) { U.status(esc(e.message) + ' Your changes are still here.', 'bad'); buttons(); });
  };

  // ---------- showing the page ----------
  var LOOK = '#header,#footer,#socket,.avia-post-nav,#scroll-top-link{pointer-events:none!important}' +
    '[data-edit]{outline:2px dashed #d99a2b!important;outline-offset:3px;cursor:pointer!important;min-height:1em}[data-edit]:hover{outline-style:solid!important}[data-edit][contenteditable]{outline:3px solid #3d5a3a!important;cursor:text!important}' +
    '.toggle_wrap{display:block!important;height:auto!important;opacity:1!important}.avia_animate_when_visible,.avia_animate_when_almost_visible,.av-animated-generic,.avia-gallery-thumb img,.av-masonry-entry{opacity:1!important;visibility:visible!important}' +
    '.avia-slideshow-inner{height:auto!important}.avia-slideshow-slide{position:relative!important;display:block!important;opacity:1!important;visibility:visible!important}' +
    '.sgpf-bar{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0;font:14px/1.3 system-ui,sans-serif}.sgpf-bar button{font:inherit;padding:6px 10px;border:1px solid #3d5a3a;border-radius:5px;background:#fff;color:#3d5a3a;cursor:pointer}.sgpf-note{background:#fdf5dc!important;color:#333!important;padding:10px;text-align:center}';
  function draw() {
    var t = apply(base), f = $('pg-frame');
    t = t.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '').replace(/<\/?noscript[^>]*>/gi, '');
    Object.keys(S.local).forEach(function (p) { t = t.split(page.up + p).join(S.local[p]); });
    t = t.replace(/<head[^>]*>/i, function (h) { return h + '<base href="' + esc(page.url) + '">'; }).replace(/<\/head>/i, '<style>' + LOOK + '</style></head>');
    if (f.contentWindow && !f.dataset.fresh) scroll = f.contentWindow.scrollY || 0;
    f.dataset.fresh = '1'; editing = null; $('pg-tools').hidden = true; $('pg-help').hidden = false;
    // ready as soon as the page itself is there; maps and large photos may still be loading
    var old = f.contentDocument, me = ++drawn;
    f.srcdoc = t;
    (function wait() {
      if (me !== drawn) return; var d = f.contentDocument;
      if (!d || d === old || !d.body || d.readyState === 'loading' || !d.querySelector('[data-edit]')) return setTimeout(wait, 30);
      delete f.dataset.fresh; prepare(d); f.contentWindow.scrollTo(0, scroll);
    })();
  }
  function only(el) { el.setAttribute('data-editor-only', ''); el.setAttribute('contenteditable', 'false'); return el; }
  function notes(root, doc) {
    var w = doc.createTreeWalker(root, 128), n, found = [];
    while ((n = w.nextNode())) if (/^ board meetings:/.test(n.data)) found.push(n);
    found.forEach(function (c) { var p = only(doc.createElement('p')); p.className = 'sgpf-note'; p.textContent = 'The board meeting list appears here. Change it under “Board minutes”.'; (c.parentNode.closest('[data-edit]') || c).after(p); });
  }
  function prepare(doc) {
    notes(doc.body, doc);
    doc.querySelectorAll('details').forEach(function (d) { d.open = true; });  // fold-out sections, so their words can be clicked
    doc.querySelectorAll('[data-edit-list] [data-edit-item]').forEach(function (it) {
      var mark = it.matches('[data-edit]') ? it : it.querySelector('[data-edit]'); if (!mark || !it.querySelector('[data-edit]:not(img)')) return;
      var bar = only(doc.createElement('div')); bar.className = 'sgpf-bar';
      bar.innerHTML = '<button data-list="back">Move earlier</button><button data-list="on">Move later</button><button data-list="add">Add another like this</button><button data-list="remove">Remove</button>';
      bar.dataset.id = mark.getAttribute('data-edit'); it.appendChild(bar);
    });
    doc.addEventListener('submit', function (ev) { ev.preventDefault(); }, true);
    doc.addEventListener('click', function (ev) {
      ev.preventDefault();
      var b = ev.target.closest('[data-list]'), el = ev.target.closest('[data-edit]');
      if (b) { finish(); return tryStep(listStep(b.dataset.list, b.parentNode.dataset.id)); }
      if (editing && editing.el.contains(ev.target) && !(ev.target.matches('img[data-edit]'))) return;
      finish(); if (!el) return;
      var id = el.getAttribute('data-edit');
      if (el.tagName === 'IMG') photo(id); else if (el.matches('.toggler')) panel(id); else if (el.matches('a.avia-button,[data-edit-button]')) button(id); else begin(el, id, ev);
    }, true);
    doc.addEventListener('keydown', function (ev) {
      if (!editing) return;
      if (ev.key === 'Escape') return finish();
      if (ev.key === 'Enter' && !/^(DIV|SECTION|ARTICLE|LI|TD)$/.test(editing.el.tagName)) { ev.preventDefault(); if (editing.el.tagName === 'P') doc.execCommand('insertLineBreak'); }
    }, true);
    doc.addEventListener('paste', function (ev) {
      if (!editing) return; ev.preventDefault();
      var h = ev.clipboardData.getData('text/html'), t = ev.clipboardData.getData('text/plain'), blocks = /^(DIV|SECTION|ARTICLE)$/.test(editing.el.tagName);
      if (!blocks) return doc.execCommand('insertText', false, t.replace(/\s+/g, ' '));
      doc.execCommand('insertHTML', false, h ? U.clean(h) : t.split(/\n\s*\n/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join(''));
    }, true);
  }
  function listStep(what, id) { return what === 'add' ? { do: 'add', id: id, tail: U.stamp() } : what === 'remove' ? { do: 'remove', id: id } : { do: 'move', id: id, back: what === 'back' }; }
  function tryStep(o) { try { step(o); } catch (e) { U.status(esc(e.message), 'bad'); } }

  // ---------- words ----------
  function tidy(el) {
    var c = el.cloneNode(true);
    c.querySelectorAll('[data-editor-only],script').forEach(function (x) { x.remove(); });
    c.querySelectorAll('*').forEach(function (x) { Array.prototype.slice.call(x.attributes).forEach(function (a) { if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) x.removeAttribute(a.name); }); });
    return local(c.innerHTML);
  }
  function local(html) { Object.keys(S.local).forEach(function (p) { html = html.split(S.local[p]).join(page.up + p); }); return html; }
  function begin(el, id) {
    el.setAttribute('contenteditable', 'true'); editing = { el: el, id: id, was: tidy(el) }; el.focus();
    el.ownerDocument.execCommand('defaultParagraphSeparator', false, 'p');
    $('pg-tools').hidden = false; $('pg-help').hidden = true; buttons();
    $('pg-tools').querySelector('[data-do=insertUnorderedList]').hidden = !/^(DIV|SECTION|ARTICLE)$/.test(el.tagName);
  }
  function finish() { // take over what was typed
    if (!editing) return; var e = editing, now = tidy(e.el); editing = null;
    e.el.removeAttribute('contenteditable'); $('pg-tools').hidden = true; $('pg-help').hidden = false;
    if (now !== e.was) tryStep({ do: 'text', id: e.id, html: now }); buttons();
  }
  $('pg-tools').addEventListener('mousedown', function (ev) { ev.preventDefault(); });
  $('pg-tools').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), doc = $('pg-frame').contentDocument; if (!b || !editing) return;
    if (b.dataset.do === 'done') return finish();
    if (b.dataset.do !== 'link') return doc.execCommand(b.dataset.do);
    var el = editing.el, sel = doc.getSelection(), range = sel.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    var node = range && (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentNode), a = node && node.closest('a');
    if (a && !el.contains(a)) a = null;
    linkDialog({ title: a ? 'Change this link' : 'Add a link', text: a ? a.textContent : range ? range.toString() : '', href: a ? a.getAttribute('href') : '', remove: a && function () { a.replaceWith.apply(a, Array.prototype.slice.call(a.childNodes)); }, done: function (text, href) {
      if (a) { if (href != null) a.setAttribute('href', href); if (text !== a.textContent) a.textContent = text; return; }
      if (!range) { range = doc.createRange(); range.selectNodeContents(el.lastElementChild || el); range.collapse(false); }
      var n = doc.createElement('a'); n.setAttribute('href', href); n.textContent = text; range.deleteContents(); range.insertNode(n); range.setStartAfter(n); range.collapse(true); sel.removeAllRanges(); sel.addRange(range);
    } });
  });

  // Words and where they lead: a web address, a page of this website, or a PDF.
  function linkDialog(o) {
    U.ask({
      title: o.title, html: '<label for="k-text">Words to show</label><input type="text" id="k-text" value="' + esc(o.text) + '"><label for="k-kind">Where it leads</label><select id="k-kind">' +
        (o.href ? '<option value="same">Leave as it is (' + esc(o.href.replace(/^(\.\.\/)+/, '').slice(0, 45)) + ')</option>' : '') + '<option value="web">A web address</option><option value="page">A page on this website</option><option value="pdf">A PDF from this computer</option></select>' +
        '<div data-kind="web"><label for="k-web">Web address or email</label><input type="text" id="k-web" inputmode="url" placeholder="www.example.org"></div>' +
        '<div data-kind="page"><label for="k-page">Page</label><select id="k-page">' + list.map(function (p) { return '<option value="' + esc(p.path) + '">' + esc(p.title) + '</option>'; }).join('') + '<option value="events/">Events</option></select></div>' +
        '<div data-kind="pdf"><label for="k-pdf">PDF file</label><input type="file" id="k-pdf" accept="application/pdf,.pdf"></div>',
      buttons: [{ text: 'OK', run: function () {
        var text = $('k-text').value.trim(), kind = $('k-kind').value; if (!text) throw new Error('Please type the words to show.');
        if (kind === 'same') return o.done(text, null);
        if (kind === 'page') return o.done(text, (page.up + $('k-page').value) || './');
        if (kind === 'web') { var u = U.address($('k-web').value); if (!u) throw new Error('Please type a web address, such as www.example.org.'); return o.done(text, u); }
        var f = $('k-pdf').files[0]; if (!f) throw new Error('Please choose a PDF file.'); if (f.size > 25e6) throw new Error('That file is over the 25 MB limit.');
        return f.slice(0, 1024).text().then(function (h) { if (h.indexOf('%PDF') < 0) throw new Error('That file is not a PDF.'); return U.base64(f); }).then(function (b) {
          var path = U.folder() + U.slug(f.name.replace(/\.pdf$/i, '')) + '-' + U.stamp() + '.pdf'; pdfs.push({ path: path, base64: b });
          return o.done(text, page.up + path);
        });
      } }].concat(o.remove ? [{ text: 'Take the link off', cls: 'sec', run: o.remove }] : [])
    });
    var show = function () { document.querySelectorAll('#dlg [data-kind]').forEach(function (d) { d.hidden = d.dataset.kind !== $('k-kind').value; }); };
    $('k-kind').onchange = show; show();
  }
  var pdfs = []; // files linked from text; saved if the finished page still mentions them
  function source(id) { var t = apply(base), r = region(t, id); return { tag: r.tag, inner: t.slice(r.open, r.close) }; }
  function words(html) { return new DOMParser().parseFromString(html, 'text/html').body.textContent.trim(); }
  function button(id) {
    var s = source(id); linkDialog({ title: 'Change this button', text: words(s.inner), href: words(attr(s.tag, 'href') || ''), done: function (text, href) { step({ do: 'button', id: id, text: text, href: href }); } });
  }
  function panel(id) {
    U.ask({ title: 'Change this heading', html: '<label for="k-text">Heading</label><input type="text" id="k-text" value="' + esc(words(source(id).inner)) + '">', yes: 'OK', onYes: function () { var v = $('k-text').value.trim(); if (!v) throw new Error('Please type a heading.'); step({ do: 'panel', id: id, text: v }); } });
  }

  // ---------- photos ----------
  function photo(id) {
    var s = source(id), x = item(apply(base), id), src = local(words(attr(s.tag, 'src') || '')), key = src.slice(page.up.length), only = x && !$('pg-frame').contentDocument.querySelector('.sgpf-bar[data-id="' + id + '"]');
    var w = +attr(s.tag, 'width'), h = +attr(s.tag, 'height'), chosen = null;
    function list(what) { return { text: { back: 'Move earlier', on: 'Move later', add: 'Add a photo after this one', remove: 'Remove this photo' }[what], cls: what === 'remove' ? 'danger' : 'sec', run: function () { step(listStep(what, id)); } }; }
    U.ask({
      title: 'Change this photo', html: '<img id="k-img" alt="" src="' + esc(S.local[key] || new URL(src, page.url).href) + '"><label for="k-file">Choose a new photo</label><input type="file" id="k-file" accept="image/*">' +
        (w && h ? '<p class="checks"><label><input type="checkbox" id="k-crop" checked> Trim it to the same shape as the old one</label></p>' : '') +
        '<label for="k-alt">What the photo shows <small>(read aloud to blind visitors)</small></label><input type="text" id="k-alt" maxlength="200" value="' + esc(words(attr(s.tag, 'alt') || '')) + '">',
      buttons: [{ text: 'OK', run: function () {
        var alt = $('k-alt').value.trim(); if (!chosen) return step({ do: 'photo', id: id, alt: alt });
        var shape = $('k-crop') && $('k-crop').checked ? w / h : 0, big = size(chosen, shape, 1800), small = big.w > 900 ? size(chosen, shape, 705) : null;
        var stem = U.folder() + (U.slug(alt || page.title)).slice(0, 40) + '-' + U.stamp(), o = { do: 'photo', id: id, alt: alt, src: stem + big.ext, w: big.w, h: big.h, files: [{ path: stem + big.ext, base64: big.data }] };
        S.local[o.src] = big.url;
        if (small) { o.small = stem + '-' + small.w + 'x' + small.h + small.ext; o.sw = small.w; o.files.push({ path: o.small, base64: small.data }); S.local[o.small] = small.url; }
        step(o);
      } }].concat(only ? ['add', 'back', 'on', 'remove'].map(list) : [])
    });
    $('k-file').onchange = function () {
      var f = this.files[0]; if (!f) return; var img = new Image();
      img.onload = function () { chosen = img; chosen.clear = /png|webp|gif|svg/.test(f.type); $('k-img').src = img.src; };
      img.onerror = function () { $('k-file').value = ''; $('dlg-error').textContent = 'That file cannot be read as a picture. Please choose a JPG or PNG.'; $('dlg-error').hidden = false; };
      img.src = URL.createObjectURL(f);
    };
  }
  function size(img, shape, max) { // cut from the middle to the shape, then shrink
    var W = img.naturalWidth, H = img.naturalHeight, w = W, h = H;
    if (shape) { if (W / H > shape) w = H * shape; else h = W / shape; }
    var k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d'), clear = false;
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h, 0, 0, c.width, c.height);
    if (img.clear) { var d = x.getImageData(0, 0, c.width, c.height).data; for (var i = 3; i < d.length; i += 4) if (d[i] < 250) { clear = true; break; } }
    var u = clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86), data = u.split(',')[1];
    var bytes = Uint8Array.from(atob(data), function (z) { return z.charCodeAt(0); });
    return { w: c.width, h: c.height, ext: clear ? '.png' : '.jpg', data: data, url: URL.createObjectURL(new Blob([bytes], { type: clear ? 'image/png' : 'image/jpeg' })) };
  }
})();
