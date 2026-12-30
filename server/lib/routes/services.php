<?php
/**
 * SavAccount — services: every user with two-step verification can make up to MAX_OWN_SERVICES of their own; administrators
 * see and manage all of them. A service made by a user is "not verified" (the consent page says so) until an administrator
 * checks it, and again after its name, logo or website change. Administrators can also block a service.
 * A service without a logo set by hand shows the icon of its website (server/lib/icons.php): looked for when it is saved
 * (new, or with another site), again every time an administrator opens the list of the services, otherwise at its first use.
 */

declare(strict_types=1);

const MAX_OWN_SERVICES = 5;
const MAX_URIS = 20;        // return and sign-out addresses of a service, each
/**
 * Names that would pass for someone else's sign-in, compared without accents, spaces and look-alike digits ("G00gle Login").
 * Long names count anywhere in the name; short ones only as a whole word, so that "Science" or "Metallica" are fine.
 */
const RESERVED_ANYWHERE = ['savaccount', 'saveriomorelli', 'savcomponents', 'google', 'gmail', 'microsoft', 'outlook', 'icloud', 'facebook', 'instagram',
    'whatsapp', 'github', 'gitlab', 'amazon', 'paypal', 'stripe', 'twitter', 'linkedin', 'yahoo', 'agenziaentrate', 'unicredit', 'satispay', 'intesasanpaolo'];
const RESERVED_WORDS = ['apple', 'meta', 'aruba', 'spid', 'cie', 'poste', 'inps', 'intesa', 'nexi', 'bank', 'banca', 'login', 'signin', 'accedi', 'verify',
    'verifica', 'support', 'official', 'ufficiale', 'admin', 'savaccount'];

/** The session of who may manage services: administrators, or a user with two-step verification. */
$who = function (bool $write) {
    $s = $write ? sudo_writer() : require_session();
    if (is_master($s['user'])) return require_master($s) + ['master' => true];
    return require_developer($s) + ['master' => false];
};

/** The service of the request, if this person may manage it. */
$mine = function (array $s): array {
    $c = client_row((int)(body()['id'] ?? 0));
    if (!$c || (!$s['master'] && (int)$c['owner_id'] !== (int)$s['user_id'])) fail('not_found', 404);
    return $c;
};

$reserved = function (string $name): bool {
    $ascii = function_exists('iconv') ? (iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $name) ?: $name) : $name;
    $plain = strtolower(strtr($ascii, ['0' => 'o', '1' => 'l', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't', '@' => 'a', '$' => 's']));
    $joined = preg_replace('/[^a-z]/', '', $plain);
    foreach (RESERVED_ANYWHERE as $r) if (strpos($joined, $r) !== false) return true;
    // "SignIn" counts as "sign in": capital letters inside a word start a new one
    $words = preg_split('/[^a-z]+/', strtolower(preg_replace('/(?<=[a-z])(?=[A-Z])/', ' ', strtr($ascii, ['0' => 'o', '1' => 'l', '3' => 'e', '4' => 'a', '5' => 's', '@' => 'a']))), -1, PREG_SPLIT_NO_EMPTY);
    $pairs = array_map(fn($i) => $words[$i] . $words[$i + 1], array_keys(array_slice($words, 0, -1)));
    return (bool)array_intersect(array_merge($words, $pairs), RESERVED_WORDS);
};

$find = function (): array {
    $c = client_row((int)(body()['id'] ?? 0));
    if (!$c) fail('not_found', 404);
    return $c;
};

$link = function (string $key): string {
    $v = s($key, 500);
    if ($v === '') return '';
    if (!preg_match('~^https://[^\s<>"\']+$~', $v) || !filter_var($v, FILTER_VALIDATE_URL)) fail('url_invalid', 422, ['field' => $key]);
    return $v;
};

