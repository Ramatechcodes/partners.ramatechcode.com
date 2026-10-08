const token = localStorage.getItem('rtc_admin_token');
if (!token) window.location.href = 'admin-login.html';

const admin = JSON.parse(localStorage.getItem('rtc_admin') || '{}');
document.getElementById('adminName').textContent = admin.name || admin.email || 'Admin';

// ---------- Nav ----------
const views = document.querySelectorAll('[data-panel]');
const navButtons = document.querySelectorAll('.side-nav button');
const viewTitle = document.getElementById('viewTitle');

function showView(name) {
  views.forEach(v => v.hidden = v.dataset.panel !== name);
  navButtons.forEach(b => b.classList.toggle('active', b.dataset.view === name));
  const titles = { overview: 'Overview', schools: 'Members & map', branches: 'Branches', payments: 'All payments', complaints: 'Complaints' };
  viewTitle.textContent = titles[name] || 'Admin';
  if (name === 'schools') loadSchools();
  if (name === 'branches') loadBranches();
  if (name === 'payments') loadPayments();
  if (name === 'complaints') loadComplaints();
  if (name === 'overview') setTimeout(() => map && map.invalidateSize(), 50);
}
navButtons.forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.view)));

document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('rtc_admin_token');
  localStorage.removeItem('rtc_admin');
  window.location.href = 'admin-login.html';
});

// ---------- Map ----------
let map, markersLayer;
function initMap() {
  map = L.map('schoolsMap').setView([9.082, 8.6753], 6); // centered on Nigeria
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);
  markersLayer = L.layerGroup().addTo(map);
}

function plotSchools(schools) {
  if (!map) return;
  markersLayer.clearLayers();
  const located = schools.filter(s => s.location && s.location.lat && s.location.lng);
  located.forEach(s => {
    const marker = L.marker([s.location.lat, s.location.lng]).addTo(markersLayer);
    marker.bindPopup(`
      <strong>${escapeHtml(s.schoolName)}</strong> (${accountTypeLabel(s.accountType)})<br>
      ${escapeHtml(s.address)}<br>
      Branch: ${escapeHtml(branchName(s.branch))}<br>
      ${s.accountType === 'individual' ? '' : `Students: ${s.totalStudents} · `}Months paid: ${s.monthsPaid} · Revenue: ${formatNaira(s.totalRevenue)}<br>
      <a href="https://www.google.com/maps?q=${s.location.lat},${s.location.lng}" target="_blank" rel="noopener">Open in Google Maps →</a>
    `);
  });
  if (located.length) {
    map.fitBounds(located.map(s => [s.location.lat, s.location.lng]), { padding: [30, 30], maxZoom: 12 });
  }
}

// ---------- Overview ----------
async function loadOverview() {
  try {
    const data = await apiRequest('/admin/overview', { token });
    document.getElementById('statSchools').textContent = data.totalSchools;
    document.getElementById('statIndividuals').textContent = data.totalIndividuals;
    document.getElementById('statStudents').textContent = data.totalStudents;
    document.getElementById('statRevenue').textContent = formatNaira(data.totalRevenue);
    document.getElementById('statComplaints').textContent = data.totalComplaintsOpen;

    const schoolsData = await apiRequest('/admin/schools', { token });
    allSchools = schoolsData.schools;
    plotSchools(allSchools);
  } catch (err) {
    console.error(err);
  }
}

// ---------- Schools & individuals ----------
let allSchools = [];
const schoolsTypeFilter = document.getElementById('schoolsTypeFilter');
const schoolsBranchFilter = document.getElementById('schoolsBranchFilter');
fillBranchSelect(schoolsBranchFilter, { includeAll: true });
fillBranchSelect(document.getElementById('payBranchFilter'), { includeAll: true });

