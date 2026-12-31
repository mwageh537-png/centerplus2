// ==========================================
// App Bootstrap & Wiring — نقطة التشغيل والربط
// ==========================================

import {
  $, $$, escapeHtml, showToast, hideToast,
  playPositive, playNegative, updateSoundIcon,
  confettiBurst, applyTheme
} from './utils.js';
import {
  state, saveState, undoLastState,
  validateImportedState, exportStateBackup
} from './state.js';
import {
  getActiveStudents, getSortedStudents, findStudent,
  addPoints, bulkAddPoints, bulkApplyCustomDeltas,
  addNewStudent, archiveStudent, restoreStudent,
  addGroupHomework, addHomeworkToStudent, markHomeworkDone,
  updateSingleAttendance, markAllPresentForSession, cycleAttendanceStatus,
  saveStudentPayment, saveDefaultSubscriptionValue, confirmMonthlyRollover,
  setShopStudent, buyShopItem, setWheelStudent,
  addRuleItem, deleteRuleItem, saveRewardsConfig
} from './logic.js';
import {
  renderDashboard, renderStudents, filterGroup,
  renderLeaderboard, renderQuickPoints, toggleAllChecks,
  getSelectedOrAllIds, collectCustomDeltas,
  renderLogs, renderReports, renderRules, renderProfile,
  setActiveProfileId
} from './ui-main.js';
import { renderAttendance, renderPayments, filterPayment } from './ui-attendance-payments.js';
import { WHEEL_SEGMENTS, SEG } from './state.js';

/* ================= Navigation ================= */
const NAV_META = {
  dashboard: ['لوحة التحكم', 'ملخص سريع عن أداء طلابك اليوم'],
  students: ['الطلاب', 'إدارة الطلاب والمجموعات والأرشفة'],
  attendance: ['الحضور والغياب', 'تحضير 8 حصص شهرياً ومتابعة الانتظام'],
  payments: ['المدفوعات والاشتراكات', 'مين دفع ومين لا + أرشفة الشهور'],
  leaderboard: ['لوحة الشرف', 'ترتيب الطلاب والمتصدرين'],
  'quick-points': ['النقاط السريعة', 'إضافة نقاط جماعية أو فردية بسرعة'],
  rewards: ['المكافآت والمتجر', 'المكافآت الشهرية واستبدال النقاط'],
  wheel: ['عجلة الحظ', 'بونص عشوائي للطلاب'],
  logs: ['سجل العمليات', 'كل التعديلات والنقاط بالتاريخ والسبب'],
  reports: ['التقارير', 'إحصائيات ونسب الإنجاز'],
  rules: ['نظام النقاط', 'تعديل قواعد النقاط'],
  profile: ['ملفي الشخصي', 'بطاقة الطالب وإحصائياته']
};

let currentView = 'dashboard';

function getActiveView() {
  return $('.view.active')?.id?.replace('view-', '') || currentView;
}

function renderActiveView() {
  const v = getActiveView();
  switch (v) {
    case 'dashboard': renderDashboard(); break;
    case 'students': renderStudents(); break;
    case 'attendance': renderAttendance(); break;
    case 'payments': renderPayments(); break;
    case 'leaderboard': renderLeaderboard(); break;
    case 'quick-points': renderQuickPoints(); break;
    case 'rewards': renderRewards(); break;
    case 'wheel': syncWheelSelect(); break;
    case 'logs': renderLogs(); break;
    case 'reports': renderReports(); break;
    case 'rules': renderRules(); break;
    case 'profile': renderProfile(); break;
  }
}

function goView(view) {
  currentView = view;
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach(v => v.classList.remove('active'));
  const el = $('#view-' + view);
  if (el) el.classList.add('active');
  const meta = NAV_META[view] || ['', ''];
  $('#page-title').innerText = meta[0];
  $('#page-sub').innerText = meta[1];
  toggleSidebar(false);
  renderActiveView();
}

function toggleSidebar(force) {
  const sb = $('#sidebar'), bd = $('#sidebar-backdrop');
  if (!sb || !bd) return;
  const open = force !== undefined ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  bd.classList.toggle('show', open);
}

function renderAll() {
  renderDashboard();
  renderStudents();
  renderAttendance();
  renderPayments();
  renderLeaderboard();
  renderQuickPoints();
  renderRewards();
  buildWheel();
  syncWheelSelect();
  renderLogs();
  renderReports();
  renderRules();
  renderProfile();
  updateSoundIcon(state.soundOn);
}

