<?php
/**
 * SavAccount — the icon of a service that has no logo of its own.
 *
 * The server takes it from the service's website (its homepage, or else the folder of its first https return address),
 * one folder at a time, from the deepest to the root of the site (https://example.com/app/, then https://example.com/),
 * so a service in a folder of a larger site gets its own icon and not the site's: at each level the icons its page
 * declares (apple-touch-icon, icon), then apple-touch-icon.png and favicon.ico of that folder. What arrives is
 * never kept as it is: it is decoded and saved again as a new PNG of up to 128 px, and served from this site at
 * /icon/<client_id>. So the browser of the person contacts nobody else, and no third-party favicon service learns which
 * services people use. SVG icons are skipped (they can carry scripts).
 *
 * Only public https addresses are fetched (no private or reserved IPs, the address checked is the one used, redirects
 * checked one by one), with short time and size limits. The first request for an icon fetches it, and so does the first
 * request after it is due again: ICON_DAYS after it was found, a day after it was not, or when an administrator opens the
 * list of the services (icon_refresh_all). While it is fetched again the old icon stays, and it is kept if nothing better
 * comes (the site may be down for a moment).
 *
 * A service shared by several apps, each in a folder of its own (the games of a portal, which recognise the same person
 * with the same identifier), shows the app that asks: see "Apps that share a service" at the end.
 */

declare(strict_types=1);

const ICON_SIZE = 128;                 // largest side of the saved PNG
const ICON_DAYS = 30;
const ICON_PAGE_BYTES = 512 * 1024;    // of the homepage: the <head> is at the start
const ICON_FILE_BYTES = 1024 * 1024;
const ICON_SECONDS = 4;                // each request
const ICON_BUDGET = 12;                // all the requests for one icon
const ICON_LEVELS = 4;                 // folders looked at, from the deepest
const ICON_TRIES = 4;                  // pictures tried in each folder
const ICON_DUE = '1970-01-02 00:00:00'; // checked_at of an icon to look for again at once
const APP_BUDGET = 6;                  // all the requests for the name and the icon of an app: the person is waiting

/** The page the icon is taken from: the homepage, else the folder of the first https return address; '' for apps without a site. */
function icon_source(array $c): string
{
    if (preg_match('~^https://~i', (string)$c['homepage_url'])) return (string)$c['homepage_url'];
    foreach (json_decode((string)$c['redirect_uris'], true) ?: [] as $u) {
        if (is_string($u) && preg_match('~^https://~i', $u) && ($host = parse_url($u, PHP_URL_HOST))) {
            return 'https://' . strtolower($host) . preg_replace('~/[^/]*$~', '/', (string)(parse_url($u, PHP_URL_PATH) ?: '/'));
        }
    }
    return '';
}

/** The folder of an address, ending with "/": /app stays a folder (/app/), /app/index.html is in /app/. */
function icon_folder(string $url): string
{
    $path = (string)(parse_url($url, PHP_URL_PATH) ?: '/');
    if (substr($path, -1) !== '/') $path = strpos((string)strrchr($path, '/'), '.') !== false ? preg_replace('~/[^/]*$~', '/', $path) : $path . '/';
    return 'https://' . strtolower((string)parse_url($url, PHP_URL_HOST)) . $path;
}

/** The pages to look at, from the given one up to the root of its site: /a/b → /a/b, /a/, /. */
function icon_levels(string $page): array
{
    $levels = [$page];
    for ($folder = icon_folder($page); count($levels) < ICON_LEVELS - 1 && preg_match('~^(https://[^/]+)(/.*/)[^/]+/$~', $folder, $m); ) $levels[] = $folder = $m[1] . $m[2];
    $root = icon_folder($page);
    $root = substr($root, 0, strpos($root, '/', 8) + 1);
    if (!in_array($root, $levels, true) && rtrim($page, '/') !== rtrim($root, '/')) $levels[] = $root;
    return $levels;
}

