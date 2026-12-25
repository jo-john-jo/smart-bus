<?php
/**
 * Admin: Staff Management.
 * Administrator        full access to the system
 * Booking staff        create, view, edit and cancel bookings
 * Payment staff        review payment references and confirm payments
 * Boarding staff       verify tickets and mark passengers as boarded
 * Boarding officer     check passengers at the gate and view bookings
 * Fleet manager        manage buses, drivers and availability
 * Schedule coordinator plan routes, schedules and daily trips
 */
require_once __DIR__ . '/../includes/admin.php';
sb_admin_require('staff_manage');
$pdo = db();
$roles = sb_admin_roles();
$me = sb_admin_user();
$errors = [];

function sb_staff_valid_password($pw)
{
    return strlen($pw) >= 6 && strlen($pw) <= 72 && preg_match('/[A-Za-z]/', $pw) && preg_match('/[0-9]/', $pw);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    if (!sb_admin_can('staff_manage')) {
        http_response_code(403);
        exit('Only administrators can manage staff accounts.');
    }
    $op = isset($_POST['_op']) ? (string)$_POST['_op'] : '';
    try {
        if ($op === 'create') {
            $username = trim((string)(isset($_POST['username']) ? $_POST['username'] : ''));
            $name = trim((string)(isset($_POST['full_name']) ? $_POST['full_name'] : ''));
            $email = trim((string)(isset($_POST['email']) ? $_POST['email'] : ''));
            $role = (string)(isset($_POST['role']) ? $_POST['role'] : '');
            $pw = (string)(isset($_POST['password']) ? $_POST['password'] : '');
            if (!preg_match('/^[A-Za-z0-9._\-]{3,50}$/', $username)) {
                $errors[] = 'Username may only contain letters, numbers, dots, dashes and underscores (3 to 50 characters).';
            }
            if (!sb_valid_name($name, 2)) {
                $errors[] = 'Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).';
            }
            if (!sb_valid_email($email)) {
                $errors[] = 'Please enter a valid email address, for example name@example.com.';
            }
            if (!isset($roles[$role])) {
                $errors[] = 'Please choose a valid role.';
            }
            if (!sb_staff_valid_password($pw)) {
                $errors[] = 'Password must have 6 to 72 characters with at least one letter and one number.';
            }
            if (!$errors) {
                $st = $pdo->prepare('SELECT COUNT(*) FROM admin_users WHERE username = ?');
                $st->execute([$username]);
                if ((int)$st->fetchColumn() > 0) {
                    $errors[] = 'This username is already used by another staff account.';
                }
                $st = $pdo->prepare("SELECT COUNT(*) FROM admin_users WHERE email <> '' AND LOWER(email) = LOWER(?)");
                $st->execute([$email]);
                if ((int)$st->fetchColumn() > 0) {
                    $errors[] = 'This email address is already used by another staff account.';
                }
            }
            if (!$errors) {
                try {
                    $st = $pdo->prepare('INSERT INTO admin_users (username, email, password_hash, full_name, role, is_active, must_change_password) VALUES (?, ?, ?, ?, ?, 1, 1)');
                    $st->execute([$username, $email, password_hash($pw, PASSWORD_DEFAULT), mb_substr($name, 0, 100), $role]);
                    sb_flash('ok', 'Staff account created: ' . $username . ' (' . $roles[$role]['label'] . '). The staff member must change the initial password at first login.');
                    sb_redirect('staff.php');
                } catch (PDOException $e) {
                    if (isset($e->errorInfo[1]) && (int)$e->errorInfo[1] === 1062) {
                        $errors[] = 'This username or email address is already used by another staff account.';
                    } else {
                        throw $e;
                    }
                }
            }
        }
        if ($op === 'update') {
            $id = (int)(isset($_POST['id']) ? $_POST['id'] : 0);
            $role = (string)(isset($_POST['role']) ? $_POST['role'] : '');
            $name = trim((string)(isset($_POST['full_name']) ? $_POST['full_name'] : ''));
            $email = trim((string)(isset($_POST['email']) ? $_POST['email'] : ''));
            $active = isset($_POST['is_active']) ? 1 : 0;
            if (!sb_valid_name($name, 2)) {
                throw new ApiError('Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).', 422);
            }
            if ($email !== '' && !sb_valid_email($email)) {
                throw new ApiError('Please enter a valid email address, for example name@example.com.', 422);
            }
            if (!isset($roles[$role])) {
                throw new ApiError('Please choose a valid role.', 422);
            }
            $st = $pdo->prepare('SELECT id, username, role, is_active FROM admin_users WHERE id = ?');
            $st->execute([$id]);
            $u = $st->fetch();
            if (!$u) {
                throw new ApiError('Staff account not found.', 404);
            }
            if ($email !== '') {
                $du = $pdo->prepare("SELECT COUNT(*) FROM admin_users WHERE id <> ? AND email <> '' AND LOWER(email) = LOWER(?)");
                $du->execute([$id, $email]);
                if ((int)$du->fetchColumn() > 0) {
                    throw new ApiError('This email address is already used by another staff account.', 422);
                }
            }
            if ($id === (int)$me['id'] && (!$active || $role !== 'ADMIN')) {
                throw new ApiError('You cannot remove your own administrator access.', 422);
            }
            if ($u['role'] === 'ADMIN' && ($role !== 'ADMIN' || !$active)) {
                $admins = (int)$pdo->query("SELECT COUNT(*) FROM admin_users WHERE role = 'ADMIN' AND is_active = 1")->fetchColumn();
                if ($admins <= 1) {
                    throw new ApiError('At least one active administrator account is required.', 422);
                }
            }
            $pdo->prepare('UPDATE admin_users SET full_name = ?, email = ?, role = ?, is_active = ? WHERE id = ?')
                ->execute([mb_substr($name, 0, 100), $email, $role, $active, $id]);
            if ($id === (int)$me['id']) {
                $_SESSION['sb_admin']['name'] = mb_substr($name, 0, 100);
                $_SESSION['sb_admin']['email'] = $email;
                $_SESSION['sb_admin']['role'] = $role;
            }
            sb_flash('ok', 'Staff details and permissions updated.');
            sb_redirect('staff.php');
        }
        if ($op === 'reset') {
            $id = (int)(isset($_POST['id']) ? $_POST['id'] : 0);
            $pw = (string)(isset($_POST['password']) ? $_POST['password'] : '');
            if (!sb_staff_valid_password($pw)) {
                throw new ApiError('Password must have 6 to 72 characters with at least one letter and one number.', 422);
            }
            $st = $pdo->prepare('SELECT username FROM admin_users WHERE id = ?');
            $st->execute([$id]);
            $uname = $st->fetchColumn();
            if ($uname === false) {
                throw new ApiError('Staff account not found.', 404);
            }
            $pdo->prepare('UPDATE admin_users SET password_hash = ?, must_change_password = 1 WHERE id = ?')
                ->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
            sb_flash('ok', 'Password reset for ' . $uname . '. The staff member must set a new password at next login.');
            sb_redirect('staff.php');
        }
        if ($op === 'impersonate') {
            if (sb_admin_role() !== 'ADMIN') {
                throw new ApiError('Only the Administrator can log in as staff.', 403);
            }
            if (!empty($_SESSION['sb_admin_original'])) {
                throw new ApiError('You are already signed in as a staff member. Return to the Administrator first.', 422);
            }
            $username = trim((string)(isset($_POST['username']) ? $_POST['username'] : ''));
            $pw = (string)(isset($_POST['password']) ? $_POST['password'] : '');
            $st = $pdo->prepare('SELECT id, username, password_hash, full_name, email, role, is_active FROM admin_users WHERE username = ?');
            $st->execute([$username]);
            $t = $st->fetch();
            if (!$t || !password_verify($pw, $t['password_hash'])) {
                throw new ApiError('Wrong staff username or password.', 422);
            }
            if ((int)$t['id'] === (int)$me['id']) {
                throw new ApiError('You are already signed in as this account.', 422);
            }
            if ($t['role'] === 'ADMIN') {
                throw new ApiError('You cannot log in as another administrator.', 422);
            }
            if ((int)$t['is_active'] !== 1) {
                throw new ApiError('This account is disabled. Activate it first.', 422);
            }
            $_SESSION['sb_admin_original'] = $me;
            session_regenerate_id(true);
            $_SESSION['sb_admin'] = [
                'id'          => (int)$t['id'],
                'username'    => $t['username'],
                'name'        => $t['full_name'],
                'email'       => isset($t['email']) ? $t['email'] : '',
                'role'        => $t['role'] ?: 'ADMIN',
                'must_change' => 0,
            ];
            $_SESSION['sb_admin_last_activity'] = time();
            sb_flash('ok', 'You are now signed in as ' . $t['username'] . ' (' . sb_admin_role_label($t['role']) . '). Use "Return to Administrator" to go back.');
            sb_redirect('index.php');
        }
        if ($op === 'delete') {
            $id = (int)(isset($_POST['id']) ? $_POST['id'] : 0);
            if ($id === (int)$me['id']) {
                throw new ApiError('You cannot delete your own account.', 422);
            }
            $st = $pdo->prepare('SELECT role FROM admin_users WHERE id = ?');
            $st->execute([$id]);
            $role = (string)$st->fetchColumn();
            if ($role === 'ADMIN') {
                $admins = (int)$pdo->query("SELECT COUNT(*) FROM admin_users WHERE role = 'ADMIN' AND is_active = 1")->fetchColumn();
                if ($admins <= 1) {
                    throw new ApiError('At least one active administrator account is required.', 422);
                }
            }
            $pdo->prepare('DELETE FROM admin_users WHERE id = ?')->execute([$id]);
            sb_flash('ok', 'Staff account deleted.');
            sb_redirect('staff.php');
        }
    } catch (Throwable $e) {
        $errors[] = $e instanceof ApiError ? $e->getMessage() : 'Action failed.' . (!empty(sb_config()['debug']) ? ' [' . $e->getMessage() . ']' : '');
    }
}

