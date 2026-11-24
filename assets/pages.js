// SavAccount — public pages: landing, privacy, terms, developers, not found.
import { t } from './i18n.js';
import { html, render, lang } from './core.js';

export function landingView(el) {
  const f = (icon, k) => html`<article class="feature layered"><sav-icon name="${icon}"></sav-icon><h2>${t(k)}</h2><p class="muted">${t(k + 't')}</p></article>`;
  render(el, html`<section class="hero"><div><h1>${t('tagline')}</h1><p class="lead">${t('landing_text')}</p>
      <div class="actions start"><sav-button size="lg" href="/register">${t('register')}</sav-button><sav-button size="lg" appearance="outline" variant="neutral" href="/login">${t('login')}</sav-button></div></div>
      <div class="hero-art" aria-hidden="true"><img src="/assets/logo.svg" alt="" width="320" height="320"></div></section>
    <section class="features">${f('shield-check', 'f2')}${f('badge-check', 'f1')}${f('at-sign', 'f3')}${f('eye', 'f4')}</section>`);
}

const doc = (el, title, sections) => render(el, html`<article class="doc"><h1>${title}</h1>${sections.map(([h, ...ps]) => html`<h2>${h}</h2>${ps.map((p) => html`<p>${p}</p>`)}`)}</article>`);

export function privacyView(el) {
  doc(el, 'Privacy', lang() === 'it' ? [
    ['Chi gestisce SavAccount', 'SavAccount è un progetto di Saverio Morelli. Per qualsiasi domanda sui tuoi dati scrivi dalla pagina dei contatti di saveriomorelli.com.'],
    ['Quali dati conserviamo', 'Nome, cognome, indirizzi email e password (solo come impronta non reversibile). Se li indichi tu: nome visualizzato e data di nascita. Le impostazioni della verifica in due passaggi: la chiave dell’app di autenticazione è cifrata e i codici di recupero sono conservati solo come impronta.', 'Per la sicurezza: le sessioni aperte e un registro degli eventi, con il tipo di dispositivo e una parte dell’indirizzo IP. Per limitare i tentativi di accesso, per 24 ore, un’impronta con chiave dell’indirizzo IP e dell’email.'],
    ['A cosa servono', 'Solo a farti accedere e a proteggere l’account (esecuzione del servizio e interesse legittimo alla sicurezza). Nessuna pubblicità, nessuna profilazione, nessuna vendita di dati.'],
    ['Cosa ricevono i servizi', 'Un servizio riceve solo i dati che approvi nella pagina di consenso. Li puoi cambiare o interrompere in «Servizi collegati». Ogni servizio di norma ti conosce con un identificativo diverso. Ciò che un servizio ha già ricevuto è gestito secondo la sua informativa.'],
    ['Cookie e memoria del browser', 'Un solo cookie tecnico, per restare connesso: non è leggibile dagli script e dura fino a 30 giorni se lo chiedi. Nel browser restano tema e lingua scelti. Nessun cookie di terze parti. Nella pagina di consenso il logo di un servizio può essere caricato dal suo sito.'],
    ['Controllo delle password', 'Quando scegli una password verifichiamo che non compaia in furti noti, tramite Have I Been Pwned: vengono inviati solo i primi 5 caratteri di un’impronta della password, da cui non si può risalire ad essa né a te.'],
    ['Per quanto tempo', 'L’account finché non lo elimini; gli account non confermati 48 ore; il registro di sicurezza 90 giorni. Eliminando l’account i dati vengono cancellati subito; le copie di sicurezza del fornitore di hosting possono conservarli per il tempo della loro rotazione.'],
    ['Dove si trovano', 'Su server di Aruba S.p.A. Anche le email sono inviate tramite Aruba.'],
    ['I tuoi diritti', 'Dal profilo puoi correggere i dati, scaricarne una copia ed eliminare l’account. Puoi anche rivolgerti al Garante per la protezione dei dati personali.'],
  ] : [
    ['Who runs SavAccount', 'SavAccount is a project by Saverio Morelli. For any question about your data, write from the contact page of saveriomorelli.com.'],
    ['What we keep', 'First name, last name, email addresses and password (only as a one-way hash). If you provide them: display name and date of birth. The two-step verification settings: the key of the authenticator app is encrypted and recovery codes are kept only as hashes.', 'For security: open sessions and an event log, with the kind of device and part of the IP address. To limit sign-in attempts, for 24 hours, a keyed hash of the IP address and email.'],
    ['What for', 'Only to sign you in and protect the account (providing the service and legitimate interest in security). No advertising, no profiling, no sale of data.'],
    ['What services get', 'A service only gets the data you approve on the consent page. You can change or stop it under “Connected services”. Each service normally knows you by a different identifier. What a service already received is handled under its own notice.'],
    ['Cookies and browser storage', 'A single technical cookie, to keep you signed in: scripts cannot read it and it lasts up to 30 days if you ask. The browser also keeps the theme and language you chose. No third-party cookies. On the consent page, the logo of a service may be loaded from its site.'],
    ['Password check', 'When you choose a password we check that it does not appear in known leaks, through Have I Been Pwned: only the first 5 characters of a hash of the password are sent, from which neither it nor you can be found.'],
    ['For how long', 'The account until you delete it; unconfirmed accounts 48 hours; the security log 90 days. Deleting the account erases its data at once; the hosting provider’s backups may keep it until they rotate.'],
    ['Where', 'On servers of Aruba S.p.A. Email is sent through Aruba too.'],
    ['Your rights', 'From your profile you can correct your data, download a copy and delete the account. You can also contact your data protection authority.'],
  ]);
}

