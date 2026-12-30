// SavAccount — the account: profile, addresses, security, services, activity.
import { t, has } from './i18n.js';
import { html, render, $, $$, api, apiUpload, shrinkPicture, state, toast, onSubmit, act, dialog, confirmBox, withSudo, sudoDialog, resend, date, dateTime, refreshMe, safeUrl, esc, saveFile, link, row, tap, group, choose, Cancelled, passkeysSupported, passkeyCreate } from './core.js';
import { qrSvg } from './qr.js';
import { logo } from './oauth.js';
import { phone, touch, ownApp } from './phone.js';

/** Title of a page, with its action. On a phone the title is in the bar. */
const head = (title, text, extra = '') => (phone.matches ? html`${text ? html`<p class="note">${text}</p>` : ''}${extra ? html`<div class="page-head">${extra}</div>` : ''}` : html`<div class="page-head"><sav-heading level="1" size="2" marker ${text ? html`subtitle="${text}"` : ''}>${title}</sav-heading>${extra}</div>`);
/** The title over the rows of a tablet: a phone has it in the bar. */
const title = (text) => html`<sav-heading level="1" size="2" marker class="big-only">${text}</sav-heading>`;
/** A section: a card with its title. */
const card = (title, body, { text = '', foot = '', extra = '', attr = '' } = {}) => html`<sav-card ${html([attr])}>${title ? html`<div slot="header" class="card-head"><sav-heading level="2" size="4" ${text ? html`subtitle="${text}"` : ''}>${title}</sav-heading>${extra}</div>` : ''}${body}${foot ? html`<div slot="footer" class="actions">${foot}</div>` : ''}</sav-card>`;
const when = (iso) => (iso ? html`<sav-relative-time datetime="${iso}"></sav-relative-time>` : '—');
export { head, card, when };

/** The photo of the phone, without the page asking where it is. */
const askPicture = () => new Promise((resolve, reject) => {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
  const end = (fn, v) => { i.remove(); fn(v); };
  i.addEventListener('change', () => (i.files[0] ? end(resolve, i.files[0]) : end(reject, new Cancelled())));
  i.addEventListener('cancel', () => end(reject, new Cancelled()));
  document.body.append(i);
  i.click();
});

/** On phones and tablets: the person, then a row for each thing to read or change. */
function profileRows(el, u, saveProfile) {
  const name = `${u.firstName} ${u.lastName}`;
  render(el, html`${title(t('nav_profile'))}<div class="me tall"><sav-avatar size="xl" button data-picture variant="primary" shape="tilt" label="${t('picture')}" initials="${(u.firstName[0] + u.lastName[0]).toUpperCase()}" image="${u.picture || ''}"></sav-avatar>
      <div><strong>${name}</strong><span class="muted break">${u.email}</span></div><sav-button size="sm" appearance="link" data-picture>${u.picture ? t('picture_change') : t('picture_add')}</sav-button></div>
    ${group(t('your_details'), html`${tap({ title: t('full_name'), value: name, attr: 'data-name' })}${tap({ title: t('display_name'), value: u.nickname || t('add'), attr: 'data-nickname' })}
      ${tap({ title: t('scope_birthdate'), value: u.birthdate ? date(u.birthdate + 'T12:00:00Z') : t('add'), attr: 'data-birthdate' })}${tap({ title: t('language'), value: u.locale === 'en' ? 'English' : 'Italiano', attr: 'data-locale' })}`, t('profile_text'))}
    ${group(t('data_title'), html`${tap({ icon: 'download', title: t('export'), attr: 'data-export' })}${tap({ icon: 'trash', title: t('delete'), danger: true, attr: 'data-delete' })}`, t('member_since', { date: date(u.createdAt) }))}`);
  const edit = (key, body) => $(`[data-${key}]`, el).addEventListener('click', (e) => act(e.currentTarget, () => dialog({ label: t({ name: 'full_name', nickname: 'display_name', birthdate: 'scope_birthdate' }[key]), ok: t('save'), body, submit: saveProfile })));
  edit('name', html`<sav-input name="firstName" label="${t('first_name')}" value="${u.firstName}" required maxlength="60" autocomplete="given-name" autocapitalize="words" enterkeyhint="next"></sav-input>
    <sav-input name="lastName" label="${t('last_name')}" value="${u.lastName}" required maxlength="60" autocomplete="family-name" autocapitalize="words" enterkeyhint="done"></sav-input>`);
  edit('nickname', html`<sav-input name="nickname" label="${t('nickname')}" value="${u.nickname}" maxlength="40" autocomplete="nickname" enterkeyhint="done"></sav-input>`);
  edit('birthdate', html`<sav-date-picker name="birthdate" label="${t('birthdate')}" value="${u.birthdate || ''}" min="1900-01-01" max="${new Date().toISOString().slice(0, 10)}" format="long" clearable sheet-on-mobile></sav-date-picker>`);
  $('[data-locale]', el).addEventListener('click', (e) => act(e.currentTarget, async () => saveProfile({ locale: await choose(t('language'), [['it', 'Italiano'], ['en', 'English']]) })));
}

