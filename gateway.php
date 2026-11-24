<?php
/**
 * SavAccount — gateway between the browser and the API on saveriomorelli.com.
 *
 *  - keeps the session in a HttpOnly cookie of savaccount.eu (scripts never see the token);
 *  - refuses requests that other sites make with the visitor's cookie;
 *  - adds the shared key the API requires, and the visitor's address for its rate limits.
 *
 * .htaccess sends here /api/<action>, /oauth/<endpoint> and /.well-known/<document>.
 */

declare(strict_types=1);

ini_set('display_errors', '0');
header_remove('X-Powered-By');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

const OIDC = ['oauth/token' => 'oidc.token', 'oauth/userinfo' => 'oidc.userinfo', 'oauth/revoke' => 'oidc.revoke', 'oauth/jwks' => 'oidc.jwks',
    '.well-known/openid-configuration' => 'oidc.config', '.well-known/oauth-authorization-server' => 'oidc.config'];

function stop(string $error, int $code): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => false, 'error' => $error]);
    exit;
}

$file = getenv('SAVACCOUNT_GATEWAY') ?: __DIR__ . '/gateway-config.php';
$cfg = is_file($file) ? require $file : null;
if (!is_array($cfg) || empty($cfg['api_url']) || strlen((string)($cfg['gateway_key'] ?? '')) < 64) stop('unavailable', 503);

$path = trim((string)parse_url((string)$_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
$method = (string)$_SERVER['REQUEST_METHOD'];
$oidc = OIDC[$path] ?? null;
if ($oidc === null && !preg_match('~^api/([a-z0-9]+(?:\.[a-zA-Z0-9]+){1,2})$~', $path, $m)) stop('not_found', 404);
$action = $oidc ?? $m[1];
if ($oidc === null && strpos($action, 'oidc.') === 0) stop('not_found', 404);

$https = (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') || strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https' || ($_SERVER['SERVER_PORT'] ?? '') === '443';
$local = !empty($cfg['local']);
if (!$https && !$local) stop('https_required', 403);
$cookie = $local ? 'savaccount_dev' : '__Host-savaccount';

if ($oidc !== null) {
    // services call these, also from a browser app: no cookie is ever read here, so any origin is fine
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    if ($method === 'OPTIONS') {
        header('Access-Control-Max-Age: 3600');
        http_response_code(204);
        exit;
    }
} else {
    $site = strtolower((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin'));
    if ($site !== 'same-origin') stop('forbidden', 403);
    if ($method === 'POST') {
        $origin = rtrim((string)($_SERVER['HTTP_ORIGIN'] ?? ''), '/');
        if ($origin !== rtrim((string)$cfg['site_url'], '/')) stop('forbidden', 403);
    }
}
if (!in_array($method, ['GET', 'POST'], true)) stop('bad_method', 405);

// ---------- call

$headers = [
    'X-Sav-Gateway: ' . $cfg['gateway_key'],
    'X-Sav-Client-IP: ' . preg_replace('/[^0-9a-fA-F:.]/', '', (string)($_SERVER['REMOTE_ADDR'] ?? '')),
    'X-Sav-User-Agent: ' . substr(preg_replace('/[^\x20-\x7E]/', '', (string)($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 250),
    'Expect:',
];
$type = preg_replace('/[^\x20-\x7E]/', '', (string)($_SERVER['CONTENT_TYPE'] ?? ''));
if ($method === 'POST') $headers[] = 'Content-Type: ' . ($type !== '' ? $type : 'application/octet-stream');
if ($oidc !== null) {
    $auth = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($auth === '' && isset($_SERVER['PHP_AUTH_USER'])) $auth = 'Basic ' . base64_encode($_SERVER['PHP_AUTH_USER'] . ':' . ($_SERVER['PHP_AUTH_PW'] ?? ''));
    if ($auth !== '' && strlen($auth) < 2000 && preg_match('/^[\x20-\x7E]+$/', $auth)) $headers[] = 'X-Sav-Authorization: ' . $auth;
} else {
    $token = $_COOKIE[$cookie] ?? '';
    if (is_string($token) && preg_match('/^[A-Za-z0-9_-]{43}$/', $token)) $headers[] = 'X-Sav-Token: ' . $token;
    $csrf = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if (preg_match('/^[A-Za-z0-9_-]{43}$/', $csrf)) $headers[] = 'X-CSRF-Token: ' . $csrf;
}
$body = $method === 'POST' ? (string)file_get_contents('php://input', false, null, 0, 65537) : '';
if (strlen($body) > 65536) stop('too_large', 413);

$back = [];
$ch = curl_init($cfg['api_url'] . '?r=' . rawurlencode($action));
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 6,
    CURLOPT_HTTPHEADER => $headers, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_USERAGENT => 'savaccount.eu gateway',
    CURLOPT_HEADERFUNCTION => function ($ch, string $line) use (&$back): int {
        $p = explode(':', $line, 2);
        if (count($p) === 2) $back[strtolower(trim($p[0]))] = trim($p[1]);
        return strlen($line);
    },
]);
if ($method === 'POST') curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body]);
$out = curl_exec($ch);
$status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
if (!is_string($out) || $status < 200 || $status >= 600 || ($status >= 300 && $status < 400)) stop('unavailable', 502);

// ---------- answer

if ($oidc === null && preg_match('/^([A-Za-z0-9_-]{43})?;(-?\d+)$/', $back['x-sav-set-token'] ?? '', $m)) {
    $life = (int)$m[2];
    setcookie($cookie, $m[1], ['expires' => $life < 0 ? 1 : ($life > 0 ? time() + $life : 0), 'path' => '/', 'secure' => !$local, 'httponly' => true, 'samesite' => 'Lax']);
}
http_response_code($status);
header('Content-Type: ' . ($back['content-type'] ?? 'application/json; charset=utf-8'));
header('Cache-Control: ' . ($oidc !== null && $status === 200 ? ($back['cache-control'] ?? 'no-store') : 'no-store'));
if ($oidc !== null && isset($back['www-authenticate'])) header('WWW-Authenticate: ' . $back['www-authenticate']);
echo $out;
