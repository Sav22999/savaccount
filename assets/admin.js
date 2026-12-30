// SavAccount — administrators: the services and their data, the users.
import { t, errorText } from './i18n.js';
import { html, render, $, $$, api, state, toast, act, dialog, confirmBox, withSudo, sudoDialog, date, dateTime, ApiError, row } from './core.js';
import { head, card, eventTimeline } from './account.js';
import { logo } from './oauth.js';

const locked = (el, title = t('nav_admin'), text = t('admin_mfa')) => render(el, html`${head(title, '')}${card('', html`<sav-empty-state icon="shield-check" heading="${t('mfa_title')}" text="${text}"><sav-button href="/security">${t('go_security')}</sav-button></sav-empty-state>`)}`);
/** A value to copy, in a field that cannot be changed. */
const copyField = (label, value) => html`<sav-input readonly class="mono" label="${label}" value="${value}"><sav-copy-button slot="suffix" appearance="ghost" size="sm" value="${value}" copy-label="${t('copy')}" success-label="${t('copied')}"></sav-copy-button></sav-input>`;

const SHARED = ['profile', 'email', 'birthdate', 'offline_access'];

async function secretBox(clientId, secret) {
  try {
    await dialog({
      label: t('svc_secret'), ok: t('recovery_saved'), cancel: false,
      body: html`<sav-alert variant="warning">${t('svc_secret_once')}</sav-alert>
        ${copyField('client_id', clientId)}${copyField('client_secret', secret)}`, wide: true,
    });
  } catch (e) { /* closed with the X */ }
}

async function editService(c, mine) {
  const level = (s) => (!c ? (s === 'profile' || s === 'email' ? 'required' : 'no') : c.required.includes(s) ? 'required' : c.optional.includes(s) ? 'optional' : 'no');
  const lines = (v) => v.split('\n').map((x) => x.trim()).filter(Boolean);
  return sudoDialog({
    label: c ? t('edit_service') : t('new_service'), ok: t('save'),
    body: html`<sav-input name="name" label="${t('svc_name')}" value="${c?.name || ''}" required maxlength="80"></sav-input>
      <sav-input name="description" label="${t('svc_description')}" value="${c?.description || ''}" maxlength="300"></sav-input>
      ${c ? '' : html`<sav-select name="type" label="${t('svc_type')}" value="confidential"><option value="confidential">${t('svc_confidential')}</option><option value="public">${t('svc_public')}</option></sav-select>`}
      <sav-textarea name="redirectUris" label="${t('svc_redirects')}" help="${t('svc_redirects_help')}" required rows="2" value="${(c?.redirectUris || []).join('\n')}"></sav-textarea>
      <sav-textarea name="logoutUris" label="${t('svc_logouts')}" rows="2" value="${(c?.logoutUris || []).join('\n')}"></sav-textarea>
      <sav-heading level="3" size="5">${t('svc_data')}</sav-heading><sav-grid min="15rem" gap="1rem">${SHARED.map((s) => html`<sav-select name="scope_${s}" label="${t('scope_' + s)}" value="${level(s)}"><option value="no">${t('scope_no')}</option><option value="optional">${t('scope_optional')}</option><option value="required">${t('scope_required')}</option></sav-select>`)}</sav-grid>
      <sav-input name="homepage" type="url" label="${t('svc_home')}" value="${c?.homepage || ''}" maxlength="500"></sav-input>
      <sav-input name="logo" type="url" label="${t('svc_logo')}" help="${t('svc_logo_help')}" value="${c?.logo || ''}" maxlength="500"></sav-input>
      <sav-input name="privacy" type="url" label="${t('svc_privacy')}" value="${c?.privacy || ''}" maxlength="500"></sav-input>
      <sav-input name="terms" type="url" label="${t('svc_terms')}" value="${c?.terms || ''}" maxlength="500"></sav-input>
      <sav-switch name="require2fa" ${c?.require2fa ? html`checked` : ''}>${t('svc_2fa')}</sav-switch>
      ${c ? '' : html`<sav-switch name="pairwise" checked>${t('svc_pairwise')}</sav-switch>`}
      ${c?.verified && !state.user.admin ? html`<sav-alert variant="neutral">${t('svc_recheck')}</sav-alert>` : ''}`,
  }, (d) => api('services.save', {
    ...(c ? { id: c.id } : { type: d.type, pairwise: d.pairwise, mine: !!mine }),
    name: d.name, description: d.description, homepage: d.homepage, logo: d.logo, privacy: d.privacy, terms: d.terms, require2fa: d.require2fa,
    redirectUris: lines(d.redirectUris), logoutUris: lines(d.logoutUris),
    required: SHARED.filter((s) => d['scope_' + s] === 'required'), optional: SHARED.filter((s) => d['scope_' + s] === 'optional'),
  }));
}

