// SavAccount — the router and the frame of the pages.
import { t, errorText } from './i18n.js';
import { html, render, $, $$, api, state, refreshMe, ApiError, sheet, tap } from './core.js';
import { phone, touch, inApp, ownApp, installed, lead, drawLead, stepBack, forgetSteps, unwind, edges } from './phone.js';
import { loginView, registerView, forgotView, resetView, linkView, qrApproveView, remembered, waiting } from './auth.js';
import { authorizeView, logoutView } from './oauth.js';
import { profileView, emailsView, securityView, appsView, activityView } from './account.js';
import { servicesView, usersView, myServicesView } from './admin.js';
import { docsView } from './docs.js';
import { landingView, privacyView, termsView, logosView, changelogView, notFoundView } from './pages.js';
import { VERSION } from './changelog.js';

const app = document.getElementById('app');

// path: [view, kind, title]. kind: public (page with header), bare (centred card; on a phone the screen itself), account, admin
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

// n: how many pages of this site one can go back
export function go(path, replace = false) {
  history[replace ? 'replaceState' : 'pushState']({ n: (history.state?.n || 0) + (replace ? 0 : 1) }, '', path);
  return route();
}
/** The arrow of the bar: to the page before, or to `path` for who opened this one directly. */
const goBack = (path) => (history.state?.n ? history.back() : go(path, true));

function setLang(l) {
  document.documentElement.lang = l === 'en' ? 'en' : 'it';
  try { localStorage.setItem('sva-lang', document.documentElement.lang); } catch (e) { /* no storage */ }
}

function setMode(mode) {
  window.Sav.setMode(mode);
  try { localStorage.setItem('sva-mode', mode); } catch (e) { /* no storage */ }
}

async function changeLang(l) {
  if (!['it', 'en'].includes(l) || l === document.documentElement.lang) return;
  await unwind();
  setLang(l);
  setTimeout(route, 0); // the choice closes its list first
}

async function logout() {
  try { await api('auth.logout', {}); } catch (e) { /* already out */ }
  state.user = null; state.csrf = '';
  go('/');
}

const initials = () => `${state.user.firstName} ${state.user.lastName}`;

/** The account in the header: where everything else is, on every size of screen. */
const accountMenu = () => html`<sav-dropdown slot="actions" id="account" placement="bottom-end" sheet-on-mobile label="${initials()}">
  <sav-avatar slot="trigger" data-me button size="sm" variant="primary" shape="tilt" label="${initials()}" image="${state.user.picture || ''}"></sav-avatar>
  ${[['/account', 'user-round', 'nav_profile'], ['/security', 'shield-check', 'nav_security']].map(([p, i, k]) => item(p, i, t(k)))}
  <sav-divider></sav-divider>${item('/services', 'plug', t('nav_my_services'))}
  ${state.user.admin ? html`<sav-divider></sav-divider>${item('/admin', 'settings', t('nav_admin'))}${item('/admin/users', 'users', t('nav_users'))}` : ''}
  <sav-divider></sav-divider>${item('/docs', 'book-open', t('docs'))}
  <sav-menu-item value="logout" variant="danger"><sav-icon slot="prefix" name="log-out"></sav-icon>${t('logout')}</sav-menu-item></sav-dropdown>`;

const item = (path, icon, text, current) => html`<sav-menu-item value="${path}" ${current ? html`current` : ''}><sav-icon slot="prefix" name="${icon}"></sav-icon>${text}</sav-menu-item>`;

