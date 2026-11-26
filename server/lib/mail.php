<?php
/**
 * SavAccount — outgoing email (Italian and English). Messages leave after the JSON answer.
 * Settings: $mail_config in credentials.php. With $debug on and SAVACCOUNT_MAIL_DUMP set, messages are written to that
 * file instead (tests). Codes and links are never written to the error log.
 */

declare(strict_types=1);

require_once __DIR__ . '/smtp.php';

function mail_dump(): string
{
    return cfg('debug') ? (string)getenv('SAVACCOUNT_MAIL_DUMP') : '';
}

function mail_ready(): bool
{
    return mail_dump() !== '' || is_array(cfg('mail'));
}

function queue_mail(string $to, string $name, string $subject, string $html, string $text): void
{
    if (!isset($GLOBALS['sva_mail_queue'])) {
        $GLOBALS['sva_mail_queue'] = [];
        register_shutdown_function(function () {
            ignore_user_abort(true);
            @set_time_limit(60);
            $queue = $GLOBALS['sva_mail_queue'];
            if (mail_dump() !== '') {
                foreach ($queue as $m) file_put_contents(mail_dump(), json_encode($m) . "\n", FILE_APPEND | LOCK_EX);
                return;
            }
            foreach (smtp_send_all(cfg('mail'), $queue) as $i => $r) {
                if (!$r['ok']) error_log('SavAccount mail #' . $i . ' not sent: ' . $r['error']);
            }
        });
    }
    $logo = __DIR__ . '/mail-logo.png';
    $GLOBALS['sva_mail_queue'][] = compact('to', 'name', 'subject', 'html', 'text') + [
        'headers' => ['Auto-Submitted: auto-generated', 'X-Auto-Response-Suppress: All'],
        'inline' => is_file($logo) ? [['id' => MAIL_LOGO_ID, 'type' => 'image/png', 'name' => 'savaccount.png', 'file' => $logo]] : [],
    ];
}

