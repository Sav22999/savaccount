// SavAccount — what changed in each version, newest first. The first one is the version of the portal (in the footer).
// Each change: [kind, Italian, English]; kind: new, better, fix.

export const CHANGES = [
  {
    version: '1.5.5', date: '2026-12-30', changes: [
      ['fix', 'Chi crea il suo account dentro un’app resta connesso anche dopo averla chiusa, come chi accede.', 'Who creates an account inside an app stays signed in after closing it too, as who signs in does.'],
    ],
  },
  {
    version: '1.5.4', date: '2026-12-30', changes: [
      ['new', 'Quando la pagina di accesso si apre dentro un’altra app e SavAccount è installata, un pulsante apre l’app SavAccount: accedi più facilmente, senza scrivere la password.', 'When the sign-in page opens inside another app and SavAccount is installed, a button opens the SavAccount app: you sign in more easily, without typing your password.'],
    ],
  },
  {
    version: '1.5.3', date: '2026-12-30', changes: [
      ['fix', 'Quando più app dello stesso sito usano lo stesso accesso, come i giochi di Illerom, vedi il nome e l’icona dell’app che lo chiede e non quelli di un’altra. Tra le app collegate c’è l’elenco di quelle per cui vale.', 'When several apps of the same site share one sign-in, like the games of Illerom, you see the name and the icon of the app that asks and not those of another one. The connected apps list the ones it covers.'],
    ],
  },
  {
    version: '1.5.2', date: '2026-12-30', changes: [
      ['fix', 'Dentro le app per iPhone la pagina dell’accesso non finisce più sotto l’orologio.', 'Inside the apps for iPhone the sign-in page no longer ends up under the clock.'],
    ],
  },
  {
    version: '1.5.1', date: '2026-12-30', changes: [
      ['better', 'Nell’app SavAccount l’accesso è la prima schermata, senza una freccia che non porta da nessuna parte, e una richiesta dice che poi torni all’app che l’ha fatta.', 'In the SavAccount app signing in is the first screen, without an arrow that leads nowhere, and a request says that you then go back to the app that made it.'],
      ['better', 'Tra i dispositivi connessi e nelle attività, l’app si riconosce con il suo nome.', 'Among the signed-in devices and in the activity, the app is shown with its name.'],
      ['fix', 'Con il testo molto grande le parole dei titoli e delle righe non si spezzano più.', 'With very large text the words of titles and rows are no longer broken.'],
    ],
  },
  {
    version: '1.5.0', date: '2026-12-30', changes: [
      ['better', 'Sul telefono «Continua con SavAccount» si apre come una schermata dell’app: niente intestazione né piè di pagina, campi grandi, il pulsante sempre a portata e Annulla per tornare al servizio.', 'On a phone “Continue with SavAccount” opens like a screen of the app: no header or footer, large fields, the button always within reach and Cancel to go back to the service.'],
      ['better', 'Sul telefono la richiesta di un servizio sta in poco spazio: con quale account accedi, cosa riceverà con i valori veri, e Rifiuta e Consenti sempre visibili in basso.', 'On a phone the request of a service takes little space: the account you are using, what the service will get with the real values, and Deny and Allow always in sight at the bottom.'],
      ['better', 'Tutto il sito è fatto anche per telefono e tablet: in alto solo Accedi e un menu, con documentazione, novità, loghi, tema e lingua, e ovunque pulsanti e righe grandi da toccare.', 'The whole site is made for phones and tablets too: at the top only Sign in and a menu, with docs, what’s new, logos, theme and language, and everywhere buttons and rows large enough to touch.'],
      ['better', 'Sul telefono la gestione dell’account è fatta come le impostazioni: una riga per ogni cosa, che si apre dal basso. Tema, lingua, novità e uscita sono nel menu della tua immagine, in alto.', 'On a phone your account works like the settings: a row for each thing, which opens from the bottom. Theme, language, what’s new and sign out are in the menu of your picture, at the top.'],
      ['better', 'Su tablet l’account ha le sezioni a sinistra e le righe a destra, e la scheda di accesso e quella di un servizio stanno nello schermo anche in orizzontale.', 'On a tablet your account has the sections on the left and the rows on the right, and the cards for signing in and for a service fit the screen on its side too.'],
      ['better', 'Documentazione, privacy, termini, loghi e novità si leggono meglio su telefono e tablet: l’indice è a portata, le tabelle non scorrono di lato, i file si scaricano con pulsanti grandi e le versioni passate sono chiuse.', 'Docs, privacy, terms, logos and what’s new read better on phones and tablets: the index is within reach, tables do not scroll sideways, files download with large buttons and past versions are closed.'],
      ['better', 'Creare un account sul telefono si fa in due passi brevi, e il gesto per tornare indietro riporta al passo precedente senza perdere ciò che hai scritto.', 'Creating an account on a phone takes two short steps, and the back gesture returns to the previous one without losing what you wrote.'],
      ['fix', 'Il codice suggerito dalla tastiera del telefono riempie tutte le caselle, e dopo un codice sbagliato si riparte dalla prima.', 'The code suggested by the keyboard of the phone fills all the boxes, and after a wrong code you start again from the first one.'],
      ['fix', 'Chi reimposta la password mentre accede a un servizio poi torna a quel servizio.', 'If you reset your password while signing in to a service, you then return to that service.'],
      ['fix', 'Nelle finestre strette l’indice della documentazione resta visibile mentre leggi.', 'In narrow windows the index of the docs stays in sight while you read.'],
      ['fix', 'Nella pagina dei loghi, con il tema scuro, la scritta sul riquadro azzurro si legge bene.', 'On the logos page, with the dark theme, the words on the blue tile can be read.'],
      ['fix', 'Su telefono e tablet le liste vuote mostrano la loro icona già dalla prima visita.', 'On phones and tablets empty lists show their icon from the first visit.'],
    ],
  },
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
