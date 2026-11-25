// SavAccount — the account: profile, addresses, security, services, activity.
import { t, has } from './i18n.js';
import { html, render, $, $$, api, state, toast, onSubmit, act, dialog, confirmBox, withSudo, sudoDialog, resend, date, dateTime, refreshMe, safeUrl, esc, saveFile } from './core.js';
import { qrSvg } from './qr.js';
import { logo } from './oauth.js';

const head = (title, text, extra = '') => html`<header class="page-head"><div><h1>${title}</h1>${text ? html`<p class="muted">${text}</p>` : ''}</div>${extra}</header>`;
export { head };

export async function profileView(el, { go }) {
  const u = state.user;
  render(el, html`${head(t('hello', { name: u.firstName }), t('profile_text'))}
    <section class="panel layered"><form class="stack">
      <div class="two"><sav-input name="firstName" label="${t('first_name')}" value="${u.firstName}" required maxlength="60" autocomplete="given-name"></sav-input>
        <sav-input name="lastName" label="${t('last_name')}" value="${u.lastName}" required maxlength="60" autocomplete="family-name"></sav-input></div>
      <div class="two"><sav-input name="nickname" label="${t('nickname')}" value="${u.nickname}" maxlength="40" autocomplete="nickname"></sav-input>
        <sav-input name="birthdate" type="date" label="${t('birthdate')}" value="${u.birthdate || ''}" autocomplete="bday" min="1900-01-01"></sav-input></div>
      <sav-select name="locale" label="${t('language')}" value="${u.locale}"><option value="it">Italiano</option><option value="en">English</option></sav-select>
      <div class="actions"><span class="muted small">${t('member_since', { date: date(u.createdAt) })}</span><sav-button type="submit" icon="save">${t('save')}</sav-button></div></form></section>
    <section class="panel layered"><h2>${t('data_title')}</h2><p class="muted">${t('data_text')}</p>
      <div class="actions start"><sav-button appearance="outline" variant="neutral" data-export><sav-icon slot="prefix" name="download"></sav-icon>${t('export')}</sav-button>
      <sav-button appearance="outline" variant="danger" data-delete><sav-icon slot="prefix" name="trash"></sav-icon>${t('delete')}</sav-button></div></section>`);
  onSubmit($('form', el), async (d) => { await api('profile.save', d); window.dispatchEvent(new CustomEvent('sva-lang', { detail: d.locale })); toast(t('saved')); });
  $('[data-export]', el).addEventListener('click', (e) => act(e.currentTarget, async () => {
    const r = await withSudo(() => api('account.export', {}));
    saveFile('savaccount.json', JSON.stringify(r.data, null, 2), 'application/json');
  }));
  $('[data-delete]', el).addEventListener('click', (e) => act(e.currentTarget, async () => {
    await sudoDialog({
      label: t('delete_title'), ok: t('delete'), variant: 'danger',
      body: html`<p>${t('delete_text')}</p><sav-input name="password" type="password" password-toggle label="${t('password')}" required autocomplete="current-password"></sav-input>`,
    }, (d) => api('account.delete', { password: d.password }));
    state.user = null; state.csrf = '';
    toast(t('deleted')); go('/');
  }));
}