/* ================= Theme & Sound ================= */
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveState();
  applyTheme(state.theme);
  renderActiveView();
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  saveState();
  updateSoundIcon(state.soundOn);
  if (state.soundOn) playPositive();
}

function undoLast() {
  const ok = undoLastState();
  if (!ok) return showToast('لا توجد عملية للتراجع عنها');
  applyTheme(state.theme);
  showToast('↩ تم التراجع عن آخر عملية');
  renderAll();
}

/* ================= Points Wrappers ================= */
function quickAddPoints(id, delta, reason = '') {
  const res = addPoints(id, delta, reason);
  if (!res) return;
  if (res.actualDelta > 0) playPositive();
  else if (res.actualDelta < 0 || delta < 0) playNegative();

  if (res.newTopStudent) {
    confettiBurst({ particleCount: 130, spread: 100 });
    showToast(`👑 المتصدر الجديد: ${res.newTopStudent.name}${res.clampedMsg}`, true);
  } else if (res.actualDelta === 0 && delta < 0) {
    showToast(`رصيد ${res.student.name} صفر بالفعل، لم يتم خصم شيء`);
  } else {
    showToast(`${res.actualDelta > 0 ? '+' : ''}${res.actualDelta} لـ ${res.student.name}${reason ? ' • ' + reason : ''}${res.clampedMsg}`, true);
  }
  renderActiveView();
}

function bulkPointsAction(val, reason) {
  const ids = getSelectedOrAllIds();
  const res = bulkAddPoints(ids, val, reason);
  if (val > 0) playPositive(); else if (val < 0) playNegative();
  if (res.newTopStudent) {
    confettiBurst({ particleCount: 130, spread: 100 });
    showToast(`👑 المتصدر الجديد: ${res.newTopStudent.name}`, true);
  } else if (!res.count) {
    showToast('لم يتم تعديل أي طالب');
  } else {
    showToast(`تم تطبيق ${val > 0 ? '+' : ''}${val} على ${res.count} طالب${res.clampedCount ? ` (منع السالب لـ ${res.clampedCount})` : ''}`, true);
  }
  renderActiveView();
}

function applySelectedPointsAction() {
  const col = collectCustomDeltas();
  if (!col.ok) return showToast(col.msg);
  const res = bulkApplyCustomDeltas(col.entries, 'تعديل مخصص');
  if (res.newTopStudent) {
    confettiBurst({ particleCount: 130, spread: 100 });
    showToast(`👑 المتصدر الجديد: ${res.newTopStudent.name}`, true);
  } else {
    showToast(`تم تحديث نقاط ${res.count} طالب`, true);
  }
  renderActiveView();
}

/* ================= Attendance Wrappers ================= */
function setAttendanceAction(studentId, session, status) {
  const res = updateSingleAttendance(studentId, session, status);
  if (!res) return;
  if (res.delta > 0) playPositive(); else if (res.delta < 0) playNegative();
  if (res.bonusGiven) {
    confettiBurst({ particleCount: 70 });
    showToast(`🏅 ${res.student.name} حضر كل الحصص وحصل على +20 بونص!`, true);
  } else {
    showToast(`تم تسجيل ${res.student.name}`, true);
  }
  renderActiveView();
}

function cycleAttendanceAction(studentId, session) {
  const res = cycleAttendanceStatus(studentId, session);
  if (!res) return;
  if (res.delta > 0) playPositive(); else if (res.delta < 0) playNegative();
  if (res.bonusGiven) {
    confettiBurst({ particleCount: 70 });
    showToast(`🏅 ${res.student.name} حضر كل الحصص وحصل على +20 بونص!`, true);
  }
  renderActiveView();
}

function markAllPresentAction() {
  const session = Number($('#att-session-select').value);
  const groupVal = $('#att-group-select').value;
  const res = markAllPresentForSession(session, groupVal);
  if (!res.count) return showToast('لا يوجد طلاب في هذه المجموعة');
  playPositive();
  if (res.bonusCount) confettiBurst({ particleCount: 70 });
  showToast(`✅ تم تحضير ${res.count} طالب (تغيّر ${res.changedCount})${res.bonusCount ? ` • ${res.bonusCount} بونص` : ''}`, true);
  renderActiveView();
}

