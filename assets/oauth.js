// SavAccount — a service asks to sign in (/authorize) or to sign out (/logout).
import { t } from './i18n.js';
import { html, render, $, $$, api, state, sudo, onSubmit, act, refreshMe, safeUrl, Cancelled } from './core.js';
import { loginView, frame } from './auth.js';

/** The request as the service sent it; a repeated parameter becomes a list, which the API refuses. */
function requestFrom(search) {
  const p = new URLSearchParams(search), out = {};
  for (const k of new Set(p.keys())) { const all = p.getAll(k); out[k] = all.length > 1 ? all : all[0]; }
  return out;
}

const logo = (c) => (safeUrl(c.logo) ? html`<img class="svc-logo" src="${c.logo}" alt="" width="56" height="56" referrerpolicy="no-referrer">` : html`<span class="svc-logo tile" aria-hidden="true">${c.name.slice(0, 1)}</span>`);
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
    render(el, frame(r.client.name, t('mfa_needed', { name: r.client.name }), html`<sav-button href="/security" block>${t('go_security')}</sav-button><button type="button" class="link" data-deny>${t('deny')}</button>`));
    $('[data-deny]', el).addEventListener('click', async () => leave(el, (await api('oauth.deny', { request })).url));
    return;
  }
  if (r.status === 'reauth') {
    render(el, frame(t('reauth_title'), t('reauth_text', { name: r.client.name }), html`<sav-button block size="lg" data-go>${t('continue')}</sav-button><button type="button" class="link" data-deny>${t('deny')}</button>`));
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
  render(el, html`<div class="auth"><section class="auth-card layered consent">
    <div class="pair">${logo(c)}<sav-icon name="chevron-right"></sav-icon><img src="/assets/logo.svg" alt="SavAccount" width="56" height="56"></div>
    <h1>${t('consent_title', { name: c.name })}</h1>${c.description ? html`<p class="muted">${c.description}</p>` : ''}
    <p class="who"><sav-icon name="user-round"></sav-icon>${t('consent_as', { email: state.user.email })} · <button type="button" class="link" data-switch>${t('switch_account')}</button></p>
    <form class="stack">
      <div><h2>${t('consent_gets')}</h2><ul class="scopes"><li><sav-icon name="check"></sav-icon><span>${t('scope_openid')}</span></li>
        ${need.map((s) => html`<li><sav-icon name="check"></sav-icon><span>${t('scope_' + s.scope)}${value(s.scope) ? html`<small>${value(s.scope)}</small>` : ''}</span></li>`)}</ul></div>
      ${opt.length ? html`<div><h2>${t('consent_optional')}</h2><div class="stack tight">${opt.map((s) => html`<sav-switch data-scope="${s.scope}" ${s.granted ? html`checked` : ''}>${t('scope_' + s.scope)}</sav-switch>`)}</div></div>` : ''}
      ${r.scopes.some((s) => s.scope === 'email') ? html`<sav-select id="shareEmail" label="${t('which_email')}" value="${r.emailId}">${r.emails.map((e) => html`<option value="${e.id}">${e.email}</option>`)}</sav-select>` : ''}
      <div class="actions"><sav-button type="button" appearance="outline" variant="neutral" data-deny>${t('deny')}</sav-button><sav-button type="submit">${t('allow')}</sav-button></div>
    </form>
    <p class="small muted">${safeUrl(c.privacy) ? html`<a href="${c.privacy}" target="_blank" rel="noopener noreferrer">${t('its_privacy')}</a>` : ''} ${safeUrl(c.terms) ? html`<a href="${c.terms}" target="_blank" rel="noopener noreferrer">${t('its_terms')}</a>` : ''}</p>
  </section></div>`);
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
