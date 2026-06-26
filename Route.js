import mongoose from 'mongoose';

const routeSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true }, // custom ID (e.g. r_1)
  name: { type: String, required: true },
  description: { type: String, required: true },
  color: { type: String, default: '#A6192E' },
  stopsCount: { type: Number, default: 4 },
  rating: { type: Number, default: 5.0 },
  reviewCount: { type: Number, default: 0 },
  distance: { type: Number, required: true },
  busFee: { type: Number, default: 5000 },
  isActive: { type: Boolean, default: false },
  activeTrackers: { type: Number, default: 0 },
  createdBy: { type: String, default: null },
  updatedBy: { type: String, default: null }
}, { timestamps: true });

export const Route = mongoose.model('Route', routeSchema);