/* ================= Student & Homework Wrappers ================= */
function openAddStudentModal() { $('#student-modal').classList.remove('hidden'); }
function closeAddStudentModal() { $('#student-modal').classList.add('hidden'); }

function addStudentAction() {
  const name = $('#new-student-name').value.trim();
  const group = Number($('#new-student-group').value);
  const res = addNewStudent(name, group);
  if (!res.ok) return showToast('❌ ' + res.error);
  $('#new-student-name').value = '';
  closeAddStudentModal();
  showToast(`تم إضافة الطالب ${name}`, true);
  renderActiveView();
}

function archiveStudentAction(id) {
  const s = archiveStudent(id);
  if (!s) return;
  showToast(`📦 تم أرشفة ${s.name} (بياناته محفوظة)`, true);
  renderActiveView();
}

function restoreStudentAction(id) {
  const s = restoreStudent(id);
  if (!s) return;
  showToast(`♻️ تم استرجاع ${s.name} بنقاطه السابقة`, true);
  renderActiveView();
}

function viewStudentProfile(id) {
  setActiveProfileId(id);
  goView('profile');
}

function openAddHwModal() { $('#hw-modal').classList.remove('hidden'); }
function closeAddHwModal() { $('#hw-modal').classList.add('hidden'); }

function addGroupHomeworkAction() {
  const group = Number($('#hw-group').value);
  const res = addGroupHomework(group);
  if (!res.count) { closeAddHwModal(); return showToast('لا يوجد طلاب نشطون في هذه المجموعة'); }
  closeAddHwModal();
  showToast(`📚 تم إضافة واجب للمجموعة ${group} (${res.sample.name}: ${res.sample.hwDone}/${res.sample.hwTotal})`, true);
  renderActiveView();
}

function addHomeworkAction(id) {
  const s = addHomeworkToStudent(id);
  if (!s) return;
  showToast(`📚 واجب جديد لـ ${s.name} (${s.hwDone}/${s.hwTotal})`, true);
  renderActiveView();
}

function markHomeworkAction(id) {
  const res = markHomeworkDone(id);
  if (!res.ok) {
    return showToast(res.reason === 'all_done' ? 'الطالب مخلص كل الواجبات الحالية' : 'الطالب غير موجود');
  }
  playPositive();
  showToast(`✅ ${res.student.name} سلّم الواجب (${res.student.hwDone}/${res.student.hwTotal})`, true);
  renderActiveView();
}

/* ================= Payments Wrappers ================= */
let activePaymentStudentId = null;

function openPaymentModal(studentId) {
  const s = findStudent(studentId);
  if (!s) return;
  activePaymentStudentId = studentId;
  $('#payment-student-label').innerText = `الطالب: ${s.name} — المجموعة ${s.group}`;
  $('#pay-due-input').value = s.subscription?.due ?? state.defaultSubscription;
  $('#pay-amount-input').value = s.subscription?.paid || 0;
  $('#pay-method-input').value = s.subscription?.method || 'كاش';
  $('#pay-note-input').value = s.subscription?.note || '';
  $('#payment-modal').classList.remove('hidden');
}
function closePaymentModal() { $('#payment-modal').classList.add('hidden'); }

function savePaymentAction() {
  const res = saveStudentPayment(
    activePaymentStudentId,
    $('#pay-due-input').value,
    $('#pay-amount-input').value,
    $('#pay-method-input').value,
    $('#pay-note-input').value
  );
  if (!res.ok) return showToast('❌ ' + res.error);
  closePaymentModal();
  showToast(`💳 تم حفظ الدفع لـ ${res.student.name}`, true);
  renderActiveView();
}

function saveDefaultSubscriptionAction() {
  const val = saveDefaultSubscriptionValue($('#default-sub-input').value);
  showToast(`تم حفظ قيمة الاشتراك الافتراضية: ${val} ج`, true);
  renderActiveView();
}

function sendPaymentReminder(id) {
  const s = findStudent(id);
  if (!s) return;
  const sub = s.subscription || { due: 0, paid: 0 };
  const remaining = Math.max(0, (sub.due || 0) - (sub.paid || 0));
  const msg = encodeURIComponent(
    `أهلاً ولي أمر الطالب ${s.name} 👋\n` +
    `تذكير بسداد اشتراك شهر ${state.currentMonth.label}.\n` +
    `المطلوب: ${sub.due} ج\nالمدفوع: ${sub.paid} ج\nالمتبقي: ${remaining} ج\n— CenterPlus`
  );
  window.open(`https://wa.me/?text=${msg}`, '_blank');
}

