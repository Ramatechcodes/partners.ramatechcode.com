// Single source of truth for fees and branches on the server.
// (The frontend copy lives in public/js/site-data.js — keep the two in sync.)

const PRICING = {
  individualMonthly: 5000,          // ₦ per month, individual learner
  schoolPerStudentMonthly: 4000     // ₦ per student, per month, partner school
};

const BRANCHES = [
  { id: 'head-office',   name: 'Head Office',        address: 'Meiran, Abule Egba, Lagos State', isHeadOffice: true },
  { id: 'ijoko-sango',   name: 'Ijoko Road Branch',  address: 'Ijoko Road, Sango Ota' },
  { id: 'lusada-igbesa', name: 'Lusada Branch',      address: 'Back of Petrocam, Lusada, Igbesa' }
];

const BRANCH_IDS = BRANCHES.map((b) => b.id);
const DEFAULT_BRANCH = 'head-office';

module.exports = { PRICING, BRANCHES, BRANCH_IDS, DEFAULT_BRANCH };
