// SavAccount — a service asks to sign in (/authorize) or to sign out (/logout).
import { t } from './i18n.js';
import { html, render, $, $$, api, state, sudo, onSubmit, act, refreshMe, safeUrl, link, row, tap, group, confirmBox, Cancelled, date } from './core.js';
import { loginView, frame, emblem, forget, keep } from './auth.js';
import { touch, ownApp, lead, unwind, edges } from './phone.js';

/** The request as the service sent it; a repeated parameter becomes a list, which the API refuses. */
function requestFrom(search) {
  const p = new URLSearchParams(search), out = {};
  for (const k of new Set(p.keys())) { const all = p.getAll(k); out[k] = all.length > 1 ? all : all[0]; }
  return out;
}

/** The logo of a service, else the icon of its website (served by this site), else its initial on a leaning tile. */
const logo = (c, slot = '') => {
  const image = safeUrl(c.logo) || (/^\/icon\/[a-z0-9]{24}(\/[a-f0-9]{16})?\?(v=[a-f0-9]{12}|check)$/.test(c.icon || '') ? c.icon : '');
  return html`<sav-avatar ${slot ? html`slot="${slot}"` : ''} size="lg" label="${c.name}" ${image ? html`image="${image}" shape="square"` : html`shape="tilt" variant="primary"`}></sav-avatar>`;
};
export { logo };
/** The service and SavAccount, side by side. */
const pair = (c, only = '') => html`<div class="pair ${only}">${logo(c)}<sav-icon name="chevron-right"></sav-icon><img src="/assets/logo.svg" alt="SavAccount" width="52" height="52"></div>`;

async function leave(el, url) {
  lead();
  render(el, frame(t('redirecting'), '', html`<sav-spinner></sav-spinner>`));
  $('.auth', el).classList.add('leaving');
  await unwind();
  location.replace(url);
}

export async function authorizeView(el) {
  const request = requestFrom(location.search);
  forget(); // the request that was waiting is this one
  const again = () => authorizeView(el);
  let r;
  try { r = await api('oauth.check', { request }); } catch (e) {
    // no answer can be sent to a service that is not known: the arrow goes back to the page one comes from
    if (history.length > 1) lead('back', () => history.back());
    render(el, frame(t('authz_error'), '', html`<sav-alert variant="danger">${e.text}</sav-alert>${e.code === 'network' ? html`<sav-button class="small-only" data-again block size="lg">${t('retry')}</sav-button>` : ''}<sav-button href="/" appearance="outline" variant="neutral" block>${t('home')}</sav-button>`, '', emblem('triangle-alert')));
    $('[data-again]', el)?.addEventListener('click', (x) => act(x.currentTarget, again));
    return;
  }
  if (r.status === 'redirect') return leave(el, r.url);
  // back to the service without giving it anything
  const deny = async () => leave(el, (await api('oauth.deny', { request })).url);
  if (r.status === 'login') return loginView(el, { done: async () => { await unwind(); await again(); }, client: r.client, hint: r.loginHint, top: pair(r.client, 'small-only'), cancel: deny });
  if (r.status === 'mfa_setup') {
    lead('cancel', deny);
    render(el, frame(r.client.name, t('mfa_needed', { name: r.client.name }), html`<sav-button href="/security" block>${t('go_security')}</sav-button>${link(t('deny'), 'data-deny class="big-only"')}`, '', pair(r.client, 'small-only')));
    $('[href="/security"]', el).addEventListener('click', keep);
    $('[data-deny]', el).addEventListener('click', deny);
    return;
  }
  if (r.status === 'reauth') {
    lead('cancel', deny);
    render(el, frame(t('reauth_title'), t('reauth_text', { name: r.client.name }), html`<sav-button block size="lg" data-go>${t('continue')}</sav-button>${link(t('deny'), 'data-deny class="big-only"')}`, '', pair(r.client, 'small-only')));
    $('[data-go]', el).addEventListener('click', (e) => act(e.currentTarget, async () => { await sudo(); await refreshMe(); await again(); }));
    $('[data-deny]', el).addEventListener('click', deny);
    return;
  }
  if (r.status === 'ready') {
    const a = await api('oauth.approve', { request });
    return leave(el, a.url);
  }

  lead();
  consent(el, r, { request, deny, again });
}

