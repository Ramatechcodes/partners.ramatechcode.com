const mongoose = require('mongoose');
const { PRICING, BRANCH_IDS, DEFAULT_BRANCH } = require('../config/business');

// One account model for both partner schools and individual learners.
// For an individual, `schoolName` and `contactName` hold their full name so every
// existing list/popup/table keeps working without special cases.
const schoolSchema = new mongoose.Schema(
  {
    accountType: { type: String, enum: ['school', 'individual'], default: 'school' },

    schoolName: { type: String, required: true, trim: true }, // school name, or the individual's full name
    contactName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    password: { type: String, required: true },
    address: { type: String, required: true },
    schoolType: {
      type: String,
      enum: ['Primary', 'Secondary', 'Primary & Secondary'],
      default: 'Primary & Secondary'
    },

    // Which Ramatechcode branch this member belongs to
    branch: { type: String, enum: BRANCH_IDS, default: DEFAULT_BRANCH },

    // Registration details — only filled for accountType === 'individual'
    individual: {
      gender: { type: String, enum: ['Male', 'Female', ''], default: '' },
      dateOfBirth: { type: Date, default: null },
      occupation: { type: String, trim: true, default: '' },
      educationLevel: { type: String, trim: true, default: '' },
      interestedCourse: { type: String, trim: true, default: '' },
      emergencyContactName: { type: String, trim: true, default: '' },
      emergencyContactPhone: { type: String, trim: true, default: '' }
    },

    // Shared once via the browser Geolocation API on the dashboard
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      sharedAt: { type: Date, default: null },
      accuracy: { type: Number, default: null }
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'suspended'],
      default: 'pending'
    },
    // Reference only — live fee calculations use config/business.js
    monthlyFeePerStudent: { type: Number, default: PRICING.schoolPerStudentMonthly },
    createdAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

module.exports = mongoose.model('School', schoolSchema);
