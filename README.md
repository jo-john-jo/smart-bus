# 🚌 Smart Bus Express — PHP + MySQL (XAMPP)

Mint-green booking website (Buy Tickets · Schedule · Trips · Vehicles) with a MySQL database and a
full **Admin Panel with CRUD**.

## Install on XAMPP (5 steps)

1. Start **Apache** and **MySQL** in the XAMPP Control Panel.
2. Copy the folder `smart-bus` into `C:\xampp\htdocs\`.
3. Open **http://localhost/smart-bus/install.php** and click **Install / Update Database**
   (or import `database/smart_bus.sql` in phpMyAdmin, then open `admin/login.php` once).
4. Website: **http://localhost/smart-bus/**
5. Admin panel: **http://localhost/smart-bus/admin/** — login `admin` / `admin123` (change it under *Account*).

Default XAMPP MySQL user is `root` with no password; otherwise edit `includes/config.php`.
Delete `install.php` when you are done. An internet connection is needed for Tailwind, fonts, icons, QR and PDF libraries.

## CRUD operations (for your instructor)

| Entity | Create | Read | Update | Delete |
|---|---|---|---|---|
| **Tickets** (website) | Buy Now → payment | My Trips, verify, stats | Reschedule, cancel + refund, boarding, review | Delete ticket / Delete all |
| **Tickets** (admin) | – | search + filter + detail page | edit passenger, change status | delete |
| **Buses** | Add bus | list + search | edit (driver, class, schedule, facilities) | delete (blocked if used) |
| **Drivers** | Add driver | list | edit rating, phone, photo | delete (blocked if assigned) |
| **Cities** | Add city | list | edit distance, weather | delete |
| **Bus classes** | Add class | list | edit price, amenities | delete |
| **Promo codes** | Add code | list + usage | edit %, flat, expiry, max uses | delete |
| **Travel extras / Payment methods / Departures board** | ✔ | ✔ | ✔ | ✔ |
| **Admin account** | auto-created | – | change password / name | – |

Changes made in the admin panel appear on the website immediately (cities, fleet, prices, promos, payments, departures board).

## Folder structure

```
smart-bus/
├── index.php            website (HTML + PHP → loads data from MySQL)
├── install.php          one-click database installer
├── admin/               login, dashboard, crud.php (generic), tickets.php, account.php
├── api/tickets.php      JSON API used by the website
├── includes/            config, DB/session/CSRF, ticket logic, admin layout + entity definitions
├── assets/css, assets/js  design system + application UI
└── database/smart_bus.sql schema (21 objects) + seed data
```

## Database `smart_bus`

Reference: `cities, bus_classes, bus_class_amenities, drivers, buses, travel_extras, promo_codes, payment_methods, departures, settings`
Bookings: `tickets, ticket_seats (UNIQUE → no double booking), ticket_addons, payments, reviews, ticket_events`
Admin: `admin_users` · Views: `v_ticket_report, v_daily_revenue, v_route_popularity`

## Security notes
Prepared statements everywhere, CSRF tokens on every form/API call, hashed admin passwords (bcrypt),
login lock after 5 failed attempts, output escaping, direct access to `includes/` and `database/` blocked.
