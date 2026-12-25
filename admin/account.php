<?php
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require();
$me = sb_admin_user();
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    $cur = isset($_POST['current']) ? (string)$_POST['current'] : '';
    $new = isset($_POST['new']) ? (string)$_POST['new'] : '';
    $rep = isset($_POST['repeat']) ? (string)$_POST['repeat'] : '';
    $name = trim(isset($_POST['full_name']) ? (string)$_POST['full_name'] : '');
    $st = db()->prepare('SELECT password_hash FROM admin_users WHERE id = ?');
    $st->execute([$me['id']]);
    $hash = $st->fetchColumn();
    if ($name !== '' && !sb_valid_name($name, 2)) { $errors[] = 'Display name may only contain letters, spaces, apostrophes, hyphens and dots.'; }
    if (!$hash || !password_verify($cur, $hash)) { $errors[] = 'Your current password is wrong.'; }
    if (strlen($new) < 6 || strlen($new) > 72) { $errors[] = 'The new password must have 6 to 72 characters.'; }
    elseif (!preg_match('/[A-Za-z]/', $new) || !preg_match('/[0-9]/', $new)) { $errors[] = 'The new password must contain at least one letter and one number.'; }
    if ($new !== $rep) { $errors[] = 'The two new passwords do not match.'; }
    if (!$errors) {
        db()->prepare('UPDATE admin_users SET password_hash = ?, full_name = ?, must_change_password = 0 WHERE id = ?')
            ->execute([password_hash($new, PASSWORD_DEFAULT), mb_substr($name, 0, 100), $me['id']]);
        $_SESSION['sb_admin']['must_change'] = 0;
        $_SESSION['sb_admin']['name'] = $name;
        sb_flash('ok', 'Account updated.');
        sb_redirect('account.php');
    }
}
sb_admin_start('Account', 'account');
$inp = 'w-full px-5 py-3 rounded-full bg-white/90 border border-emerald-900/10 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
?>
<?php if ($errors): ?><div class="rounded-3xl bg-red-50 border border-red-200 text-red-800 px-5 py-3 text-sm font-semibold"><?php foreach ($errors as $e): ?><div><?= sb_h($e) ?></div><?php endforeach; ?></div><?php endif; ?>
<form method="post" class="glass-card p-6 sm:p-8 space-y-5 max-w-xl">
  <?= sb_csrf_field() ?>
  <p class="sb-sub font-bold">Logged in as <b class="text-emerald-950"><?= sb_h($me['username']) ?></b></p>
  <div><label class="block text-sm font-extrabold mb-1.5 pl-1">Display name</label><input name="full_name" value="<?= sb_h($me['name']) ?>" maxlength="120" pattern="[A-Za-z '.-]{2,120}" title="Letters, spaces, apostrophes, hyphens and dots only" class="<?= $inp ?>"></div>
  <div><label class="block text-sm font-extrabold mb-1.5 pl-1">Current password</label><input type="password" name="current" required maxlength="72" class="<?= $inp ?>"></div>
  <div><label class="block text-sm font-extrabold mb-1.5 pl-1">New password</label><input type="password" name="new" required minlength="6" maxlength="72" pattern="(?=.*[A-Za-z])(?=.*[0-9]).{6,72}" title="6 to 72 characters, at least one letter and one number" class="<?= $inp ?>"></div>
  <div><label class="block text-sm font-extrabold mb-1.5 pl-1">Repeat new password</label><input type="password" name="repeat" required minlength="6" maxlength="72" class="<?= $inp ?>"></div>
  <button class="px-7 py-3 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white font-extrabold shadow-lg">Save</button>
</form>
<?php sb_admin_end();