/** The state of a service in a few badges. */
const badges = (c) => html`${!c.enabled ? html`<sav-badge appearance="soft" variant="warning">${t('suspended')}</sav-badge>` : c.blocked ? '' : html`<sav-badge appearance="soft" variant="success">${t('svc_enabled')}</sav-badge>`}
  ${c.blocked ? html` <sav-badge appearance="solid" variant="danger">${t('svc_blocked')}</sav-badge>` : ''}${c.verified ? html` <sav-badge appearance="soft" variant="primary"><sav-icon slot="prefix" name="badge-check"></sav-icon>${t('verified_service')}</sav-badge>` : html` <sav-badge appearance="outline" variant="warning">${t('unverified')}</sav-badge>`}`;

/** Cards of services; `master` adds the owner and the review buttons. */
function serviceCards(el, clients, { master, again }) {
  render(el, html`${clients.map((c) => html`<sav-card data-client="${c.id}">
    <sav-list slot="header" appearance="plain" class="flat">${row({ prefix: logo(c, 'prefix'), title: html`${c.name} ${badges(c)}`,
      text: `${master ? (c.owner ? `${c.owner.name} · ${c.owner.email} · ` : `${t('svc_by_admins')} · `) : ''}${t('svc_users', { n: c.users })} · ${t('last_seen', { date: dateTime(c.lastUsedAt) })}` })}</sav-list>
    <div class="stack">${c.blocked && !master ? html`<sav-alert variant="danger">${t('svc_blocked_text')}</sav-alert>` : ''}${!c.verified && !master ? html`<sav-alert variant="warning">${t('svc_unverified_text')}</sav-alert>` : ''}
    ${copyField('client_id', c.clientId)}
    <div class="tags">${c.required.map((s) => html`<sav-tag variant="primary">${s}</sav-tag>`)}${c.optional.map((s) => html`<sav-tag>${s}</sav-tag>`)}${c.require2fa ? html`<sav-tag variant="success">2FA</sav-tag>` : ''}<sav-tag>${c.type}</sav-tag></div>
    ${master && c.redirectUris?.length ? html`<p class="muted small break">${c.redirectUris.join(' · ')}</p>` : ''}${c.apps?.length ? html`<p class="muted small">${t('svc_apps', { apps: c.apps.join(', ') })}</p>` : ''}</div>
    <div slot="footer" class="actions"><sav-button size="sm" appearance="ghost" variant="danger" data-delete>${t('svc_delete')}</sav-button>${c.type === 'confidential' ? html`<sav-button size="sm" appearance="outline" variant="neutral" data-secret>${t('svc_secret')}</sav-button>` : ''}
      ${master ? html`<sav-button size="sm" appearance="outline" variant="${c.blocked ? 'success' : 'danger'}" data-block>${c.blocked ? t('svc_unblock') : t('svc_block')}</sav-button>
        <sav-button size="sm" appearance="${c.verified ? 'outline' : 'solid'}" variant="${c.verified ? 'neutral' : 'success'}" data-verify>${c.verified ? t('svc_unverify') : t('svc_verify')}</sav-button>` : ''}
      <sav-button size="sm" appearance="outline" variant="${c.enabled ? 'warning' : 'success'}" data-status>${c.enabled ? t('svc_disable') : t('svc_enable')}</sav-button><sav-button size="sm" data-edit>${t('edit')}</sav-button></div></sav-card>`)}`);
  $$('[data-client]', el).forEach((box) => {
    const c = clients.find((x) => x.id === Number(box.dataset.client));
    const on = (sel, fn) => $(sel, box)?.addEventListener('click', (e) => act(e.currentTarget, async () => { await fn(); await again(); }));
    on('[data-edit]', async () => { await editService(c); toast(t('saved')); });
    on('[data-secret]', async () => { await confirmBox(t('svc_secret'), t('svc_secret_text'), t('continue')); const x = await withSudo(() => api('services.secret', { id: c.id })); await secretBox(c.clientId, x.secret); });
    on('[data-status]', async () => { if (c.enabled) await confirmBox(t('svc_disable'), t('svc_disable_text', { name: c.name }), t('svc_disable'), 'warning'); await withSudo(() => api('services.status', { id: c.id, active: !c.enabled })); });
    on('[data-delete]', () => sudoDialog({ label: t('svc_delete'), ok: t('svc_delete'), variant: 'danger', body: html`<p>${t('svc_delete_text', { name: c.name })}</p><sav-input name="confirm" label="${c.name}" required autocomplete="off"></sav-input>` }, (d) => api('services.delete', { id: c.id, confirm: d.confirm })));
    on('[data-verify]', async () => { await withSudo(() => api('admin.service.review', { id: c.id, verified: !c.verified })); toast(t('saved')); });
    on('[data-block]', async () => { if (!c.blocked) await confirmBox(t('svc_block'), t('svc_block_text', { name: c.name }), t('svc_block')); await withSudo(() => api('admin.service.review', { id: c.id, blocked: !c.blocked })); toast(t('saved')); });
  });
}