/**
 * What the service will get, and the choice. Phones and tablets have their own layout, with the same facts: the account to change is a
 * row, the buttons stay at the bottom. `picked`: what was already chosen, when only the size of the window changes.
 */
function consent(el, r, { request, deny, again }, picked = null) {
  const c = r.client, need = r.scopes.filter((s) => s.required && s.scope !== 'openid'), opt = r.scopes.filter((s) => !s.required);
  const small = touch.matches, mail = r.scopes.some((s) => s.scope === 'email'), emailId = picked?.emailId || r.emailId;
  const on = (s) => (picked ? picked.scopes.includes(s.scope) : s.granted);
  // where the answer goes: the site, the app or the program on this device (the name of a service is chosen by its owner);
  // the app of SavAccount has checked which app asks, and answers only to that one
  const to = r.redirect || {};
  const back = ownApp ? ['smartphone', t('consent_back_asker')] : to.kind === 'web' ? ['globe', t('consent_back_web', { host: to.name })] : to.kind === 'app' ? ['smartphone', t('consent_back_app', { app: to.name })] : ['monitor', t('consent_back_device')];
  // allowed before, and with which address (with two or more addresses this page comes back at every sign-in)
  // `shared`: the permission is one for several apps of the same site, and says so
  const was = r.authorized, one = c.shared ? '_shared' : '';
  const before = was ? ['badge-check', t('consent_authorized' + one, { name: c.name, email: was.email, host: c.shared }), was.since ? t('consent_since', { date: date(was.since) }) : ''] : ['sparkles', t('consent_first' + one, { name: c.name, host: c.shared })];
  const usedHere = (e) => (was && e.email === was.email ? ` · ${t('email_used_here')}` : '');
  const warning = c.verified ? '' : html`<sav-alert variant="warning" heading="${t('unverified')}">${t('unverified_consent', { name: c.name })}</sav-alert>`;
  const which = html`<sav-select id="shareEmail" label="${t('which_email')}" value="${emailId}" sheet-on-mobile>${r.emails.map((e) => html`<option value="${e.id}">${e.email}${usedHere(e)}</option>`)}</sav-select>`;
  const links = [[c.privacy, 'its_privacy'], [c.terms, 'its_terms']].filter(([u]) => safeUrl(u)).map(([u, k]) => html`<sav-button appearance="link" variant="neutral" size="sm" href="${u}" target="_blank" rel="noopener noreferrer">${t(k)}</sav-button>`);
  const buttons = html`<div class="actions dock"><sav-button type="button" appearance="outline" variant="neutral" data-deny>${t('deny')}</sav-button><sav-button type="submit">${t('allow')}</sav-button></div>`;
  const line = ([icon, title, text]) => row({ icon, title, text });
  const gets = (icon, title, text = '') => row({ icon, title, text });
  const wide = () => {
    const value = (s) => ({ profile: r.preview.name, email: '', birthdate: r.preview.birthdate || t('no_birthdate') }[s] || '');
    return html`${warning}
    <sav-list appearance="plain" class="who">${row({ icon: 'user-round', title: t('consent_as', { email: state.user.email }), end: link(t('switch_account'), 'data-switch') })}${line(before)}${line(back)}</sav-list>
    <form class="stack">
      <div><sav-label appearance="soft">${t('consent_gets')}</sav-label><sav-list appearance="plain" class="points">${gets('check', t('scope_openid'))}${need.map((s) => gets('check', t('scope_' + s.scope), value(s.scope)))}</sav-list></div>
      ${opt.length ? html`<div class="stack tight"><div><sav-label appearance="soft" variant="neutral">${t('consent_optional')}</sav-label></div>${opt.map((s) => html`<sav-switch data-scope="${s.scope}" ${on(s) ? html`checked` : ''}>${t('scope_' + s.scope)}</sav-switch>`)}</div>` : ''}
      ${mail ? which : ''}
      ${buttons}
    </form>`;
  };
  const narrow = () => {
    const many = r.emails.length > 1, must = need.some((s) => s.scope === 'email'), ICONS = { profile: 'user-round', email: 'mail', birthdate: 'sparkles', offline_access: 'refresh-cw' };
    // the value first, what it is under it; with more than one address the choice is right below, and the row follows it
    const value = { profile: [r.preview.name, r.preview.nickname].filter(Boolean).join(' · '), email: (r.emails.find((e) => e.id === emailId) || r.emails[0])?.email, birthdate: r.preview.birthdate ? date(r.preview.birthdate + 'T12:00:00Z') : t('no_birthdate') };
    const title = (s) => (s === 'email' && value.email ? html`<span data-shared>${value.email}</span>` : value[s] || t('scope_' + s));
    const item = (s) => tap({ still: true, icon: ICONS[s] || 'check', title: title(s), text: value[s] ? t('scope_' + s) : '' });
    const u = state.user;
    return html`${warning}
    <sav-list class="rows who">${tap({ attr: 'data-switch', prefix: html`<sav-avatar slot="prefix" class="who-face" variant="primary" shape="tilt" label="${u.firstName} ${u.lastName}" image="${u.picture || ''}"></sav-avatar>`, title: `${u.firstName} ${u.lastName}`, text: u.email, value: t('change') })}</sav-list>
    <form class="stack">
      ${group(t('consent_will_get', { name: c.name }), html`${need.map((s) => item(s.scope))}${tap({ still: true, icon: 'key-round', title: t('scope_openid') })}`)}
      ${mail && many && must ? which : ''}
      ${opt.length ? html`<section class="group"><h2>${t('consent_optional')}</h2><div class="rows">${opt.map((s) => html`<sav-switch class="pick" data-scope="${s.scope}" ${on(s) ? html`checked` : ''}>${t('scope_' + s.scope)}${value[s.scope] ? html`<span class="pick-value">${s.scope === 'email' ? title('email') : value[s.scope]}</span>` : ''}</sav-switch>`)}</div></section>` : ''}
      ${mail && many && !must ? which : ''}
      <ul class="facts">${[before, back].map(([icon, title, text]) => html`<li><sav-icon name="${icon}"></sav-icon><span>${title}${text ? ` ${text}` : ''}</span></li>`)}</ul>
      ${links.length ? html`<div class="links">${links}</div>` : ''}
      ${buttons}
    </form>`;
  };
  render(el, frame(t('consent_title', { name: c.name }), c.description, small ? narrow() : wide(), !small && links.length ? html`${links}` : '', pair(c)));
  $('.auth', el).classList.add('ask');
  edges();
  const chosen = () => ({ scopes: $$('[data-scope]', el).filter((s) => s.checked).map((s) => s.dataset.scope), emailId: Number($('#shareEmail', el)?.value || r.emailId) });
  const form = $('form', el);
  $('#shareEmail', el)?.addEventListener('change', (e) => { const row = $('[data-shared]', el); if (row) row.textContent = r.emails.find((x) => x.id === Number(e.target.value))?.email || ''; });
  touch.addEventListener('change', () => { if (form.isConnected) consent(el, r, { request, deny, again }, chosen()); }, { once: true });
  $('[data-deny]', el).addEventListener('click', (e) => act(e.currentTarget, deny));
  $('[data-switch]', el).addEventListener('click', (e) => act(e.currentTarget, async () => {
    if (small) await confirmBox(t('switch_account'), t('switch_text', { email: state.user.email }), t('switch_ok'), 'primary');
    await api('auth.logout', {}); state.user = null; state.csrf = ''; await again();
  }));
  onSubmit(form, async () => {
    try {
      const a = await api('oauth.approve', { request, ...chosen() });
      leave(el, a.url);
    } catch (e) { if (e.code === 'reauth') return again(); throw e; }
    throw new Cancelled(); // the page is leaving: the button stays as it is
  });
}

export async function logoutView(el, { go }) {
  const r = await api('oauth.logoutCheck', { request: requestFrom(location.search) });
  const end = () => (r.url ? leave(el, r.url) : render(el, frame(t('logged_out'), '', html`<sav-button href="/" block>${t('home')}</sav-button>`, '', emblem('log-out'))));
  if (!r.signedIn) return end();
  render(el, frame(t('logout_title'), r.client ? t('logout_text', { name: r.client.name }) : '', html`<div class="actions dock"><sav-button appearance="outline" variant="neutral" data-stay>${t('stay')}</sav-button><sav-button data-out>${t('logout')}</sav-button></div>`, '', r.client ? pair(r.client, 'small-only') : emblem('log-out')));
  $('[data-stay]', el).addEventListener('click', () => (r.url ? leave(el, r.url) : go('/account')));
  $('[data-out]', el).addEventListener('click', (e) => act(e.currentTarget, async () => { await api('auth.logout', {}); state.user = null; state.csrf = ''; end(); }));
}
