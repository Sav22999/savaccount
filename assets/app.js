// SavAccount — the router and the frame of the pages.
import { t, errorText } from './i18n.js';
import { html, render, $, $$, api, state, refreshMe, ApiError } from './core.js';
import { loginView, registerView, forgotView, resetView, linkView, qrApproveView, remembered } from './auth.js';
import { authorizeView, logoutView } from './oauth.js';
import { profileView, emailsView, securityView, appsView, activityView } from './account.js';
import { servicesView, usersView, myServicesView } from './admin.js';
import { docsView } from './docs.js';
import { landingView, privacyView, termsView, logosView, changelogView, notFoundView } from './pages.js';
import { VERSION } from './changelog.js';

const app = document.getElementById('app');

// path: [view, kind, title]. kind: public (page with header), bare (centred card), account, admin
const ROUTES = {
  '/': [landingView, 'public', 'SavAccount'],
  '/login': [loginView, 'bare', 'login'], '/register': [registerView, 'bare', 'register'], '/forgot': [forgotView, 'bare', 'forgot_title'],
  '/reset': [resetView, 'bare', 'reset_title'], '/link': [linkView, 'bare', 'link_title'], '/qr': [qrApproveView, 'bare', 'qr_approve_title'],
  '/authorize': [authorizeView, 'bare', 'login'], '/logout': [logoutView, 'bare', 'logout'],
  '/account': [profileView, 'account', 'nav_profile', 'user-round'], '/emails': [emailsView, 'account', 'nav_emails', 'at-sign'], '/security': [securityView, 'account', 'nav_security', 'shield-check'],
  '/apps': [appsView, 'account', 'nav_apps', 'blocks'], '/activity': [activityView, 'account', 'nav_activity', 'activity'],
  '/services': [myServicesView, 'dev', 'nav_my_services', 'plug'],
  '/admin': [servicesView, 'admin', 'nav_admin', 'settings'], '/admin/users': [usersView, 'admin', 'nav_users', 'users'],
  '/privacy': [privacyView, 'public', 'privacy'], '/terms': [termsView, 'public', 'terms'], '/logos': [logosView, 'public', 'logos'], '/changelog': [changelogView, 'public', 'changelog'], '/docs': [docsView, 'wide', 'docs'],
};

// the secret of an email link leaves the address bar (and the history) as soon as it is read
let linkToken = '';
if (['/link', '/reset', '/qr'].includes(location.pathname)) {
  linkToken = new URLSearchParams(location.hash.slice(1)).get('t') || '';
  if (location.hash) history.replaceState(null, '', location.pathname);
}

export function go(path, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  return route();
}

function setLang(l) {
  document.documentElement.lang = l === 'en' ? 'en' : 'it';
  try { localStorage.setItem('sva-lang', document.documentElement.lang); } catch (e) { /* no storage */ }
}

const initials = () => `${state.user.firstName} ${state.user.lastName}`;

/** The account in the header: where everything else is, on every size of screen. */
const accountMenu = () => html`<sav-dropdown slot="actions" id="account" placement="bottom-end" sheet-on-mobile label="${initials()}">
  <sav-avatar slot="trigger" button size="sm" variant="primary" shape="tilt" label="${initials()}" image="${state.user.picture || ''}"></sav-avatar>
  ${[['/account', 'user-round', 'nav_profile'], ['/security', 'shield-check', 'nav_security']].map(([p, i, k]) => item(p, i, t(k)))}
  <sav-divider></sav-divider>${item('/services', 'plug', t('nav_my_services'))}
  ${state.user.admin ? html`<sav-divider></sav-divider>${item('/admin', 'settings', t('nav_admin'))}${item('/admin/users', 'users', t('nav_users'))}` : ''}
  <sav-divider></sav-divider>${item('/docs', 'book-open', t('docs'))}
  <sav-menu-item value="logout" variant="danger"><sav-icon slot="prefix" name="log-out"></sav-icon>${t('logout')}</sav-menu-item></sav-dropdown>`;

const item = (path, icon, text, current) => html`<sav-menu-item value="${path}" ${current ? html`current` : ''}><sav-icon slot="prefix" name="${icon}"></sav-icon>${text}</sav-menu-item>`;