const newService = async (el, again, mine) => {
  const x = await editService(null, mine);
  if (x.secret) await secretBox(x.client.clientId, x.secret);
  await again();
};

/** /services: the services of this person. */
export async function myServicesView(el) {
  let r;
  try { r = await api('services.mine'); } catch (e) { if (e instanceof ApiError && e.code === 'mfa_required') return locked(el, t('nav_my_services'), t('dev_mfa')); throw e; }
  const full = r.max !== null && r.clients.length >= r.max;
  render(el, html`${head(t('nav_my_services'), t('dev_text'), full ? '' : html`<sav-button data-new><sav-icon slot="prefix" name="plus"></sav-icon>${t('new_service')}</sav-button>`)}
    ${full ? html`<sav-alert variant="neutral">${t('services_full', { max: r.max })}</sav-alert>` : ''}
    <div class="stack list"></div>
    ${card('', html`<p class="muted">${t('dev_docs')}</p>`, { foot: html`<sav-button appearance="outline" variant="neutral" href="/docs"><sav-icon slot="prefix" name="book-open"></sav-icon>Docs</sav-button>` })}`);
  const again = () => myServicesView(el);
  $('[data-new]', el)?.addEventListener('click', (e) => act(e.currentTarget, () => newService(el, again, true)));
  if (r.clients.length) serviceCards($('.list', el), r.clients, { master: false, again });
  else render($('.list', el), card('', html`<sav-empty-state icon="plug" heading="${t('dev_none')}" text="${t('dev_none_text')}"></sav-empty-state>`));
}

/** /admin: every service, the ones to check first. */
export async function servicesView(el) {
  let r;
  try { r = await api('admin.services'); } catch (e) { if (e instanceof ApiError && e.code === 'mfa_required') return locked(el); throw e; }
  render(el, html`${head(t('nav_admin'), t('admin_text'), html`<sav-button data-new><sav-icon slot="prefix" name="plus"></sav-icon>${t('new_service')}</sav-button>`)}
    <sav-grid min="7.6rem" gap="1.2rem" class="stats"><sav-stat label="${t('stat_check')}" value="${r.stats.toCheck}" icon="badge-alert"></sav-stat><sav-stat label="${t('stat_users')}" value="${r.stats.users}" icon="users"></sav-stat><sav-stat label="${t('stat_2fa')}" value="${r.stats.twoStep}" icon="shield-check"></sav-stat><sav-stat label="${t('stat_sessions')}" value="${r.stats.sessions}" icon="monitor"></sav-stat></sav-grid>
    <div class="stack list"></div>`);
  const again = () => servicesView(el);
  $('[data-new]', el).addEventListener('click', (e) => act(e.currentTarget, () => newService(el, again, false)));
  if (r.clients.length) serviceCards($('.list', el), r.clients, { master: true, again });
  else render($('.list', el), card('', html`<sav-empty-state icon="blocks" heading="${t('svc_none')}" text="${t('svc_none_text')}"></sav-empty-state>`));
}

