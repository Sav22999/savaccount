<?php
/**
 * SavAccount — end-to-end test, through the site (api.php) like a browser.
 * Only on a throwaway database and a local copy of the site whose rewrites send the paths of .htaccess to api.php:
 *   SAVACCOUNT_TEST_URL=http://localhost:8460 SAVACCOUNT_CREDENTIALS=… SAVACCOUNT_MAIL_DUMP=… php server/tests/api-test.php
 * Refuses to run when the database name does not end with "_test".
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/totp.php';
require __DIR__ . '/../lib/webauthn.php';
require __DIR__ . '/../lib/icons.php';
require_once __DIR__ . '/../lib/oidc.php';
if (!credentials() || !cfg('debug') || substr((string)cfg('name'), -5) !== '_test') exit("Only on a throwaway database (…_test, debug on).\n");
$url = (string)getenv('SAVACCOUNT_TEST_URL');
$dump = (string)getenv('SAVACCOUNT_MAIL_DUMP');

$pass = $failed = 0;
function check(string $what, bool $ok, $info = null): void
{
    global $pass, $failed;
    $ok ? $pass++ : $failed++;
    if (!$ok) echo "FAIL  $what  " . json_encode($info) . "\n";
}

const PATHS = ['oidc.token' => 'oauth/token', 'oidc.userinfo' => 'oauth/userinfo', 'oidc.revoke' => 'oauth/revoke', 'oidc.jwks' => 'oauth/jwks', 'oidc.config' => '.well-known/openid-configuration'];

/** One browser: keeps its session cookie. */
final class Browser
{
    public string $token = '';
    public string $csrf = '';
    public string $ip;
    public array $headers = [];
    public string $ua;

    public function __construct(string $ip = '192.0.2.10', string $ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Firefox/140.0')
    {
        $this->ip = $ip;
        $this->ua = $ua;
    }

    public function call(string $r, ?array $body = null, array $opt = []): array
    {
        global $url;
        $h = ['X-Test-IP: ' . $this->ip, 'User-Agent: ' . $this->ua];
        $post = $body !== null || isset($opt['form']) || isset($opt['raw']);
        $oidc = isset(PATHS[$r]);
        if ($post && !$oidc && ($opt['origin'] ?? $url) !== '') $h[] = 'Origin: ' . ($opt['origin'] ?? $url);
        if (isset($opt['site'])) $h[] = 'Sec-Fetch-Site: ' . $opt['site'];
        if ($this->token !== '') $h[] = 'Cookie: savaccount_dev=' . $this->token;
        if ($this->csrf !== '' && empty($opt['nocsrf'])) $h[] = 'X-CSRF-Token: ' . $this->csrf;
        if (isset($opt['auth'])) $h[] = 'Authorization: ' . $opt['auth'];
        foreach ($opt['headers'] ?? [] as $x) $h[] = $x;
        $h[] = 'Content-Type: ' . ($opt['type'] ?? (isset($opt['form']) ? 'application/x-www-form-urlencoded' : 'application/json'));
        $this->headers = [];
        $ch = curl_init($url . '/' . ($opt['path'] ?? PATHS[$r] ?? "api/$r"));
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $h, CURLOPT_HEADERFUNCTION => function ($ch, $l) {
            $p = explode(':', $l, 2);
            if (count($p) === 2) $this->headers[strtolower($p[0])] = trim($p[1]);
            return strlen($l);
        }]);
        if ($post) curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $opt['raw'] ?? (isset($opt['form']) ? http_build_query($opt['form']) : json_encode((object)$body))]);
        $out = (string)curl_exec($ch);
        if (preg_match('/^savaccount_dev=([^;]*)/', $this->headers['set-cookie'] ?? '', $m)) $this->token = $m[1] === 'deleted' ? '' : $m[1];
        $d = json_decode($out, true) ?: ['raw' => $out];
        if (!empty($d['csrf'])) $this->csrf = $d['csrf'];
        return $d + ['http' => (int)curl_getinfo($ch, CURLINFO_HTTP_CODE)];
    }
}

function mails(): array
{
    global $dump;
    usleep(150000);
    return array_map(fn($l) => json_decode($l, true), is_file($dump) ? array_filter(explode("\n", file_get_contents($dump))) : []);
}

function last_mail(string $to): array
{
    foreach (array_reverse(mails()) as $m) if ($m['to'] === $to) return $m;
    return ['subject' => '', 'text' => ''];
}

function code_to(string $to): string
{
    return preg_match('/\b(\d{6})\b/', last_mail($to)['subject'], $m) ? $m[1] : '';
}

function link_to(string $to): string
{
    return preg_match('/#t=([A-Za-z0-9_-]{43})/', last_mail($to)['text'], $m) ? $m[1] : '';
}

/** CBOR for the fake authenticator: PHP strings are text, B are bytes, arrays are maps. */
final class B
{
    public string $s;
    public function __construct(string $s) { $this->s = $s; }
}

function cbor_enc($v): string
{
    $head = fn(int $major, int $n) => $n < 24 ? chr($major << 5 | $n) : ($n < 256 ? chr($major << 5 | 24) . chr($n) : ($n < 65536 ? chr($major << 5 | 25) . pack('n', $n) : chr($major << 5 | 26) . pack('N', $n)));
    if (is_int($v)) return $v >= 0 ? $head(0, $v) : $head(1, -1 - $v);
    if ($v instanceof B) return $head(2, strlen($v->s)) . $v->s;
    if (is_string($v)) return $head(3, strlen($v)) . $v;
    $out = $head(5, count($v));
    foreach ($v as $k => $x) $out .= cbor_enc($k) . cbor_enc($x);
    return $out;
}

/** A passkey that lives in the test: ES256 or RS256. */
final class Authenticator
{
    public $key;
    public string $id;
    public string $type;
    public int $count = 0;

    public function __construct(string $type = 'ec')
    {
        $opt = $type === 'ec' ? ['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1'] : ['private_key_type' => OPENSSL_KEYTYPE_RSA, 'private_key_bits' => 2048];
        $this->key = @openssl_pkey_new($opt) ?: openssl_pkey_new($opt + ['config' => __DIR__ . '/../lib/openssl.cnf']);
        $this->id = random_bytes(32);
        $this->type = $type;
    }

    private function cose(): string
    {
        $d = openssl_pkey_get_details($this->key);
        return $this->type === 'ec' ? cbor_enc([1 => 2, 3 => -7, -1 => 1, -2 => new B($d['ec']['x']), -3 => new B($d['ec']['y'])])
            : cbor_enc([1 => 3, 3 => -257, -1 => new B($d['rsa']['n']), -2 => new B($d['rsa']['e'])]);
    }

    public function create(array $o, array $over = []): array
    {
        global $url;
        $client = json_encode(['type' => 'webauthn.create', 'challenge' => $over['challenge'] ?? $o['challenge'], 'origin' => $over['origin'] ?? $url]);
        $auth = hash('sha256', $over['rp'] ?? $o['rp']['id'], true) . chr($over['flags'] ?? 0x5D) . pack('N', 0) . str_repeat("\0", 16) . pack('n', strlen($this->id)) . $this->id . $this->cose();
        return ['id' => b64u($over['id'] ?? $this->id), 'clientDataJSON' => b64u($client), 'attestationObject' => b64u(cbor_enc(['fmt' => 'none', 'attStmt' => [], 'authData' => new B($auth)])), 'transports' => ['internal', 'bogus']];
    }

    public function get(array $req, array $over = []): array
    {
        global $url;
        $count = $over['count'] ?? ++$this->count;
        $client = json_encode(['type' => $over['type'] ?? 'webauthn.get', 'challenge' => $over['challenge'] ?? $req['challenge'], 'origin' => $over['origin'] ?? $url]);
        $auth = hash('sha256', $req['rpId'], true) . chr($over['flags'] ?? 0x05) . pack('N', $count);
        openssl_sign($auth . hash('sha256', $client, true), $sig, ($over['signer'] ?? $this)->key, OPENSSL_ALGO_SHA256);
        return ['id' => b64u($this->id), 'clientDataJSON' => b64u($client), 'authenticatorData' => b64u($auth), 'signature' => b64u($sig), 'userHandle' => ''];
    }
}

// ---------- empty tables
@unlink($dump);
db();
db()->exec('SET FOREIGN_KEY_CHECKS = 0');
foreach (['users', 'emails', 'sessions', 'challenges', 'recovery_codes', 'passkeys', 'pictures', 'attempts', 'events', 'clients', 'grants', 'codes', 'tokens', 'signing_keys'] as $x) db()->exec('TRUNCATE ' . t($x));
db()->exec('SET FOREIGN_KEY_CHECKS = 1');
$limits = fn() => db()->exec('TRUNCATE ' . t('attempts'));
$pw = 'Correct-horse-battery-9';

// ---------- entrance
$b = new Browser();
$n0 = fn(array $o) => (new Browser())->call('auth.login', ['email' => 'x@example.test', 'password' => 'x'], $o);
check('POST from another site', $n0(['origin' => 'https://evil.example'])['http'] === 403);
check('POST without origin', $n0(['origin' => ''])['http'] === 403);
check('POST from a look-alike origin', $n0(['origin' => $url . '.evil.example'])['http'] === 403);
check('cross-site fetch', (new Browser())->call('auth.me', null, ['site' => 'cross-site'])['http'] === 403);
check('same-site fetch (another subdomain)', (new Browser())->call('auth.me', null, ['site' => 'same-site'])['http'] === 403);
check('form post to the API', $n0(['type' => 'application/x-www-form-urlencoded'])['http'] === 415);
check('OAuth endpoints are not under /api', $b->call('x', null, ['path' => 'api/oidc.jwks'])['http'] === 404 && $b->call('x', [], ['path' => 'api/oidc.token'])['http'] === 404);
check('the cron is not under /api', $b->call('x', null, ['path' => 'api/cron.cleanup'])['http'] === 404);
check('health', $b->call('health')['ok'] === true && $b->call('health.mail')['ok'] === true);
check('cron without key', $b->call('x', null, ['path' => 'cron/cleanup'])['http'] === 403);
check('cron with a wrong key', $b->call('x', null, ['path' => 'cron/cleanup', 'headers' => ['X-Cron-Key: ' . str_repeat('a', 64)]])['http'] === 403);
check('cron key in the address is not accepted', $b->call('x', null, ['path' => 'cron/cleanup?key=' . cfg('cron')])['http'] === 403);
check('cron', isset($b->call('x', null, ['path' => 'cron/cleanup', 'headers' => ['X-Cron-Key: ' . cfg('cron')]])['deleted']['sessions']));
check('unknown action', $b->call('auth.nothing', [])['http'] === 404);
check('GET on a POST action', $b->call('auth.login')['http'] === 405);

