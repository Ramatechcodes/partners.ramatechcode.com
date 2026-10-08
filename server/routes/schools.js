const express = require('express');
const School = require('../models/School');
const Student = require('../models/Student');
const Payment = require('../models/Payment');
const { requireAuth, requireRole } = require('../middleware/auth');
const { PRICING, BRANCHES, BRANCH_IDS } = require('../config/business');
const { summarisePayments } = require('../utils/payments');

const router = express.Router();

// GET /api/schools/me — the logged-in member's own profile + quick stats
router.get('/me', requireAuth, requireRole('school'), async (req, res) => {
  try {
    const school = await School.findById(req.user.id).select('-password');
    if (!school) return res.status(404).json({ message: 'Account not found.' });

    const totalStudents = await Student.countDocuments({ school: school._id, isActive: true });
    const payments = await Payment.find({ school: school._id });
    const { monthsPaid, totalPaid, paidMonths } = summarisePayments(payments);

    res.json({
      school,
      stats: {
        totalStudents,
        totalRevenue: totalPaid,
        monthsPaid,
        paidMonths
      },
      pricing: PRICING,
      branches: BRANCHES
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load profile.' });
  }
});

// PATCH /api/schools/location — share exact location (browser Geolocation API)
router.patch('/location', requireAuth, requireRole('school'), async (req, res) => {
  try {
    const { lat, lng, accuracy } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ message: 'Valid latitude and longitude are required.' });
    }

    const school = await School.findByIdAndUpdate(
      req.user.id,
      { location: { lat, lng, accuracy: accuracy || null, sharedAt: new Date() } },
      { new: true }
    ).select('-password');

    res.json({ message: 'Location shared successfully.', school });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not save location.' });
  }
});

// PATCH /api/schools/me — edit own profile (school details or individual registration details)
router.patch('/me', requireAuth, requireRole('school'), async (req, res) => {
  try {
    const current = await School.findById(req.user.id);
    if (!current) return res.status(404).json({ message: 'Account not found.' });

    const b = req.body;
    const update = {};
    if (b.phone) update.phone = b.phone;
    if (b.address) update.address = b.address;
    if (b.branch) {
      if (!BRANCH_IDS.includes(b.branch)) return res.status(400).json({ message: 'Please choose a valid branch.' });
      update.branch = b.branch;
    }

    if (current.accountType === 'individual') {
      if (b.fullName) {
        update.schoolName = b.fullName.trim();
        update.contactName = b.fullName.trim();
      }
      const fields = ['gender', 'occupation', 'educationLevel', 'interestedCourse', 'emergencyContactName', 'emergencyContactPhone'];
      fields.forEach((f) => {
        if (b[f] !== undefined) update[`individual.${f}`] = b[f];
      });
      if (b.dateOfBirth) {
        const dob = new Date(b.dateOfBirth);
        if (Number.isNaN(dob.getTime()) || dob > new Date()) {
          return res.status(400).json({ message: 'Please enter a valid date of birth.' });
        }
        update['individual.dateOfBirth'] = dob;
      }
    } else {
      if (b.schoolName) update.schoolName = b.schoolName;
      if (b.contactName) update.contactName = b.contactName;
      if (b.schoolType) update.schoolType = b.schoolType;
    }

    const school = await School.findByIdAndUpdate(req.user.id, { $set: update }, { new: true, runValidators: true }).select('-password');
    res.json({ message: 'Profile updated.', school });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not update profile.' });
  }
});

module.exports = router;