/** An icon to look for again: found ICON_DAYS ago, not found a day ago, or marked by icon_refresh_all(). */
function icon_due(array $r): bool
{
    return $r['checked_at'] < now_utc($r['found'] ? -ICON_DAYS * 86400 : -86400);
}

/**
 * The address of the icon for the pages of this site, or null when there is none to show (the page shows the initial).
 * "?check" (never kept by the browser) when it is to be looked for: the request for the picture does it.
 */
function icon_url(array $c): ?string
{
    if ((string)$c['logo_url'] !== '' || ($src = icon_source($c)) === '') return null;
    $r = one('SELECT source, version, checked_at, image IS NOT NULL AS found FROM ' . t('client_icons') . ' WHERE client_id = ?', [$c['id']]);
    if (!$r || $r['source'] !== $src || icon_due($r)) return '/icon/' . $c['client_id'] . '?check';
    return $r['found'] ? '/icon/' . $c['client_id'] . '?v=' . $r['version'] : null;
}

/** The PNG of the icon, looked for now if it was never looked for, its site changed or it is due; null when there is none. */
function icon_image(array $c): ?string
{
    if ((string)$c['logo_url'] !== '' || ($src = icon_source($c)) === '') return null;
    $r = one('SELECT source, image, checked_at, image IS NOT NULL AS found FROM ' . t('client_icons') . ' WHERE client_id = ?', [$c['id']]);
    if ($r && $r['source'] === $src) {
        if (!icon_due($r)) return $r['image'];
        // looked for again, keeping the old one; whoever moves checked_at first does it, the others get the old one
        if (!q('UPDATE ' . t('client_icons') . ' SET checked_at = ? WHERE client_id = ? AND checked_at = ?', [now_utc(), $c['id'], $r['checked_at']])->rowCount()) return $r['image'];
    } else {
        // another site (or the first time): the old icon is not its icon. The row first, so requests arriving meanwhile wait
        q('INSERT INTO ' . t('client_icons') . " (client_id, source, image, version, checked_at) VALUES (?, ?, NULL, '', ?)
            ON DUPLICATE KEY UPDATE source = VALUES(source), image = NULL, version = '', checked_at = VALUES(checked_at)", [$c['id'], $src, now_utc()]);
        $r = null;
    }
    $png = icon_fetch($src);
    if ($png === null) return $r['image'] ?? null;
    q('UPDATE ' . t('client_icons') . ' SET image = ?, version = ? WHERE client_id = ? AND source = ?', [$png, substr(hash('sha256', $png), 0, 12), $c['id'], $src]);
    return $png;
}

/**
 * Every icon taken from a website (services without a logo set by hand) to look for again, found or not: the pictures
 * of the list of the services ask for them. Not those looked for in the last $minutes, so reloading the page does not
 * fetch them all again.
 */
function icon_refresh_all(int $minutes = 5): void
{
    q('UPDATE ' . t('client_icons') . ' i JOIN ' . t('clients') . " c ON c.id = i.client_id SET i.checked_at = ? WHERE c.logo_url = '' AND i.checked_at < ? AND i.checked_at > ?",
        [ICON_DUE, now_utc(-60 * $minutes), ICON_DUE]);
    q('UPDATE ' . t('client_apps') . ' SET checked_at = ? WHERE checked_at < ? AND checked_at > ?', [ICON_DUE, now_utc(-60 * $minutes), ICON_DUE]);
}

/**
 * Looks for the icon of a page, one folder at a time from its own up to the root of the site (the first folder with an
 * icon wins); the PNG made again, or null.
 */
function icon_fetch(string $page): ?string
{
    if (!function_exists('curl_init') || !function_exists('imagecreatefromstring') || !function_exists('imagepng')) return null;
    $deadline = microtime(true) + ICON_BUDGET;
    $tried = [];
    foreach (icon_levels($page) as $level) {
        if (microtime(true) > $deadline) break;
        $png = icon_of_page($level, icon_get($level, ICON_PAGE_BYTES, $deadline, true), $deadline, $tried);
        if ($png !== null) return $png;
    }
    return null;
}

/** The icon of one page ($html: what icon_get() gave for it) or of its folder. $tried: the addresses already asked, never asked twice. */
function icon_of_page(string $page, ?array $html, float $deadline, array &$tried): ?string
{
    $found = [];
    $folder = icon_folder($html['url'] ?? $page); // where the page really is, after its redirects
    if ($html && preg_match('~html~', $html['type'])) $found = icon_links($html['body'], $html['url']);
    // the largest first (up to 512 px, bigger ones after), the order of the page between equals
    usort($found, fn($a, $b) => [$a['size'] > 512, -$a['size'], $a['order']] <=> [$b['size'] > 512, -$b['size'], $b['order']]);
    // then the usual places of this folder, for pages that do not declare their icons
    $found[] = ['url' => $folder . 'apple-touch-icon.png'];
    $found[] = ['url' => $folder . 'favicon.ico'];
    $n = 0;
    foreach ($found as $f) {
        if (isset($tried[$f['url']]) || $n >= ICON_TRIES || microtime(true) > $deadline) continue;
        $tried[$f['url']] = true;
        $n++;
        if (preg_match('~^data:image/[a-z.+-]+;base64,(.+)$~is', $f['url'], $m)) $bytes = base64_decode($m[1], true) ?: '';
        else $bytes = (icon_get($f['url'], ICON_FILE_BYTES, $deadline, false)['body'] ?? '');
        $png = $bytes !== '' ? icon_png($bytes) : null;
        if ($png !== null) return $png;
    }
    return null;
}

/** The icons a page declares: [url, size, order]. */
function icon_links(string $html, string $base): array
{
    $out = [];
    if (preg_match('~<base\b[^>]*\bhref\s*=\s*["\']?([^"\'\s>]+)~i', $html, $b)) $base = icon_absolute(html_entity_decode($b[1], ENT_QUOTES | ENT_HTML5), $base) ?? $base;
    preg_match_all('~<link\b[^>]*>~i', $html, $tags);
    foreach ($tags[0] as $i => $tag) {
        preg_match_all('~([a-z:-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>"\']+))~i', $tag, $a, PREG_SET_ORDER);
        $attr = [];
        foreach ($a as $x) $attr[strtolower($x[1])] ??= html_entity_decode(($x[2] ?? '') . ($x[3] ?? '') . ($x[4] ?? ''), ENT_QUOTES | ENT_HTML5);
        $rel = ' ' . strtolower(preg_replace('~\s+~', ' ', $attr['rel'] ?? '')) . ' ';
        $touch = strpos($rel, ' apple-touch-icon') !== false; // also -precomposed
        if (!$touch && strpos($rel, ' icon ') === false) continue; // "icon", "shortcut icon"; not "mask-icon"
        $href = trim($attr['href'] ?? '');
        $type = strtolower($attr['type'] ?? '');
        if ($href === '' || strpos($type, 'svg') !== false || preg_match('~\.svgz?([?#]|$)~i', $href) || preg_match('~^data:image/svg~i', $href)) continue;
        $size = 0;
        if (preg_match_all('~(\d+)\s*x\s*(\d+)~i', $attr['sizes'] ?? '', $s)) $size = max(array_map('intval', $s[1]));
        if (!$size) $size = $touch ? 180 : 32; // what they usually are
        $url = stripos($href, 'data:') === 0 ? $href : icon_absolute($href, $base);
        if ($url !== null) $out[] = ['url' => $url, 'size' => $size, 'order' => $i];
    }
    return $out;
}

/** An address of the page as an absolute https one (http ones become https), or null. */
function icon_absolute(string $href, string $base): ?string
{
    if (preg_match('~^[a-z][a-z0-9+.-]*:~i', $href)) return preg_match('~^https?://~i', $href) ? preg_replace('~^http:~i', 'https:', $href) : null;
    if (strpos($href, '//') === 0) return 'https:' . $href;
    $origin = 'https://' . strtolower((string)parse_url($base, PHP_URL_HOST));
    if ($href[0] === '/') return $origin . $href;
    $dir = preg_replace('~/[^/]*$~', '/', (string)(parse_url($base, PHP_URL_PATH) ?: '/'));
    return $origin . $dir . ($href[0] === '?' ? basename((string)parse_url($base, PHP_URL_PATH)) : '') . $href;
}

/** An IP address of the internet (not private, loopback, link-local or reserved). */
function icon_public_ip(string $ip): bool
{
    $flags = defined('FILTER_FLAG_GLOBAL_RANGE') ? FILTER_FLAG_GLOBAL_RANGE : FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE;
    return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | $flags) !== false && !preg_match('~^(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|0|198\.1[89])\.~', $ip);
}

