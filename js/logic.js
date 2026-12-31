// ==========================================
// Core Business Logic — منطق العمل (بدون DOM)
// ==========================================

import { uid } from './utils.js';
import {
  state, saveState, snapshotState, normalizeStudent, DEFAULT_SUBSCRIPTION, TOTAL_SESSIONS
} from './state.js';

/* ---------- Selectors ---------- */
export const getActiveStudents   = () => state.students.filter(s => !s.archived);
export const getArchivedStudents = () => state.students.filter(s => s.archived);
export const getSortedStudents   = () => [...getActiveStudents()].sort((a, b) => b.points - a.points);
export const getTopStudentId     = () => getSortedStudents()[0]?.id || null;
export const findStudent         = (id) => state.students.find(s => Number(s.id) === Number(id));

// توليد شارات الإنجاز
export function getBadges(s, rank) {
  const b = [];
  if (s.streak >= 3) b.push({ icon: '🔥', label: '3 أيام متتالية' });
  if (s.hwDone >= Math.max(1, s.hwTotal - 2)) b.push({ icon: '👑', label: 'ملك الواجبات' });
  if (s.sumDone >= 8) b.push({ icon: '🎯', label: 'دقة التلخيص' });
  if (s.points >= 150) b.push({ icon: '⚡', label: 'طاقة عالية' });
  if (rank <= 3) b.push({ icon: '🏆', label: 'منصة التتويج' });
  if ((s.purchases || []).length > 0) b.push({ icon: '🛍️', label: 'مشتري ذكي' });
  if (s.archived) b.push({ icon: '📦', label: 'مؤرشف' });
  return b;
}

/* ---------- Logs ---------- */
// إضافة عملية إلى سجل العمليات (الحد الأقصى 300)
export function pushLog(student, requested, actual, reason) {
  state.logs.unshift({
    id: uid(), studentId: student.id, studentName: student.name,
    requested, actual, reason: String(reason || ''), time: Date.now()
  });
  if (state.logs.length > 300) state.logs.length = 300;
}

/* ---------- Points Engine ---------- */
// تطبيق تغيير نقاط على طالب مع منع الرصيد السالب وتسجيل العملية
function applyPointsToStudent(student, requestedDelta, reason) {
  let actualDelta = requestedDelta;
  let clampedMsg = '';
  if (requestedDelta < 0) {
    const before = student.points;
    const abs = Math.abs(requestedDelta);
    if (before <= 0) {
      actualDelta = 0;
      clampedMsg = ` (رصيد ${student.name} صفر)`;
    } else if (abs > before) {
      actualDelta = -before;
      clampedMsg = ` (معاه ${before} بس، اتخصم ${before} من ${abs})`;
      student.points = 0;
    } else {
      student.points = before + requestedDelta;
    }
  } else {
    student.points += requestedDelta;
  }
  if (actualDelta !== 0 || requestedDelta === 0) {
    pushLog(student, requestedDelta, actualDelta, reason);
  }
  return { actualDelta, clampedMsg };
}

// إضافة/خصم نقاط لطالب واحد
export function addPoints(id, delta, reason = '') {
  const s = findStudent(id);
  if (!s) return null;
  const oldTop = getTopStudentId();
  snapshotState();
  const { actualDelta, clampedMsg } = applyPointsToStudent(
    s, Number(delta) || 0, reason || (delta >= 0 ? 'إضافة نقاط' : 'خصم نقاط')
  );
  saveState();
  const newTop = getTopStudentId();
  return {
    student: s, actualDelta, clampedMsg,
    newTopStudent: oldTop && newTop && oldTop !== newTop ? findStudent(newTop) : null
  };
}