export function termsView(el) {
  doc(el, t('terms'), lang() === 'it' ? [
    ['Il servizio', 'SavAccount ti permette di accedere con un solo account ai servizi che lo supportano. È gratuito e offerto così com’è: cerchiamo di tenerlo sempre disponibile, ma non possiamo garantirlo.'],
    ['Il tuo account', 'I dati devono essere veri e gli indirizzi email tuoi. Custodisci la password e i codici di recupero. Un account è personale.'],
    ['Cosa non è permesso', 'Usare SavAccount per violare la legge, fingersi un’altra persona, aggirare le protezioni o disturbare il servizio. In questi casi l’account può essere sospeso.'],
    ['I servizi collegati', 'Ogni servizio è responsabile di come usa i dati che gli condividi, secondo i propri termini.'],
    ['Chiusura', 'Puoi eliminare l’account quando vuoi dal profilo. Se il progetto dovesse chiudere, sarai avvisato via email con anticipo.'],
  ] : [
    ['The service', 'SavAccount lets you sign in with a single account to the services that support it. It is free and provided as is: we try to keep it always available, but cannot guarantee it.'],
    ['Your account', 'Your data must be true and the email addresses yours. Keep your password and recovery codes safe. An account is personal.'],
    ['What is not allowed', 'Using SavAccount to break the law, impersonate someone, get around protections or disrupt the service. In these cases the account may be suspended.'],
    ['Connected services', 'Each service is responsible for how it uses the data you share with it, under its own terms.'],
    ['Closing', 'You can delete the account at any time from your profile. Should the project close, you will be told by email in advance.'],
  ]);
}

export function developersView(el) {
  const it = lang() === 'it', o = location.origin;
  const code = (s) => html`<pre><code>${s}</code></pre>`;
  render(el, html`<article class="doc"><h1>${t('developers')}</h1>
    <p>${it ? 'SavAccount è un provider OpenID Connect: si usa con qualsiasi libreria OIDC. Serve un client_id, creato da un amministratore in «Gestione servizi».' : 'SavAccount is an OpenID Connect provider: it works with any OIDC library. You need a client_id, created by an administrator under “Manage services”.'}</p>
    <h2>Discovery</h2>${code(`${o}/.well-known/openid-configuration`)}
    <h2>${it ? '1. Manda l’utente su SavAccount' : '1. Send the user to SavAccount'}</h2>
    ${code(`GET ${o}/authorize
  ?response_type=code
  &client_id=CLIENT_ID
  &redirect_uri=https://example.com/callback
  &scope=openid profile email
  &state=RANDOM&nonce=RANDOM
  &code_challenge=BASE64URL(SHA256(code_verifier))&code_challenge_method=S256`)}
    <p>${it ? 'PKCE (S256) è obbligatorio per tutti. Al ritorno verifica state e iss.' : 'PKCE (S256) is required for everyone. On return, check state and iss.'}</p>
    <h2>${it ? '2. Scambia il codice, dal server' : '2. Exchange the code, from the server'}</h2>
    ${code(`curl ${o}/oauth/token -u CLIENT_ID:CLIENT_SECRET \\
  -d grant_type=authorization_code -d code=CODE \\
  -d redirect_uri=https://example.com/callback -d code_verifier=VERIFIER`)}
    <p>${it ? 'Verifica l’ID token: firma RS256 (chiavi in /oauth/jwks), iss, aud, exp, nonce. Identifica l’utente con sub, mai con l’email: può cambiare.' : 'Check the ID token: RS256 signature (keys at /oauth/jwks), iss, aud, exp, nonce. Identify the user by sub, never by email: it can change.'}</p>
    <h2>Scope</h2><ul><li><code>openid</code> — sub</li><li><code>profile</code> — name, given_name, family_name, nickname, locale</li><li><code>email</code> — email, email_verified</li><li><code>birthdate</code> — birthdate</li><li><code>offline_access</code> — refresh token (${it ? '60 giorni, ruota a ogni uso' : '60 days, rotates at every use'})</li></ul></article>`);
}

export function notFoundView(el) {
  render(el, html`<section class="panel layered center"><sav-empty-state icon="search" heading="${t('not_found')}" text="${t('not_found_text')}" level="1"><sav-button href="/">${t('home')}</sav-button></sav-empty-state></section>`);
}
