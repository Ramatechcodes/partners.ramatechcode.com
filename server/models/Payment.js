const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    // Snapshot of who/where at the time of payment (so history stays accurate)
    accountType: { type: String, enum: ['school', 'individual'], default: 'school' },
    branch: { type: String, default: null },

    // Internal reference we generate and send to Flutterwave as tx_ref
    reference: { type: String, required: true, unique: true },
    // Flutterwave's own transaction id, filled in after verification
    flwTransactionId: { type: String, default: null },

    amount: { type: Number, required: true },        // amount the member chose to pay
    expectedAmount: { type: Number, default: null }, // rate x students x months at the time
    amountRemitted: { type: Number, default: null }, // amount Flutterwave confirmed received
    paymentMethod: { type: String, default: null },  // card / banktransfer / ussd ...
    currency: { type: String, default: 'NGN' },

    // What this payment covers
    months: { type: [String], default: [] },         // e.g. ["2026-10","2026-11"]
    monthsCount: { type: Number, default: null },
    coversStudents: { type: Number, default: null }, // schools only
    monthFor: { type: String, default: null },       // legacy single-month field (= first month)

    note: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'successful', 'failed'],
      default: 'pending'
    },
    paidAt: { type: Date, default: null }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
