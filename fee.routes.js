import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { FeeRecord } from '../db/models/FeeRecord.js';
import { PaymentHistory } from '../db/models/PaymentHistory.js';
import { User } from '../db/models/User.js';
import { Route } from '../db/models/Route.js';
import { Notification } from '../db/models/Notification.js';
import { verifyToken, requireAdmin, requireApproved, auditLog } from '../middleware/auth.middleware.js';

const router = Router();

// ─────────────────────────────────────────
// GET /api/fees/my-fee — Student view
// ─────────────────────────────────────────
router.get('/my-fee', verifyToken, requireApproved, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Find user to confirm enrolled route
    const user = await User.findOne({ id: userId }).select('-password').lean();
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found.' });
    }

    if (user.role !== 'rider') {
      return res.status(400).json({ success: false, error: 'Only riders have bus fee records.' });
    }

    if (!user.enrolledRouteId) {
      return res.status(200).json({ 
        success: true, 
        message: 'You are not enrolled in any route.', 
        feeRecord: null 
      });
    }

    // Find route details
    const route = await Route.findOne({ id: user.enrolledRouteId }).lean();
    const routeName = route ? route.name : 'Unknown Route';
    const defaultRouteFee = route ? (route.busFee || 5000) : 5000;

    // Find fee record, create if missing on the fly
    let feeRecord = await FeeRecord.findOne({ userId });
    if (!feeRecord) {
      feeRecord = await FeeRecord.create({
        id: 'fee_' + uuidv4().replace(/-/g, '').substring(0, 10),
        userId,
        routeId: user.enrolledRouteId,
        totalFee: defaultRouteFee,
        pendingAmount: defaultRouteFee,
        paidAmount: 0,
        status: 'Pending',
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
      });
    }

    // Get payment history
    const history = await PaymentHistory.find({ feeRecordId: feeRecord.id })
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      feeRecord: {
        ...feeRecord.toObject ? feeRecord.toObject() : feeRecord,
        studentName: user.name,
        rollNumber: user.rollNumber || 'N/A',
        academicSession: user.academicSession || '2026-2027',
        routeName
      },
      history
    });
  } catch (err) {
    console.error('[FEES] Get my-fee error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch fee details.' });
  }
});

// ─────────────────────────────────────────
// GET /api/fees/admin/stats — Analytics counters
// ─────────────────────────────────────────
router.get('/admin/stats', verifyToken, requireAdmin, async (req, res) => {
  try {
    const totalStudents = await User.countDocuments({ role: 'rider', status: 'approved' });
    
    // Aggregate stats from fee records
    const statsResult = await FeeRecord.aggregate([
      {
        $group: {
          _id: null,
          totalCollected: { $sum: '$paidAmount' },
          totalPending: { $sum: '$pendingAmount' },
          paidCount: { $sum: { $cond: [{ $eq: ['$status', 'Paid'] }, 1, 0] } },
          pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
          partialCount: { $sum: { $cond: [{ $eq: ['$status', 'Partially Paid'] }, 1, 0] } }
        }
      }
    ]);

    const stats = statsResult[0] || {
      totalCollected: 0,
      totalPending: 0,
      paidCount: 0,
      pendingCount: 0,
      partialCount: 0
    };

    return res.status(200).json({
      success: true,
      stats: {
        totalStudents,
        paidStudents: stats.paidCount,
        pendingStudents: stats.pendingCount,
        partiallyPaidStudents: stats.partialCount,
        totalFeeCollected: stats.totalCollected,
        totalPendingAmount: stats.totalPending
      }
    });
  } catch (err) {
    console.error('[FEES] Get admin stats error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch fee statistics.' });
  }
});

// ─────────────────────────────────────────
// GET /api/fees/admin/records — Searchable table with filters
// ─────────────────────────────────────────
router.get('/admin/records', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { search, route: routeId, status, academicSession } = req.query;

    // 1. Build User query
    const userQuery = { role: 'rider', status: 'approved' };
    if (search) {
      userQuery.$or = [
        { name: { $regex: search, $options: 'i' } },
        { rollNumber: { $regex: search, $options: 'i' } }
      ];
    }
    if (academicSession) {
      userQuery.academicSession = academicSession;
    }

    const users = await User.find(userQuery).select('id name rollNumber academicSession enrolledRouteId').lean();
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });
    const userIds = users.map(u => u.id);

    // If no users match, return empty
    if (userIds.length === 0) {
      return res.status(200).json({ success: true, records: [] });
    }

    // 2. Build FeeRecord query
    const feeQuery = { userId: { $in: userIds } };
    if (routeId) {
      feeQuery.routeId = routeId;
    }
    if (status) {
      feeQuery.status = status;
    }

    const rawRecords = await FeeRecord.find(feeQuery).lean();

    // 3. Fetch routes map for display
    const routes = await Route.find().select('id name').lean();
    const routeMap = {};
    routes.forEach(r => { routeMap[r.id] = r.name; });

    // 4. Map names and route info to fee records
    const records = rawRecords.map(rec => {
      const u = userMap[rec.userId] || {};
      return {
        ...rec,
        studentName: u.name || 'Unknown Student',
        rollNumber: u.rollNumber || 'N/A',
        academicSession: u.academicSession || 'N/A',
        routeName: routeMap[rec.routeId] || 'Unknown Route'
      };
    });

    return res.status(200).json({ success: true, records });
  } catch (err) {
    console.error('[FEES] Get admin records error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch fee records.' });
  }
});