/** Words of each message: [subject, title, paragraphs, button]. {x} are variables; they are escaped in the HTML part. */
function mail_words(string $kind, string $locale): array
{
    $valid = CODE_MINUTES;
    $it = [
        'register' => ['{code} è il tuo codice SavAccount', 'Conferma il tuo indirizzo', ['Ciao {name},', 'per completare la creazione del tuo SavAccount inserisci questo codice:', '{CODE}', "Oppure usa il pulsante qui sotto: ti verrà chiesta la password che hai scelto. Codice e link valgono $valid minuti.", 'Se non hai chiesto tu di creare un account, ignora questa email: senza conferma verrà eliminato.'], 'Conferma indirizzo'],
        'already' => ['Hai già un SavAccount', 'Hai già un SavAccount', ['Ciao {name},', 'qualcuno (forse tu) ha provato a creare un SavAccount con questo indirizzo, che è già associato al tuo. Puoi accedere, o reimpostare la password se non la ricordi.', 'Se non sei stato tu, non devi fare nulla.'], 'Accedi'],
        'email' => ['{code} è il codice per confermare il tuo indirizzo', 'Conferma il nuovo indirizzo', ['Ciao {name},', 'per aggiungere questo indirizzo al tuo SavAccount inserisci questo codice:', '{CODE}', "Oppure usa il pulsante dal browser in cui hai effettuato l’accesso. Codice e link valgono $valid minuti.", 'Se non sei stato tu, ignora questa email.'], 'Conferma indirizzo'],
        'email_taken' => ['Indirizzo già associato a un SavAccount', 'Indirizzo già in uso', ['Qualcuno (forse tu) ha provato ad aggiungere questo indirizzo a un altro SavAccount, ma è già associato a uno. Per spostarlo, rimuovilo prima dall’account attuale.', 'Se non sei stato tu, non devi fare nulla.'], ''],
        'reset' => ['{code} è il codice per la nuova password', 'Scegli una nuova password', ['Ciao {name},', 'è stata chiesta una nuova password per il tuo SavAccount. Inserisci questo codice:', '{CODE}', "Oppure usa il pulsante qui sotto. Codice e link valgono $valid minuti.", 'Se non sei stato tu, ignora questa email: la password non cambia.'], 'Scegli la password'],
        'mfa' => ['{code} è il tuo codice di verifica', 'Codice di verifica', ['Ciao {name},', 'usa questo codice per completare la verifica in due passaggi:', '{CODE}', "Vale $valid minuti. Non comunicarlo a nessuno: SavAccount non te lo chiederà mai.", 'Se non stai accedendo tu, qualcuno conosce la tua password: cambiala subito.'], ''],
        'new_login' => ['Nuovo accesso al tuo SavAccount', 'Nuovo accesso', ['Ciao {name},', 'è stato effettuato un accesso da un dispositivo che non riconosciamo.', 'Se non sei stato tu, cambia la password e termina le altre sessioni.'], 'Controlla la sicurezza'],
        'password_changed' => ['La password del tuo SavAccount è cambiata', 'Password cambiata', ['Ciao {name},', 'la password del tuo SavAccount è stata appena cambiata e le altre sessioni sono state chiuse.', 'Se non sei stato tu, reimpostala subito.'], 'Reimposta la password'],
        'security' => ['Modifica alla sicurezza del tuo SavAccount', 'Modifica alla sicurezza', ['Ciao {name},', '{what}', 'Se non sei stato tu, cambia la password e controlla le impostazioni di sicurezza.'], 'Controlla la sicurezza'],
        'deleted' => ['Il tuo SavAccount è stato eliminato', 'Account eliminato', ['Ciao {name},', 'il tuo SavAccount e i suoi dati sono stati eliminati, come richiesto. I servizi che usavi potrebbero conservare dati propri: per quelli rivolgiti a loro.'], ''],
    ];
    $en = [
        'register' => ['{code} is your SavAccount code', 'Confirm your address', ['Hi {name},', 'to finish creating your SavAccount, enter this code:', '{CODE}', "Or use the button below: you will be asked for the password you chose. Code and link work for $valid minutes.", 'If you did not ask to create an account, ignore this email: without confirmation it will be deleted.'], 'Confirm address'],
        'already' => ['You already have a SavAccount', 'You already have a SavAccount', ['Hi {name},', 'someone (maybe you) tried to create a SavAccount with this address, which already belongs to yours. You can sign in, or reset your password if you forgot it.', 'If it was not you, there is nothing to do.'], 'Sign in'],
        'email' => ['{code} is the code to confirm your address', 'Confirm the new address', ['Hi {name},', 'to add this address to your SavAccount, enter this code:', '{CODE}', "Or use the button from the browser where you are signed in. Code and link work for $valid minutes.", 'If it was not you, ignore this email.'], 'Confirm address'],
        'email_taken' => ['Address already linked to a SavAccount', 'Address already in use', ['Someone (maybe you) tried to add this address to another SavAccount, but it already belongs to one. To move it, remove it from its current account first.', 'If it was not you, there is nothing to do.'], ''],
        'reset' => ['{code} is the code for your new password', 'Choose a new password', ['Hi {name},', 'a new password was requested for your SavAccount. Enter this code:', '{CODE}', "Or use the button below. Code and link work for $valid minutes.", 'If it was not you, ignore this email: your password does not change.'], 'Choose the password'],
        'mfa' => ['{code} is your verification code', 'Verification code', ['Hi {name},', 'use this code to complete two-step verification:', '{CODE}', "It works for $valid minutes. Do not share it: SavAccount will never ask you for it.", 'If you are not signing in, someone knows your password: change it now.'], ''],
        'new_login' => ['New sign-in to your SavAccount', 'New sign-in', ['Hi {name},', 'there was a sign-in from a device we do not recognise.', 'If it was not you, change your password and end the other sessions.'], 'Check security'],
        'password_changed' => ['Your SavAccount password has changed', 'Password changed', ['Hi {name},', 'the password of your SavAccount has just been changed and the other sessions were closed.', 'If it was not you, reset it now.'], 'Reset password'],
        'security' => ['Security change on your SavAccount', 'Security change', ['Hi {name},', '{what}', 'If it was not you, change your password and check the security settings.'], 'Check security'],
        'deleted' => ['Your SavAccount has been deleted', 'Account deleted', ['Hi {name},', 'your SavAccount and its data have been deleted, as requested. The services you used may keep data of their own: ask them about it.'], ''],
    ];
    return ($locale === 'it' ? $it : $en)[$kind];
}

function security_words(string $what, string $locale): string
{
    $w = [
        'totp_on' => ['La verifica con app di autenticazione è stata attivata.', 'Verification with an authenticator app was turned on.'],
        'totp_off' => ['La verifica con app di autenticazione è stata disattivata.', 'Verification with an authenticator app was turned off.'],
        'email2fa_on' => ['La verifica in due passaggi via email è stata attivata.', 'Two-step verification by email was turned on.'],
        'email2fa_off' => ['La verifica in due passaggi via email è stata disattivata.', 'Two-step verification by email was turned off.'],
        'passkey_on' => ['È stata aggiunta una passkey.', 'A passkey was added.'],
        'passkey_off' => ['È stata rimossa una passkey.', 'A passkey was removed.'],
        'recovery_new' => ['Sono stati generati nuovi codici di recupero; i precedenti non valgono più.', 'New recovery codes were generated; the old ones no longer work.'],
        'recovery_used' => ['È stato usato un codice di recupero per accedere.', 'A recovery code was used to sign in.'],
        'email_added' => ['È stato aggiunto un nuovo indirizzo email.', 'A new email address was added.'],
        'email_removed' => ['È stato rimosso un indirizzo email.', 'An email address was removed.'],
        'email_primary' => ['È cambiato l’indirizzo email principale.', 'The primary email address was changed.'],
    ];
    return $w[$what][$locale === 'it' ? 0 : 1];
}