/** The same header on every page. */
const header = (path) => html`<a class="skip" href="#main">${t('skip')}</a><sav-header sticky appearance="transparent" label="${t('menu')}">
  <a slot="logo" href="/"><img class="logo-l" src="/assets/brand/savaccount-icon.svg" alt="" width="30" height="30"><img class="logo-d" src="/assets/logo.svg" alt="" width="30" height="30"><span class="word">Sav<b>Account</b></span></a>
  ${phone.matches ? '' : html`<a href="/docs" ${path === '/docs' ? html`aria-current="page"` : ''}>${t('docs')}</a>`}
  <sav-theme-choice slot="actions" icons-only size="sm" label="${t('theme')}" value="${window.Sav?.getMode?.() || 'auto'}"></sav-theme-choice>
  <sav-language-choice slot="actions" class="lang" size="sm" include="it-IT,en-GB" native-names no-code sheet-on-mobile aria-label="${t('language')}" value="${document.documentElement.lang === 'en' ? 'en-GB' : 'it-IT'}"></sav-language-choice>
  ${state.user ? accountMenu() : ['/login', '/register', '/authorize'].includes(path) ? '' : html`<sav-button slot="actions" size="sm" href="/login" label="${t('login')}"><sav-icon slot="prefix" name="log-in"></sav-icon><span class="hide-sm">${t('login')}</span></sav-button>`}</sav-header>`;

const footer = () => html`<footer class="foot"><sav-container size="xl"><sav-divider></sav-divider><div class="foot-row"><nav aria-label="${t('foot_label')}">${[['/privacy', 'privacy'], ['/terms', 'terms'], ['/logos', 'logos'], ['/docs', 'docs']].map(([p, k]) => html`<sav-button appearance="link" variant="neutral" size="sm" href="${p}">${t(k)}</sav-button>`)}</nav>
  <span class="muted small"><a href="/changelog">${t('version', { v: VERSION })}</a></span><a class="sm-credit" href="https://www.saveriomorelli.com/" rel="noopener">${t('by')} Saverio Morelli</a></div></sav-container></footer>`;

const SECTIONS = Object.entries(ROUTES).filter(([, r]) => r[1] === 'account');
const ADMIN = Object.entries(ROUTES).filter(([, r]) => r[1] === 'admin');

/** Computers: a list; tablets: a rail of icons (see fitMenu); phones: the bar at the bottom. */
const sideMenu = (path) => html`<aside class="side"><sav-menu class="side-menu" label="${t('nav_label')}">
  <sav-menu-label>${t('account')}</sav-menu-label>${SECTIONS.map(([p, r]) => item(p, r[3], t(r[2]), p === path))}
  <sav-divider></sav-divider><sav-menu-label>${t('developers')}</sav-menu-label>${item('/services', 'plug', t('nav_my_services'), path === '/services')}
  ${state.user.admin ? html`<sav-divider></sav-divider><sav-menu-label>${t('admin')}</sav-menu-label>${ADMIN.map(([p, r]) => item(p, r[3], t(r[2]), p === path))}` : ''}</sav-menu></aside>`;
const bottomBar = (path) => html`<sav-bottom-nav fixed mobile-only label="${t('nav_label')}">${SECTIONS.map(([p, r]) => html`<sav-bottom-nav-item icon="${r[3]}" label="${t('short_' + r[2])}" href="${p}" value="${p}" ${p === path ? html`current` : ''}></sav-bottom-nav-item>`)}</sav-bottom-nav>`;
const adminTabs = (path) => html`<sav-tabs class="admin-tabs" appearance="segmented" active="${path}">${ADMIN.map(([p, r]) => html`<sav-tab name="${p}" label="${t(r[2])}"></sav-tab>`)}</sav-tabs>`;

const phone = matchMedia('(max-width: 760px)');
const tablet = matchMedia('(min-width: 761px) and (max-width: 1024px)');
const fitMenu = () => $('.side-menu')?.toggleAttribute('collapsed', tablet.matches);
tablet.addEventListener('change', fitMenu);

