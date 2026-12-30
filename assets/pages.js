// SavAccount — public pages: landing, privacy, terms, logos, what's new, not found.
import { t } from './i18n.js';
import { html, render, $, $$, lang, date, row, tap } from './core.js';
import { phone, touch } from './phone.js';
import { CHANGES } from './changelog.js';

export function landingView(el) {
  const f = (icon, k) => html`<sav-card class="feature"><sav-icon name="${icon}"></sav-icon><sav-heading level="2" size="4" subtitle="${t(k + 't')}">${t(k)}</sav-heading></sav-card>`;
  render(el, html`<section class="hero"><div class="stack"><sav-heading level="1" class="hero-title">${t('tagline')}</sav-heading><p class="lead">${t('landing_text')}</p>
      <div class="actions start"><sav-button size="lg" href="/register">${t('register')}</sav-button><sav-button size="lg" appearance="outline" variant="neutral" href="/login">${t('login')}</sav-button></div></div>
      <div class="hero-art" aria-hidden="true"><img src="/assets/logo.svg" alt="" width="320" height="320"></div></section>
    <sav-grid min="14rem" gap="1.8rem" class="features big-only">${f('shield-check', 'f2')}${f('badge-check', 'f1')}${f('at-sign', 'f3')}${f('eye', 'f4')}</sav-grid>
    <sav-list class="rows features small-only">${[['shield-check', 'f2'], ['badge-check', 'f1'], ['at-sign', 'f3'], ['eye', 'f4']].map(([icon, k]) => tap({ still: true, icon, title: t(k), text: t(k + 's') }))}</sav-list>`);
}

/** A long text. Phones and tablets have its index at the top (not in the sheet that opens over a form). */
function doc(el, title, sections) {
  const index = touch.matches && !el.closest('sav-dialog') ? html`<sav-details class="index" ${phone.matches ? '' : html`open`}><span slot="summary">${t('contents')}</span><ol>${sections.map(([h], i) => html`<li><a href="#s${i + 1}">${h}</a></li>`)}</ol></sav-details>` : '';
  render(el, html`<sav-container size="md" padding="none"><article class="doc text"><sav-heading level="1" size="2" marker>${title}</sav-heading>${index}${sections.map(([h, ...ps], i) => html`<section id="s${i + 1}"><sav-heading level="2" size="3">${h}</sav-heading>${ps.map((p) => html`<p>${p}</p>`)}</section>`)}</article></sav-container>`);
  // the address follows, but the page stays one step of the history: the arrow of the bar still goes to the page before
  $$('.index a', el).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(history.state, '', a.hash); $(a.hash, el).scrollIntoView(); }));
  if (index && /^#s\d+$/.test(location.hash)) $(location.hash, el)?.scrollIntoView();
}