/**
 * GET of a public https address: [body, type, url] or null. Redirects are followed by hand (each address checked; one to
 * http is followed over https), the connection goes to the IP that was checked. $cut: a longer answer is cut instead of refused (pages).
 */
function icon_get(string $url, int $max, float $deadline, bool $cut): ?array
{
    for ($hop = 0; $hop < 4; $hop++) {
        $p = parse_url($url);
        if (!$p || strtolower($p['scheme'] ?? '') !== 'https' || empty($p['host']) || isset($p['user']) || isset($p['pass']) || (isset($p['port']) && (int)$p['port'] !== 443)) return null;
        $host = strtolower(rtrim($p['host'], '.'));
        if (!preg_match('~^[a-z0-9.-]+$~', $host) || !strpos($host, '.')) return null; // a name, not an IP or a local name
        $ips = @gethostbynamel($host);
        if (!$ips) return null;
        foreach ($ips as $ip) if (!icon_public_ip($ip)) return null;
        $left = $deadline - microtime(true);
        if ($left < 0.3) return null;
        $body = '';
        $over = false;
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RESOLVE => ["$host:443:{$ips[0]}"], CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT_MS => (int)(min(3, $left) * 1000), CURLOPT_TIMEOUT_MS => (int)(min(ICON_SECONDS, $left) * 1000),
            CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; SavAccount-icon/1.0; +https://www.savaccount.eu)',
            CURLOPT_HTTPHEADER => ['Accept: text/html,image/png,image/*;q=0.9,*/*;q=0.5'], CURLOPT_ENCODING => '',
            CURLOPT_WRITEFUNCTION => function ($ch, string $chunk) use (&$body, &$over, $max): int {
                if (strlen($body) + strlen($chunk) > $max) {
                    $over = true;
                    return 0;
                }
                $body .= $chunk;
                return strlen($chunk);
            },
        ]);
        curl_exec($ch);
        $error = curl_errno($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $type = strtolower(trim(explode(';', (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE))[0]));
        $next = (string)curl_getinfo($ch, CURLINFO_REDIRECT_URL);
        unset($ch);
        if ($code >= 300 && $code < 400 && $next !== '') {
            // many servers behind a proxy send to http (Apache adding the final "/"): asked again over https, never in clear
            $url = preg_replace('~^http://~i', 'https://', $next);
            continue;
        }
        if ($code !== 200 || ($error && !($over && $cut))) return null;
        return ['body' => $body, 'type' => $type, 'url' => $url];
    }
    return null;
}

