import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../db/models/User.js';
import { Route } from '../db/models/Route.js';
import { verifyToken } from '../middleware/auth.middleware.js';
import {
  registerValidator,
  loginValidator,
  handleValidationErrors,
} from '../validators/auth.validator.js';

const router = Router();

// ─────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────
router.post(
  '/register',
  registerValidator,
  handleValidationErrors,
  async (req, res) => {
    try {
      const { name, password, role, enrolledRouteId, rollNumber, academicSession } = req.body;

      // SECURITY: Case-insensitive roll number uniqueness check
      const existingUser = await User.findOne({ rollNumber: rollNumber.toLowerCase().trim() });
      if (existingUser) {
        return res.status(409).json({
          success: false,
          error: 'An account with this Roll Number / ID already exists. Please log in.',
        });
      }

      // Validate enrolled route exists
      if (enrolledRouteId) {
        const routeExists = await Route.findOne({ id: enrolledRouteId });
        if (!routeExists) {
          return res.status(400).json({
            success: false,
            error: 'Selected route does not exist.',
          });
        }
      }

      // SECURITY: Hash password with bcrypt (12 rounds)
      const hashedPassword = await bcrypt.hash(password, 12);

      const newUser = await User.create({
        id: 'u_' + uuidv4().replace(/-/g, '').substring(0, 12),
        name: name.trim(),
        password: hashedPassword,
        role: role === 'tracker' ? 'tracker' : 'rider',
        status: 'pending', // ← MUST be approved by admin before login
        enrolledRouteId: enrolledRouteId || null,
        rollNumber: rollNumber.toLowerCase().trim(),
        academicSession: academicSession ? academicSession.trim() : '2026-2027',
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name.trim())}&background=A6192E&color=fff`,
        approvedAt: null,
        rejectedAt: null,
      });

      return res.status(201).json({
        success: true,
        message: 'Registration successful! Your account is pending admin approval. You will be notified once approved.',
        user: { id: newUser.id, name: newUser.name, rollNumber: newUser.rollNumber, status: 'pending' },
      });
    } catch (err) {
      console.error('[AUTH] Register error:', err);
      return res.status(500).json({
        success: false,
        error: 'Registration failed. Please try again later.',
      });
    }
  }
);

// ─────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────
router.post(
  '/login',
  loginValidator,
  handleValidationErrors,
  async (req, res) => {
    try {
      const { rollNumber, password } = req.body;

      // SECURITY: Case-insensitive lookup
      const user = await User.findOne({ rollNumber: rollNumber.toLowerCase().trim() });

      // SECURITY: Use same timing for both wrong rollNumber and wrong password
      const dummyHash = '$2b$12$dummyhashfordummycomparethatnevermatchesXXXXX';
      const passwordToCompare = user ? user.password : dummyHash;
      const passwordMatch = await bcrypt.compare(password, passwordToCompare);

      if (!user || !passwordMatch) {
        return res.status(401).json({
          success: false,
          error: 'Invalid Roll Number/ID or password.',
        });
      }

      // Check account status
      if (user.status === 'pending') {
        return res.status(403).json({
          success: false,
          error: 'Your account is pending admin approval. Please wait for confirmation.',
          status: 'pending',
        });
      }

      if (user.status === 'rejected') {
        return res.status(403).json({
          success: false,
          error: 'Your account registration has been rejected. Contact administration.',
          status: 'rejected',
        });
      }

      // Issue JWT
      const token = jwt.sign(
        { id: user.id, rollNumber: user.rollNumber, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      // SECURITY: Never return password hash
      const { password: _pw, ...safeUser } = user.toObject();

      return res.status(200).json({
        success: true,
        token,
        user: safeUser,
      });
    } catch (err) {
      console.error('[AUTH] Login error:', err);
      return res.status(500).json({
        success: false,
        error: 'Login failed. Please try again later.',
      });
    }
  }
);

// ─────────────────────────────────────────
// GET /api/auth/me — Get current user from token
// ─────────────────────────────────────────
router.get('/me', verifyToken, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
});

export default router;
