// SavAccount — shared helpers: safe HTML, API calls, state, dialogs.
import { t, errorText } from './i18n.js';

// ---------- HTML: every value is escaped unless it is itself the result of html``

class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const put = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : v === null || v === undefined || v === false || v === true ? '' : esc(v));
export const html = (parts, ...values) => new Safe(parts.reduce((out, p, i) => out + put(values[i - 1]) + p));
export const render = (el, content) => { el.innerHTML = put(content); return el; };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
/** Only https links of a service become links. */
export const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : '');

// ---------- state and API

export const state = { user: null, csrf: '', sudo: false, loaded: false };

export class ApiError extends Error {
  constructor(code, data, status) { super(code); this.code = code; this.data = data; this.status = status; }
  get text() { return errorText(this.code, this.data); }
}

export async function api(action, body) {
  let res, data;
  try {
    res = await fetch('/api/' + action, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(state.csrf ? { 'X-CSRF-Token': state.csrf } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    data = await res.json();
  } catch (e) { throw new ApiError('network', {}, 0); }
  if (!res.ok || data.ok === false) {
    if (data.error === 'unauthenticated' && state.user) { state.user = null; state.csrf = ''; }
    throw new ApiError(data.error || 'server', data, res.status);
  }
  if ('user' in data) setMe(data);
  return data;
}

/** Sends the profile picture as it is (not JSON). */
export async function apiUpload(action, blob) {
  let res, data;
  try {
    res = await fetch('/api/' + action, { method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { 'Content-Type': blob.type, 'X-CSRF-Token': state.csrf }, body: blob });
    data = await res.json();
  } catch (e) { throw new ApiError('network', {}, 0); }
  if (!res.ok || data.ok === false) throw new ApiError(data.error || 'server', data, res.status);
  if ('user' in data) setMe(data);
  return data;
}

/**
 * A picture chosen by the person, made smaller here (at most 1024 px, as JPEG) before it is sent: the server cuts it to a
 * square and saves it again. The browser turns it the way the camera held it.
 */
export async function shrinkPicture(file) {
  let img;
  try { img = await createImageBitmap(file); } catch (e) { throw new ApiError('picture_invalid', {}, 0); }
  const k = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new ApiError('picture_invalid', {}, 0);
  return blob;
}

export function setMe(d) {
  state.user = d.user;
  state.csrf = d.user ? d.csrf : '';
  state.sudo = !!d.sudo;
  state.loaded = true;
}

export const refreshMe = () => api('auth.me');
export const toast = (text, variant = 'success') => window.Sav.toast(text, { variant });

// ---------- forms

/** Runs fn(data) on submit: spinner on the button, error above the form. */
export function onSubmit(form, fn, button) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.dataset.busy) return;
    const fields = $$('[name]', form);
    const bad = fields.find((f) => f.checkValidity && !f.checkValidity());
    if (bad) { fields.forEach((f) => f.markTouched?.()); bad.reportValidity?.(); bad.focus?.(); return; }
    const data = {};
    for (const f of fields) data[f.getAttribute('name')] = /^SAV-(CHECKBOX|SWITCH)$/.test(f.tagName) ? f.checked : f.value;
    const btn = button || $('sav-button[type="submit"]', form);
    form.dataset.busy = '1';
    if (btn) btn.loading = true;
    showError(form, '');
    try { await fn(data); } catch (err) { if (!(err instanceof Cancelled)) showError(form, err instanceof ApiError ? err.text : String(console.error(err) || errorText('server'))); }
    delete form.dataset.busy;
    if (btn) btn.loading = false;
  });
  $$('sav-otp', form).forEach((o) => {
    // a complete code sends itself
    o.addEventListener('sav-complete', () => setTimeout(() => form.requestSubmit(), 0));
    // the code suggested by the keyboard of a phone arrives whole in the first box: the component spreads it, once it can get in
    o.shadowRoot.querySelectorAll('input').forEach((i) => i.removeAttribute('maxlength'));
  });
  // sav-input does not pass this one to its field
  $$('sav-input[autocapitalize]', form).forEach((i) => i.native?.setAttribute('autocapitalize', i.getAttribute('autocapitalize')));
  // "Next" on the keyboard of a phone goes to the next empty field, and sends the form when there is none
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.target.getAttribute('enterkeyhint') !== 'next') return;
    const after = $$('[name]', form), to = after.slice(after.indexOf(e.target) + 1).find((f) => f.offsetHeight && f.required && f.value === '');
    if (to) { e.preventDefault(); e.stopPropagation(); to.focus(); }
  }, true);
}

export function showError(form, text) {
  let box = $('.form-error', form);
  if (!text) { box?.remove(); return; }
  if (!box) {
    box = document.createElement('sav-alert');
    box.className = 'form-error';
    box.setAttribute('variant', 'danger');
    box.setAttribute('role', 'alert');
    form.prepend(box);
  }
  box.textContent = text;
  // a wrong code is written again from its first box
  $$('sav-otp', form).forEach((o) => { o.value = ''; o.focus(); });
  box.scrollIntoView({ block: 'nearest' });
}

