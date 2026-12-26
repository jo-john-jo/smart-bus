/**
 * Smart Bus Express — Modular Admin Panel router entry point.
 *
 * Structure:
 *   lib/admin/index.js             — Express router assembly
 *   lib/admin/helpers.js           — Auth guards, RBAC, CSRF, formatting, status tags
 *   lib/admin/layout.js            — Obsidian sidebar workspace shell & login page
 *   lib/admin/routes/auth.js       — Login, logout, quick-switch return
 *   lib/admin/routes/dashboard.js  — Executive overview, KPIs, revenue chart
 *   lib/admin/routes/operations.js — Tickets, Payments, Boarding check-in
 *   lib/admin/routes/fleet.js      — Bus availability & Daily trips dispatch
 *   lib/admin/routes/catalog.js    — Full interactive CRUD for 9 catalog entities
 *   lib/admin/routes/staff.js      — Staff accounts & personal profile/password
 */
import express from 'express';
import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import operationsRoutes from './routes/operations.js';
import fleetRoutes from './routes/fleet.js';
import catalogRoutes from './routes/catalog.js';
import staffRoutes from './routes/staff.js';

const router = express.Router();

router.use(authRoutes);
router.use(dashboardRoutes);
router.use(operationsRoutes);
router.use(fleetRoutes);
router.use(catalogRoutes);
router.use(staffRoutes);

export default router;
