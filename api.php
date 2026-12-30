<?php
/**
 * SavAccount — the only entrance to the server: /api/<action>, /oauth/<endpoint>, /.well-known/<document>, /cron/cleanup,
 * /picture/<key>, /icon/<client_id>
 * (.htaccess sends them here). The code is in server/, which is never served.
 *
 *  - the session is a HttpOnly cookie of this site (scripts never see the token);
 *  - requests that other sites make with the visitor's cookie are refused;
 *  - the OAuth endpoints never read the cookie, so services can call them from anywhere.
 */

declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zlib.output_compression', '0'); // the answer says its length, see send_json()
header_remove('X-Powered-By');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

foreach (['bootstrap', 'mail', 'totp', 'webauthn', 'picture', 'icons', 'accounts', 'oidc'] as $lib) require __DIR__ . "/server/lib/$lib.php";

set_exception_handler(function (Throwable $e) {
    // the message may contain data of the request: only its kind and place are logged
    error_log('SavAccount API: ' . get_class($e) . ' ' . $e->getCode() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine());
    send_json(['ok' => false, 'error' => 'server', 'detail' => cfg('debug') ? $e->getMessage() : null], 500);
});

const OIDC = ['oauth/token' => 'oidc.token', 'oauth/userinfo' => 'oidc.userinfo', 'oauth/revoke' => 'oidc.revoke', 'oauth/jwks' => 'oidc.jwks',
    '.well-known/openid-configuration' => 'oidc.config', '.well-known/oauth-authorization-server' => 'oidc.config'];
// what can be read with GET; everything else is a POST
const READABLE = ['auth.me', 'emails.list', 'sessions.list', 'events.list', 'apps.list', '2fa.passkeys', 'picture.get', 'icon.get', 'services.mine', 'admin.services', 'health', 'health.mail', 'oidc.config', 'oidc.jwks', 'oidc.userinfo', 'cron.cleanup'];
const FILES = ['auth' => 'auth', 'profile' => 'account', 'emails' => 'account', 'password' => 'account', '2fa' => 'account', 'sessions' => 'account', 'events' => 'account',
    'apps' => 'account', 'account' => 'account', 'picture' => 'account', 'oauth' => 'oidc', 'oidc' => 'oidc', 'admin' => 'admin', 'services' => 'services', 'icon' => 'services', 'health' => 'system', 'cron' => 'system'];

if (!credentials() || !cfg('enabled')) fail('unavailable', 503);
if (!is_https() && !is_local_site()) fail('https_required', 403);

$path = trim((string)parse_url((string)$_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
$method = (string)$_SERVER['REQUEST_METHOD'];
$oidc = isset(OIDC[$path]);
if ($oidc) $r = OIDC[$path];
elseif (preg_match('~^picture/([A-Za-z0-9_-]{43})$~', $path, $m)) [$r, $picture_key] = ['picture.get', $m[1]];
elseif (preg_match('~^icon/([a-z0-9]{24})(?:/([a-f0-9]{16}))?$~', $path, $m)) [$r, $icon_client, $icon_app] = ['icon.get', $m[1], $m[2] ?? ''];
elseif ($path === 'cron/cleanup') $r = 'cron.cleanup';
elseif (preg_match('~^api/([a-z0-9]+(?:\.[a-zA-Z0-9]+){0,2})$~', $path, $m) && !preg_match('~^(oidc|cron|picture|icon)\.~', $m[1])) $r = $m[1];
else fail('not_found', 404);

if ($oidc) {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    if ($method === 'OPTIONS') {
        header('Access-Control-Max-Age: 3600');
        http_response_code(204);
        exit;
    }
} elseif (!in_array($r, ['cron.cleanup', 'picture.get', 'icon.get'], true)) { // pictures and icons are public: like the cron they never see the cookie
    if (strtolower((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin')) !== 'same-origin') fail('forbidden', 403);
    if ($method === 'POST') {
        if (rtrim((string)($_SERVER['HTTP_ORIGIN'] ?? ''), '/') !== cfg('site')) fail('forbidden', 403);
        // the picture is sent as it is (the route checks its type); everything else is JSON
        if ($r !== 'profile.picture' && stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) fail('bad_request', 415);
    }
    read_session_cookie(); // only here: the OAuth endpoints and the cron never see it
}
if ($method === 'HEAD') $method = $_SERVER['REQUEST_METHOD'] = 'GET';
if (!in_array($method, ['GET', 'POST'], true)) fail('bad_method', 405);
if ($method === 'GET' && !in_array($r, READABLE, true)) fail('bad_method', 405);

$file = in_array($r, ['admin.services', 'admin.service.review'], true) ? 'services' : FILES[explode('.', $r)[0]] ?? null;
$routes = $file ? require __DIR__ . "/server/lib/routes/$file.php" : [];
if (!isset($routes[$r])) fail('not_found', 404);
housekeeping();
$routes[$r]();