const brand = html`<a slot="logo" href="/"><img class="logo-l" src="/assets/brand/savaccount-icon.svg" alt="" width="30" height="30"><img class="logo-d" src="/assets/logo.svg" alt="" width="30" height="30"><span class="word">Sav<b>Account</b></span></a>`;
const docsLink = (path) => html`<a href="/docs" ${path === '/docs' ? html`aria-current="page"` : ''}>${t('docs')}</a>`;
/** The same header on every page. */
const header = (path) => html`<a class="skip" href="#main">${t('skip')}</a><sav-header sticky appearance="transparent" label="${t('menu')}">
  ${brand}
  ${docsLink(path)}
  <sav-theme-choice slot="actions" icons-only size="sm" label="${t('theme')}" value="${window.Sav?.getMode?.() || 'auto'}"></sav-theme-choice>
  <sav-language-choice slot="actions" class="lang" size="sm" include="it-IT,en-GB" native-names no-code sheet-on-mobile aria-label="${t('language')}" value="${document.documentElement.lang === 'en' ? 'en-GB' : 'it-IT'}"></sav-language-choice>
  ${state.user ? accountMenu() : ['/login', '/register', '/authorize'].includes(path) ? '' : html`<sav-button slot="actions" size="sm" href="/login" label="${t('login')}"><sav-icon slot="prefix" name="log-in"></sav-icon>${t('login')}</sav-button>`}</sav-header>`;

const mine = () => html`<sav-avatar data-me data-account button variant="primary" shape="tilt" label="${initials()}" image="${state.user.picture || ''}"></sav-avatar>`;
const menuButton = () => html`<sav-button slot="actions" square appearance="ghost" variant="neutral" label="${t('menu')}" data-menu><sav-icon name="menu"></sav-icon></sav-button>`;
/** Phones and tablets: one thing to do, and one button for all the rest (the picture of who is signed in, or the menu). */
const touchHeader = (path) => html`<a class="skip" href="#main">${t('skip')}</a><sav-header sticky appearance="transparent" class="touch" label="${t('menu')}">
  ${brand}${phone.matches ? '' : docsLink(path)}
  ${state.user ? html`<span slot="actions" class="me-button">${mine()}</span>` : html`<sav-button slot="actions" href="/login">${t('login')}</sav-button>${menuButton()}`}</sav-header>`;

// ---------- phones, and the sign-in on a tablet: a bar with the way back, the title and one button, instead of header and footer

const topBar = (path, kind, title) => html`<a class="skip" href="#main">${t('skip')}</a><header class="bar"><div class="bar-start" data-lead></div>
  ${kind === 'bare' ? '' : kind === 'wide' ? html`<p class="bar-title">${t(title)}</p>` : html`<h1 class="bar-title">${t(title)}</h1>`}
  <div class="bar-end">${kind === 'bare' ? html`<sav-button square appearance="ghost" variant="neutral" label="${t('looks')}" data-looks><sav-icon name="settings"></sav-icon></sav-button>` : state.user ? mine() : menuButton()}</div></header>`;

const looks = () => html`<div class="looks"><span class="looks-name">${t('theme')}</span><sav-theme-choice appearance="buttons" label="${t('theme')}" value="${window.Sav?.getMode?.() || 'auto'}"></sav-theme-choice>
  <span class="looks-name">${t('language')}</span><sav-radio-group appearance="buttons" label="${t('language')}" value="${document.documentElement.lang}"><sav-radio value="it">Italiano</sav-radio><sav-radio value="en">English</sav-radio></sav-radio-group></div>`;
const wireLooks = (d) => {
  $('sav-theme-choice', d).addEventListener('change', (e) => setMode(e.detail?.value || 'auto'));
  $('sav-radio-group', d).addEventListener('change', (e) => { d.hide(); changeLang(e.target.value); });
  // a page chosen here takes the place of the sheet
  d.addEventListener('click', (e) => { if (e.composedPath().some((n) => n instanceof HTMLAnchorElement)) d.hide(); });
};
const looksSheet = () => wireLooks(sheet(t('looks'), html`${looks()}<p class="legal"><a href="/privacy">${t('privacy')}</a><a href="/terms">${t('terms')}</a></p>`));

