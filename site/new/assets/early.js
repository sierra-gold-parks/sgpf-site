/* Runs before the page is drawn: says that scripts work, so header photos can wait until they are loaded.
   If the main script never arrives, everything shows after four seconds anyway. */
document.documentElement.classList.add('js');
setTimeout(function () { document.documentElement.classList.add('late'); }, 4000);
/* The page was opened from the menu: keep its drop-down closed until the pointer has left it (redesign.js). */
try { if (sessionStorage.getItem('menu-shut')) { sessionStorage.removeItem('menu-shut'); document.documentElement.classList.add('menu-shut'); } } catch (e) {}
/* The header photo. Already in the browser's memory: shown at once with the page. Still on its way: one soft fade when it arrives.
   This has to happen while the page is being read, before it is first drawn, so it cannot wait for the main script. */
(function () {
  var watch = new MutationObserver(function () {
    var im = document.querySelector('.head .pic img'); if (!im) return;
    watch.disconnect();
    im.decoding = 'sync';
    var start = performance.now();
    function show() {
      if (performance.now() - start < 120) im.classList.add('now');
      im.classList.add('on');
    }
    if (im.complete && im.naturalWidth) show();
    else { im.addEventListener('load', show); im.addEventListener('error', show); }
  });
  watch.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () { watch.disconnect(); });
})();