function sendAbsencePaymentWhatsApp(id) {
  const s = findStudent(id);
  if (!s) return;
  const sub = s.subscription || { due: 0, paid: 0 };
  const rem = Math.max(0, (sub.due || 0) - (sub.paid || 0));
  const msg = encodeURIComponent(
    `أهلاً ولي أمر الطالب ${s.name} 👋\n` +
    `لاحظنا غياب الطالب حصتين متتاليتين في شهر ${state.currentMonth.label}، وكذلك لم يتم سداد الاشتراك (المتبقي ${rem} ج).\n` +
    `برجاء التواصل معنا لمتابعة انتظام الطالب.\n— CenterPlus`
  );
  window.open(`https://wa.me/?text=${msg}`, '_blank');
}

function openReceipt(id) {
  const s = findStudent(id);
  if (!s) return;
  const sub = s.subscription || { due: 0, paid: 0, method: '-', paidDate: '-' };
  const remaining = Math.max(0, (sub.due || 0) - (sub.paid || 0));
  $('#receipt-print').innerHTML = `
    <div class="cert"><div class="cert-border">
      <div class="cert-seal">🧾</div>
      <h2>إيصال دفع اشتراك</h2>
      <p>شهر: <b>${escapeHtml(state.currentMonth.label)}</b></p>
      <h1>${escapeHtml(s.name)}</h1>
      <p>المجموعة: <b>${s.group}</b></p>
      <p>المطلوب: <b>${sub.due} ج</b> • المدفوع: <b>${sub.paid} ج</b> • المتبقي: <b>${remaining} ج</b></p>
      <p>طريقة الدفع: <b>${escapeHtml(sub.method || '-')}</b> • التاريخ: <b>${escapeHtml(sub.paidDate || new Date().toLocaleDateString('ar-EG'))}</b></p>
      ${sub.note ? `<p>ملاحظة: ${escapeHtml(sub.note)}</p>` : ''}
      <div class="cert-sign">إدارة المركز</div>
    </div></div>`;
  $('#receipt-modal').classList.remove('hidden');
}
function closeReceipt() { $('#receipt-modal').classList.add('hidden'); }
function printReceipt() { window.print(); }

/* ================= Rollover Wrappers ================= */
function openRolloverModal() {
  $('#rollover-current-label').innerText = state.currentMonth.label;
  $('#rollover-new-label').value = '';
  $('#rollover-modal').classList.remove('hidden');
}
function closeRolloverModal() { $('#rollover-modal').classList.add('hidden'); }

function confirmRolloverAction() {
  const newLabel = $('#rollover-new-label').value.trim() || 'شهر جديد';
  const archive = confirmMonthlyRollover(newLabel);
  closeRolloverModal();
  showToast(`📦 تم أرشفة «${archive.monthLabel}» وبدء شهر «${newLabel}» بنجاح`, true);
  renderAll();
}

/* ================= Rewards & Shop ================= */
function renderRewards() {
  const sorted = getSortedStudents();
  const cards = $('#rewards-cards');
  if (cards) {
    cards.innerHTML = `
      <div class="reward-box"><h4>🥇 الأول</h4><h2>${escapeHtml(sorted[0]?.name || '-')}</h2><span class="points-badge">${state.rewards.first} نقطة</span></div>
      <div class="reward-box"><h4>🥈 الثاني</h4><h2>${escapeHtml(sorted[1]?.name || '-')}</h2><span class="points-badge">${state.rewards.second} نقطة</span></div>
      <div class="reward-box"><h4>🥉 الثالث</h4><h2>${escapeHtml(sorted[2]?.name || '-')}</h2><span class="points-badge">${state.rewards.third} نقطة</span></div>`;
  }
  const active = getActiveStudents();
  const sel = $('#shop-student');
  if (sel) {
    sel.innerHTML = active.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
    if (!active.some(s => s.id === state.activeShopStudent) && active[0]) {
      state.activeShopStudent = active[0].id;
    }
    sel.value = state.activeShopStudent;
  }
  const activeStudent = findStudent(state.activeShopStudent);
  const badge = $('#shop-balance-badge');
  if (badge) badge.innerText = `${activeStudent?.points || 0} نقطة`;

  const grid = $('#shop-grid');
  if (grid) {
    grid.innerHTML = state.shop.map(item => {
      const cost = Number(item.cost) || 0;
      const can = activeStudent && activeStudent.points >= cost;
      // تأمين icon و id قبل الإدخال في HTML
      const safeIcon = escapeHtml(item.icon || '⭐');
      const safeId = escapeHtml(String(item.id));
      return `
        <div class="shop-item">
          <div class="icon">${safeIcon}</div>
          <h4>${escapeHtml(item.name)}</h4>
          <div class="desc">${escapeHtml(item.desc)}</div>
          <div class="cost">${cost} نقطة</div>
          <button class="btn btn-primary" data-shop-id="${safeId}" ${can ? '' : 'disabled'} onclick="buyItemFromBtn(this)">شراء</button>
        </div>`;
    }).join('');
  }
  renderPurchases();
}

