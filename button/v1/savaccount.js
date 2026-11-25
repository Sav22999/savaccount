/*!
 * SavAccount — the "Continue with SavAccount" button, for any site. https://www.savaccount.eu/docs
 *
 *   <script src="https://www.savaccount.eu/button/v1/savaccount.js" defer></script>
 *   <savaccount-button href="/login/savaccount" lang="it"></savaccount-button>
 *
 * With href the button is a link: your server starts the sign-in. Without a server, give it client-id and redirect-uri:
 * it starts the sign-in itself (PKCE), and SavAccount.finish() completes it on the page of redirect-uri.
 * No cookies, no requests and nothing stored until the button is pressed. No dependencies.
 */
(() => {
  'use strict';
  if (window.SavAccount) return;

  const ISSUER = 'https://www.savaccount.eu';
  const TEXT = {
    it: 'Continua con SavAccount', en: 'Continue with SavAccount', fr: 'Continuer avec SavAccount', de: 'Weiter mit SavAccount', es: 'Continuar con SavAccount',
    pt: 'Continuar com SavAccount', ca: 'Continua amb SavAccount', nl: 'Doorgaan met SavAccount', da: 'Fortsæt med SavAccount', sv: 'Fortsätt med SavAccount',
    nb: 'Fortsett med SavAccount', fi: 'Jatka SavAccountilla', pl: 'Kontynuuj z SavAccount', cs: 'Pokračovat přes SavAccount', sk: 'Pokračovať cez SavAccount',
    sl: 'Nadaljuj s SavAccount', hr: 'Nastavi uz SavAccount', ro: 'Continuă cu SavAccount', hu: 'Folytatás SavAccounttal', el: 'Συνέχεια με SavAccount',
    uk: 'Продовжити через SavAccount', tr: 'SavAccount ile devam et', ja: 'SavAccountで続ける', zh: '使用 SavAccount 继续', ar: 'المتابعة باستخدام SavAccount',
  };
  const RTL = ['ar'];
  const ALIAS = { no: 'nb', nn: 'nb' };

  /** The language asked for, the one of the page, the browser's, English. */
  function language(el) {
    const asked = [el.getAttribute('lang'), el.closest('[lang]:not(savaccount-button)')?.getAttribute('lang'), navigator.language, 'en'];
    for (const l of asked) {
      const k = String(l || '').toLowerCase().split(/[-_]/)[0];
      if (TEXT[ALIAS[k] || k]) return ALIAS[k] || k;
    }
    return 'en';
  }

  // the leaning square of the logo with the person cut out; --tile is the small one
  const LOGO = '<svg viewBox="0 0 512 512" aria-hidden="true"><path class="sq" fill-rule="evenodd" d="M104 63.2 448.7 124 388 468.700 43.300 407.900ZM246 162a60 60 0 0 0-34 109c-32 13-51 46-58 95h184c-7-49-26-82-58-95a60 60 0 0 0-34-109Z"/><rect class="ti" x="352" y="52" width="104" height="104" transform="rotate(24 404 104)"/></svg>';

  const CSS = `
    :host { display: inline-block; vertical-align: middle; max-width: 100%; --sva-h: 44px; --sva-fs: 16px;
      --sva-bg: #66cbff; --sva-fg: #072536; --sva-line: transparent; --sva-sq: #072536; --sva-ti: #0f4a6b; --sva-hover: #8bd8ff; }
    :host([hidden]) { display: none; }
    :host([block]) { display: block; }
    :host([size="sm"]) { --sva-h: 36px; --sva-fs: 14px; }
    :host([size="lg"]) { --sva-h: 54px; --sva-fs: 18px; }
    :host([theme="light"]) { --sva-bg: #ffffff; --sva-fg: #1a1f2e; --sva-line: #8a8f9d; --sva-sq: #1f8fd0; --sva-ti: #66cbff; --sva-hover: #f0f8fe; }
    :host([theme="dark"]) { --sva-bg: #171b27; --sva-fg: #f2f5fb; --sva-line: #5b6275; --sva-sq: #66cbff; --sva-ti: #9fdfff; --sva-hover: #222839; }
    @media (prefers-color-scheme: dark) { :host([theme="auto"]) { --sva-bg: #171b27; --sva-fg: #f2f5fb; --sva-line: #5b6275; --sva-sq: #66cbff; --sva-ti: #9fdfff; --sva-hover: #222839; } }
    @media (prefers-color-scheme: light) { :host([theme="auto"]) { --sva-bg: #ffffff; --sva-fg: #1a1f2e; --sva-line: #8a8f9d; --sva-sq: #1f8fd0; --sva-ti: #66cbff; --sva-hover: #f0f8fe; } }
    .b { position: relative; isolation: isolate; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: .65em; width: 100%; min-height: var(--sva-h); margin: 0;
      padding: .45em 1.25em .45em 1em; border: 0; background: none; color: var(--sva-fg); font: 650 var(--sva-fs)/1.2 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      letter-spacing: normal; text-align: center; text-decoration: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .b::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--sva-bg); box-shadow: inset 0 0 0 1px var(--sva-line); transform: rotate(var(--sva-lean, -1.2deg)); transition: transform .2s cubic-bezier(.2,.7,.3,1), background .15s; }
    :host([shape="straight"]) { --sva-lean: 0deg; }
    :host([shape="rounded"]) { --sva-lean: 0deg; }
    :host([shape="rounded"]) .b::before { border-radius: 10px; }
    .b:hover::before { background: var(--sva-hover); transform: none; }
    .b:active::before { transform: scale(.985); }
    .b:focus-visible { outline: 3px solid var(--sva-focus, #1f8fd0); outline-offset: 4px; }
    .b[disabled], .b[aria-disabled="true"] { opacity: .55; cursor: default; pointer-events: none; }
    svg { flex: none; width: 1.55em; height: 1.55em; display: block; }
    .sq { fill: var(--sva-sq); } .ti { fill: var(--sva-ti); }
    :host([type="icon"]) .b { width: var(--sva-h); padding: 0; }
    :host([type="icon"]) { --sva-lean: -4deg; } :host([type="icon"]:is([shape="straight"], [shape="rounded"])) { --sva-lean: 0deg; }
    :host([type="icon"]) .t { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    :host([type="icon"]) svg { width: 1.75em; height: 1.75em; }
    @media (prefers-reduced-motion: reduce) { .b::before { transition: none; } }
    @media (forced-colors: active) { .b::before { forced-color-adjust: none; background: ButtonFace; box-shadow: inset 0 0 0 1px ButtonText; } .b { color: ButtonText; } .sq, .ti { fill: ButtonText; } }`;

  /** Only addresses of web pages become links (never javascript: and the like). */
  function isWeb(href) {
    try { return /^https?:$/.test(new URL(href, document.baseURI).protocol); } catch (e) { return false; }
  }

  class SavAccountButton extends HTMLElement {
    static observedAttributes = ['href', 'lang', 'type', 'text', 'disabled', 'client-id', 'redirect-uri'];
    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open', delegatesFocus: true });
      try { // allowed also where the Content-Security-Policy of the site forbids inline styles
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        root.adoptedStyleSheets = [sheet];
        this._style = '';
      } catch (e) { this._style = `<style>${CSS}</style>`; }
    }
    connectedCallback() { this.render(); }
    attributeChangedCallback() { if (this.isConnected) this.render(); }
    render() {
      const lang = language(this), off = this.hasAttribute('disabled');
      const href = this.getAttribute('href');
      const el = document.createElement(href && !off ? 'a' : 'button');
      el.className = 'b';
      el.setAttribute('part', 'button');
      if (el.tagName === 'A') { if (isWeb(href)) el.href = href; } else { el.type = 'button'; el.disabled = off; }
      el.lang = lang;
      el.dir = RTL.includes(lang) ? 'rtl' : 'ltr';
      el.innerHTML = LOGO + '<span class="t" part="text"></span>';
      el.lastChild.textContent = this.getAttribute('text') || TEXT[lang];
      if (this.getAttribute('type') === 'icon') el.title = el.lastChild.textContent;
      this.shadowRoot.innerHTML = this._style;
      this.shadowRoot.append(el);
      if (el.tagName === 'BUTTON') el.addEventListener('click', () => this.start());
    }
    /** Starts the sign-in in the browser, when the button has client-id and redirect-uri. Cancel "savaccount-start" to do it yourself. */
    async start() {
      if (!this.dispatchEvent(new CustomEvent('savaccount-start', { bubbles: true, composed: true, cancelable: true }))) return;
      const clientId = this.getAttribute('client-id'), redirectUri = this.getAttribute('redirect-uri');
      if (!clientId || !redirectUri) return;
      try {
        await SavAccount.start({ clientId, redirectUri, scope: this.getAttribute('scope') || undefined, prompt: this.getAttribute('prompt') || undefined });
      } catch (error) { this.dispatchEvent(new CustomEvent('savaccount-error', { bubbles: true, composed: true, detail: { error } })); }
    }
  }

  // ---------- sign-in without a server (public services: the secret never belongs in a page)

  const KEY = 'savaccount:';
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
  const fail = (code, message) => Object.assign(new Error(message || code), { name: 'SavAccountError', code });

  const SavAccount = {
    version: '1.0.0',
    languages: Object.keys(TEXT),
    texts: { ...TEXT },

    /** Goes to SavAccount. The random values needed on the way back stay in sessionStorage, in this tab only. */
    async start({ clientId, redirectUri, scope = 'openid profile email', prompt, issuer = ISSUER }) {
      if (!window.isSecureContext) throw fail('insecure', 'SavAccount needs https');
      const state = random(), nonce = random(), verifier = random() + random();
      const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
      sessionStorage.setItem(KEY + state, JSON.stringify({ nonce, verifier, redirectUri, clientId, issuer, at: Date.now() }));
      const q = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: redirectUri, scope, state, nonce, code_challenge: challenge, code_challenge_method: 'S256' });
      if (prompt) q.set('prompt', prompt);
      location.assign(`${issuer}/authorize?${q}`);
    },

    /**
     * On the page of redirect-uri: null when there is nothing to finish, otherwise { claims, accessToken, expiresIn, refreshToken, scope }.
     * The address is cleaned, each answer works once. Throws an error with .code (for example access_denied).
     */
    async finish() {
      const now = new URLSearchParams(location.search), q = new URLSearchParams(location.search), state = now.get('state');
      if (!state || !(q.has('code') || q.has('error'))) return null;
      const saved = sessionStorage.getItem(KEY + state);
      if (!saved) return null; // not started in this tab: never accept it
      sessionStorage.removeItem(KEY + state);
      for (const k of ['code', 'state', 'iss', 'error', 'error_description']) q.delete(k);
      history.replaceState(history.state, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
      const s = JSON.parse(saved);
      if (Date.now() - s.at > 3600000) throw fail('expired');
      if (now.get('iss') !== s.issuer) throw fail('issuer_mismatch');
      if (now.has('error')) throw fail(now.get('error'), now.get('error_description') || undefined);
      const r = await fetch(`${s.issuer}/oauth/token`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: now.get('code'), redirect_uri: s.redirectUri, client_id: s.clientId, code_verifier: s.verifier }) });
      const t = await r.json().catch(() => ({}));
      if (!r.ok) throw fail(t.error || 'token_error', t.error_description);
      // the token comes straight from the issuer over https: its claims are checked (OpenID Connect Core 3.1.3.7)
      let claims;
      try { claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch (e) { throw fail('id_token_invalid'); }
      if (claims.iss !== s.issuer || claims.aud !== s.clientId || claims.nonce !== s.nonce || claims.exp * 1000 < Date.now() - 60000) throw fail('id_token_invalid');
      return { claims, accessToken: t.access_token, expiresIn: t.expires_in, refreshToken: t.refresh_token, scope: t.scope };
    },
  };
  window.SavAccount = SavAccount;
  if (!customElements.get('savaccount-button')) customElements.define('savaccount-button', SavAccountButton);
})();