// إضافة نقاط لمجموعة مع Snapshot واحد — يتجاهل المعرفات المكررة/غير الموجودة
export function bulkAddPoints(studentIds, delta, reason = '') {
  const seen = new Set();
  const valid = [];
  for (const id of studentIds) {
    const key = String(id);
    if (seen.has(key)) continue;
    seen.add(key);
    if (findStudent(id)) valid.push(id);
  }
  if (!valid.length) return { count: 0, totalActual: 0, clampedCount: 0, newTopStudent: null };

  const oldTop = getTopStudentId();
  snapshotState();
  let totalActual = 0, clampedCount = 0, modifiedCount = 0;
  for (const id of valid) {
    const s = findStudent(id);
    if (!s) continue;
    const { actualDelta, clampedMsg } = applyPointsToStudent(s, delta, reason);
    if (actualDelta !== 0) { totalActual += actualDelta; modifiedCount++; }
    if (clampedMsg) clampedCount++;
  }
  saveState();
  const newTop = getTopStudentId();
  return {
    count: modifiedCount, totalActual, clampedCount,
    newTopStudent: oldTop && newTop && oldTop !== newTop ? findStudent(newTop) : null
  };
}

// تطبيق تعديلات مخصصة (قيم مختلفة) دفعة واحدة
export function bulkApplyCustomDeltas(entries, reason = 'تعديل مخصص') {
  const valid = entries.filter(e => Number(e.delta) !== 0 && findStudent(e.id));
  if (!valid.length) return { count: 0 };
  const oldTop = getTopStudentId();
  snapshotState();
  valid.forEach(({ id, delta }) => {
    const s = findStudent(id);
    if (s) applyPointsToStudent(s, Number(delta), reason);
  });
  saveState();
  const newTop = getTopStudentId();
  return {
    count: valid.length,
    newTopStudent: oldTop && newTop && oldTop !== newTop ? findStudent(newTop) : null
  };
}

/* ---------- Attendance Engine ---------- */
export const STATUS_PENALTY = { present: 0, absent: 10, late: 3, excused: 0 };

export function attLabel(st) {
  return st === 'present' ? 'حاضر ✅' : st === 'absent' ? 'غايب ❌'
       : st === 'late' ? 'متأخر ⏰' : st === 'excused' ? 'إذن 📝' : 'غير محدد';
}
export function attIcon(st) {
  return st === 'present' ? '✅' : st === 'absent' ? '❌'
       : st === 'late' ? '⏰' : st === 'excused' ? '📝' : '-';
}

// إحصائيات حضور الطالب خلال 8 حصص
export function getAttendanceStats(s) {
  const total = state.totalSessions || TOTAL_SESSIONS;
  let present = 0, absent = 0, late = 0, excused = 0;
  for (let i = 1; i <= total; i++) {
    const st = s.attendance?.[i];
    if (st === 'present') present++;
    else if (st === 'absent') absent++;
    else if (st === 'late') late++;
    else if (st === 'excused') excused++;
  }
  const pct = Math.round(((present + late * 0.5) / total) * 100);
  return { present, absent, late, excused, total, pct };
}

export function hasConsecutiveAbsences(s) {
  const total = state.totalSessions || TOTAL_SESSIONS;
  for (let i = 1; i < total; i++) {
    if (s.attendance?.[i] === 'absent' && s.attendance?.[i + 1] === 'absent') return true;
  }
  return false;
}

/**
 * المحرك الأساسي للحضور:
 * 1) يسترجع الخصم السابق المسجل في attendanceDeducted (المبلغ الفعلي)
 * 2) يطبق الخصم الجديد مع منع الرصيد السالب (actualDeducted = min(penalty, points))
 * 3) يسجل القيم الفعلية في السجل
 * 4) يمنح بونص +20 لـ 8/8 مرة واحدة في الشهر (سياسة: يُمنح مرة واحدة ولا يُسحب)
 */
