// SavAccount — signing in, creating an account, new password, links of the emails.
import { t } from './i18n.js';
import { html, render, $, api, state, toast, onSubmit, act, mfaBody, wireMfa, mfaMethods, mfaAnswer, mfaOk, resend, link, row, esc, dateTime } from './core.js';
import { qrSvg } from './qr.js';

/** Where the page continues after signing in: an authorization request that was waiting, or the account. */
export function remembered() {
  let next = '';
  try { next = sessionStorage.getItem('sva-next') || ''; sessionStorage.removeItem('sva-next'); } catch (e) { /* no storage */ }
  return next.startsWith('/authorize?') ? next : '/account';
}

/** The centred card of sign in, consent and the like. */
const frame = (title, sub, body, foot = '', top = '') => html`<div class="auth"><sav-card class="auth-card" appearance="elevated">${top}
  <sav-heading level="1" size="2" ${sub ? html`subtitle="${sub}"` : ''}>${title}</sav-heading><div class="stack auth-body">${body}</div>${foot ? html`<div slot="footer" class="auth-foot">${foot}</div>` : ''}</sav-card></div>`;
export { frame };

const pwField = (name, label, help) => html`<sav-input name="${name}" type="password" password-toggle label="${label}" ${help ? html`help="${help}"` : ''} required autocomplete="new-password" maxlength="128"></sav-input>`;

