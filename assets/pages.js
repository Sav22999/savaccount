// SavAccount — public pages: landing, privacy, terms, what's new, not found.
import { t } from './i18n.js';
import { html, render, lang, date, row } from './core.js';
import { CHANGES } from './changelog.js';

export function landingView(el) {
  const f = (icon, k) => html`<sav-card class="feature"><sav-icon name="${icon}"></sav-icon><sav-heading level="2" size="4" subtitle="${t(k + 't')}">${t(k)}</sav-heading></sav-card>`;
  render(el, html`<section class="hero"><div class="stack"><sav-heading level="1" class="hero-title">${t('tagline')}</sav-heading><p class="lead">${t('landing_text')}</p>
      <div class="actions start"><sav-button size="lg" href="/register">${t('register')}</sav-button><sav-button size="lg" appearance="outline" variant="neutral" href="/login">${t('login')}</sav-button></div></div>
      <div class="hero-art" aria-hidden="true"><img src="/assets/logo.svg" alt="" width="320" height="320"></div></section>
    <sav-grid min="14rem" gap="1.8rem" class="features">${f('shield-check', 'f2')}${f('badge-check', 'f1')}${f('at-sign', 'f3')}${f('eye', 'f4')}</sav-grid>`);
}

const doc = (el, title, sections) => render(el, html`<sav-container size="md" padding="none"><article class="doc"><sav-heading level="1" size="2" marker>${title}</sav-heading>${sections.map(([h, ...ps]) => html`<section><sav-heading level="2" size="3">${h}</sav-heading>${ps.map((p) => html`<p>${p}</p>`)}</section>`)}</article></sav-container>`);

