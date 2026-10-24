const token = localStorage.getItem('rtc_token');
if (!token) window.location.href = 'login.html';

let currentSchool = JSON.parse(localStorage.getItem('rtc_school') || '{}');
let pricing = PRICING; // replaced by the server's copy once /schools/me loads

const isIndividual = () => (currentSchool.accountType || 'school') === 'individual';

// Shows/hides everything marked data-school-only / data-individual-only
function applyAccountType() {
  const ind = isIndividual();
  document.querySelectorAll('[data-school-only]').forEach(el => el.classList.toggle('is-hidden', ind));
  document.querySelectorAll('[data-individual-only]').forEach(el => el.classList.toggle('is-hidden', !ind));

  document.getElementById('profileNavLabel').textContent = ind ? 'My profile' : 'School profile';
  document.getElementById('profileHeading').textContent = ind ? 'My registration details' : 'School profile';
  document.getElementById('locationHeading').textContent = ind ? 'Share your location' : "Share your school's location";
  const typeBadge = document.getElementById('sideTypeBadge');
  typeBadge.textContent = accountTypeLabel(currentSchool.accountType);
  typeBadge.className = 'badge badge-' + (ind ? 'individual' : 'school');

  document.getElementById('payIntro').textContent = ind
    ? `Your plan is ${formatNaira(pricing.individualMonthly)} per month. Pay for one month or several in advance — a unique reference is generated for every payment.`
    : `${formatNaira(pricing.schoolPerStudentMonthly)} per student, per month. Pay for any number of months and students — a full month, a partial group, or a top-up. A unique reference is generated for every payment.`;
  updateCalc(true);
}

// ---------- Nav ----------
const views = document.querySelectorAll('[data-panel]');
const navButtons = document.querySelectorAll('.side-nav button');
const viewTitle = document.getElementById('viewTitle');
const topAddStudentBtn = document.getElementById('topAddStudentBtn');

function showView(name) {
  views.forEach(v => v.hidden = v.dataset.panel !== name);
  navButtons.forEach(b => b.classList.toggle('active', b.dataset.view === name));
  const titles = { overview: 'Overview', students: 'Students', payments: 'Payments', complaints: 'Complaints', profile: isIndividual() ? 'My profile' : 'School profile' };
  viewTitle.textContent = titles[name] || 'Dashboard';
  topAddStudentBtn.style.display = name === 'students' ? 'inline-flex' : 'none';
  if (name === 'students') loadStudents();
  if (name === 'payments') { loadPayments(); updateCalc(true); }
  if (name === 'complaints') loadComplaints();
  if (name === 'profile') fillProfileForm();
}
document.addEventListener('DOMContentLoaded', () => {
  const menuToggle = document.getElementById('menuToggle');
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const navButtons = document.querySelectorAll('.side-nav button');

  function openSidebar() {
    sidebar.classList.add('open');
    menuToggle.classList.add('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('show');
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    menuToggle.classList.remove('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('show');
  }

  if (menuToggle) {
    menuToggle.addEventListener('click', () => {
      const isOpen = sidebar.classList.contains('open');
      if (isOpen) {
        closeSidebar();
      } else {
        openSidebar();
      }
    });
  }

  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener('click', closeSidebar);
  }

  // Auto-close sidebar on mobile when switching views/tabs
  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (window.innerWidth <= 860) {
        closeSidebar();
      }
    });
  });
});
navButtons.forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.view)));
document.querySelectorAll('[data-goto]').forEach(btn =>
  btn.addEventListener('click', () => showView(btn.dataset.goto))
);
topAddStudentBtn.addEventListener('click', () => openStudentModal());

document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('rtc_token');
  localStorage.removeItem('rtc_school');
  window.location.href = 'login.html';
});

// ---------- Overview ----------
function renderBranchGrid() {
  document.getElementById('branchGrid').innerHTML = BRANCHES.map(b => `
    <div class="branch-card ${b.id === currentSchool.branch ? 'mine' : ''}">
      <h3>${escapeHtml(b.name)}
        ${b.isHeadOffice ? '<span class="badge badge-type">Head office</span>' : ''}
        ${b.id === currentSchool.branch ? '<span class="badge badge-approved">Your branch</span>' : ''}
      </h3>
      <div class="addr">${escapeHtml(b.address)}</div>
    </div>
  `).join('');
}