/** A user in the admin list: name, address and date, then a label for each service they are connected to. */
const userRow = (u) => row({ attr: `data-id="${u.id}"`, prefix: html`<sav-avatar slot="prefix" label="${u.name}" size="sm"></sav-avatar>`,
  title: html`<span class="break">${u.name}</span><span class="user-meta break">${u.email} · ${date(u.createdAt)}</span>${u.services?.length ? html`<span class="tags user-services" role="group" aria-label="${t('user_services')}">${u.services.map((c) => html`<sav-tag size="sm">${c.name}</sav-tag>`)}</span>` : ''}`,
  end: html`${u.twoStep ? html`<sav-badge appearance="soft" variant="success">2FA</sav-badge>` : ''}<sav-badge appearance="soft" variant="${{ active: 'success', pending: 'neutral', disabled: 'danger' }[u.status]}">${t('st_' + u.status)}</sav-badge>
    ${u.status === 'pending' ? '' : html`<sav-button size="sm" appearance="ghost" variant="neutral" data-activity="${u.id}" aria-label="${t('nav_activity')}"><sav-icon slot="prefix" name="activity"></sav-icon>${t('nav_activity')}</sav-button>`}
    ${u.status === 'pending' || u.email === state.user.email ? '' : html`<sav-button size="sm" appearance="outline" variant="neutral" data-user="${u.id}">${u.status === 'active' ? t('svc_disable') : t('svc_enable')}</sav-button>`}` });

let usersCleanup; // tears down the previous visit's scroll watchers before the view is drawn again

