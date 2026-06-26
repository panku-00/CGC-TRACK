import mongoose from 'mongoose';

const paymentHistorySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  feeRecordId: { type: String, required: true }, // refers to FeeRecord.id (fee_xxx)
  amount: { type: Number, required: true, min: 0.01 },
  paymentMode: { type: String, required: true }, // Cash, Card, UPI, Net Banking
  transactionId: { type: String, default: null },
  remarks: { type: String, default: "" },
  paymentDate: { type: Date, default: Date.now },
  receivedBy: { type: String, required: true } // refers to Admin's User.id
}, { timestamps: true });

export const PaymentHistory = mongoose.model('PaymentHistory', paymentHistorySchema);
