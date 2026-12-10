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
        // The filters (everything but the paging cursor): reused for the page query and for the total count.
        $filter = ['1=1'];
        $fargs = [];
        if (($term = s('search', 60)) !== '') {
            $like = '%' . addcslashes($term, '%_\\') . '%';
            $filter[] = '(CONCAT(u.first_name, \' \', u.last_name) LIKE ? OR EXISTS (SELECT 1 FROM ' . t('emails') . ' e WHERE e.user_id = u.id AND e.email LIKE ?))';
            $fargs[] = $like;
            $fargs[] = $like;
        }
        if (in_array($status = s('status', 10), ['active', 'pending', 'disabled'], true)) {
            $filter[] = 'u.status = ?';
            $fargs[] = $status;
        }
        $two = s('twoStep', 1);
        if ($two === '1') $filter[] = two_step_sql();
        elseif ($two === '0') $filter[] = 'NOT ' . two_step_sql();
        if (($service = (int)(body()['service'] ?? 0)) > 0) {
            $filter[] = 'EXISTS (SELECT 1 FROM ' . t('grants') . ' g WHERE g.user_id = u.id AND g.client_id = ?)';
            $fargs[] = $service;
        }
        $where = $filter;
        $args = $fargs;
        if (($cursor = (int)(body()['cursor'] ?? 0)) > 0) {
            $where[] = 'u.id < ?';
            $args[] = $cursor;
        }
        $page = 30;
        $rows = all('SELECT u.*, ' . two_step_sql() . ' AS two_step, (SELECT e.email FROM ' . t('emails') . ' e WHERE e.user_id = u.id ORDER BY e.is_primary DESC, e.id LIMIT 1) AS email FROM ' . t('users') . ' u
            WHERE ' . implode(' AND ', $where) . ' ORDER BY u.id DESC LIMIT ' . ($page + 1), $args);
        $more = count($rows) > $page;
        if ($more) array_pop($rows);
        // The services each user of this page is connected to, by name: one query for the whole page.
        $linked = [];
        if ($rows) {
            $ids = array_map(fn($u) => (int)$u['id'], $rows);
            foreach (all('SELECT g.user_id, c.id, c.name FROM ' . t('grants') . ' g JOIN ' . t('clients') . ' c ON c.id = g.client_id
                WHERE g.user_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY c.name, c.id', $ids) as $g)
                $linked[(int)$g['user_id']][] = ['id' => (int)$g['id'], 'name' => $g['name']];
        }
        $users = array_map(fn($u) => ['id' => (int)$u['id'], 'name' => $u['first_name'] . ' ' . $u['last_name'], 'email' => $u['email'], 'status' => $u['status'],
            'twoStep' => (bool)$u['two_step'], 'createdAt' => iso($u['created_at']), 'lastLoginAt' => iso($u['last_login_at']), 'services' => $linked[(int)$u['id']] ?? []], $rows);
        // Total matching the filters, computed only for the first page (cursor 0); null on later pages.
        $total = $cursor > 0 ? null : (int)q('SELECT COUNT(*) FROM ' . t('users') . ' u WHERE ' . implode(' AND ', $filter), $fargs)->fetchColumn();
        ok(['users' => $users, 'hasMore' => $more, 'nextCursor' => $users ? $users[count($users) - 1]['id'] : 0, 'total' => $total]);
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