/** A picture (PNG, JPEG, GIF, WebP, BMP or ICO) made again as a PNG fitted in a transparent square; null if unusable. */
function icon_png(string $bytes): ?string
{
    if (strlen($bytes) < 16) return null;
    if (substr($bytes, 0, 4) === "\0\0\1\0") $img = icon_from_ico($bytes);
    else {
        $info = @getimagesizefromstring($bytes);
        $types = [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_GIF, IMAGETYPE_WEBP, IMAGETYPE_BMP];
        if (!$info || !in_array($info[2], $types, true) || $info[0] * $info[1] > 4200000) return null;
        $img = @imagecreatefromstring($bytes) ?: null;
    }
    if (!$img) return null;
    if (!imageistruecolor($img)) imagepalettetotruecolor($img);
    $w = imagesx($img);
    $h = imagesy($img);
    if ($w < 16 || $h < 16 || max($w, $h) > 3 * min($w, $h)) return null; // too small, or a banner rather than an icon
    $side = max($w, $h);
    $size = min(ICON_SIZE, $side);
    $dw = max(1, (int)round($w * $size / $side));
    $dh = max(1, (int)round($h * $size / $side));
    $out = imagecreatetruecolor($size, $size);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
    imagecopyresampled($out, $img, intdiv($size - $dw, 2), intdiv($size - $dh, 2), 0, 0, $dw, $dh, $w, $h);
    ob_start();
    imagepng($out, null, 9);
    return (string)ob_get_clean();
}