function renderSchoolRows(schools, container) {
  if (!schools.length) {
    container.innerHTML = `<div class="empty-state"><h3>No members found</h3></div>`;
    return;
  }
  container.innerHTML = `
    <div class="table-scroll">
    <table style="min-width:900px;">
      <thead><tr><th>Member</th><th>Contact</th><th>Branch</th><th>Students</th><th>Months paid</th><th>Revenue</th><th>Location</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${schools.map(s => `
          <tr>
            <td>${escapeHtml(s.schoolName)} <span class="badge badge-${s.accountType}">${accountTypeLabel(s.accountType)}</span><br><span class="cell-sub">${escapeHtml(s.email)}</span></td>
            <td>${escapeHtml(s.contactName)}<br><span class="cell-sub">${escapeHtml(s.phone)}</span></td>
            <td>${escapeHtml(branchName(s.branch))}</td>
            <td>${s.accountType === 'individual' ? '—' : s.totalStudents}</td>
            <td>${s.monthsPaid}${s.lastPaidMonth ? `<br><span class="cell-sub">to ${formatMonth(s.lastPaidMonth)}</span>` : ''}</td>
            <td>${formatNaira(s.totalRevenue)}</td>
            <td>${s.location?.lat ? `<a href="https://www.google.com/maps?q=${s.location.lat},${s.location.lng}" target="_blank" rel="noopener">View →</a>` : '—'}</td>
            <td><span class="badge badge-${s.status}">${s.status}</span></td>
            <td class="actions">
              <button class="icon-btn" onclick="openDetails('${s._id}')">Details</button>
              ${s.status !== 'approved' ? `<button class="icon-btn" onclick="setSchoolStatus('${s._id}','approved')">Approve</button>` : ''}
              ${s.status !== 'suspended' ? `<button class="icon-btn danger" onclick="setSchoolStatus('${s._id}','suspended')">Suspend</button>` : `<button class="icon-btn" onclick="setSchoolStatus('${s._id}','approved')">Reinstate</button>`}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    </div>`;
}

async function loadSchools() {
  const wrap = document.getElementById('schoolsTableWrap');
  wrap.innerHTML = '<div class="empty-state">Loading members...</div>';
  try {
    const qs = new URLSearchParams();
    if (schoolsTypeFilter.value) qs.set('type', schoolsTypeFilter.value);
    if (schoolsBranchFilter.value) qs.set('branch', schoolsBranchFilter.value);
    const data = await apiRequest(`/admin/schools${qs.toString() ? '?' + qs : ''}`, { token });
    allSchools = data.schools;
    renderSchoolRows(allSchools, wrap);
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}
schoolsTypeFilter.addEventListener('change', loadSchools);
schoolsBranchFilter.addEventListener('change', loadSchools);

// Registration details popup (full individual registration, or school details)
function openDetails(id) {
  const s = allSchools.find(x => x._id === id);
  if (!s) return;
  const ind = s.individual || {};
  const rows = [
    ['Account type', accountTypeLabel(s.accountType)],
    [s.accountType === 'individual' ? 'Full name' : 'School name', s.schoolName],
    ...(s.accountType === 'individual' ? [
      ['Gender', ind.gender || '—'],
      ['Date of birth', ind.dateOfBirth ? new Date(ind.dateOfBirth).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'],
      ['Occupation', ind.occupation || '—'],
      ['Education level', ind.educationLevel || '—'],
      ['Course of interest', ind.interestedCourse || '—'],
      ['Emergency contact', `${ind.emergencyContactName || '—'}${ind.emergencyContactPhone ? ' · ' + ind.emergencyContactPhone : ''}`]
    ] : [
      ['School type', s.schoolType || '—'],
      ['Contact person', s.contactName],
      ['Active students', s.totalStudents]
    ]),
    ['Phone', s.phone],
    ['Email', s.email],
    ['Address', s.address],
    ['Branch', branchLabel(s.branch)],
    ['Months paid', `${s.monthsPaid}${s.lastPaidMonth ? ' (up to ' + formatMonth(s.lastPaidMonth) + ')' : ''}`],
    ['Total remitted', formatNaira(s.totalRevenue)],
    ['Status', s.status],
    ['Registered', formatDate(s.createdAt)]
  ];
  document.getElementById('detailsTitle').textContent = s.schoolName;
  document.getElementById('detailsList').innerHTML = rows
    .map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('');
  document.getElementById('detailsModalBackdrop').classList.add('show');
}
document.getElementById('closeDetails').addEventListener('click', () =>
  document.getElementById('detailsModalBackdrop').classList.remove('show'));

// ---------- Branches ----------
async function loadBranches() {
  const wrap = document.getElementById('branchesWrap');
  wrap.innerHTML = '<div class="empty-state">Loading branches...</div>';
  try {
    const data = await apiRequest('/admin/branches', { token });
    wrap.innerHTML = data.branches.map(b => `
      <div class="branch-card">
        <h3>${escapeHtml(b.name)} ${b.isHeadOffice ? '<span class="badge badge-type">Head office</span>' : ''}</h3>
        <div class="addr">${escapeHtml(b.address)}</div>
        <dl>
          <dt>Schools</dt><dd>${b.schools}</dd>
          <dt>Individuals</dt><dd>${b.individuals}</dd>
          <dt>School students</dt><dd>${b.students}</dd>
          <dt>Months paid</dt><dd>${b.monthsPaid}</dd>
          <dt>Revenue</dt><dd>${formatNaira(b.revenue)}</dd>
        </dl>
      </div>
    `).join('');
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}

async function setSchoolStatus(id, status) {
  try {
    await apiRequest(`/admin/schools/${id}/status`, { method: 'PATCH', token, body: { status } });
    loadSchools();
    loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

// ---------- Payments ----------
const payTypeFilter = document.getElementById('payTypeFilter');
const payBranchFilter = document.getElementById('payBranchFilter');
const payStatusFilter = document.getElementById('payStatusFilter');

async function loadPayments() {
  const wrap = document.getElementById('paymentsTableWrap');
  const summary = document.getElementById('paymentsSummary');
  wrap.innerHTML = '<div class="empty-state">Loading payments...</div>';
  summary.innerHTML = '';
  try {
    const qs = new URLSearchParams();
    if (payTypeFilter.value) qs.set('type', payTypeFilter.value);
    if (payBranchFilter.value) qs.set('branch', payBranchFilter.value);
    if (payStatusFilter.value) qs.set('status', payStatusFilter.value);
    const data = await apiRequest(`/admin/payments${qs.toString() ? '?' + qs : ''}`, { token });

    if (!data.payments.length) {
      wrap.innerHTML = `<div class="empty-state"><h3>No payments found</h3></div>`;
      return;
    }

    const ok = data.payments.filter(p => p.status === 'successful');
    const remitted = ok.reduce((n, p) => n + (p.amountRemitted || 0), 0);
    const months = ok.reduce((n, p) => n + (p.monthsCount || 0), 0);
    summary.innerHTML = `Showing <strong>${data.payments.length}</strong> payment${data.payments.length > 1 ? 's' : ''} · <strong>${formatNaira(remitted)}</strong> remitted · <strong>${months}</strong> month${months === 1 ? '' : 's'} paid`;

    wrap.innerHTML = `
      <div class="table-scroll">
      <table style="min-width:980px;">
        <thead><tr><th>Member</th><th>Branch</th><th>Reference</th><th>Remittance</th><th>Months paid</th><th>Students</th><th>Status</th><th>Date</th></tr></thead>
        <tbody>
          ${data.payments.map(p => {
            const received = p.status === 'successful';
            const part = received && p.expectedAmount && p.amountRemitted < p.expectedAmount;
            return `
            <tr>
              <td>${escapeHtml(p.school?.schoolName || 'Unknown')}<br><span class="badge badge-${p.accountType}">${accountTypeLabel(p.accountType)}</span></td>
              <td>${escapeHtml(branchName(p.branch))}</td>
              <td><span class="mono-sm">${escapeHtml(p.reference)}</span>${p.flwTransactionId ? `<span class="txn-id">Txn ${escapeHtml(p.flwTransactionId)}</span>` : ''}</td>
              <td>${received
                ? `<strong>${formatNaira(p.amountRemitted ?? p.amount)}</strong>${part ? '<span class="badge badge-part">Part payment</span>' : ''}${p.paymentMethod ? `<br><span class="cell-sub">${escapeHtml(p.paymentMethod)}</span>` : ''}`
                : `<span class="cell-sub">${formatNaira(p.amount)}<br>not received</span>`}</td>
              <td>${monthsCell(p)}</td>
              <td>${p.accountType === 'individual' ? '—' : (p.coversStudents ?? '—')}</td>
              <td><span class="badge badge-${p.status}">${p.status}</span></td>
              <td>${formatDate(p.paidAt || p.createdAt)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      </div>`;
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}
[payTypeFilter, payBranchFilter, payStatusFilter].forEach(el => el.addEventListener('change', loadPayments));

// ---------- Complaints ----------
let allComplaints = [];
async function loadComplaints() {
  const wrap = document.getElementById('complaintsTableWrap');
  wrap.innerHTML = '<div class="empty-state">Loading complaints...</div>';
  try {
    const data = await apiRequest('/admin/complaints', { token });
    allComplaints = data.complaints;
    if (!allComplaints.length) {
      wrap.innerHTML = `<div class="empty-state"><h3>No complaints filed</h3></div>`;
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>School</th><th>Subject</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
        <tbody>
          ${allComplaints.map(c => `
            <tr>
              <td>${escapeHtml(c.school?.schoolName || 'Unknown')}</td>
              <td>${escapeHtml(c.subject)}</td>
              <td><span class="badge badge-${c.status}">${c.status.replace('_',' ')}</span></td>
              <td>${formatDate(c.createdAt)}</td>
              <td class="actions"><button class="icon-btn" onclick="openReply('${c._id}')">Respond</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>`;
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}

const replyModalBackdrop = document.getElementById('replyModalBackdrop');
function openReply(id) {
  const c = allComplaints.find(x => x._id === id);
  if (!c) return;
  document.getElementById('replyComplaintId').value = id;
  document.getElementById('replyStatus').value = c.status;
  document.getElementById('replyMessage').value = c.adminReply || '';
  replyModalBackdrop.classList.add('show');
}
document.getElementById('cancelReply').addEventListener('click', () => replyModalBackdrop.classList.remove('show'));

document.getElementById('replyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const id = document.getElementById('replyComplaintId').value;
    await apiRequest(`/admin/complaints/${id}`, {
      method: 'PATCH',
      token,
      body: {
        status: document.getElementById('replyStatus').value,
        adminReply: document.getElementById('replyMessage').value.trim()
      }
    });
    replyModalBackdrop.classList.remove('show');
    loadComplaints();
    loadOverview();
  } catch (err) {
    alert(err.message);
  }
});

// ---------- Utils ----------
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// ---------- Init ----------
initMap();
loadOverview();
