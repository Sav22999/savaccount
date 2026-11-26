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
  // a complete code sends itself
  $$('sav-otp', form).forEach((o) => o.addEventListener('sav-complete', () => setTimeout(() => form.requestSubmit(), 0)));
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
  $$('sav-otp', form).forEach((o) => { o.value = ''; });
}

/** Runs an action of a button, with errors as a toast. */
export async function act(btn, fn) {
  if (btn?.loading) return;
  if (btn) btn.loading = true;
  try { await fn(); } catch (err) { if (!(err instanceof Cancelled)) toast(err instanceof ApiError ? err.text : String(console.error(err) || errorText('server')), 'danger'); }
  if (btn) btn.loading = false;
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

/** The second step: methods of the account, with the code by email and the recovery codes. */
export function mfaBody(mfa, method) {
  const other = mfa.methods.filter((m) => m !== method);
  return html`<p>${t('mfa_' + method, { email: mfa.sentTo })}</p>
    ${method === 'recovery'
      ? html`<sav-input name="code" label="${t('recovery_code')}" required autocomplete="off" spellcheck="false" maxlength="20"></sav-input>`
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
  let method = mfa.methods[0];
  for (;;) {
    let next = null;
    try {
      return await dialog({
        label: t('mfa_title'), ok: t('confirm'), body: mfaBody(mfa, method),
        submit: (d) => api('auth.mfa', { challenge: mfa.challenge, method, code: d.code }),
        setup: (d) => wireMfa(d, mfa, (m) => { next = m; d.hide(); }),
      });
    } catch (e) { if (!next) throw e; method = next; }
  }
}

/** A link that does something on the page: a button with the look of a link. */
export const link = (text, attr) => html`<sav-button type="button" appearance="link" size="sm" ${new Safe(attr)}>${text}</sav-button>`;
/** Rows of sav-list with an icon, a title, a description and what goes at the end. */
export const row = ({ icon, prefix, title, text = '', end = '', attr = '' }) => html`<sav-list-item ${new Safe(attr)} description="${text}">${prefix || html`<sav-icon slot="prefix" name="${icon}"></sav-icon>`}${title}${end ? html`<div slot="suffix" class="end">${end}</div>` : ''}</sav-list-item>`;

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
