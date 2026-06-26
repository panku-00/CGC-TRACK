import { Router } from 'express';
import { User } from '../db/models/User.js';
import { Route } from '../db/models/Route.js';
import { AuditLog } from '../db/models/AuditLog.js';
import { FeeRecord } from '../db/models/FeeRecord.js';
import { v4 as uuidv4 } from 'uuid';
import { verifyToken, requireAdmin, auditLog } from '../middleware/auth.middleware.js';

const router = Router();

// All admin routes require valid JWT + admin role
router.use(verifyToken, requireAdmin);

// ─────────────────────────────────────────
// GET /api/admin/pending-users
// Returns all users with status 'pending'
// ─────────────────────────────────────────
router.get('/pending-users', async (req, res) => {
  try {
    const pending = await User.find({ status: 'pending' }).select('-password').lean();
    return res.status(200).json({ success: true, users: pending });
  } catch (err) {
    console.error('[ADMIN] Get pending users error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch pending users.' });
  }
});

// ─────────────────────────────────────────
// GET /api/admin/users
// Returns ALL users (admin view) — no passwords
// ─────────────────────────────────────────
router.get('/users', async (req, res) => {
  try {
    const users = await User.find({ role: { $ne: 'admin' } }).select('-password').lean();
    return res.status(200).json({ success: true, users });
  } catch (err) {
    console.error('[ADMIN] Get all users error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch users.' });
  }
});

// ─────────────────────────────────────────
// PUT /api/admin/users/:id/approve
// Approves a pending user
// ─────────────────────────────────────────
router.put(
  '/users/:id/approve',
  auditLog('APPROVE_USER'),
  async (req, res) => {
    try {
      const user = await User.findOne({ id: req.params.id });

      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found.' });
      }

      if (user.status === 'approved') {
        return res.status(409).json({ success: false, error: 'User is already approved.' });
      }
      if (user.role === 'admin') {
        return res.status(403).json({ success: false, error: 'Cannot modify another admin account.' });
      }

      user.status = 'approved';
      user.approvedAt = new Date();
      user.approvedBy = req.user.id;
      await user.save();

      // Automatically create a fee record for approved riders with an enrolled route
      if (user.role === 'rider' && user.enrolledRouteId) {
        const existingRecord = await FeeRecord.findOne({ userId: user.id });
        if (!existingRecord) {
          const route = await Route.findOne({ id: user.enrolledRouteId });
          const baseFee = route ? (route.busFee || 5000) : 5000;
          
          await FeeRecord.create({
            id: 'fee_' + uuidv4().replace(/-/g, '').substring(0, 10),
            userId: user.id,
            routeId: user.enrolledRouteId,
            totalFee: baseFee,
            pendingAmount: baseFee,
            paidAmount: 0,
            status: 'Pending',
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days from approval
          });
        }
      }

      const { password: _pw, ...safeUser } = user.toObject();
      return res.status(200).json({
        success: true,
        message: `User ${user.name} has been approved.`,
        user: safeUser,
      });
    } catch (err) {
      console.error('[ADMIN] Approve user error:', err);
      return res.status(500).json({ success: false, error: 'Failed to approve user.' });
    }
  }
);

// ─────────────────────────────────────────
// PUT /api/admin/users/:id/reject
// Rejects and soft-deletes a pending user
// ─────────────────────────────────────────
router.put(
  '/users/:id/reject',
  auditLog('REJECT_USER'),
  async (req, res) => {
    try {
      const user = await User.findOne({ id: req.params.id });

      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found.' });
      }

      if (user.role === 'admin') {
        return res.status(403).json({ success: false, error: 'Cannot reject an admin account.' });
      }

      user.status = 'rejected';
      user.rejectedAt = new Date();
      user.rejectedBy = req.user.id;
      await user.save();

      return res.status(200).json({
        success: true,
        message: `User ${user.name} has been rejected.`,
      });
    } catch (err) {
      console.error('[ADMIN] Reject user error:', err);
      return res.status(500).json({ success: false, error: 'Failed to reject user.' });
    }
  }
);

// ─────────────────────────────────────────
// GET /api/admin/stats
// System overview stats
// ─────────────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({ role: { $ne: 'admin' } });
    const pendingUsers = await User.countDocuments({ status: 'pending' });
    const approvedUsers = await User.countDocuments({ status: 'approved', role: { $ne: 'admin' } });
    const rejectedUsers = await User.countDocuments({ status: 'rejected' });
    const totalRoutes = await Route.countDocuments();
    const activeRoutes = await Route.countDocuments({ isActive: true });

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        pendingUsers,
        approvedUsers,
        rejectedUsers,
        totalRoutes,
        activeRoutes,
      },
    });
  } catch (err) {
    console.error('[ADMIN] Get stats error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch stats.' });
  }
});

// ─────────────────────────────────────────
// GET /api/admin/audit-log
// Security audit trail (last 100 entries)
// ─────────────────────────────────────────
router.get('/audit-log', async (req, res) => {
  try {
    const log = await AuditLog.find().sort({ timestamp: -1 }).limit(100).lean();
    return res.status(200).json({ success: true, log });
  } catch (err) {
    console.error('[ADMIN] Get audit log error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch audit log.' });
  }
});

// ─────────────────────────────────────────
// GET /api/admin/routes/:routeId/riders
// Returns all users enrolled in a specific route
// ─────────────────────────────────────────
router.get('/routes/:routeId/riders', async (req, res) => {
  try {
    const { routeId } = req.params;
    const riders = await User.find({ enrolledRouteId: routeId }).select('-password').lean();
    return res.status(200).json({ success: true, riders });
  } catch (err) {
    console.error('[ADMIN] Get route riders error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch enrolled riders.' });
  }
});

// ─────────────────────────────────────────
// DELETE /api/admin/routes/:routeId/riders/:userId
// Removes/unenrolls a rider from a route
// ─────────────────────────────────────────
router.delete(
  '/routes/:routeId/riders/:userId',
  auditLog('UNENROLL_RIDER'),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const user = await User.findOne({ id: userId });

      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found.' });
      }

      if (user.role === 'admin') {
        return res.status(403).json({ success: false, error: 'Cannot modify an admin account.' });
      }

      user.enrolledRouteId = null;
      await user.save();

      return res.status(200).json({
        success: true,
        message: `Rider ${user.name} has been removed from the route.`,
      });
    } catch (err) {
      console.error('[ADMIN] Unenroll rider error:', err);
      return res.status(500).json({ success: false, error: 'Failed to remove rider from route.' });
    }
  }
);

export default router;