// ---------- registration
$reg = ['firstName' => 'Ada', 'lastName' => "D'Angelo-Rossi", 'email' => 'Ada@Example.test', 'password' => $pw, 'terms' => true, 'locale' => 'it'];
foreach ([['password' => 'short', 'e' => 'password_short'], ['password' => 'aaaaaaaaaaaa', 'e' => 'password_weak'], ['password' => 'password123', 'e' => 'password_weak'], ['email' => 'nope', 'e' => 'email_invalid'],
    ['firstName' => 'www.evil.test', 'e' => 'name_invalid'], ['firstName' => '<b>x</b>', 'e' => 'name_invalid'], ['lastName' => '', 'e' => 'name_invalid'], ['terms' => false, 'e' => 'terms_required']] as $bad) {
    check('register refuses ' . $bad['e'], $b->call('auth.register', $bad + $reg)['error'] === $bad['e'], $bad);
}
$limits();
$r = $b->call('auth.register', $reg);
check('register', $r['http'] === 200 && strlen($r['challenge']) === 43, $r);
$ch = $r['challenge'];
check('not signed in yet', $b->call('auth.me')['user'] === null);
check('wrong code', $b->call('auth.verify', ['challenge' => $ch, 'code' => code_to('ada@example.test') === '000000' ? '000001' : '000000'])['error'] === 'code_wrong');
$r = $b->call('auth.verify', ['challenge' => $ch, 'code' => code_to('ada@example.test')]);
check('verify signs in', ($r['user']['firstName'] ?? '') === 'Ada' && $b->token !== '', $r);
$cookie = strtolower($b->headers['set-cookie'] ?? '');
check('cookie attributes', strpos($cookie, 'httponly') && strpos($cookie, 'samesite=lax') && strpos($cookie, 'path=/') && !strpos($cookie, 'expires'), $cookie);
check('the token is in no answer', strpos(json_encode($r), $b->token) === false);
check('a token in a header is not a session', (function () use ($b) {
    $x = new Browser();
    return $x->call('auth.me', null, ['headers' => ['X-Sav-Token: ' . $b->token]])['user'] === null;
})());
check('code is single use', $b->call('auth.verify', ['challenge' => $ch, 'code' => '123456'])['http'] === 410);
check('the password is stored as Argon2id', strpos((string)one('SELECT password_hash FROM ' . t('users'))['password_hash'], '$argon2id$') === 0);

$x = new Browser('192.0.2.20');
$n = count(mails());
$r = $x->call('auth.register', ['firstName' => 'Eve'] + $reg);
check('existing address: same answer', $r['http'] === 200 && strlen($r['challenge']) === 43);
check('existing address: owner is told', strpos(last_mail('ada@example.test')['subject'], 'Hai già') === 0 && count(mails()) === $n + 1);
check('existing address: never completes', $x->call('auth.verify', ['challenge' => $r['challenge'], 'code' => '123456'])['error'] === 'code_wrong');

// five wrong codes kill a challenge
$r = $x->call('auth.register', ['email' => 'bob@example.test'] + $reg);
for ($i = 0; $i < 5; $i++) $x->call('auth.verify', ['challenge' => $r['challenge'], 'code' => 'x']);
check('challenge dies after 5 attempts', $x->call('auth.verify', ['challenge' => $r['challenge'], 'code' => code_to('bob@example.test')])['http'] === 410);
check('resend too soon', $x->call('auth.resend', ['challenge' => $r['challenge']])['error'] === 'too_soon');

// link: the person who opens it must know the password
$r = $x->call('auth.register', ['email' => 'carl@example.test'] + $reg);
$l = link_to('carl@example.test');
check('link info', $x->call('auth.link.info', ['token' => $l])['kind'] === 'register');
check('link without the password', (new Browser('192.0.2.30'))->call('auth.link', ['token' => $l, 'password' => 'another-password-1'])['error'] === 'password_wrong');
$carl = new Browser('192.0.2.31');
check('link with the password', ($carl->call('auth.link', ['token' => $l, 'password' => $pw])['user']['email'] ?? '') === 'carl@example.test');
check('link is single use', $carl->call('auth.link', ['token' => $l, 'password' => $pw])['http'] === 410);

// two unconfirmed accounts on one address: the first to confirm wins
$limits();
$r1 = $x->call('auth.register', ['email' => 'dan@example.test', 'password' => 'Attacker-password-1'] + $reg);
$r2 = $x->call('auth.register', ['email' => 'dan@example.test'] + $reg);
$dan = new Browser('192.0.2.40');
check('second claim confirms', ($dan->call('auth.verify', ['challenge' => $r2['challenge'], 'code' => code_to('dan@example.test')])['user']['email'] ?? '') === 'dan@example.test');
check('the other claim is gone', $x->call('auth.verify', ['challenge' => $r1['challenge'], 'code' => '123456'])['http'] === 410);
check('its password does not work', (new Browser('192.0.2.41'))->call('auth.login', ['email' => 'dan@example.test', 'password' => 'Attacker-password-1'])['error'] === 'login_failed');

// ---------- signing in
$limits();
$l1 = (new Browser('192.0.2.50'))->call('auth.login', ['email' => 'ada@example.test', 'password' => 'wrong']);
$l2 = (new Browser('192.0.2.50'))->call('auth.login', ['email' => 'nobody@example.test', 'password' => 'wrong']);
check('same answer for unknown accounts', $l1 === $l2 && $l1['error'] === 'login_failed');
$x = new Browser('192.0.2.51');
for ($i = 0; $i < 10; $i++) $x->call('auth.login', ['email' => 'carl@example.test', 'password' => "wrong$i"]);
check('too many attempts', $x->call('auth.login', ['email' => 'carl@example.test', 'password' => $pw])['error'] === 'too_many');
$limits();
$r = $x->call('auth.register', ['email' => 'late@example.test'] + $reg);
check('unconfirmed account asks to confirm', isset($x->call('auth.login', ['email' => 'late@example.test', 'password' => $pw])['verify']['challenge']));
$n = count(mails());
$phone = new Browser('198.51.100.7', 'Mozilla/5.0 (iPhone) Safari/605');
check('new device signs in', isset($phone->call('auth.login', ['email' => 'ADA@example.test', 'password' => $pw, 'remember' => true])['user']));
check('new device email', strpos(last_mail('ada@example.test')['subject'], 'Nuovo accesso') === 0);
check('remember lasts 30 days', stripos($phone->headers['set-cookie'], 'max-age=2592000') > 0, $phone->headers['set-cookie']);

