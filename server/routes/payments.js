const express = require('express');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const fetch = require('node-fetch');
const Payment = require('../models/Payment');
const School = require('../models/School');
const { requireAuth, requireRole } = require('../middleware/auth');
const { MONTH_RE, currentMonth, buildMonths, rateFor, serializePayment } = require('../utils/payments');

const router = express.Router();

// POST /api/payments/initiate — start a payment.
// Individuals pay ₦5,000 x months; schools pay ₦4,000 x students x months.
// The member may still change the amount (part payment / top-up) — we record the expected amount alongside it.
router.post('/initiate', requireAuth, requireRole('school'), async (req, res) => {
  try {
    const { amount, startMonth, monthFor, monthsCount, studentsCount, coversStudents, note } = req.body;

    const school = await School.findById(req.user.id);
    if (!school) return res.status(404).json({ message: 'Account not found.' });
    const accountType = school.accountType || 'school';

    // --- months ---
    const start = startMonth || monthFor || currentMonth();
    if (!MONTH_RE.test(start)) {
      return res.status(400).json({ message: 'Please choose a valid starting month.' });
    }
    const count = monthsCount === undefined || monthsCount === '' ? 1 : Number(monthsCount);
    if (!Number.isInteger(count) || count < 1 || count > 12) {
      return res.status(400).json({ message: 'Number of months must be between 1 and 12.' });
    }
    const months = buildMonths(start, count);

    // --- students (schools only) ---
    let students = null;
    if (accountType === 'school') {
      const raw = studentsCount !== undefined && studentsCount !== '' ? studentsCount : coversStudents;
      students = Number(raw);
      if (!Number.isInteger(students) || students < 1) {
        return res.status(400).json({ message: 'Please enter how many students this payment covers.' });
      }
    }

    const expectedAmount = rateFor(accountType) * count * (students || 1);
    const numericAmount = amount === undefined || amount === '' ? expectedAmount : Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      return res.status(400).json({ message: 'Please enter a valid amount greater than zero.' });
    }

    // Our own internal reference — this is what gets shown after success
    const reference = `RTC-${Date.now()}-${uuidv4().slice(0, 8).toUpperCase()}`;

    await Payment.create({
      school: school._id,
      accountType,
      branch: school.branch,
      reference,
      amount: numericAmount,
      expectedAmount,
      months,
      monthsCount: count,
      monthFor: months[0],
      coversStudents: students,
      note: note || '',
      status: 'pending'
    });

    // The frontend uses FLW inline checkout with this reference + the public key.
    res.status(201).json({
      message: 'Payment initialized.',
      reference,
      amount: numericAmount,
      expectedAmount,
      months,
      publicKey: process.env.FLW_PUBLIC_KEY,
      customer: {
        email: school.email,
        phone_number: school.phone,
        name: school.contactName
      },
      customizations: {
        title: 'Ramatechcode Lab & Tech',
        description: `${count} month${count > 1 ? 's' : ''} programme payment — ${school.schoolName}`,
        logo: ''
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not initialize payment.' });
  }
});

// POST /api/payments/verify — called by the frontend right after Flutterwave returns success
// This re-checks the transaction with Flutterwave's servers before trusting it (never trust the client alone).
router.post('/verify', requireAuth, requireRole('school'), async (req, res) => {
  try {
    const { transaction_id, reference } = req.body;
    if (!transaction_id || !reference) {
      return res.status(400).json({ message: 'Missing transaction details.' });
    }

    const payment = await Payment.findOne({ reference, school: req.user.id });
    if (!payment) return res.status(404).json({ message: 'Payment record not found.' });

    const flwRes = await fetch(
      `https://api.flutterwave.com/v3/transactions/${transaction_id}/verify`,
      { headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` } }
    );
    const flwData = await flwRes.json();

    const isValid =
      flwData?.status === 'success' &&
      flwData?.data?.status === 'successful' &&
      flwData?.data?.tx_ref === reference &&
      Number(flwData?.data?.amount) >= payment.amount &&
      flwData?.data?.currency === 'NGN';

    if (!isValid) {
      payment.status = 'failed';
      await payment.save();
      return res.status(400).json({ message: 'Payment could not be verified.', payment });
    }

    payment.status = 'successful';
    payment.flwTransactionId = String(transaction_id);
    payment.amountRemitted = Number(flwData.data.amount);
    payment.paymentMethod = flwData.data.payment_type || null;
    payment.paidAt = new Date();
    await payment.save();

    res.json({ message: 'Payment verified successfully.', payment: serializePayment(payment) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not verify payment.' });
  }
});

// POST /api/payments/webhook — Flutterwave server-to-server notification (backup to /verify)
// Configure this URL + a secret hash in your Flutterwave dashboard settings.
router.post('/webhook', express.json({ type: '*/*' }), async (req, res) => {
  try {
    const signature = req.headers['verif-hash'];
    if (!signature || signature !== process.env.FLW_SECRET_HASH) {
      return res.status(401).end();
    }

    const event = req.body;
    const txRef = event?.data?.tx_ref;
    if (event?.data?.status === 'successful' && txRef) {
      const payment = await Payment.findOne({ reference: txRef });
      if (payment && payment.status !== 'successful') {
        payment.status = 'successful';
        payment.flwTransactionId = String(event.data.id);
        payment.amountRemitted = Number(event.data.amount) || payment.amount;
        payment.paymentMethod = event.data.payment_type || null;
        payment.paidAt = new Date();
        await payment.save();
      }
    }
    res.status(200).end();
  } catch (err) {
    console.error(err);
    res.status(500).end();
  }
});

// GET /api/payments — a school's own payment history (with references)
router.get('/', requireAuth, requireRole('school'), async (req, res) => {
  try {
    const payments = await Payment.find({ school: req.user.id }).sort({ createdAt: -1 });
    res.json({ payments: payments.map(serializePayment) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load payment history.' });
  }
});

module.exports = router;