function renderPurchases() {
  const box = $('#purchased-list');
  if (!box) return;
  const s = findStudent(state.activeShopStudent);
  const list = s?.purchases || [];
  box.innerHTML = list.length
    ? list.map(p => `
        <div class="purchase-row">
          <span>${escapeHtml(p.name)}</span>
          <span class="code-badge">${escapeHtml(p.code)}</span>
          <span>${p.cost} نقطة</span>
          <span class="muted">${escapeHtml(p.date)}</span>
        </div>`).join('')
    : `<div class="muted">لا توجد مشتريات لهذا الطالب بعد.</div>`;
}

// قراءة الـ id من data-shop-id بدل تضمينه في onclick (أكثر أماناً)
function buyItemFromBtn(btn) {
  const id = btn?.dataset?.shopId;
  if (!id) return;
  buyItemAction(id);
}

function onShopStudentChangeAction(id) {
  setShopStudent(id);
  renderRewards();
}

function buyItemAction(itemId) {
  const res = buyShopItem(itemId);
  if (!res.ok) {
    const map = {
      insufficient: 'نقاط غير كافية',
      not_found: 'العنصر أو الطالب غير موجود',
      invalid_cost: 'بيانات العنصر غير صالحة'
    };
    return showToast(map[res.reason] || 'تعذر إتمام الشراء');
  }
  confettiBurst({ particleCount: 80 });
  showToast(`🎉 تم الشراء! كودك: ${res.code}`, true);
  renderActiveView();
}

function saveRewardsAction() {
  saveRewardsConfig($('#reward-1').value, $('#reward-2').value, $('#reward-3').value);
  showToast('تم حفظ إعدادات المكافآت', true);
  renderRewards();
}

/* ================= Rules Wrappers ================= */
function addRuleAction() {
  const reason = $('#new-rule-reason').value.trim();
  const points = Number($('#new-rule-points').value);
  const res = addRuleItem(reason, points);
  if (!res.ok) return showToast('❌ ' + res.error);
  $('#new-rule-reason').value = '';
  $('#new-rule-points').value = '';
  showToast('تمت إضافة القاعدة', true);
  renderRules();
}

function deleteRuleAction(idx) {
  const ok = deleteRuleItem(idx);
  if (!ok) return showToast('❌ رقم القاعدة غير صالح');
  showToast('تم حذف القاعدة', true);
  renderRules();
}

/* ================= Wheel ================= */
let wheelRotation = 0;
let spinning = false;

function buildWheel() {
  const wheel = $('#wheel');
  if (!wheel) return;
  const step = 360 / WHEEL_SEGMENTS.length;
  wheel.style.background = `conic-gradient(${WHEEL_SEGMENTS.map((seg, i) =>
    `${seg.color} ${i * step}deg ${(i + 1) * step}deg`
  ).join(', ')})`;
  wheel.innerHTML = WHEEL_SEGMENTS.map((seg, i) => {
    const rad = (i * step + step / 2 - 90) * Math.PI / 180;
    const x = 50 + 38 * Math.cos(rad);
    const y = 50 + 38 * Math.sin(rad);
    return `<span class="wheel-label" style="left:${x}%; top:${y}%; transform:translate(-50%,-50%)">${escapeHtml(seg.label)}</span>`;
  }).join('');
}

function syncWheelSelect() {
  const ws = $('#wheel-student');
  if (!ws) return;
  const active = getActiveStudents();
  ws.innerHTML = active.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  if (!active.some(s => s.id === state.activeWheelStudent) && active[0]) {
    state.activeWheelStudent = active[0].id;
  }
  ws.value = state.activeWheelStudent;
}