function applyAttendanceCore(s, session, newStatus) {
  s.attendance = s.attendance || {};
  s.attendanceDeducted = s.attendanceDeducted || {};
  const oldStatus = s.attendance[session] || null;
  if (oldStatus === newStatus) return { changed: false, delta: 0, bonusGiven: false };

  let delta = 0;

  // 1) استرجاع الخصم السابق (القيمة الفعلية)
  const oldDeducted = Number(s.attendanceDeducted[session]) || 0;
  if (oldDeducted > 0) {
    s.points += oldDeducted;
    delta += oldDeducted;
  }

  // 2) تطبيق الخصم الجديد (clamped)
  const penalty = STATUS_PENALTY[newStatus] || 0;
  let newDeducted = 0;
  if (penalty > 0) {
    newDeducted = Math.min(penalty, s.points);
    s.points -= newDeducted;
    delta -= newDeducted;
  }

  // 3) تحديث الحالة
  if (newStatus === null) {
    delete s.attendance[session];
    delete s.attendanceDeducted[session];
  } else {
    s.attendance[session] = newStatus;
    if (newDeducted > 0) s.attendanceDeducted[session] = newDeducted;
    else delete s.attendanceDeducted[session];
  }

  // 4) تسجيل العملية
  let reason = '';
  if (newStatus === 'absent') reason = `غياب حصة ${session}`;
  else if (newStatus === 'late') reason = `تأخير حصة ${session}`;
  else if (newStatus === 'present') reason = oldStatus ? `تعديل حصة ${session} إلى حاضر` : `حضور حصة ${session}`;
  else if (newStatus === 'excused') reason = `إذن حصة ${session}`;
  else reason = `حذف تسجيل حصة ${session}`;

  if (delta !== 0) pushLog(s, delta, delta, `${reason} (${delta > 0 ? '+' : ''}${delta})`);
  else pushLog(s, 0, 0, reason);

  // 5) بونص الحضور المثالي (سياسة: مرة واحدة في الشهر ولا يُسحب)
  let bonusGiven = false;
  const stats = getAttendanceStats(s);
  if (stats.present === stats.total && !s.monthlyFullBonusGiven) {
    s.points += 20;
    s.monthlyFullBonusGiven = true;
    pushLog(s, 20, 20, 'بونص حضور مثالي 8/8 حصص');
    bonusGiven = true;
  }

  return { changed: true, delta, bonusGiven };
}

// تغيير حالة حضور طالب واحد
export function updateSingleAttendance(studentId, session, status) {
  const s = findStudent(studentId);
  if (!s) return null;
  snapshotState();
  const res = applyAttendanceCore(s, Number(session), status);
  if (!res.changed) return { student: s, ...res };
  saveState();
  return { student: s, ...res };
}

// تحضير كل طلاب مجموعة (أو الكل) كـ «حاضر» — يعالج الحالات السابقة بدقة
export function markAllPresentForSession(session, groupVal) {
  const targets = getActiveStudents().filter(s => groupVal === 'all' || s.group === Number(groupVal));
  if (!targets.length) return { count: 0, changedCount: 0, bonusCount: 0 };
  snapshotState();
  let changedCount = 0, bonusCount = 0;
  targets.forEach(s => {
    const res = applyAttendanceCore(s, Number(session), 'present');
    if (res.changed) changedCount++;
    if (res.bonusGiven) bonusCount++;
  });
  saveState();
  return { count: targets.length, changedCount, bonusCount };
}

// تدوير حالة الحضور بالضغط على خلية المصفوفة
export function cycleAttendanceStatus(studentId, session) {
  const s = findStudent(studentId);
  if (!s) return null;
  const order = [null, 'present', 'absent', 'late', 'excused'];
  const cur = s.attendance?.[session] || null;
  const next = order[(order.indexOf(cur) + 1) % order.length];
  return updateSingleAttendance(studentId, session, next);
}

/* ---------- Students: Add / Archive / Restore ---------- */
export function addNewStudent(name, group) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return { ok: false, error: 'اكتب اسم الطالب' };
  const g = [1, 2, 3, 4].includes(Number(group)) ? Number(group) : 1;
  // منع التكرار داخل نفس المجموعة
  const dup = state.students.some(s => !s.archived && s.group === g && s.name.trim() === trimmed);
  if (dup) return { ok: false, error: `فيه طالب بنفس الاسم في المجموعة ${g}` };

  snapshotState();
  const student = normalizeStudent({
    id: uid(), name: trimmed, group: g, points: 0,
    hwDone: 0, hwTotal: 10, sumDone: 0, sumTotal: 10, streak: 0,
    archived: false, purchases: [], paymentHistory: [],
    attendance: {}, attendanceDeducted: {},
    subscription: { due: state.defaultSubscription || DEFAULT_SUBSCRIPTION, paid: 0, status: 'unpaid', method: '', paidDate: '', note: '' }
  }, state.defaultSubscription);
  state.students.push(student);
  saveState();
  return { ok: true, student };
}

