// SavAccount — the account: profile, addresses, security, services, activity.
import { t, has } from './i18n.js';
import { html, render, $, $$, api, apiUpload, shrinkPicture, state, toast, onSubmit, act, dialog, confirmBox, withSudo, sudoDialog, resend, date, dateTime, refreshMe, safeUrl, esc, saveFile, link, row, passkeysSupported, passkeyCreate } from './core.js';
import { qrSvg } from './qr.js';
import { logo } from './oauth.js';

/** Title of a page, with its action. */
const head = (title, text, extra = '') => html`<div class="page-head"><sav-heading level="1" size="2" marker ${text ? html`subtitle="${text}"` : ''}>${title}</sav-heading>${extra}</div>`;
/** A section: a card with its title. */
const card = (title, body, { text = '', foot = '', extra = '', attr = '' } = {}) => html`<sav-card ${html([attr])}>${title ? html`<div slot="header" class="card-head"><sav-heading level="2" size="4" ${text ? html`subtitle="${text}"` : ''}>${title}</sav-heading>${extra}</div>` : ''}${body}${foot ? html`<div slot="footer" class="actions">${foot}</div>` : ''}</sav-card>`;
const when = (iso) => (iso ? html`<sav-relative-time datetime="${iso}"></sav-relative-time>` : '—');
export { head, card, when };

