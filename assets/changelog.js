// SavAccount — what changed in each version, newest first. The first one is the version of the portal (in the footer).
// Each change: [kind, Italian, English]; kind: new, better, fix.

export const CHANGES = [
  {
    version: '1.4.4', date: '2026-12-20', changes: [
      ['fix', 'Un servizio che sta in una cartella di un sito più grande (per esempio un gioco di un portale) mostra la propria icona e non quella del sito: si cerca prima nella sua cartella, poi in quelle sopra.', 'A service that lives in a folder of a larger site (a game of a portal, for instance) shows its own icon and not the site’s: it is looked for in its folder first, then in the ones above.'],
    ],
  },
  {
    version: '1.4.3', date: '2026-12-20', changes: [
      ['better', 'Un servizio senza logo mostra l’icona del suo sito invece dell’iniziale, nella pagina di accesso e tra le app collegate. L’icona la prende SavAccount e la mostra dal proprio sito: il tuo browser non contatta il servizio né altri.', 'A service without a logo shows the icon of its website instead of its initial, on the sign-in page and among the connected apps. SavAccount fetches the icon and shows it from its own site: your browser contacts neither the service nor anyone else.'],
    ],
  },
  {
    version: '1.4.2', date: '2026-12-02', changes: [
      ['better', 'Con due o più indirizzi email, a ogni accesso a un servizio che chiede l’email scegli quale indirizzo ricevere (è già selezionato quello dell’ultima volta). La pagina dice se hai già autorizzato il servizio e con quale indirizzo, o se è la prima volta.', 'With two or more email addresses, every time you sign in to a service that asks for the email you choose which address it gets (the one of last time is already selected). The page says whether you already allowed the service and with which address, or whether it is the first time.'],
    ],
  },
  {
    version: '1.4.1', date: '2026-12-02', changes: [
      ['better', 'Accesso con codice QR: se il tuo account non ha la verifica in due passaggi, per approvare un nuovo dispositivo serve la password, così un link mandato da qualcun altro non basta. È chi approva a scegliere se il nuovo dispositivo resta connesso per 30 giorni.', 'Sign-in with a QR code: if your account has no two-step verification, approving a new device needs your password, so a link sent by someone else is not enough. The device that approves chooses whether the new one stays signed in for 30 days.'],
      ['better', 'Le app per telefono e computer (indirizzo di ritorno dell’app o di questo dispositivo) chiedono il consenso ogni volta: un’altra app sullo stesso dispositivo non può farsi dare l’accesso in silenzio. La pagina del consenso dice anche dove tornerai: il sito, l’app o un programma di questo dispositivo.', 'Phone and desktop apps (a return address of the app or of this device) ask for consent every time: another app on the same device cannot get access in silence. The consent page also says where you go back: the site, the app or a program on this device.'],
      ['fix', 'Un indirizzo con “$0” non può più cambiare il testo nascosto della pagina letto dai motori di ricerca.', 'An address with “$0” can no longer change the hidden text of the page read by search engines.'],
    ],
  },
  {
    version: '1.4.0', date: '2026-11-29', changes: [
      ['new', 'Accesso con codice QR: su un nuovo dispositivo inquadri il codice con un dispositivo su cui hai già effettuato l’accesso (o ne inserisci il codice breve) e confermi lì, senza scrivere email e password. Se la verifica in due passaggi è attiva, il nuovo dispositivo la chiede comunque.', 'Sign-in with a QR code: on a new device you scan the code with a device where you are already signed in (or enter its short code) and confirm there, without typing email and password. If two-step verification is on, the new device still asks for it.'],
      ['better', 'Chi approva vede dispositivo, indirizzo approssimativo e il codice che deve comparire sul nuovo schermo; il codice dura 3 minuti e vale una volta sola.', 'Whoever approves sees the device, the approximate address and the code the new screen must show; the code lasts 3 minutes and works only once.'],
    ],
  },
  {
    version: '1.3.0', date: '2026-11-26', changes: [
      ['new', 'Immagine del profilo (JPG, PNG o WebP fino a 5 MB), condivisa con i servizi insieme al profilo: la mostrano al posto delle iniziali.', 'Profile picture (JPG, PNG or WebP up to 5 MB), shared with services together with the profile: they show it instead of the initials.'],
      ['new', 'Cliccando sul numero di versione si apre questa pagina delle novità.', 'Clicking the version number opens this page of what’s new.'],
      ['better', 'Ogni servizio può avere fino a 20 indirizzi di ritorno e 20 di uscita (prima 10).', 'Each service can have up to 20 return and 20 sign-out addresses (10 before).'],
    ],
  },
  {
    version: '1.2.0', date: '2026-11-26', changes: [
      ['new', 'Passkey come verifica in due passaggi: impronta, volto o PIN del dispositivo, anche più di una per account.', 'Passkeys for two-step verification: fingerprint, face or device PIN, even several per account.'],
      ['new', 'Chi ha la verifica in due passaggi attiva può creare e gestire fino a cinque servizi da “I miei servizi”.', 'Anyone with two-step verification on can create and manage up to five services from “My services”.'],
      ['new', 'I servizi non ancora controllati mostrano l’avviso “Non verificato” nella pagina del consenso; gli amministratori possono verificarli o bloccarli.', 'Services not yet checked show a “Not verified” notice on the consent page; administrators can verify or block them.'],
      ['new', 'Il numero di versione nel piè di pagina.', 'The version number in the footer.'],
      ['fix', 'Il link Docs dell’intestazione si legge anche in modalità scura.', 'The Docs link of the header is readable in dark mode too.'],
      ['fix', '“I miei servizi” si apre correttamente anche dall’indirizzo diretto.', '“My services” opens correctly from its direct address too.'],
    ],
  },
  {
    version: '1.1.0', date: '2026-11-26', changes: [
      ['new', 'Pulsante “Continua con SavAccount” da mettere su altri siti, in molte lingue e in tema chiaro, scuro o con i colori del marchio.', 'A “Continue with SavAccount” button for other sites, in many languages and in light, dark or brand colours.'],
      ['new', 'Pagina Docs per chi vuole aggiungere SavAccount al proprio sito, con esempi per PHP, Node.js e app a pagina singola.', 'A Docs page for adding SavAccount to your site, with examples for PHP, Node.js and single-page apps.'],
      ['better', 'Tutto il portale usa i componenti SavComponents, uguale su computer, tablet e telefono.', 'The whole portal uses SavComponents, the same on computer, tablet and phone.'],
      ['better', 'Le parole interne dei componenti seguono la lingua scelta.', 'The words inside the components follow the chosen language.'],
      ['better', 'Selettore della lingua nell’intestazione.', 'Language picker in the header.'],
      ['better', 'Codici di recupero scaricabili in un file di testo.', 'Recovery codes can be downloaded as a text file.'],
      ['fix', 'Il codice QR dell’app di autenticazione è centrato.', 'The QR code of the authenticator app is centred.'],
    ],
  },
  {
    version: '1.0.0', date: '2026-11-24', changes: [
      ['new', 'Account con nome, cognome e più indirizzi email, ognuno verificato con un codice o un link.', 'Accounts with first name, last name and several email addresses, each verified with a code or a link.'],
      ['new', 'Verifica in due passaggi con un’app di autenticazione o un codice via email, più i codici di recupero.', 'Two-step verification with an authenticator app or a code by email, plus recovery codes.'],
      ['new', 'Accesso ai servizi con OpenID Connect: decidi cosa condividere, e ogni servizio ti conosce con un identificativo diverso.', 'Sign-in to services with OpenID Connect: you decide what to share, and each service knows you by a different identifier.'],
      ['new', 'Pagine per profilo, indirizzi, sicurezza, servizi collegati e attività, con esportazione ed eliminazione dei dati.', 'Pages for profile, addresses, security, connected services and activity, with data export and deletion.'],
      ['new', 'Pannello degli amministratori per i servizi e gli utenti.', 'Administrators’ panel for services and users.'],
    ],
  },
];

export const VERSION = CHANGES[0].version;
