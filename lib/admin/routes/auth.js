/**
 * Smart Bus Express — Admin authentication routes (login, logout, quick-switch return).
 */
import express from 'express';
import bcrypt from 'bcryptjs';
import {
  ADMIN_ROLES,
  getOrCreateSession,
  resetSession,
  state,
} from '../../store.js';
import { checkCsrf, requireAdmin, setFlash } from '../helpers.js';
import { renderLoginPage } from '../layout.js';

const router = express.Router();

router.get('/login.php', (req, res) => {
  const { session } = getOrCreateSession(req, res);
  if (session.admin) return res.redirect('/admin/index.php');
  let notice = '';
  let error = '';
  if (req.query.expired) notice = 'Your session expired after 30 minutes of inactivity. Please sign in again.';
  else if (req.query.disabled) error = 'This staff account is deactivated. Ask an administrator to reactivate it.';
  else if (req.query.blocked) error = 'Please sign in to access the operations panel.';
  res.send(renderLoginPage(error, notice));
});

router.post('/login.php', (req, res) => {
  const { session } = getOrCreateSession(req, res);
  if (!checkCsrf(req, res, session)) return;
  const u = String(req.body?.username || '').trim();
  const pw = String(req.body?.password || '');
  const found = state.adminUsers.find((x) => x.username === u);
  if (found && found.is_active && bcrypt.compareSync(pw, found.password_hash)) {
    found.last_login_at = new Date().toISOString();
    session.admin = {
      id: found.id,
      username: found.username,
      name: found.full_name,
      email: found.email || '',
      role: ADMIN_ROLES[found.role] ? found.role : 'ADMIN',
      must_change: 0,
    };
    session.adminOriginal = null;
    session.adminLastActivity = Date.now();
    session.lastActivity = Date.now();
    return res.redirect('/admin/index.php');
  }
  res.send(renderLoginPage('Incorrect username or password.', '', u));
});

router.get('/logout.php', (req, res) => {
  resetSession(req, res);
  res.redirect('/admin/login.php' + (req.query.expired ? '?expired=1' : ''));
});

router.post('/switch-back.php', (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;
  if (!checkCsrf(req, res, session)) return;
  if (session.adminOriginal) {
    session.admin = session.adminOriginal;
    session.adminOriginal = null;
    setFlash(session, 'ok', 'Returned to Administrator account.');
  }
  res.redirect('/admin/index.php');
});

export default router;