$users = $pdo->query('SELECT id, username, email, full_name, role, is_active, last_login_at, created_at FROM admin_users ORDER BY FIELD(role, "ADMIN","BOOKING_STAFF","PAYMENT_STAFF","BOARDING_STAFF","BOARDING_OFFICER","FLEET_MANAGER","SCHEDULE_COORDINATOR"), username')->fetchAll();

sb_admin_start('Staff management', 'staff');
$inp = 'w-full px-4 py-2.5 rounded-full bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400';
?>
<?php if ($errors): ?><div class="rounded-3xl bg-red-50 border border-red-200 text-red-800 px-5 py-3 text-sm font-semibold" role="alert"><?php foreach ($errors as $er): ?><div><?= sb_h($er) ?></div><?php endforeach; ?></div><?php endif; ?>

<div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)] gap-5 items-start">
  <details class="glass-card overflow-hidden" id="add-member">
    <summary class="cursor-pointer list-none px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 select-none">
      <div>
        <div class="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white text-sm font-extrabold shadow-lg"><i data-lucide="user-plus" class="w-4 h-4"></i>Add Member</div>
        <p class="text-xs sb-sub mt-2">Click to open the form. The new member must change the initial password at first login.</p>
      </div>
      <span class="text-xs sb-sub font-bold hidden sm:block">Show or hide the form</span>
    </summary>
    <form method="post" class="px-5 sm:px-6 pb-6 pt-2 space-y-4 border-t border-emerald-900/10" autocomplete="off">
      <?= sb_csrf_field() ?><input type="hidden" name="_op" value="create">
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <div><label class="block text-sm font-extrabold mb-1.5 pl-1" for="su">Username *</label><input id="su" name="username" required pattern="[A-Za-z0-9._\-]{3,50}" maxlength="50" title="Letters, numbers, dots, dashes and underscores only (3 to 50 characters)" class="<?= $inp ?>"></div>
        <div><label class="block text-sm font-extrabold mb-1.5 pl-1" for="sn">Full name *</label><input id="sn" name="full_name" required minlength="2" maxlength="100" pattern="[A-Za-z '.\-]{2,100}" title="Letters, spaces, apostrophes, hyphens and dots only" class="<?= $inp ?>"></div>
        <div><label class="block text-sm font-extrabold mb-1.5 pl-1" for="se">Email *</label><input id="se" name="email" type="email" required maxlength="150" placeholder="name@example.com" class="<?= $inp ?>"></div>
        <div><label class="block text-sm font-extrabold mb-1.5 pl-1" for="sr">Role *</label>
          <select id="sr" name="role" required class="<?= $inp ?>">
            <?php foreach ($roles as $code => $r): ?><option value="<?= sb_h($code) ?>"><?= sb_h($r['label']) ?></option><?php endforeach; ?>
          </select></div>
        <div><label class="block text-sm font-extrabold mb-1.5 pl-1" for="sp">Initial password *</label><input id="sp" name="password" type="password" required minlength="6" maxlength="72" pattern="(?=.*[A-Za-z])(?=.*[0-9]).{6,72}" title="6 to 72 characters, at least one letter and one number" class="<?= $inp ?>"><p class="text-xs sb-sub mt-1 pl-1">6 to 72 characters, at least one letter and one number.</p></div>
      </div>
      <button class="px-6 py-3 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white text-sm font-extrabold shadow-lg">Add staff member</button>
    </form>
  </details>

  <div class="glass-card overflow-hidden">
    <div class="px-5 pt-5 pb-4 border-b border-emerald-900/10">
      <h2 class="sb-title text-xl">Roles and permissions</h2>
      <p class="text-xs sb-sub mt-1">Use <strong>Login as Staff</strong> to open a staff account for a quick check. Enter the staff username and password in the pop-up. The Administrator stays signed in and can return with one click.</p>
    </div>
    <div class="p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      <?php foreach ($roles as $code => $r): ?>
        <div class="p-3.5 rounded-2xl bg-white/70 border border-emerald-900/10">
          <div class="font-extrabold text-sm"><?= sb_h($r['label']) ?></div>
          <p class="text-xs sb-sub mt-0.5"><?= sb_h($r['desc']) ?></p>
          <ul class="mt-2 space-y-1">
            <?php foreach (sb_admin_role_perms($code) as $pl): ?>
              <li class="text-xs font-semibold flex items-start gap-1.5"><span class="text-emerald-600">✓</span><span><?= sb_h($pl) ?></span></li>
            <?php endforeach; ?>
          </ul>
        </div>
      <?php endforeach; ?>
    </div>
    <div class="sb-tablewrap"><table class="w-full text-sm">
      <thead><tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
        <th class="px-5 py-3">Account</th><th class="px-3 py-3">Email</th><th class="px-3 py-3">Role, details and permissions</th><th class="px-3 py-3">Active</th><th class="px-3 py-3">Last login (UTC)</th><th class="px-3 py-3 text-right">Actions</th>
      </tr></thead>
      <tbody>
      <?php foreach ($users as $u): ?>
        <tr class="border-b border-emerald-900/5 align-top">
          <td class="px-5 py-3 font-extrabold"><?= sb_h($u['username']) ?><div class="text-xs sb-sub font-semibold"><?= sb_h($u['full_name']) ?></div></td>
          <td class="px-3 py-3 text-xs font-semibold"><?= $u['email'] !== '' ? sb_h($u['email']) : '<span class="sb-sub">—</span>' ?></td>
          <td class="px-3 py-3">
            <form method="post" class="flex flex-wrap items-center gap-1.5">
              <?= sb_csrf_field() ?><input type="hidden" name="_op" value="update"><input type="hidden" name="id" value="<?= (int)$u['id'] ?>">
              <input name="full_name" value="<?= sb_h($u['full_name']) ?>" required minlength="2" maxlength="100" placeholder="Full name" aria-label="Full name" class="px-3 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold w-36">
              <input name="email" type="email" value="<?= sb_h($u['email']) ?>" maxlength="150" placeholder="Email" aria-label="Email" class="px-3 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold w-44">
              <select name="role" aria-label="Role" class="px-2.5 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold">
                <?php foreach ($roles as $code => $r): ?><option value="<?= sb_h($code) ?>" <?= $u['role'] === $code ? 'selected' : '' ?>><?= sb_h($r['label']) ?></option><?php endforeach; ?>
              </select>
              <label class="inline-flex items-center gap-1 text-xs font-bold"><input type="checkbox" name="is_active" value="1" <?= (int)$u['is_active'] ? 'checked' : '' ?> class="w-4 h-4 accent-emerald-600"> Active</label>
              <button class="px-3 py-1.5 rounded-full bg-emerald-900 text-white text-xs font-extrabold">Save</button>
            </form>
            <div class="mt-2 flex flex-wrap gap-1">
              <?php foreach (sb_admin_role_perms($u['role']) as $pl): ?>
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100"><?= sb_h($pl) ?></span>
              <?php endforeach; ?>
            </div>
          </td>
          <td class="px-3 py-3"><span class="px-2.5 py-1 rounded-full text-xs font-extrabold <?= (int)$u['is_active'] ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600' ?>"><?= (int)$u['is_active'] ? 'Active' : 'Inactive' ?></span></td>
          <td class="px-3 py-3 text-xs font-semibold whitespace-nowrap"><?= $u['last_login_at'] ? sb_h($u['last_login_at']) : '—' ?></td>
          <td class="px-3 py-3">
            <div class="flex flex-wrap items-center justify-end gap-1.5">
            <?php if ((int)$u['id'] !== (int)$me['id'] && $u['role'] !== 'ADMIN' && (int)$u['is_active'] === 1): ?>
              <button type="button" onclick="sbQuickLoginOpen(this)" data-username="<?= sb_h($u['username']) ?>" data-name="<?= sb_h($u['full_name'] ?: $u['username']) ?>" data-role="<?= sb_h(sb_admin_role_label($u['role'])) ?>" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm whitespace-nowrap" title="Open this staff account without logging out"><i data-lucide="log-in" class="w-3.5 h-3.5"></i>Login as Staff</button>
            <?php endif; ?>
            <details class="inline-block text-left">
              <summary class="cursor-pointer list-none px-3 py-1.5 rounded-full bg-white shadow-sm text-xs font-extrabold border border-emerald-900/10">Reset password</summary>
              <form method="post" class="mt-2 flex items-center gap-1.5">
                <?= sb_csrf_field() ?><input type="hidden" name="_op" value="reset"><input type="hidden" name="id" value="<?= (int)$u['id'] ?>">
                <input name="password" type="password" required minlength="6" maxlength="72" pattern="(?=.*[A-Za-z])(?=.*[0-9]).{6,72}" placeholder="New password" aria-label="New password" class="px-3 py-1.5 rounded-full bg-white/90 border border-emerald-900/10 text-xs font-semibold w-36">
                <button class="px-3 py-1.5 rounded-full bg-sky-600 text-white text-xs font-extrabold">Set</button>
              </form>
            </details>
            <?php if ((int)$u['id'] !== (int)$me['id']): ?>
              <form method="post" class="inline" onsubmit="return confirm('Delete this staff account?')">
                <?= sb_csrf_field() ?><input type="hidden" name="_op" value="delete"><input type="hidden" name="id" value="<?= (int)$u['id'] ?>">
                <button class="px-3 py-1.5 rounded-full bg-red-50 text-red-600 text-xs font-extrabold">Delete</button>
              </form>
            <?php endif; ?>
            </div>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  </div>