// ---------- sign-in with a QR code (Ada has no second step yet; $phone is signed in)
$tv = new Browser('203.0.113.5', 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0');
$q = $tv->call('auth.qr.start', ['remember' => true]); // ignored: the approving device decides
check('QR request', strlen($q['challenge'] ?? '') === 43 && preg_match('~/qr#t=([A-Za-z0-9_-]{43})$~', $q['url'] ?? '', $m) && preg_match('/^[A-HJ-NP-Z2-9]{8}$/', $q['code'] ?? ''), $q);
$scan = $m[1] ?? '';
check('QR waits', ($tv->call('auth.qr.poll', ['challenge' => $q['challenge']])['status'] ?? '') === 'waiting' && $tv->token === '');
check('QR needs a signed-in device', (new Browser('203.0.113.6'))->call('auth.qr.info', ['token' => $scan])['http'] === 401);
$info = $phone->call('auth.qr.info', ['token' => $scan]);
check('QR info: who asks, and the same code', $info['device'] === 'Firefox · Linux' && $info['ip'] === '203.0.113.x' && $info['code'] === $q['code'], $info);
check('QR info: without a second step the password will be asked', ($info['password'] ?? null) === true, $info);
check('QR info by the short code', $phone->call('auth.qr.info', ['code' => strtolower(substr($q['code'], 0, 4) . '-' . substr($q['code'], 4))])['code'] === $q['code']);
check('QR: a wrong short code', $phone->call('auth.qr.info', ['code' => 'AAAAAAAA'])['error'] === 'qr_expired');
check('QR: the secret of the new device is not the scan token', $phone->call('auth.qr.info', ['token' => $q['challenge']])['error'] === 'qr_expired');
check('QR approve needs CSRF', $phone->call('auth.qr.approve', ['token' => $scan], ['nocsrf' => true])['error'] === 'csrf');
// a link to /qr can come from anyone: without a second step, approving takes the password
check('QR approve without the password', $phone->call('auth.qr.approve', ['token' => $scan])['error'] === 'password_wrong');
check('QR approve with a wrong password', $phone->call('auth.qr.approve', ['token' => $scan, 'password' => 'not-the-password'])['error'] === 'password_wrong');
check('QR still waiting after a wrong password', ($tv->call('auth.qr.poll', ['challenge' => $q['challenge']])['status'] ?? '') === 'waiting');
check('QR approve', $phone->call('auth.qr.approve', ['token' => $scan, 'password' => $pw, 'remember' => true])['ok'] === true);
check('QR approved once', $phone->call('auth.qr.approve', ['code' => $q['code']])['error'] === 'qr_expired');
$r = $tv->call('auth.qr.poll', ['challenge' => $q['challenge']]);
$qrCookie = $tv->headers['set-cookie'] ?? '';
check('QR signs in', ($r['user']['email'] ?? '') === 'ada@example.test' && $tv->token !== '' && $r['sudo'] === false, $r);
check('QR session is not a password confirmation', $tv->call('password.change', ['password' => 'Another-long-password-9'])['error'] === 'sudo_required');
check('QR session remembered (chosen by the approving device)', stripos($qrCookie, 'max-age=2592000') > 0, $qrCookie);
check('QR request used up', $tv->call('auth.qr.poll', ['challenge' => $q['challenge']])['http'] === 410);
check('QR amr', one('SELECT amr FROM ' . t('sessions') . ' WHERE token_hash = ?', [token_hash($tv->token)])['amr'] === 'swk');
$q2 = (new Browser('203.0.113.7'))->call('auth.qr.start', []);
$tv2 = new Browser('203.0.113.7');
check('QR refuse', $phone->call('auth.qr.deny', ['code' => $q2['code']])['ok'] === true && $tv2->call('auth.qr.poll', ['challenge' => $q2['challenge']])['error'] === 'qr_denied');
$tv4 = new Browser('203.0.113.9');
$q4 = $tv4->call('auth.qr.start', ['remember' => true]);
$phone->call('auth.qr.approve', ['code' => $q4['code'], 'password' => $pw]);
$r = $tv4->call('auth.qr.poll', ['challenge' => $q4['challenge']]);
check('QR: the asking device cannot choose 30 days', isset($r['user']) && $tv4->token !== '' && stripos($tv4->headers['set-cookie'] ?? '', 'max-age') === false, $tv4->headers['set-cookie'] ?? $r);
$q3 = $tv2->call('auth.qr.start', []);
q('UPDATE ' . t('challenges') . ' SET expires_at = ? WHERE token_hash = ?', [now_utc(-1), token_hash($q3['challenge'])]);
check('QR expires', $phone->call('auth.qr.info', ['code' => $q3['code']])['error'] === 'qr_expired' && $tv2->call('auth.qr.poll', ['challenge' => $q3['challenge']])['http'] === 410);

// ---------- CSRF, sudo
check('CSRF token needed', $b->call('profile.save', $reg, ['nocsrf' => true])['error'] === 'csrf');
$good = $b->csrf;
$b->csrf = $phone->csrf;
check('CSRF of another session', $b->call('profile.save', $reg)['error'] === 'csrf');
$b->csrf = $good;
$r = $b->call('profile.save', ['firstName' => 'Ada', 'lastName' => 'Lovelace', 'nickname' => 'ada_l', 'birthdate' => '1990-12-10', 'locale' => 'it']);
check('profile', $r['user']['lastName'] === 'Lovelace', $r);
check('bad birth date', $b->call('profile.save', ['firstName' => 'Ada', 'lastName' => 'L', 'birthdate' => '2090-01-01'])['error'] === 'birthdate_invalid');
q('UPDATE ' . t('sessions') . ' SET sudo_until = NULL');
foreach (['emails.add', 'password.change', '2fa.totp.start', '2fa.passkey.start', '2fa.passkey.add', '2fa.passkey.delete', 'account.delete', 'account.export', '2fa.recovery'] as $a) check("$a needs sudo", $b->call($a, ['email' => 'z@example.test'])['error'] === 'sudo_required');
check('sudo wrong password', $b->call('auth.sudo', ['password' => 'x'])['error'] === 'password_wrong');
check('sudo', $b->call('auth.sudo', ['password' => $pw])['ok'] === true);

// ---------- more addresses
$r = $b->call('emails.add', ['email' => 'ada2@example.test']);
check('add address', isset($r['challenge']), $r);
check('not usable before confirming', (new Browser('192.0.2.60'))->call('auth.login', ['email' => 'ada2@example.test', 'password' => $pw])['error'] === 'login_failed');
check('cannot be primary yet', $b->call('emails.primary', ['id' => $r['id']])['error'] === 'email_unverified');
check('another account cannot confirm it', $carl->call('emails.verify', ['challenge' => $r['challenge'], 'code' => code_to('ada2@example.test')])['http'] === 410);
check('confirm address', $b->call('emails.verify', ['challenge' => $r['challenge'], 'code' => code_to('ada2@example.test')])['ok'] === true);
$ada2 = $r['id'];
check('sign in with the second address', isset((new Browser('192.0.2.61'))->call('auth.login', ['email' => 'ada2@example.test', 'password' => $pw])['user']));
$r = $b->call('emails.add', ['email' => 'carl@example.test']);
check('address of another account: same answer', isset($r['challenge']));
check('address of another account: its owner is told', strpos(last_mail('carl@example.test')['subject'], 'già associato') > 0);
check('address of another account: refused', $b->call('emails.verify', ['challenge' => $r['challenge'], 'code' => '000000'])['error'] === 'code_wrong');
check('make primary', $b->call('emails.primary', ['id' => $ada2])['ok'] === true);
$emails = $b->call('emails.list')['emails'];
check('primary changed', $emails[0]['email'] === 'ada2@example.test' && $emails[0]['primary']);
check('primary cannot be removed', $b->call('emails.remove', ['id' => $ada2])['error'] === 'email_primary');
$carl->call('auth.sudo', ['password' => $pw]);
check('cannot touch the address of others', $carl->call('emails.remove', ['id' => $ada2])['http'] === 404);
$b->call('emails.primary', ['id' => $emails[1]['id']]);

// ---------- authenticator app
$r = $b->call('2fa.totp.start', []);
$abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
$bits = '';
foreach (str_split($r['secret']) as $c) $bits .= str_pad(decbin(strpos($abc, $c)), 5, '0', STR_PAD_LEFT);
$secret = '';
foreach (str_split(substr($bits, 0, 160), 8) as $o) $secret .= chr(bindec($o));
check('RFC 6238 vector', totp_at('12345678901234567890', intdiv(1111111109, 30)) === '081804');
$valid = array_map(fn($i) => totp_at($secret, intdiv(time(), 30) + $i), [-1, 0, 1, 2]);
$wrong = current(array_diff(['000000', '111111', '222222', '333333', '444444'], $valid)); // surely not a valid one
check('wrong app code', $b->call('2fa.totp.enable', ['code' => $wrong])['error'] === 'code_wrong');
$r = $b->call('2fa.totp.enable', ['code' => totp_at($secret, intdiv(time(), 30))]);
check('app turned on with recovery codes', count($r['recoveryCodes'] ?? []) === 10, $r);
$recovery = $r['recoveryCodes'];
check('secret is encrypted', strpos((string)one('SELECT totp_secret FROM ' . t('users') . ' WHERE id = 1')['totp_secret'], $secret) === false);
$x = new Browser('192.0.2.70');
$r = $x->call('auth.login', ['email' => 'ada@example.test', 'password' => $pw]);
check('second step asked', ($r['mfa']['methods'] ?? null) === ['totp', 'recovery'] && $x->token === '', $r);
check('no session before the second step', $x->call('auth.me')['user'] === null);
check('a used app code does not work again', $x->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'totp', 'code' => totp_at($secret, intdiv(time(), 30))])['error'] === 'code_wrong');
check('email step is off', $x->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'email', 'code' => '123456'])['http'] === 400);
check('resend refused when the email step is off', $x->call('auth.resend', ['challenge' => $r['mfa']['challenge']])['http'] === 400);
$next = totp_at($secret, intdiv(time(), 30) + 1);
$r2 = $x->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'totp', 'code' => $next]);
check('app code signs in', ($r2['user']['mfa'] ?? false) === true, $r2);
$y = new Browser('192.0.2.71');
$r = $y->call('auth.login', ['email' => 'ada@example.test', 'password' => $pw]);
check('recovery code', isset($y->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'recovery', 'code' => strtolower($recovery[0])])['user']));
$y = new Browser('192.0.2.72');
$r = $y->call('auth.login', ['email' => 'ada@example.test', 'password' => $pw]);
check('recovery code works once', $y->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'recovery', 'code' => $recovery[0]])['error'] === 'code_wrong');

// a QR code does not skip the second step
$tv = new Browser('203.0.113.8');
$q = $tv->call('auth.qr.start', []);
check('QR with a second step: no password on the approving device', ($b->call('auth.qr.info', ['code' => $q['code']])['password'] ?? null) === false);
$b->call('auth.qr.approve', ['code' => $q['code']]);
$r = $tv->call('auth.qr.poll', ['challenge' => $q['challenge']]);
check('QR asks the second step', ($r['mfa']['methods'] ?? null) === ['totp', 'recovery'] && $tv->token === '', $r);
$r2 = $tv->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'recovery', 'code' => $recovery[9]]);
check('QR then the second step signs in', ($r2['user']['mfa'] ?? false) === true && $r2['sudo'] === false, $r2);
check('QR + second step amr', (one('SELECT amr FROM ' . t('sessions') . ' WHERE token_hash = ?', [token_hash($tv->token)])['amr'] ?? '') === 'swk kba mfa');

// ---------- email step
$limits();
$r = $b->call('2fa.email.start', []);
check('email step on', $b->call('2fa.email.enable', ['challenge' => $r['challenge'], 'code' => code_to('ada@example.test')])['recoveryCodes'] === null);
$y = new Browser('192.0.2.73');
$r = $y->call('auth.login', ['email' => 'ada@example.test', 'password' => $pw]);
check('both methods', $r['mfa']['methods'] === ['totp', 'email', 'recovery']);
$y->call('auth.resend', ['challenge' => $r['mfa']['challenge']]);
check('email code signs in', isset($y->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'email', 'code' => code_to('ada@example.test')])['user']));
check('sudo asks for the second step', isset($y->call('auth.sudo', ['password' => $pw])['mfa']));
check('a sudo challenge of another session', (function () use ($y, $b, $recovery, $pw) {
    $r = $y->call('auth.sudo', ['password' => $pw]);
    return $b->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'recovery', 'code' => $recovery[1]])['http'] === 403;
})());

// ---------- passkeys
$limits();
$pk = new Authenticator();
$r = $b->call('2fa.passkey.start', []);
$o = $r['options'] ?? [];
check('passkey options', ($o['rp']['id'] ?? '') === 'localhost' && $o['attestation'] === 'none' && $o['excludeCredentials'] === [] && array_column($o['pubKeyCredParams'], 'alg') === [-7, -257], $r);
check('the user handle is not personal', strpos((string)b64u_decode($o['user']['id']), '@') === false && strlen((string)b64u_decode($o['user']['id'])) === 16);
$add = function (array $cred, string $name = 'Mac') use (&$r, $b) { return $b->call('2fa.passkey.add', ['challenge' => $r['challenge'], 'name' => $name, 'credential' => $cred]); };
check('passkey: another site', $add($pk->create($o, ['origin' => 'https://evil.example']))['error'] === 'passkey_wrong');
check('passkey: another challenge', $add($pk->create($o, ['challenge' => new_token()]))['error'] === 'passkey_wrong');
check('passkey: another relying party', $add($pk->create($o, ['rp' => 'evil.example']))['error'] === 'passkey_wrong');
check('passkey: needs a name', $add($pk->create($o), '')['error'] === 'name_required');
check('passkey: an id that is not the one signed', $add($pk->create($o, ['id' => random_bytes(32)]))['error'] === 'passkey_wrong');
$r2 = $carl->call('2fa.passkey.add', ['challenge' => $r['challenge'], 'name' => 'x', 'credential' => $pk->create($o)]);
check('passkey: the challenge of another user', in_array($r2['error'], ['challenge_expired', 'sudo_required'], true), $r2);
$r = $b->call('2fa.passkey.start', []);
$o = $r['options'];
$r2 = $add($pk->create($o));
check('passkey added (recovery codes already there)', $r2['ok'] === true && $r2['recoveryCodes'] === null, $r2);
check('passkey: the challenge is single use', $add($pk->create($o))['http'] === 410);
$row = one('SELECT * FROM ' . t('passkeys') . ' LIMIT 1');
check('only the public key is kept', strpos($row['public_key'], '-----BEGIN PUBLIC KEY-----') === 0 && $row['synced'] == 1 && $row['transports'] === 'internal', $row);
$list = $b->call('2fa.passkeys');
check('passkeys list', count($list['passkeys']) === 1 && $list['passkeys'][0]['name'] === 'Mac' && $list['max'] === 10 && !isset($list['passkeys'][0]['publicKey']), $list);
check('passkey notice by email', strpos(last_mail('ada@example.test')['text'], 'passkey') !== false);
$r = $b->call('2fa.passkey.start', []);
check('existing passkeys are excluded', count($r['options']['excludeCredentials']) === 1 && $r['options']['excludeCredentials'][0]['id'] === b64u($pk->id));
check('the same passkey twice', $b->call('2fa.passkey.add', ['challenge' => $r['challenge'], 'name' => 'x', 'credential' => $pk->create($r['options'])])['error'] === 'passkey_exists');
$rsa = new Authenticator('rsa');
$r = $b->call('2fa.passkey.start', []);
check('RS256 passkey', $b->call('2fa.passkey.add', ['challenge' => $r['challenge'], 'name' => 'Security key', 'credential' => $rsa->create($r['options'], ['flags' => 0x45])])['ok'] === true);