/** Messages that report something done on the account: they also say when, with which device and from where. */
const MAIL_WITH_DETAILS = ['mfa', 'new_login', 'password_changed', 'security'];
const MAIL_LOGO_ID = 'logo@savaccount.eu';

function mail_details(string $kind, string $locale): array
{
    if (!in_array($kind, MAIL_WITH_DETAILS, true)) return [];
    $it = $locale === 'it';
    $now = new DateTime('now', new DateTimeZone($it ? 'Europe/Rome' : 'UTC'));
    return array_filter([
        $it ? 'Quando' : 'When' => $now->format($it ? 'd/m/Y, H:i' : 'Y-m-d, H:i') . ($it ? ' (ora italiana)' : ' UTC'),
        $it ? 'Dispositivo' : 'Device' => device_label(),
        $it ? 'Indirizzo IP' : 'IP address' => ip_short(),
    ], fn($v) => $v !== '' && strpos($v, '0.0.0.') !== 0);
}

/**
 * The page of every message. Tables and inline styles, because that is what email programs understand; the few classes
 * are only for dark mode and phones. The logo travels inside the message (cid:), so opening it contacts no server.
 * $parts: rows of already escaped HTML. $note: the closing remark, smaller and set apart.
 */
function mail_page(string $locale, string $title, string $preview, array $parts, string $note, bool $alert): string
{
    $it = $locale === 'it';
    $site = e((string)cfg('site'));
    $font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    $accent = $alert ? '#e8a20c' : '#66cbff';
    $plate = $alert ? '#f8e7c1' : '#d3effe';
    $links = [["$site/privacy", 'Privacy'], ["$site/terms", $it ? 'Termini' : 'Terms'], ["$site/security", $it ? 'Sicurezza' : 'Security']];
    $nav = implode(' &nbsp;·&nbsp; ', array_map(fn($l) => '<a href="' . $l[0] . '" class="muted" style="color:#5f6880;text-decoration:underline">' . $l[1] . '</a>', $links));
    $foot = $it ? 'Ricevi questa email perché questo indirizzo è stato usato su SavAccount. È un messaggio automatico: non rispondere.'
        : 'You get this email because this address was used on SavAccount. It is an automatic message: please do not reply.';
    return '<!DOCTYPE html><html lang="' . $locale . '"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no">'
        . '<title>' . e($title) . '</title><style>'
        . 'a{color:#0b5c85}'
        . '@media (max-width:520px){.card{padding:26px 20px!important}.code{font-size:30px!important;letter-spacing:6px!important;padding-left:6px!important}.title{font-size:22px!important}}'
        . '@media (prefers-color-scheme:dark){.page{background:#0f121b!important}.card{background:#171b27!important;border-color:' . $accent . ' #2a3042 #2a3042!important;box-shadow:8px 8px 0 ' . ($alert ? '#3a3018' : '#1c3647') . '!important}'
        . '.text,.title,.word{color:#e8ebf3!important}.muted{color:#9aa2b8!important}.codebox{background:#12293a!important}.code{color:#bfe8ff!important}.line{border-color:#2a3042!important}.url{color:#8fd8ff!important}}'
        . '</style></head>'
        . '<body class="page" style="margin:0;padding:0;background:#f6f7fb;-webkit-text-size-adjust:100%">'
        . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">' . e($preview) . str_repeat('&#847;&zwnj;&nbsp;', 60) . '</div>'
        . '<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f7fb"><tr><td align="center" style="padding:34px 18px 28px">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;width:100%">'
        // logo and name
        . '<tr><td style="padding:0 0 20px"><a href="' . $site . '" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
        . '<td style="padding-right:12px"><img src="cid:' . MAIL_LOGO_ID . '" width="48" height="48" alt="" style="display:block;border:0;width:48px;height:48px"></td>'
        . '<td class="word" style="' . $font . ';font-size:23px;letter-spacing:-.3px;color:#1a1f2e">Sav<b>Account</b></td></tr></table></a></td></tr>'
        // card
        . '<tr><td class="card" style="background:#ffffff;border:1px solid #e2e5ee;border-top:5px solid ' . $accent . ';box-shadow:8px 8px 0 ' . $plate . ';padding:32px 34px">'
        . '<h1 class="title" style="margin:0 0 18px;' . $font . ';font-size:25px;line-height:1.2;letter-spacing:-.4px;font-weight:800;color:#1a1f2e">' . e($title) . '</h1>'
        . '<div class="text" style="' . $font . ';font-size:16px;line-height:1.55;color:#1a1f2e">' . implode('', $parts) . '</div>'
        . ($note === '' ? '' : '<div class="muted line" style="margin-top:26px;padding-top:18px;border-top:1px solid #e2e5ee;' . $font . ';font-size:14px;line-height:1.5;color:#5f6880">' . $note . '</div>')
        . '</td></tr>'
        // foot
        . '<tr><td class="muted" style="padding:28px 2px 0;' . $font . ';font-size:12px;line-height:1.6;color:#5f6880">' . e($foot) . '<br>' . $nav . '</td></tr>'
        . '</table></td></tr></table></body></html>';
}

