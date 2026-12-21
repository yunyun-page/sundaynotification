(function () {
  try {
    var t = localStorage.getItem('sn_theme');
    if (t !== 'light' && t !== 'dark') {
      t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', t);
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', t === 'dark' ? '#111118' : '#f6f6f8');
  } catch (e) {}
})();