async function loadOverview() {
  try {
    const { school, stats, pricing: serverPricing } = await apiRequest('/schools/me', { token });
    currentSchool = school;
    if (serverPricing) pricing = serverPricing;
    localStorage.setItem('rtc_school', JSON.stringify(school));
    applyAccountType();

    document.getElementById('sideSchoolName').textContent = school.schoolName;
    const statusBadge = document.getElementById('sideSchoolStatus');
    statusBadge.textContent = school.status;
    statusBadge.className = 'badge badge-' + school.status;

    document.getElementById('statStudents').textContent = stats.totalStudents;
    document.getElementById('statMonthlyFee').textContent = formatNaira(pricing.individualMonthly);
    document.getElementById('statRevenue').textContent = formatNaira(stats.totalRevenue);
    document.getElementById('statMonthsPaid').textContent = stats.monthsPaid || 0;
    const last = (stats.paidMonths || []).slice(-1)[0];
    document.getElementById('statMonthsRange').textContent = last ? `Paid up to ${formatMonth(last)}` : 'No months paid yet';
    document.getElementById('statBranch').textContent = branchName(school.branch);
    const statStatus = document.getElementById('statStatus');
    statStatus.textContent = school.status;
    statStatus.className = 'badge badge-' + school.status;
    document.getElementById('statLocation').textContent = school.location?.sharedAt ? 'Shared ✓' : 'Not shared';
    renderBranchGrid();

    // Schools: pre-fill the payment form with their current student count
    if (!isIndividual() && !payStudents.value && stats.totalStudents) {
      payStudents.value = stats.totalStudents;
      updateCalc(true);
    }

    const payments = await apiRequest('/payments', { token });
    renderPaymentRows(payments.payments.slice(0, 5), document.getElementById('overviewPayments'));

    if (!isIndividual()) {
      const students = await apiRequest('/students', { token });
      renderStudentRows(students.students.slice(0, 5), document.getElementById('overviewStudents'), true);
    }
  } catch (err) {
    console.error(err);
  }
}

// ---------- Students ----------
function renderStudentRows(students, container, readOnly = false) {
  if (!students.length) {
    container.innerHTML = `<div class="empty-state"><h3>No students yet</h3><p>Add the first student interested in the programme.</p></div>`;
    return;
  }
  container.innerHTML = `
    <table>
      <thead><tr><th>Name</th><th>Class</th><th>Course</th><th>Parent phone</th>${readOnly ? '' : '<th>Actions</th>'}</tr></thead>
      <tbody>
        ${students.map(s => `
          <tr>
            <td>${escapeHtml(s.fullName)}</td>
            <td>${escapeHtml(s.className || '—')}</td>
            <td>${escapeHtml(s.interestedCourse || '—')}</td>
            <td>${escapeHtml(s.parentPhone || '—')}</td>
            ${readOnly ? '' : `
            <td class="actions">
              <button class="icon-btn" onclick="openStudentModal('${s._id}')">Edit</button>
              <button class="icon-btn danger" onclick="deleteStudent('${s._id}')">Delete</button>
            </td>`}
          </tr>
        `).join('')}
      </tbody>
    </table>`;
}

let allStudents = [];
async function loadStudents() {
  const wrap = document.getElementById('studentsTableWrap');
  wrap.innerHTML = '<div class="empty-state">Loading students...</div>';
  try {
    const data = await apiRequest('/students', { token });
    allStudents = data.students;
    renderStudentRows(allStudents, wrap);
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}

const studentModalBackdrop = document.getElementById('studentModalBackdrop');
const studentForm = document.getElementById('studentForm');
const studentModalError = document.getElementById('studentModalError');

function openStudentModal(id) {
  studentModalError.classList.remove('show');
  studentForm.reset();
  document.getElementById('studentId').value = '';
  document.getElementById('studentModalTitle').textContent = 'Add student';

  if (id) {
    const s = allStudents.find(x => x._id === id);
    if (s) {
      document.getElementById('studentId').value = s._id;
      document.getElementById('sName').value = s.fullName;
      document.getElementById('sClass').value = s.className || '';
      document.getElementById('sCourse').value = s.interestedCourse || '';
      document.getElementById('sParentPhone').value = s.parentPhone || '';
      document.getElementById('sParentEmail').value = s.parentEmail || '';
      document.getElementById('studentModalTitle').textContent = 'Edit student';
    }
  }
  studentModalBackdrop.classList.add('show');
}
document.getElementById('addStudentBtn').addEventListener('click', () => openStudentModal());
document.getElementById('cancelStudentModal').addEventListener('click', () => studentModalBackdrop.classList.remove('show'));

studentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  studentModalError.classList.remove('show');
  const id = document.getElementById('studentId').value;
  const payload = {
    fullName: document.getElementById('sName').value.trim(),
    className: document.getElementById('sClass').value.trim(),
    interestedCourse: document.getElementById('sCourse').value.trim(),
    parentPhone: document.getElementById('sParentPhone').value.trim(),
    parentEmail: document.getElementById('sParentEmail').value.trim()
  };
  try {
    if (id) {
      await apiRequest(`/students/${id}`, { method: 'PATCH', token, body: payload });
    } else {
      await apiRequest('/students', { method: 'POST', token, body: payload });
    }
    studentModalBackdrop.classList.remove('show');
    loadStudents();
    loadOverview();
  } catch (err) {
    studentModalError.textContent = err.message;
    studentModalError.classList.add('show');
  }
});

