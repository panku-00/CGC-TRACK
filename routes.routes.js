import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';
import { Route } from '../db/models/Route.js';
import { User } from '../db/models/User.js';
import {
  verifyToken,
  requireAdmin,
  requireApproved,
  auditLog,
} from '../middleware/auth.middleware.js';

const router = Router();

// ─────────────────────────────────────────
// GET /api/routes — Public list of all routes
// ─────────────────────────────────────────
router.get('/', verifyToken, requireApproved, async (req, res) => {
  try {
    let routes;
    if (req.user.role !== 'admin' && req.user.enrolledRouteId) {
      routes = await Route.find({ id: req.user.enrolledRouteId }).lean();
    } else {
      routes = await Route.find().lean();
    }
    return res.status(200).json({ success: true, routes });
  } catch (err) {
    console.error('[ROUTES] Get all routes error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch routes.' });
  }
});

// ─────────────────────────────────────────
// GET /api/routes/:id — Single route detail
// ─────────────────────────────────────────
router.get('/:id', verifyToken, requireApproved, async (req, res) => {
  try {
    const route = await Route.findOne({ id: req.params.id }).lean();
    if (!route) {
      return res.status(404).json({ success: false, error: 'Route not found.' });
    }
    // Non-admins can only view their own enrolled route
    if (req.user.role !== 'admin' && req.user.enrolledRouteId !== route.id) {
      return res.status(403).json({ success: false, error: 'You do not have access to this route.' });
    }
    return res.status(200).json({ success: true, route });
  } catch (err) {
    console.error('[ROUTES] Get route error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch route.' });
  }
});

// Validation rules for creating/updating routes
const routeValidator = [
  body('name').trim().escape().isLength({ min: 3, max: 100 }).withMessage('Route name must be 3–100 characters.'),
  body('description').trim().escape().isLength({ min: 5, max: 300 }).withMessage('Description must be 5–300 characters.'),
  body('distance').isFloat({ min: 0.1, max: 2000 }).withMessage('Distance must be a valid number (0.1–2000 km).'),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid hex color.'),
  body('isActive').optional().isBoolean().withMessage('isActive must be a boolean.'),
  body('busFee').optional().isNumeric().withMessage('Bus fee must be a valid number.'),
];

// ─────────────────────────────────────────
// POST /api/routes — Create route (admin only)
// ─────────────────────────────────────────
router.post(
  '/',
  verifyToken,
  requireAdmin,
  routeValidator,
  auditLog('CREATE_ROUTE'),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { name, description, distance, color, isActive, stopsCount, busFee } = req.body;

      const newRoute = await Route.create({
        id: 'r_' + uuidv4().replace(/-/g, '').substring(0, 8),
        name,
        description,
        distance: parseFloat(distance),
        busFee: busFee ? parseFloat(busFee) : 5000,
        color: color || '#A6192E',
        isActive: isActive !== undefined ? isActive : true,
        stopsCount: stopsCount || 4,
        rating: 5.0,
        reviewCount: 0,
        activeTrackers: 0,
        createdBy: req.user.id,
      });

      return res.status(201).json({ success: true, route: newRoute });
    } catch (err) {
      console.error('[ROUTES] Create route error:', err);
      return res.status(500).json({ success: false, error: 'Failed to create route.' });
    }
  }
);

// ─────────────────────────────────────────
// PUT /api/routes/:id — Update route (admin only)
// ─────────────────────────────────────────
router.put(
  '/:id',
  verifyToken,
  requireAdmin,
  routeValidator,
  auditLog('UPDATE_ROUTE'),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { name, description, distance, color, isActive, stopsCount, busFee } = req.body;
      
      const updateData = {
        name,
        description,
        distance: distance ? parseFloat(distance) : undefined,
        busFee: busFee !== undefined ? parseFloat(busFee) : undefined,
        color,
        isActive,
        stopsCount,
        updatedBy: req.user.id,
      };

      // Clean undefined fields so we don't overwrite with nulls
      Object.keys(updateData).forEach(key => updateData[key] === undefined && delete updateData[key]);

      const route = await Route.findOneAndUpdate(
        { id: req.params.id },
        updateData,
        { new: true }
      );

      if (!route) {
        return res.status(404).json({ success: false, error: 'Route not found.' });
      }

      return res.status(200).json({ success: true, route });
    } catch (err) {
      console.error('[ROUTES] Update route error:', err);
      return res.status(500).json({ success: false, error: 'Failed to update route.' });
    }
  }
);

// ─────────────────────────────────────────
// DELETE /api/routes/:id — Delete route (admin only)
// ─────────────────────────────────────────
router.delete(
  '/:id',
  verifyToken,
  requireAdmin,
  auditLog('DELETE_ROUTE'),
  async (req, res) => {
    try {
      const route = await Route.findOneAndDelete({ id: req.params.id });
      if (!route) {
        return res.status(404).json({ success: false, error: 'Route not found.' });
      }

      return res.status(200).json({ success: true, message: 'Route deleted successfully.' });
    } catch (err) {
      console.error('[ROUTES] Delete route error:', err);
      return res.status(500).json({ success: false, error: 'Failed to delete route.' });
    }
  }
);

// ─────────────────────────────────────────
// GET /api/routes/:id/riders — Public co-riders list (sanitized for privacy)
// ─────────────────────────────────────────
router.get('/:id/riders', verifyToken, requireApproved, async (req, res) => {
  try {
    const { id } = req.params;
    
    // SECURITY: Ensure the user is admin or belongs to this route
    if (req.user.role !== 'admin' && req.user.enrolledRouteId !== id) {
      return res.status(403).json({ success: false, error: 'Access denied. You can only view riders on your assigned route.' });
    }

    const riders = await User.find({ enrolledRouteId: id })
      .select('name avatar role status') // only expose public profile info
      .lean();

    return res.status(200).json({ success: true, riders });
  } catch (err) {
    console.error('[ROUTES] Get route riders error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch riders.' });
  }
});

export default router;
