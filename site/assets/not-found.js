/* Forward old WordPress calendar and search addresses to where they live now. */
(function () {
  var here = location.pathname, base = document.currentScript.src.replace(/assets\/not-found\.js.*$/, ''), root = new URL(base).pathname;
  var path = '/' + here.slice(root.length).replace(/([^/])$/, '$1/');
  var m = path.match(/^\/events\/((?:category\/(?:[\w-]+\/)+?|tag\/[\w-]+\/)?)(?:(list|month)\/)?(?:(\d{4}-\d\d(?:-\d\d)?)\/)?(?:page\/(\d+)\/)?$/);
  if (m && (m[2] || m[3] || m[4])) {
    var q = [], old = new URLSearchParams(location.search);
    if (m[2] === 'month') q.push('view=month');
    if (m[3]) q.push('date=' + m[3]);
    if (old.get('eventDisplay') === 'past') q.push('past=1');
    if (m[4]) q.push('page=' + m[4]);
    location.replace(base + 'events/' + m[1] + (q.length ? '?' + q.join('&') : ''));
  }
})();