/** Addresses to come back to: https, loopback while developing, or an app scheme for native apps. No wildcards. */
$uris = function (string $key, bool $public, bool $needed): array {
    $out = [];
    foreach ((array)(body()[$key] ?? []) as $u) {
        if (!is_string($u) || trim($u) === '') continue;
        $u = trim($u);
        $https = preg_match('~^https://[a-z0-9.-]+(:\d+)?(/[^\s#*<>"]*)?$~i', $u) && filter_var($u, FILTER_VALIDATE_URL);
        $local = preg_match('~^http://(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?(/[^\s#*<>"]*)?$~', $u);
        $app = $public && preg_match('~^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+:/[^\s#*<>"]*$~', $u); // com.example.app:/callback
        if (strlen($u) > 500 || !($https || $local || $app)) fail('url_invalid', 422, ['field' => $key, 'value' => mb_substr($u, 0, 100)]);
        $out[] = $u;
    }
    $out = array_values(array_unique($out));
    if (count($out) > MAX_URIS || ($needed && !$out)) fail('uris_count', 422, ['field' => $key, 'max' => MAX_URIS]);
    return $out;
};

$show = function (array $c, bool $master = false): array {
    $owner = $master && $c['owner_id'] ? one('SELECT u.first_name, u.last_name, (SELECT e.email FROM ' . t('emails') . ' e WHERE e.user_id = u.id ORDER BY e.is_primary DESC, e.id LIMIT 1) AS email FROM ' . t('users') . ' u WHERE u.id = ?', [$c['owner_id']]) : null;
    return public_client($c) + [
        'owned' => (bool)$c['owner_id'], 'owner' => $owner ? ['name' => trim($owner['first_name'] . ' ' . $owner['last_name']), 'email' => $owner['email']] : null,
        'enabled' => $c['status'] === 'active', 'blocked' => !empty($c['blocked_at']),
        'id' => (int)$c['id'], 'clientId' => $c['client_id'], 'type' => $c['type'],
        'redirectUris' => json_decode($c['redirect_uris'], true), 'logoutUris' => json_decode($c['logout_uris'], true),
        'required' => explode(' ', $c['scopes_required']), 'optional' => array_values(array_filter(explode(' ', $c['scopes_optional']))),
        'pairwise' => (bool)$c['pairwise'], 'require2fa' => (bool)$c['require_2fa'],
        'users' => (int)q('SELECT COUNT(*) FROM ' . t('grants') . ' WHERE client_id = ?', [$c['id']])->fetchColumn(),
        'lastUsedAt' => iso(q('SELECT MAX(last_used_at) FROM ' . t('grants') . ' WHERE client_id = ?', [$c['id']])->fetchColumn() ?: null),
        'createdAt' => iso($c['created_at']),
    ];
};

