// ==========================================
// Attendance & Payments Views — عرض شاشتي الحضور والمدفوعات
// ==========================================

import { $, $$, escapeHtml } from './utils.js';
import { state } from './state.js';
import {
  getActiveStudents, getAttendanceStats, hasConsecutiveAbsences, attIcon
} from './logic.js';

let currentPaymentFilter = 'all';

/* ================= Attendance View ================= */
export function renderAttendance() {
  const label = $('#att-month-label');
  if (label) label.innerText = `شهر ${state.currentMonth.label} • ${state.totalSessions} حصص`;

  const session = Number($('#att-session-select')?.value || 1);
  const groupVal = $('#att-group-select')?.value || 'all';
  const list = getActiveStudents().filter(s => groupVal === 'all' || s.group === Number(groupVal));

  const tbody = $('#attendance-tbody');
  if (tbody) {
    tbody.innerHTML = list.map(s => {
      const cur = s.attendance?.[session] || null;
      const stats = getAttendanceStats(s);
      return `
        <tr>
          <td><strong>${escapeHtml(s.name)}</strong></td>
          <td>المجموعة ${s.group}</td>
          <td>
            <button class="att-btn present ${cur === 'present' ? 'active' : ''}" onclick="setAttendanceAction(${s.id},${session},'present')">حاضر</button>
            <button class="att-btn absent ${cur === 'absent' ? 'active' : ''}" onclick="setAttendanceAction(${s.id},${session},'absent')">غايب</button>
            <button class="att-btn late ${cur === 'late' ? 'active' : ''}" onclick="setAttendanceAction(${s.id},${session},'late')">متأخر</button>
            <button class="att-btn excused ${cur === 'excused' ? 'active' : ''}" onclick="setAttendanceAction(${s.id},${session},'excused')">إذن</button>
          </td>
          <td><span class="points-badge ${stats.pct < 50 ? 'neg' : ''}">${stats.present}/${stats.total} (${stats.pct}%)</span></td>
          <td>${hasConsecutiveAbsences(s) ? '<span class="points-badge neg">غياب متتالي ⚠️</span>' : '<span class="points-badge">منتظم</span>'}</td>
        </tr>`;
    }).join('') || `<tr><td colspan="5">لا يوجد طلاب</td></tr>`;
  }

  const matrix = $('#attendance-matrix-tbody');
  if (matrix) {
    matrix.innerHTML = list.map(s => {
      const stats = getAttendanceStats(s);
      let cells = '';
      for (let i = 1; i <= (state.totalSessions || 8); i++) {
        const st = s.attendance?.[i];
        cells += `<td><span class="att-cell ${st || 'none'}" onclick="cycleAttendanceAction(${s.id},${i})" title="اضغط لتغيير الحالة">${attIcon(st)}</span></td>`;
      }
      return `
        <tr>
          <td><strong>${escapeHtml(s.name)}</strong></td>
          ${cells}
          <td><span class="points-badge ${stats.pct < 50 ? 'neg' : ''}">${stats.pct}%</span></td>
        </tr>`;
    }).join('') || `<tr><td colspan="10">لا يوجد طلاب</td></tr>`;
  }
}

/* ================= Payments View ================= */
export function filterPayment(status, btn) {
  currentPaymentFilter = status;
  $$('#payment-filters button').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderPayments();
}

