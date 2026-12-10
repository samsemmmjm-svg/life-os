// Runs before the app paints: restores the saved language so <html dir> matches
// the UI from the first frame. Kept external because the CSP forbids inline JS.
(function () {
  var saved = 'ar';
  try {
    saved = localStorage.getItem('masar.lang.v1') || 'ar';
  } catch (error) {
    // Private browsing can block storage; Arabic stays the default.
  }
  if (saved !== 'ar' && saved !== 'en' && saved !== 'fr') saved = 'ar';
  document.documentElement.lang = saved;
  document.documentElement.dir = saved === 'ar' ? 'rtl' : 'ltr';
})();