$z = new Browser('192.0.2.74');
$login = function () use (&$z, $pw) { return $z->call('auth.login', ['email' => 'ada@example.test', 'password' => $pw])['mfa']; };
$m = $login();
check('passkey comes first', $m['methods'] === ['passkey', 'totp', 'email', 'recovery'] && $m['passkey']['rpId'] === 'localhost' && count($m['passkey']['allowCredentials']) === 2, $m);
$mfa = function (array $m, array $cred) use (&$z) { return $z->call('auth.mfa', ['challenge' => $m['challenge'], 'method' => 'passkey', 'credential' => $cred]); };
check('passkey: signed by another key', $mfa($m, $pk->get($m['passkey'], ['signer' => $rsa]))['error'] === 'passkey_wrong');
check('passkey: another challenge', $mfa($m, $pk->get($m['passkey'], ['challenge' => new_token()]))['error'] === 'passkey_wrong');
check('passkey: from another site', $mfa($m, $pk->get($m['passkey'], ['origin' => 'https://evil.example']))['error'] === 'passkey_wrong');
check('passkey: a creation answer instead of a sign-in', $mfa($m, $pk->get($m['passkey'], ['type' => 'webauthn.create']))['error'] === 'passkey_wrong');
check('passkey: nobody pressed it', $mfa($m, $pk->get($m['passkey'], ['flags' => 0x00]))['error'] === 'passkey_wrong');
check('five wrong answers end the step', $mfa($m, $pk->get($m['passkey']))['http'] === 410);
$m = $login();
$r = $mfa($m, $pk->get($m['passkey']));
check('passkey signs in', ($r['user']['mfa'] ?? false) === true, $r);
check('the session says how', strpos((string)one('SELECT amr FROM ' . t('sessions') . ' ORDER BY id DESC LIMIT 1')['amr'], 'hwk') !== false);
check('the counter is kept', (int)one('SELECT sign_count FROM ' . t('passkeys') . ' WHERE credential_id = ?', [b64u($pk->id)])['sign_count'] === $pk->count);
$z = new Browser('192.0.2.75');
$m = $login();
check('a counter that goes back (copied passkey)', $mfa($m, $pk->get($m['passkey'], ['count' => 1]))['error'] === 'passkey_wrong');
check('RS256 passkey signs in', isset($mfa($m, $rsa->get($m['passkey']))['user']));
$r = $z->call('auth.sudo', ['password' => $pw]);
$r2 = isset($r['mfa']['passkey']) ? $z->call('auth.mfa', ['challenge' => $r['mfa']['challenge'], 'method' => 'passkey', 'credential' => $pk->get($r['mfa']['passkey'])]) : $r;
check('passkey for the password confirmation', ($r2['sudo'] ?? null) === true, $r2);

// a passkey alone is enough as second step
$dan->call('auth.sudo', ['password' => $pw]);
$dk = new Authenticator();
$r = $dan->call('2fa.passkey.start', []);
$r2 = $dan->call('2fa.passkey.add', ['challenge' => $r['challenge'], 'name' => 'Phone', 'credential' => $dk->create($r['options'])]);
check('first passkey brings the recovery codes', count($r2['recoveryCodes'] ?? []) === 10, $r2);
check('the session counts as two-step', $dan->call('auth.me')['user']['mfa'] === true && $dan->call('auth.me')['user']['passkeys'] === 1);
$w = new Browser('192.0.2.76');
$m = $w->call('auth.login', ['email' => 'dan@example.test', 'password' => $pw])['mfa'];
check('only passkey and recovery', $m['methods'] === ['passkey', 'recovery'] && count($m['passkey']['allowCredentials']) === 1);
check('the passkey of another account', $w->call('auth.mfa', ['challenge' => $m['challenge'], 'method' => 'passkey', 'credential' => $pk->get($m['passkey'])])['error'] === 'passkey_wrong');
$danKey = (int)$dan->call('2fa.passkeys')['passkeys'][0]['id'];
check('cannot rename the passkey of others', $b->call('2fa.passkey.rename', ['id' => $danKey, 'name' => 'x'])['http'] === 404);
check('cannot remove the passkey of others', $b->call('2fa.passkey.delete', ['id' => $danKey])['http'] === 404);
check('rename', $dan->call('2fa.passkey.rename', ['id' => $danKey, 'name' => 'iPhone di Dan'])['ok'] === true && $dan->call('2fa.passkeys')['passkeys'][0]['name'] === 'iPhone di Dan');
check('export lists passkeys without keys', ($e = json_encode($dan->call('account.export', [])['data']['passkeys'] ?? null)) && strpos($e, 'iPhone di Dan') !== false && strpos($e, 'PUBLIC KEY') === false, $e);
check('remove the only passkey', $dan->call('2fa.passkey.delete', ['id' => $danKey])['ok'] === true);
check('two-step is off again, recovery codes gone', (int)q('SELECT COUNT(*) FROM ' . t('recovery_codes') . ' r JOIN ' . t('emails') . " e ON e.user_id = r.user_id WHERE e.email = 'dan@example.test'")->fetchColumn() === 0
    && isset((new Browser('192.0.2.77'))->call('auth.login', ['email' => 'dan@example.test', 'password' => $pw])['user']));

// ---------- new password
$limits();
$f = new Browser('192.0.2.80');
$n = count(mails());
$r = $f->call('auth.forgot', ['email' => 'nobody@example.test']);
check('forgot: unknown address, same answer, no email', isset($r['challenge']) && count(mails()) === $n);
$r = $f->call('auth.forgot', ['email' => 'carl@example.test']);
$l = link_to('carl@example.test');
check('reset weak password keeps the code', $f->call('auth.reset', ['challenge' => $r['challenge'], 'code' => code_to('carl@example.test'), 'password' => 'x'])['error'] === 'password_short');
$pw2 = 'Brand-new-secret-77';
check('reset', $f->call('auth.reset', ['challenge' => $r['challenge'], 'code' => code_to('carl@example.test'), 'password' => $pw2])['ok'] === true);
check('the link died with the code', $f->call('auth.reset', ['token' => $l, 'password' => $pw2])['http'] === 410);
check('reset closes the sessions', $carl->call('auth.me')['user'] === null);
check('old password refused', $f->call('auth.login', ['email' => 'carl@example.test', 'password' => $pw])['error'] === 'login_failed');
check('new password works', isset($carl->call('auth.login', ['email' => 'carl@example.test', 'password' => $pw2])['user']));
$f->call('auth.forgot', ['email' => 'dan@example.test']);
check('reset with the link', $f->call('auth.reset', ['token' => link_to('dan@example.test'), 'password' => $pw2])['ok'] === true);
$r = $f->call('auth.forgot', ['email' => 'ada@example.test']);
$f->call('auth.reset', ['challenge' => $r['challenge'], 'code' => code_to('ada@example.test'), 'password' => $pw]);
check('reset does not skip the second step', isset($f->call('auth.login', ['email' => 'ada@example.test', 'password' => $pw])['mfa']));

// ---------- administrators
$limits();
$adm = new Browser('192.0.2.90');
check('not an admin', $carl->call('admin.services')['http'] === 403);
$r = $adm->call('auth.register', ['email' => 'admin@example.test', 'firstName' => 'Root'] + $reg);
check('an unconfirmed admin address gives nothing', $adm->call('admin.services')['http'] === 401);
$r = $adm->call('auth.verify', ['challenge' => $r['challenge'], 'code' => code_to('admin@example.test')]);
check('admin', $r['user']['admin'] === true);
check('admin needs the second step', $adm->call('admin.services')['error'] === 'mfa_required');
$r = $adm->call('2fa.email.start', []);
$adm->call('2fa.email.enable', ['challenge' => $r['challenge'], 'code' => code_to('admin@example.test')]);
check('admin panel', $adm->call('admin.services')['ok'] === true);
$svc = ['name' => 'Demo', 'description' => 'A service', 'homepage' => 'https://demo.example', 'redirectUris' => ['https://demo.example/callback'], 'logoutUris' => ['https://demo.example/bye'],
    'type' => 'confidential', 'required' => ['profile', 'email'], 'optional' => ['birthdate', 'offline_access']];
foreach (['http://demo.example/cb', 'https://demo.example/*', 'https://demo.example/cb#x', 'javascript:alert(1)', 'com.example.app:/cb'] as $u) check("redirect refused: $u", $adm->call('services.save', ['redirectUris' => [$u]] + $svc)['error'] === 'url_invalid');
check('logo must be https', $adm->call('services.save', ['logo' => 'javascript:alert(1)'] + $svc)['error'] === 'url_invalid');
$many = fn(int $n, string $p) => array_map(fn($i) => "https://demo.example/$p$i", range(1, $n));
check('21 return addresses refused', ($x = $adm->call('services.save', ['redirectUris' => $many(21, 'cb')] + $svc))['error'] === 'uris_count' && $x['max'] === 20, $x);
check('21 sign-out addresses refused', $adm->call('services.save', ['logoutUris' => $many(21, 'bye')] + $svc)['error'] === 'uris_count');
check('a return address is needed', $adm->call('services.save', ['redirectUris' => []] + $svc)['error'] === 'uris_count');
$svc['redirectUris'] = array_merge(['https://demo.example/callback'], $many(19, 'cb'));
$svc['logoutUris'] = array_merge(['https://demo.example/bye'], $many(19, 'bye'));
$r = $adm->call('services.save', $svc);
check('20 return and 20 sign-out addresses', count($r['client']['redirectUris'] ?? []) === 20 && count($r['client']['logoutUris'] ?? []) === 20, $r);
$cid = $r['client']['clientId'];
$sec = $r['secret'];
$svcId = $r['client']['id'];
check('service created', strlen($cid) === 24 && strlen($sec) === 43, $r);
check('others cannot create services', $carl->call('services.save', $svc)['http'] === 403);
check('the secret is not shown again', !isset($adm->call('services.save', ['id' => $svcId] + $svc)['secret']));
$pub = $adm->call('services.save', ['name' => 'Mobile', 'type' => 'public', 'redirectUris' => ['com.example.app:/cb', 'http://127.0.0.1/cb']] + $svc);
check('public service without secret', $pub['secret'] === null, $pub);

