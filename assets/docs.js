// SavAccount — /docs: how to add "Continue with SavAccount" to a site. The code of the examples is in assets/examples/, tested as it is.
import { html, render, $, $$, lang, row } from './core.js';

const ISSUER = 'https://www.savaccount.eu';
// The frozen button for sites that pin it with Subresource Integrity. Keep in step with button/<version>/integrity.json.
const BUTTON_VERSION = '1.0.0';
const BUTTON_SRI = 'sha384-KnMA6eLj0nSvHAhm0VuFW2vNv3R5qntjjGLLxHuKBNzb3CU7IqQEz/yDRN6TNBOG';
const L = (it, en) => (lang() === 'it' ? it : en);
const block = (language, code, filename = '') => html`<sav-code-block language="${language}" ${filename ? html`filename="${filename}"` : ''} data-code="${code}"></sav-code-block>`;

let loading;
const loadButton = () => (loading ||= new Promise((ok) => {
  if (window.SavAccount) return ok();
  const s = document.createElement('script');
  s.src = '/button/v1/savaccount.js';
  s.onload = ok; s.onerror = ok;
  document.head.append(s);
}));
const names = (l) => { try { const n = new Intl.DisplayNames([l], { type: 'language' }).of(l); return n[0].toUpperCase() + n.slice(1); } catch (e) { return l; } };

const SECTIONS = () => [
  ['start', L('In breve', 'In short')], ['register', L('Registra il servizio', 'Register your service')], ['button', L('Il pulsante', 'The button')],
  ['code', L('Il codice', 'The code')], ['data', L('Dati e scope', 'Data and scopes')], ['endpoints', 'Endpoint'], ['sessions', L('Sessioni e uscita', 'Sessions and sign-out')],
  ['apps', L('App native', 'Native apps')], ['errors', L('Errori', 'Errors')], ['security', L('Sicurezza', 'Security')], ['brand', L('Uso del marchio', 'Brand use')],
];

