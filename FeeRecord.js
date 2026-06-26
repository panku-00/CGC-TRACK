import mongoose from 'mongoose';

const feeRecordSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, required: true }, // refers to User.id (u_xxx)
  routeId: { type: String, required: true }, // refers to Route.id (r_xxx)
  totalFee: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, default: 0, min: 0 },
  pendingAmount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['Paid', 'Partially Paid', 'Pending'], default: 'Pending' },
  dueDate: { type: Date, required: true },
  lastPaymentDate: { type: Date, default: null }
}, { timestamps: true });

// Pre-save validation: prevent negative values, ensure pendingAmount = totalFee - paidAmount, and update status
feeRecordSchema.pre('save', function() {
  if (this.paidAmount < 0) this.paidAmount = 0;
  if (this.totalFee < 0) this.totalFee = 0;
  
  if (this.paidAmount > this.totalFee) {
    this.paidAmount = this.totalFee;
  }
  
  this.pendingAmount = this.totalFee - this.paidAmount;
  
  if (this.pendingAmount === 0) {
    this.status = 'Paid';
  } else if (this.paidAmount > 0 && this.pendingAmount > 0) {
    this.status = 'Partially Paid';
  } else {
    this.status = 'Pending';
  }
});

export const FeeRecord = mongoose.model('FeeRecord', feeRecordSchema);
