<?php
/**
 * SavAccount — every page of the site is index.html (the app draws it with JavaScript). This file serves it with what
 * search engines, AI assistants and link previews need, page by page: title, description, canonical address, robots,
 * Open Graph (with the picture of tools/og.sh), structured data (schema.org) and, for whoever reads without JavaScript, the page in a few lines (<noscript>).
 * The public pages are indexed; sign-in, account and administration pages are not.
 * Italian when the browser prefers it, English otherwise (the app chooses the same way).
 */
declare(strict_types=1);

$base = 'https://www.savaccount.eu';
$path = '/' . trim((string)parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH), '/');
$it = str_starts_with(strtolower((string)($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '')), 'it');
$L = fn(string $i, string $e): string => $it ? $i : $e;
$h = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');

$tagline = $L('Un account. I tuoi servizi. I tuoi dati, alle tue condizioni.', 'One account. Your services. Your data, on your terms.');
$intro = $L('SavAccount ti fa accedere ai servizi che usi con un solo account, senza passare da Google, Microsoft o Apple. Decidi tu cosa condividere con ciascuno.',
    'SavAccount signs you in to the services you use with a single account, without going through Google, Microsoft or Apple. You decide what each one gets.');
$features = [
    [$L('Decidi cosa condividere', 'You choose what to share'), $L('Ogni servizio riceve solo ciò che approvi, e puoi cambiare idea quando vuoi.', 'Each service only gets what you approve, and you can change your mind at any time.')],
    [$L('Verifica in due passaggi', 'Two-step verification'), $L('Con una passkey (impronta, volto o PIN del dispositivo), un’app di autenticazione o un codice via email, più i codici di recupero.', 'With a passkey (fingerprint, face or device PIN), an authenticator app or a code by email, plus recovery codes.')],
    [$L('Più indirizzi, un account', 'Many addresses, one account'), $L('Associa tutte le tue email, sempre verificate, e scegli quale dare a ogni servizio.', 'Link all your email addresses, always verified, and pick which one each service gets.')],
    [$L('Nessun tracciamento', 'No tracking'), $L('Ogni servizio ti conosce con un identificativo diverso: non possono incrociare i dati.', 'Each service knows you by a different identifier: they cannot match your data.')],
];
$nav = [['/', 'SavAccount'], ['/docs', $L('Documentazione per sviluppatori', 'Documentation for developers')], ['/privacy', 'Privacy'], ['/terms', $L('Termini', 'Terms')], ['/logos', $L('Loghi', 'Logos')], ['/changelog', $L('Novità', 'What’s new')]];

