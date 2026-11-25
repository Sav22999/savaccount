// SavAccount — administrators: the services and their data, the users.
import { t } from './i18n.js';
import { html, render, $, $$, api, state, toast, act, dialog, confirmBox, withSudo, sudoDialog, date, dateTime, ApiError } from './core.js';
import { head } from './account.js';
import { logo } from './oauth.js';

const locked = (el) => render(el, html`${head(t('nav_admin'), '')}<section class="panel layered"><sav-empty-state icon="shield-check" heading="${t('mfa_title')}" text="${t('admin_mfa')}"><sav-button href="/security">${t('go_security')}</sav-button></sav-empty-state></section>`);

const SHARED = ['profile', 'email', 'birthdate', 'offline_access'];

async function secretBox(clientId, secret) {
  try {
    await dialog({
      label: t('svc_secret'), ok: t('recovery_saved'), cancel: false,
      body: html`<sav-alert variant="warning">${t('svc_secret_once')}</sav-alert>
        <div class="keys"><div class="key"><span class="muted small">client_id</span><code>${clientId}</code><sav-copy-button value="${clientId}" size="sm" copy-label="${t('copy')}"></sav-copy-button></div>
        <div class="key"><span class="muted small">client_secret</span><code>${secret}</code><sav-copy-button value="${secret}" size="sm" copy-label="${t('copy')}"></sav-copy-button></div></div>`,
    });
  } catch (e) { /* closed with the X */ }
}

async function editService(c) {
  const level = (s) => (!c ? (s === 'profile' || s === 'email' ? 'required' : 'no') : c.required.includes(s) ? 'required' : c.optional.includes(s) ? 'optional' : 'no');
  const lines = (v) => v.split('\n').map((x) => x.trim()).filter(Boolean);
  return sudoDialog({
    label: c ? t('edit_service') : t('new_service'), ok: t('save'),
    body: html`<sav-input name="name" label="${t('svc_name')}" value="${c?.name || ''}" required maxlength="80"></sav-input>
      <sav-input name="description" label="${t('svc_description')}" value="${c?.description || ''}" maxlength="300"></sav-input>
      ${c ? '' : html`<sav-select name="type" label="${t('svc_type')}" value="confidential"><option value="confidential">${t('svc_confidential')}</option><option value="public">${t('svc_public')}</option></sav-select>`}
      <sav-textarea name="redirectUris" label="${t('svc_redirects')}" help="${t('svc_redirects_help')}" required rows="2" value="${(c?.redirectUris || []).join('\n')}"></sav-textarea>
      <sav-textarea name="logoutUris" label="${t('svc_logouts')}" rows="2" value="${(c?.logoutUris || []).join('\n')}"></sav-textarea>
      <fieldset class="stack tight"><legend>${t('svc_data')}</legend>${SHARED.map((s) => html`<sav-select name="scope_${s}" label="${t('scope_' + s)}" value="${level(s)}"><option value="no">${t('scope_no')}</option><option value="optional">${t('scope_optional')}</option><option value="required">${t('scope_required')}</option></sav-select>`)}</fieldset>
      <sav-input name="homepage" type="url" label="${t('svc_home')}" value="${c?.homepage || ''}" maxlength="500"></sav-input>
      <sav-input name="logo" type="url" label="${t('svc_logo')}" value="${c?.logo || ''}" maxlength="500"></sav-input>
      <sav-input name="privacy" type="url" label="${t('svc_privacy')}" value="${c?.privacy || ''}" maxlength="500"></sav-input>
      <sav-input name="terms" type="url" label="${t('svc_terms')}" value="${c?.terms || ''}" maxlength="500"></sav-input>
      <sav-switch name="require2fa" ${c?.require2fa ? html`checked` : ''}>${t('svc_2fa')}</sav-switch>
      ${c ? '' : html`<sav-switch name="pairwise" checked>${t('svc_pairwise')}</sav-switch>`}`,
  }, (d) => api('admin.client.save', {
    ...(c ? { id: c.id } : { type: d.type, pairwise: d.pairwise }),
    name: d.name, description: d.description, homepage: d.homepage, logo: d.logo, privacy: d.privacy, terms: d.terms, require2fa: d.require2fa,
    redirectUris: lines(d.redirectUris), logoutUris: lines(d.logoutUris),
    required: SHARED.filter((s) => d['scope_' + s] === 'required'), optional: SHARED.filter((s) => d['scope_' + s] === 'optional'),
  }));
}

