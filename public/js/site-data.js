// Shared business data for the frontend.
// (Server copy lives in server/config/business.js — keep the two in sync.)

const PRICING = {
  individualMonthly: 5000,        // ₦ per month, individual learner
  schoolPerStudentMonthly: 4000   // ₦ per student, per month, partner school
};

const BRANCHES = [
  { id: 'head-office',   name: 'Head Office',       address: 'Meiran, Abule Egba, Lagos State', isHeadOffice: true },
  { id: 'ijoko-sango',   name: 'Ijoko Road Branch', address: 'Ijoko Road, Sango Ota' },
  { id: 'lusada-igbesa', name: 'Lusada Branch',     address: 'Back of Petrocam, Lusada, Igbesa' }
];

function getBranch(id) {
  return BRANCHES.find(b => b.id === id) || null;
}
function branchName(id) {
  const b = getBranch(id);
  return b ? b.name : '—';
}
function branchLabel(id) {
  const b = getBranch(id);
  return b ? `${b.name} — ${b.address}` : '—';
}

// Fills a <select> with every branch. Pass includeAll to add an "All branches" option on top.
function fillBranchSelect(select, { selected = '', includeAll = false, placeholder = '' } = {}) {
  if (!select) return;
  const opts = [];
  if (includeAll) opts.push('<option value="">All branches</option>');
  if (placeholder) opts.push(`<option value="" disabled ${selected ? '' : 'selected'}>${placeholder}</option>`);
  BRANCHES.forEach(b => {
    opts.push(`<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${b.name} — ${b.address}</option>`);
  });
  select.innerHTML = opts.join('');
}

// "2026-08" -> "Aug 2026"
function formatMonth(m) {
  if (!m || !/^\d{4}-\d{2}$/.test(m)) return m || '—';
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleString('en-NG', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// ["2026-10","2026-11","2026-12"] -> "Oct 2026 – Dec 2026"
function formatMonthRange(months) {
  if (!months || !months.length) return '—';
  if (months.length === 1) return formatMonth(months[0]);
  return `${formatMonth(months[0])} – ${formatMonth(months[months.length - 1])}`;
}

// Cell content for "how many months + which months"
function monthsCell(p) {
  if (!p.monthsCount && !(p.months && p.months.length)) return '—';
  const n = p.monthsCount || p.months.length;
  return `<strong>${n} month${n > 1 ? 's' : ''}</strong><br><span class="cell-sub">${formatMonthRange(p.months)}</span>`;
}

function accountTypeLabel(type) {
  return type === 'individual' ? 'Individual' : 'School';
}

function currentMonthValue() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