export async function profileView(el, { go }) {
  const u = state.user;
  render(el, html`${head(t('hello', { name: u.firstName }), t('profile_text'))}
    ${card(t('picture'), html`<div class="picture-row"><sav-avatar size="xl" variant="primary" shape="tilt" label="${u.firstName} ${u.lastName}" image="${u.picture || ''}"></sav-avatar>
      <div class="actions start"><sav-button size="sm" data-picture><sav-icon slot="prefix" name="upload"></sav-icon>${u.picture ? t('picture_change') : t('picture_add')}</sav-button>
      ${u.picture ? html`<sav-button size="sm" appearance="outline" variant="danger" data-picture-remove><sav-icon slot="prefix" name="trash"></sav-icon>${t('remove')}</sav-button>` : ''}</div></div>`, { text: t('picture_text') })}
    <form>${card('', html`<div class="stack">
      <sav-grid min="13rem" gap="1.1rem"><sav-input name="firstName" label="${t('first_name')}" value="${u.firstName}" required maxlength="60" autocomplete="given-name"></sav-input>
        <sav-input name="lastName" label="${t('last_name')}" value="${u.lastName}" required maxlength="60" autocomplete="family-name"></sav-input>
        <sav-input name="nickname" label="${t('nickname')}" value="${u.nickname}" maxlength="40" autocomplete="nickname"></sav-input>
        <sav-date-picker name="birthdate" label="${t('birthdate')}" value="${u.birthdate || ''}" min="1900-01-01" max="${new Date().toISOString().slice(0, 10)}" format="long" clearable sheet-on-mobile></sav-date-picker>
        <sav-language-choice name="locale" label="${t('language')}" include="it-IT,en-GB" native-names no-code sheet-on-mobile value="${u.locale === 'en' ? 'en-GB' : 'it-IT'}"></sav-language-choice></sav-grid></div>`,
    { foot: html`<span class="muted small">${t('member_since', { date: date(u.createdAt) })}</span><sav-button type="submit"><sav-icon slot="prefix" name="save"></sav-icon>${t('save')}</sav-button>` })}</form>
    ${card(t('data_title'), html`<p class="muted">${t('data_text')}</p>`, { foot: html`<sav-button appearance="outline" variant="danger" data-delete><sav-icon slot="prefix" name="trash"></sav-icon>${t('delete')}</sav-button><sav-button appearance="outline" variant="neutral" data-export><sav-icon slot="prefix" name="download"></sav-icon>${t('export')}</sav-button>` })}`);
  $('[name="locale"]', el).removeAttribute('searchable');
  onSubmit($('form', el), async (d) => { const locale = String(d.locale).slice(0, 2); await api('profile.save', { ...d, locale }); window.dispatchEvent(new CustomEvent('sva-lang', { detail: locale })); toast(t('saved')); });
  // the header shows the same picture
  const shown = () => { $('#account sav-avatar')?.setAttribute('image', state.user.picture || ''); return profileView(el, { go }); };
  $('[data-picture]', el).addEventListener('click', (e) => act(e.currentTarget, async () => {
    await dialog({
      label: t('picture'), ok: t('save'),
      body: html`<p class="muted">${t('picture_text')}</p><sav-dropzone name="file" accept="image/jpeg,image/png,image/webp" max-size="5242880" label="${t('picture_drop')}" required></sav-dropzone>`,
      submit: async (d, dlg) => apiUpload('profile.picture', await shrinkPicture($('sav-dropzone', dlg).files[0])),
    });
    toast(t('picture_saved')); await shown();
  }));
  $('[data-picture-remove]', el)?.addEventListener('click', (e) => act(e.currentTarget, async () => {
    await confirmBox(t('picture'), t('picture_remove_text'), t('remove'));
    await api('profile.picture.delete', {});
    toast(t('picture_removed')); await shown();
  }));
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
    ${card('', html`<sav-list>${emails.map((e) => row({ icon: e.verified ? 'mail' : 'clock', title: html`<span class="break">${e.email}</span> <span class="tags">${e.primary ? html`<sav-badge>${t('primary')}</sav-badge>` : ''}<sav-badge appearance="soft" variant="${e.verified ? 'success' : 'warning'}">${e.verified ? t('verified') : t('unverified')}</sav-badge></span>`,
      end: html`${!e.verified ? html`<sav-button size="sm" appearance="soft" data-verify="${e.email}">${t('verify')}</sav-button>` : ''}
        ${e.verified && !e.primary ? html`<sav-button size="sm" appearance="outline" variant="neutral" data-primary="${e.id}">${t('make_primary')}</sav-button>` : ''}
        ${!e.primary ? html`<sav-button size="sm" square appearance="ghost" variant="danger" label="${t('remove')}: ${e.email}" data-remove="${e.id}" data-email="${e.email}"><sav-icon name="trash"></sav-icon></sav-button>` : ''}` }))}</sav-list>`, { attr: 'class="flush"' })}`);
  const add = async (email) => {
    const r = await withSudo(() => api('emails.add', { email }));
    await dialog({
      label: t('verify_title'), ok: t('confirm'),
      body: html`<p class="muted">${t('verify_text', { email })}</p><sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp><div class="links">${link(t('resend'), 'data-resend')}</div>`,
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
      body: html`<sav-alert variant="warning">${t('recovery_once')}</sav-alert><sav-grid class="codes" columns="2" gap=".5rem" keep>${codes.map((c) => html`<sav-code>${c}</sav-code>`)}</sav-grid>
        <div class="actions start"><sav-copy-button value="${codes.join('\n')}" copy-label="${t('copy')}" success-label="${t('copied')}">${t('copy')}</sav-copy-button>
          <sav-button type="button" size="sm" appearance="outline" variant="neutral" data-txt><sav-icon slot="prefix" name="download"></sav-icon>${t('download_txt')}</sav-button></div>`,
      setup: (d) => $('[data-txt]', d).addEventListener('click', () => {
        const text = [t('recovery_file', { email: state.user.email, date: date(new Date().toISOString()) }), t('recovery_file_note'), '', ...codes, ''].join('\r\n');
        saveFile(t('recovery_filename'), text, 'text/plain;charset=utf-8');
      }),
    });
  } catch (e) { /* closed with the X */ }
}

/** A name for a new passkey: the kind of device, which the person can change. */
function deviceName() {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
}

export async function securityView(el) {
  const u = state.user;
  const [{ sessions }, { passkeys, max }] = await Promise.all([api('sessions.list'), api('2fa.passkeys')]);
  const can = passkeysSupported();
  const way = (key, on, icon) => row({ icon, title: t(key), text: t(key + '_text'), end: html`<sav-badge appearance="soft" variant="${on ? 'success' : 'neutral'}">${on ? t('on') : t('off')}</sav-badge>
    <sav-button size="sm" appearance="${on ? 'outline' : 'solid'}" variant="${on ? 'neutral' : 'primary'}" data-${key}>${on ? t('turn_off') : t('turn_on')}</sav-button>` });
  render(el, html`${head(t('nav_security'), t('security_text'))}
    ${card('', html`<sav-list>${row({ icon: 'lock-keyhole', title: t('sec_password'), text: t('sec_password_text', { date: date(u.passwordChangedAt) }), end: html`<sav-button size="sm" appearance="outline" variant="neutral" data-password>${t('change')}</sav-button>` })}
      ${row({ icon: 'qr-code', title: t('qr_sec'), text: t('qr_sec_text'), end: html`<sav-button size="sm" appearance="outline" variant="neutral" href="/qr">${t('qr_sec_button')}</sav-button>` })}</sav-list>`, { attr: 'class="flush"' })}
    ${card(t('sec_2fa'), html`<sav-list>${way('totp', u.totp, 'smartphone')}${way('email2fa', u.email2fa, 'mail')}
      ${u.totp || u.email2fa || u.passkeys ? row({ icon: 'key-round', title: t('recovery'), text: t('recovery_text', { n: u.recoveryCodes }), end: html`<sav-button size="sm" appearance="outline" variant="neutral" data-recovery>${t('regenerate')}</sav-button>` }) : ''}</sav-list>`, { text: t('sec_2fa_text'), attr: 'class="flush"' })}
    ${card(t('passkeys'), html`${can ? '' : html`<sav-alert variant="info">${t('passkeys_unsupported')}</sav-alert>`}${passkeys.length >= max ? html`<sav-alert variant="info">${t('passkeys_full', { n: max })}</sav-alert>` : ''}
      ${passkeys.length ? html`<sav-list>${passkeys.map((k) => row({ icon: 'fingerprint-pattern', title: html`<span class="break">${k.name}</span> ${k.synced ? html`<sav-badge appearance="soft">${t('passkey_synced')}</sav-badge>` : ''}`,
        text: t('passkey_meta', { date: date(k.createdAt), used: k.lastUsedAt ? dateTime(k.lastUsedAt) : t('never') }),
        end: html`<sav-button size="sm" appearance="outline" variant="neutral" data-pk-rename="${k.id}">${t('rename')}</sav-button><sav-button size="sm" appearance="outline" variant="danger" data-pk-drop="${k.id}">${t('remove')}</sav-button>` }))}</sav-list>`
      : html`<sav-empty-state icon="fingerprint-pattern" size="sm" heading="${t('passkeys_none')}" text="${t('passkeys_none_text')}"></sav-empty-state>`}`,
    { text: t('passkeys_text'), attr: 'class="flush"', extra: can && passkeys.length < max ? html`<sav-button size="sm" data-pk-add><sav-icon slot="prefix" name="plus"></sav-icon>${t('passkey_add')}</sav-button>` : '' })}
    ${card(t('sec_sessions'), html`<sav-list>${sessions.map((s) => row({ icon: /iPhone|Android/.test(s.device) ? 'smartphone' : 'monitor', title: html`${s.device} ${s.current ? html`<sav-badge appearance="soft" variant="success">${t('this_device')}</sav-badge>` : ''}`,
      text: `${s.ip} · ${t('last_seen', { date: dateTime(s.lastSeenAt) })}`, end: s.current ? '' : html`<sav-button size="sm" appearance="outline" variant="neutral" data-end="${s.id}">${t('end')}</sav-button>` }))}</sav-list>`,
    { attr: 'class="flush"', extra: sessions.length > 1 ? html`<sav-button size="sm" appearance="outline" variant="danger" data-others>${t('end_others')}</sav-button>` : '' })}`);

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
        <sav-input readonly label="${t('totp_key')}" value="${r.secret.match(/.{1,4}/g).join(' ')}" class="mono" data-key><sav-copy-button slot="suffix" appearance="ghost" value="${r.secret}" size="sm" copy-label="${t('copy')}" success-label="${t('copied')}"></sav-copy-button></sav-input>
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
      body: html`<p class="muted">${t('mfa_email', { email: r.sentTo })}</p><sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp><div class="links">${link(t('resend'), 'data-resend')}</div>`,
      submit: (d) => api('2fa.email.enable', { challenge: r.challenge, code: d.code }),
      setup: (d) => $('[data-resend]', d).addEventListener('click', (e) => resend(e.currentTarget, r.challenge)),
    });
    toast(t('done_on')); await showRecovery(out.recoveryCodes); await again();
  });

  on('[data-pk-add]', async () => {
    const r = await withSudo(() => api('2fa.passkey.start', {}));
    // the device is asked inside the click on the button of the dialog: browsers allow it only after a gesture
    const out = await dialog({
      label: t('passkey_add'), ok: t('continue'),
      body: html`<p class="muted">${t('passkey_add_text')}</p><sav-input name="name" label="${t('passkey_name')}" value="${deviceName()}" required maxlength="60"></sav-input>`,
      submit: async (d) => api('2fa.passkey.add', { challenge: r.challenge, name: d.name, credential: await passkeyCreate(r.options) }),
    });
    toast(t('passkey_added')); await showRecovery(out.recoveryCodes); await again();
  });
  $$('[data-pk-rename]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => {
    const k = passkeys.find((x) => x.id === Number(b.dataset.pkRename));
    await dialog({ label: t('rename'), ok: t('save'), body: html`<sav-input name="name" label="${t('passkey_name')}" value="${k.name}" required maxlength="60"></sav-input>`, submit: (d) => api('2fa.passkey.rename', { id: k.id, name: d.name }) });
    toast(t('passkey_renamed')); await again();
  })));
  $$('[data-pk-drop]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => {
    const k = passkeys.find((x) => x.id === Number(b.dataset.pkDrop));
    await confirmBox(t('passkeys'), t('passkey_remove_text', { name: k.name }), t('remove'));
    await withSudo(() => api('2fa.passkey.delete', { id: k.id }));
    toast(t('passkey_removed')); await again();
  })));
  on('[data-recovery]', async () => { const r = await withSudo(() => api('2fa.recovery', {})); await showRecovery(r.recoveryCodes); await again(); });
  on('[data-others]', async () => { await api('sessions.revokeOthers', {}); toast(t('ended')); await again(); });
  $$('[data-end]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => { await api('sessions.revoke', { id: Number(b.dataset.end) }); toast(t('ended')); await again(); })));
}

export async function appsView(el) {
  const { apps, emails } = await api('apps.list');
  render(el, html`${head(t('nav_apps'), t('apps_text'))}${apps.length ? html`<sav-grid min="22rem" gap="1.6rem" align="start">${apps.map((a) => html`<sav-card data-app="${a.id}">
    <sav-list slot="header" appearance="plain" class="flat">${row({ prefix: logo(a.client, 'prefix'), title: html`${a.client.name} ${a.client.active ? '' : html`<sav-badge variant="warning" appearance="soft">${t('suspended')}</sav-badge>`}${a.client.verified ? '' : html` <sav-badge variant="warning" appearance="outline">${t('unverified')}</sav-badge>`}`, text: `${t('connected_on', { date: date(a.createdAt) })} · ${t('last_seen', { date: dateTime(a.lastUsedAt) })}` })}</sav-list>
    <div class="stack"><div><sav-label appearance="soft">${t('shares')}</sav-label><sav-list appearance="plain" class="points">${a.scopes.filter((s) => !a.optional.includes(s)).map((s) => row({ icon: 'check', title: t('scope_' + s), text: t('always') }))}</sav-list></div>
    ${a.optional.length ? html`<div class="stack tight">${a.optional.map((s) => html`<sav-switch data-scope="${s}" ${a.scopes.includes(s) ? html`checked` : ''}>${t('scope_' + s)}</sav-switch>`)}</div>` : ''}
    ${a.scopes.includes('email') || a.optional.includes('email') ? html`<sav-select data-email label="${t('email_shared')}" value="${a.emailId}" sheet-on-mobile>${emails.map((e) => html`<option value="${e.id}">${e.email}</option>`)}</sav-select>` : ''}</div>
    <div slot="footer" class="actions">${safeUrl(a.client.homepage) ? html`<sav-button size="sm" appearance="ghost" variant="neutral" href="${a.client.homepage}" target="_blank" rel="noopener noreferrer"><sav-icon slot="prefix" name="external-link"></sav-icon>${t('visit')}</sav-button>` : ''}<sav-button size="sm" appearance="outline" variant="danger" data-revoke data-name="${a.client.name}">${t('disconnect')}</sav-button><sav-button size="sm" data-save>${t('save')}</sav-button></div></sav-card>`)}</sav-grid>`
    : card('', html`<sav-empty-state icon="blocks" heading="${t('apps_none')}" text="${t('apps_none_text')}"></sav-empty-state>`)}`);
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

const EV_ICON = { login: 'log-in', register: 'user-plus', login_failed: 'triangle-alert', app_token_reuse: 'triangle-alert', password_changed: 'lock-keyhole', password_reset: 'lock-keyhole', totp_on: 'shield-check', totp_off: 'shield-off', passkey_on: 'fingerprint-pattern', passkey_off: 'shield-off', picture: 'user-round', picture_removed: 'user-round', email2fa_on: 'shield-check', email2fa_off: 'shield-off', recovery_new: 'key-round', recovery_used: 'key-round', email_added: 'mail', email_removed: 'mail', email_primary: 'mail', app_connected: 'blocks', app_updated: 'blocks', app_revoked: 'blocks', session_revoked: 'log-out', export: 'download', profile: 'user-round', admin_user_viewed: 'eye', qr_approved: 'qr-code' };
const evTone = (k) => (/failed|reuse|_off|removed|recovery_used/.test(k) ? 'warning' : /login|register|_on|connected/.test(k) ? 'success' : 'primary');
/** A security log drawn as a timeline; reused by the account's own activity and by the administrators' per-user view. */
export const eventTimeline = (events) => (events.length
  ? html`<sav-timeline label="${t('nav_activity')}">${events.map((e) => html`<sav-timeline-item time="${dateTime(e.at)}" datetime="${e.at}" heading="${has('ev_' + e.kind) ? t('ev_' + e.kind) : e.kind}" icon="${EV_ICON[e.kind] || 'server'}" variant="${evTone(e.kind)}">${e.detail ? `${e.detail} · ` : ''}${e.device} · ${e.ip}</sav-timeline-item>`)}</sav-timeline>`
  : html`<sav-empty-state icon="activity" heading="${t('activity_none')}"></sav-empty-state>`);

export async function activityView(el) {
  const { events } = await api('events.list');
  render(el, html`${head(t('nav_activity'), t('activity_text'))}${card('', eventTimeline(events))}`);
}
