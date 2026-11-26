<?php
/** SavAccount — the upgrade of an existing database (version 1 → 2), only on a throwaway one ("…_test"). */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../lib/bootstrap.php';
if (!credentials() || !cfg('debug') || substr((string)cfg('name'), -5) !== '_test') exit("Only on a throwaway database.\n");
$c = credentials();
$pdo = new PDO("mysql:host=" . explode(':', $c['host'])[0] . ";port=" . (explode(':', $c['host'])[1] ?? 3306) . ";dbname={$c['name']}", $c['user'], $c['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$p = $c['prefix'];
$cols = fn() => $pdo->query("SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY COLUMN_NAME) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$p}clients' AND COLUMN_NAME IN ('owner_id','verified_at','blocked_at')")->fetchColumn();
// back to version 1, with a service made before the upgrade
if ($cols()) {
    try { $pdo->exec("ALTER TABLE `{$p}clients` DROP FOREIGN KEY `fk_{$p}cl_owner`"); } catch (PDOException $e) {}
    foreach (['owner_id', 'verified_at', 'blocked_at'] as $col) try { $pdo->exec("ALTER TABLE `{$p}clients` DROP COLUMN `$col`"); } catch (PDOException $e) {}
}
$pdo->exec("SET FOREIGN_KEY_CHECKS = 0"); $pdo->exec("TRUNCATE `{$p}clients`"); $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
$pdo->exec("INSERT INTO `{$p}clients` (client_id, type, name, redirect_uris, logout_uris, scopes_required, created_at, updated_at) VALUES (REPEAT('c', 24), 'public', 'Old', '[]', '[]', 'openid', '2026-11-20 10:00:00', NOW())");
$pdo->exec("UPDATE `{$p}meta` SET v = '1' WHERE k = 'schema_version'");
echo 'before: [', $cols(), "]\n";
db(); // the upgrade runs here, like on the first request of the new version
$v = $pdo->query("SELECT v FROM `{$p}meta` WHERE k = 'schema_version'")->fetchColumn();
$old = $pdo->query("SELECT verified_at, owner_id, blocked_at FROM `{$p}clients` WHERE name = 'Old'")->fetch(PDO::FETCH_ASSOC);
$fk = $pdo->query("SELECT COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'fk_{$p}cl_owner'")->fetchColumn();
echo 'after: [', $cols(), "] schema v$v, old service verified at {$old['verified_at']}, owner ", var_export($old['owner_id'], true), ", foreign key $fk\n";
echo ($v === '2' && $old['verified_at'] === '2026-11-20 10:00:00' && $old['owner_id'] === null && $fk == 1) ? "upgrade OK\n" : "UPGRADE FAILED\n";
