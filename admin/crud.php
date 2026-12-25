<?php
/**
 * Generic CRUD page for the reference tables (buses, drivers, cities, promo codes ...).
 *   crud.php?e=buses               list + search
 *   crud.php?e=buses&a=new         create form
 *   crud.php?e=buses&a=edit&id=X   edit form
 *   POST (_op=save | delete)       create / update / delete
 */
require_once __DIR__ . '/../includes/admin.php';
require_once __DIR__ . '/../includes/admin_entities.php';

$all = sb_admin_entities();
$key = isset($_GET['e']) ? (string)$_GET['e'] : '';
if (!isset($all[$key])) {
    http_response_code(404);
    exit('Unknown table.');
}
// Each reference table belongs to one staff permission area.
$permMap = [
    'buses' => 'fleet', 'drivers' => 'fleet', 'cities' => 'fleet', 'bus_classes' => 'fleet',
    'promo_codes' => 'sales', 'travel_extras' => 'sales', 'payment_methods' => 'sales',
    'routes' => 'trips', 'trip_schedules' => 'trips',
];
sb_admin_require(isset($permMap[$key]) ? $permMap[$key] : 'fleet');
$ent    = $all[$key];
$pdo    = db();
$table  = $ent['table'];
$pk     = $ent['pk'];
$action = isset($_GET['a']) ? (string)$_GET['a'] : 'list';
$id     = isset($_GET['id']) ? (string)$_GET['id'] : '';
$self   = 'crud.php?e=' . urlencode($key);

/* ----------------------------- helpers ----------------------------- */

function ac_options($f)
{
    if (isset($f['options'])) {
        return $f['options'];
    }
    if (isset($f['options_sql'])) {
        return db()->query($f['options_sql'])->fetchAll(PDO::FETCH_KEY_PAIR);
    }
    return [];
}

function ac_fetch($ent, $id)
{
    $st = db()->prepare('SELECT * FROM `' . $ent['table'] . '` WHERE `' . $ent['pk'] . '` = ?');
    $st->execute([$id]);
    return $st->fetch();
}

function ac_collect($ent, $post, $isNew, &$errors)
{
    $vals = [];
    foreach ($ent['fields'] as $f) {
        if (!empty($f['virtual'])) {
            continue;
        }
        $n = $f['name'];
        if ($n === $ent['pk'] && !empty($ent['pk_auto'])) {
            continue;
        }
        if ($n === $ent['pk'] && !$isNew) {
            continue;                              // primary key is read-only when editing
        }
        $label = $f['label'];
        $type  = $f['type'];
        if ($type === 'bool') {
            $vals[$n] = isset($post[$n]) ? 1 : 0;
            continue;
        }
        $raw = (isset($post[$n]) && is_string($post[$n])) ? trim($post[$n]) : '';
        $nullable = !empty($f['nullable']);
        if ($raw === '') {
            if (!empty($f['required'])) {
                $errors[] = "$label is required.";
            } else {
                $vals[$n] = $nullable ? null : (in_array($type, ['number', 'decimal'], true) ? 0 : '');
            }
            continue;
        }
        switch ($type) {
            case 'number':
                if (!preg_match('/^-?\d+$/', $raw)) { $errors[] = "$label must be a whole number."; break; }
                $v = (int)$raw;
                if (isset($f['min']) && $v < $f['min']) { $errors[] = "$label must be at least {$f['min']}."; break; }
                if (isset($f['max']) && $v > $f['max']) { $errors[] = "$label must be at most {$f['max']}."; break; }
                $vals[$n] = $v;
                break;
            case 'decimal':
                if (!is_numeric($raw)) { $errors[] = "$label must be a number."; break; }
                $v = (float)$raw;
                if (isset($f['min']) && $v < $f['min']) { $errors[] = "$label must be at least {$f['min']}."; break; }
                if (isset($f['max']) && $v > $f['max']) { $errors[] = "$label must be at most {$f['max']}."; break; }
                $vals[$n] = $v;
                break;
            case 'time':
                if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/', $raw)) { $errors[] = "$label must be a valid time."; break; }
                $vals[$n] = $raw;
                break;
            case 'date':
                if (!sb_valid_date($raw)) { $errors[] = "$label must be a valid date."; break; }
                $vals[$n] = $raw;
                break;
            case 'select':
                $okKeys = array_map('strval', array_keys(ac_options($f)));
                if (!in_array($raw, $okKeys, true)) { $errors[] = "$label has an invalid choice."; break; }
                $vals[$n] = $raw;
                break;
            default: // text, url, textarea
                $max = isset($f['max']) ? (int)$f['max'] : 255;
                if (mb_strlen($raw) > $max) { $errors[] = "$label must be at most $max characters."; break; }
                if ($type === 'url' && !preg_match('#^https?://#i', $raw)) { $errors[] = "$label must start with http:// or https://."; break; }
                if (!empty($f['pk']) && !preg_match('/^[A-Za-z0-9][A-Za-z0-9 _.\-]*$/', $raw)) { $errors[] = "$label may only contain letters, numbers, spaces, dash, dot and underscore."; break; }
                $rule = isset($f['rule']) ? $f['rule'] : '';
                if ($rule === 'name' && !sb_valid_name($raw, 2)) { $errors[] = "$label may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters)."; break; }
                if ($rule === 'phone' && !sb_valid_phone($raw)) { $errors[] = "$label must have 7 to 15 digits. Spaces, +, - and brackets are allowed."; break; }
                if ($rule === 'email' && !sb_valid_email($raw)) { $errors[] = "$label must be a valid email address, for example name@example.com."; break; }
                if ($rule === 'code' && !preg_match('/^[A-Za-z0-9_\-]{2,30}$/', $raw)) { $errors[] = "$label may only contain letters, numbers, dash and underscore (2 to 30 characters)."; break; }
                if ($rule === 'icon' && !preg_match('/^[a-z0-9\-]{1,40}$/i', $raw)) { $errors[] = "$label may only contain letters, numbers and dashes."; break; }
                if ($rule === 'plain' && !sb_valid_plain_text($raw, $max)) { $errors[] = "$label contains characters that are not allowed."; break; }
                if (!empty($f['upper'])) { $raw = strtoupper($raw); }
                $vals[$n] = $raw;
        }
    }
    return $vals;
}

