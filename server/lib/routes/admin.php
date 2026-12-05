<?php
/** SavAccount — the administrators' panel: the users. The services are in services.php. */

declare(strict_types=1);

$reader = fn() => require_master(require_session());
$writer = fn() => require_master(sudo_writer());

return [
    // The users, filtered and paged for infinite scrolling: a page of PAGE rows, newest id first,
    // with a cursor (the last id seen) to ask for the next. Filters: text (name or email), status, two-step.
    'admin.users' => function () use ($reader) {
        $reader();
        $where = ['1=1'];
        $args = [];
        if (($term = s('search', 60)) !== '') {
            $like = '%' . addcslashes($term, '%_\\') . '%';
            $where[] = '(CONCAT(u.first_name, \' \', u.last_name) LIKE ? OR EXISTS (SELECT 1 FROM ' . t('emails') . ' e WHERE e.user_id = u.id AND e.email LIKE ?))';
            $args[] = $like;
            $args[] = $like;
        }
        if (in_array($status = s('status', 10), ['active', 'pending', 'disabled'], true)) {
            $where[] = 'u.status = ?';
            $args[] = $status;
        }
        $two = s('twoStep', 1);
        if ($two === '1') $where[] = two_step_sql();
        elseif ($two === '0') $where[] = 'NOT ' . two_step_sql();
        if (($cursor = (int)(body()['cursor'] ?? 0)) > 0) {
            $where[] = 'u.id < ?';
            $args[] = $cursor;
        }
        $page = 30;
        $rows = all('SELECT u.*, ' . two_step_sql() . ' AS two_step, (SELECT e.email FROM ' . t('emails') . ' e WHERE e.user_id = u.id ORDER BY e.is_primary DESC, e.id LIMIT 1) AS email FROM ' . t('users') . ' u
            WHERE ' . implode(' AND ', $where) . ' ORDER BY u.id DESC LIMIT ' . ($page + 1), $args);
        $more = count($rows) > $page;
        if ($more) array_pop($rows);
        $users = array_map(fn($u) => ['id' => (int)$u['id'], 'name' => $u['first_name'] . ' ' . $u['last_name'], 'email' => $u['email'], 'status' => $u['status'],
            'twoStep' => (bool)$u['two_step'], 'createdAt' => iso($u['created_at']), 'lastLoginAt' => iso($u['last_login_at'])], $rows);
        ok(['users' => $users, 'hasMore' => $more, 'nextCursor' => $users ? $users[count($users) - 1]['id'] : 0]);
    },

    // Read-only: an administrator looks at a user's security log (for monitoring and security).
    // The look itself is recorded against the administrator, so these accesses stay accountable.
    'admin.user.events' => function () use ($reader) {
        $s = $reader();
        $u = user_row((int)(body()['id'] ?? 0));
        if (!$u) fail('not_found', 404);
        log_event((int)$s['user_id'], 'admin_user_viewed', '#' . $u['id']);
        // No top-level 'user' key: the client's api() reads that as the signed-in account (setMe).
        ok(['events' => array_map(fn($r) => ['kind' => $r['kind'], 'detail' => $r['detail'], 'device' => $r['device'], 'ip' => $r['ip'], 'at' => iso($r['created_at'])],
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
