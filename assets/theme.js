// The saved theme and language, before the first paint
(() => {
  const root = document.documentElement;
  let mode = 'auto', lang = '';
  try { mode = localStorage.getItem('sva-mode') || 'auto'; lang = localStorage.getItem('sva-lang') || ''; } catch (e) { /* no storage */ }
  if (!['light', 'dark', 'auto'].includes(mode)) mode = 'auto';
  root.className = 'sav-theme-' + mode + ' sav-style-tilt';
  root.lang = ['it', 'en'].includes(lang) ? lang : (navigator.language || '').startsWith('it') ? 'it' : 'en';
  // the bars of the phone take the colour of the page, also when the theme is chosen by hand
  const bars = () => {
    const chosen = /sav-theme-(light|dark)/.exec(root.className)?.[1];
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = (chosen || (m.media.includes('dark') ? 'dark' : 'light')) === 'dark' ? '#0f121b' : '#f6f7fb'; });
  };
  bars();
  new MutationObserver(bars).observe(root, { attributes: true, attributeFilter: ['class'] });
  // these pages also open inside the phone and tablet apps of the services: there the sign-in is a screen of the app
  if (/\w+App\/(iOS|Android)\b|\bSavOffice\//.test(navigator.userAgent) && matchMedia('(pointer: coarse)').matches) root.dataset.inApp = '';
})();