async function deleteStudent(id) {
  if (!confirm('Remove this student from your list?')) return;
  try {
    await apiRequest(`/students/${id}`, { method: 'DELETE', token });
    loadStudents();
    loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

// ---------- Payments ----------
function renderPaymentRows(payments, container) {
  if (!payments.length) {
    container.innerHTML = `<div class="empty-state"><h3>No payments yet</h3><p>Your payment history and references will appear here.</p></div>`;
    return;
  }
  const ind = isIndividual();
  container.innerHTML = `
    <div class="table-scroll">
    <table>
      <thead><tr>
        <th>Reference</th><th>Remittance</th><th>Months paid</th>${ind ? '' : '<th>Students</th>'}<th>Status</th><th>Date</th>
      </tr></thead>
      <tbody>
        ${payments.map(p => {
          const received = p.status === 'successful';
          const part = received && p.expectedAmount && p.amountRemitted < p.expectedAmount;
          return `
          <tr>
            <td><span class="mono-sm">${escapeHtml(p.reference)}</span>${p.flwTransactionId ? `<span class="txn-id">Txn ${escapeHtml(p.flwTransactionId)}</span>` : ''}</td>
            <td>${received
              ? `<strong>${formatNaira(p.amountRemitted ?? p.amount)}</strong>${part ? '<span class="badge badge-part">Part payment</span>' : ''}${p.paymentMethod ? `<br><span class="cell-sub">${escapeHtml(p.paymentMethod)}</span>` : ''}`
              : `<span class="cell-sub">${formatNaira(p.amount)}<br>not received</span>`}</td>
            <td>${monthsCell(p)}</td>
            ${ind ? '' : `<td>${p.coversStudents ?? '—'}</td>`}
            <td><span class="badge badge-${p.status}">${p.status}</span></td>
            <td>${formatDate(p.paidAt || p.createdAt)}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
    </div>`;
}

async function loadPayments() {
  const wrap = document.getElementById('paymentsTableWrap');
  wrap.innerHTML = '<div class="empty-state">Loading payments...</div>';
  try {
    const data = await apiRequest('/payments', { token });
    renderPaymentRows(data.payments, wrap);
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}

// --- payment form: months selector + live calculator ---
const payStartMonth = document.getElementById('payStartMonth');
const payMonths = document.getElementById('payMonths');
const payStudents = document.getElementById('payStudents');
const payAmount = document.getElementById('payAmount');
const calcBox = document.getElementById('calcBox');
let amountTouched = false;

payMonths.innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1} month${i ? 's' : ''}</option>`).join('');
payStartMonth.value = currentMonthValue();

function expectedAmount() {
  const months = Number(payMonths.value) || 1;
  if (isIndividual()) return pricing.individualMonthly * months;
  const students = Number(payStudents.value) || 0;
  return pricing.schoolPerStudentMonthly * students * months;
}

function updateCalc(resetAmount = false) {
  const months = Number(payMonths.value) || 1;
  const expected = expectedAmount();
  if (resetAmount) amountTouched = false;
  if (!amountTouched) payAmount.value = expected > 0 ? expected : '';

  const rate = isIndividual() ? pricing.individualMonthly : pricing.schoolPerStudentMonthly;
  const students = Number(payStudents.value) || 0;
  const formula = isIndividual()
    ? `${formatNaira(rate)} × ${months} month${months > 1 ? 's' : ''}`
    : `${formatNaira(rate)} × ${students || '?'} student${students === 1 ? '' : 's'} × ${months} month${months > 1 ? 's' : ''}`;

  const entered = Number(payAmount.value) || 0;
  let note = '';
  if (expected > 0 && entered > 0 && entered !== expected) {
    note = `<br><span class="cell-sub">You're paying ${formatNaira(entered)} — this will be recorded as ${entered < expected ? 'a part payment' : 'a payment above the standard fee'}.</span>`;
  }
  calcBox.innerHTML = `${formula} = <strong>${expected > 0 ? formatNaira(expected) : '—'}</strong>${note}`;
}

[payStartMonth, payMonths, payStudents].forEach(el => el.addEventListener('input', () => updateCalc()));
payAmount.addEventListener('input', () => { amountTouched = true; updateCalc(); });

document.getElementById('payForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payBtn = document.getElementById('payBtn');

  const studentsCount = isIndividual() ? null : Number(payStudents.value);
  if (!isIndividual() && (!Number.isInteger(studentsCount) || studentsCount < 1)) {
    alert('Please enter how many students this payment covers.');
    return;
  }

  payBtn.disabled = true;
  payBtn.textContent = 'Preparing payment...';

  try {
    const init = await apiRequest('/payments/initiate', {
      method: 'POST',
      token,
      body: {
        amount: Number(payAmount.value),
        startMonth: payStartMonth.value,
        monthsCount: Number(payMonths.value),
        studentsCount,
        note: document.getElementById('payNote').value
      }
    });

    payBtn.disabled = false;
    payBtn.textContent = 'Pay with Flutterwave';

    // Launch Flutterwave's inline checkout with the reference the server generated
    FlutterwaveCheckout({
      public_key: init.publicKey,
      tx_ref: init.reference,
      amount: init.amount,
      currency: 'NGN',
      payment_options: 'card,banktransfer,ussd',
      customer: init.customer,
      customizations: init.customizations,
      callback: async function (response) {
        try {
          const verify = await apiRequest('/payments/verify', {
            method: 'POST',
            token,
            body: { transaction_id: response.transaction_id, reference: init.reference }
          });
          const p = verify.payment;
          document.getElementById('payRefBox').textContent = p.reference;
          document.getElementById('payReceipt').innerHTML = `
            <div class="receipt-row"><span>Remittance</span><strong>${formatNaira(p.amountRemitted ?? p.amount)}</strong></div>
            <div class="receipt-row"><span>Months paid</span><strong>${p.monthsCount || '—'} (${formatMonthRange(p.months)})</strong></div>
            ${p.coversStudents ? `<div class="receipt-row"><span>Students covered</span><strong>${p.coversStudents}</strong></div>` : ''}
            ${p.flwTransactionId ? `<div class="receipt-row"><span>Transaction ID</span><strong class="mono-sm">${escapeHtml(p.flwTransactionId)}</strong></div>` : ''}`;
          document.getElementById('paySuccessBackdrop').classList.add('show');
          document.getElementById('payForm').reset();
          payStartMonth.value = currentMonthValue();
          updateCalc(true);
          loadPayments();
          loadOverview();
        } catch (err) {
          alert('Payment made, but verification failed: ' + err.message + '. Contact support with reference ' + init.reference);
        }
      },
      onclose: function () { /* user closed the checkout modal — nothing to do */ }
    });
  } catch (err) {
    payBtn.disabled = false;
    payBtn.textContent = 'Pay with Flutterwave';
    alert(err.message);
  }
});

document.getElementById('closePaySuccess').addEventListener('click', () => {
  document.getElementById('paySuccessBackdrop').classList.remove('show');
});

// ---------- Complaints ----------
function renderComplaintRows(complaints, container) {
  if (!complaints.length) {
    container.innerHTML = `<div class="empty-state"><h3>No complaints filed</h3><p>Anything you report will show up here with our reply.</p></div>`;
    return;
  }
  container.innerHTML = `
    <table>
      <thead><tr><th>Subject</th><th>Status</th><th>Reply</th><th>Date</th></tr></thead>
      <tbody>
        ${complaints.map(c => `
          <tr>
            <td>${escapeHtml(c.subject)}</td>
            <td><span class="badge badge-${c.status}">${c.status.replace('_',' ')}</span></td>
            <td>${c.adminReply ? escapeHtml(c.adminReply) : '—'}</td>
            <td>${formatDate(c.createdAt)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
}

async function loadComplaints() {
  const wrap = document.getElementById('complaintsTableWrap');
  wrap.innerHTML = '<div class="empty-state">Loading complaints...</div>';
  try {
    const data = await apiRequest('/complaints', { token });
    renderComplaintRows(data.complaints, wrap);
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state">${err.message}</div>`;
  }
}

document.getElementById('complaintForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await apiRequest('/complaints', {
      method: 'POST',
      token,
      body: {
        subject: document.getElementById('cSubject').value.trim(),
        message: document.getElementById('cMessage').value.trim()
      }
    });
    document.getElementById('complaintForm').reset();
    loadComplaints();
  } catch (err) {
    alert(err.message);
  }
});

