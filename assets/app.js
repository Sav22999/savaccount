// SavAccount — the router and the frame of the pages.
import { t, errorText } from './i18n.js';
import { html, render, $, $$, api, state, refreshMe, ApiError } from './core.js';
import { loginView, registerView, forgotView, resetView, linkView, remembered } from './auth.js';
import { authorizeView, logoutView } from './oauth.js';
import { profileView, emailsView, securityView, appsView, activityView } from './account.js';
import { servicesView, usersView } from './admin.js';
import { docsView } from './docs.js';
import { landingView, privacyView, termsView, notFoundView } from './pages.js';

const app = document.getElementById('app');

// path: [view, kind, title]. kind: public (page with header), bare (centred card), account, admin
const ROUTES = {
  '/': [landingView, 'public', 'SavAccount'],
  '/login': [loginView, 'bare', 'login'], '/register': [registerView, 'bare', 'register'], '/forgot': [forgotView, 'bare', 'forgot_title'],
  '/reset': [resetView, 'bare', 'reset_title'], '/link': [linkView, 'bare', 'link_title'],
  '/authorize': [authorizeView, 'bare', 'login'], '/logout': [logoutView, 'bare', 'logout'],
  '/account': [profileView, 'account', 'nav_profile', 'user-round'], '/emails': [emailsView, 'account', 'nav_emails', 'at-sign'], '/security': [securityView, 'account', 'nav_security', 'shield-check'],
  '/apps': [appsView, 'account', 'nav_apps', 'blocks'], '/activity': [activityView, 'account', 'nav_activity', 'activity'],
  '/admin': [servicesView, 'admin', 'nav_admin', 'settings'], '/admin/users': [usersView, 'admin', 'nav_users', 'users'],
  '/privacy': [privacyView, 'public', 'privacy'], '/terms': [termsView, 'public', 'terms'], '/docs': [docsView, 'wide', 'docs'],
};

// the secret of an email link leaves the address bar (and the history) as soon as it is read
let linkToken = '';
if (['/link', '/reset'].includes(location.pathname)) {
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

const tools = () => html`<sav-theme-choice icons-only size="sm" label="${t('theme')}" value="${window.Sav?.getMode?.() || 'auto'}"></sav-theme-choice>
  <sav-language-choice class="lang" size="sm" include="it-IT,en-GB" native-names no-code sheet-on-mobile aria-label="${t('language')}" value="${document.documentElement.lang === 'en' ? 'en-GB' : 'it-IT'}"></sav-language-choice>`;

const header = (path) => html`<a class="skip" href="#main">${t('skip')}</a><header class="top"><a class="brand" href="/"><img src="/assets/logo.svg" alt="" width="32" height="32"><span>Sav<b>Account</b></span></a>
  <div class="top-actions">${tools()}${state.user
    ? html`<sav-button size="sm" appearance="ghost" variant="neutral" label="${t('logout')}" data-logout><sav-icon slot="prefix" name="log-out"></sav-icon><span class="hide-sm">${t('logout')}</span></sav-button>`
    : path === '/login' ? '' : html`<sav-button size="sm" href="/login" label="${t('login')}"><sav-icon slot="prefix" name="log-in"></sav-icon><span class="hide-sm">${t('login')}</span></sav-button>`}</div></header>`;

const footer = () => html`<footer class="foot"><nav><a href="/privacy">${t('privacy')}</a><a href="/terms">${t('terms')}</a><a href="/docs">${t('docs')}</a></nav><span>${t('by')} <a href="https://www.saveriomorelli.com" rel="noopener">Saverio Morelli</a></span></footer>`;

function nav(path) {
  const item = ([p, r]) => html`<a href="${p}" class="${p === '/admin/users' ? 'only-wide' : ''}" ${p === path ? html`aria-current="page"` : p === '/admin' && path.startsWith('/admin') ? html`data-near` : ''}><sav-icon name="${r[3]}"></sav-icon><span class="long">${t(r[2])}</span><span class="short" aria-hidden="true">${t('short_' + r[2])}</span></a>`;
  const list = (kind) => Object.entries(ROUTES).filter(([, r]) => r[1] === kind).map(item);
  return html`<nav class="side" aria-label="${t('nav_label')}">${list('account')}${state.user.admin ? html`<hr>${list('admin')}` : ''}</nav>`;
}

/** Phones: the administrators' pages share one place in the bottom bar, so they get a switch on top. */
function adminTabs(path) {
  return html`<nav class="switch" aria-label="${t('nav_admin')}">${Object.entries(ROUTES).filter(([, r]) => r[1] === 'admin').map(([p, r]) => html`<a href="${p}" ${p === path ? html`aria-current="page"` : ''}>${t(r[2])}</a>`)}</nav>`;
}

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
  const inside = kind === 'account' || kind === 'admin';
  if (inside && !state.user) return go('/login', true);
  if (kind === 'admin' && !state.user.admin) return go('/account', true);
  if (['/login', '/register'].includes(path) && state.user) return go(remembered(), true);
  document.title = path === '/' ? 'SavAccount' : `${t(title)} · SavAccount`;
  app.className = inside ? 'has-bar' : '';
  render(app, html`${kind === 'bare' ? html`<div class="corner">${tools()}</div>` : header(path)}
    <div class="${inside ? 'shell' : 'page'}">${inside ? nav(path) : ''}${kind === 'admin' ? adminTabs(path) : ''}<main id="main" tabindex="-1" class="${kind}"><div class="wait"><sav-spinner></sav-spinner><span class="sr">${t('loading')}</span></div></main></div>${footer()}`);
  wire();
  const el = $('#main');
  const done = async () => { await refreshMe(); go(remembered(), true); };
  try {
    if (state.down && kind === 'bare') { const m = state.down; state.down = ''; state.loaded = false; throw Object.assign(new ApiError('unavailable'), { shown: m }); }
    if (path === '/link' || path === '/reset') {
      if (!linkToken) return go('/login', true);
      await view(el, { token: linkToken, go, done });
    } else await view(el, { go, done });
  } catch (e) {
    if (mine !== turn) return;
    if (e.code === 'unauthenticated') return go('/login', true);
    if (!(e instanceof ApiError)) console.error(e);
    render(el, html`<section class="panel layered center"><sav-alert variant="danger">${e.shown || (e instanceof ApiError ? e.text : errorText('server'))}</sav-alert><sav-button href="/" appearance="outline" variant="neutral">${t('home')}</sav-button></section>`);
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
  $('[data-logout]')?.addEventListener('click', async () => {
    try { await api('auth.logout', {}); } catch (e) { /* already out */ }
    state.user = null; state.csrf = '';
    go('/');
  });
}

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
  go(a.pathname + a.search).then(() => { window.scrollTo(0, 0); $('#main')?.focus({ preventScroll: true }); });
});

// phones: the notices come from the top, the bottom has the bar and the keyboard
const phone = matchMedia('(max-width: 820px)');
const placeToasts = () => { if (window.Sav?.toast) window.Sav.toast.placement = phone.matches ? 'top-center' : 'bottom-end'; };
phone.addEventListener('change', placeToasts);
window.addEventListener('DOMContentLoaded', placeToasts);
placeToasts();

if (window.customElements?.get('sav-button')) route(); else window.addEventListener('DOMContentLoaded', route);