export function privacyView(el) {
  doc(el, 'Privacy', lang() === 'it' ? [
    ['Chi gestisce SavAccount', 'SavAccount è un progetto di Saverio Morelli. Per qualsiasi domanda sui tuoi dati scrivi dalla pagina dei contatti di saveriomorelli.com.'],
    ['Quali dati conserviamo', 'Nome, cognome, indirizzi email e password (solo come impronta non reversibile). Se li indichi tu: nome visualizzato, data di nascita e immagine del profilo (la salviamo di nuovo come JPEG quadrato, senza i dati che il file conteneva, come la posizione). Le impostazioni della verifica in due passaggi: la chiave dell’app di autenticazione è cifrata e i codici di recupero sono conservati solo come impronta. Delle passkey conserviamo solo la chiave pubblica, il nome che scegli e le date di aggiunta e di ultimo uso: impronta digitale, volto e PIN restano sul tuo dispositivo e non ci arrivano mai.', 'Per la sicurezza: le sessioni aperte e un registro degli eventi, con il tipo di dispositivo e una parte dell’indirizzo IP. Per limitare i tentativi di accesso, per 24 ore, un’impronta con chiave dell’indirizzo IP e dell’email.'],
    ['A cosa servono', 'Solo a farti accedere e a proteggere l’account (esecuzione del servizio e interesse legittimo alla sicurezza). Nessuna pubblicità, nessuna profilazione, nessuna vendita di dati.'],
    ['Cosa ricevono i servizi', 'Un servizio riceve solo i dati che approvi nella pagina di consenso. Li puoi cambiare o interrompere in «Servizi collegati». Ogni servizio di norma ti conosce con un identificativo diverso. Ciò che un servizio ha già ricevuto è gestito secondo la sua informativa.', 'I servizi possono essere creati da qualsiasi utente: la pagina di consenso dice se un amministratore lo ha controllato. Chi crea un servizio è responsabile dei dati che riceve; SavAccount conserva di lui solo il collegamento al suo account.'],
    ['Cookie e memoria del browser', 'Un solo cookie tecnico, per restare connesso: non è leggibile dagli script e dura fino a 30 giorni se lo chiedi. Nel browser restano tema e lingua scelti. Nessun cookie di terze parti. Nella pagina di consenso il logo di un servizio può essere caricato dal suo sito.'],
    ['Controllo delle password', 'Quando scegli una password verifichiamo che non compaia in furti noti, tramite Have I Been Pwned: vengono inviati solo i primi 5 caratteri di un’impronta della password, da cui non si può risalire ad essa né a te.'],
    ['Per quanto tempo', 'L’account finché non lo elimini; gli account non confermati 48 ore; il registro di sicurezza 90 giorni. Eliminando l’account i dati vengono cancellati subito; le copie di sicurezza del fornitore di hosting possono conservarli per il tempo della loro rotazione.'],
    ['Dove si trovano', 'Su server di Aruba S.p.A. Anche le email sono inviate tramite Aruba.'],
    ['I tuoi diritti', 'Dal profilo puoi correggere i dati, scaricarne una copia ed eliminare l’account. Puoi anche rivolgerti al Garante per la protezione dei dati personali.'],
  ] : [
    ['Who runs SavAccount', 'SavAccount is a project by Saverio Morelli. For any question about your data, write from the contact page of saveriomorelli.com.'],
    ['What we keep', 'First name, last name, email addresses and password (only as a one-way hash). If you provide them: display name, date of birth and profile picture (we save it again as a square JPEG, without the data the file carried, like the location). The two-step verification settings: the key of the authenticator app is encrypted and recovery codes are kept only as hashes. For passkeys we keep only the public key, the name you choose and when it was added and last used: fingerprint, face and PIN stay on your device and never reach us.', 'For security: open sessions and an event log, with the kind of device and part of the IP address. To limit sign-in attempts, for 24 hours, a keyed hash of the IP address and email.'],
    ['What for', 'Only to sign you in and protect the account (providing the service and legitimate interest in security). No advertising, no profiling, no sale of data.'],
    ['What services get', 'A service only gets the data you approve on the consent page. You can change or stop it under “Connected services”. Each service normally knows you by a different identifier. What a service already received is handled under its own notice.', 'Services can be created by any user: the consent page says whether an administrator has checked it. Whoever creates a service is responsible for the data it receives; SavAccount only keeps the link to their account.'],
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
    ['Se crei un servizio', 'Chiedi solo i dati che ti servono, pubblica un’informativa privacy e non far credere di essere un altro servizio o SavAccount. I servizi che imitano altri, raccolgono dati con l’inganno o disturbano possono essere bloccati in ogni momento. Eliminando il tuo account vengono eliminati anche i tuoi servizi.'],
    ['Chiusura', 'Puoi eliminare l’account quando vuoi dal profilo. Se il progetto dovesse chiudere, sarai avvisato via email con anticipo.'],
  ] : [
    ['The service', 'SavAccount lets you sign in with a single account to the services that support it. It is free and provided as is: we try to keep it always available, but cannot guarantee it.'],
    ['Your account', 'Your data must be true and the email addresses yours. Keep your password and recovery codes safe. An account is personal.'],
    ['What is not allowed', 'Using SavAccount to break the law, impersonate someone, get around protections or disrupt the service. In these cases the account may be suspended.'],
    ['Connected services', 'Each service is responsible for how it uses the data you share with it, under its own terms.'],
    ['If you create a service', 'Ask only for the data you need, publish a privacy notice and do not pass yourself off as another service or as SavAccount. Services that imitate others, collect data by deceit or cause trouble can be blocked at any time. Deleting your account also deletes your services.'],
    ['Closing', 'You can delete the account at any time from your profile. Should the project close, you will be told by email in advance.'],
  ]);
}

const KINDS = [['new', 'sparkles'], ['better', 'circle-check'], ['fix', 'wrench']];

/** /changelog: the versions, newest first, their changes grouped by kind. */
export function changelogView(el) {
  const en = lang() === 'en' ? 2 : 1;
  render(el, html`<sav-container size="md" padding="none"><article class="doc changelog"><sav-heading level="1" size="2" marker subtitle="${t('changelog_text')}">${t('changelog')}</sav-heading>
    ${CHANGES.map((v, i) => html`<section id="v${v.version}"><div class="version-head"><sav-heading level="2" size="3">${t('version', { v: v.version })}</sav-heading>${i === 0 ? html`<sav-badge appearance="soft" variant="success">${t('current_version')}</sav-badge>` : ''}<time class="muted small" datetime="${v.date}">${date(v.date + 'T12:00:00Z')}</time></div>
      ${KINDS.filter(([k]) => v.changes.some((c) => c[0] === k)).map(([k, icon]) => html`<sav-heading level="3" size="5">${t('change_' + k)}</sav-heading>
        <sav-list appearance="plain" class="points">${v.changes.filter((c) => c[0] === k).map((c) => row({ icon, title: c[en] }))}</sav-list>`)}</section>`)}
  </article></sav-container>`);
}

export function notFoundView(el) {
  render(el, html`<sav-container size="sm"><sav-card><sav-empty-state icon="search" heading="${t('not_found')}" text="${t('not_found_text')}" level="1"><sav-button href="/">${t('home')}</sav-button></sav-empty-state></sav-card></sav-container>`);
}
