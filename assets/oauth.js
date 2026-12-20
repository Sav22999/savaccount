// SavAccount — a service asks to sign in (/authorize) or to sign out (/logout).
import { t } from './i18n.js';
import { html, render, $, $$, api, state, sudo, onSubmit, act, refreshMe, safeUrl, link, row, Cancelled, date } from './core.js';
import { loginView, frame } from './auth.js';

/** The request as the service sent it; a repeated parameter becomes a list, which the API refuses. */
function requestFrom(search) {
  const p = new URLSearchParams(search), out = {};
  for (const k of new Set(p.keys())) { const all = p.getAll(k); out[k] = all.length > 1 ? all : all[0]; }
  return out;
}

/** The logo of a service, else the icon of its website (served by this site), else its initial on a leaning tile. */
const logo = (c, slot = '') => {
  const image = safeUrl(c.logo) || (/^\/icon\/[a-z0-9]{24}\?(v=[a-f0-9]{12}|check)$/.test(c.icon || '') ? c.icon : '');
  return html`<sav-avatar ${slot ? html`slot="${slot}"` : ''} size="lg" label="${c.name}" ${image ? html`image="${image}" shape="square"` : html`shape="tilt" variant="primary"`}></sav-avatar>`;
};
export { logo };

const leave = (el, url) => { render(el, frame(t('redirecting'), '', html`<sav-spinner></sav-spinner>`)); location.replace(url); };