// ---------- the icon of a service without a logo (demo.example has no address: nothing found, and not fetched again)
check('no icon for a site that cannot be reached', $r['client']['icon'] === null && one('SELECT source, image FROM ' . t('client_icons') . ' WHERE client_id = ?', [$svcId]) === ['source' => 'https://demo.example', 'image' => null], $r['client']);
check('icon not found', $b->call('x', null, ['path' => "icon/$cid"])['http'] === 404);
check('icon of an unknown service', $b->call('x', null, ['path' => 'icon/' . str_repeat('a', 24)])['http'] === 404);
check('icons are not under /api', $b->call('x', null, ['path' => 'api/icon.get'])['http'] === 404);
$src = fn(string $home, array $uris) => icon_source(['homepage_url' => $home, 'redirect_uris' => json_encode($uris)]);
check('where the icon comes from', $src('https://a.example/app', ['https://b.example/cb']) === 'https://a.example/app' && $src('', ['com.example.app:/cb', 'http://127.0.0.1/cb', 'https://B.example/cb']) === 'https://b.example/'
    && $src('', ['https://b.example/app/auth/cb']) === 'https://b.example/app/auth/' && $src('', ['com.example.app:/cb']) === '');
check('looked for from its folder up to the root of the site', icon_levels('https://a.example/app') === ['https://a.example/app', 'https://a.example/']
    && icon_levels('https://a.example/x/y/index.html') === ['https://a.example/x/y/index.html', 'https://a.example/x/', 'https://a.example/'] && icon_levels('https://a.example/') === ['https://a.example/']
    && count(icon_levels('https://a.example/a/b/c/d/e/f')) === ICON_LEVELS && icon_folder('https://a.example/app') === 'https://a.example/app/' && icon_folder('https://a.example/app/i.html') === 'https://a.example/app/');
$png = icon_png((string)file_get_contents(__DIR__ . '/../../favicon.ico'));
$found = fn(int $ago) => q('UPDATE ' . t('client_icons') . " SET image = ?, version = 'abcdef012345', checked_at = ? WHERE client_id = ?", [$png, now_utc(-$ago), $svcId]);
$listed = fn() => (array_values(array_filter($adm->call('admin.services')['clients'], fn($c) => $c['id'] === $svcId))[0]['icon'] ?? 'missing');
$iconRow = fn() => one('SELECT image, checked_at FROM ' . t('client_icons') . ' WHERE client_id = ?', [$svcId]);
$found(600);
check('the list of the administrators looks again for every icon of a site, found too', $listed() === "/icon/$cid?check");
$x = $b->call('x', null, ['path' => "icon/$cid?check"]);
check('looked for again: the old icon stays when the site gives nothing', $x['http'] === 200 && $x['raw'] === $png && $b->headers['cache-control'] === 'no-cache'
    && $iconRow()['image'] === $png && $iconRow()['checked_at'] > now_utc(-60), $b->headers);
check('not again within minutes', $listed() === "/icon/$cid?v=abcdef012345");
$x = $b->call('x', null, ['path' => "icon/$cid?v=abcdef012345"]);
check('the icon is a PNG of this site', $x['http'] === 200 && $x['raw'] === $png && $b->headers['content-type'] === 'image/png' && strpos($b->headers['content-security-policy'], 'sandbox') !== false
    && strpos($b->headers['cache-control'], 'max-age=86400') !== false, $b->headers);
$found(31 * 86400);
check('found a month ago: looked for again', icon_url(one('SELECT * FROM ' . t('clients') . ' WHERE id = ?', [$svcId])) === "/icon/$cid?check");
$found(60);
$x = $adm->call('services.save', ['id' => $svcId, 'logo' => 'https://demo.example/logo.png'] + $svc)['client'];
check('with a logo there is no icon', $x['icon'] === null && $x['logo'] === 'https://demo.example/logo.png', $x);
$x = $adm->call('services.save', ['id' => $svcId, 'homepage' => 'https://other.example'] + $svc)['client'];
check('a new site: the old icon goes, the new one is looked for', $x['icon'] === null && one('SELECT source, image FROM ' . t('client_icons') . ' WHERE client_id = ?', [$svcId]) === ['source' => 'https://other.example', 'image' => null], $x);
q('UPDATE ' . t('client_icons') . ' SET checked_at = ? WHERE client_id = ?', [now_utc(-7200), $svcId]);
check('icons not found are looked for again from the list too', $listed() === "/icon/$cid?check" && $adm->call('services.save', ['id' => $svcId] + $svc)['client']['icon'] === null && $iconRow()['checked_at'] > now_utc(-60));
$adm->call('services.save', ['id' => $svcId] + $svc);

// ---------- apps that share a service (…/one/, …/two/): the one that asks is shown, only for services of administrators
$shared = ['redirect_uris' => json_encode(['https://demo.example/one/api/?r=cb', 'https://Demo.example/one/other', 'https://demo.example/two/api/?r=cb', 'https://demo.example/cb', 'http://127.0.0.1/three/cb']), 'owner_id' => null];
check('the apps of a service', app_pages($shared) === ['https://demo.example/one/', 'https://demo.example/two/'], app_pages($shared));
check('one folder is not a shared service', app_pages(['redirect_uris' => json_encode(['https://demo.example/api/a', 'https://demo.example/api/b', 'https://demo.example/cb']), 'owner_id' => null]) === []);
$carlId = (int)one('SELECT user_id FROM ' . t('emails') . " WHERE email <> 'admin@example.test' ORDER BY id LIMIT 1")['user_id'];
check('not for the services of other people', app_pages(['owner_id' => $carlId] + $shared) === []);
check('the name an app gives itself', page_app_name('<meta content="Prism &amp; Mine" name=\'apple-mobile-web-app-title\'><title>x</title>') === 'Prism & Mine' && page_app_name("<meta name=\"Application-Name\" content=\" A\n B\u{202E} \"><meta name=apple-mobile-web-app-title content=Other>") === 'A B'
    && page_app_name('<title>Only a title</title>') === '' && page_app_name('<meta name="application-name" content="' . str_repeat('x', 81) . '">') === '');
$svc2 = ['name' => 'Games', 'logo' => 'https://demo.example/logo.png', 'redirectUris' => ['https://demo.example/one/api/?r=cb', 'https://demo.example/two/api/?r=cb']] + $svc;
$g = $adm->call('services.save', $svc2)['client'];
$ask = fn(string $app) => (new Browser('192.0.2.96'))->call('oauth.check', ['request' => ['client_id' => $g['clientId'], 'redirect_uri' => "https://demo.example/$app/api/?r=cb", 'response_type' => 'code', 'scope' => 'openid', 'state' => 's', 'code_challenge' => str_repeat('a', 43), 'code_challenge_method' => 'S256']])['client'] ?? null;
$x = $ask('one');
check('the page of the app does not answer: the service is shown', $x['name'] === 'Games' && $x['shared'] === null && $x['logo'] === 'https://demo.example/logo.png', $x);
q('UPDATE ' . t('client_apps') . " SET name = 'One', image = ?, version = 'abcdef012345' WHERE client_id = ?", [$png, $g['id']]);
$x = $ask('one');
$k = app_key('https://demo.example/one/');
check('the app that asks', $x['name'] === 'One' && $x['shared'] === 'demo.example' && $x['logo'] === '' && $x['homepage'] === 'https://demo.example/one/' && $x['icon'] === "/icon/{$g['clientId']}/$k?v=abcdef012345", $x);
check('another app of the same service is not that one', $ask('two')['name'] === 'Games');
check('its icon', ($x = $b->call('x', null, ['path' => "icon/{$g['clientId']}/$k?v=abcdef012345"]))['http'] === 200 && $x['raw'] === $png);
check('no icon for an app that is not of the service', $b->call('x', null, ['path' => "icon/{$g['clientId']}/" . str_repeat('0', 16)])['http'] === 404 && $b->call('x', null, ['path' => "icon/$cid/$k"])['http'] === 404);
q('UPDATE ' . t('client_apps') . ' SET checked_at = ? WHERE client_id = ?', [now_utc(-31 * 86400), $g['id']]);
check('due again: its name stays, the icon is looked for', $ask('one')['icon'] === "/icon/{$g['clientId']}/$k?check" && $b->call('x', null, ['path' => "icon/{$g['clientId']}/$k?check"])['raw'] === $png && $ask('one')['icon'] === "/icon/{$g['clientId']}/$k?v=abcdef012345");
check('the administrators see its apps', (array_values(array_filter($adm->call('admin.services')['clients'], fn($c) => $c['id'] === $g['id']))[0]['apps'] ?? null) === ['One']);
q('INSERT INTO ' . t('client_apps') . " (client_id, app, page, name, checked_at) VALUES (?, ?, 'https://demo.example/two/', 'Two', ?) ON DUPLICATE KEY UPDATE name = VALUES(name)", [$g['id'], app_key('https://demo.example/two/'), now_utc()]);
$x = public_client(client_row($g['id']));
check('outside a request: the apps and their site', $x['name'] === 'Games' && $x['apps'] === ['One', 'Two'] && $x['site'] === 'demo.example' && $x['shared'] === null, $x);
$adm->call('services.save', ['id' => $g['id'], 'redirectUris' => ['https://demo.example/one/api/?r=cb']] + $svc2);
check('no longer shared: the service is shown', $ask('one')['name'] === 'Games' && $b->call('x', null, ['path' => "icon/{$g['clientId']}/$k"])['http'] === 404);
$adm->call('services.delete', ['id' => $g['id'], 'confirm' => 'Games']);
check('its apps go with it', one('SELECT COUNT(*) AS n FROM ' . t('client_apps') . ' WHERE client_id = ?', [$g['id']])['n'] == 0);