/** Runs an action of a button, with errors as a toast. */
export async function act(btn, fn) {
  if (btn?.loading) return;
  if (btn) btn.loading = true;
  if (btn?.localName === 'sav-list-item') btn.setAttribute('aria-busy', 'true');
  try { await fn(); } catch (err) { if (!(err instanceof Cancelled)) toast(err instanceof ApiError ? err.text : String(console.error(err) || errorText('server')), 'danger'); }
  if (btn) btn.loading = false;
  btn?.removeAttribute('aria-busy');
}

// ---------- dialogs

export class Cancelled extends Error {}

/** Opens a dialog with a form; resolves with what `submit` returns, rejects with Cancelled when closed. */
export function dialog({ label, body, ok = t('continue'), variant = 'primary', cancel = true, wide = false, submit, setup }) {
  return new Promise((resolve, reject) => {
    const d = document.createElement('sav-dialog');
    d.setAttribute('label', label);
    d.setAttribute('sheet-on-mobile', '');
    if (wide) d.className = 'wide';
    render(d, html`<form class="stack">${body}</form>
      ${cancel ? html`<sav-button slot="footer" type="button" appearance="ghost" variant="neutral" data-cancel>${t('cancel')}</sav-button>` : ''}
      <sav-button slot="footer" type="button" variant="${variant}" data-ok>${ok}</sav-button>`);
    document.body.append(d);
    const form = $('form', d);
    let done = false;
    const close = (fn, v) => { if (done) return; done = true; fn(v); d.hide(); setTimeout(() => d.remove(), 600); };
    $('[data-cancel]', d)?.addEventListener('click', () => close(reject, new Cancelled()));
    $('[data-ok]', d).addEventListener('click', () => form.requestSubmit());
    d.addEventListener('sav-hide', (e) => { if (e.target === d) close(reject, new Cancelled()); });
    onSubmit(form, async (data) => { const r = submit ? await submit(data, d) : data; close(resolve, r ?? true); }, $('[data-ok]', d));
    setup?.(d);
    requestAnimationFrame(() => d.show());
  });
}

export const confirmBox = (label, text, ok, variant = 'danger') => dialog({ label, body: html`<p>${text}</p>`, ok, variant });

/** A sheet to read or to choose from: no buttons at its end, it closes with the X or a touch outside. */
export function sheet(label, body) {
  const d = document.createElement('sav-dialog');
  d.setAttribute('label', label);
  d.setAttribute('sheet-on-mobile', '');
  d.className = 'sheet';
  render(d, body);
  d.addEventListener('sav-after-hide', (e) => { if (e.target === d) d.remove(); });
  document.body.append(d);
  requestAnimationFrame(() => d.show());
  return d;
}

/** What can be done with a row, in a sheet: [[value, words, danger]…]. Resolves with the value chosen, rejects with Cancelled. */
export const choose = (label, actions) => new Promise((resolve, reject) => {
  const d = sheet(label, html`<sav-list class="rows">${actions.map(([value, title, danger]) => tap({ title, danger, attr: `data-do="${value}"` }))}</sav-list>`);
  $$('[data-do]', d).forEach((b) => b.addEventListener('click', () => { resolve(b.dataset.do); d.hide(); }));
  d.addEventListener('sav-hide', () => reject(new Cancelled()));
});

// ---------- passkeys (WebAuthn): the browser talks to the device, the server only sees signatures

export const passkeysSupported = () => !!(window.PublicKeyCredential && navigator.credentials);
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer;
const toB64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const withIds = (list = []) => list.map((c) => ({ ...c, id: fromB64u(c.id) }));

async function device(fn) {
  try { return await fn(); } catch (e) {
    throw new ApiError(e.name === 'NotAllowedError' || e.name === 'AbortError' ? 'passkey_cancelled' : e.name === 'InvalidStateError' ? 'passkey_exists' : 'passkey_failed', {}, 0);
  }
}

/** Creates a passkey on this device (or a phone, a security key) with the options of the server. */
export async function passkeyCreate(o) {
  const c = await device(() => navigator.credentials.create({ publicKey: { ...o, challenge: fromB64u(o.challenge), user: { ...o.user, id: fromB64u(o.user.id) }, excludeCredentials: withIds(o.excludeCredentials) } }));
  return { id: toB64u(c.rawId), clientDataJSON: toB64u(c.response.clientDataJSON), attestationObject: toB64u(c.response.attestationObject), transports: c.response.getTransports?.() || [] };
}

export async function passkeyGet(req) {
  const c = await device(() => navigator.credentials.get({ publicKey: { ...req, challenge: fromB64u(req.challenge), allowCredentials: withIds(req.allowCredentials) } }));
  return { id: toB64u(c.rawId), clientDataJSON: toB64u(c.response.clientDataJSON), authenticatorData: toB64u(c.response.authenticatorData), signature: toB64u(c.response.signature) };
}

/** The ways of the second step this browser can use. */
export const mfaMethods = (mfa) => mfa.methods.filter((m) => m !== 'passkey' || passkeysSupported());
/** The answer of the second step: the code typed, or the signature of a passkey. */
export const mfaAnswer = async (mfa, method, d) => ({ challenge: mfa.challenge, method, ...(method === 'passkey' ? { credential: await passkeyGet(mfa.passkey) } : { code: d.code }) });
export const mfaOk = (method) => (method === 'passkey' ? t('passkey_use') : t('confirm'));