export function archiveStudent(id) {
  const s = findStudent(id);
  if (!s || s.archived) return null;
  snapshotState();
  s.archived = true;
  saveState();
  return s;
}

export function restoreStudent(id) {
  const s = findStudent(id);
  if (!s || !s.archived) return null;
  snapshotState();
  s.archived = false;
  saveState();
  return s;
}

/* ---------- Homework ---------- */
export function addGroupHomework(group) {
  const targets = getActiveStudents().filter(s => s.group === Number(group));
  if (!targets.length) return { count: 0, sample: null };
  snapshotState();
  targets.forEach(s => { s.hwTotal += 1; });
  saveState();
  return { count: targets.length, sample: targets[0] };
}

export function addHomeworkToStudent(id) {
  const s = findStudent(id);
  if (!s) return null;
  snapshotState();
  s.hwTotal += 1;
  saveState();
  return s;
}

export function markHomeworkDone(id) {
  const s = findStudent(id);
  if (!s) return { ok: false, reason: 'not_found' };
  if (s.hwDone >= s.hwTotal) return { ok: false, reason: 'all_done', student: s };
  snapshotState();
  s.hwDone += 1;
  pushLog(s, 0, 0, `تسليم واجب (${s.hwDone}/${s.hwTotal})`);
  saveState();
  return { ok: true, student: s };
}

/* ---------- Payments ---------- */
export function recalcSubscriptionStatus(s) {
  const sub = s.subscription || { due: 0, paid: 0 };
  if (!sub.due) sub.status = 'paid';
  else if (sub.paid >= sub.due) sub.status = 'paid';
  else if (sub.paid > 0) sub.status = 'partial';
  else sub.status = 'unpaid';
  s.subscription = sub;
}

/**
 * حفظ دفع اشتراك — سياسة: لو المدفوع أكبر من المطلوب يتم قصّه للمطلوب
 * ويُسجل التنبيه في الملاحظة + سجل الدفعات paymentHistory يحفظ كل دفعة على حدة
 */
export function saveStudentPayment(studentId, due, paid, method, note) {
  const s = findStudent(studentId);
  if (!s) return { ok: false, error: 'الطالب غير موجود' };

  const dueN = Math.max(0, Number(due) || 0);
  const paidReq = Math.max(0, Number(paid) || 0);
  let paidActual = paidReq;
  let noteFinal = String(note || '').trim();

  if (dueN > 0 && paidReq > dueN) {
    paidActual = dueN;
    noteFinal = (noteFinal ? noteFinal + ' ' : '') + `(طُلب ${paidReq}، الحد الأقصى ${dueN})`;
  }

  const prevPaid = Math.max(0, Number(s.subscription?.paid) || 0);
  const paidDelta = paidActual - prevPaid;
  const today = new Date().toLocaleDateString('ar-EG');

  snapshotState();
  s.subscription = {
    due: dueN, paid: paidActual,
    method: String(method || '').slice(0, 50),
    note: noteFinal.slice(0, 200),
    paidDate: today, status: 'unpaid'
  };
  recalcSubscriptionStatus(s);

  // حفظ كل دفعة في سجل الدفعات
  if (paidDelta !== 0) {
    s.paymentHistory = s.paymentHistory || [];
    s.paymentHistory.push({
      amount: paidDelta,
      totalAfter: paidActual,
      method: s.subscription.method,
      date: today,
      note: noteFinal
    });
    pushLog(s, 0, 0, `دفع ${paidDelta} ج (إجمالي ${paidActual} من ${dueN}) — ${s.subscription.method}`);
  } else {
    pushLog(s, 0, 0, 'تحديث بيانات الاشتراك (بدون تغيير المدفوع)');
  }

  saveState();
  return { ok: true, student: s };
}