// ---------- authorization
$verifier = b64u(random_bytes(40));
$pkce = b64u(hash('sha256', $verifier, true));
$q = ['client_id' => $cid, 'redirect_uri' => 'https://demo.example/callback', 'response_type' => 'code', 'scope' => 'openid profile email birthdate offline_access', 'state' => 'st4te', 'nonce' => 'n0nce', 'code_challenge' => $pkce, 'code_challenge_method' => 'S256'];
$au = fn(Browser $b, array $over = [], array $more = []) => $b->call('oauth.check', ['request' => array_filter($over + $q, fn($v) => $v !== null)] + $more);
$anon = new Browser('192.0.2.95');
check('unknown service', $au($anon, ['client_id' => str_repeat('a', 24)])['error'] === 'client_unknown');
foreach (['https://demo.example/callback/', 'https://demo.example/callback?x=1', 'https://evil.example/callback', 'https://demo.example/callback/../x'] as $u) check("redirect mismatch: $u", $au($anon, ['redirect_uri' => $u])['error'] === 'redirect_invalid');
check('PKCE is required', strpos($au($anon, ['code_challenge' => null])['url'] ?? '', 'error=invalid_request') > 0);
check('plain PKCE refused', strpos($au($anon, ['code_challenge_method' => 'plain'])['url'] ?? '', 'error=invalid_request') > 0);
check('implicit flow refused', strpos($au($anon, ['response_type' => 'token'])['url'] ?? '', 'unsupported_response_type') > 0);
check('openid is required', strpos($au($anon, ['scope' => 'email'])['url'] ?? '', 'invalid_scope') > 0);
check('login needed', $au($anon)['status'] === 'login');
check('prompt=none without session', strpos($au($anon, ['prompt' => 'none'])['url'], 'error=login_required') > 0);
check('errors carry state and issuer', strpos($au($anon, ['prompt' => 'none'])['url'], 'state=st4te') > 0 && strpos($au($anon, ['prompt' => 'none'])['url'], 'iss=') > 0);
$r = $au($carl);
check('consent needed', $r['status'] === 'consent' && count($r['scopes']) === 5, $r);
check('approve needs CSRF', $carl->call('oauth.approve', ['request' => $q, 'scopes' => [], 'emailId' => $r['emailId']], ['nocsrf' => true])['error'] === 'csrf');
check('approve without a choice', $carl->call('oauth.approve', ['request' => $q])['error'] === 'reauth');
check('approve with the address of others', $carl->call('oauth.approve', ['request' => $q, 'scopes' => [], 'emailId' => $ada2])['error'] === 'bad_request');
check('deny', strpos($carl->call('oauth.deny', ['request' => $q])['url'], 'error=access_denied') > 0);
$approve = function (Browser $b, array $req, array $scopes) use ($au): string {
    $c = $b->call('oauth.check', ['request' => $req]);
    $r = $b->call('oauth.approve', ['request' => $req] + ($c['status'] === 'consent' ? ['scopes' => $scopes, 'emailId' => $c['emailId']] : []));
    parse_str((string)parse_url($r['url'] ?? '', PHP_URL_QUERY), $p);
    return $p['code'] ?? '';
};
$code = $approve($carl, $q, ['offline_access']); // the birth date is not shared
check('code issued', strlen($code) === 43);
check('second time: ready, nothing to ask', $au($carl)['status'] === 'ready');
check('the consent says where the answer goes', ($r['redirect'] ?? null) === ['kind' => 'web', 'name' => 'demo.example'], $r['redirect'] ?? $r);

