// The saved theme and language, before the first paint
(() => {
  let mode = 'auto', lang = '';
  try { mode = localStorage.getItem('sva-mode') || 'auto'; lang = localStorage.getItem('sva-lang') || ''; } catch (e) { /* no storage */ }
  if (!['light', 'dark', 'auto'].includes(mode)) mode = 'auto';
  document.documentElement.className = 'sav-theme-' + mode + ' sav-style-tilt';
  document.documentElement.lang = ['it', 'en'].includes(lang) ? lang : (navigator.language || '').startsWith('it') ? 'it' : 'en';
})();