export function privacyView(el) {
  doc(el, 'Privacy', lang() === 'it' ? [
    ['Lingua', 'Ha valore legale solo il testo in italiano; la versione in inglese è una copia di cortesia.'],
    ['Titolare del trattamento', 'SavAccount è un progetto di Saverio Morelli, persona fisica, senza scopo commerciale, che è il titolare del trattamento. Per qualsiasi domanda sui tuoi dati, anche per esercitare i tuoi diritti, scrivi dalla pagina dei contatti di saveriomorelli.com. Questa informativa è resa ai sensi degli artt. 13 e 14 del Regolamento UE 2016/679 (GDPR) e del Codice privacy (D.Lgs. 196/2003).'],
    ['Quali dati conserviamo', 'Nome, cognome, indirizzi email e password (solo come impronta non reversibile). Se li indichi tu: nome visualizzato, data di nascita e immagine del profilo (la salviamo di nuovo come JPEG quadrato, senza i dati che il file conteneva, come la posizione). Le impostazioni della verifica in due passaggi: la chiave dell’app di autenticazione è cifrata e i codici di recupero sono conservati solo come impronta. Delle passkey conserviamo solo la chiave pubblica, il nome che scegli e le date di aggiunta e di ultimo uso: impronta digitale, volto e PIN restano sul tuo dispositivo e non ci arrivano mai.', 'Per la sicurezza: le sessioni aperte e un registro degli eventi, con il tipo di dispositivo e una parte dell’indirizzo IP. Per l’accesso con codice QR, per al massimo 3 minuti, il tipo di dispositivo e una parte dell’indirizzo IP di chi chiede di accedere, mostrati solo al dispositivo che lo approva. Per limitare i tentativi di accesso, per 24 ore, un’impronta con chiave dell’indirizzo IP e dell’email.'],
    ['A cosa servono e su quale base', 'Solo a farti accedere e a proteggere l’account: esecuzione del servizio che chiedi (art. 6.1.b GDPR) e legittimo interesse alla sicurezza (art. 6.1.f). La condivisione dei dati con un servizio avviene solo con il tuo consenso nella pagina di consenso (art. 6.1.a), che puoi revocare in qualsiasi momento in «Servizi collegati», senza effetti su quanto già condiviso. Nessuna pubblicità, nessuna profilazione, nessuna decisione basata unicamente su un trattamento automatizzato (art. 22), nessuna vendita di dati.', 'Nome, cognome, email e password sono necessari per creare l’account; gli altri dati sono facoltativi.', 'Solo per sicurezza e prevenzione degli abusi, un amministratore può consultare il registro degli eventi di un account (tipo di dispositivo e parte dell’indirizzo IP), nei limiti di queste finalità (art. 6.1.f GDPR). Ogni consultazione da parte di un amministratore è a sua volta registrata.'],
    ['Cosa ricevono i servizi', 'Un servizio riceve solo i dati che approvi nella pagina di consenso. Li puoi cambiare o interrompere in «Servizi collegati». Ogni servizio di norma ti conosce con un identificativo diverso. Ciò che un servizio ha già ricevuto è gestito secondo la sua informativa.', 'I servizi possono essere creati da qualsiasi utente: la pagina di consenso dice se un amministratore lo ha controllato. Chi crea un servizio è responsabile dei dati che riceve; SavAccount conserva di lui solo il collegamento al suo account.'],
    ['Cookie e memoria del browser', 'Un solo cookie tecnico, per restare connesso: non è leggibile dagli script e dura fino a 30 giorni se lo chiedi. Nel browser restano tema e lingua scelti. Nessun cookie di terze parti. Nella pagina di consenso il logo di un servizio può essere caricato dal suo sito.'],
    ['Controllo delle password', 'Quando scegli una password verifichiamo che non compaia in furti noti, tramite Have I Been Pwned: vengono inviati solo i primi 5 caratteri di un’impronta della password, da cui non si può risalire ad essa né a te.'],
    ['Per quanto tempo', 'L’account finché non lo elimini; gli account non confermati 48 ore; il registro di sicurezza 90 giorni. Eliminando l’account i dati vengono cancellati subito; le copie di sicurezza del fornitore di hosting possono conservarli per il tempo della loro rotazione.'],
    ['Dove si trovano e chi li riceve', 'Su server di Aruba S.p.A. (Italia), nell’Unione europea; anche le email sono inviate tramite Aruba, che agisce come responsabile del trattamento (art. 28 GDPR). I dati non vengono trasferiti fuori dall’Unione europea: al controllo delle password arriva solo un frammento di impronta, che non è un dato personale, e un servizio collegato riceve solo ciò che approvi, secondo la sua informativa.'],
    ['Età', 'Per creare un account servono almeno 14 anni; sotto, serve il consenso di chi esercita la responsabilità genitoriale (art. 8 GDPR e art. 2-quinquies del Codice privacy).'],
    ['I tuoi diritti', 'Hai diritto di accesso, rettifica, cancellazione, limitazione, portabilità e opposizione (artt. 15–22 GDPR). Dal profilo puoi correggere i dati, scaricarne una copia ed eliminare l’account; per tutto il resto scrivi dalla pagina dei contatti. Puoi presentare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it) o rivolgerti all’autorità giudiziaria.'],
  ] : [
    ['Language', 'Only the Italian text is legally binding; this English version is a courtesy copy.'],
    ['Controller', 'SavAccount is a non-commercial project by Saverio Morelli, a private individual, who is the controller. For any question about your data, including to exercise your rights, write from the contact page of saveriomorelli.com. This notice is given under arts. 13 and 14 of Regulation (EU) 2016/679 (GDPR) and the Italian Privacy Code (Legislative Decree 196/2003).'],
    ['What we keep', 'First name, last name, email addresses and password (only as a one-way hash). If you provide them: display name, date of birth and profile picture (we save it again as a square JPEG, without the data the file carried, like the location). The two-step verification settings: the key of the authenticator app is encrypted and recovery codes are kept only as hashes. For passkeys we keep only the public key, the name you choose and when it was added and last used: fingerprint, face and PIN stay on your device and never reach us.', 'For security: open sessions and an event log, with the kind of device and part of the IP address. For signing in with a QR code, for at most 3 minutes, the type of device and part of the IP address of whoever asks to sign in, shown only to the device that approves it. To limit sign-in attempts, for 24 hours, a keyed hash of the IP address and email.'],
    ['What for and on what basis', 'Only to sign you in and protect the account: providing the service you ask for (art. 6.1.b GDPR) and legitimate interest in security (art. 6.1.f). Data is shared with a service only with your consent on the consent page (art. 6.1.a), which you can withdraw at any time under “Connected services”, without affecting what was already shared. No advertising, no profiling, no decision based solely on automated processing (art. 22), no sale of data.', 'First name, last name, email and password are needed to create the account; anything else is optional.', 'Only for security and abuse prevention, an administrator may view an account’s event log (the kind of device and part of the IP address), limited to these purposes (art. 6.1.f GDPR). Each access by an administrator is itself logged.'],
    ['What services get', 'A service only gets the data you approve on the consent page. You can change or stop it under “Connected services”. Each service normally knows you by a different identifier. What a service already received is handled under its own notice.', 'Services can be created by any user: the consent page says whether an administrator has checked it. Whoever creates a service is responsible for the data it receives; SavAccount only keeps the link to their account.'],
    ['Cookies and browser storage', 'A single technical cookie, to keep you signed in: scripts cannot read it and it lasts up to 30 days if you ask. The browser also keeps the theme and language you chose. No third-party cookies. On the consent page, the logo of a service may be loaded from its site.'],
    ['Password check', 'When you choose a password we check that it does not appear in known leaks, through Have I Been Pwned: only the first 5 characters of a hash of the password are sent, from which neither it nor you can be found.'],
    ['For how long', 'The account until you delete it; unconfirmed accounts 48 hours; the security log 90 days. Deleting the account erases its data at once; the hosting provider’s backups may keep it until they rotate.'],
    ['Where and who receives it', 'On servers of Aruba S.p.A. (Italy), in the European Union; email is sent through Aruba too, acting as processor (art. 28 GDPR). Data is not transferred outside the European Union: the password check only gets a fragment of a hash, which is not personal data, and a connected service only gets what you approve, under its own notice.'],
    ['Age', 'You must be at least 14 to create an account; below that age, the consent of whoever holds parental responsibility is needed (art. 8 GDPR and art. 2-quinquies of the Italian Privacy Code).'],
    ['Your rights', 'You have the rights of access, rectification, erasure, restriction, portability and objection (arts. 15–22 GDPR). From your profile you can correct your data, download a copy and delete the account; for anything else write from the contact page. You can complain to the Italian data protection authority, the Garante per la protezione dei dati personali (www.garanteprivacy.it), or go to court.'],
  ]);
}