/** The sign-in form inside `el`; `done` runs once signed in. `client`: the service that is asking. */
export function loginView(el, { done, client, hint = '' }) {
  const start = () => {
    render(el, frame(t('login_title'), client ? t('login_to', { name: client.name }) : '', html`<form class="stack">
        <sav-input name="email" type="email" label="${t('email')}" required autocomplete="username" maxlength="190" value="${hint}"></sav-input>
        <sav-input name="password" type="password" password-toggle label="${t('password')}" required autocomplete="current-password" maxlength="128"></sav-input>
        <sav-checkbox name="remember">${t('remember')}</sav-checkbox>
        <sav-button type="submit" block size="lg">${t('login')}</sav-button>
        <sav-button appearance="link" href="/forgot">${t('forgot')}</sav-button></form>
        <sav-divider></sav-divider>
        <sav-button type="button" block appearance="outline" variant="neutral" data-qr><sav-icon slot="prefix" name="qr-code"></sav-icon>${t('qr_login')}</sav-button>`,
    html`<span class="muted">${t('no_account')}</span><sav-button appearance="soft" href="/register" data-keep>${t('register')}</sav-button>`));
    $('[data-keep]', el)?.addEventListener('click', keep);
    $('[data-qr]', el).addEventListener('click', (e) => act(e.currentTarget, () => qr()));
    onSubmit($('form', el), async (d) => {
      const r = await api('auth.login', d);
      if (r.mfa) return second(r.mfa, mfaMethods(r.mfa)[0]);
      if (r.verify) return verifyView(el, { challenge: r.verify.challenge, email: d.email, remember: d.remember, done });
      return done();
    });
  };
  const second = (mfa, method) => {
    render(el, frame(t('mfa_title'), '', html`<form class="stack">${mfaBody(mfa, method)}<sav-button type="submit" block size="lg">${mfaOk(method)}</sav-button>${link(t('back'), 'data-back')}</form>`));
    wireMfa(el, mfa, (m) => second(mfa, m));
    $('[data-back]', el).addEventListener('click', start);
    setTimeout(() => $('sav-otp, sav-input', el)?.focus(), 100);
    onSubmit($('form', el), async (d) => { await api('auth.mfa', await mfaAnswer(mfa, method, d)); await done(); });
  };
  /**
   * Signing in with a QR code: a device already signed in scans it (or types the short code) and approves; this page asks
   * every two seconds. The second step of the account is still asked here. How long the session lasts is chosen on the device
   * that approves.
   */
  const qr = async () => {
    const r = await api('auth.qr.start', {});
    const end = Date.now() + r.expiresIn * 1000;
    const code = `${r.code.slice(0, 4)}-${r.code.slice(4)}`;
    render(el, frame(t('qr_title'), t('qr_text'), html`<div class="qr qr-login"></div>
      <p class="muted small qr-or">${t('qr_or_code', { site: `${location.host}/qr` })}</p><sav-code class="qr-code">${code}</sav-code>
      <p class="muted small qr-left" aria-live="off" data-left></p>${link(t('back'), 'data-back')}`));
    const box = $('.qr', el), left = $('[data-left]', el);
    box.innerHTML = qrSvg(r.url, esc(t('qr_label_login')));
    let stop = false;
    const alive = () => !stop && box.isConnected;
    $('[data-back]', el).addEventListener('click', () => { stop = true; start(); });
    const clock = () => {
      if (!alive()) return;
      const sec = Math.max(0, Math.round((end - Date.now()) / 1000));
      left.textContent = t('qr_left', { time: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` });
      setTimeout(clock, 1000);
    };
    const ended = (text) => {
      render(el, frame(t('qr_title'), '', html`<sav-alert variant="warning">${text}</sav-alert>
        <sav-button block size="lg" data-again><sav-icon slot="prefix" name="refresh-cw"></sav-icon>${t('qr_again')}</sav-button>${link(t('back'), 'data-back')}`));
      $('[data-back]', el).addEventListener('click', start);
      $('[data-again]', el).addEventListener('click', (e) => act(e.currentTarget, () => qr()));
    };
    const poll = async () => {
      if (!alive()) return;
      try {
        const p = await api('auth.qr.poll', { challenge: r.challenge });
        if (!alive()) return;
        if (p.mfa) { stop = true; return second(p.mfa, mfaMethods(p.mfa)[0]); }
        if (p.user) { stop = true; return done(); }
      } catch (e) {
        if (!alive()) return;
        if (e.code !== 'network') { stop = true; return ended(e.code === 'qr_denied' ? t('qr_denied_text') : e.code === 'challenge_expired' ? t('qr_expired_text') : e.text); }
      }
      setTimeout(poll, 2000);
    };
    clock();
    setTimeout(poll, 2000);
  };
  start();
}

/**
 * /qr#t=… (the address in the QR code) or /qr with the short code: on a device already signed in, approve a new one.
 * It shows which device is asking and the code it shows, so the person can check it is the one in front of them. Without a
 * second step on the account the password is asked here (a link to this page can come from anyone), and here the person
 * chooses whether the new device stays signed in for 30 days.
 */
export async function qrApproveView(el, { token }) {
  if (!state.user) {
    render(el, frame(t('qr_approve_title'), t('qr_need_login'), html`<sav-button href="/login" block>${t('login')}</sav-button>`));
    return;
  }
  const ask = (ref, info) => {
    render(el, frame(t('qr_approve_title'), t('qr_approve_text', { email: state.user.email }), html`
      <sav-list>${row({ icon: /iPhone|iPad|Android/.test(info.device) ? 'smartphone' : 'monitor', title: info.device || t('qr_device'), text: `${info.ip} · ${dateTime(info.at)}` })}</sav-list>
      <p class="muted small qr-or">${t('qr_match')}</p><sav-code class="qr-code">${info.code.slice(0, 4)}-${info.code.slice(4)}</sav-code>
      <sav-alert variant="warning">${t('qr_warning')}</sav-alert>
      <form class="stack">
        ${info.password ? html`<sav-input name="password" type="password" password-toggle label="${t('password')}" help="${t('qr_password_help')}" required autocomplete="current-password" maxlength="128"></sav-input>` : ''}
        <sav-checkbox name="remember">${t('qr_remember')}</sav-checkbox>
        <div class="actions"><sav-button type="button" appearance="outline" variant="neutral" data-deny>${t('qr_deny')}</sav-button><sav-button type="submit"><sav-icon slot="prefix" name="check"></sav-icon>${t('qr_approve')}</sav-button></div>
      </form>`));
    const finish = (title, text) => render(el, frame(title, text, html`<sav-button href="/security" block appearance="soft">${t('nav_security')}</sav-button>`));
    onSubmit($('form', el), async (d) => {
      await api('auth.qr.approve', { ...ref, remember: !!d.remember, ...(info.password ? { password: d.password } : {}) });
      finish(t('qr_done_title'), t('qr_done_text'));
    });
    $('[data-deny]', el).addEventListener('click', (e) => act(e.currentTarget, async () => { await api('auth.qr.deny', ref); finish(t('qr_refused_title'), t('qr_refused_text')); }));
  };
  if (token) return ask({ token }, await api('auth.qr.info', { token }));
  render(el, frame(t('qr_approve_title'), t('qr_enter_text'), html`<form class="stack">
      <sav-input name="code" label="${t('qr_code')}" required minlength="8" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" class="mono"></sav-input>
      <sav-button type="submit" block size="lg">${t('continue')}</sav-button></form>`,
  html`<sav-button appearance="link" href="/security"><sav-icon slot="prefix" name="arrow-left"></sav-icon>${t('back')}</sav-button>`));
  setTimeout(() => $('sav-input', el)?.focus(), 100);
  onSubmit($('form', el), async (d) => ask({ code: d.code }, await api('auth.qr.info', { code: d.code })));
}

function keep() {
  if (location.pathname === '/authorize') { try { sessionStorage.setItem('sva-next', location.pathname + location.search); } catch (e) { /* no storage */ } }
}

export function registerView(el, { done }) {
  render(el, frame(t('register_title'), '', html`<form class="stack">
      <sav-grid min="11rem" gap="1.1rem"><sav-input name="firstName" label="${t('first_name')}" required autocomplete="given-name" maxlength="60"></sav-input>
        <sav-input name="lastName" label="${t('last_name')}" required autocomplete="family-name" maxlength="60"></sav-input></sav-grid>
      <sav-input name="email" type="email" label="${t('email')}" required autocomplete="username" maxlength="190"></sav-input>
      ${pwField('password', t('password'), t('password_help'))}
      ${pwField('repeat', t('repeat_password'))}
      <sav-checkbox name="terms" required>${t('terms_a')} <a href="/terms" target="_blank">${t('terms_b')}</a> ${t('terms_c')}<a href="/privacy" target="_blank">${t('terms_d')}</a></sav-checkbox>
      <sav-button type="submit" block size="lg">${t('register')}</sav-button></form>`,
  html`<span class="muted">${t('have_account')}</span><sav-button appearance="soft" href="/login">${t('login')}</sav-button>`));
  const form = $('form', el);
  const repeat = $('[name="repeat"]', form), pw = $('[name="password"]', form);
  const same = () => repeat.setCustomValidity(repeat.value && repeat.value !== pw.value ? t('password_mismatch') : '');
  [repeat, pw].forEach((i) => i.addEventListener('input', same));
  onSubmit(form, async (d) => {
    const r = await api('auth.register', { firstName: d.firstName, lastName: d.lastName, email: d.email, password: d.password, terms: d.terms, locale: document.documentElement.lang });
    verifyView(el, { challenge: r.challenge, email: d.email, done });
  });
}

function verifyView(el, { challenge, email, remember, done }) {
  render(el, frame(t('verify_title'), t('verify_text', { email }), html`<form class="stack"><sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp>
    <sav-button type="submit" block size="lg">${t('confirm')}</sav-button>
    <div class="links">${link(t('resend'), 'data-resend')}</div><p class="muted small">${t('check_spam')}</p></form>`));
  $('[data-resend]', el).addEventListener('click', (e) => resend(e.currentTarget, challenge));
  setTimeout(() => $('sav-otp', el)?.focus(), 100);
  onSubmit($('form', el), async (d) => { await api('auth.verify', { challenge, code: d.code, remember: !!remember }); await done(); });
}

export function forgotView(el, { go }) {
  render(el, frame(t('forgot_title'), t('forgot_text'), html`<form class="stack"><sav-input name="email" type="email" label="${t('email')}" required autocomplete="username" maxlength="190"></sav-input>
    <sav-button type="submit" block size="lg">${t('send_code')}</sav-button></form>`, html`<sav-button appearance="link" href="/login"><sav-icon slot="prefix" name="arrow-left"></sav-icon>${t('back')}</sav-button>`));
  onSubmit($('form', el), async (d) => { const r = await api('auth.forgot', { email: d.email }); resetView(el, { challenge: r.challenge, email: d.email, go }); });
}

/** With the code of the email (challenge) or with its link (token in the fragment, never sent to the web server's logs). */
export function resetView(el, { challenge, email, token, go }) {
  render(el, frame(t('reset_title'), token ? t('reset_link_text') : t('reset_text', { email }), html`<form class="stack">
    ${token ? '' : html`<sav-otp name="code" length="6" separator="3" label="${t('code')}" required></sav-otp>`}
    ${pwField('password', t('new_password'), t('password_help'))}${pwField('repeat', t('repeat_password'))}
    <sav-button type="submit" block size="lg">${t('save')}</sav-button>
    ${token ? '' : html`<div class="links">${link(t('resend'), 'data-resend')}</div>`}</form>`));
  $('[data-resend]', el)?.addEventListener('click', (e) => resend(e.currentTarget, challenge));
  const form = $('form', el), repeat = $('[name="repeat"]', form), pw = $('[name="password"]', form);
  [repeat, pw].forEach((i) => i.addEventListener('input', () => repeat.setCustomValidity(repeat.value && repeat.value !== pw.value ? t('password_mismatch') : '')));
  onSubmit(form, async (d) => {
    await api('auth.reset', token ? { token, password: d.password } : { challenge, code: d.code, password: d.password });
    state.user = null;
    toast(t('reset_done'));
    go('/login');
  });
}

/** /link#t=… : the button of the confirmation emails. Nothing happens until the person confirms. */
export async function linkView(el, { token, go, done }) {
  const info = await api('auth.link.info', { token });
  if (info.kind === 'register') {
    render(el, frame(t('link_title'), t('link_register', { email: info.email }), html`<form class="stack"><sav-input name="password" type="password" password-toggle label="${t('password')}" required autocomplete="current-password"></sav-input>
      <sav-button type="submit" block size="lg">${t('confirm')}</sav-button></form>`));
    onSubmit($('form', el), async (d) => { await api('auth.link', { token, password: d.password }); await done(); });
  } else if (info.kind === 'email') {
    if (!state.user) { render(el, frame(t('link_title'), t('link_signin', { email: info.email }), html`<sav-button href="/login" block>${t('login')}</sav-button>`)); return; }
    render(el, frame(t('link_title'), t('link_email', { email: info.email }), html`<form class="stack"><sav-button type="submit" block size="lg">${t('confirm')}</sav-button></form>`));
    onSubmit($('form', el), async () => { await api('auth.link', { token }); toast(t('link_done')); go('/emails'); });
  } else resetView(el, { token, go });
}