/** The public pages: what the header and the footer of a computer have. */
const siteSheet = () => wireLooks(sheet(t('menu'), html`<sav-list class="rows">${tap({ icon: 'book-open', title: t('docs'), href: '/docs' })}${tap({ icon: 'sparkles', title: t('changelog'), value: t('version', { v: VERSION }), href: '/changelog' })}${tap({ icon: 'image', title: t('logos'), href: '/logos' })}</sav-list>
  ${looks()}<p class="legal"><a href="/privacy">${t('privacy')}</a><a href="/terms">${t('terms')}</a></p>`));

/** Everything that is not a section of the account: the header and the footer of the larger screens. */
function accountSheet() {
  const d = sheet(t('account'), html`<div class="me"><sav-avatar size="lg" variant="primary" shape="tilt" label="${initials()}" image="${state.user.picture || ''}"></sav-avatar><div><strong>${initials()}</strong><span class="muted break">${state.user.email}</span></div></div>
    <sav-list class="rows">${tap({ icon: 'plug', title: t('nav_my_services'), href: '/services' })}${state.user.admin ? html`${tap({ icon: 'settings', title: t('nav_admin'), href: '/admin' })}${tap({ icon: 'users', title: t('nav_users'), href: '/admin/users' })}` : ''}</sav-list>
    ${looks()}
    <sav-list class="rows">${tap({ icon: 'book-open', title: t('docs'), href: '/docs' })}${tap({ icon: 'sparkles', title: t('changelog'), value: t('version', { v: VERSION }), href: '/changelog' })}${tap({ icon: 'log-out', title: t('logout'), danger: true, attr: 'data-logout' })}</sav-list>
    <p class="legal"><a href="/privacy">${t('privacy')}</a><a href="/terms">${t('terms')}</a><a href="/logos">${t('logos')}</a></p>
    ${installed ? '' : html`<p class="made"><a class="sm-credit" href="https://www.saveriomorelli.com/" target="_blank" rel="noopener">${t('by')} Saverio Morelli</a></p>`}`);
  wireLooks(d);
  $('[data-logout]', d).addEventListener('click', () => { d.hide(); logout(); });
}

/** The terms over the form being filled, which stays as it is. */
const readSheet = (path) => { const d = sheet(t(ROUTES[path][2]), html`<div class="read"></div>`); ROUTES[path][0]($('.read', d)); };

const footer = () => html`<footer class="foot"><sav-container size="xl"><sav-divider></sav-divider><div class="foot-row"><nav aria-label="${t('foot_label')}">${[['/privacy', 'privacy'], ['/terms', 'terms'], ['/logos', 'logos'], ['/docs', 'docs']].slice(0, phone.matches ? 2 : 4).map(([p, k]) => html`<sav-button appearance="link" variant="neutral" size="sm" href="${p}">${t(k)}</sav-button>`)}</nav>
  <span class="muted small"><a href="/changelog">${t('version', { v: VERSION })}</a></span>${installed ? '' : html`<a class="sm-credit" href="https://www.saveriomorelli.com/" rel="noopener">${t('by')} Saverio Morelli</a>`}</div></sav-container></footer>`;

const SECTIONS = Object.entries(ROUTES).filter(([, r]) => r[1] === 'account');
const ADMIN = Object.entries(ROUTES).filter(([, r]) => r[1] === 'admin');

/** Computers and tablets: a list; small windows of a computer: a rail of icons (see fitMenu); phones: the bar at the bottom. */
const sideMenu = (path) => html`<aside class="side"><sav-menu class="side-menu" label="${t('nav_label')}">
  <sav-menu-label>${t('account')}</sav-menu-label>${SECTIONS.map(([p, r]) => item(p, r[3], t(r[2]), p === path))}
  <sav-divider></sav-divider><sav-menu-label>${t('developers')}</sav-menu-label>${item('/services', 'plug', t('nav_my_services'), path === '/services')}
  ${state.user.admin ? html`<sav-divider></sav-divider><sav-menu-label>${t('admin')}</sav-menu-label>${ADMIN.map(([p, r]) => item(p, r[3], t(r[2]), p === path))}` : ''}</sav-menu></aside>`;