// the public pages: [title, description, content without JavaScript]
$pages = [
    '/' => ['SavAccount — ' . $tagline, $intro, '<h1>SavAccount</h1><p><strong>' . $h($tagline) . '</strong></p><p>' . $h($intro) . '</p><ul>'
        . implode('', array_map(fn($f) => '<li><strong>' . $h($f[0]) . '</strong>: ' . $h($f[1]) . '</li>', $features)) . '</ul><p>'
        . $h($L('Gratuito, senza pubblicità, con i dati nell’Unione europea. Funziona con OpenID Connect: qualsiasi sito o app può aggiungere il pulsante «Continua con SavAccount».', 'Free, without adverts, with the data in the European Union. It works with OpenID Connect: any site or app can add the “Continue with SavAccount” button.')) . '</p>'],
    '/docs' => [$L('Collegare SavAccount al tuo sito o alla tua app', 'Connect SavAccount to your site or app') . ' · SavAccount',
        $L('Come aggiungere «Continua con SavAccount»: OpenID Connect con flusso code e PKCE, il pulsante pronto, esempi per siti senza server, PHP e Node.', 'How to add “Continue with SavAccount”: OpenID Connect with the code flow and PKCE, the ready-made button, examples for sites without a server, PHP and Node.'),
        '<h1>' . $h($L('Collegare SavAccount', 'Connect SavAccount')) . '</h1><p>' . $h($L('SavAccount è un provider OpenID Connect. Crea un servizio nel pannello per ricevere un client_id, poi usa il pulsante pronto o una qualsiasi libreria OpenID Connect.', 'SavAccount is an OpenID Connect provider. Create a service in the panel to get a client_id, then use the ready-made button or any OpenID Connect library.')) . '</p><ul>'
        . '<li>Discovery: <code>' . $base . '/.well-known/openid-configuration</code></li><li>' . $h($L('Flusso: authorization code con PKCE S256 (obbligatorio per tutti), indirizzi di ritorno esatti, refresh token a rotazione', 'Flow: authorization code with PKCE S256 (required for everyone), exact redirect addresses, rotating refresh tokens')) . '</li>'
        . '<li>Scope: openid, profile, email, birthdate, offline_access</li><li>' . $h($L('Identificativi diversi per ogni servizio (pairwise), firma RS256', 'A different identifier for each service (pairwise), RS256 signatures')) . '</li>'
        . '<li>' . $h($L('Pulsante:', 'Button:')) . ' <code>&lt;script src="' . $base . '/button/v1/savaccount.js"&gt;&lt;/script&gt;</code> + <code>&lt;savaccount-button client-id="…" redirect-uri="…" scope="openid profile email"&gt;</code></li>'
        . '<li>' . $h($L('Per fissare i byte esatti (Subresource Integrity) usa una versione congelata, per esempio', 'To pin the exact bytes (Subresource Integrity) use a frozen version, for example')) . ' <code>' . $base . '/button/1.0.0/savaccount.js</code> ' . $h($L('con integrity da', 'with the integrity from')) . ' <code>' . $base . '/button/1.0.0/integrity.json</code></li></ul>'],
    '/privacy' => [$L('Informativa privacy', 'Privacy notice') . ' · SavAccount', $L('Come SavAccount tratta i dati di chi lo usa: cosa conserva, per quanto, chi lo riceve e quali diritti hai.', 'How SavAccount handles the data of the people who use it: what it keeps, for how long, who gets it and your rights.'),
        '<h1>' . $h($L('Informativa privacy', 'Privacy notice')) . '</h1><p>' . $h($L('Il testo completo si legge con JavaScript attivo. In breve: nessuna pubblicità né tracciamento; ogni servizio riceve solo i dati che approvi; password e codici sono conservati solo come impronte; i dati restano nell’Unione europea e puoi scaricarli o eliminare l’account quando vuoi.', 'The full text needs JavaScript. In short: no adverts or tracking; each service only gets the data you approve; passwords and codes are kept only as hashes; the data stays in the European Union and you can download it or delete the account whenever you like.')) . '</p>'],
    '/terms' => [$L('Termini d’uso', 'Terms of use') . ' · SavAccount', $L('Le condizioni per usare SavAccount, come persona e come servizio collegato.', 'The conditions for using SavAccount, as a person and as a connected service.'),
        '<h1>' . $h($L('Termini d’uso', 'Terms of use')) . '</h1><p>' . $h($L('Il testo completo si legge con JavaScript attivo. Ha valore legale solo il testo in italiano.', 'The full text needs JavaScript. Only the Italian text is legally binding.')) . '</p>'],
    '/logos' => [$L('Uso del nome e del logo', 'Using the name and logo') . ' · SavAccount', $L('Come usare il nome, il logo e il pulsante di SavAccount: cosa puoi fare senza chiedere, cosa no, e i file da scaricare.', 'How to use the name, the logo and the button of SavAccount: what you can do without asking, what you cannot, and the files to download.'),
        '<h1>' . $h($L('Uso del nome e del logo', 'Using the name and logo')) . '</h1><p>' . $h($L('Puoi usare il nome e il logo di SavAccount, così come sono, per parlarne e per portare al servizio; non puoi modificarli, usarli per un tuo prodotto o far credere che SavAccount approvi il tuo servizio. Il testo completo e i file si leggono con JavaScript attivo.', 'You can use the name and logo of SavAccount, as they are, to talk about it and to lead people to the service; you cannot change them, use them for your own product or suggest that SavAccount endorses your service. The full text and the files need JavaScript.')) . '</p><p><a href="/assets/logo.svg">SVG</a> · <a href="/assets/logo-512.png">PNG</a></p>'],
    '/changelog' => [$L('Novità', 'What’s new') . ' · SavAccount', $L('Cosa è cambiato in ogni versione di SavAccount.', 'What changed in each version of SavAccount.'),
        '<h1>' . $h($L('Novità', 'What’s new')) . '</h1><p>' . $h($L('Cosa è cambiato in ogni versione di SavAccount (serve JavaScript per leggerlo).', 'What changed in each version of SavAccount (JavaScript is needed to read it).')) . '</p>'],
];
$public = isset($pages[$path]);
[$title, $desc, $body] = $pages[$path] ?? ['SavAccount', $intro, '<h1>SavAccount</h1><p>' . $h($intro) . '</p>'];
$url = $base . ($path === '/' ? '/' : $path);