export async function usersView(el) {
  usersCleanup?.();
  const opt = (v, k) => html`<option value="${v}">${t(k)}</option>`;
  // The services, to offer "connected to this service" as a filter. If they can't be read, the filter is left out.
  let services = [];
  try { services = (await api('admin.services')).clients || []; } catch (e) { if (e instanceof ApiError && e.code === 'mfa_required') return locked(el); }
  render(el, html`${head(t('nav_users'), '')}
    <div class="filters">
      <sav-input id="userSearch" type="search" clearable placeholder="${t('search')}" aria-label="${t('search')}"><sav-icon slot="prefix" name="search"></sav-icon></sav-input>
      <sav-select id="fStatus" label="${t('f_status')}" value="all" sheet-on-mobile>${opt('all', 'f_all')}${opt('active', 'st_active')}${opt('pending', 'st_pending')}${opt('disabled', 'st_disabled')}</sav-select>
      <sav-select id="f2fa" label="${t('f_2fa')}" value="all" sheet-on-mobile>${opt('all', 'f_all')}${opt('1', 'f_2fa_on')}${opt('0', 'f_2fa_off')}</sav-select>
      ${services.length ? html`<sav-select id="fService" label="${t('f_service')}" value="all" sheet-on-mobile>${opt('all', 'f_all')}${services.map((c) => html`<option value="${c.id}">${c.name}</option>`)}</sav-select>` : ''}
    </div>
    <div class="users-count" id="userCount" aria-live="polite"></div>
    ${card('', html`<sav-list id="userList"></sav-list><div id="usersEmpty" class="users-msg" hidden><sav-empty-state icon="users" heading="${t('users_none')}"></sav-empty-state></div><div class="users-foot"><sav-spinner id="userSpin" label="${t('loading')}" hidden></sav-spinner></div><div id="userEnd"></div>`, { attr: 'class="flush"' })}`);

  const listEl = $('#userList', el), emptyEl = $('#usersEmpty', el), spin = $('#userSpin', el), sentinel = $('#userEnd', el), countEl = $('#userCount', el);
  const seen = new Map();
  const f = { search: '', status: '', twoStep: '', service: '' };
  let cursor = 0, hasMore = true, loading = false, run = 0, searchTimer;

  // One page. On error, stop auto-loading (hasMore=false) so the scroll watchers never retry in a loop.
  async function load(reset) {
    if (reset) { run += 1; cursor = 0; hasMore = true; loading = false; seen.clear(); listEl.innerHTML = ''; emptyEl.hidden = true; }
    if (loading || !hasMore) return;
    loading = true;
    spin.hidden = false;
    const mine = run, from = cursor;
    let r;
    try {
      r = await api('admin.users', { search: f.search, status: f.status, twoStep: f.twoStep, service: f.service, cursor });
    } catch (e) {
      if (mine !== run) return; // superseded; the newer request owns the state
      loading = false;
      spin.hidden = true;
      hasMore = false; // do not keep retrying a failing request
      if (e instanceof ApiError && e.code === 'mfa_required') { usersCleanup?.(); return locked(el); }
      toast(e instanceof ApiError ? e.text : errorText('server'), 'danger');
      return;
    }
    if (mine !== run) return; // a newer filter replaced this request; its own call owns `loading`
    let added = 0;
    for (const u of r.users) { if (seen.has(u.id)) continue; seen.set(u.id, u); listEl.insertAdjacentHTML('beforeend', String(userRow(u))); added += 1; }
    const next = Number(r.nextCursor) || 0;
    // Keep paging only while the cursor strictly advances and new rows arrive; otherwise stop, so the same
    // page can never be fetched forever (which would spin requests endlessly).
    hasMore = !!r.hasMore && added > 0 && next > 0 && (from === 0 || next < from);
    cursor = hasMore ? next : cursor;
    loading = false;
    spin.hidden = true;
    if (r.total != null) countEl.textContent = t('users_count', { n: r.total }); // sent only on the first page of a filter set
    emptyEl.hidden = listEl.children.length > 0 || hasMore;
    if (hasMore) requestAnimationFrame(maybeLoad); // the page may still be short, or the sentinel still in view
  }

  // Load the next page when the end of the list is near the viewport. Funnels the observer and the scroll
  // listener through one guarded path, so neither can start overlapping requests.
  function maybeLoad() {
    if (loading || !hasMore) return;
    if (sentinel.getBoundingClientRect().top <= innerHeight + 300) load(false);
  }

  const searchEl = $('#userSearch', el);
  searchEl.addEventListener('input', () => { clearTimeout(searchTimer); const v = (searchEl.value || '').trim(); searchTimer = setTimeout(() => { f.search = v; load(true); }, 350); });
  $('#fStatus', el).addEventListener('change', (e) => { f.status = e.target.value || ''; load(true); });
  $('#f2fa', el).addEventListener('change', (e) => { f.twoStep = e.target.value || ''; load(true); });
  $('#fService', el)?.addEventListener('change', (e) => { f.service = e.target.value && e.target.value !== 'all' ? e.target.value : ''; load(true); });

  listEl.addEventListener('click', (e) => {
    const av = e.target.closest('[data-activity]');
    if (av) return act(av, async () => {
      const u = seen.get(Number(av.dataset.activity));
      const { events } = await api('admin.user.events', { id: u.id });
      try { await dialog({ label: t('user_activity', { name: u.name }), ok: t('close'), cancel: false, wide: true, body: eventTimeline(events) }); } catch (err) { /* closed with the X */ }
    });
    const st = e.target.closest('[data-user]');
    if (st) return act(st, async () => {
      const u = seen.get(Number(st.dataset.user)), off = u.status === 'active';
      if (off) await confirmBox(t('svc_disable'), t('user_disable_text', { name: u.name }), t('svc_disable'));
      await withSudo(() => api('admin.user.status', { id: u.id, active: !off }));
      u.status = off ? 'disabled' : 'active'; // update this row in place, without losing the scroll position
      const node = listEl.querySelector(`[data-id="${u.id}"]`);
      if (node) node.outerHTML = String(userRow(u));
    });
  });

  const io = new IntersectionObserver(() => maybeLoad(), { rootMargin: '300px' });
  io.observe(sentinel);
  const onScroll = () => maybeLoad();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  usersCleanup = () => { io.disconnect(); removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); clearTimeout(searchTimer); };

  await load(true);
}
