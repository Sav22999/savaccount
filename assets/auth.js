// SavAccount — signing in, creating an account, new password, links of the emails.
import { t } from './i18n.js';
import { html, render, $, api, state, toast, onSubmit, mfaBody, wireMfa, mfaMethods, mfaAnswer, mfaOk, resend, link } from './core.js';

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
        <sav-button appearance="link" href="/forgot">${t('forgot')}</sav-button></form>`,
    html`<span class="muted">${t('no_account')}</span><sav-button appearance="soft" href="/register" data-keep>${t('register')}</sav-button>`));
    $('[data-keep]', el)?.addEventListener('click', keep);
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
  start();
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
