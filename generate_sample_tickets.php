<?php
/**
 * Generate sample tickets for UI/DB/CRUD testing.
 * Run once: php generate_sample_tickets.php
 */
require_once __DIR__ . '/includes/tickets.php';

$owner = 'sample-owner-token';
$names = [
    'Abebe Kebede', 'Selamawit Tadesse', 'Yonas Mulugeta', 'Hana Girma',
    'Mekdes Hailu', 'Dawit Alemu', 'Tigist Bekele', 'Solomon Tesfaye',
    'Rahel Desta', 'Biruk Assefa', 'Marta Girma', 'Kaleb Haile',
    'Sara Mekonnen', 'Daniel Tadesse', 'Liya Getachew',
];
$methods = ['Telebirr', 'CBE', 'Awash', 'Abyssinia', 'Card'];

$count = 0;
for ($i = 0; $i < 15; $i++) {
    $seat = $i + 1;
    $data = [
        'passenger' => [
            'fullName'         => $names[$i],
            'phone'            => '0911' . str_pad((string)($i + 1), 6, '0', STR_PAD_LEFT),
            'email'            => 'sample' . ($i + 1) . '@example.com',
            'emergencyContact' => '',
            'gender'           => 'Unspecified',
            'meal'             => 'Standard Highland Snack & Coffee',
            'assistance'       => 'None',
        ],
        'busId'          => 'BUS-101',
        'from'           => 'Addis Ababa',
        'to'             => 'Bahir Dar',
        'busClass'       => 'Economy',
        'tripType'       => 'one-way',
        'travelDate'     => '2026-12-20',
        'returnDate'     => null,
        'seats'          => [$seat],
        'addOns'         => [],
        'promoCode'      => '',
        'paymentMethod'  => $methods[$i % count($methods)],
        'paymentAccount' => '',
        'ticketId'       => '',
    ];
    try {
        $t = sb_create_ticket($data, $owner);
        echo 'Created ' . $t['ticketId'] . ' (seat ' . $seat . ')' . PHP_EOL;
        $count++;
    } catch (Throwable $e) {
        echo 'Failed seat ' . $seat . ': ' . $e->getMessage() . PHP_EOL;
    }
}
echo "Done: $count ticket(s) created." . PHP_EOL;