const bottomBar = (path) => html`<sav-bottom-nav fixed label="${t('nav_label')}">${SECTIONS.map(([p, r]) => html`<sav-bottom-nav-item icon="${r[3]}" label="${t('short_' + r[2])}" href="${p}" value="${p}" ${p === path ? html`current` : ''}></sav-bottom-nav-item>`)}</sav-bottom-nav>`;
const adminTabs = (path) => html`<sav-tabs class="admin-tabs" appearance="segmented" active="${path}">${ADMIN.map(([p, r]) => html`<sav-tab name="${p}" label="${t(r[2])}"></sav-tab>`)}</sav-tabs>`;

const narrow = matchMedia('(min-width: 761px) and (max-width: 1024px)');
const fitMenu = () => $('.side-menu')?.toggleAttribute('collapsed', narrow.matches && !touch.matches);
narrow.addEventListener('change', fitMenu);

/** What is around the page: the header and the footer of the site, or the bars of an app. */
function dress(path, [, kind, title]) {
  const inside = kind === 'account' || kind === 'admin' || kind === 'dev', bare = kind === 'bare';
  const bar = bare ? touch.matches || inApp : phone.matches && path !== '/' && (state.user || history.state?.n > 0);
  app.className = [inside && 'has-bar', bar && 'has-top', bar && bare && 'screen'].filter(Boolean).join(' ');
  render($('[data-head]'), bar ? topBar(path, kind, title) : touch.matches ? touchHeader(path) : header(path));
  render($('[data-foot]'), html`${bar && (bare || state.user) ? '' : footer()}${inside && phone.matches ? bottomBar(path) : ''}`);
  drawLead();
  fitMenu();
  wire();
  edges();
}
const here = () => location.pathname.replace(/\/+$/, '') || '/';
// where the arrow goes when there is nothing to go back to; the sections of the account have no arrow
const BEFORE = { '/login': () => '/', '/register': () => waiting() || '/login', '/forgot': () => waiting() || '/login', '/reset': () => '/login', '/qr': () => (state.user ? '/security' : '/') };

let turn = 0, shown = '';
export async function route() {
  const mine = ++turn;
  shown = location.pathname + location.search;
  const path = here(), page = ROUTES[path] || [notFoundView, 'public', 'not_found'], [view, kind, title] = page;
  forgetSteps();
  if (!state.loaded) { try { await refreshMe(); } catch (e) { if (!(e instanceof ApiError)) throw e; state.loaded = true; state.down = e.text; } }
  if (mine !== turn) return;
  if (path === '/developers') return go('/docs', true);
  if (path === '/' && state.user) return go('/account', true);
  const inside = kind === 'account' || kind === 'admin' || kind === 'dev';
  if (inside && !state.user) return go('/login', true);
  if (kind === 'admin' && !state.user.admin) return go('/account', true);
  if (['/login', '/register'].includes(path) && state.user) return go(remembered(), true);
  document.title = path === '/' ? 'SavAccount' : `${t(title)} · SavAccount`;
  // the sections of the account have an arrow only for who came from a service that waits (it wants the second step on)
  if (kind === 'account' && waiting()) lead('back', () => go(waiting()));
  else if (kind === 'account' || path === '/authorize' || path === '/logout' || (path === '/login' && ownApp && !waiting())) lead();
  else lead('back', () => goBack(BEFORE[path]?.() || (state.user ? '/account' : '/')));
  render(app, html`<div class="around" data-head></div><div class="${inside ? 'shell' : 'page'}">${inside ? sideMenu(path) : ''}<div class="view">${kind === 'admin' ? adminTabs(path) : ''}<main id="main" tabindex="-1" class="${kind}"><div class="wait"><sav-spinner label="${t('loading')}"></sav-spinner></div></main></div></div><div class="around" data-foot></div>`);
  dress(path, page);
  const el = $('#main');
  const done = async () => { await refreshMe(); await unwind(); go(remembered(), true); };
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
    edges();
  } catch (e) {
    if (mine !== turn) return;
    if (e.code === 'unauthenticated') return go('/login', true);
    if (!(e instanceof ApiError)) console.error(e);
    render(el, html`<sav-container size="sm"><div class="stack"><sav-alert variant="danger">${e.shown || (e instanceof ApiError ? e.text : errorText('server'))}</sav-alert><div class="actions start"><sav-button href="/" appearance="outline" variant="neutral">${t('home')}</sav-button></div></div></sav-container>`);
  }
}