</div>

<div id="sb-quick-login" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="sb-ql-title">
  <form method="post" class="glass-card w-full max-w-md rounded-3xl p-6 space-y-4 bg-white/95 shadow-2xl" autocomplete="off">
    <?= sb_csrf_field() ?><input type="hidden" name="_op" value="impersonate">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 id="sb-ql-title" class="sb-title text-xl">Login as Staff</h2>
        <p class="text-xs sb-sub mt-1"><span id="sb-ql-name" class="font-bold"></span> · <span id="sb-ql-role"></span></p>
      </div>
      <button type="button" onclick="sbQuickLoginClose()" class="sb-round" aria-label="Close"><i data-lucide="x" class="w-4 h-4"></i></button>
    </div>
    <div>
      <label class="block text-sm font-extrabold mb-1.5 pl-1" for="sb-ql-user">Staff username</label>
      <input id="sb-ql-user" name="username" required autocomplete="off" class="<?= $inp ?>">
    </div>
    <div>
      <label class="block text-sm font-extrabold mb-1.5 pl-1" for="sb-ql-pass">Staff password</label>
      <input id="sb-ql-pass" name="password" type="password" required minlength="6" maxlength="72" autocomplete="off" placeholder="Enter the staff password" class="<?= $inp ?>">
    </div>
    <p class="text-xs sb-sub">The Administrator stays signed in. Use "Return to Administrator" to go back.</p>
    <div class="flex items-center justify-end gap-2 pt-1">
      <button type="button" onclick="sbQuickLoginClose()" class="px-5 py-2.5 rounded-full bg-white border border-emerald-900/10 text-sm font-extrabold">Cancel</button>
      <button class="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white text-sm font-extrabold shadow-lg">Log in</button>
    </div>
  </form>
</div>
<script>
function sbQuickLoginOpen(btn) {
  var box = document.getElementById('sb-quick-login');
  document.getElementById('sb-ql-user').value = btn.dataset.username || '';
  document.getElementById('sb-ql-name').textContent = btn.dataset.name || '';
  document.getElementById('sb-ql-role').textContent = btn.dataset.role || '';
  document.getElementById('sb-ql-pass').value = '';
  box.classList.remove('hidden');
  box.classList.add('flex');
  if (window.lucide) lucide.createIcons();
  setTimeout(function () { document.getElementById('sb-ql-pass').focus(); }, 30);
}
function sbQuickLoginClose() {
  var box = document.getElementById('sb-quick-login');
  box.classList.add('hidden');
  box.classList.remove('flex');
}
document.getElementById('sb-quick-login').addEventListener('click', function (e) {
  if (e.target === this) sbQuickLoginClose();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') sbQuickLoginClose();
});
</script>
<?php sb_admin_end(); ?>