function ac_input($f, $val, $readonly = false)
{
    $n = sb_h($f['name']);
    $cls = 'w-full px-4 py-2.5 rounded-2xl bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400 ' . ($readonly ? 'opacity-60' : '');
    $req = !empty($f['required']) ? ' required' : '';
    $ro  = $readonly ? ' readonly' : '';
    switch ($f['type']) {
        case 'textarea':
            return '<textarea name="' . $n . '" rows="4" class="' . $cls . '"' . $req . $ro . '>' . sb_h($val) . '</textarea>';
        case 'select':
            $o = '<option value="">— choose —</option>';
            foreach (ac_options($f) as $v => $l) {
                $o .= '<option value="' . sb_h($v) . '"' . ((string)$val === (string)$v ? ' selected' : '') . '>' . sb_h($l) . '</option>';
            }
            return '<select name="' . $n . '" class="' . $cls . '"' . $req . '>' . $o . '</select>';
        case 'number':
        case 'decimal':
            $step = $f['type'] === 'number' ? '1' : 'any';
            $min = isset($f['min']) ? ' min="' . sb_h($f['min']) . '"' : '';
            $max = isset($f['max']) ? ' max="' . sb_h($f['max']) . '"' : '';
            return '<input type="number" name="' . $n . '" value="' . sb_h($val) . '" step="' . $step . '"' . $min . $max . ' class="' . $cls . '"' . $req . '>';
        case 'time':
            return '<input type="time" name="' . $n . '" value="' . sb_h(substr((string)$val, 0, 5)) . '" class="' . $cls . '"' . $req . '>';
        case 'date':
            return '<input type="date" name="' . $n . '" value="' . sb_h($val) . '" class="' . $cls . '"' . $req . '>';
        default:
            $max = isset($f['max']) ? ' maxlength="' . (int)$f['max'] . '"' : '';
            $pat = '';
            $rule = isset($f['rule']) ? $f['rule'] : '';
            if ($rule === 'name') { $pat = ' pattern="[A-Za-z][A-Za-z .\'-]{1,119}" title="Letters, spaces, apostrophes, hyphens and dots only"'; }
            elseif ($rule === 'phone') { $pat = ' type="tel" pattern="\\+?[0-9 ()\\-]{7,40}" title="7 to 15 digits. Spaces, +, - and brackets are allowed"'; }
            elseif ($rule === 'email') { $pat = ' type="email"'; }
            elseif ($rule === 'code') { $pat = ' pattern="[A-Za-z0-9_\\-]{2,30}" title="Letters, numbers, dash and underscore only"'; }
            elseif ($rule === 'icon') { $pat = ' pattern="[A-Za-z0-9\\-]{1,40}" title="Letters, numbers and dashes only"'; }
            return '<input' . ($pat !== '' && strpos($pat, 'type=') !== false ? '' : ' type="' . ($f['type'] === 'url' ? 'url' : 'text') . '"') . ' name="' . $n . '" value="' . sb_h($val) . '"' . $max . $pat . ' class="' . $cls . '"' . $req . $ro . '>';
    }
}