export function termsView(el) {
  doc(el, t('terms'), lang() === 'it' ? [
    ['Lingua', 'Ha valore legale solo il testo in italiano; la versione in inglese è una copia di cortesia e, in caso di differenze, prevale l’italiano.'],
    ['Chi fornisce il servizio', 'SavAccount è fornito da Saverio Morelli, persona fisica, gratuitamente e senza scopo commerciale. Contatti: la pagina dei contatti di saveriomorelli.com.'],
    ['Il servizio', 'SavAccount ti permette di accedere con un solo account ai servizi che lo supportano. È gratuito e offerto così com’è: cerchiamo di tenerlo sempre disponibile, ma non possiamo garantirlo. Per creare un account servono almeno 14 anni; sotto, serve il consenso di chi esercita la responsabilità genitoriale.'],
    ['Il tuo account', 'I dati devono essere veri e gli indirizzi email tuoi. Custodisci la password e i codici di recupero. Un account è personale.'],
    ['Cosa non è permesso', 'Usare SavAccount per violare la legge, fingersi un’altra persona, aggirare le protezioni o disturbare il servizio. In questi casi l’account può essere sospeso.'],
    ['Monitoraggio e sicurezza', 'Per mantenere il servizio sicuro e prevenire gli abusi, gli amministratori possono consultare il registro degli eventi di un account (ad esempio gli accessi, il tipo di dispositivo e parte dell’indirizzo IP). Queste consultazioni avvengono solo a tali fini e sono a loro volta registrate. Come trattiamo questi dati è spiegato nell’informativa privacy.'],
    ['I servizi collegati', 'Ogni servizio è responsabile di come usa i dati che gli condividi, secondo i propri termini.'],
    ['Se crei un servizio', 'Chiedi solo i dati che ti servono, pubblica un’informativa privacy e non far credere di essere un altro servizio o SavAccount. I servizi che imitano altri, raccolgono dati con l’inganno o disturbano possono essere bloccati in ogni momento. Eliminando il tuo account vengono eliminati anche i tuoi servizi.'],
    ['Ognuno risponde delle proprie azioni', 'SavAccount è uno strumento: chi lo usa, e chi crea un servizio, è l’unico responsabile delle proprie azioni e dei dati e contenuti che inserisce (nome, immagine del profilo, nome e logo di un servizio), anche verso terzi, e tiene indenne il fornitore dalle richieste di terzi che derivano dalla violazione di questi termini o della legge.'],
    ['Segnalazioni, moderazione e reclami', 'Chiunque può segnalare un servizio o un contenuto illecito dalla pagina dei contatti, indicando dove si trova, perché lo ritiene illecito, nome ed email, e che la segnalazione è fatta in buona fede (art. 16 del Regolamento UE 2022/2065, Digital Services Act). Le decisioni sono prese da persone; chi è interessato da una sospensione o da un blocco ne riceve la motivazione (art. 17) e può contestarla gratuitamente dalla stessa pagina entro sei mesi, oppure rivolgersi a un organismo di risoluzione extragiudiziale certificato (art. 21) o all’autorità giudiziaria. La pagina dei contatti è anche il punto di contatto per le autorità e per gli utenti (artt. 11 e 12), in italiano o in inglese.'],
    ['Responsabilità', 'Nei limiti consentiti dalla legge, il fornitore non risponde dei contenuti e delle azioni degli utenti e dei servizi collegati, né dei danni derivanti dall’uso o dall’indisponibilità del servizio. Restano salvi i casi di dolo o colpa grave e i diritti che la legge riconosce ai consumatori.'],
    ['Chiusura', 'Puoi eliminare l’account quando vuoi dal profilo. Se il progetto dovesse chiudere, sarai avvisato via email con anticipo.'],
    ['Modifiche e legge applicabile', 'I termini possono cambiare; le modifiche importanti vengono comunicate. Si applica la legge italiana; per i consumatori resta competente il giudice del luogo di residenza o domicilio.'],
  ] : [
    ['Language', 'Only the Italian text is legally binding; this English version is a courtesy copy and, if the two differ, the Italian text prevails.'],
    ['Who provides the service', 'SavAccount is provided by Saverio Morelli, a private individual, free of charge and on a non-commercial basis. Contact: the contact page of saveriomorelli.com.'],
    ['The service', 'SavAccount lets you sign in with a single account to the services that support it. It is free and provided as is: we try to keep it always available, but cannot guarantee it. You must be at least 14 to create an account; below that age, the consent of whoever holds parental responsibility is needed.'],
    ['Your account', 'Your data must be true and the email addresses yours. Keep your password and recovery codes safe. An account is personal.'],
    ['What is not allowed', 'Using SavAccount to break the law, impersonate someone, get around protections or disrupt the service. In these cases the account may be suspended.'],
    ['Monitoring and security', 'To keep the service safe and prevent abuse, administrators may view an account’s event log (for example sign-ins, the kind of device and part of the IP address). These accesses happen only for those purposes and are themselves logged. How we handle this data is explained in the privacy notice.'],
    ['Connected services', 'Each service is responsible for how it uses the data you share with it, under its own terms.'],
    ['If you create a service', 'Ask only for the data you need, publish a privacy notice and do not pass yourself off as another service or as SavAccount. Services that imitate others, collect data by deceit or cause trouble can be blocked at any time. Deleting your account also deletes your services.'],
    ['Everyone answers for their own actions', 'SavAccount is a tool: whoever uses it, and whoever creates a service, is solely responsible for their own actions and for the data and content they put in (name, profile picture, name and logo of a service), also towards third parties, and holds the provider harmless from third-party claims arising from breaches of these terms or of the law.'],
    ['Reports, moderation and complaints', 'Anyone can report an illegal service or content from the contact page, saying where it is, why they consider it illegal, their name and email, and that the report is made in good faith (art. 16 of Regulation (EU) 2022/2065, the Digital Services Act). Decisions are taken by people; whoever is affected by a suspension or a block gets the reasons (art. 17) and can challenge them free of charge from the same page within six months, or turn to a certified out-of-court dispute settlement body (art. 21) or to the courts. The contact page is also the point of contact for the authorities and the users (arts. 11 and 12), in Italian or English.'],
    ['Liability', 'Within the limits allowed by law, the provider is not liable for the content and actions of users and connected services, nor for damage arising from the use or unavailability of the service. Cases of wilful misconduct or gross negligence and the rights the law gives to consumers are not affected.'],
    ['Closing', 'You can delete the account at any time from your profile. Should the project close, you will be told by email in advance.'],
    ['Changes and governing law', 'These terms may change; important changes are announced. Italian law applies; for consumers, the court of their place of residence or domicile remains competent.'],
  ]);
}