// ---------- Profile & location ----------
fillBranchSelect(document.getElementById('pBranch'));
document.getElementById('iCourse').innerHTML = COURSES.map(c => `<option>${c.title}</option>`).join('');

function fillProfileForm() {
  const ind = currentSchool.individual || {};
  document.getElementById('pBranch').value = currentSchool.branch || 'head-office';
  document.getElementById('pAddress').value = currentSchool.address || '';
  document.getElementById('pPhone').value = currentSchool.phone || '';

  if (isIndividual()) {
    document.getElementById('iFullName').value = currentSchool.schoolName || '';
    document.getElementById('iGender').value = ind.gender || 'Male';
    document.getElementById('iDob').value = ind.dateOfBirth ? String(ind.dateOfBirth).slice(0, 10) : '';
    document.getElementById('iOccupation').value = ind.occupation || '';
    document.getElementById('iEducation').value = ind.educationLevel || '';
    document.getElementById('iCourse').value = ind.interestedCourse || COURSES[0].title;
    document.getElementById('iEmName').value = ind.emergencyContactName || '';
    document.getElementById('iEmPhone').value = ind.emergencyContactPhone || '';
  } else {
    document.getElementById('pName').value = currentSchool.schoolName || '';
    document.getElementById('pType').value = currentSchool.schoolType || 'Primary & Secondary';
    document.getElementById('pContact').value = currentSchool.contactName || '';
  }

  const status = document.getElementById('locationStatus');
  if (currentSchool.location?.sharedAt) {
    status.innerHTML = `<strong>Location shared</strong> — last updated ${formatDate(currentSchool.location.sharedAt)}`;
  } else {
    status.innerHTML = 'Location not shared yet.';
  }
}

