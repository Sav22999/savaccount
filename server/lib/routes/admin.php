<?php
/** SavAccount — the administrators' panel: the users. The services are in services.php. */

declare(strict_types=1);

$reader = fn() => require_master(require_session());
$writer = fn() => require_master(sudo_writer());

return [
    'admin.users' => function () use ($reader) {
        $reader();
        $search = '%' . addcslashes(s('search', 60), '%_\\') . '%';
        ok(['users' => array_map(fn($u) => ['id' => (int)$u['id'], 'name' => $u['first_name'] . ' ' . $u['last_name'], 'email' => $u['email'], 'status' => $u['status'],
            'twoStep' => (bool)$u['two_step'], 'createdAt' => iso($u['created_at']), 'lastLoginAt' => iso($u['last_login_at'])],
            all('SELECT u.*, ' . two_step_sql() . ' AS two_step, (SELECT e.email FROM ' . t('emails') . ' e WHERE e.user_id = u.id ORDER BY e.is_primary DESC, e.id LIMIT 1) AS email FROM ' . t('users') . ' u
                WHERE CONCAT(u.first_name, \' \', u.last_name) LIKE ? OR EXISTS (SELECT 1 FROM ' . t('emails') . ' e WHERE e.user_id = u.id AND e.email LIKE ?) ORDER BY u.id DESC LIMIT 50', [$search, $search]))]);
    },

    // Read-only: an administrator looks at a user's security log (for monitoring and security).
    // The look itself is recorded against the administrator, so these accesses stay accountable.
    'admin.user.events' => function () use ($reader) {
        $s = $reader();
        $u = user_row((int)(body()['id'] ?? 0));
        if (!$u) fail('not_found', 404);
        log_event((int)$s['user_id'], 'admin_user_viewed', '#' . $u['id']);
        ok(['user' => ['id' => (int)$u['id'], 'name' => $u['first_name'] . ' ' . $u['last_name']],
            'events' => array_map(fn($r) => ['kind' => $r['kind'], 'detail' => $r['detail'], 'device' => $r['device'], 'ip' => $r['ip'], 'at' => iso($r['created_at'])],
                all('SELECT * FROM ' . t('events') . ' WHERE user_id = ? ORDER BY id DESC LIMIT 100', [$u['id']]))]);
    },

    'admin.user.status' => function () use ($writer) {
        $s = $writer();
        $u = user_row((int)(body()['id'] ?? 0));
        if (!$u || $u['status'] === 'pending') fail('not_found', 404);
        if ($u['id'] === (int)$s['user_id'] || is_master($u)) fail('forbidden', 403);
        $on = !empty(body()['active']);
        q('UPDATE ' . t('users') . ' SET status = ? WHERE id = ?', [$on ? 'active' : 'disabled', $u['id']]);
        if (!$on) {
            end_sessions($u['id']);
            q('DELETE FROM ' . t('tokens') . ' WHERE user_id = ?', [$u['id']]);
        }
        log_event((int)$s['user_id'], $on ? 'admin_user_on' : 'admin_user_off', '#' . $u['id']);
        ok();
    },
];
