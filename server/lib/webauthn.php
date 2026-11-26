<?php
/**
 * SavAccount — passkeys (WebAuthn) as a second step: fingerprint, face or the PIN of the device.
 *
 * Only the public key reaches the server: the fingerprint, the face and the PIN of the device never leave it.
 * No attestation is asked ("none"): it is not needed to sign in, and it would identify the device model.
 * Algorithms: ES256 (P-256) and RS256, the two every authenticator supports.
 */

declare(strict_types=1);

const MAX_PASSKEYS = 10;

function b64u_decode(string $s): ?string
{
    if ($s === '' || !preg_match('/^[A-Za-z0-9_-]+$/', $s)) return null;
    $out = base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
    return $out === false ? null : $out;
}

/** The relying party: the host of the site without "www.", so passkeys keep working on a sub-domain. */
function webauthn_rp_id(): string
{
    $host = strtolower((string)parse_url((string)cfg('site'), PHP_URL_HOST));
    return strpos($host, 'www.') === 0 ? substr($host, 4) : $host;
}

// ---------- CBOR (RFC 8949), only what WebAuthn uses

/** Decodes one item at $pos and moves $pos after it. */
function cbor_item(string $d, int &$pos, int $depth = 0)
{
    if ($depth > 8 || $pos >= strlen($d)) throw new UnexpectedValueException('cbor');
    $b = ord($d[$pos++]);
    $major = $b >> 5;
    $info = $b & 31;
    if ($major === 7) {
        if ($info === 20) return false;
        if ($info === 21) return true;
        if ($info === 22) return null;
        throw new UnexpectedValueException('cbor');
    }
    if ($info < 24) $n = $info;
    elseif ($info <= 27) {
        $len = 1 << ($info - 24);
        if ($pos + $len > strlen($d)) throw new UnexpectedValueException('cbor');
        $n = 0;
        for ($i = 0; $i < $len; $i++) $n = ($n << 8) | ord($d[$pos + $i]);
        if ($n < 0) throw new UnexpectedValueException('cbor'); // more than 63 bits
        $pos += $len;
    } else throw new UnexpectedValueException('cbor'); // indefinite lengths are not used by WebAuthn
    switch ($major) {
        case 0: return $n;
        case 1: return -1 - $n;
        case 2:
        case 3:
            if ($n > strlen($d) - $pos) throw new UnexpectedValueException('cbor');
            $s = substr($d, $pos, $n);
            $pos += $n;
            return $s;
        case 4:
            if ($n > 64) throw new UnexpectedValueException('cbor');
            $a = [];
            for ($i = 0; $i < $n; $i++) $a[] = cbor_item($d, $pos, $depth + 1);
            return $a;
        case 5:
            if ($n > 64) throw new UnexpectedValueException('cbor');
            $m = [];
            for ($i = 0; $i < $n; $i++) {
                $k = cbor_item($d, $pos, $depth + 1);
                if (!is_int($k) && !is_string($k)) throw new UnexpectedValueException('cbor');
                $m[$k] = cbor_item($d, $pos, $depth + 1);
            }
            return $m;
        case 6:
            return cbor_item($d, $pos, $depth + 1); // tags: the value is enough
    }
    throw new UnexpectedValueException('cbor');
}

function cbor_decode(string $d)
{
    $pos = 0;
    $v = cbor_item($d, $pos);
    if ($pos !== strlen($d)) throw new UnexpectedValueException('cbor');
    return $v;
}

// ---------- keys

function der_len(int $n): string
{
    if ($n < 128) return chr($n);
    $s = ltrim(pack('N', $n), "\0");
    return chr(0x80 | strlen($s)) . $s;
}

function der(int $tag, string $body): string
{
    return chr($tag) . der_len(strlen($body)) . $body;
}

function der_uint(string $bytes): string
{
    $bytes = ltrim($bytes, "\0");
    if ($bytes === '' || ord($bytes[0]) & 0x80) $bytes = "\0" . $bytes;
    return der(0x02, $bytes);
}

/** A COSE key of the authenticator as [PEM, algorithm]. */
function cose_to_pem(array $k): array
{
    $kty = $k[1] ?? null;
    $alg = $k[3] ?? null;
    if ($kty === 2 && $alg === -7) {
        if (($k[-1] ?? null) !== 1 || !is_string($k[-2] ?? null) || !is_string($k[-3] ?? null) || strlen($k[-2]) !== 32 || strlen($k[-3]) !== 32) throw new UnexpectedValueException('key');
        $algo = der(0x30, der(0x06, "\x2a\x86\x48\xce\x3d\x02\x01") . der(0x06, "\x2a\x86\x48\xce\x3d\x03\x01\x07"));
        $spki = der(0x30, $algo . der(0x03, "\0\x04" . $k[-2] . $k[-3]));
    } elseif ($kty === 3 && $alg === -257) {
        if (!is_string($k[-1] ?? null) || !is_string($k[-2] ?? null) || strlen(ltrim($k[-1], "\0")) < 256) throw new UnexpectedValueException('key'); // 2048 bits or more
        $algo = der(0x30, der(0x06, "\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01") . "\x05\x00");
        $spki = der(0x30, $algo . der(0x03, "\0" . der(0x30, der_uint($k[-1]) . der_uint($k[-2]))));
    } else {
        throw new UnexpectedValueException('algorithm');
    }
    $pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n";
    if (!openssl_pkey_get_public($pem)) throw new UnexpectedValueException('key');
    return [$pem, $alg];
}