const KINDS = [['new', 'sparkles'], ['better', 'circle-check'], ['fix', 'wrench']];

/** /changelog: the versions, newest first, their changes grouped by kind. */
export function changelogView(el) {
  const en = lang() === 'en' ? 2 : 1;
  const changes = (v) => KINDS.filter(([k]) => v.changes.some((c) => c[0] === k)).map(([k, icon]) => html`<sav-heading level="3" size="5">${t('change_' + k)}</sav-heading>
        <sav-list appearance="plain" class="points">${v.changes.filter((c) => c[0] === k).map((c) => row({ icon, title: c[en] }))}</sav-list>`);
  const day = (v) => html`<time class="muted small" datetime="${v.date}">${date(v.date + 'T12:00:00Z')}</time>`;
  // phones and tablets: the version of today open, the others closed under their number
  const closed = (v) => html`<sav-details appearance="plain" id="v${v.version}"><span slot="summary" class="version-head">${t('version', { v: v.version })}${day(v)}</span>${changes(v)}</sav-details>`;
  render(el, html`<sav-container size="md" padding="none"><article class="doc changelog"><sav-heading level="1" size="2" marker subtitle="${t('changelog_text')}">${t('changelog')}</sav-heading>
    ${CHANGES.map((v, i) => (i && touch.matches ? closed(v) : html`<section id="v${v.version}"><div class="version-head"><sav-heading level="2" size="3">${t('version', { v: v.version })}</sav-heading>${i === 0 ? html`<sav-badge appearance="soft" variant="success">${t('current_version')}</sav-badge>` : ''}${day(v)}</div>
      ${changes(v)}</section>`))}
  </article></sav-container>`);
}