/** The second step: methods of the account, with the code by email and the recovery codes. */
export function mfaBody(mfa, method) {
  const other = mfaMethods(mfa).filter((m) => m !== method);
  return html`<p>${t('mfa_' + method, { email: mfa.sentTo })}</p>
    ${method === 'passkey' ? '' : method === 'recovery'
      ? html`<sav-input name="code" label="${t('recovery_code')}" required autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" maxlength="20"></sav-input>`
      : html`<sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp>`}
    <div class="links">${method === 'email' ? link(t('resend'), 'data-resend') : ''}
      ${other.map((m) => html`<sav-button type="button" appearance="link" size="sm" data-method="${m}">${t('use_' + m)}</sav-button>`)}</div>`;
}

export function wireMfa(root, mfa, redraw) {
  $$('[data-method]', root).forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.method === 'email') { try { await api('auth.resend', { challenge: mfa.challenge }); } catch (e) { if (e.code !== 'too_soon') return toast(e.text, 'danger'); } }
    redraw(b.dataset.method);
  }));
  $('[data-resend]', root)?.addEventListener('click', (e) => resend(e.currentTarget, mfa.challenge));
}

export async function resend(btn, challenge) {
  try { await api('auth.resend', { challenge }); toast(t('resent')); } catch (e) { toast(e.text, 'danger'); }
  btn.disabled = true;
  setTimeout(() => { btn.disabled = false; }, 60000);
}

/** Password (and second step) again, then the action is repeated. */
export async function withSudo(fn) {
  try { return await fn(); } catch (e) { if (e.code !== 'sudo_required') throw e; }
  await sudo();
  return fn();
}

/** A dialog whose submit needs the password confirmed: it is asked on top, then the same form is sent. */
export const sudoDialog = (opt, action) => dialog({ ...opt, submit: (d) => withSudo(() => action(d)) });

export async function sudo() {
  const r = await dialog({
    label: t('sudo_title'), ok: t('confirm'),
    body: html`<p class="muted">${t('sudo_text')}</p><sav-input name="password" type="password" password-toggle label="${t('password')}" required autocomplete="current-password"></sav-input>`,
    submit: (d) => api('auth.sudo', { password: d.password }),
    setup: (d) => setTimeout(() => $('sav-input', d)?.focus(), 250),
  });
  if (r.mfa) await mfaDialog(r.mfa);
  state.sudo = true;
}

async function mfaDialog(mfa) {
  let method = mfaMethods(mfa)[0];
  for (;;) {
    let next = null;
    try {
      return await dialog({
        label: t('mfa_title'), ok: mfaOk(method), body: mfaBody(mfa, method),
        submit: async (d) => api('auth.mfa', await mfaAnswer(mfa, method, d)),
        setup: (d) => wireMfa(d, mfa, (m) => { next = m; d.hide(); }),
      });
    } catch (e) { if (!next) throw e; method = next; }
  }
}

/** A link that does something on the page: a button with the look of a link. */
export const link = (text, attr) => html`<sav-button type="button" appearance="link" size="sm" ${new Safe(attr)}>${text}</sav-button>`;
/** Rows of sav-list with an icon, a title, a description and what goes at the end. */
export const row = ({ icon, prefix, title, text = '', end = '', attr = '' }) => html`<sav-list-item ${new Safe(attr)} description="${text}">${prefix || html`<sav-icon slot="prefix" name="${icon}"></sav-icon>`}${title}${end ? html`<div slot="suffix" class="end">${end}</div>` : ''}</sav-list-item>`;

// ---------- phones: groups of rows, like the settings of the phone

const tile = (icon) => html`<span slot="prefix" class="tile"><sav-icon name="${icon}"></sav-icon></span>`;
/** A row to touch (`attr` or `href` says what it does; `still`: only to read), with its value at the end. */
export const tap = ({ icon, prefix, title, text = '', value = '', attr = '', href = '', danger, still }) => html`<sav-list-item ${still ? '' : href ? html`href="${href}"` : html`button`} ${danger ? html`class="danger"` : ''} ${new Safe(attr)} description="${text}">${prefix || (icon ? tile(icon) : '')}${title}${value ? html`<span slot="suffix" class="value">${value}</span>` : ''}</sav-list-item>`;
/** Rows with their title above and, under them, what they mean. */
export const group = (title, rows, note = '') => html`<section class="group">${title ? html`<h2>${title}</h2>` : ''}<sav-list class="rows">${rows}</sav-list>${note ? html`<p class="note">${note}</p>` : ''}</section>`;

// ---------- dates

export const lang = () => document.documentElement.lang;
export const date = (iso) => (iso ? new Date(iso).toLocaleDateString(lang(), { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
export const dateTime = (iso) => (iso ? new Date(iso).toLocaleString(lang(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/** Saves a text as a file, made in the browser: nothing is sent anywhere. */
export function saveFile(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