export function saveDefaultSubscriptionValue(val) {
  const v = Math.max(0, Number(val) || DEFAULT_SUBSCRIPTION);
  snapshotState();
  state.defaultSubscription = v;
  saveState();
  return v;
}

/* ---------- Monthly Rollover ---------- */
export function confirmMonthlyRollover(newLabel) {
  snapshotState();
  const archive = {
    id: uid(),
    monthLabel: state.currentMonth.label,
    archivedAt: new Date().toLocaleString('ar-EG'),
    totalSessions: state.totalSessions,
    students: state.students.map(s => ({
      id: s.id, name: s.name, group: s.group,
      attendance: { ...(s.attendance || {}) },
      subscription: {
        due: s.subscription?.due || 0,
        paid: s.subscription?.paid || 0
      },
      pointsAtArchive: s.points
    }))
  };

  state.monthlyArchives.unshift(archive);
  state.totalSessions = TOTAL_SESSIONS;
  state.currentMonth = { id: 'month-' + uid(), label: String(newLabel || 'شهر جديد').slice(0, 50), totalSessions: TOTAL_SESSIONS };

  state.students.forEach(s => {
    s.attendance = {};
    s.attendanceDeducted = {};
    s.subscription = {
      due: state.defaultSubscription || DEFAULT_SUBSCRIPTION,
      paid: 0, status: 'unpaid', method: '', paidDate: '', note: ''
    };
    s.monthlyFullBonusGiven = false;
  });

  saveState();
  return archive;
}

/* ---------- Shop & Wheel ---------- */
export function setShopStudent(id) {
  state.activeShopStudent = Number(id);
  saveState();
}

export function buyShopItem(itemId) {
  const item = state.shop.find(i => i.id === itemId);
  if (!item) return { ok: false, reason: 'not_found' };
  const cost = Number(item.cost);
  if (!Number.isFinite(cost) || cost < 0) return { ok: false, reason: 'invalid_cost' };

  const s = findStudent(state.activeShopStudent);
  if (!s) return { ok: false, reason: 'not_found' };
  if (s.points < cost) return { ok: false, reason: 'insufficient', student: s };

  snapshotState();
  s.points -= cost;
  const code = 'CP-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  s.purchases = s.purchases || [];
  s.purchases.push({ name: item.name, cost, code, date: new Date().toLocaleDateString('ar-EG') });
  pushLog(s, -cost, -cost, `شراء من المتجر: ${item.name} (${code})`);
  saveState();
  return { ok: true, code, student: s, item };
}

export function setWheelStudent(id) {
  state.activeWheelStudent = Number(id);
  saveState();
}

/* ---------- Rules & Rewards ---------- */
export function addRuleItem(reason, points) {
  const r = String(reason || '').trim().slice(0, 100);
  const p = Number(points);
  if (!r) return { ok: false, error: 'السبب مطلوب' };
  if (!Number.isFinite(p) || p === 0) return { ok: false, error: 'النقاط لازم رقم غير صفر' };
  if (Math.abs(p) > 1000) return { ok: false, error: 'النقاط لازم بين -1000 و 1000' };

  snapshotState();
  state.rules.push({ reason: r, points: p });
  saveState();
  return { ok: true };
}

export function deleteRuleItem(idx) {
  const i = Number(idx);
  if (!Number.isInteger(i) || i < 0 || i >= state.rules.length) return false;
  snapshotState();
  state.rules.splice(i, 1);
  saveState();
  return true;
}

export function saveRewardsConfig(r1, r2, r3) {
  const val = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fb;
  };
  snapshotState();
  state.rewards.first = val(r1, 500);
  state.rewards.second = val(r2, 300);
  state.rewards.third = val(r3, 100);
  saveState();
  return { ok: true };
}