function ac_cell($v, $fmt)
{
    if ($fmt === 'bool') {
        return $v ? '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">Yes</span>'
                  : '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-slate-200 text-slate-600">No</span>';
    }
    if ($fmt === 'money') {
        return sb_h(number_format((float)$v));
    }
    return $v === null ? '<span class="opacity-40">—</span>' : sb_h($v);
}

/* ----------------------------- POST: save / delete ----------------------------- */

$errors = [];
$posted = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    sb_check_csrf();
    $op = isset($_POST['_op']) ? (string)$_POST['_op'] : '';

    if ($op === 'delete') {
        $delId = isset($_POST['_id']) ? (string)$_POST['_id'] : '';
        try {
            if (sb_in_use($table, $delId)) {
                sb_flash('err', 'This record is still used by other data, so it cannot be deleted. Mark it as inactive instead.');
                sb_redirect($self);
            }
            $st = $pdo->prepare('DELETE FROM `' . $table . '` WHERE `' . $pk . '` = ?');
            $st->execute([$delId]);
            if ($st->rowCount() > 0 && $table === 'bus_classes') {
                $pdo->prepare('DELETE FROM bus_class_amenities WHERE class_code = ?')->execute([$delId]);
            }
            if ($st->rowCount() > 0) {
                sb_flash('ok', $ent['singular'] . ' deleted.');
            } else {
                sb_flash('err', $ent['singular'] . ' not found.');
            }
        } catch (PDOException $e) {
            $msg = (isset($e->errorInfo[1]) && (int)$e->errorInfo[1] === 1451)
                ? 'This record is still used by other data (buses, tickets …) so it cannot be deleted. Mark it as inactive, or remove the related records first.'
                : 'Could not delete this record.';
            sb_flash('err', $msg);
        }
        sb_redirect($self);
    }

    if ($op === 'save') {
        $isNew  = (isset($_POST['_new']) && $_POST['_new'] === '1');
        $origId = isset($_POST['_id']) ? (string)$_POST['_id'] : '';
        $vals   = ac_collect($ent, $_POST, $isNew, $errors);
        $posted = $_POST;
        if (!$errors) {
            try {
                $pdo->beginTransaction();
                if ($isNew) {
                    $cols = array_keys($vals);
                    $sql = 'INSERT INTO `' . $table . '` (`' . implode('`, `', $cols) . '`) VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ')';
                    $pdo->prepare($sql)->execute(array_values($vals));
                    $savedPk = !empty($ent['pk_auto']) ? (string)$pdo->lastInsertId() : (string)$vals[$pk];
                } else {
                    $sets = [];
                    foreach (array_keys($vals) as $c) { $sets[] = '`' . $c . '` = ?'; }
                    $sql = 'UPDATE `' . $table . '` SET ' . implode(', ', $sets) . ' WHERE `' . $pk . '` = ?';
                    $params = array_values($vals);
                    $params[] = $origId;
                    $pdo->prepare($sql)->execute($params);
                    $savedPk = $origId;
                }
                foreach ($ent['fields'] as $f) {
                    if (!empty($f['virtual']) && isset($f['save'])) {
                        call_user_func($f['save'], $savedPk, isset($_POST[$f['name']]) ? $_POST[$f['name']] : '');
                    }
                }
                $pdo->commit();
                // New or changed schedules/routes need dated trips for the next days.
                if (in_array($key, ['routes', 'trip_schedules'], true)) {
                    try {
                        $today = sb_today_eat();
                        sb_ensure_trips($today, (new DateTimeImmutable($today))->modify('+14 days')->format('Y-m-d'));
                    } catch (Throwable $e) {
                    }
                }
                sb_flash('ok', $ent['singular'] . ($isNew ? ' created.' : ' updated.'));
                sb_redirect($self);
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) { $pdo->rollBack(); }
                $code = isset($e->errorInfo[1]) ? (int)$e->errorInfo[1] : 0;
                if ($code === 1062)      { $errors[] = 'A record with the same unique value (ID, code, name, plate or phone) already exists.'; }
                elseif ($code === 1452)  { $errors[] = 'One of the selected references does not exist.'; }
                else                     { $errors[] = 'Could not save the record.' . (!empty(sb_config()['debug']) ? ' [' . $e->getMessage() . ']' : ''); }
            }
        }
        $action = $isNew ? 'new' : 'edit';
        $id = isset($_POST['_id']) ? (string)$_POST['_id'] : '';
    }
}