let turn = 0, shown = '';
export async function route() {
  const mine = ++turn;
  shown = location.pathname + location.search;
  let path = location.pathname.replace(/\/+$/, '') || '/';
  const [view, kind, title] = ROUTES[path] || [notFoundView, 'public', 'not_found'];
  if (!state.loaded) { try { await refreshMe(); } catch (e) { if (!(e instanceof ApiError)) throw e; state.loaded = true; state.down = e.text; } }
  if (mine !== turn) return;
  if (path === '/developers') return go('/docs', true);
  if (path === '/' && state.user) return go('/account', true);
  const inside = kind === 'account' || kind === 'admin' || kind === 'dev';
  if (inside && !state.user) return go('/login', true);
  if (kind === 'admin' && !state.user.admin) return go('/account', true);
  if (['/login', '/register'].includes(path) && state.user) return go(remembered(), true);
  document.title = path === '/' ? 'SavAccount' : `${t(title)} · SavAccount`;
  app.className = inside ? 'has-bar' : '';
  render(app, html`${header(path)}<div class="${inside ? 'shell' : 'page'}">${inside ? sideMenu(path) : ''}<div class="view">${kind === 'admin' ? adminTabs(path) : ''}<main id="main" tabindex="-1" class="${kind}"><div class="wait"><sav-spinner label="${t('loading')}"></sav-spinner></div></main></div></div>${footer()}${inside ? bottomBar(path) : ''}`);
  fitMenu();
  wire();
  const el = $('#main');
  const done = async () => { await refreshMe(); go(remembered(), true); };
  try {
    if (state.down && kind === 'bare') { const m = state.down; state.down = ''; state.loaded = false; throw Object.assign(new ApiError('unavailable'), { shown: m }); }
    if (path === '/link' || path === '/reset') {
      if (!linkToken) return go('/login', true);
      await view(el, { token: linkToken, go, done });
    } else if (path === '/qr') {
      const token = linkToken; // once: going back to /qr asks for the code
      linkToken = '';
      await view(el, { token, go, done });
    } else await view(el, { go, done });
  } catch (e) {
    if (mine !== turn) return;
    if (e.code === 'unauthenticated') return go('/login', true);
    if (!(e instanceof ApiError)) console.error(e);
    render(el, html`<sav-container size="sm"><div class="stack"><sav-alert variant="danger">${e.shown || (e instanceof ApiError ? e.text : errorText('server'))}</sav-alert><div class="actions start"><sav-button href="/" appearance="outline" variant="neutral">${t('home')}</sav-button></div></div></sav-container>`);
  }
}

function wire() {
  $$('sav-theme-choice').forEach((c) => c.addEventListener('change', (e) => {
    const v = e.detail?.value || 'auto';
    window.Sav.setMode(v);
    try { localStorage.setItem('sva-mode', v); } catch (x) { /* no storage */ }
  }));
  $('.lang')?.removeAttribute('searchable'); // the component turns it on by itself: two languages need no search
  $('.lang')?.addEventListener('change', (e) => {
    const l = String(e.target.value || '').slice(0, 2);
    if (!['it', 'en'].includes(l) || l === document.documentElement.lang) return;
    setLang(l);
    setTimeout(route, 0); // the choice closes its list first
  });
  const logout = async () => {
    try { await api('auth.logout', {}); } catch (e) { /* already out */ }
    state.user = null; state.csrf = '';
    go('/');
  };
  for (const m of $$('#account, .side-menu')) m.addEventListener('sav-select', (e) => { const v = e.detail?.value; if (v === 'logout') logout(); else if (v in ROUTES && v !== location.pathname) visit(v); });
  // pages of the administrators: the tabs are the addresses
  $('.admin-tabs')?.addEventListener('sav-tab-show', (e) => { if (e.detail.name in ROUTES && e.detail.name !== location.pathname) visit(e.detail.name); });
}

const visit = (path) => go(path).then(() => { window.scrollTo(0, 0); $('#main')?.focus({ preventScroll: true }); });

window.addEventListener('sva-lang', (e) => { if (e.detail !== document.documentElement.lang) { setLang(e.detail); route(); } });
// a jump to a section (#…) of the page already shown does not draw it again
window.addEventListener('popstate', () => { if (location.hash && location.pathname + location.search === shown) return; route(); });

// links inside the site do not reload the page (sav-button with href draws its <a> in the shadow root: composedPath sees it)
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.composedPath().find((n) => n instanceof HTMLAnchorElement);
  if (!a || a.target || a.origin !== location.origin || a.hasAttribute('download') || (a.hash && a.pathname === location.pathname)) return;
  if (!((a.pathname.replace(/\/+$/, '') || '/') in ROUTES)) return;
  e.preventDefault();
  visit(a.pathname + a.search);
});

// phones: the notices come from the top, the bottom has the bar and the keyboard
const placeToasts = () => { if (window.Sav?.toast) window.Sav.toast.placement = phone.matches ? 'top-center' : 'bottom-end'; };
phone.addEventListener('change', placeToasts);
phone.addEventListener('change', () => { const h = $('sav-header'); if (h) h.querySelector(':scope > a:not([slot])')?.remove(); });
window.addEventListener('DOMContentLoaded', placeToasts);
placeToasts();

if (window.customElements?.get('sav-button')) route(); else window.addEventListener('DOMContentLoaded', route);