document.getElementById('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = (id) => document.getElementById(id).value.trim();
  const body = { branch: v('pBranch'), address: v('pAddress'), phone: v('pPhone') };

  if (isIndividual()) {
    Object.assign(body, {
      fullName: v('iFullName'),
      gender: v('iGender'),
      dateOfBirth: v('iDob'),
      occupation: v('iOccupation'),
      educationLevel: v('iEducation'),
      interestedCourse: v('iCourse'),
      emergencyContactName: v('iEmName'),
      emergencyContactPhone: v('iEmPhone')
    });
  } else {
    Object.assign(body, { schoolName: v('pName'), schoolType: v('pType'), contactName: v('pContact') });
  }

  try {
    const data = await apiRequest('/schools/me', { method: 'PATCH', token, body });
    currentSchool = data.school;
    localStorage.setItem('rtc_school', JSON.stringify(data.school));
    alert('Profile updated.');
    loadOverview();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('shareLocationBtn').addEventListener('click', () => {
  if (!navigator.geolocation) {
    alert('Your browser does not support location sharing.');
    return;
  }
  const btn = document.getElementById('shareLocationBtn');
  btn.disabled = true;
  btn.textContent = 'Getting your location...';

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const { school } = await apiRequest('/schools/location', {
          method: 'PATCH',
          token,
          body: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy
          }
        });
        currentSchool = school;
        localStorage.setItem('rtc_school', JSON.stringify(school));
        fillProfileForm();
        loadOverview();
      } catch (err) {
        alert(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Share my exact location';
      }
    },
    (err) => {
      btn.disabled = false;
      btn.textContent = 'Share my exact location';
      alert('Could not get your location: ' + err.message + '. Please allow location access in your browser.');
    },
    { enableHighAccuracy: true, timeout: 15000 }
  );
});

// ---------- Utils ----------
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// ---------- Init ----------
applyAccountType(); // uses the cached account type so the right layout shows immediately
loadOverview();
