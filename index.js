import 'dotenv/config';
import dns from 'dns';

// Fix Node.js DNS resolution issues on Windows for MongoDB Atlas SRV records
dns.setServers(['8.8.8.8', '1.1.1.1']);

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { Server as SocketIO } from 'socket.io';

import { initDB } from './db/db.js';
import { Route } from './db/models/Route.js';
import authRoutes from './routes/auth.routes.js';
import adminRoutes from './routes/admin.routes.js';
import routesRoutes from './routes/routes.routes.js';
import feeRoutes from './routes/fee.routes.js';
const app = express();
const PORT = process.env.PORT || 5000;

// ══════════════════════════════════════════════════
// SECURITY MIDDLEWARE STACK
// ══════════════════════════════════════════════════

// 1. Helmet — sets 14+ security-related HTTP headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // Allow frontend images
  contentSecurityPolicy: false, // Disable CSP here — frontend handles it
}));

// 2. CORS — strict whitelist, only allow frontend origin
const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:5173',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];
app.use(cors({
  origin: (origin, callback) => {
    // In dev, allow all origins (needed for mobile phone testing on LAN)
    if (!origin || process.env.NODE_ENV !== 'production' || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: Origin '${origin}' not allowed.`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// 3. HTTP request logger (dev: colorized, production: combined Apache format)
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// 4. Body parser — limit 10kb to prevent payload bomb DoS
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// 5. Rate limiters
// — Global: 1000 requests per 15 min (skipped in development)
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  skip: (req, res) => process.env.NODE_ENV !== 'production',
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests. Please slow down and try again.' },
});
app.use(globalLimiter);

// — Auth: 5 attempts/min (skipped in development)
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  skip: (req, res) => process.env.NODE_ENV !== 'production',
  skipSuccessfulRequests: true, // Don't count successful logins toward limit
  message: { success: false, error: 'Too many auth attempts. Please wait 1 minute before trying again.' },
});
app.use('/api/auth', authLimiter);

// ══════════════════════════════════════════════════
// API ROUTES
// ══════════════════════════════════════════════════
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/routes', routesRoutes);
app.use('/api/fees', feeRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'operational',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ══════════════════════════════════════════════════
// GLOBAL ERROR HANDLERS
// ══════════════════════════════════════════════════

// 404 — Unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Endpoint '${req.method} ${req.path}' not found.`,
  });
});

// 500 — Unhandled errors (never expose stack trace to client)
app.use((err, req, res, _next) => {
  console.error('[SERVER ERROR]', err.stack || err.message);
  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? 'An internal server error occurred.'
      : err.message,
  });
});

// ══════════════════════════════════════════════════
// SOCKET.IO — Real-time bus tracking
// ══════════════════════════════════════════════════
const httpServer = createServer(app);
const io = new SocketIO(httpServer, {
  cors: {
    origin: process.env.NODE_ENV === 'production' ? allowedOrigins : '*',
    methods: ['GET', 'POST'],
  },
});

// Expose io instance to express app so routes can access it
app.set('io', io);

// Handle socket client connections
io.on('connection', (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);

  socket.on('join-route', (routeId) => {
    socket.join(`route-${routeId}`);
    console.log(`[SOCKET] ${socket.id} joined route-${routeId}`);
  });

  // Handle live location updates from driver's mobile browser
  socket.on('bus:update', async (data) => {
    const { routeId, position } = data;
    if (routeId && position) {
      // Broadcast to all riders subscribed to this route
      io.to(`route-${routeId}`).emit('bus-update', {
        routeId,
        ...position,
        lastUpdate: Date.now()
      });

      // Optionally, mark route active in DB
      try {
        await Route.findOneAndUpdate(
          { id: routeId, isActive: false },
          { isActive: true, activeTrackers: 1 }
        );
      } catch (e) {
        console.error('[SOCKET] Error updating DB on bus:update', e);
      }
    }
  });

  socket.on('disconnect', () => {
    console.log(`[SOCKET] Client disconnected: ${socket.id}`);
  });
});

// ══════════════════════════════════════════════════
// START SERVER
// ══════════════════════════════════════════════════
async function start() {
  try {
    await initDB();
    httpServer.listen(PORT, () => {
      console.log('\n╔════════════════════════════════════════╗');
      console.log(`║  CGC Bus Tracker API  —  Port ${PORT}     ║`);
      console.log('╠════════════════════════════════════════╣');
      console.log(`║  Health:  http://localhost:${PORT}/api/health ║`);
      console.log('║  Mode:    ' + (process.env.NODE_ENV || 'development') + '                    ║');
      console.log('╚════════════════════════════════════════╝\n');
    });
  } catch (err) {
    console.error('[FATAL] Failed to start server:', err);
    process.exit(1);
  }
}

start();

export { io };
