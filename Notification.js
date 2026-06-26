import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  routeId: { type: String, default: null },
  userId: { type: String, default: null },
  read: { type: Boolean, default: false },
  type: { type: String, default: 'info' },
  createdAt: { type: Date, default: Date.now }
});

export const Notification = mongoose.model('Notification', notificationSchema);