export async function profileView(el, { go }) {
  const u = state.user, small = touch.matches;
  const saveProfile = async (d) => {
    const locale = String(d.locale || u.locale).slice(0, 2);
    await api('profile.save', { firstName: u.firstName, lastName: u.lastName, nickname: u.nickname, birthdate: u.birthdate || '', ...d, locale });
    if (small) await profileView(el, { go });
    window.dispatchEvent(new CustomEvent('sva-lang', { detail: locale }));
    toast(t('saved'));
  };
  if (small) profileRows(el, u, saveProfile);
  else render(el, html`${head(t('hello', { name: u.firstName }), t('profile_text'))}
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
  if (!small) {
    $('[name="locale"]', el).removeAttribute('searchable');
    onSubmit($('form', el), saveProfile);
  }
  // the header shows the same picture
  const shown = () => { $('[data-me]')?.setAttribute('image', state.user.picture || ''); return profileView(el, { go }); };
  const removePicture = async () => {
    await confirmBox(t('picture'), t('picture_remove_text'), t('remove'));
    await api('profile.picture.delete', {});
    toast(t('picture_removed')); await shown();
  };
  $$('[data-picture]', el).forEach((b) => b.addEventListener('click', (e) => act(e.currentTarget, async () => {
    if (small) {
      if (u.picture && await choose(t('picture'), [['change', t('picture_change')], ['remove', t('remove'), true]]) === 'remove') return removePicture();
      await apiUpload('profile.picture', await shrinkPicture(await askPicture()));
    } else await dialog({
      label: t('picture'), ok: t('save'),
      body: html`<p class="muted">${t('picture_text')}</p><sav-dropzone name="file" accept="image/jpeg,image/png,image/webp" max-size="5242880" label="${t('picture_drop')}" required></sav-dropzone>`,
      submit: async (d, dlg) => apiUpload('profile.picture', await shrinkPicture($('sav-dropzone', dlg).files[0])),
    });
    toast(t('picture_saved')); await shown();
  })));
  $('[data-picture-remove]', el)?.addEventListener('click', (e) => act(e.currentTarget, removePicture));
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
  if (touch.matches) render(el, html`${title(t('nav_emails'))}${group('', html`${emails.map((e) => tap({ icon: e.verified ? 'mail' : 'clock', title: html`<span class="break">${e.email}</span>`, text: [e.primary && t('primary'), e.verified ? t('verified') : t('unverified')].filter(Boolean).join(' · '), still: e.primary && e.verified, attr: `data-email-row="${Number(e.id)}"` }))}
    ${emails.length < max ? tap({ icon: 'plus', title: t('add_email'), attr: 'data-add' }) : ''}`, t('emails_text'))}`);
  else render(el, html`${head(t('nav_emails'), t('emails_text'), emails.length < max ? html`<sav-button data-add><sav-icon slot="prefix" name="plus"></sav-icon>${t('add_email')}</sav-button>` : '')}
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
  const verify = async (email) => { await add(email); await emailsView(el); };
  const primary = async (id) => { await withSudo(() => api('emails.primary', { id })); await refreshMe(); await emailsView(el); toast(t('saved')); };
  const remove = async (id, email) => {
    await confirmBox(t('remove'), t('remove_email_text', { email }), t('remove'));
    await withSudo(() => api('emails.remove', { id }));
    await emailsView(el); toast(t('email_removed'));
  };
  $$('[data-verify]', el).forEach((b) => b.addEventListener('click', () => act(b, () => verify(b.dataset.verify))));
  $$('[data-primary]', el).forEach((b) => b.addEventListener('click', () => act(b, () => primary(Number(b.dataset.primary)))));
  $$('[data-remove]', el).forEach((b) => b.addEventListener('click', () => act(b, () => remove(Number(b.dataset.remove), b.dataset.email))));
  $$('[data-email-row][button]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => {
    const e = emails.find((x) => x.id === Number(b.dataset.emailRow));
    const what = await choose(e.email, [!e.verified && ['verify', t('verify')], e.verified && !e.primary && ['primary', t('make_primary')], !e.primary && ['remove', t('remove'), true]].filter(Boolean));
    await (what === 'verify' ? verify(e.email) : what === 'primary' ? primary(e.id) : remove(e.id, e.email));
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

const deviceIcon = (s) => (/iPhone|Android/.test(s.device) ? 'smartphone' : 'monitor');

/** On phones and tablets: every way of signing in and every device is a row, which opens what can be done with it. */
function securityRows(el, u, { sessions, passkeys, max, can }) {
  const way = (key, on, icon) => tap({ icon, title: t(key), text: t(key + '_text'), value: on ? t('on') : t('off'), attr: `data-${key}` });
  render(el, html`${title(t('nav_security'))}${group(t('sec_access'), html`${tap({ icon: 'lock-keyhole', title: t('sec_password'), text: t('sec_password_text', { date: date(u.passwordChangedAt) }), attr: 'data-password' })}
      ${tap({ icon: 'qr-code', title: t('qr_sec'), href: '/qr' })}`, t('qr_sec_text'))}
    ${group(t('sec_2fa'), html`${way('totp', u.totp, 'smartphone')}${way('email2fa', u.email2fa, 'mail')}
      ${u.totp || u.email2fa || u.passkeys ? tap({ icon: 'key-round', title: t('recovery'), text: t('recovery_text', { n: u.recoveryCodes }), attr: 'data-recovery' }) : ''}`, t('sec_2fa_text'))}
    ${can || passkeys.length ? group(t('passkeys'), html`${passkeys.map((k) => tap({ icon: 'fingerprint-pattern', title: html`<span class="break">${k.name}</span>`, text: `${k.synced ? `${t('passkey_synced')} · ` : ''}${t('passkey_meta', { date: date(k.createdAt), used: k.lastUsedAt ? dateTime(k.lastUsedAt) : t('never') })}`, attr: `data-pk="${Number(k.id)}"` }))}
      ${can && passkeys.length < max ? tap({ icon: 'plus', title: t('passkey_add'), attr: 'data-pk-add' }) : ''}`, passkeys.length >= max ? t('passkeys_full', { n: max }) : can ? t('passkeys_text') : t(ownApp ? 'passkeys_app' : 'passkeys_unsupported')) : group(t('passkeys'), '', t(ownApp ? 'passkeys_app' : 'passkeys_unsupported'))}
    ${group(t('sec_sessions'), html`${sessions.map((s) => tap({ icon: deviceIcon(s), title: s.device, text: `${s.current ? `${t('this_device')} · ` : ''}${s.ip} · ${t('last_seen', { date: dateTime(s.lastSeenAt) })}`, still: s.current, attr: s.current ? '' : `data-end="${Number(s.id)}"` }))}
      ${sessions.length > 1 ? tap({ icon: 'log-out', title: t('end_others'), danger: true, attr: 'data-others' }) : ''}`)}`);
}

export async function securityView(el) {
  const u = state.user, small = touch.matches;
  const [{ sessions }, { passkeys, max }] = await Promise.all([api('sessions.list'), api('2fa.passkeys')]);
  const can = passkeysSupported();
  const way = (key, on, icon) => row({ icon, title: t(key), text: t(key + '_text'), end: html`<sav-badge appearance="soft" variant="${on ? 'success' : 'neutral'}">${on ? t('on') : t('off')}</sav-badge>
    <sav-button size="sm" appearance="${on ? 'outline' : 'solid'}" variant="${on ? 'neutral' : 'primary'}" data-${key}>${on ? t('turn_off') : t('turn_on')}</sav-button>` });
  if (small) securityRows(el, u, { sessions, passkeys, max, can });
  else render(el, html`${head(t('nav_security'), t('security_text'))}
    ${card('', html`<sav-list>${row({ icon: 'lock-keyhole', title: t('sec_password'), text: t('sec_password_text', { date: date(u.passwordChangedAt) }), end: html`<sav-button size="sm" appearance="outline" variant="neutral" data-password>${t('change')}</sav-button>` })}
      ${row({ icon: 'qr-code', title: t('qr_sec'), text: t('qr_sec_text'), end: html`<sav-button size="sm" appearance="outline" variant="neutral" href="/qr">${t('qr_sec_button')}</sav-button>` })}</sav-list>`, { attr: 'class="flush"' })}
    ${card(t('sec_2fa'), html`<sav-list>${way('totp', u.totp, 'smartphone')}${way('email2fa', u.email2fa, 'mail')}
      ${u.totp || u.email2fa || u.passkeys ? row({ icon: 'key-round', title: t('recovery'), text: t('recovery_text', { n: u.recoveryCodes }), end: html`<sav-button size="sm" appearance="outline" variant="neutral" data-recovery>${t('regenerate')}</sav-button>` }) : ''}</sav-list>`, { text: t('sec_2fa_text'), attr: 'class="flush"' })}
    ${card(t('passkeys'), html`${can ? '' : html`<sav-alert variant="info">${t(ownApp ? 'passkeys_app' : 'passkeys_unsupported')}</sav-alert>`}${passkeys.length >= max ? html`<sav-alert variant="info">${t('passkeys_full', { n: max })}</sav-alert>` : ''}
      ${passkeys.length ? html`<sav-list>${passkeys.map((k) => row({ icon: 'fingerprint-pattern', title: html`<span class="break">${k.name}</span> ${k.synced ? html`<sav-badge appearance="soft">${t('passkey_synced')}</sav-badge>` : ''}`,
        text: t('passkey_meta', { date: date(k.createdAt), used: k.lastUsedAt ? dateTime(k.lastUsedAt) : t('never') }),
        end: html`<sav-button size="sm" appearance="outline" variant="neutral" data-pk-rename="${k.id}">${t('rename')}</sav-button><sav-button size="sm" appearance="outline" variant="danger" data-pk-drop="${k.id}">${t('remove')}</sav-button>` }))}</sav-list>`
      : html`<sav-empty-state icon="fingerprint-pattern" size="sm" heading="${t('passkeys_none')}" text="${t('passkeys_none_text')}"></sav-empty-state>`}`,
    { text: t('passkeys_text'), attr: 'class="flush"', extra: can && passkeys.length < max ? html`<sav-button size="sm" data-pk-add><sav-icon slot="prefix" name="plus"></sav-icon>${t('passkey_add')}</sav-button>` : '' })}
    ${card(t('sec_sessions'), html`<sav-list>${sessions.map((s) => row({ icon: deviceIcon(s), title: html`${s.device} ${s.current ? html`<sav-badge appearance="soft" variant="success">${t('this_device')}</sav-badge>` : ''}`,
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
  const rename = async (k) => {
    await dialog({ label: t('rename'), ok: t('save'), body: html`<sav-input name="name" label="${t('passkey_name')}" value="${k.name}" required maxlength="60"></sav-input>`, submit: (d) => api('2fa.passkey.rename', { id: k.id, name: d.name }) });
    toast(t('passkey_renamed')); await again();
  };
  const drop = async (k) => {
    await confirmBox(t('passkeys'), t('passkey_remove_text', { name: k.name }), t('remove'));
    await withSudo(() => api('2fa.passkey.delete', { id: k.id }));
    toast(t('passkey_removed')); await again();
  };
  const passkey = (id) => passkeys.find((x) => x.id === Number(id));
  $$('[data-pk-rename]', el).forEach((b) => b.addEventListener('click', () => act(b, () => rename(passkey(b.dataset.pkRename)))));
  $$('[data-pk-drop]', el).forEach((b) => b.addEventListener('click', () => act(b, () => drop(passkey(b.dataset.pkDrop)))));
  $$('[data-pk]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => { const k = passkey(b.dataset.pk); await (await choose(k.name, [['rename', t('rename')], ['drop', t('remove'), true]]) === 'drop' ? drop : rename)(k); })));
  // a whole row is touched by mistake more easily than a button: there these ask first
  const sure = (...args) => (small ? confirmBox(...args) : null);
  on('[data-recovery]', async () => { await sure(t('recovery'), t('recovery_new_text'), t('regenerate'), 'primary'); const r = await withSudo(() => api('2fa.recovery', {})); await showRecovery(r.recoveryCodes); await again(); });
  on('[data-others]', async () => { await sure(t('end_others'), t('end_others_text'), t('end')); await api('sessions.revokeOthers', {}); toast(t('ended')); await again(); });
  $$('[data-end]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => { const s = sessions.find((x) => x.id === Number(b.dataset.end)); await sure(t('end'), t('end_text', { device: s.device }), t('end')); await api('sessions.revoke', { id: s.id }); toast(t('ended')); await again(); })));
}

/** The apps that share a service, by name: what is given or taken away is for all of them. */
const sharedBy = (c) => (c.apps || []).join(', ');
/** A service as this person knows it: when several apps of a site share it, those apps and not the one it is named after. */
const known = (c) => (c.site ? { ...c, name: t('apps_of', { host: c.site }), homepage: `https://${c.site}/` } : c);
const face = (c) => (c.site ? { icon: 'blocks' } : { prefix: logo(c, 'prefix') });

/** On phones and tablets: the services in a list; what each one gets opens in a sheet. */
function appRows(el, apps, emails, { save, revoke }) {
  render(el, html`${title(t('nav_apps'))}${apps.length ? group('', apps.map((a) => tap({ ...face(a.client), title: a.client.name, text: [sharedBy(a.client), !a.client.active && t('suspended'), !a.client.verified && t('unverified'), a.lastUsedAt ? t('last_seen', { date: dateTime(a.lastUsedAt) }) : t('connected_on', { date: date(a.createdAt) })].filter(Boolean).join(' · '), attr: `data-app="${Number(a.id)}"` })), t('apps_text'))
    : html`<sav-empty-state icon="blocks" heading="${t('apps_none')}" text="${t('apps_none_text')}"></sav-empty-state>`}`);
  $$('[data-app]', el).forEach((b) => b.addEventListener('click', () => act(b, async () => {
    const a = apps.find((x) => x.id === Number(b.dataset.app)), mail = a.scopes.includes('email') || a.optional.includes('email'), some = a.optional.length || mail;
    let gone = false;
    try {
      await dialog({
        label: a.client.name, ok: some ? t('save') : t('close'), cancel: !!some,
        body: html`${a.client.verified ? '' : html`<sav-alert variant="warning" heading="${t('unverified')}">${t('unverified_consent', { name: a.client.name })}</sav-alert>`}
          ${sharedBy(a.client) ? html`<p class="muted">${t('apps_shared', { apps: sharedBy(a.client) })}</p>` : ''}
          ${group(t('shares'), html`${a.scopes.filter((s) => !a.optional.includes(s)).map((s) => tap({ still: true, icon: 'check', title: t('scope_' + s) }))}`, t('connected_on', { date: date(a.createdAt) }))}
          ${a.optional.length ? html`<section class="group"><h2>${t('consent_optional')}</h2><div class="rows">${a.optional.map((s) => html`<sav-switch class="pick" data-scope="${s}" ${a.scopes.includes(s) ? html`checked` : ''}>${t('scope_' + s)}</sav-switch>`)}</div></section>` : ''}
          ${mail ? html`<sav-select data-email label="${t('email_shared')}" value="${a.emailId}" sheet-on-mobile>${emails.map((e) => html`<option value="${e.id}">${e.email}</option>`)}</sav-select>` : ''}
          <sav-list class="rows">${safeUrl(a.client.homepage) ? html`<sav-list-item href="${a.client.homepage}" data-visit><span slot="prefix" class="tile"><sav-icon name="external-link"></sav-icon></span>${t('visit')}</sav-list-item>` : ''}${tap({ icon: 'log-out', title: t('disconnect'), danger: true, attr: 'data-revoke' })}</sav-list>`,
        submit: (d, box) => (some ? save(a, box) : true),
        setup: (d) => {
          $('[data-revoke]', d).addEventListener('click', () => { gone = true; d.hide(); });
          $('[data-visit]', d)?.addEventListener('click', (e) => { e.preventDefault(); window.open(a.client.homepage, '_blank', 'noopener,noreferrer'); });
        },
      });
    } catch (e) { if (!gone) throw e; return revoke(a.id, a.client.name); }
    if (some) { toast(t('saved')); await appsView(el); }
  })));
}

export async function appsView(el) {
  const { apps: list, emails } = await api('apps.list'), apps = list.map((a) => ({ ...a, client: known(a.client) }));
  const save = (a, box) => api('apps.update', { id: a.id, scopes: $$('[data-scope]', box).filter((s) => s.checked).map((s) => s.dataset.scope), emailId: Number($('[data-email]', box)?.value || a.emailId) });
  const revoke = async (id, name) => {
    await confirmBox(t('disconnect'), t('disconnect_text', { name }), t('disconnect'));
    await api('apps.revoke', { id }); toast(t('disconnected')); await appsView(el);
  };
  if (touch.matches) return appRows(el, apps, emails, { save, revoke });
  render(el, html`${head(t('nav_apps'), t('apps_text'))}${apps.length ? html`<sav-grid min="22rem" gap="1.6rem" align="start">${apps.map((a) => html`<sav-card data-app="${a.id}">
    <sav-list slot="header" appearance="plain" class="flat">${row({ ...face(a.client), title: html`${a.client.name} ${a.client.active ? '' : html`<sav-badge variant="warning" appearance="soft">${t('suspended')}</sav-badge>`}${a.client.verified ? '' : html` <sav-badge variant="warning" appearance="outline">${t('unverified')}</sav-badge>`}`, text: `${t('connected_on', { date: date(a.createdAt) })} · ${t('last_seen', { date: dateTime(a.lastUsedAt) })}` })}</sav-list>
    <div class="stack">${sharedBy(a.client) ? html`<p class="muted small">${t('apps_shared', { apps: sharedBy(a.client) })}</p>` : ''}<div><sav-label appearance="soft">${t('shares')}</sav-label><sav-list appearance="plain" class="points">${a.scopes.filter((s) => !a.optional.includes(s)).map((s) => row({ icon: 'check', title: t('scope_' + s), text: t('always') }))}</sav-list></div>
    ${a.optional.length ? html`<div class="stack tight">${a.optional.map((s) => html`<sav-switch data-scope="${s}" ${a.scopes.includes(s) ? html`checked` : ''}>${t('scope_' + s)}</sav-switch>`)}</div>` : ''}
    ${a.scopes.includes('email') || a.optional.includes('email') ? html`<sav-select data-email label="${t('email_shared')}" value="${a.emailId}" sheet-on-mobile>${emails.map((e) => html`<option value="${e.id}">${e.email}</option>`)}</sav-select>` : ''}</div>
    <div slot="footer" class="actions">${safeUrl(a.client.homepage) ? html`<sav-button size="sm" appearance="ghost" variant="neutral" href="${a.client.homepage}" target="_blank" rel="noopener noreferrer"><sav-icon slot="prefix" name="external-link"></sav-icon>${t('visit')}</sav-button>` : ''}<sav-button size="sm" appearance="outline" variant="danger" data-revoke>${t('disconnect')}</sav-button><sav-button size="sm" data-save>${t('save')}</sav-button></div></sav-card>`)}</sav-grid>`
    : card('', html`<sav-empty-state icon="blocks" heading="${t('apps_none')}" text="${t('apps_none_text')}"></sav-empty-state>`)}`);
  $$('[data-app]', el).forEach((box) => {
    const id = Number(box.dataset.app), app = apps.find((a) => a.id === id);
    $('[data-save]', box).addEventListener('click', (e) => act(e.currentTarget, async () => {
      await save(app, box);
      toast(t('saved'));
    }));
    $('[data-revoke]', box).addEventListener('click', (e) => act(e.currentTarget, () => revoke(id, app.client.name)));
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
  if (touch.matches) render(el, html`${title(t('nav_activity'))}<section class="group"><div class="rows log">${eventTimeline(events)}</div><p class="note">${t('activity_text')}</p></section>`);
  else render(el, html`${head(t('nav_activity'), t('activity_text'))}${card('', eventTimeline(events))}`);
}
