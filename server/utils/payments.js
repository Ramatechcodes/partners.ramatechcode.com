const { PRICING } = require('../config/business');

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function currentMonth() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// buildMonths('2026-10', 3) -> ['2026-10','2026-11','2026-12']
function buildMonths(start, count) {
  const [y, m] = start.split('-').map(Number);
  const out = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

function rateFor(accountType) {
  return accountType === 'individual' ? PRICING.individualMonthly : PRICING.schoolPerStudentMonthly;
}

// Adds months/monthsCount fallbacks for payments made before these fields existed,
// and fills accountType/branch from the populated member when the snapshot is missing.
function serializePayment(p) {
  const obj = typeof p.toObject === 'function' ? p.toObject() : { ...p };
  const member = obj.school && typeof obj.school === 'object' ? obj.school : null;

  if (!obj.months || !obj.months.length) obj.months = obj.monthFor ? [obj.monthFor] : [];
  if (!obj.monthsCount) obj.monthsCount = obj.months.length || null;

  obj.accountType = obj.accountType || member?.accountType || 'school';
  obj.branch = obj.branch || member?.branch || null;

  obj.amountRemitted =
    obj.amountRemitted != null ? obj.amountRemitted : obj.status === 'successful' ? obj.amount : null;
  return obj;
}

// Totals across a member's payments (successful only)
function summarisePayments(payments) {
  const ok = payments.map(serializePayment).filter((p) => p.status === 'successful');
  const monthSet = new Set();
  let monthsPaid = 0;
  let totalPaid = 0;
  ok.forEach((p) => {
    monthsPaid += p.monthsCount || 0;
    totalPaid += p.amountRemitted || 0;
    p.months.forEach((m) => monthSet.add(m));
  });
  return { monthsPaid, totalPaid, paidMonths: [...monthSet].sort() };
}

module.exports = { MONTH_RE, currentMonth, buildMonths, rateFor, serializePayment, summarisePayments };