/* ----------------------------- pages ----------------------------- */

if ($action === 'new' || $action === 'edit') {
    $isNew = ($action === 'new');
    $row = null;
    if (!$isNew) {
        $row = ac_fetch($ent, $id);
        if (!$row) { sb_flash('err', 'Record not found.'); sb_redirect($self); }
    }
    sb_admin_start(($isNew ? 'Add ' : 'Edit ') . strtolower($ent['singular']), $key);
    ?>
    <?php if ($errors): ?>
      <div class="rounded-3xl bg-red-50 border border-red-200 text-red-800 px-5 py-3 text-sm font-semibold">
        <ul class="list-disc pl-5 space-y-0.5"><?php foreach ($errors as $er): ?><li><?= sb_h($er) ?></li><?php endforeach; ?></ul>
      </div>
    <?php endif; ?>
    <form method="post" action="<?= sb_h($self . '&a=' . $action . ($isNew ? '' : '&id=' . urlencode($id))) ?>" class="glass-card p-5 sm:p-7 space-y-6">
      <?= sb_csrf_field() ?>
      <input type="hidden" name="_op" value="save">
      <input type="hidden" name="_new" value="<?= $isNew ? '1' : '0' ?>">
      <input type="hidden" name="_id" value="<?= sb_h($id) ?>">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
        <?php foreach ($ent['fields'] as $f):
            $n = $f['name'];
            if ($n === $pk && !empty($ent['pk_auto'])) { continue; }
            $isPkField = ($n === $pk);
            if ($posted !== null)            { $val = isset($posted[$n]) ? $posted[$n] : ''; if ($f['type'] === 'bool') { $val = isset($posted[$n]) ? 1 : 0; } }
            elseif (!empty($f['virtual']))   { $val = ($row && isset($f['load'])) ? call_user_func($f['load'], $id) : ''; }
            elseif ($row)                    { $val = isset($row[$n]) ? $row[$n] : ''; }
            else                             { $val = isset($f['default']) ? $f['default'] : ''; }
            $wide = ($f['type'] === 'textarea');
            ?>
          <div class="<?= $wide ? 'md:col-span-2' : '' ?>">
            <?php if ($f['type'] === 'bool'): ?>
              <label class="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/70 border border-emerald-900/10 text-sm font-bold cursor-pointer">
                <input type="checkbox" name="<?= sb_h($n) ?>" value="1" <?= $val ? 'checked' : '' ?> class="w-5 h-5 accent-emerald-600">
                <?= sb_h($f['label']) ?>
              </label>
            <?php else: ?>
              <label class="block text-sm font-extrabold mb-1.5 pl-1"><?= sb_h($f['label']) ?><?= !empty($f['required']) ? ' <span class="text-red-500">*</span>' : '' ?></label>
              <?= ac_input($f, $val, ($isPkField && !$isNew)) ?>
              <?php if (!empty($f['help'])): ?><p class="text-xs sb-sub mt-1 pl-1"><?= sb_h($f['help']) ?></p><?php endif; ?>
            <?php endif; ?>
          </div>
        <?php endforeach; ?>
      </div>
      <div class="flex flex-wrap items-center gap-3 pt-2">
        <button type="submit" class="px-7 py-3 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white font-extrabold shadow-lg">Save changes</button>
        <a href="<?= sb_h($self) ?>" class="px-6 py-3 rounded-full bg-white/80 font-extrabold">Cancel</a>
      </div>
    </form>
    <?php
    sb_admin_end();
    exit;
}