/** The largest picture of an .ico file: a PNG inside it, or a bitmap (1, 4, 8, 24 or 32 bits, with its transparency mask). */
function icon_from_ico(string $b): ?GdImage
{
    $n = unpack('v', $b, 4)[1];
    if ($n < 1 || $n > 64 || strlen($b) < 6 + 16 * $n) return null;
    $best = null;
    for ($i = 0; $i < $n; $i++) {
        $e = unpack('Cw/Ch/Ccolors/Cx/vplanes/vbpp/Vlength/Voffset', $b, 6 + 16 * $i);
        if ($e['length'] < 40 || $e['offset'] + $e['length'] > strlen($b)) continue;
        $score = ($e['w'] ?: 256) * 100 + $e['bpp'];
        if (!$best || $score > $best['score']) $best = $e + ['score' => $score];
    }
    if (!$best) return null;
    $d = substr($b, $best['offset'], $best['length']);
    if (substr($d, 0, 8) === "\x89PNG\r\n\x1a\n") {
        $info = @getimagesizefromstring($d);
        return $info && $info[0] * $info[1] <= 4200000 ? (@imagecreatefromstring($d) ?: null) : null;
    }
    // a BMP without its file header; its height counts the picture and the mask
    $hd = unpack('Vsize/lw/lh/vplanes/vbpp/Vcompression/Vimage/lxppm/lyppm/Vused', $d);
    $w = $hd['w'];
    $h = intdiv(abs($hd['h']), 2);
    $bpp = $hd['bpp'];
    if ($hd['size'] < 40 || $hd['compression'] !== 0 || $w < 1 || $w > 256 || $h < 1 || $h > 256 || !in_array($bpp, [1, 4, 8, 24, 32], true)) return null;
    $off = $hd['size'];
    $palette = [];
    if ($bpp <= 8) {
        $colors = $hd['used'] ?: 1 << $bpp;
        if ($colors > 256 || strlen($d) < $off + 4 * $colors) return null;
        for ($k = 0; $k < $colors; $k++) $palette[] = substr($d, $off + 4 * $k, 3);
        $off += 4 * $colors;
    }
    $stride = (($w * $bpp + 31) >> 5) << 2;
    $maskOff = $off + $stride * $h;
    $maskStride = (($w + 31) >> 5) << 2;
    if (strlen($d) < $maskOff) return null;
    $mask = strlen($d) >= $maskOff + $maskStride * $h;
    $alpha = false; // a 32-bit picture with its own transparency ignores the mask
    if ($bpp === 32) for ($k = 3; $k < $stride * $h && !$alpha; $k += 4) $alpha = $d[$off + $k] !== "\0";
    $img = imagecreatetruecolor($w, $h);
    imagealphablending($img, false);
    imagesavealpha($img, true);
    for ($y = 0; $y < $h; $y++) {
        $row = $off + ($h - 1 - $y) * $stride; // bottom-up
        $maskRow = $maskOff + ($h - 1 - $y) * $maskStride;
        for ($x = 0; $x < $w; $x++) {
            if ($bpp === 32 || $bpp === 24) $px = substr($d, $row + $x * ($bpp >> 3), $bpp >> 3);
            else {
                $byte = ord($d[$row + (($x * $bpp) >> 3)]);
                $index = $bpp === 8 ? $byte : ($bpp === 4 ? ($x & 1 ? $byte & 15 : $byte >> 4) : ($byte >> (7 - ($x & 7))) & 1);
                $px = $palette[$index] ?? "\0\0\0";
            }
            $a = $alpha ? ord($px[3]) : ($mask && (ord($d[$maskRow + ($x >> 3)]) >> (7 - ($x & 7))) & 1 ? 0 : 255);
            imagesetpixel($img, $x, $y, imagecolorallocatealpha($img, ord($px[2]), ord($px[1]), ord($px[0]), 127 - ($a >> 1)));
        }
    }
    return $img;
}

