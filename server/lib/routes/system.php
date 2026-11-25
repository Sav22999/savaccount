<?php
/** SavAccount — checks for the status page and the daily clean-up. Nothing about users is revealed. */

declare(strict_types=1);

return [
    'health' => function () {
        db();
        ok();
    },

    /** Does the mail server answer? Checked at most once a minute, however many ask. */
    'health.mail' => function () {
        $row = one('SELECT v FROM ' . t('meta') . " WHERE k = 'mail_check'");
        [$at, $up] = array_map('intval', explode(':', ($row['v'] ?? '0:0') . ':0'));
        if ($at < time() - 60) {
            q('INSERT INTO ' . t('meta') . " (k, v) VALUES ('mail_check', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [time() . ':' . $up]); // others wait for this one
            $up = mail_dump() !== '' || smtp_answers(cfg('mail')) ? 1 : 0;
            q('UPDATE ' . t('meta') . " SET v = ? WHERE k = 'mail_check'", [time() . ':' . $up]);
        }
        $up ? ok() : fail('unavailable', 503);
    },

    /** Called once a day, with the key in a header (an address would end up in the logs). */
    'cron.cleanup' => function () {
        $key = (string)cfg('cron');
        if (strlen($key) < 32) fail('unavailable', 503);
        if (!hash_equals(hash('sha256', $key), hash('sha256', (string)($_SERVER['HTTP_X_CRON_KEY'] ?? '')))) fail('forbidden', 403);
        ok(['deleted' => housekeeping(true)]);
    },
];