$person = ['@type' => 'Person', '@id' => 'https://www.saveriomorelli.com/#person', 'name' => 'Saverio Morelli', 'url' => 'https://www.saveriomorelli.com/'];
$app = ['@type' => 'WebApplication', '@id' => "$base/#app", 'name' => 'SavAccount', 'url' => "$base/", 'description' => $intro, 'slogan' => $tagline,
    'applicationCategory' => 'SecurityApplication', 'operatingSystem' => 'Web', 'inLanguage' => ['it', 'en'], 'isAccessibleForFree' => true,
    'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'EUR'], 'featureList' => array_map(fn($f) => $f[0] . ': ' . $f[1], $features),
    'image' => "$base/assets/logo.svg", 'author' => $person, 'publisher' => $person];
$graph = [['@type' => 'WebSite', '@id' => "$base/#website", 'name' => 'SavAccount', 'url' => "$base/", 'inLanguage' => ['it', 'en'], 'publisher' => $person], $app];
if ($path === '/docs') $graph[] = ['@type' => 'TechArticle', 'headline' => $title, 'description' => $desc, 'url' => $url, 'about' => ['@id' => "$base/#app"], 'author' => $person, 'inLanguage' => $it ? 'it' : 'en'];

$head = '<title>' . $h($title) . '</title>' . "\n"
    . '  <meta name="description" content="' . $h($desc) . '">' . "\n"
    . ($public ? '  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">' . "\n  " . '<link rel="canonical" href="' . $h($url) . '">' . "\n"
        : '  <meta name="robots" content="noindex, follow">' . "\n")
    . '  <meta property="og:type" content="website">' . "\n" . '  <meta property="og:site_name" content="SavAccount">' . "\n"
    . '  <meta property="og:title" content="' . $h($title) . '">' . "\n" . '  <meta property="og:description" content="' . $h($desc) . '">' . "\n"
    . '  <meta property="og:url" content="' . $h($url) . '">' . "\n" . '  <meta property="og:locale" content="' . ($it ? 'it_IT' : 'en_GB') . '">' . "\n"
    . '  <meta property="og:image" content="' . $base . '/assets/og-' . ($it ? 'it' : 'en') . '.png?v=' . @filemtime(__DIR__ . '/assets/og-' . ($it ? 'it' : 'en') . '.png') . '">' . "\n"
    . '  <meta property="og:image:width" content="1200">' . "\n" . '  <meta property="og:image:height" content="630">' . "\n"
    . '  <meta property="og:image:alt" content="' . $h('SavAccount: ' . $tagline) . '">' . "\n"
    . '  <meta name="twitter:card" content="summary_large_image">' . "\n"
    . '  <link rel="alternate" type="text/markdown" href="/llms.txt" title="SavAccount for language models">' . "\n"
    . '  <script type="application/ld+json">' . json_encode(['@context' => 'https://schema.org', '@graph' => $graph], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . '</script>';
$noscript = '<noscript><main>' . $body . '<nav><ul>' . implode('', array_map(fn($n) => '<li><a href="' . $n[0] . '">' . $h($n[1]) . '</a></li>', $nav)) . '</ul></nav>'
    . '<p>' . $h($L('SavAccount ha bisogno di JavaScript per accedere e gestire l’account.', 'SavAccount needs JavaScript to sign in and manage the account.')) . '</p></main></noscript>';

$html = (string)file_get_contents(__DIR__ . '/index.html');
// callbacks, not replacement strings: the address is in $head, and a "$0" or "\1" in it must stay text
$html = preg_replace_callback('#<title>.*?</title>\s*<meta name="description" content="[^"]*">#s', fn() => $head, $html, 1);
$html = preg_replace_callback('#<noscript>.*?</noscript>#s', fn() => $noscript, $html, 1);
$html = preg_replace('#<html lang="[a-z]+"#', '<html lang="' . ($it ? 'it' : 'en') . '"', $html, 1);

// the security headers are the ones of index.html (.htaccess: FilesMatch for .html and page.php)
header('Content-Type: text/html; charset=utf-8');
header('Vary: Accept-Language');
if (!$public && !preg_match('#^/(login|register|forgot|reset|link|qr|authorize|logout|account|emails|security|apps|activity|services|admin|admin/users|developers)$#', $path)) http_response_code(404);
echo $html;