export async function servicesView(el) {
  let r;
  try { r = await api('admin.clients'); } catch (e) { if (e instanceof ApiError && e.code === 'mfa_required') return locked(el); throw e; }
  const stat = (n, label) => html`<div class="stat layered"><b>${n}</b><span>${label}</span></div>`;
  render(el, html`${head(t('nav_admin'), t('admin_text'), html`<sav-button data-new><sav-icon slot="prefix" name="plus"></sav-icon>${t('new_service')}</sav-button>`)}
    <div class="stats">${stat(r.stats.users, t('stat_users'))}${stat(r.stats.twoStep, t('stat_2fa'))}${stat(r.stats.sessions, t('stat_sessions'))}</div>
    ${r.clients.length ? r.clients.map((c) => html`<section class="panel layered app" data-client="${c.id}">
      <div class="app-head">${logo(c)}<div class="grow"><h2>${c.name} <sav-badge appearance="soft" variant="${c.active ? 'success' : 'warning'}">${c.active ? t('svc_enabled') : t('suspended')}</sav-badge></h2>
        <p class="muted small">${t('svc_users', { n: c.users })} · ${t('last_seen', { date: dateTime(c.lastUsedAt) })}</p></div></div>
      <div class="key"><span class="muted small">client_id</span><code>${c.clientId}</code><sav-copy-button value="${c.clientId}" size="sm" copy-label="${t('copy')}"></sav-copy-button></div>
      <div class="tags">${c.required.map((s) => html`<sav-badge appearance="solid">${s}</sav-badge>`)}${c.optional.map((s) => html`<sav-badge appearance="outline">${s}</sav-badge>`)}${c.require2fa ? html`<sav-badge variant="success" appearance="soft">2FA</sav-badge>` : ''}<sav-badge variant="neutral" appearance="soft">${c.type}</sav-badge></div>
      <div class="actions"><sav-button size="sm" appearance="ghost" variant="danger" data-delete>${t('svc_delete')}</sav-button>${c.type === 'confidential' ? html`<sav-button size="sm" appearance="outline" variant="neutral" data-secret>${t('svc_secret')}</sav-button>` : ''}
        <sav-button size="sm" appearance="outline" variant="${c.active ? 'warning' : 'success'}" data-status>${c.active ? t('svc_disable') : t('svc_enable')}</sav-button><sav-button size="sm" data-edit>${t('edit')}</sav-button></div></section>`)
      : html`<section class="panel layered"><sav-empty-state icon="blocks" heading="${t('svc_none')}" text="${t('svc_none_text')}"></sav-empty-state></section>`}`);
  $('[data-new]', el).addEventListener('click', (e) => act(e.currentTarget, async () => {
    const x = await editService(null);
    if (x.secret) await secretBox(x.client.clientId, x.secret);
    await servicesView(el);
  }));
  $$('[data-client]', el).forEach((box) => {
    const c = r.clients.find((x) => x.id === Number(box.dataset.client));
    const on = (sel, fn) => $(sel, box)?.addEventListener('click', (e) => act(e.currentTarget, async () => { await fn(); await servicesView(el); }));
    on('[data-edit]', async () => { await editService(c); toast(t('saved')); });
    on('[data-secret]', async () => { await confirmBox(t('svc_secret'), t('svc_secret_text'), t('continue')); const x = await withSudo(() => api('admin.client.secret', { id: c.id })); await secretBox(c.clientId, x.secret); });
    on('[data-status]', async () => { if (c.active) await confirmBox(t('svc_disable'), t('svc_disable_text', { name: c.name }), t('svc_disable'), 'warning'); await withSudo(() => api('admin.client.status', { id: c.id, active: !c.active })); });
    on('[data-delete]', () => sudoDialog({ label: t('svc_delete'), ok: t('svc_delete'), variant: 'danger', body: html`<p>${t('svc_delete_text', { name: c.name })}</p><sav-input name="confirm" label="${c.name}" required autocomplete="off"></sav-input>` }, (d) => api('admin.client.delete', { id: c.id, confirm: d.confirm })));
  });
}

export async function usersView(el, _, search = '') {
  let r;
  try { r = await api('admin.users', { search }); } catch (e) { if (e instanceof ApiError && e.code === 'mfa_required') return locked(el); throw e; }
  render(el, html`${head(t('nav_users'), '')}<form class="search"><sav-input name="q" label="${t('search')}" value="${search}" maxlength="60" clearable autocomplete="off"></sav-input></form>
    <section class="panel layered"><ul class="rows">${r.users.map((u) => html`<li><sav-avatar label="${u.name}" size="sm"></sav-avatar><div class="grow"><b class="break">${u.name}</b><p class="muted small break">${u.email} · ${date(u.createdAt)}</p></div>
      ${u.twoStep ? html`<sav-badge appearance="soft" variant="success">2FA</sav-badge>` : ''}<sav-badge appearance="soft" variant="${{ active: 'success', pending: 'neutral', disabled: 'danger' }[u.status]}">${t('st_' + u.status)}</sav-badge>
      ${u.status === 'pending' || u.email === state.user.email ? '' : html`<sav-button size="sm" appearance="outline" variant="neutral" data-user="${u.id}">${u.status === 'active' ? t('svc_disable') : t('svc_enable')}</sav-button>`}</li>`)}</ul></section>`);
  $('form', el).addEventListener('submit', (e) => { e.preventDefault(); usersView(el, _, $('[name="q"]', el).value); });
  $$('[data-user]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => {
    const u = r.users.find((x) => x.id === Number(b.dataset.user)), off = u.status === 'active';
    if (off) await confirmBox(t('svc_disable'), t('user_disable_text', { name: u.name }), t('svc_disable'));
    await withSudo(() => api('admin.user.status', { id: u.id, active: !off }));
    await usersView(el, _, search);
  })));
}