function setWheelStudentAction(id) {
  setWheelStudent(id);
}

function spinWheel() {
  if (spinning) return;
  const s = findStudent(state.activeWheelStudent);
  if (!s || s.archived) return showToast('اختر طالباً نشطاً أولاً');
  spinning = true;
  const btn = $('#spin-btn');
  if (btn) btn.disabled = true;

  const idx = Math.floor(Math.random() * WHEEL_SEGMENTS.length);
  const seg = WHEEL_SEGMENTS[idx];
  wheelRotation += 360 * 5 + (360 - (idx * SEG + SEG / 2));
  const wheel = $('#wheel');
  if (wheel) wheel.style.transform = `rotate(${wheelRotation}deg)`;

  setTimeout(() => {
    spinning = false;
    if (btn) btn.disabled = false;
    const result = $('#wheel-result');
    if (seg.pts > 0) {
      addPoints(s.id, seg.pts, 'عجلة الحظ');
      if (result) result.innerText = `🎉 ${s.name} حصل على +${seg.pts} نقطة!`;
      confettiBurst({ particleCount: 100 });
    } else {
      if (result) result.innerText = `😅 حظ أوفر لـ ${s.name}، لا نقاط هذه المرة.`;
    }
    renderActiveView();
  }, 4200);
}

/* ================= QR ================= */
function openQR() {
  const sel = $('#qr-student');
  if (sel) {
    sel.innerHTML = getActiveStudents().map(s =>
      `<option value="${s.id}">${escapeHtml(s.name)}</option>`
    ).join('');
  }
  $('#qr-modal').classList.remove('hidden');
  setQRTarget(sel ? sel.value : '');
}
function closeQR() { $('#qr-modal').classList.add('hidden'); }

function setQRTarget(id) {
  const s = findStudent(id) || getActiveStudents()[0];
  if (!s) return;
  const box = $('#qr-box');
  box.innerHTML = '';
  const info = `CenterPlus|${s.id}|${s.name}|${s.points}`;
  if (window.QRCode) {
    new QRCode(box, { text: info, width: 180, height: 180 });
  } else {
    box.innerText = info;
  }
  const infoEl = $('#qr-info');
  if (infoEl) infoEl.innerText = `${s.name} — ${s.points} نقطة`;
}

/* ================= Certificate & WhatsApp ================= */
function openCert(id) {
  const s = findStudent(id);
  if (!s) return;
  const rank = getSortedStudents().findIndex(x => x.id === id) + 1;
  $('#cert-print').innerHTML = `
    <div class="cert"><div class="cert-border">
      <div class="cert-seal">🏆</div>
      <h2>شهادة تكريم</h2>
      <p>تشهد إدارة CenterPlus بأن الطالب</p>
      <h1>${escapeHtml(s.name)}</h1>
      <p>قد حصل على المركز <b>#${rank || '-'}</b> برصيد <b>${s.points}</b> نقطة</p>
      <p>نظراً لتميزه والتزامه، نتمنى له مزيداً من التوفيق.</p>
      <div class="cert-date">${new Date().toLocaleDateString('ar-EG')}</div>
      <div class="cert-sign">إدارة المركز</div>
    </div></div>`;
  $('#cert-modal').classList.remove('hidden');
  confettiBurst({ particleCount: 70 });
}
function closeCert() { $('#cert-modal').classList.add('hidden'); }
function printCert() { window.print(); }

function openWhatsApp(id) {
  const s = findStudent(id);
  if (!s) return;
  const rank = getSortedStudents().findIndex(x => x.id === id) + 1;
  const msg = encodeURIComponent(
    `📊 تقرير الطالب: ${s.name}\n` +
    `🏆 الترتيب: #${rank || '-'}\n` +
    `⭐ النقاط: ${s.points}\n` +
    `📚 الواجبات: ${s.hwDone}/${s.hwTotal}\n` +
    `📝 التلخيص: ${s.sumDone}/${s.sumTotal}\n` +
    `🔥 أيام متتالية: ${s.streak}\n` +
    `— CenterPlus`
  );
  window.open(`https://wa.me/?text=${msg}`, '_blank');
}

