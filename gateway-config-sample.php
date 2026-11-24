<?php
/**
 * SavAccount — settings of the gateway. Copy this file to gateway-config.php and fill it in.
 * gateway-config.php is excluded from git and blocked from the browser: never commit it.
 * gateway_key must be the same as $gateway_key in projects/savaccount/credentials.php on saveriomorelli.com
 * (64 characters or more:  php -r 'echo bin2hex(random_bytes(32));').
 */

return [
    'api_url' => 'https://www.saveriomorelli.com/projects/savaccount/api/index.php',
    'gateway_key' => '',
    'site_url' => 'https://www.savaccount.eu',
    'local' => false, // true only on your own computer, without https
];
