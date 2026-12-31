/* Google Analytics. The build adds this file to every public page once an ID is set in data/settings.json.
   It stays off for visitors whose browser asks not to be tracked, and in browsers signed in to the update page:
   that keeps editors out of the numbers, and keeps outside scripts away from the sign-in key. */
(function () {
  'use strict';
  var id = document.currentScript.getAttribute('data-id');
  try { if (localStorage.getItem('sgpf_update_page')) return; } catch (e) { return; }
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date()); window.gtag('config', id);
  var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; document.head.appendChild(s);
})();