export async function authorizeView(el) {
  const request = requestFrom(location.search);
  let r;
  try { r = await api('oauth.check', { request }); } catch (e) {
    render(el, frame(t('authz_error'), '', html`<sav-alert variant="danger">${e.text}</sav-alert><sav-button href="/" appearance="outline" variant="neutral" block>${t('home')}</sav-button>`));
    return;
  }
  if (r.status === 'redirect') return leave(el, r.url);
  const again = () => authorizeView(el);
  if (r.status === 'login') return loginView(el, { done: again, client: r.client, hint: r.loginHint });
  if (r.status === 'mfa_setup') {
    render(el, frame(r.client.name, t('mfa_needed', { name: r.client.name }), html`<sav-button href="/security" block>${t('go_security')}</sav-button>${link(t('deny'), 'data-deny')}`));
    $('[data-deny]', el).addEventListener('click', async () => leave(el, (await api('oauth.deny', { request })).url));
    return;
  }
  if (r.status === 'reauth') {
    render(el, frame(t('reauth_title'), t('reauth_text', { name: r.client.name }), html`<sav-button block size="lg" data-go>${t('continue')}</sav-button>${link(t('deny'), 'data-deny')}`));
    $('[data-go]', el).addEventListener('click', (e) => act(e.currentTarget, async () => { await sudo(); await refreshMe(); await again(); }));
    $('[data-deny]', el).addEventListener('click', async () => leave(el, (await api('oauth.deny', { request })).url));
    return;
  }
  if (r.status === 'ready') {
    const a = await api('oauth.approve', { request });
    return leave(el, a.url);
  }

  const c = r.client, need = r.scopes.filter((s) => s.required && s.scope !== 'openid'), opt = r.scopes.filter((s) => !s.required);
  const value = (s) => ({ profile: r.preview.name, email: '', birthdate: r.preview.birthdate || t('no_birthdate') }[s] || '');
  const gets = (icon, title, text = '') => row({ icon, title, text });
  // where the answer goes: the site, the app or the program on this device (the name of a service is chosen by its owner)
  const to = r.redirect || {};
  const back = to.kind === 'web' ? row({ icon: 'globe', title: t('consent_back_web', { host: to.name }) })
    : row({ icon: to.kind === 'app' ? 'smartphone' : 'monitor', title: to.kind === 'app' ? t('consent_back_app', { app: to.name }) : t('consent_back_device') });
  // allowed before, and with which address (with two or more addresses this page comes back at every sign-in)
  const was = r.authorized;
  const before = was ? row({ icon: 'badge-check', title: t('consent_authorized', { name: c.name, email: was.email }), text: was.since ? t('consent_since', { date: date(was.since) }) : '' })
    : row({ icon: 'sparkles', title: t('consent_first', { name: c.name }) });
  const usedHere = (e) => (was && e.email === was.email ? ` · ${t('email_used_here')}` : '');
  render(el, frame(t('consent_title', { name: c.name }), c.description, html`
    ${c.verified ? '' : html`<sav-alert variant="warning" heading="${t('unverified')}">${t('unverified_consent', { name: c.name })}</sav-alert>`}
    <sav-list appearance="plain" class="who">${row({ icon: 'user-round', title: t('consent_as', { email: state.user.email }), end: link(t('switch_account'), 'data-switch') })}${before}${back}</sav-list>
    <form class="stack">
      <div><sav-label appearance="soft">${t('consent_gets')}</sav-label><sav-list appearance="plain" class="points">${gets('check', t('scope_openid'))}${need.map((s) => gets('check', t('scope_' + s.scope), value(s.scope)))}</sav-list></div>
      ${opt.length ? html`<div class="stack tight"><div><sav-label appearance="soft" variant="neutral">${t('consent_optional')}</sav-label></div>${opt.map((s) => html`<sav-switch data-scope="${s.scope}" ${s.granted ? html`checked` : ''}>${t('scope_' + s.scope)}</sav-switch>`)}</div>` : ''}
      ${r.scopes.some((s) => s.scope === 'email') ? html`<sav-select id="shareEmail" label="${t('which_email')}" value="${r.emailId}" sheet-on-mobile>${r.emails.map((e) => html`<option value="${e.id}">${e.email}${usedHere(e)}</option>`)}</sav-select>` : ''}
      <div class="actions"><sav-button type="button" appearance="outline" variant="neutral" data-deny>${t('deny')}</sav-button><sav-button type="submit">${t('allow')}</sav-button></div>
    </form>`, safeUrl(c.privacy) || safeUrl(c.terms) ? html`${[[c.privacy, 'its_privacy'], [c.terms, 'its_terms']].filter(([u]) => safeUrl(u)).map(([u, k]) => html`<sav-button appearance="link" variant="neutral" size="sm" href="${u}" target="_blank" rel="noopener noreferrer">${t(k)}</sav-button>`)}` : '',
  html`<div class="pair">${logo(c)}<sav-icon name="chevron-right"></sav-icon><img src="/assets/logo.svg" alt="SavAccount" width="52" height="52"></div>`));
  $('[data-deny]', el).addEventListener('click', (e) => act(e.currentTarget, async () => leave(el, (await api('oauth.deny', { request })).url)));
  $('[data-switch]', el).addEventListener('click', async () => { await api('auth.logout', {}); state.user = null; state.csrf = ''; await again(); });
  onSubmit($('form', el), async () => {
    const scopes = $$('[data-scope]', el).filter((s) => s.checked).map((s) => s.dataset.scope);
    try {
      const a = await api('oauth.approve', { request, scopes, emailId: Number($('#shareEmail', el)?.value || r.emailId) });
      leave(el, a.url);
    } catch (e) { if (e.code === 'reauth') return again(); throw e; }
    throw new Cancelled(); // the page is leaving: the button stays as it is
  });
}

export async function logoutView(el, { go }) {
  const r = await api('oauth.logoutCheck', { request: requestFrom(location.search) });
  const end = () => (r.url ? leave(el, r.url) : render(el, frame(t('logged_out'), '', html`<sav-button href="/" block>${t('home')}</sav-button>`)));
  if (!r.signedIn) return end();
  render(el, frame(t('logout_title'), r.client ? t('logout_text', { name: r.client.name }) : '', html`<div class="actions"><sav-button appearance="outline" variant="neutral" data-stay>${t('stay')}</sav-button><sav-button data-out>${t('logout')}</sav-button></div>`));
  $('[data-stay]', el).addEventListener('click', () => (r.url ? leave(el, r.url) : go('/account')));
  $('[data-out]', el).addEventListener('click', (e) => act(e.currentTarget, async () => { await api('auth.logout', {}); state.user = null; state.csrf = ''; end(); }));
}