return [
    /** The services of this person (administrators: theirs too, the others are in admin.services). */
    'services.mine' => function () use ($who, $show) {
        $s = $who(false);
        ok(['clients' => array_map(fn($c) => $show($c), all('SELECT * FROM ' . t('clients') . ' WHERE owner_id = ? ORDER BY name', [$s['user_id']])),
            'max' => $s['master'] ? null : MAX_OWN_SERVICES, 'scopes' => SCOPES, 'issuer' => cfg('site')]);
    },

    'admin.services' => function () use ($show) {
        require_master(require_session());
        icon_refresh_all(); // the icons taken from the websites, looked for again: the pictures of this list ask for them
        $count = fn(string $sql) => (int)q($sql)->fetchColumn();
        ok(['clients' => array_map(fn($c) => $show($c, true), all('SELECT * FROM ' . t('clients') . ' ORDER BY (verified_at IS NULL AND blocked_at IS NULL) DESC, name')), 'stats' => [
            'users' => $count('SELECT COUNT(*) FROM ' . t('users') . " WHERE status = 'active'"),
            'twoStep' => $count('SELECT COUNT(*) FROM ' . t('users') . " u WHERE u.status = 'active' AND " . two_step_sql()),
            'sessions' => $count('SELECT COUNT(*) FROM ' . t('sessions') . ' WHERE expires_at > UTC_TIMESTAMP()'),
            'toCheck' => $count('SELECT COUNT(*) FROM ' . t('clients') . ' WHERE verified_at IS NULL AND blocked_at IS NULL'),
        ]]);
    },

    'services.save' => function () use ($who, $mine, $link, $uris, $show, $reserved) {
        $s = $who(true);
        $old = !empty(body()['id']) ? $mine($s) : null;
        $name = s('name', 80);
        if (mb_strlen($name) < 2) fail('name_invalid', 422, ['field' => 'name']);
        if (!$s['master'] && $reserved($name)) fail('name_reserved', 422, ['field' => 'name']);
        if (!$old && !$s['master'] && (int)q('SELECT COUNT(*) FROM ' . t('clients') . ' WHERE owner_id = ?', [$s['user_id']])->fetchColumn() >= MAX_OWN_SERVICES) fail('services_max', 409, ['max' => MAX_OWN_SERVICES]);
        $type = $old ? $old['type'] : (s('type', 20) === 'public' ? 'public' : 'confidential');
        $required = scope_sort(array_merge(['openid'], array_filter((array)(body()['required'] ?? []), 'is_string')));
        $optional = array_values(array_diff(scope_sort(array_filter((array)(body()['optional'] ?? []), 'is_string')), $required));
        $row = [
            'name' => $name, 'description' => s('description', 300), 'homepage_url' => $link('homepage'), 'logo_url' => $link('logo'),
            'privacy_url' => $link('privacy'), 'terms_url' => $link('terms'),
            'redirect_uris' => json_encode($uris('redirectUris', $type === 'public', true), JSON_UNESCAPED_SLASHES),
            'logout_uris' => json_encode($uris('logoutUris', $type === 'public', false), JSON_UNESCAPED_SLASHES),
            'scopes_required' => implode(' ', $required), 'scopes_optional' => implode(' ', $optional),
            'require_2fa' => empty(body()['require2fa']) ? 0 : 1, 'updated_at' => now_utc(),
        ];
        // what people recognise a service by: changed by its owner, it has to be checked again
        $looks = fn(array $c) => [$c['name'], $c['logo_url'], $c['homepage_url']];
        if ($old && !$s['master'] && $looks($old) !== $looks($row)) $row['verified_at'] = null;
        $secret = null;
        if ($old) {
            // the kind of identifier never changes: the service would no longer recognise its users
            q('UPDATE ' . t('clients') . ' SET ' . implode(', ', array_map(fn($k) => "$k = ?", array_keys($row))) . ' WHERE id = ?', array_merge(array_values($row), [$old['id']]));
            $id = (int)$old['id'];
        } else {
            $secret = $type === 'confidential' ? new_token() : null;
            $row += ['client_id' => bin2hex(random_bytes(12)), 'secret_hash' => $secret ? token_hash($secret) : null, 'type' => $type, 'pairwise' => (body()['pairwise'] ?? true) === false ? 0 : 1,
                'owner_id' => $s['master'] && empty(body()['mine']) ? null : $s['user_id'], 'verified_at' => $s['master'] ? now_utc() : null, 'created_at' => now_utc()];
            q('INSERT INTO ' . t('clients') . ' (' . implode(', ', array_keys($row)) . ') VALUES (' . implode(',', array_fill(0, count($row), '?')) . ')', array_values($row));
            $id = (int)db()->lastInsertId();
        }
        log_event((int)$s['user_id'], $old ? 'admin_client_saved' : 'admin_client_created', $name);
        icon_image(client_row($id)); // the icon of its site, if it has no logo: looked for now when new or its site changed
        ok(['client' => $show(client_row($id), $s['master']), 'secret' => $secret]);
    },

    'services.secret' => function () use ($who, $mine) {
        $s = $who(true);
        $c = $mine($s);
        if ($c['type'] !== 'confidential') fail('bad_request');
        $secret = new_token();
        q('UPDATE ' . t('clients') . ' SET secret_hash = ?, updated_at = ? WHERE id = ?', [token_hash($secret), now_utc(), $c['id']]);
        log_event((int)$s['user_id'], 'admin_client_secret', $c['name']);
        ok(['secret' => $secret]);
    },

    /** On or off, by its owner (or an administrator). A blocked service stays off whatever its owner does. */
    'services.status' => function () use ($who, $mine, $show) {
        $s = $who(true);
        $c = $mine($s);
        $on = !empty(body()['active']);
        q('UPDATE ' . t('clients') . ' SET status = ?, updated_at = ? WHERE id = ?', [$on ? 'active' : 'disabled', now_utc(), $c['id']]);
        if (!$on) foreach (['tokens', 'codes'] as $table) q('DELETE FROM ' . t($table) . ' WHERE client_id = ?', [$c['id']]);
        log_event((int)$s['user_id'], $on ? 'admin_client_on' : 'admin_client_off', $c['name']);
        ok(['client' => $show(client_row((int)$c['id']), $s['master'])]);
    },

    'services.delete' => function () use ($who, $mine) {
        $s = $who(true);
        $c = $mine($s);
        if (s('confirm', 80) !== $c['name']) fail('confirm_wrong', 422);
        q('DELETE FROM ' . t('clients') . ' WHERE id = ?', [$c['id']]);
        log_event((int)$s['user_id'], 'admin_client_deleted', $c['name']);
        ok();
    },

    /** /icon/<client_id>: the icon of a service without a logo, taken from its website (fetched now the first time); /icon/<client_id>/<app>: of an app that shares it. Public. */
    'icon.get' => function () {
        $c = client_by_id($GLOBALS['icon_client'] ?? '');
        $app = $GLOBALS['icon_app'] ?? '';
        $png = !$c ? null : ($app !== '' ? app_image($c, $app) : icon_image($c));
        header("Content-Security-Policy: default-src 'none'; sandbox");
        if ($png === null) {
            header('Cache-Control: no-store');
            http_response_code(404);
            exit;
        }
        $etag = '"' . substr(hash('sha256', $png), 0, 12) . '"';
        header(isset($_GET['check']) ? 'Cache-Control: no-cache' : 'Cache-Control: public, max-age=86400'); // ?check is asked again every time
        header('ETag: ' . $etag);
        if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
            http_response_code(304);
            exit;
        }
        header('Content-Type: image/png');
        header('Content-Length: ' . strlen($png));
        echo $png;
        exit;
    },

    /** Administrators only: checked (or no longer), blocked (or no longer). */
    'admin.service.review' => function () use ($show) {
        $s = require_master(sudo_writer());
        $c = client_row((int)(body()['id'] ?? 0));
        if (!$c) fail('not_found', 404);
        $set = [];
        if (array_key_exists('verified', body())) $set['verified_at'] = body()['verified'] ? ($c['verified_at'] ?: now_utc()) : null;
        if (array_key_exists('blocked', body())) $set['blocked_at'] = body()['blocked'] ? ($c['blocked_at'] ?: now_utc()) : null;
        if (!$set) fail('bad_request');
        q('UPDATE ' . t('clients') . ' SET ' . implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))) . ', updated_at = ? WHERE id = ?', array_merge(array_values($set), [now_utc(), $c['id']]));
        if (!empty(body()['blocked'])) foreach (['tokens', 'codes'] as $table) q('DELETE FROM ' . t($table) . ' WHERE client_id = ?', [$c['id']]);
        log_event((int)$s['user_id'], !empty(body()['blocked']) ? 'admin_client_blocked' : (!empty(body()['verified']) ? 'admin_client_verified' : 'admin_client_saved'), $c['name']);
        ok(['client' => $show(client_row((int)$c['id']), true)]);
    },
];