export async function emailsView(el) {
  const { emails, max } = await api('emails.list');
  render(el, html`${head(t('nav_emails'), t('emails_text'), emails.length < max ? html`<sav-button data-add><sav-icon slot="prefix" name="plus"></sav-icon>${t('add_email')}</sav-button>` : '')}
    <section class="panel layered"><ul class="rows">${emails.map((e) => html`<li>
      <sav-icon name="${e.verified ? 'mail' : 'clock'}"></sav-icon><div class="grow"><b class="break">${e.email}</b>
        <div class="tags">${e.primary ? html`<sav-badge>${t('primary')}</sav-badge>` : ''}<sav-badge appearance="soft" variant="${e.verified ? 'success' : 'warning'}">${e.verified ? t('verified') : t('unverified')}</sav-badge></div></div>
      <div class="row-actions">${!e.verified ? html`<sav-button size="sm" appearance="soft" data-verify="${e.email}">${t('verify')}</sav-button>` : ''}
        ${e.verified && !e.primary ? html`<sav-button size="sm" appearance="outline" variant="neutral" data-primary="${e.id}">${t('make_primary')}</sav-button>` : ''}
        ${!e.primary ? html`<sav-button size="sm" square appearance="ghost" variant="danger" label="${t('remove')}: ${e.email}" data-remove="${e.id}" data-email="${e.email}"><sav-icon name="trash"></sav-icon></sav-button>` : ''}</div></li>`)}</ul></section>`);
  const add = async (email) => {
    const r = await withSudo(() => api('emails.add', { email }));
    await dialog({
      label: t('verify_title'), ok: t('confirm'),
      body: html`<p class="muted">${t('verify_text', { email })}</p><sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp><div class="links"><button type="button" class="link" data-resend>${t('resend')}</button></div>`,
      submit: (d) => api('emails.verify', { challenge: r.challenge, code: d.code }),
      setup: (d) => $('[data-resend]', d).addEventListener('click', (e) => resend(e.currentTarget, r.challenge)),
    });
    toast(t('email_added'));
  };
  $('[data-add]', el)?.addEventListener('click', (e) => act(e.currentTarget, async () => {
    const d = await dialog({ label: t('add_email'), ok: t('send_code'), body: html`<sav-input name="email" type="email" label="${t('email')}" required maxlength="190" autocomplete="email"></sav-input>` });
    try { await add(d.email); } finally { await emailsView(el); }
  }));
  $$('[data-verify]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => { await add(b.dataset.verify); await emailsView(el); })));
  $$('[data-primary]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => { await withSudo(() => api('emails.primary', { id: Number(b.dataset.primary) })); await refreshMe(); await emailsView(el); toast(t('saved')); })));
  $$('[data-remove]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => {
    await confirmBox(t('remove'), t('remove_email_text', { email: b.dataset.email }), t('remove'));
    await withSudo(() => api('emails.remove', { id: Number(b.dataset.remove) }));
    await emailsView(el); toast(t('email_removed'));
  })));
}

async function showRecovery(codes) {
  if (!codes) return;
  try {
    await dialog({
      label: t('recovery_title'), ok: t('recovery_saved'), cancel: false,
      body: html`<sav-alert variant="warning">${t('recovery_once')}</sav-alert><ul class="codes">${codes.map((c) => html`<li><code>${c}</code></li>`)}</ul>
        <div class="actions start"><sav-copy-button value="${codes.join('\n')}" copy-label="${t('copy')}" success-label="${t('copied')}">${t('copy')}</sav-copy-button>
          <sav-button type="button" size="sm" appearance="outline" variant="neutral" data-txt><sav-icon slot="prefix" name="download"></sav-icon>${t('download_txt')}</sav-button></div>`,
      setup: (d) => $('[data-txt]', d).addEventListener('click', () => {
        const text = [t('recovery_file', { email: state.user.email, date: date(new Date().toISOString()) }), t('recovery_file_note'), '', ...codes, ''].join('\r\n');
        saveFile(t('recovery_filename'), text, 'text/plain;charset=utf-8');
      }),
    });
  } catch (e) { /* closed with the X */ }
}