/* ---- list ---- */
$q = isset($_GET['q']) ? trim((string)$_GET['q']) : '';
$sql = $ent['list_sql'];
$params = [];
if ($q !== '') {
    $w = [];
    foreach ($ent['search'] as $c) { $w[] = $c . ' LIKE ?'; $params[] = '%' . $q . '%'; }
    $sql .= ' WHERE (' . implode(' OR ', $w) . ')';
}
$sql .= ' ORDER BY ' . $ent['order'] . ' LIMIT 500';
$st = $pdo->prepare($sql);
$st->execute($params);
$rows = $st->fetchAll();

sb_admin_start($ent['title'], $key);
?>
<div class="glass-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
  <form method="get" class="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
    <input type="hidden" name="e" value="<?= sb_h($key) ?>">
    <input type="search" name="q" value="<?= sb_h($q) ?>" placeholder="Search <?= sb_h(strtolower($ent['title'])) ?>…" class="flex-1 px-5 py-2.5 rounded-full bg-white/90 border border-emerald-900/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400">
    <button class="px-5 py-2.5 rounded-full bg-emerald-900 text-white text-sm font-extrabold">Search</button>
  </form>
  <a href="<?= sb_h($self . '&a=new') ?>" class="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#1fe35f] to-[#12c24e] text-white font-extrabold shadow-lg">
    <i data-lucide="plus" class="w-4 h-4"></i> Add <?= sb_h(strtolower($ent['singular'])) ?>
  </a>
</div>

<div class="glass-card overflow-hidden">
  <div class="overflow-x-auto">
    <table class="w-full text-sm">
      <thead>
        <tr class="text-left text-xs sb-sub border-b border-emerald-900/10">
          <?php foreach ($ent['list_cols'] as $label): ?><th class="px-4 py-3 font-extrabold whitespace-nowrap"><?= sb_h($label) ?></th><?php endforeach; ?>
          <th class="px-4 py-3 text-right font-extrabold sticky right-0 bg-[#f1fcef]">Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($rows as $r): ?>
          <tr class="border-b border-emerald-900/5 hover:bg-white/60">
            <?php foreach ($ent['list_cols'] as $col => $label): ?>
              <td class="px-3 py-3 font-semibold whitespace-nowrap"><?= ac_cell(isset($r[$col]) ? $r[$col] : null, isset($ent['list_fmt'][$col]) ? $ent['list_fmt'][$col] : '') ?></td>
            <?php endforeach; ?>
            <td class="px-4 py-3 text-right whitespace-nowrap sticky right-0 bg-[#f1fcef]">
              <a href="<?= sb_h($self . '&a=edit&id=' . urlencode($r['__pk'])) ?>" class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white shadow-sm font-extrabold text-xs hover:bg-emerald-50"><i data-lucide="pencil" class="w-3.5 h-3.5"></i> Edit</a>
              <form method="post" action="<?= sb_h($self) ?>" class="inline" onsubmit="return confirm('Delete this <?= sb_h(strtolower($ent['singular'])) ?>? This cannot be undone.')">
                <?= sb_csrf_field() ?>
                <input type="hidden" name="_op" value="delete">
                <input type="hidden" name="_id" value="<?= sb_h($r['__pk']) ?>">
                <button class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-red-50 text-red-600 font-extrabold text-xs hover:bg-red-100"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
        <?php if (!$rows): ?>
          <tr><td colspan="<?= count($ent['list_cols']) + 1 ?>" class="px-4 py-10 text-center sb-sub font-bold">Nothing here yet — click “Add <?= sb_h(strtolower($ent['singular'])) ?>”.</td></tr>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
  <div class="px-5 py-3 text-xs sb-sub font-bold"><?= count($rows) ?> record(s)</div>
</div>
<?php sb_admin_end();