function wire() {
  $$('sav-header sav-theme-choice').forEach((c) => c.addEventListener('change', (e) => setMode(e.detail?.value || 'auto')));
  $('.lang')?.removeAttribute('searchable'); // the component turns it on by itself: two languages need no search
  $('.lang')?.addEventListener('change', (e) => changeLang(String(e.target.value || '').slice(0, 2)));
  $('[data-looks]')?.addEventListener('click', looksSheet);
  $('[data-menu]')?.addEventListener('click', siteSheet);
  $('[data-account]')?.addEventListener('click', accountSheet);
  for (const m of $$('#account, .side-menu')) m.addEventListener('sav-select', (e) => { const v = e.detail?.value; if (v === 'logout') logout(); else if (v in ROUTES && v !== location.pathname) visit(v); });
  // pages of the administrators: the tabs are the addresses
  $('.admin-tabs')?.addEventListener('sav-tab-show', (e) => { if (e.detail.name in ROUTES && e.detail.name !== location.pathname) visit(e.detail.name); });
}

const visit = (path) => go(path).then(() => { window.scrollTo(0, 0); $('#main')?.focus({ preventScroll: true }); });

window.addEventListener('sva-lang', (e) => { if (e.detail !== document.documentElement.lang) { setLang(e.detail); route(); } });
// a jump to a section (#…) of the page already shown does not draw it again
window.addEventListener('popstate', () => { if (stepBack()) return; if (location.hash && location.pathname + location.search === shown) return; route(); });

// links inside the site do not reload the page (sav-button with href draws its <a> in the shadow root: composedPath sees it)
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.composedPath().find((n) => n instanceof HTMLAnchorElement);
  if (a && $('.screen') && a.origin === location.origin && (a.pathname === '/terms' || a.pathname === '/privacy')) { e.preventDefault(); return readSheet(a.pathname); }
  if (!a || a.target || a.origin !== location.origin || a.hasAttribute('download') || (a.hash && a.pathname === location.pathname)) return;
  if (!((a.pathname.replace(/\/+$/, '') || '/') in ROUTES)) return;
  e.preventDefault();
  visit(a.pathname + a.search);
});

// phones: the notices come from the top, the bottom has the bar and the keyboard
const placeToasts = () => { if (window.Sav?.toast) window.Sav.toast.placement = phone.matches ? 'top-center' : 'bottom-end'; };
phone.addEventListener('change', placeToasts);
// from a phone to a larger window or back: the frame changes, and the pages of the account are drawn again unless someone is writing in them
phone.addEventListener('change', () => {
  const page = ROUTES[here()];
  if (!page || !$('[data-head]')) return;
  if (['account', 'dev', 'admin'].includes(page[1]) && !$('sav-dialog[open]') && !$$('main sav-input').some((i) => i.value !== (i.getAttribute('value') || ''))) route(); else dress(here(), page);
});
window.addEventListener('DOMContentLoaded', placeToasts);
placeToasts();

if (window.customElements?.get('sav-button')) route(); else window.addEventListener('DOMContentLoaded', route);