// ---------- tokens
$basic = 'Basic ' . base64_encode("$cid:$sec");
$tok = fn(array $form, ?string $auth) => (new Browser('203.0.113.5'))->call('oidc.token', null, ['form' => $form] + ($auth ? ['auth' => $auth] : []));
$ex = ['grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => $q['redirect_uri'], 'code_verifier' => $verifier];
check('wrong secret', $tok($ex, 'Basic ' . base64_encode("$cid:nope"))['http'] === 401);
check('no secret', $tok($ex + ['client_id' => $cid], null)['error'] === 'invalid_client');
check('code of another service', $tok($ex + ['client_id' => $pub['client']['clientId']], null)['error'] === 'invalid_grant');
$t1 = $tok($ex, $basic);
check('tokens', isset($t1['access_token'], $t1['id_token'], $t1['refresh_token']) && $t1['scope'] === 'openid profile email offline_access', $t1);
[$h64, $p64, $s64] = explode('.', $t1['id_token']);
$dec = fn($x) => base64_decode(strtr($x, '-_', '+/'));
$claims = json_decode($dec($p64), true);
$jwk = $b->call('oidc.jwks')['keys'][0];
check('key id matches', json_decode($dec($h64), true)['kid'] === $jwk['kid']);
$pem = one('SELECT public_pem FROM ' . t('signing_keys'))['public_pem'];
check('signature', openssl_verify("$h64.$p64", $dec($s64), $pem, OPENSSL_ALGO_SHA256) === 1);
check('JWK is that key', b64u(openssl_pkey_get_details(openssl_pkey_get_public($pem))['rsa']['n']) === $jwk['n'] && !isset($jwk['d']));
check('claims', $claims['iss'] === cfg('site') && $claims['aud'] === $cid && $claims['nonce'] === 'n0nce' && $claims['email'] === 'carl@example.test' && $claims['given_name'] === 'Ada' && !isset($claims['birthdate']), $claims);
check('no picture claim without a picture', !array_key_exists('picture', $claims));
check('at_hash', $claims['at_hash'] === b64u(substr(hash('sha256', $t1['access_token'], true), 0, 16)));
$ui = fn(string $a) => (new Browser())->call('oidc.userinfo', null, ['auth' => "Bearer $a"]);
check('userinfo', $ui($t1['access_token'])['sub'] === $claims['sub']);
check('userinfo ignores the session cookie', $carl->call('oidc.userinfo')['http'] === 401);
check('userinfo, bad token', $ui(str_repeat('x', 43))['http'] === 401);
check('a refresh token is not an access token', $ui($t1['refresh_token'])['http'] === 401);
check('code reuse is refused', $tok($ex, $basic)['error'] === 'invalid_grant');
check('code reuse revokes the tokens', $ui($t1['access_token'])['http'] === 401);

$code = $approve($carl, $q, []);
check('wrong PKCE verifier', $tok(['code' => $code, 'code_verifier' => str_repeat('a', 43)] + $ex, $basic)['error'] === 'invalid_grant');
$code = $approve($carl, $q, []);
check('wrong redirect address', $tok(['code' => $code, 'redirect_uri' => 'https://demo.example/other'] + $ex, $basic)['error'] === 'invalid_grant');
$code = $approve($carl, $q, []);
q('UPDATE ' . t('codes') . ' SET expires_at = ? WHERE code_hash = ?', [now_utc(-1), token_hash($code)]);
check('expired code', $tok(['code' => $code] + $ex, $basic)['error'] === 'invalid_grant');
$t2 = $tok(['code' => $approve($carl, $q, [])] + $ex, $basic);
$rf = fn(string $r, ?string $auth = null, array $more = []) => $tok(['grant_type' => 'refresh_token', 'refresh_token' => $r] + $more, $auth);
$t3 = $rf($t2['refresh_token'], $basic);
check('refresh rotates', isset($t3['access_token']) && $t3['refresh_token'] !== $t2['refresh_token'], $t3);
check('refresh cannot widen', $rf($t3['refresh_token'], $basic, ['scope' => 'openid birthdate'])['error'] === 'invalid_scope');
$t2 = $tok(['code' => $approve($carl, $q, [])] + $ex, $basic);
$t3 = $rf($t2['refresh_token'], $basic);
check('reused refresh token refused', $rf($t2['refresh_token'], $basic)['error'] === 'invalid_grant');
check('and its family is revoked', $ui($t3['access_token'])['http'] === 401 && $rf($t3['refresh_token'], $basic)['error'] === 'invalid_grant');
check('client_secret_post', isset($tok(['code' => $approve($carl, $q, [])] + $ex + ['client_id' => $cid, 'client_secret' => $sec], null)['access_token']));

// ---------- public service (mobile app)
$qp = ['client_id' => $pub['client']['clientId'], 'redirect_uri' => 'http://127.0.0.1:53211/cb'] + $q;
check('loopback with any port', $au($carl, $qp)['status'] === 'consent');
check('loopback with another path', $au($carl, ['redirect_uri' => 'http://127.0.0.1:53211/evil'] + $qp)['error'] === 'redirect_invalid');
$code = $approve($carl, $qp, []);
$tp = $tok(['code' => $code, 'redirect_uri' => $qp['redirect_uri'], 'client_id' => $qp['client_id']] + $ex, null);
check('public exchange with PKCE only', isset($tp['access_token']), $tp);
// another app on the device could use the same address: a native app always shows the consent (RFC 8252, 8.6)
$r = $au($carl, $qp);
check('a native app on loopback asks every time', $r['status'] === 'consent' && ($r['redirect'] ?? null) === ['kind' => 'device', 'name' => ''], $r);
check('a native app: approving needs the choice of the page', $carl->call('oauth.approve', ['request' => $qp + $q])['error'] === 'reauth');
check('a native app with prompt=none', strpos($au($carl, ['prompt' => 'none'] + $qp)['url'] ?? '', 'error=consent_required') > 0);
$r = $au($carl, ['redirect_uri' => 'com.example.app:/cb'] + $qp);
check('a native app with its scheme asks every time', $r['status'] === 'consent' && ($r['redirect'] ?? null) === ['kind' => 'app', 'name' => 'com.example.app'], $r);
$pc = json_decode($dec(explode('.', $tp['id_token'])[1]), true);
check('pairwise identifiers differ', $pc['sub'] !== $claims['sub']);

// ---------- profile picture
$img = function (int $w, int $h, string $fmt = 'png'): string {
    $i = imagecreatetruecolor($w, $h);
    imagefill($i, 0, 0, imagecolorallocate($i, 200, 30, 30));
    ob_start();
    $fmt === 'png' ? imagepng($i) : ($fmt === 'jpeg' ? imagejpeg($i) : ($fmt === 'gif' ? imagegif($i) : imagewebp($i)));
    return (string)ob_get_clean();
};
$up = fn(Browser $who, string $bytes, string $type, array $opt = []) => $who->call('profile.picture', null, ['raw' => $bytes, 'type' => $type] + $opt);
$get = function (string $url, array $h = []): array {
    $x = new Browser('203.0.113.9');
    return $x->call('x', null, ['path' => substr($url, strlen(cfg('site')) + 1), 'headers' => $h]) + ['headers' => $x->headers];
};
check('picture needs CSRF', $up($carl, $img(300, 200), 'image/png', ['nocsrf' => true])['error'] === 'csrf');
check('picture from another site', $up($carl, $img(300, 200), 'image/png', ['origin' => 'https://evil.example'])['http'] === 403);
check('not a picture', $up($carl, 'GIF89a<script>alert(1)</script>', 'image/png')['error'] === 'picture_invalid');
check('type that does not match', $up($carl, $img(300, 200), 'image/jpeg')['error'] === 'picture_invalid');
check('GIF refused', $up($carl, $img(300, 200, 'gif'), 'image/gif')['error'] === 'picture_invalid');
check('SVG refused', $up($carl, '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'image/svg+xml')['error'] === 'picture_invalid');
check('too many pixels', $up($carl, $img(2100, 2100), 'image/png')['error'] === 'picture_invalid');
check('more than 5 MB', $up($carl, str_repeat('x', 5 * 1024 * 1024 + 1), 'image/png')['http'] === 413);
$jpeg = $img(900, 600, 'jpeg');
$exif = "Exif\0\0SECRET-GPS-45.4642N-9.1900E";
$jpeg = substr($jpeg, 0, 2) . "\xFF\xE1" . pack('n', strlen($exif) + 2) . $exif . substr($jpeg, 2);
$r = $up($carl, $jpeg, 'image/jpeg');
check('picture saved', is_string($r['user']['picture'] ?? null) && strpos($r['user']['picture'], cfg('site') . '/picture/') === 0, $r);
$self = $r['user']['picture'];
$g = $get($self);
$size = getimagesizefromstring($g['raw']);
check('a square JPEG of 512 px', $size[0] === 512 && $size[1] === 512 && $size['mime'] === 'image/jpeg' && $g['headers']['content-type'] === 'image/jpeg', [$size, $g['headers']]);
check('what the file carried is gone', strpos($g['raw'], 'SECRET-GPS') === false && strpos($g['raw'], 'Exif') === false);
check('other sites can show it', ($g['headers']['cross-origin-resource-policy'] ?? '') === 'cross-origin' && ($g['headers']['x-content-type-options'] ?? '') === 'nosniff' && strpos($g['headers']['content-security-policy'] ?? '', 'sandbox') !== false, $g['headers']);
check('cached until it changes', $get($self, ['If-None-Match: ' . $g['headers']['etag']])['http'] === 304);
check('a small picture stays small', getimagesizefromstring($get($up($carl, $img(120, 80, 'webp'), 'image/webp')['user']['picture'])['raw'])[0] === 80);
$r = $up($carl, $img(700, 700), 'image/png');
check('a new picture, a new version', $r['user']['picture'] !== $self && strtok($r['user']['picture'], '?') === strtok($self, '?'));
$self = $r['user']['picture'];
check('unknown address', $get(cfg('site') . '/picture/' . str_repeat('a', 43))['http'] === 404);
check('not under /api', $carl->call('picture.get')['http'] === 404);
$td = $tok(['code' => $approve($carl, $q, [])] + $ex, $basic);
$picDemo = json_decode($dec(explode('.', $td['id_token'])[1]), true)['picture'] ?? '';
$tp = $tok(['code' => $approve($carl, $qp, []), 'redirect_uri' => $qp['redirect_uri'], 'client_id' => $qp['client_id']] + $ex, null);
$picPub = json_decode($dec(explode('.', $tp['id_token'])[1]), true)['picture'] ?? '';
check('picture claim in the ID token', $picDemo !== '' && $get($picDemo)['raw'] === $get($self)['raw']);
check('each service has its own address', $picDemo !== $picPub && strtok($picDemo, '?') !== strtok($self, '?') && $get($picPub)['raw'] === $get($self)['raw']);
check('picture claim in userinfo', ($ui($td['access_token'])['picture'] ?? '') === $picDemo);
check('the discovery document lists it', in_array('picture', $b->call('oidc.config')['claims_supported'], true));

// ---------- what the user shares
$apps = $carl->call('apps.list')['apps'];
check('two connected services', count($apps) === 2);
$demo = array_values(array_filter($apps, fn($a) => $a['client']['name'] === 'Demo'))[0];
$ua = $tok(['code' => $approve($carl, $q, [])] + $ex, $basic);
check('share the birth date later', $carl->call('apps.update', ['id' => $demo['id'], 'scopes' => ['birthdate', 'offline_access'], 'emailId' => $demo['emailId']])['ok'] === true);
check('others cannot change it', $b->call('apps.update', ['id' => $demo['id'], 'scopes' => [], 'emailId' => 1])['http'] >= 400);
$carl->call('apps.update', ['id' => $demo['id'], 'scopes' => [], 'emailId' => $demo['emailId']]);
check('required data stays', $ui($ua['access_token'])['email'] === 'carl@example.test');
check('no more refresh once taken back', !isset($rf($ua['refresh_token'], $basic)['refresh_token']));
check('disconnect', $carl->call('apps.revoke', ['id' => $demo['id']])['ok'] === true);
check('tokens stop at once', $ui($ua['access_token'])['http'] === 401);
check('the picture address of a disconnected service stops', $get($picDemo)['http'] === 404 && $get($picPub)['http'] === 200);
check('picture in the data export', strpos((string)($carl->call('account.export', [])['data']['picture'] ?? ''), 'data:image/jpeg;base64,') === 0);
check('remove the picture', $carl->call('profile.picture.delete', [])['user']['picture'] === null);
check('its addresses stop', $get($self)['http'] === 404 && $get($picPub)['http'] === 404);
$tp = $tok(['code' => $approve($carl, $qp, []), 'redirect_uri' => $qp['redirect_uri'], 'client_id' => $qp['client_id']] + $ex, null);
check('no picture claim once removed', !array_key_exists('picture', json_decode($dec(explode('.', $tp['id_token'])[1]), true)));
check('consent is asked again', $au($carl)['status'] === 'consent');

$ur = $tok(['code' => $approve($carl, $q, [])] + $ex, $basic);
$r = (new Browser('203.0.113.6'))->call('oidc.revoke', null, ['form' => ['token' => $ur['access_token']], 'auth' => $basic]);
check('revocation', $r['http'] === 200 && $ui($ur['access_token'])['http'] === 401);

// ---------- prompt and max_age, two-step services, switching a service off
check('fresh sign-in satisfies prompt=login', $au($carl, ['prompt' => 'login', 'state' => 'a'])['status'] !== 'login');
q('UPDATE ' . t('sessions') . ' SET auth_time = ?', [now_utc(-3600)]);
check('prompt=login asks again', $au($carl, ['prompt' => 'login'])['status'] === 'reauth');
check('max_age asks again', $au($carl, ['max_age' => '600'])['status'] === 'reauth');
check('approve refuses a stale sign-in', $carl->call('oauth.approve', ['request' => ['prompt' => 'login'] + $q])['error'] === 'reauth');
$adm->call('auth.me');
q('UPDATE ' . t('sessions') . ' SET sudo_until = ?', [now_utc(600)]);
$adm->call('services.save', ['id' => $svcId, 'require2fa' => true] + $svc);
check('service that wants two steps', $au($carl)['status'] === 'mfa_setup');
$adm->call('services.save', ['id' => $svcId] + $svc);
$carl->call('apps.revoke', ['id' => $carl->call('apps.list')['apps'][0]['id']]);
$demo = array_values(array_filter($carl->call('apps.list')['apps'], fn($a) => $a['client']['name'] === 'Demo'));
if ($demo) $carl->call('apps.revoke', ['id' => $demo[0]['id']]);
$uo = $tok(['code' => $approve($carl, $q, ['offline_access'])] + $ex, $basic);
check('service off', $adm->call('services.status', ['id' => $svcId, 'active' => false])['client']['active'] === false);
check('off: no authorization', $au($carl)['error'] === 'client_disabled');
check('off: no tokens', $ui($uo['access_token'])['http'] === 401 && $rf($uo['refresh_token'], $basic)['http'] === 401);
$adm->call('services.status', ['id' => $svcId, 'active' => true]);
$r = $adm->call('services.secret', ['id' => $svcId]);
check('new secret replaces the old one', $tok($ex, $basic)['http'] === 401 && $tok($ex, 'Basic ' . base64_encode("$cid:{$r['secret']}"))['error'] === 'invalid_grant');
check('sign-out address must be registered', $carl->call('oauth.logoutCheck', ['request' => ['id_token_hint' => $t1['id_token'], 'post_logout_redirect_uri' => 'https://evil.example/']])['url'] === null);
check('sign-out address', $carl->call('oauth.logoutCheck', ['request' => ['id_token_hint' => $t1['id_token'], 'post_logout_redirect_uri' => 'https://demo.example/bye', 'state' => 's']])['url'] === 'https://demo.example/bye?state=s');
$forged = $h64 . '.' . b64u(json_encode(['aud' => $cid, 'iss' => cfg('site')])) . '.' . $s64;
check('forged hint ignored', $carl->call('oauth.logoutCheck', ['request' => ['id_token_hint' => $forged, 'post_logout_redirect_uri' => 'https://demo.example/bye']])['url'] === null);

// ---------- two or more addresses: the consent, with the choice of the address, at every sign-in
$secNow = $r['secret']; // the secret made just above
$limits();
$eve = new Browser('192.0.2.140');
$r = $eve->call('auth.register', ['email' => 'eve@example.test', 'firstName' => 'Eve'] + $reg);
$eve->call('auth.verify', ['challenge' => $r['challenge'], 'code' => code_to('eve@example.test')]);
$r = $eve->call('emails.add', ['email' => 'eve2@example.test']);
$eve->call('emails.verify', ['challenge' => $r['challenge'], 'code' => code_to('eve2@example.test')]);
$eve2 = (int)$r['id'];
$eveId = (int)one('SELECT user_id FROM ' . t('emails') . " WHERE email = 'eve@example.test'")['user_id'];
$updates = fn() => (int)q('SELECT COUNT(*) FROM ' . t('events') . " WHERE user_id = ? AND kind = 'app_updated'", [$eveId])->fetchColumn();
$c = $au($eve);
check('two addresses: the first time, consent and not allowed yet', $c['status'] === 'consent' && $c['authorized'] === null && count($c['emails']) === 2, $c);
check('two addresses: allowed with the second one', strpos($eve->call('oauth.approve', ['request' => $q, 'scopes' => [], 'emailId' => $eve2])['url'] ?? '', 'code=') > 0);
$c = $au($eve);
check('two addresses: asked again, saying with which address', $c['status'] === 'consent' && ($c['authorized']['email'] ?? '') === 'eve2@example.test' && $c['emailId'] === $eve2 && isset($c['authorized']['since']), $c);
$eve->call('oauth.approve', ['request' => $q, 'scopes' => [], 'emailId' => $eve2]);
check('two addresses: the same choice again is not logged as a change', $updates() === 0);
$r = $eve->call('oauth.approve', ['request' => $q, 'scopes' => [], 'emailId' => (int)$c['emails'][0]['id'] === $eve2 ? (int)$c['emails'][1]['id'] : (int)$c['emails'][0]['id']]);
parse_str((string)parse_url($r['url'] ?? '', PHP_URL_QUERY), $p);
$te = $tok(['code' => $p['code'] ?? ''] + $ex, 'Basic ' . base64_encode("$cid:$secNow"));
check('two addresses: another choice reaches the service', (json_decode($dec(explode('.', $te['id_token'] ?? '..')[1]), true)['email'] ?? '') === 'eve@example.test', $te);
check('two addresses: a change of address is logged', $updates() === 1);
check('two addresses: prompt=none still signs in, with the last choice', $au($eve, ['prompt' => 'none'])['status'] === 'ready');
check('two addresses: a service that does not ask for the email is not asked again', $au($eve, ['scope' => 'openid profile'])['status'] === 'ready');
$eve->call('apps.revoke', ['id' => $eve->call('apps.list')['apps'][0]['id'] ?? 0]); // the checks at the end expect no grants left

// ---------- services made by the users
$limits();
$dev = new Browser('192.0.2.120');
$r = $dev->call('auth.register', ['email' => 'dev@example.test', 'firstName' => 'Dev'] + $reg);
$dev->call('auth.verify', ['challenge' => $r['challenge'], 'code' => code_to('dev@example.test')]);
check('my services need two steps', $dev->call('services.mine')['error'] === 'mfa_required');
check('creating needs two steps', $dev->call('services.save', ['name' => 'Ricette di Dev'] + $svc)['http'] === 403);
$r = $dev->call('2fa.email.start', []);
$dev->call('2fa.email.enable', ['challenge' => $r['challenge'], 'code' => code_to('dev@example.test')]);
check('my services, empty', ($dev->call('services.mine')['clients'] ?? null) === [] && $dev->call('services.mine')['max'] === 5);
check('not the admin list', $dev->call('admin.services')['http'] === 403);
foreach (['Google Login', 'PayPa1', 'SavAccount', 'Poste Italiane', 'Accedi qui'] as $n) check("name refused: $n", $dev->call('services.save', ['name' => $n] + $svc)['error'] === 'name_reserved');
$r = $dev->call('services.save', ['name' => 'Ricette di Dev'] + $svc);
$mineId = $r['client']['id'] ?? 0;
$mineCid = $r['client']['clientId'] ?? '';
check('a user creates a service', strlen($r['secret'] ?? '') === 43 && $r['client']['verified'] === false && $r['client']['owned'] === true, $r);
check('only their own are listed', array_column($dev->call('services.mine')['clients'], 'id') === [$mineId]);
check('the admin did not see it in their own list', !in_array($mineId, array_column($adm->call('services.mine')['clients'] ?? [], 'id'), true));
$q2 = ['client_id' => $mineCid] + $q;
check('it works at once', $au($dev, $q2)['status'] === 'consent');
check('the consent page says it is not verified', $au($dev, $q2)['client']['verified'] === false);
check('the services of the admins are verified', $au($dev)['client']['verified'] === true);
$dev2 = new Browser('192.0.2.121');
$r = $dev2->call('auth.register', ['email' => 'dev2@example.test', 'firstName' => 'Other'] + $reg);
$dev2->call('auth.verify', ['challenge' => $r['challenge'], 'code' => code_to('dev2@example.test')]);
$r = $dev2->call('2fa.email.start', []);
$dev2->call('2fa.email.enable', ['challenge' => $r['challenge'], 'code' => code_to('dev2@example.test')]);
$x = [$dev2->call('services.save', ['id' => $mineId, 'name' => 'Presa'] + $svc), $dev2->call('services.status', ['id' => $mineId, 'active' => false]), $dev2->call('services.secret', ['id' => $mineId]),
    $dev2->call('services.delete', ['id' => $mineId, 'confirm' => 'Ricette di Dev']), $carl->call('services.save', ['id' => $mineId] + $svc)];
check('another developer cannot touch it', array_column($x, 'http') === [404, 404, 404, 404, 403] && one('SELECT name, status FROM ' . t('clients') . ' WHERE id = ?', [$mineId]) === ['name' => 'Ricette di Dev', 'status' => 'active'], $x);
check('nor see it', $dev2->call('services.mine')['clients'] === []);
$list = $adm->call('admin.services');
$row = array_values(array_filter($list['clients'], fn($c) => $c['id'] === $mineId))[0] ?? [];
check('admins see it with its owner, to check first', ($row['owner']['email'] ?? '') === 'dev@example.test' && $list['clients'][0]['id'] === $mineId && $list['stats']['toCheck'] === 1, $list['stats']);
check('admins verify it', $adm->call('admin.service.review', ['id' => $mineId, 'verified' => true])['client']['verified'] === true);
check('the owner cannot verify', $dev->call('admin.service.review', ['id' => $mineId, 'verified' => true])['http'] === 403);
check('a new description keeps the check', $dev->call('services.save', ['id' => $mineId, 'name' => 'Ricette di Dev', 'description' => 'Nuove ricette'] + $svc)['client']['verified'] === true);
check('a new name has to be checked again', $dev->call('services.save', ['id' => $mineId, 'name' => 'Ricette di Dev 2'] + $svc)['client']['verified'] === false);
check('the owner can make a new secret', strlen($dev->call('services.secret', ['id' => $mineId])['secret'] ?? '') === 43);
$adm->call('admin.service.review', ['id' => $mineId, 'blocked' => true]);
check('blocked: no sign-in', $au($dev, $q2)['error'] === 'client_disabled');
$dev->call('services.status', ['id' => $mineId, 'active' => true]);
check('blocked: its owner cannot switch it on', $au($dev, $q2)['error'] === 'client_disabled' && $dev->call('services.mine')['clients'][0]['blocked'] === true);
$adm->call('admin.service.review', ['id' => $mineId, 'blocked' => false]);
check('unblocked', $au($dev, $q2)['status'] === 'consent');
for ($i = 2; $i <= 5; $i++) $dev->call('services.save', ['name' => "Servizio $i"] + $svc);
check('at most five', $dev->call('services.save', ['name' => 'Servizio 6'] + $svc)['error'] === 'services_max');
check('deleting needs the name', $dev->call('services.delete', ['id' => $mineId, 'confirm' => 'x'])['error'] === 'confirm_wrong');
check('the owner deletes it', $dev->call('services.delete', ['id' => $mineId, 'confirm' => 'Ricette di Dev 2'])['ok'] === true && count($dev->call('services.mine')['clients']) === 4);
$dev->call('account.delete', ['password' => $pw]);
check('their services go with the account', (int)q('SELECT COUNT(*) FROM ' . t('clients') . ' WHERE owner_id IS NOT NULL')->fetchColumn() === 0);

// ---------- sessions, data, deletion, admin on users
$c2 = new Browser('192.0.2.99');
$c2->call('auth.login', ['email' => 'carl@example.test', 'password' => $pw2]);
$list = $carl->call('sessions.list')['sessions'];
check('sessions', count($list) === 2 && count(array_filter($list, fn($x) => $x['current'])) === 1, $list);
check('full address is not kept', $list[0]['ip'] === '192.0.2.x');
check('cannot end sessions of others', (function () use ($b, $c2, $list) {
    foreach ($list as $l) $b->call('sessions.revoke', ['id' => $l['id']]);
    return $c2->call('auth.me')['user'] !== null;
})());
$carl->call('sessions.revokeOthers', []);
check('end the other sessions', $c2->call('auth.me')['user'] === null && $carl->call('auth.me')['user'] !== null);
$r = $carl->call('account.export', []);
check('export without secrets', isset($r['data']['profile']) && !preg_match('/argon2|token_hash|csrf|totp_secret/', json_encode($r)));
// Ada's unconfirmed claim on Carl's address is found too, under her own primary address
$users = array_values(array_filter($adm->call('admin.users', ['search' => 'carl@'])['users'], fn($x) => $x['email'] === 'carl@example.test'));
check('admin finds a user', count($users) === 1);
$linked = array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name']], all('SELECT c.id, c.name FROM ' . t('grants') . ' g JOIN ' . t('clients') . ' c ON c.id = g.client_id WHERE g.user_id = ? ORDER BY c.name, c.id', [$users[0]['id']]));
check('admin sees the services a user is connected to', $linked && $users[0]['services'] === $linked, [$users[0]['services'] ?? null, $linked]);
check('a user with no services has an empty list', ($adm->call('admin.users', ['search' => 'admin@'])['users'][0]['services'] ?? null) === [], $adm->call('admin.users', ['search' => 'admin@'])['users'][0] ?? null);
$adm->call('admin.user.status', ['id' => $users[0]['id'], 'active' => false]);
check('disabled user is out', $carl->call('auth.me')['user'] === null && $c2->call('auth.login', ['email' => 'carl@example.test', 'password' => $pw2])['error'] === 'disabled');
$adm->call('admin.user.status', ['id' => $users[0]['id'], 'active' => true]);
$carl->call('auth.login', ['email' => 'carl@example.test', 'password' => $pw2]);
check('delete needs the password', $carl->call('account.delete', ['password' => 'x'])['error'] === 'password_wrong');
check('delete', $carl->call('account.delete', ['password' => $pw2])['ok'] === true);
check('nothing is left', (int)q('SELECT COUNT(*) FROM ' . t('emails') . " WHERE email = 'carl@example.test' AND verified_at IS NOT NULL")->fetchColumn() === 0 && (int)q('SELECT COUNT(*) FROM ' . t('grants'))->fetchColumn() === 0);
$out = $adm->token;
check('sign out', $adm->call('auth.logout', [])['ok'] === true && $adm->token === '');
$adm->token = $out;
check('the old session is dead', $adm->call('auth.me')['user'] === null);
check('no clear tokens or addresses in the rate limits', (int)q('SELECT COUNT(*) FROM ' . t('attempts') . " WHERE subject LIKE '%192.%' OR subject LIKE '%@%'")->fetchColumn() === 0);

echo "$pass passed, $failed failed\n";
exit($failed ? 1 : 0);