/** Sends one of the messages above. $url: where the button goes. */
function send_mail(string $kind, string $to, string $locale, array $vars = [], string $url = ''): void
{
    [$subject, $title, $paragraphs, $button] = mail_words($kind, $locale);
    $vars += ['name' => '', 'code' => ''];
    $fill = fn(string $s): string => preg_replace_callback('/\{([a-z]+)\}/', fn($m) => (string)($vars[$m[1]] ?? ''), $s);
    $note = count($paragraphs) > 1 && $kind !== 'deleted' ? $fill((string)array_pop($paragraphs)) : '';
    $greeting = strpos($paragraphs[0], '{name}') !== false;
    $preview = $fill($paragraphs[$greeting ? 1 : 0]);
    $parts = [];
    $text = $title . "\n" . str_repeat('=', mb_strlen($title)) . "\n\n";
    foreach ($paragraphs as $p) {
        if ($p === '{CODE}') {
            $code = (string)$vars['code'];
            $parts[] = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px"><tr><td class="codebox" align="center" style="background:#e8f6ff;border-left:6px solid #66cbff;padding:18px 10px">'
                . '<span class="code" style="font-family:ui-monospace,Menlo,Consolas,\'Courier New\',monospace;font-size:36px;line-height:1.1;font-weight:700;letter-spacing:9px;padding-left:9px;color:#072536;-webkit-user-select:all;user-select:all">' . e($code) . '</span></td></tr></table>';
            $text .= "    $code\n\n";
            continue;
        }
        $parts[] = '<p style="margin:0 0 14px">' . e($fill($p)) . '</p>';
        $text .= $fill($p) . "\n\n";
    }
    $details = mail_details($kind, $locale);
    if ($details) {
        $rows = '';
        foreach ($details as $k => $v) {
            $rows .= '<tr><td class="muted line" style="padding:8px 16px 8px 0;border-top:1px solid #e2e5ee;font-size:14px;color:#5f6880;white-space:nowrap">' . e($k) . '</td><td class="line" width="100%" style="padding:8px 0;border-top:1px solid #e2e5ee;font-size:14px">' . e($v) . '</td></tr>';
            $text .= "$k: $v\n";
        }
        $text .= "\n";
        $parts[] = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 18px">' . $rows . '</table>';
    }
    if ($button !== '' && $url !== '') {
        $parts[] = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0"><tr><td bgcolor="#66cbff" style="background:#66cbff"><a href="' . e($url) . '" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#072536;text-decoration:none">' . e($button) . '</a></td></tr></table>';
        // only the links with a secret are worth copying by hand
        if (strpos($url, '#t=') !== false) {
            $parts[] = '<p class="muted" style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#5f6880">' . ($locale === 'it' ? 'Il pulsante non funziona? Copia questo indirizzo nel browser:' : 'Button not working? Copy this address into your browser:')
                . '<br><a href="' . e($url) . '" class="url" style="color:#0b5c85;word-break:break-all">' . e($url) . '</a></p>';
        }
        $text .= "$button:\n$url\n\n";
    }
    if ($note !== '') $text .= "$note\n\n";
    $text .= "-- \nSavAccount · " . cfg('site') . "\n" . ($locale === 'it' ? 'Messaggio automatico: non rispondere.' : 'Automatic message: please do not reply.') . "\n";
    $alert = in_array($kind, ['new_login', 'password_changed', 'security', 'already', 'email_taken'], true);
    queue_mail($to, (string)$vars['name'], $fill($subject), mail_page($locale, $fill($title), $preview, $parts, e($note), $alert), $text);
}
