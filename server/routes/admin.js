const express = require('express');
const School = require('../models/School');
const Student = require('../models/Student');
const Payment = require('../models/Payment');
const Complaint = require('../models/Complaint');
const { requireAuth, requireRole } = require('../middleware/auth');
const { BRANCHES, DEFAULT_BRANCH } = require('../config/business');
const { serializePayment, summarisePayments } = require('../utils/payments');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

const isSchoolType = (m) => (m.accountType || 'school') === 'school';

// GET /api/admin/overview — top-level numbers for the admin dashboard
router.get('/overview', async (req, res) => {
  try {
    const members = await School.find().select('accountType');
    const totalIndividuals = members.filter((m) => m.accountType === 'individual').length;
    const totalSchools = members.length - totalIndividuals;
    const totalStudents = await Student.countDocuments({ isActive: true });
    const totalComplaintsOpen = await Complaint.countDocuments({ status: 'open' });
    const revenueAgg = await Payment.aggregate([
      { $match: { status: 'successful' } },
      { $group: { _id: null, sum: { $sum: { $ifNull: ['$amountRemitted', '$amount'] } } } }
    ]);

    res.json({
      totalSchools,
      totalIndividuals,
      totalStudents,
      totalComplaintsOpen,
      totalRevenue: revenueAgg[0]?.sum || 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load overview.' });
  }
});

// GET /api/admin/schools — every school AND individual, with students, months paid, revenue + location
// Optional filters: ?type=school|individual&branch=<branch id>
router.get('/schools', async (req, res) => {
  try {
    const filter = {};
    if (req.query.type === 'individual') filter.accountType = 'individual';
    if (req.query.type === 'school') filter.accountType = { $ne: 'individual' };
    if (req.query.branch) filter.branch = req.query.branch;

    const schools = await School.find(filter).select('-password').sort({ createdAt: -1 });

    const enriched = await Promise.all(
      schools.map(async (school) => {
        const totalStudents = await Student.countDocuments({ school: school._id, isActive: true });
        const payments = await Payment.find({ school: school._id });
        const { monthsPaid, totalPaid, paidMonths } = summarisePayments(payments);
        return {
          ...school.toObject(),
          accountType: school.accountType || 'school',
          totalStudents,
          monthsPaid,
          lastPaidMonth: paidMonths[paidMonths.length - 1] || null,
          totalRevenue: totalPaid
        };
      })
    );

    res.json({ schools: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load schools.' });
  }
});

// GET /api/admin/branches — each branch with member counts, students, months paid and revenue
router.get('/branches', async (req, res) => {
  try {
    const members = await School.find().select('accountType branch');
    const students = await Student.find({ isActive: true }).select('school');
    const payments = (await Payment.find({ status: 'successful' }).populate('school', 'accountType branch')).map(serializePayment);

    const memberBranch = new Map(members.map((m) => [String(m._id), m.branch || DEFAULT_BRANCH]));

    const branches = BRANCHES.map((b) => {
      const inBranch = members.filter((m) => (m.branch || DEFAULT_BRANCH) === b.id);
      const branchPayments = payments.filter((p) => (p.branch || DEFAULT_BRANCH) === b.id);
      return {
        ...b,
        schools: inBranch.filter(isSchoolType).length,
        individuals: inBranch.filter((m) => !isSchoolType(m)).length,
        students: students.filter((s) => memberBranch.get(String(s.school)) === b.id).length,
        monthsPaid: branchPayments.reduce((n, p) => n + (p.monthsCount || 0), 0),
        revenue: branchPayments.reduce((n, p) => n + (p.amountRemitted || 0), 0)
      };
    });

    res.json({ branches });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load branches.' });
  }
});

// PATCH /api/admin/schools/:id/status — approve or suspend a school
router.patch('/schools/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'approved', 'suspended'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status.' });
    }
    const school = await School.findByIdAndUpdate(req.params.id, { status }, { new: true }).select('-password');
    if (!school) return res.status(404).json({ message: 'School not found.' });
    res.json({ message: `School marked as ${status}.`, school });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not update school status.' });
  }
});

// GET /api/admin/payments — every payment across every member
// Optional filters: ?type=school|individual&branch=<id>&status=successful|pending|failed
router.get('/payments', async (req, res) => {
  try {
    const raw = await Payment.find()
      .populate('school', 'schoolName email phone accountType branch')
      .sort({ createdAt: -1 });

    let payments = raw.map(serializePayment);
    if (req.query.type) payments = payments.filter((p) => p.accountType === req.query.type);
    if (req.query.branch) payments = payments.filter((p) => (p.branch || DEFAULT_BRANCH) === req.query.branch);
    if (req.query.status) payments = payments.filter((p) => p.status === req.query.status);

    res.json({ payments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load payments.' });
  }
});

// GET /api/admin/complaints — every complaint across every school
router.get('/complaints', async (req, res) => {
  try {
    const complaints = await Complaint.find().populate('school', 'schoolName email').sort({ createdAt: -1 });
    res.json({ complaints });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load complaints.' });
  }
});

// PATCH /api/admin/complaints/:id — reply to / update status of a complaint
router.patch('/complaints/:id', async (req, res) => {
  try {
    const { status, adminReply } = req.body;
    const complaint = await Complaint.findByIdAndUpdate(
      req.params.id,
      { status, adminReply },
      { new: true }
    ).populate('school', 'schoolName email');
    if (!complaint) return res.status(404).json({ message: 'Complaint not found.' });
    res.json({ message: 'Complaint updated.', complaint });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not update complaint.' });
  }
});

module.exports = router;
