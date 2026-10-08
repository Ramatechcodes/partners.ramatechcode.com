const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const School = require('../models/School');
const Admin = require('../models/Admin');
const { BRANCH_IDS } = require('../config/business');

const router = express.Router();

function memberPayload(school) {
  return {
    id: school._id,
    schoolName: school.schoolName,
    email: school.email,
    status: school.status,
    accountType: school.accountType || 'school',
    branch: school.branch
  };
}

function signToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
}

// POST /api/auth/register — a partner school OR an individual learner signs up
router.post('/register', async (req, res) => {
  try {
    const accountType = req.body.accountType === 'individual' ? 'individual' : 'school';
    const { email, phone, password, address } = req.body;
    const branch = req.body.branch;

    if (!email || !phone || !password || !address || !branch) {
      return res.status(400).json({ message: 'Please fill in every required field.' });
    }
    if (!BRANCH_IDS.includes(branch)) {
      return res.status(400).json({ message: 'Please choose a valid branch.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const existing = await School.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'An account is already registered with this email.' });
    }

    const doc = {
      accountType,
      email: email.toLowerCase(),
      phone,
      password: await bcrypt.hash(password, 10),
      address,
      branch
    };

    if (accountType === 'individual') {
      const {
        fullName, gender, dateOfBirth, occupation, educationLevel,
        interestedCourse, emergencyContactName, emergencyContactPhone
      } = req.body;

      if (!fullName || !gender || !dateOfBirth || !interestedCourse || !emergencyContactName || !emergencyContactPhone) {
        return res.status(400).json({ message: 'Please fill in every required field.' });
      }
      if (!['Male', 'Female'].includes(gender)) {
        return res.status(400).json({ message: 'Please select a gender.' });
      }
      const dob = new Date(dateOfBirth);
      if (Number.isNaN(dob.getTime()) || dob > new Date()) {
        return res.status(400).json({ message: 'Please enter a valid date of birth.' });
      }

      doc.schoolName = fullName.trim();   // display name used everywhere
      doc.contactName = fullName.trim();
      doc.individual = {
        gender,
        dateOfBirth: dob,
        occupation: occupation || '',
        educationLevel: educationLevel || '',
        interestedCourse,
        emergencyContactName,
        emergencyContactPhone
      };
    } else {
      const { schoolName, contactName, schoolType } = req.body;
      if (!schoolName || !contactName) {
        return res.status(400).json({ message: 'Please fill in every required field.' });
      }
      doc.schoolName = schoolName;
      doc.contactName = contactName;
      if (schoolType) doc.schoolType = schoolType;
    }

    const school = await School.create(doc);
    const token = signToken(school._id, 'school');

    res.status(201).json({
      message: accountType === 'individual'
        ? 'Registration submitted. Your dashboard is ready.'
        : 'Registration submitted. Your school portal is ready.',
      token,
      school: memberPayload(school)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong while registering.' });
  }
});

// POST /api/auth/login — school login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const school = await School.findOne({ email: (email || '').toLowerCase() });

    if (!school || !(await bcrypt.compare(password, school.password))) {
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }

    const token = signToken(school._id, 'school');
    res.json({ token, school: memberPayload(school) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong while logging in.' });
  }
});

// POST /api/auth/admin-login
router.post('/admin-login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email: (email || '').toLowerCase() });

    if (!admin || !(await bcrypt.compare(password, admin.password))) {
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }

    const token = signToken(admin._id, 'admin');
    res.json({ token, admin: { id: admin._id, name: admin.name, email: admin.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong while logging in.' });
  }
});

module.exports = router;