// ---------- Apps that share a service

/**
 * The apps of a service: the first folders of its https return addresses (https://example.com/chess/api/… → https://example.com/chess/),
 * when they are two or more. Only for services made by administrators: the name shown comes from the page of the app, and whoever
 * else owns a service could change it after an administrator has checked theirs.
 */
function app_pages(array $c): array
{
    $pages = [];
    foreach (json_decode((string)$c['redirect_uris'], true) ?: [] as $u) if (is_string($u) && ($page = app_page($u)) !== '') $pages[$page] = true;
    if (count($pages) < 2 || ($c['owner_id'] && !is_master(['id' => (int)$c['owner_id']]))) return [];
    return array_keys($pages);
}

/** The page of the app a return address belongs to; '' when it is not in a folder. */
function app_page(string $redirect): string
{
    return preg_match('~^https://([^/?#]+)(/[^/?#]+/)~i', $redirect, $m) ? 'https://' . strtolower($m[1]) . $m[2] : '';
}

function app_key(string $page): string
{
    return substr(hash('sha256', $page), 0, 16);
}

/**
 * The app that asks, for a request with this return address (already checked against the ones of the service): its name, its
 * page and its icon, as icon_url(). Null when the service is of one app, or the page does not say its name: the service is shown.
 */
function app_face(array $c, string $redirect): ?array
{
    $page = app_page($redirect);
    if ($page === '' || !in_array($page, app_pages($c), true)) return null;
    $row = fn() => one('SELECT name, version, checked_at, image IS NOT NULL AS found FROM ' . t('client_apps') . ' WHERE client_id = ? AND app = ?', [$c['id'], app_key($page)]);
    $r = $row();
    if (!$r || ($r['name'] === '' && icon_due($r))) { // the name is needed now; when only due again, the request for the icon looks for both
        app_look($c, $page);
        $r = $row();
    }
    if (!$r || $r['name'] === '') return null;
    $icon = '/icon/' . $c['client_id'] . '/' . app_key($page);
    return ['name' => $r['name'], 'page' => $page, 'icon' => icon_due($r) ? $icon . '?check' : ($r['found'] ? $icon . '?v=' . $r['version'] : null)];
}

/** The site of the apps of a service, when it is the same for all of them; '' otherwise. */
function app_site(array $c): string
{
    $hosts = array_unique(array_map(fn($p) => (string)parse_url($p, PHP_URL_HOST), app_pages($c)));
    return count($hosts) === 1 ? reset($hosts) : '';
}

