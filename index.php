<?php
/**
 * Smart Bus Express — main page (HTML + PHP).
 * PHP loads all reference data and the visitor's tickets from MySQL and hands
 * them to the JavaScript user-interface as window.SB_BOOT.
 */
require_once __DIR__ . '/includes/tickets.php';
sb_no_cache_headers();

try {
    $owner = sb_owner_token();
    $boot  = sb_boot_data($owner);
} catch (Throwable $e) {
    http_response_code(503);
    $cfg = sb_config();
    ?><!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Smart Bus — Setup needed</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f1f5f9;margin:0;padding:40px 16px;color:#0f172a}
    .c{max-width:560px;margin:auto;background:#fff;border-radius:20px;padding:30px;box-shadow:0 10px 40px rgba(15,23,42,.1)}
    a{display:inline-block;background:#059669;color:#fff;padding:12px 22px;border-radius:12px;font-weight:700;text-decoration:none}
    code{background:#f1f5f9;padding:2px 6px;border-radius:6px}</style></head><body><div class="c">
    <h2>🚌 Database not ready</h2>
    <p>The website could not read the <code><?= htmlspecialchars($cfg['db_name']) ?></code> database.</p>
    <ol><li>Start <b>Apache</b> and <b>MySQL</b> in the XAMPP Control Panel.</li>
    <li>Run the installer once:</li></ol>
    <p><a href="install.php">Open install.php</a></p>
    <?php if (!empty($cfg['debug'])): ?><p><small><?= htmlspecialchars($e->getMessage()) ?></small></p><?php endif; ?>
    </div></body></html><?php
    exit;
}

$jsonFlags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
?><!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Smart Bus Express — Modern E-Ticketing & Transit System</title>
  <meta name="description" content="Next-generation intercity smart bus booking system. Real-time seat selection and digital boarding passes." />

  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Urbanist:wght@500;600;700;800&family=Outfit:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Noto+Sans+Ethiopic:wght@400;500;600;700;800&display=swap" rel="stylesheet" />

  <!-- Tailwind CSS -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Urbanist"', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
            display: ['"Outfit"', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
          },
          colors: {
            brand: {
              50: '#ecfdf5',
              100: '#d1fae5',
              200: '#a7f3d0',
              300: '#6ee7b7',
              400: '#34d399',
              500: '#10b981',
              600: '#059669',
              700: '#047857',
              800: '#065f46',
              900: '#064e3b',
              950: '#022c22',
            },
            amber: {
              450: '#f59e0b',
            },
            navy: {
              850: '#0f172a',
              900: '#0b1120',
              950: '#060a12',
            }
          },
          animation: {
            'fade-in': 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
            'slide-up': 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            'shake': 'shake 0.4s ease-in-out',
            'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
            'scanline': 'scanline 2s linear infinite',
            'float': 'float 4s ease-in-out infinite',
          },
          keyframes: {
            fadeIn: {
              '0%': { opacity: '0', transform: 'translateY(6px)' },
              '100%': { opacity: '1', transform: 'translateY(0)' },
            },
            slideUp: {
              '0%': { opacity: '0', transform: 'translateY(16px)' },
              '100%': { opacity: '1', transform: 'translateY(0)' },
            },
            shake: {
              '0%, 100%': { transform: 'translateX(0)' },
              '20%': { transform: 'translateX(-6px)' },
              '40%': { transform: 'translateX(6px)' },
              '60%': { transform: 'translateX(-4px)' },
              '80%': { transform: 'translateX(4px)' },
            },
            scanline: {
              '0%': { transform: 'translateY(-100%)' },
              '100%': { transform: 'translateY(400%)' },
            },
            float: {
              '0%, 100%': { transform: 'translateY(0)' },
              '50%': { transform: 'translateY(-6px)' },
            }
          }
        }
      }
    };
  </script>

  <!-- External Libraries -->
  <script src="https://unpkg.com/lucide@latest/dist/umd/lucide.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode/1.4.4/qrcode.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"></script>

  <link rel="stylesheet" href="assets/css/style.css?v=<?= filemtime(__DIR__ . '/assets/css/style.css') ?>" />
  <link rel="stylesheet" href="assets/css/radar.css?v=<?= filemtime(__DIR__ . '/assets/css/radar.css') ?>" />
</head>

<body class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased mesh-gradient selection:bg-brand-500 selection:text-white transition-colors duration-200">
  <div id="root" class="min-h-screen flex flex-col"></div>

<script>window.SB_BOOT = <?= json_encode($boot, $jsonFlags) ?>;</script>
<script src="assets/js/am-ui.js?v=<?= filemtime(__DIR__ . '/assets/js/am-ui.js') ?>"></script>
<script src="assets/js/app.js?v=<?= filemtime(__DIR__ . '/assets/js/app.js') ?>"></script>
</body>
</html>
