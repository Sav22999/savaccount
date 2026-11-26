<?php
/**
 * SavAccount — the profile picture.
 *
 * What arrives is never kept as it is: it is decoded, cut to a square and saved again as a new JPEG of 512 px, so what
 * the file carried besides the picture (EXIF with the position, other content hidden in it) is gone.
 * Services get it as the standard "picture" claim of the profile scope: an address of their own (/picture/<key>), so
 * two services cannot recognise the same person by it, which stops working when the person disconnects the service.
 */

declare(strict_types=1);

const PICTURE_MAX_BYTES = 5 * 1024 * 1024;   // what can be uploaded
const PICTURE_MAX_PIXELS = 4200000;          // about 2048 × 2048: the site makes it smaller before sending it
const PICTURE_SIZE = 512;                    // side of the saved square
const PICTURE_TYPES = ['image/jpeg' => IMAGETYPE_JPEG, 'image/png' => IMAGETYPE_PNG, 'image/webp' => IMAGETYPE_WEBP];

function picture_ready(): bool
{
    return function_exists('imagecreatefromstring') && function_exists('imagejpeg');
}

/** A picture of the request as a new JPEG, square; null when it is not a picture that can be used. */
function picture_process(string $bytes, string $type): ?string
{
    if (!isset(PICTURE_TYPES[$type]) || $bytes === '' || strlen($bytes) > PICTURE_MAX_BYTES) return null;
    $info = @getimagesizefromstring($bytes);
    if (!$info || $info[2] !== PICTURE_TYPES[$type] || $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > PICTURE_MAX_PIXELS) return null;
    $src = @imagecreatefromstring($bytes);
    if (!$src) return null;
    $w = imagesx($src);
    $h = imagesy($src);
    $side = min($w, $h);
    $size = min(PICTURE_SIZE, $side);
    $out = imagecreatetruecolor($size, $size);
    imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255)); // transparent parts become white
    imagecopyresampled($out, $src, 0, 0, intdiv($w - $side, 2), intdiv($h - $side, 2), $size, $size, $side, $side);
    imagedestroy($src);
    imageinterlace($out, true);
    ob_start();
    imagejpeg($out, null, 86);
    imagedestroy($out);
    return (string)ob_get_clean();
}

function picture_row(int $userId): ?array
{
    return one('SELECT user_id, version, self_key, updated_at FROM ' . t('pictures') . ' WHERE user_id = ?', [$userId]);
}

/** The address of the picture for the user's own pages, or null. */
function picture_self_url(int $userId): ?string
{
    $p = picture_row($userId);
    return $p ? cfg('site') . '/picture/' . $p['self_key'] . '?v=' . $p['version'] : null;
}

/** The address of the picture for a service (its own key, made the first time), or null when there is no picture. */
function picture_url_for(array $user, array $grant): ?string
{
    $p = picture_row((int)$user['id']);
    if (!$p || empty($grant['id'])) return null;
    $key = $grant['picture_key'] ?? null;
    if (!$key) {
        q('UPDATE ' . t('grants') . ' SET picture_key = ? WHERE id = ? AND picture_key IS NULL', [new_token(), $grant['id']]);
        $key = (string)q('SELECT picture_key FROM ' . t('grants') . ' WHERE id = ?', [$grant['id']])->fetchColumn();
    }
    return cfg('site') . '/picture/' . $key . '?v=' . $p['version'];
}