/* ================= Export / Import ================= */
function exportData() {
  const ok = exportStateBackup();
  showToast(ok ? '📥 تم تصدير النسخة الاحتياطية' : '❌ فشل تصدير النسخة الاحتياطية');
}

function importData(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const res = validateImportedState(parsed);
      if (!res.ok) {
        showToast('❌ ' + res.error);
        e.target.value = '';
        return;
      }
      // حفظ نسخة احتياطية من الحالة القديمة قبل الاستبدال
      const oldState = JSON.parse(JSON.stringify(state));
      Object.assign(state, res.data);
      const saved = saveState();
      if (!saved) {
        // لو الحفظ فشل، رجّع الحالة القديمة
        Object.assign(state, oldState);
        showToast('❌ فشل حفظ البيانات المستوردة');
      } else {
        applyTheme(state.theme);
        renderAll();
        showToast('✅ تم استيراد البيانات بنجاح', true);
      }
    } catch {
      showToast('❌ فشل قراءة الملف');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
}

/* ================= Live Session ================= */
let liveGroup = 'all';

function openLive() {
  liveGroup = 'all';
  const sel = $('#live-group');
  if (sel) sel.value = 'all';
  $('#live-overlay').classList.remove('hidden');
  renderLive();
}
function closeLive() { $('#live-overlay').classList.add('hidden'); }
function setLiveGroup(v) { liveGroup = v; renderLive(); }

function renderLive() {
  const grid = $('#live-grid');
  if (!grid) return;
  const list = getActiveStudents().filter(s => liveGroup === 'all' || s.group === Number(liveGroup));
  grid.innerHTML = list.map(s => `
    <div class="live-card" id="live-card-${s.id}">
      <div class="live-avatar">${escapeHtml(s.name[0])}</div>
      <div class="live-name">${escapeHtml(s.name)}</div>
      <div class="live-points">${s.points}</div>
      <div class="live-btns">
        <button onclick="liveAdd(${s.id},5)">+5</button>
        <button onclick="liveAdd(${s.id},10)">+10</button>
        <button onclick="liveAdd(${s.id},-5)">-5</button>
      </div>
    </div>`).join('') || `<div class="muted">لا يوجد طلاب نشطون في هذه المجموعة</div>`;
}

function liveAdd(id, delta) {
  quickAddPoints(id, delta, 'حصة مباشرة');
  const card = $(`#live-card-${id}`);
  if (card) {
    card.classList.remove('flash-pos', 'flash-neg');
    void card.offsetWidth;
    card.classList.add(delta >= 0 ? 'flash-pos' : 'flash-neg');
  }
  renderLive();
}

/* ================= Nav Binding & Window Bridge ================= */
$$('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => goView(btn.dataset.view));
});

Object.assign(window, {
  goView, toggleSidebar, renderAll,
  toggleTheme, toggleSound, undoLast, hideToast,
  quickAddPoints,
  bulkPoints: bulkPointsAction,
  applySelectedPoints: applySelectedPointsAction,
  toggleAllChecks,
  setAttendanceAction, cycleAttendanceAction,
  markAllPresent: markAllPresentAction,
  openAddStudentModal, closeAddStudentModal, addStudent: addStudentAction,
  archiveStudentAction, restoreStudentAction, viewStudentProfile,
  openAddHwModal, closeAddHwModal, addGroupHomework: addGroupHomeworkAction,
  addHomeworkAction, markHomeworkAction,
  openPaymentModal, closePaymentModal, savePayment: savePaymentAction,
  saveDefaultSubscription: saveDefaultSubscriptionAction,
  sendPaymentReminder, sendAbsencePaymentWhatsApp,
  openReceipt, closeReceipt, printReceipt,
  openRolloverModal, closeRolloverModal, confirmRollover: confirmRolloverAction,
  onShopStudentChange: onShopStudentChangeAction,
  buyItemFromBtn, buyItem: buyItemAction,
  saveRewards: saveRewardsAction,
  addRule: addRuleAction,
  deleteRuleAction,
  setWheelStudent: setWheelStudentAction,
  spinWheel,
  openQR, closeQR, setQRTarget,
  openCert, closeCert, printCert,
  openWhatsApp,
  exportData, importData,
  openLive, closeLive, setLiveGroup, liveAdd,
  filterGroup, renderStudents, renderAttendance, renderLogs, filterPayment
});

/* ================= Init ================= */
applyTheme(state.theme);
updateSoundIcon(state.soundOn);
renderAll();