// ─────────────────────────────────────────
// PUT /api/fees/admin/records/:id/payment — Record payment
// ─────────────────────────────────────────
router.put(
  '/admin/records/:id/payment',
  verifyToken,
  requireAdmin,
  auditLog('RECORD_FEE_PAYMENT'),
  async (req, res) => {
    try {
      const { amount, paymentMode, remarks, paymentDate } = req.body;
      const recordId = req.params.id;

      if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
        return res.status(400).json({ success: false, error: 'Payment amount must be a positive number.' });
      }

      if (!paymentMode) {
        return res.status(400).json({ success: false, error: 'Payment mode is required.' });
      }

      const record = await FeeRecord.findOne({ id: recordId });
      if (!record) {
        return res.status(404).json({ success: false, error: 'Fee record not found.' });
      }

      const paymentVal = parseFloat(amount);

      // Do not allow overpayment
      if (paymentVal > record.pendingAmount) {
        return res.status(400).json({ 
          success: false, 
          error: `Payment exceeds pending balance. Max allowable is ₹${record.pendingAmount}.` 
        });
      }

      // Update fee record
      record.paidAmount += paymentVal;
      record.lastPaymentDate = paymentDate ? new Date(paymentDate) : new Date();
      await record.save(); // pre-save recalculates pendingAmount and status

      // Create payment history entry
      const historyEntry = await PaymentHistory.create({
        id: 'pay_' + uuidv4().replace(/-/g, '').substring(0, 10),
        feeRecordId: record.id,
        amount: paymentVal,
        paymentMode,
        remarks: remarks || '',
        paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
        receivedBy: req.user.id
      });

      // Create targeted notification for student
      let notifMsg = `Payment of ₹${paymentVal} received. Remaining Balance: ₹${record.pendingAmount}.`;
      if (record.pendingAmount === 0) {
        notifMsg = `Congratulations! Your Bus Fee has been completely paid.`;
      }

      await Notification.create({
        id: 'notif_' + uuidv4().replace(/-/g, '').substring(0, 10),
        title: 'Bus Fee Payment Received',
        message: notifMsg,
        userId: record.userId,
        routeId: record.routeId,
        type: 'info'
      });

      return res.status(200).json({
        success: true,
        message: 'Payment successfully recorded.',
        record,
        history: historyEntry
      });
    } catch (err) {
      console.error('[FEES] Record payment error:', err);
      return res.status(500).json({ success: false, error: 'Failed to record payment.' });
    }
  }
);

// ─────────────────────────────────────────
// PUT /api/fees/admin/records/:id/fee — Edit total fee
// ─────────────────────────────────────────
router.put(
  '/admin/records/:id/fee',
  verifyToken,
  requireAdmin,
  auditLog('EDIT_TOTAL_FEE'),
  async (req, res) => {
    try {
      const { totalFee } = req.body;
      const recordId = req.params.id;

      if (totalFee === undefined || isNaN(totalFee) || parseFloat(totalFee) < 0) {
        return res.status(400).json({ success: false, error: 'Total fee must be a non-negative number.' });
      }

      const record = await FeeRecord.findOne({ id: recordId });
      if (!record) {
        return res.status(404).json({ success: false, error: 'Fee record not found.' });
      }

      const newTotal = parseFloat(totalFee);

      if (newTotal < record.paidAmount) {
        return res.status(400).json({ 
          success: false, 
          error: `Total fee cannot be less than the already paid amount (₹${record.paidAmount}).` 
        });
      }

      record.totalFee = newTotal;
      await record.save(); // pre-save recalculates pendingAmount and status

      return res.status(200).json({
        success: true,
        message: 'Total fee updated successfully.',
        record
      });
    } catch (err) {
      console.error('[FEES] Update total fee error:', err);
      return res.status(500).json({ success: false, error: 'Failed to update total fee.' });
    }
  }
);

// ─────────────────────────────────────────
// GET /api/fees/admin/records/:id/history — Transaction logs
// ─────────────────────────────────────────
router.get('/admin/records/:id/history', verifyToken, requireAdmin, async (req, res) => {
  try {
    const recordId = req.params.id;
    const history = await PaymentHistory.find({ feeRecordId: recordId })
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();
    
    return res.status(200).json({ success: true, history });
  } catch (err) {
    console.error('[FEES] Get history error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch transaction history.' });
  }
});

// ─────────────────────────────────────────
// GET /api/fees/notifications — Student notifications
// ─────────────────────────────────────────
router.get('/notifications', verifyToken, requireApproved, async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findOne({ id: userId }).lean();
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found.' });
    }

    const query = {
      $or: [
        { userId },
        { routeId: user.enrolledRouteId },
        { userId: null, routeId: null }
      ]
    };

    const list = await Notification.find(query).sort({ createdAt: -1 }).limit(50).lean();
    return res.status(200).json({ success: true, notifications: list });
  } catch (err) {
    console.error('[FEES] Get notifications error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch notifications.' });
  }
});

// ─────────────────────────────────────────
// PUT /api/fees/notifications/:id/read — Mark notification as read
// ─────────────────────────────────────────
router.put('/notifications/:id/read', verifyToken, requireApproved, async (req, res) => {
  try {
    const notifId = req.params.id;
    const notif = await Notification.findOne({ id: notifId });
    if (!notif) {
      return res.status(404).json({ success: false, error: 'Notification not found.' });
    }

    notif.read = true;
    await notif.save();

    return res.status(200).json({ success: true, message: 'Notification marked as read.' });
  } catch (err) {
    console.error('[FEES] Mark notification read error:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notification as read.' });
  }
});

export default router;
