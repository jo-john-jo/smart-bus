<?php
/**
 * Smart Bus Express — configuration
 * Default XAMPP settings: user "root" with an EMPTY password.
 * If you set a MySQL password in XAMPP, put it in db_pass below.
 */
return [
    'db_host' => '127.0.0.1',
    'db_port' => 3306,
    'db_name' => 'smart_bus',
    'db_user' => 'root',
    'db_pass' => '',
    // true = show technical error details in API responses (development only)
    'debug'   => false,
    // require HTTPS for the site (cookies get the Secure flag automatically on HTTPS)
    'force_https' => false,
];