export async function docsView(el) {
  const it = lang() === 'it';
  // phones show each row as a block (app.css): the roles keep it a table for screen readers, the third column says its name
  const table = (head, rows) => html`<sav-table><table role="table"><thead><tr>${head.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead><tbody role="rowgroup">${rows.map((r) => html`<tr role="row">${r.map((c, i) => html`<td role="cell" ${i && head.length > 2 ? html`data-label="${head[i]}"` : ''}>${i === 0 ? html`<sav-code>${c}</sav-code>` : c}</td>`)}</tr>`)}</tbody></table></sav-table>`;
  const sec = (id, body) => html`<section id="${id}"><sav-heading level="2" marker>${SECTIONS().find((s) => s[0] === id)[1]}</sav-heading>${body}</section>`;
  const points = (icon, list) => html`<sav-list appearance="plain" class="points">${list.map((x) => row({ icon, title: x }))}</sav-list>`;

  render(el, html`<div class="docs"><aside class="toc"><sav-menu label="${L('Indice', 'Contents')}"><sav-menu-label>${L('Indice', 'Contents')}</sav-menu-label>${SECTIONS().map(([id, t], i) => html`<sav-menu-item value="${id}" ${i ? '' : html`current`}>${t}</sav-menu-item>`)}</sav-menu>
    <sav-select id="tocPick" aria-label="${L('Indice', 'Contents')}" value="start" sheet-on-mobile>${SECTIONS().map(([id, t]) => html`<option value="${id}">${t}</option>`)}</sav-select></aside>
  <article class="doc"><sav-heading level="1" eyebrow="Docs">${L('Aggiungi SavAccount al tuo sito', 'Add SavAccount to your site')}</sav-heading>
  <p class="lead">${L('SavAccount è un provider OpenID Connect. Chi usa il tuo sito preme un pulsante, conferma cosa condividere e torna da te già riconosciuto: non devi gestire password, conferme email o verifica in due passaggi.',
    'SavAccount is an OpenID Connect provider. People press a button on your site, confirm what to share and come back recognised: no passwords, email confirmations or two-step verification to run yourself.')}</p>
  <p><savaccount-button id="heroBtn" type="button"></savaccount-button></p>

  ${sec('start', html`<sav-steps orientation="vertical" current="1" label="${L('Passaggi', 'Steps')}"><sav-step label="${L('Registra il servizio', 'Register your service')}" description="${L('Crealo in I miei servizi e ricevi un client_id.', 'Create it in My services and get a client_id.')}"></sav-step><sav-step label="${L('Metti il pulsante', 'Add the button')}" description="${L('Una riga di HTML nella tua pagina.', 'One line of HTML on your page.')}"></sav-step><sav-step label="${L('Copia il codice', 'Copy the code')}" description="${L('Uno degli esempi, o la tua libreria OpenID Connect.', 'One of the examples, or your OpenID Connect library.')}"></sav-step></sav-steps>
    <p>${L('Accesso e registrazione sono lo stesso passaggio: chi non ha un SavAccount lo crea e prosegue. Per questo il pulsante dice «Continua».', 'Signing in and signing up are the same step: people without a SavAccount create one and go on. That is why the button says “Continue”.')}</p>
    <p>${L('Con una libreria bastano questi valori:', 'With a library, these values are all it needs:')}</p>
    ${table([L('Impostazione', 'Setting'), L('Valore', 'Value')], [['issuer', ISSUER], ['discovery', `${ISSUER}/.well-known/openid-configuration`], ['response_type', 'code'], ['scope', 'openid profile email'], ['PKCE', L('obbligatorio, S256', 'required, S256')], ['token_endpoint_auth_method', 'client_secret_basic'], ['id_token_signed_response_alg', 'RS256']])}`)}

  ${sec('register', html`<p>${L('Chiunque abbia un SavAccount con la verifica in due passaggi attiva può creare i propri servizi, fino a cinque, da ', 'Anyone with a SavAccount and two-step verification on can create their own services, up to five, from ')}<a href="/services">${L('I miei servizi', 'My services')}</a>. ${L('Ti servono:', 'You need:')}</p>
    ${points('check', [L('nome, breve descrizione, sito, logo e link alla tua informativa privacy: compaiono nella pagina di consenso (senza logo, SavAccount usa l’icona del tuo sito);', 'name, short description, website, logo and a link to your privacy notice: they show on the consent page (without a logo, SavAccount uses the icon of your website);'), L('gli indirizzi di ritorno, identici carattere per carattere a quelli che userai: solo https, o http su localhost mentre sviluppi;', 'the redirect addresses, character by character the ones you will use: https only, or http on localhost while developing;'), L('quali dati ti servono, e quali l’utente può scegliere di non dare;', 'which data you need, and which the person may choose not to give;'), L('se hai un server (riservato: ricevi anche un segreto) o solo una pagina o un’app (pubblico: nessun segreto).', 'whether you have a server (confidential: you also get a secret) or only a page or an app (public: no secret).')])}
    <p>${L('Un servizio nuovo funziona subito, ma la pagina di consenso mostra «Non verificato» finché un amministratore non lo controlla; cambiando nome, logo o sito torna da controllare. Nomi che imitano altri servizi non sono accettati, e chi abusa viene bloccato.', 'A new service works at once, but the consent page shows “Not verified” until an administrator checks it; changing name, logo or website sends it back to be checked. Names that imitate other services are refused, and abuse gets a service blocked.')}</p>
    <sav-alert variant="warning">${L('Il segreto resta sul tuo server, fuori dal repository. Se è stato esposto, generane subito uno nuovo da I miei servizi: il vecchio smette di funzionare all’istante.', 'The secret stays on your server, out of the repository. If it was exposed, make a new one at once from My services: the old one stops working immediately.')}</sav-alert>`)}

  ${sec('button', html`<p>${L('Un componente web, senza dipendenze: funziona in qualsiasi pagina o framework. Usa la lingua che indichi, altrimenti quella della pagina, poi quella del browser.', 'A web component with no dependencies: it works in any page or framework. It uses the language you set, otherwise the one of the page, then the browser’s.')}</p>
    <sav-card class="maker"><sav-grid min="9rem" gap=".8rem" class="maker-form">
      <sav-select id="mkLang" size="sm" label="${L('Lingua', 'Language')}" value="auto"><option value="auto">${L('Automatica', 'Automatic')}</option></sav-select>
      <sav-select id="mkTheme" size="sm" label="${L('Colore', 'Colour')}" value="brand"><option value="brand">${L('SavAccount', 'SavAccount')}</option><option value="light">${L('Chiaro', 'Light')}</option><option value="dark">${L('Scuro', 'Dark')}</option><option value="auto">${L('Segue il sistema', 'Follows the system')}</option></sav-select>
      <sav-select id="mkShape" size="sm" label="${L('Forma', 'Shape')}" value="tilt"><option value="tilt">${L('Inclinata', 'Tilted')}</option><option value="straight">${L('Dritta', 'Straight')}</option><option value="rounded">${L('Arrotondata', 'Rounded')}</option></sav-select>
      <sav-select id="mkSize" size="sm" label="${L('Grandezza', 'Size')}" value="md"><option value="sm">${L('Piccola', 'Small')}</option><option value="md">${L('Media', 'Medium')}</option><option value="lg">${L('Grande', 'Large')}</option></sav-select>
      <sav-select id="mkType" size="sm" label="${L('Tipo', 'Type')}" value="button"><option value="button">${L('Con testo', 'With text')}</option><option value="icon">${L('Solo icona', 'Icon only')}</option></sav-select>
    </sav-grid><div class="maker-view"><div class="on-light"><savaccount-button></savaccount-button></div><div class="on-dark"><savaccount-button></savaccount-button></div></div><sav-code-block id="mkCode" language="html"></sav-code-block></sav-card>
    ${table([L('Attributo', 'Attribute'), L('Significato', 'Meaning')], [
      ['href', L('la pagina del tuo server che avvia l’accesso', 'the page of your server that starts the sign-in')], ['client-id · redirect-uri · scope', L('senza server: il pulsante avvia l’accesso da solo, con PKCE', 'without a server: the button starts the sign-in by itself, with PKCE')],
      ['lang', L('it, en, fr, de, es… 25 lingue', 'it, en, fr, de, es… 25 languages')], ['theme', 'brand · light · dark · auto'], ['shape', 'tilt · straight · rounded'], ['size', 'sm · md · lg'], ['type', 'button · icon'], ['block', L('tutta la larghezza', 'full width')], ['disabled', L('spento', 'off')]])}
    <p>${L('Eventi: ', 'Events: ')}<sav-code>savaccount-start</sav-code> ${L('(annullabile)', '(cancelable)')}, <sav-code>savaccount-error</sav-code>. ${L('Con una Content-Security-Policy aggiungi', 'With a Content-Security-Policy add')} <sav-code>script-src ${ISSUER}</sav-code>${L(' e, senza server,', ' and, without a server,')} <sav-code>connect-src ${ISSUER}</sav-code>.</p>
    <sav-heading level="3" size="5">${L('Fissare la versione (SRI)', 'Pin the version (SRI)')}</sav-heading>
    <p>${L('L’indirizzo ', 'The ')}<sav-code>button/v1/</sav-code>${L(' si aggiorna da solo: le correzioni compatibili sovrascrivono il file, così non devi fare nulla, ma non puoi usare Subresource Integrity. Per fissare i byte esatti dello script, carica una versione congelata — ', ' address updates itself: compatible fixes overwrite the file, so you do nothing, but you cannot use Subresource Integrity. To pin the exact bytes of the script, load a frozen version — ')}<sav-code>button/${BUTTON_VERSION}/</sav-code>${L(', che non cambia mai — con il suo hash.', ', which never changes — with its hash.')}</p>
    ${block('html', `<script src="${ISSUER}/button/${BUTTON_VERSION}/savaccount.js"\n  integrity="${BUTTON_SRI}"\n  crossorigin="anonymous" defer></script>`)}
    <p>${L('L’hash è anche in ', 'The hash is also at ')}<sav-code>${ISSUER}/button/${BUTTON_VERSION}/integrity.json</sav-code>. ${L('Il CORS del pulsante è già aperto, quindi l’SRI funziona da un altro dominio.', 'The button’s CORS is already open, so SRI works from another domain.')}</p>
    <p>${L('Non vuoi script? Usa le immagini SVG, una per lingua e colore, dentro un normale link:', 'No scripts? Use the SVG pictures, one per language and colour, inside a plain link:')}</p>
    ${block('html', `<a href="/login"><img src="${ISSUER}/button/v1/images/continue-${it ? 'it' : 'en'}-brand.svg" alt="${it ? 'Continua con SavAccount' : 'Continue with SavAccount'}" height="54"></a>`)}`)}

  ${sec('code', html`<p>${L('Esempi completi e provati. Sostituisci client_id e indirizzo di ritorno con i tuoi.', 'Complete, tested examples. Put your own client_id and redirect address.')}</p>
    <sav-tabs><sav-tab label="PHP">${html`<sav-code-block language="php" filename="login.php" data-src="php"></sav-code-block>`}</sav-tab><sav-tab label="Node.js">${html`<sav-code-block language="js" filename="server.mjs" data-src="node"></sav-code-block>`}</sav-tab><sav-tab label="${L('Solo browser', 'Browser only')}">${html`<sav-code-block language="html" filename="index.html" data-src="spa"></sav-code-block>`}</sav-tab></sav-tabs>
    <p>${L('Il passaggio 4 non verifica la firma perché il token arriva direttamente da SavAccount via https, come prevede lo standard. Se ricevi un ID token da altre strade (per esempio dalla tua app), verifica sempre la firma RS256 con le chiavi di', 'Step 4 does not check the signature because the token comes straight from SavAccount over https, as the standard allows. If you get an ID token any other way (from your app, for instance), always check its RS256 signature with the keys at')} <sav-code>/oauth/jwks</sav-code>.</p>`)}

  ${sec('data', html`${table(['Scope', L('Dati', 'Data'), L('Note', 'Notes')], [
      ['openid', 'sub', L('identificativo stabile dell’utente per il tuo servizio', 'stable identifier of the person for your service')], ['profile', 'name, given_name, family_name, nickname, picture, locale', L('nickname e picture solo se ci sono', 'nickname and picture only if set')],
      ['email', 'email, email_verified', L('un indirizzo confermato, scelto dall’utente', 'a confirmed address, chosen by the person')], ['birthdate', 'birthdate', L('AAAA-MM-GG, se indicata', 'YYYY-MM-DD, if set')], ['offline_access', 'refresh_token', L('60 giorni, cambia a ogni uso', '60 days, changes at every use')]])}
    ${points('check', [L('Riconosci le persone da sub, mai dall’email: possono cambiarla, o darti un altro indirizzo.', 'Recognise people by sub, never by email: they can change it, or give you another address.'), L('sub è diverso per ogni servizio: due servizi non possono confrontare i loro utenti.', 'sub is different for each service: two services cannot compare their users.'), L('Non dare per scontati i dati facoltativi: guarda lo scope ricevuto con i token.', 'Do not take optional data for granted: look at the scope returned with the tokens.'), L('Chi usa il tuo servizio può cambiare cosa condivide o scollegarlo: da quel momento i token smettono di funzionare.', 'People can change what they share or disconnect your service: from then on the tokens stop working.')])}
    <sav-heading level="3" size="4">${L('Immagine del profilo', 'Profile picture')}</sav-heading>
    <p>${L('Se la persona ha un’immagine del profilo, picture è l’indirizzo di un JPEG quadrato fino a 512 px: mostrala dove metti l’avatar. Se manca, usa il tuo avatar (per esempio le iniziali di name). L’indirizzo è solo per il tuo servizio, cambia quando cambia l’immagine e smette di funzionare se la persona scollega il servizio: prendilo da ogni nuovo ID token o da userinfo, senza copiarlo per sempre.',
      'If the person has a profile picture, picture is the address of a square JPEG of up to 512 px: show it where you put the avatar. If it is missing, use your own avatar (the initials of name, for instance). The address is only for your service, changes when the picture changes and stops working if the person disconnects your service: take it from every new ID token or from userinfo, and do not keep a copy forever.')}</p>
    ${block('html', `<img class="avatar" src="PICTURE" alt="" width="40" height="40" referrerpolicy="no-referrer">`)}`)}

  ${sec('endpoints', html`${table(['Endpoint', L('A cosa serve', 'What for')], [['GET /authorize', L('pagina di accesso e consenso', 'sign-in and consent page')], ['POST /oauth/token', L('codice o refresh token in cambio dei token', 'code or refresh token for tokens')], ['GET /oauth/userinfo', L('dati aggiornati, con l’access token', 'current data, with the access token')], ['POST /oauth/revoke', L('annulla un token', 'cancels a token')], ['GET /oauth/jwks', L('chiavi pubbliche', 'public keys')], ['GET /logout', L('uscita da SavAccount', 'sign-out of SavAccount')]])}
    <sav-heading level="3" size="5">${L('Parametri di /authorize', 'Parameters of /authorize')}</sav-heading>
    ${table([L('Parametro', 'Parameter'), ''], [['response_type', 'code'], ['client_id · redirect_uri · scope', L('obbligatori', 'required')], ['code_challenge · code_challenge_method', L('obbligatori, S256', 'required, S256')], ['state · nonce', L('casuali, da verificare al ritorno', 'random, to be checked on return')], ['prompt', L('login: chiede di nuovo la password · consent: ripropone il consenso · none: nessuna pagina, o errore', 'login: asks for the password again · consent: shows the consent again · none: no page, or an error')], ['max_age', L('secondi dall’ultimo accesso', 'seconds since the last sign-in')], ['login_hint', L('indirizzo già scritto nel modulo', 'address already filled in')]])}
    <p>${L('Al ritorno l’indirizzo contiene code, state e iss. Verifica sempre state e iss. Il codice vale 60 secondi e una volta sola.', 'On return the address has code, state and iss. Always check state and iss. The code works for 60 seconds, once.')}</p>
    <p>${L('Il consenso compare la prima volta e quando chiedi dati nuovi; dopo, i servizi con indirizzo https o con segreto tornano subito indietro. Le app pubbliche native (schema dell’app o indirizzo di loopback) lo mostrano ogni volta, perché un’altra app sullo stesso dispositivo potrebbe usare lo stesso indirizzo: con prompt=none ricevono consent_required. Chi ha due o più indirizzi email lo vede a ogni accesso che chiede l’email, per scegliere quale indirizzo darti: il claim email può quindi cambiare tra un accesso e l’altro (il sub resta lo stesso); con prompt=none vale l’ultima scelta.', 'Consent shows the first time and when you ask for new data; after that, services with an https address or a secret go straight back. Public native apps (app scheme or loopback address) show it every time, because another app on the same device could use the same address: with prompt=none they get consent_required. A person with two or more email addresses sees it at every sign-in that asks for the email, to choose which address you get: so the email claim can change from one sign-in to the next (sub stays the same); with prompt=none the last choice is used.')}</p>
    <p>${L('Il campo amr dell’ID token dice come la persona ha confermato l’accesso: pwd (password), swk (codice QR approvato da un dispositivo già connesso), otp (codice dell’app o via email), hwk (passkey), kba (codice di recupero) e mfa quando i passaggi sono stati due.', 'The amr claim of the ID token says how the person confirmed the sign-in: pwd (password), swk (QR code approved by a device already signed in), otp (code of the app or by email), hwk (passkey), kba (recovery code) and mfa when there were two steps.')}</p>
    ${block('bash', `curl ${ISSUER}/oauth/userinfo -H "Authorization: Bearer ACCESS_TOKEN"`)}`)}

  ${sec('sessions', html`<p>${L('La sessione nel tuo sito è tua: SavAccount dice solo chi è entrato. L’ID token vale 10 minuti e l’access token un’ora; non usarli come sessione.', 'The session on your site is yours: SavAccount only says who came in. The ID token lasts 10 minutes and the access token an hour; do not use them as a session.')}</p>
    <p>${L('Con offline_access ricevi un refresh token. Cambia a ogni uso: salva sempre il nuovo. Se uno vecchio viene riusato, tutti i token di quell’accesso vengono annullati.', 'With offline_access you get a refresh token. It changes at every use: always save the new one. If an old one is used again, all the tokens of that sign-in are cancelled.')}</p>
    ${block('bash', `curl ${ISSUER}/oauth/token -u CLIENT_ID:CLIENT_SECRET \\\n  -d grant_type=refresh_token -d refresh_token=REFRESH_TOKEN`)}
    <p>${L('Per far uscire l’utente anche da SavAccount (viene chiesta conferma), dopo aver registrato l’indirizzo di ritorno:', 'To sign the person out of SavAccount too (they are asked to confirm), after registering the address to come back to:')}</p>
    ${block('text', `${ISSUER}/logout?id_token_hint=ID_TOKEN&post_logout_redirect_uri=https://example.com/bye&state=RANDOM`)}`)}

  ${sec('apps', html`<p>${L('Registra l’app come servizio pubblico. Apri /authorize nel browser di sistema (Custom Tabs, ASWebAuthenticationSession), mai in una webview. Come ritorno usa uno schema con il tuo dominio al contrario, per esempio', 'Register the app as a public service. Open /authorize in the system browser (Custom Tabs, ASWebAuthenticationSession), never in a webview. To come back use a scheme with your domain reversed, for example')} <sav-code>com.example.app:/callback</sav-code>${L(', o http://127.0.0.1 con qualsiasi porta per i programmi da computer.', ', or http://127.0.0.1 with any port for desktop programs.')}</p>`)}

  ${sec('errors', html`${table([L('Errore', 'Error'), L('Significato', 'Meaning')], [['access_denied', L('l’utente ha rifiutato', 'the person refused')], ['login_required · consent_required', L('con prompt=none serve una pagina', 'with prompt=none a page is needed')], ['interaction_required', L('il servizio richiede la verifica in due passaggi e l’utente non l’ha attivata', 'the service requires two-step verification and the person has not turned it on')], ['invalid_request · invalid_scope', L('parametri mancanti o sbagliati: guarda error_description', 'missing or wrong parameters: see error_description')], ['invalid_client', L('client_id o segreto sbagliati, o servizio sospeso', 'wrong client_id or secret, or service suspended')], ['invalid_grant', L('codice o refresh token scaduto, già usato o non tuo; redirect_uri o code_verifier diversi', 'code or refresh token expired, already used or not yours; different redirect_uri or code_verifier')], ['slow_down', L('troppi tentativi falliti', 'too many failed attempts')]])}
    <p>${L('Se client_id o redirect_uri non corrispondono, l’errore appare su SavAccount e non si torna al tuo sito: è voluto.', 'If client_id or redirect_uri do not match, the error is shown on SavAccount and nobody is sent back: that is intended.')}</p>`)}

  ${sec('security', html`${points('shield-check', [L('Verifica state, iss e nonce, ognuno una volta sola.', 'Check state, iss and nonce, each only once.'), L('Genera valori casuali nuovi a ogni accesso, con un generatore sicuro.', 'Make new random values at every sign-in, with a secure generator.'), L('Segreto e refresh token solo sul server, mai nel browser o nel repository.', 'Secret and refresh tokens only on the server, never in the browser or the repository.'), L('Cambia l’identificativo della tua sessione dopo l’accesso; cookie HttpOnly, Secure, SameSite=Lax.', 'Change your session identifier after signing in; HttpOnly, Secure, SameSite=Lax cookies.'), L('Non unire account già esistenti solo perché l’email coincide: chiedi prima di accedere al vecchio account.', 'Do not merge existing accounts just because the email matches: ask for a sign-in to the old account first.'), L('Chiedi solo i dati che ti servono e indicali nella tua informativa.', 'Ask only for the data you need and list it in your privacy notice.'), L('Quando mostri nomi ed email trattali come testo, mai come HTML.', 'Show names and email as text, never as HTML.')])}`)}

  ${sec('brand', html`<p>${L('Usa il pulsante così com’è, con il testo intero accanto agli altri metodi di accesso e della stessa grandezza. Non cambiare logo, colori o parole, e non far credere che SavAccount gestisca o approvi il tuo servizio.', 'Use the button as it is, with its full text, next to the other sign-in methods and of the same size. Do not change logo, colours or words, and do not suggest that SavAccount runs or endorses your service.')} <a href="/logos">${L('Tutte le regole sull’uso del nome e del logo', 'All the rules on using the name and logo')}</a>.</p>
    <sav-button appearance="outline" variant="neutral" href="/assets/logo.svg" download><sav-icon slot="prefix" name="download"></sav-icon>${L('Scarica il logo (SVG)', 'Download the logo (SVG)')}</sav-button>`)}
  </article></div>`);

  $$('[data-code]', el).forEach((b) => { b.code = b.dataset.code; });
  await Promise.all([loadButton(), ...$$('[data-src]', el).map(async (b) => {
    try { const r = await fetch(`/assets/examples/${b.dataset.src}.txt`); if (r.ok) b.code = await r.text(); } catch (e) { /* stays empty */ }
  })]);
  $('#heroBtn', el)?.addEventListener('savaccount-start', (e) => e.preventDefault()); // only a sample
  maker(el);

  // the section being read is marked in the index; #section opens there
  const menu = $('.toc sav-menu', el), pick = $('#tocPick', el), open = (id) => { history.replaceState(history.state, '', '/docs#' + id); document.getElementById(id)?.scrollIntoView(); };
  menu.addEventListener('sav-select', (e) => open(e.detail.value));
  pick.addEventListener('change', () => open(pick.value));
  const io = new IntersectionObserver((list) => list.forEach((x) => {
    if (!x.isIntersecting) return;
    $$('sav-menu-item', menu).forEach((i) => i.toggleAttribute('current', i.getAttribute('value') === x.target.id));
    if (pick.value !== x.target.id) pick.value = x.target.id;
  }), { rootMargin: '-90px 0px -70% 0px' });
  $$('.doc > section', el).forEach((s) => io.observe(s));
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

/** The small builder of the button: choices, preview on light and dark, code to copy. */
function maker(el) {
  if (!window.SavAccount) return;
  const pick = $('#mkLang', el);
  window.SavAccount.languages.forEach((l) => { const o = document.createElement('option'); o.value = l; o.textContent = names(l); pick.append(o); });
  const draw = () => {
    const v = (id) => $(id, el).value;
    const attrs = { lang: v('#mkLang'), theme: v('#mkTheme'), shape: v('#mkShape'), size: v('#mkSize'), type: v('#mkType') };
    const defaults = { lang: 'auto', theme: 'brand', shape: 'tilt', size: 'md', type: 'button' };
    const used = Object.entries(attrs).filter(([k, x]) => x && x !== defaults[k]);
    $$('.maker-view savaccount-button', el).forEach((b) => {
      Object.keys(attrs).forEach((k) => b.removeAttribute(k));
      used.forEach(([k, x]) => b.setAttribute(k, x));
      b.render?.();
    });
    $('#mkCode', el).code = `<script src="${ISSUER}/button/v1/savaccount.js" defer></script>\n\n<savaccount-button href="/login"${used.map(([k, x]) => ` ${k}="${x}"`).join('')}></savaccount-button>`;
  };
  ['#mkLang', '#mkTheme', '#mkShape', '#mkSize', '#mkType'].forEach((id) => $(id, el).addEventListener('change', draw));
  draw();
}
