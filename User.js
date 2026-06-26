import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true }, // custom ID (e.g. u_admin)
  name: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['rider', 'tracker', 'volunteer', 'admin'], default: 'rider' },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  enrolledRouteId: { type: String, default: null },
  rollNumber: { type: String, required: true, unique: true, lowercase: true, trim: true },
  academicSession: { type: String, default: "2026-2027" },
  avatar: { type: String },
  approvedAt: { type: Date, default: null },
  approvedBy: { type: String, default: null },
  rejectedAt: { type: Date, default: null },
  rejectedBy: { type: String, default: null }
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