export function renderPayments() {
  const input = $('#default-sub-input');
  if (input) input.value = state.defaultSubscription;

  const active = getActiveStudents();
  let totalDue = 0, totalPaid = 0, paidCount = 0, unpaidCount = 0, partialCount = 0;

  active.forEach(s => {
    const sub = s.subscription || { due: state.defaultSubscription, paid: 0, status: 'unpaid' };
    totalDue += Number(sub.due) || 0;
    totalPaid += Number(sub.paid) || 0;
    if (sub.status === 'paid') paidCount++;
    else if (sub.status === 'partial') partialCount++;
    else unpaidCount++;
  });

  const cards = $('#payments-summary-cards');
  if (cards) {
    cards.innerHTML = `
      <div class="stat-card green"><div class="stat-icon"><i class="fa-solid fa-sack-dollar"></i></div><div><span>المحصّل الشهر ده</span><h3>${totalPaid} ج</h3></div></div>
      <div class="stat-card red"><div class="stat-icon"><i class="fa-solid fa-hand-holding-dollar"></i></div><div><span>المتبقي / المتأخرات</span><h3>${Math.max(0, totalDue - totalPaid)} ج</h3></div></div>
      <div class="stat-card blue"><div class="stat-icon"><i class="fa-solid fa-circle-check"></i></div><div><span>دفعوا بالكامل</span><h3>${paidCount}</h3></div></div>
      <div class="stat-card orange"><div class="stat-icon"><i class="fa-solid fa-circle-xmark"></i></div><div><span>لم يدفعوا / جزئي</span><h3>${unpaidCount + partialCount}</h3></div></div>`;
  }

  const tbody = $('#payments-tbody');
  if (tbody) {
    let list = active.filter(s =>
      currentPaymentFilter === 'all' || (s.subscription?.status || 'unpaid') === currentPaymentFilter
    );
    const order = { unpaid: 0, partial: 1, paid: 2 };
    list.sort((a, b) =>
      (order[a.subscription?.status || 'unpaid'] ?? 0) - (order[b.subscription?.status || 'unpaid'] ?? 0)
    );

    tbody.innerHTML = list.map(s => {
      const sub = s.subscription || { due: 0, paid: 0, status: 'unpaid', method: '', paidDate: '' };
      const rem = Math.max(0, (sub.due || 0) - (sub.paid || 0));
      const statusBadge = sub.status === 'paid'
        ? `<span class="points-badge">مدفوع ✅</span>`
        : sub.status === 'partial'
          ? `<span class="points-badge warn">جزئي 🟠</span>`
          : `<span class="points-badge neg">لم يدفع ❌</span>`;
      return `
        <tr>
          <td><strong>${escapeHtml(s.name)}</strong></td>
          <td>المجموعة ${s.group}</td>
          <td>${sub.due} ج</td>
          <td>${sub.paid} ج</td>
          <td>${rem} ج</td>
          <td>${statusBadge}</td>
          <td style="font-size:12px;color:var(--muted)">${escapeHtml(sub.paidDate || '-')} ${sub.method ? '• ' + escapeHtml(sub.method) : ''}</td>
          <td>
            <button class="mini-btn plus" onclick="openPaymentModal(${s.id})">💳 تسجيل دفع</button>
            <button class="mini-btn" onclick="openReceipt(${s.id})">🧾 إيصال</button>
            ${sub.status !== 'paid' ? `<button class="mini-btn warn" onclick="sendPaymentReminder(${s.id})"><i class="fa-brands fa-whatsapp"></i> تذكير</button>` : ''}
          </td>
        </tr>`;
    }).join('') || `<tr><td colspan="8">لا يوجد طلاب في هذا الفلتر</td></tr>`;
  }

  // عرض الأرشيف مع حماية كاملة ضد البيانات الناقصة
  const archBox = $('#monthly-archives-list');
  if (archBox) {
    if (!state.monthlyArchives.length) {
      archBox.innerHTML = `<div class="muted">لا يوجد شهور مؤرشفة بعد.</div>`;
    } else {
      archBox.innerHTML = state.monthlyArchives.map(a => {
        const students = Array.isArray(a.students) ? a.students : [];
        const paidTotal = students.reduce((sum, st) => sum + (Number(st?.subscription?.paid) || 0), 0);
        const dueTotal = students.reduce((sum, st) => sum + (Number(st?.subscription?.due) || 0), 0);
        const attTotal = students.reduce((sum, st) =>
          sum + Object.values(st?.attendance || {}).filter(v => v === 'present').length, 0
        );
        return `
          <div class="purchase-row">
            <span><strong>${escapeHtml(a.monthLabel || 'شهر')}</strong></span>
            <span class="muted">أُرشف: ${escapeHtml(a.archivedAt || '-')}</span>
            <span>طلاب: ${students.length}</span>
            <span class="points-badge">محصّل: ${paidTotal} / ${dueTotal} ج</span>
            <span class="points-badge">حضور: ${attTotal}</span>
          </div>`;
      }).join('');
    }
  }
}