export async function securityView(el) {
  const u = state.user;
  const { sessions } = await api('sessions.list');
  const way = (key, on, icon) => html`<li><sav-icon name="${icon}"></sav-icon><div class="grow"><b>${t(key)}</b><p class="muted small">${t(key + '_text')}</p></div>
    <sav-badge appearance="soft" variant="${on ? 'success' : 'neutral'}">${on ? t('on') : t('off')}</sav-badge>
    <sav-button size="sm" appearance="${on ? 'outline' : 'solid'}" variant="${on ? 'neutral' : 'primary'}" data-${key}>${on ? t('turn_off') : t('turn_on')}</sav-button></li>`;
  render(el, html`${head(t('nav_security'), '')}
    <section class="panel layered"><ul class="rows"><li><sav-icon name="lock-keyhole"></sav-icon><div class="grow"><b>${t('sec_password')}</b><p class="muted small">${t('sec_password_text', { date: date(u.passwordChangedAt) })}</p></div>
      <sav-button size="sm" appearance="outline" variant="neutral" data-password>${t('change')}</sav-button></li></ul></section>
    <section class="panel layered"><h2>${t('sec_2fa')}</h2><p class="muted">${t('sec_2fa_text')}</p><ul class="rows">${way('totp', u.totp, 'smartphone')}${way('email2fa', u.email2fa, 'mail')}
      ${u.totp || u.email2fa ? html`<li><sav-icon name="key-round"></sav-icon><div class="grow"><b>${t('recovery')}</b><p class="muted small">${t('recovery_text', { n: u.recoveryCodes })}</p></div><sav-button size="sm" appearance="outline" variant="neutral" data-recovery>${t('regenerate')}</sav-button></li>` : ''}</ul></section>
    <section class="panel layered"><div class="between"><h2>${t('sec_sessions')}</h2>${sessions.length > 1 ? html`<sav-button size="sm" appearance="outline" variant="danger" data-others>${t('end_others')}</sav-button>` : ''}</div>
      <ul class="rows">${sessions.map((s) => html`<li><sav-icon name="${/iPhone|Android/.test(s.device) ? 'smartphone' : 'monitor'}"></sav-icon><div class="grow"><b>${s.device}</b>${s.current ? html` <sav-badge appearance="soft" variant="success">${t('this_device')}</sav-badge>` : ''}
        <p class="muted small">${s.ip} · ${t('last_seen', { date: dateTime(s.lastSeenAt) })}</p></div>${s.current ? '' : html`<sav-button size="sm" appearance="outline" variant="neutral" data-end="${s.id}">${t('end')}</sav-button>`}</li>`)}</ul></section>`);

  const again = async () => { await refreshMe(); await securityView(el); };
  const on = (sel, fn) => $(sel, el)?.addEventListener('click', (e) => act(e.currentTarget, fn));

  on('[data-password]', async () => {
    await sudoDialog({
      label: t('sec_password'), ok: t('save'),
      body: html`<sav-input name="password" type="password" password-toggle label="${t('new_password')}" help="${t('password_help')}" required maxlength="128" autocomplete="new-password"></sav-input>
        <sav-input name="repeat" type="password" password-toggle label="${t('repeat_password')}" required maxlength="128" autocomplete="new-password"></sav-input>`,
      setup: (d) => { const a = $('[name="password"]', d), b = $('[name="repeat"]', d); [a, b].forEach((i) => i.addEventListener('input', () => b.setCustomValidity(b.value && a.value !== b.value ? t('password_mismatch') : ''))); },
    }, (d) => api('password.change', { password: d.password }));
    toast(t('password_changed')); await again();
  });

  on('[data-totp]', async () => {
    if (u.totp) {
      await confirmBox(t('totp'), t('twofa_off_text'), t('turn_off'));
      await withSudo(() => api('2fa.totp.disable', {}));
      toast(t('done_off')); return again();
    }
    const r = await withSudo(() => api('2fa.totp.start', {}));
    const out = await dialog({
      label: t('totp_title'), ok: t('turn_on'),
      body: html`<p class="muted">${t('totp_scan')}</p><div class="qr"></div>
        <div class="key"><span class="muted small">${t('totp_key')}</span><code>${r.secret.match(/.{1,4}/g).join(' ')}</code><sav-copy-button value="${r.secret}" size="sm" copy-label="${t('copy')}" success-label="${t('copied')}"></sav-copy-button></div>
        <sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp>`,
      submit: (d) => api('2fa.totp.enable', { code: d.code }),
      setup: (d) => { $('.qr', d).innerHTML = qrSvg(r.uri, esc(t('qr_label'))); },
    });
    toast(t('done_on')); await showRecovery(out.recoveryCodes); await again();
  });

  on('[data-email2fa]', async () => {
    if (u.email2fa) {
      await confirmBox(t('email2fa'), t('twofa_off_text'), t('turn_off'));
      await withSudo(() => api('2fa.email.disable', {}));
      toast(t('done_off')); return again();
    }
    const r = await withSudo(() => api('2fa.email.start', {}));
    const out = await dialog({
      label: t('email2fa'), ok: t('turn_on'),
      body: html`<p class="muted">${t('mfa_email', { email: r.sentTo })}</p><sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp><div class="links"><button type="button" class="link" data-resend>${t('resend')}</button></div>`,
      submit: (d) => api('2fa.email.enable', { challenge: r.challenge, code: d.code }),
      setup: (d) => $('[data-resend]', d).addEventListener('click', (e) => resend(e.currentTarget, r.challenge)),
    });
    toast(t('done_on')); await showRecovery(out.recoveryCodes); await again();
  });

  on('[data-recovery]', async () => { const r = await withSudo(() => api('2fa.recovery', {})); await showRecovery(r.recoveryCodes); await again(); });
  on('[data-others]', async () => { await api('sessions.revokeOthers', {}); toast(t('ended')); await again(); });
  $$('[data-end]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => { await api('sessions.revoke', { id: Number(b.dataset.end) }); toast(t('ended')); await again(); })));
}

export async function appsView(el) {
  const { apps, emails } = await api('apps.list');
  render(el, html`${head(t('nav_apps'), t('apps_text'))}${apps.length ? apps.map((a) => html`<section class="panel layered app" data-app="${a.id}">
    <div class="app-head">${logo(a.client)}<div class="grow"><h2>${a.client.name}${a.client.active ? '' : html` <sav-badge variant="warning" appearance="soft">${t('suspended')}</sav-badge>`}</h2><p class="muted small">${t('connected_on', { date: date(a.createdAt) })} · ${t('last_seen', { date: dateTime(a.lastUsedAt) })}</p></div>
      ${safeUrl(a.client.homepage) ? html`<sav-button size="sm" appearance="ghost" variant="neutral" href="${a.client.homepage}" target="_blank" rel="noopener noreferrer"><sav-icon slot="prefix" name="external-link"></sav-icon>${t('visit')}</sav-button>` : ''}</div>
    <h3>${t('shares')}</h3><ul class="scopes">${a.scopes.filter((s) => !a.optional.includes(s)).map((s) => html`<li><sav-icon name="check"></sav-icon><span>${t('scope_' + s)} <small>${t('always')}</small></span></li>`)}</ul>
    ${a.optional.length ? html`<div class="stack tight">${a.optional.map((s) => html`<sav-switch data-scope="${s}" ${a.scopes.includes(s) ? html`checked` : ''}>${t('scope_' + s)}</sav-switch>`)}</div>` : ''}
    ${a.scopes.includes('email') || a.optional.includes('email') ? html`<sav-select data-email label="${t('email_shared')}" value="${a.emailId}">${emails.map((e) => html`<option value="${e.id}">${e.email}</option>`)}</sav-select>` : ''}
    <div class="actions"><sav-button size="sm" appearance="outline" variant="danger" data-revoke data-name="${a.client.name}">${t('disconnect')}</sav-button><sav-button size="sm" data-save>${t('save')}</sav-button></div></section>`)
    : html`<section class="panel layered"><sav-empty-state icon="blocks" heading="${t('apps_none')}" text="${t('apps_none_text')}"></sav-empty-state></section>`}`);
  $$('[data-app]', el).forEach((box) => {
    const id = Number(box.dataset.app), app = apps.find((a) => a.id === id);
    $('[data-save]', box).addEventListener('click', (e) => act(e.currentTarget, async () => {
      await api('apps.update', { id, scopes: $$('[data-scope]', box).filter((s) => s.checked).map((s) => s.dataset.scope), emailId: Number($('[data-email]', box)?.value || app.emailId) });
      toast(t('saved'));
    }));
    $('[data-revoke]', box).addEventListener('click', (e) => { const b = e.currentTarget; act(b, async () => {
      await confirmBox(t('disconnect'), t('disconnect_text', { name: b.dataset.name }), t('disconnect'));
      await api('apps.revoke', { id }); toast(t('disconnected')); await appsView(el);
    }); });
  });
}

const EV_ICON = { login: 'log-in', register: 'user-plus', login_failed: 'triangle-alert', app_token_reuse: 'triangle-alert', password_changed: 'lock-keyhole', password_reset: 'lock-keyhole', totp_on: 'shield-check', totp_off: 'shield-off', email2fa_on: 'shield-check', email2fa_off: 'shield-off', recovery_new: 'key-round', recovery_used: 'key-round', email_added: 'mail', email_removed: 'mail', email_primary: 'mail', app_connected: 'blocks', app_updated: 'blocks', app_revoked: 'blocks', session_revoked: 'log-out', export: 'download', profile: 'user-round' };

export async function activityView(el) {
  const { events } = await api('events.list');
  render(el, html`${head(t('nav_activity'), t('activity_text'))}<section class="panel layered">${events.length ? html`<ul class="rows">${events.map((e) => html`<li><sav-icon name="${EV_ICON[e.kind] || 'server'}"></sav-icon>
    <div class="grow"><b>${has('ev_' + e.kind) ? t('ev_' + e.kind) : e.kind}</b>${e.detail ? html` · ${e.detail}` : ''}<p class="muted small">${dateTime(e.at)} · ${e.device} · ${e.ip}</p></div></li>`)}</ul>` : html`<sav-empty-state icon="activity" heading="${t('activity_none')}"></sav-empty-state>`}</section>`);
}