// ---------- ceremonies

/**
 * The parts every answer of the browser has: what the browser signed (clientDataJSON) must be of this kind, for this
 * challenge and from this site; the authenticator data must be for this site, with the person present.
 */
function webauthn_common(string $type, string $challenge, string $clientJson, string $authData): array
{
    $client = json_decode($clientJson, true);
    if (!is_array($client) || ($client['type'] ?? '') !== $type) throw new UnexpectedValueException('type');
    if (!is_string($client['challenge'] ?? null) || !hash_equals($challenge, $client['challenge'])) throw new UnexpectedValueException('challenge');
    if (($client['origin'] ?? '') !== cfg('site')) throw new UnexpectedValueException('origin');
    if (!empty($client['crossOrigin'])) throw new UnexpectedValueException('origin');
    if (strlen($authData) < 37 || !hash_equals(hash('sha256', webauthn_rp_id(), true), substr($authData, 0, 32))) throw new UnexpectedValueException('rp');
    $flags = ord($authData[32]);
    if (!($flags & 0x01)) throw new UnexpectedValueException('presence');
    return ['flags' => $flags, 'count' => unpack('N', substr($authData, 33, 4))[1]];
}

/** A credential to read from the request: base64url strings only. */
function webauthn_field(array $c, string $key, int $max): string
{
    $v = $c[$key] ?? '';
    $bin = is_string($v) && strlen($v) <= $max ? b64u_decode($v) : null;
    if ($bin === null) throw new UnexpectedValueException($key);
    return $bin;
}

/** A new passkey: returns what to store. */
function webauthn_register(array $cred, string $challenge): array
{
    $clientJson = webauthn_field($cred, 'clientDataJSON', 4000);
    $att = cbor_decode(webauthn_field($cred, 'attestationObject', 8000));
    if (!is_array($att) || !is_string($att['authData'] ?? null)) throw new UnexpectedValueException('attestation');
    $a = $att['authData'];
    $common = webauthn_common('webauthn.create', $challenge, $clientJson, $a);
    if (!($common['flags'] & 0x40) || strlen($a) < 55) throw new UnexpectedValueException('credential');
    $aaguid = substr($a, 37, 16);
    $len = unpack('n', substr($a, 53, 2))[1];
    if ($len < 16 || $len > 255 || strlen($a) < 55 + $len) throw new UnexpectedValueException('credential');
    $id = substr($a, 55, $len);
    if (!hash_equals($id, webauthn_field($cred, 'id', 400))) throw new UnexpectedValueException('credential');
    $pos = 55 + $len;
    $key = cbor_item($a, $pos);
    if (!is_array($key)) throw new UnexpectedValueException('key');
    if ($pos !== strlen($a) && !($common['flags'] & 0x80)) throw new UnexpectedValueException('credential'); // only extensions may follow
    [$pem, $alg] = cose_to_pem($key);
    $transports = array_values(array_intersect((array)($cred['transports'] ?? []), ['usb', 'nfc', 'ble', 'internal', 'hybrid', 'smart-card']));
    return ['id' => b64u($id), 'pem' => $pem, 'alg' => $alg, 'count' => $common['count'], 'aaguid' => bin2hex($aaguid),
        'synced' => ($common['flags'] & 0x18) === 0x18, 'transports' => implode(' ', $transports)];
}

/** A sign-in with a passkey of the list $keys (rows of the passkeys table). Returns the row used and the new counter. */
function webauthn_verify(array $cred, string $challenge, array $keys): array
{
    $id = b64u(webauthn_field($cred, 'id', 400));
    $row = null;
    foreach ($keys as $k) if (hash_equals($k['credential_id'], $id)) $row = $k;
    if (!$row) throw new UnexpectedValueException('unknown');
    $clientJson = webauthn_field($cred, 'clientDataJSON', 4000);
    $authData = webauthn_field($cred, 'authenticatorData', 4000);
    $common = webauthn_common('webauthn.get', $challenge, $clientJson, $authData);
    $sig = webauthn_field($cred, 'signature', 1000);
    if (openssl_verify($authData . hash('sha256', $clientJson, true), $sig, $row['public_key'], OPENSSL_ALGO_SHA256) !== 1) throw new UnexpectedValueException('signature');
    // a counter that goes back means a copied authenticator; passkeys that sync always say 0
    $old = (int)$row['sign_count'];
    if (($old || $common['count']) && $common['count'] <= $old) throw new UnexpectedValueException('counter');
    return [$row, $common['count']];
}

/** What the browser needs to ask the user's passkeys (sign-in and password confirmation). */
function passkey_request(array $u, string $challenge): array
{
    return ['challenge' => $challenge, 'rpId' => webauthn_rp_id(), 'timeout' => 120000, 'userVerification' => 'preferred',
        'allowCredentials' => array_map(fn($k) => ['type' => 'public-key', 'id' => $k['credential_id']] + ($k['transports'] !== '' ? ['transports' => explode(' ', $k['transports'])] : []), user_passkeys((int)$u['id']))];
}

function user_passkeys(int $userId): array
{
    return all('SELECT * FROM ' . t('passkeys') . ' WHERE user_id = ? ORDER BY id', [$userId]);
}