export function notFoundView(el) {
  render(el, html`<sav-container size="sm"><sav-card><sav-empty-state icon="search" heading="${t('not_found')}" text="${t('not_found_text')}" level="1"><sav-button href="/">${t('home')}</sav-button></sav-empty-state></sav-card></sav-container>`);
}

/** /logos: how the name, the logo and the button can be used, and their files. */
export function logosView(el) {
  const it = lang() === 'it';
  const rules = it ? [
    ['Puoi, senza chiedere', ['Usarli per parlare di SavAccount: articoli, recensioni, guide, video, presentazioni, lezioni ed elenchi di servizi.', 'Usarli per portare a SavAccount, alle sue pagine o alla sua documentazione.', 'Usare il pulsante «Continua con SavAccount» sul tuo sito o nella tua app, come spiega la documentazione.', 'Usare il logo così com’è, scaricandolo da questa pagina.']],
    ['Non puoi', ['Modificare il logo o il pulsante: colori, proporzioni, rotazione, ritagli, ombre o altri effetti, parti o parole aggiunte o tolte.', 'Usare il nome o il logo, o uno simile che possa confondere, per un tuo prodotto, servizio, account, app o dominio.', 'Far credere che SavAccount o Saverio Morelli gestisca, sostenga o approvi il tuo servizio, o collabori con te, se non è così.', 'Usarli su oggetti da vendere (magliette, adesivi, gadget) o nella pubblicità, senza un permesso scritto.', 'Usarli in contenuti illeciti, ingannevoli o offensivi, e in particolare per pagine che imitano quella di accesso.']],
    ['Se modifichi il codice', ['Una versione modificata deve avere un nome e un logo diversi e dire chiaramente che non è SavAccount. Puoi scrivere che è basata su SavAccount, con un collegamento.']],
    ['Altri usi', ['Per tutto ciò che queste regole non prevedono, scrivi prima dalla pagina dei contatti. Il permesso di usare il nome e il logo può essere revocato a chi non rispetta queste regole.']],
  ] : [
    ['You can, without asking', ['Use them to talk about SavAccount: articles, reviews, guides, videos, presentations, lessons and lists of services.', 'Use them to lead people to SavAccount, its pages or its documentation.', 'Use the “Continue with SavAccount” button on your site or in your app, as the documentation explains.', 'Use the logo as it is, downloading it from this page.']],
    ['You cannot', ['Change the logo or the button: colours, proportions, rotation, cropping, shadows or other effects, parts or words added or removed.', 'Use the name or the logo, or a confusingly similar one, for your own product, service, account, app or domain.', 'Suggest that SavAccount or Saverio Morelli runs, supports or endorses your service, or works with you, when that is not so.', 'Use them on goods for sale (T-shirts, stickers, gadgets) or in advertising without written permission.', 'Use them in unlawful, misleading or offensive content, and above all on pages that imitate the sign-in page.']],
    ['If you change the code', ['A modified version must have a different name and logo and say clearly that it is not SavAccount. You can write that it is based on SavAccount, with a link.']],
    ['Other uses', ['For anything these rules do not cover, write first from the contact page. Permission to use the name and the logo can be withdrawn from anyone who does not follow these rules.']],
  ];
  render(el, html`<sav-container size="md" padding="none"><article class="doc logos-page"><sav-heading level="1" size="2" marker>${t('logos')}</sav-heading>
    <p>${it ? 'Il nome e il logo di SavAccount, e il pulsante «Continua con SavAccount», appartengono a Saverio Morelli. Queste regole dicono come puoi usarli.' : 'The name and logo of SavAccount, and the “Continue with SavAccount” button, belong to Saverio Morelli. These rules say how you can use them.'}</p>
    ${rules.map(([h, items]) => html`<section><sav-heading level="2" size="3">${h}</sav-heading>${items.length === 1 ? html`<p>${items[0]}</p>` : html`<ul>${items.map((x) => html`<li>${x}</li>`)}</ul>`}</section>`)}
    <div class="brand-sheet" aria-busy="true"></div>
    <p class="muted small">${it ? 'Ultimo aggiornamento: 6 dicembre 2026' : 'Last updated: 6 December 2026'}</p>
  </article></sav-container>`);
  // versions, colours, typeface, space, correct and wrong uses: the same sheet as on the logos pages of the other projects
  const box = el.querySelector('.brand-sheet');
  fetch(`/assets/brand/sheet-${it ? 'it' : 'en'}.html`).then((r) => (r.ok ? r.text() : '')).then((x) => { box.innerHTML = x; box.removeAttribute('aria-busy');
    // phones and tablets: the files to download are buttons under the words, which lose the dot between them
    if (touch.matches) $$('.bk-tile figcaption', box).forEach((f) => { const n = f.firstChild; if (f.children.length && n.nodeType === 3) n.data = n.data.replace(/\s*·\s*$/, ''); });
  }).catch(() => box.removeAttribute('aria-busy'));
}