/** The names of the apps of a service seen so far. */
function app_names(array $c): array
{
    $keys = array_map('app_key', app_pages($c));
    if (!$keys) return [];
    $rows = all('SELECT DISTINCT name FROM ' . t('client_apps') . " WHERE client_id = ? AND name <> '' AND app IN (" . implode(',', array_fill(0, count($keys), '?')) . ') ORDER BY name', [$c['id'], ...$keys]);
    return array_column($rows, 'name');
}

/** Looks for the name and the icon an app declares in its page; what was known stays when the page does not answer. */
function app_look(array $c, string $page): void
{
    // whoever writes the row, or moves checked_at, first does it: the others go on with what there is
    $first = q('INSERT IGNORE INTO ' . t('client_apps') . " (client_id, app, page, name, image, version, checked_at) VALUES (?, ?, ?, '', NULL, '', ?)", [$c['id'], app_key($page), $page, now_utc()])->rowCount();
    if (!$first) {
        $r = one('SELECT checked_at FROM ' . t('client_apps') . ' WHERE client_id = ? AND app = ?', [$c['id'], app_key($page)]);
        if (!$r || !q('UPDATE ' . t('client_apps') . ' SET checked_at = ? WHERE client_id = ? AND app = ? AND checked_at = ?', [now_utc(), $c['id'], app_key($page), $r['checked_at']])->rowCount()) return;
    }
    if (!function_exists('curl_init')) return;
    $deadline = microtime(true) + APP_BUDGET;
    $html = icon_get($page, ICON_PAGE_BYTES, $deadline, true);
    $name = $html && preg_match('~html~', $html['type']) ? page_app_name($html['body']) : '';
    if ($name === '') return; // not the page of an app: neither its name nor its icon
    q('UPDATE ' . t('client_apps') . ' SET name = ? WHERE client_id = ? AND app = ?', [$name, $c['id'], app_key($page)]);
    $tried = [];
    $png = function_exists('imagecreatefromstring') && function_exists('imagepng') ? icon_of_page($page, $html, $deadline, $tried) : null;
    if ($png !== null) q('UPDATE ' . t('client_apps') . ' SET image = ?, version = ? WHERE client_id = ? AND app = ?', [$png, substr(hash('sha256', $png), 0, 12), $c['id'], app_key($page)]);
}

/** The PNG of the icon of an app, looked for again if it is due; null when there is none. */
function app_image(array $c, string $app): ?string
{
    $get = fn() => one('SELECT page, image, checked_at, image IS NOT NULL AS found FROM ' . t('client_apps') . ' WHERE client_id = ? AND app = ?', [$c['id'], $app]);
    $r = $get();
    if (!$r || !in_array($r['page'], app_pages($c), true)) return null;
    if (!icon_due($r)) return $r['image'];
    app_look($c, $r['page']);
    return $get()['image'] ?? null;
}

/** The name an app gives itself in its page (<meta name="application-name"> or "apple-mobile-web-app-title"); '' if it does not. */
function page_app_name(string $html): string
{
    preg_match_all('~<meta\b[^>]*>~i', $html, $tags);
    $names = [];
    foreach ($tags[0] as $tag) {
        preg_match_all('~([a-z:-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>"\']+))~i', $tag, $a, PREG_SET_ORDER);
        $attr = [];
        foreach ($a as $x) $attr[strtolower($x[1])] ??= html_entity_decode(($x[2] ?? '') . ($x[3] ?? '') . ($x[4] ?? ''), ENT_QUOTES | ENT_HTML5);
        $names[strtolower(trim($attr['name'] ?? ''))] ??= $attr['content'] ?? '';
    }
    foreach (['application-name', 'apple-mobile-web-app-title'] as $k) {
        // one line, without control and direction characters
        $v = trim((string)preg_replace(['~[\p{Cc}\p{Cf}]+~u', '~\s+~u'], [' ', ' '], $names[$k] ?? ''));
        if (mb_strlen($v) >= 2 && mb_strlen($v) <= 80) return $v;
    }
    return '';
}
