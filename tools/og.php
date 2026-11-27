<?php
/**
 * The picture of a shared link of SavAccount (1200 × 630), as the opening of the home: php tools/og.php <it|en>.
 * tools/og.sh renders it with Chrome into assets/og-it.png and assets/og-en.png (page.php picks the one of the page).
 */
$it = ($argv[1] ?? 'en') === 'it';
$L = fn(string $i, string $e): string => htmlspecialchars($it ? $i : $e, ENT_QUOTES, 'UTF-8');
$logo = 'file://' . dirname(__DIR__) . '/assets/logo.svg';
?><!doctype html>
<html lang="<?= $it ? 'it' : 'en' ?>">
<meta charset="utf-8">
<style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: #f6f7fb; color: #1a1f2e;
        font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
    .brand { position: absolute; left: 80px; top: 66px; display: flex; align-items: center; gap: 16px; font-size: 40px; letter-spacing: -.02em; color: #2d5d7c; }
    .brand img { width: 58px; height: 58px; }
    .brand b { font-weight: 800; }
    h1 { position: absolute; left: 80px; top: 170px; width: 640px; font-size: 64px; line-height: 1.02; letter-spacing: -.045em; font-weight: 800; }
    p { position: absolute; left: 82px; top: 400px; width: 600px; font-size: 24px; line-height: 1.4; color: #4d566b; }
    ul { position: absolute; left: 80px; bottom: 56px; display: flex; gap: 12px; list-style: none; }
    li { position: relative; isolation: isolate; padding: 9px 16px; font-size: 19px; font-weight: 650; }
    li::before { content: ""; position: absolute; inset: 0; z-index: -1; background: #fff; border: 2px solid #cfe9f8; rotate: -1.5deg; }
    li:nth-child(even)::before { rotate: 1.5deg; }
    /* the art of the home: the logo with two pale leaning squares behind */
    .art { position: absolute; right: 70px; top: 90px; width: 420px; height: 420px; display: grid; place-items: center; }
    .art::before, .art::after { content: ""; position: absolute; width: 74%; aspect-ratio: 1; background: rgb(102 203 255 / .16); rotate: -8deg; translate: -9% 7%; }
    .art::after { rotate: 22deg; translate: 10% 4%; }
    .art img { position: relative; width: 380px; height: 380px; }
    .url { position: absolute; right: 84px; bottom: 60px; font-size: 21px; font-weight: 700; color: #2d5d7c; }
</style>
<body>
<div class="brand"><img src="<?= $logo ?>" alt=""><span>Sav<b>Account</b></span></div>
<h1><?= $L('Un account. I tuoi servizi. I tuoi dati, alle tue condizioni.', 'One account. Your services. Your data, on your terms.') ?></h1>
<p><?= $L('Accedi ai servizi che usi senza passare da Google, Microsoft o Apple, e decidi tu cosa riceve ciascuno.', 'Sign in to the services you use without Google, Microsoft or Apple, and decide what each one gets.') ?></p>
<ul><li><?= $L('Gratis', 'Free') ?></li><li>Passkey</li><li><?= $L('Nessun tracciamento', 'No tracking') ?></li><li><?= $L('Dati nell’UE', 'Data in the EU') ?></li></ul>
<div class="art"><img src="<?= $logo ?>" alt=""></div>
<span class="url">savaccount.eu</span>
</body>
</html>
