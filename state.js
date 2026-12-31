// ==========================================
// State & Storage — إدارة البيانات والحفظ والتحقق والتراجع
// ==========================================

import { uid, showToast } from './utils.js';

export const STORAGE_KEY = 'centerplus_v9';
export const DEFAULT_SUBSCRIPTION = 300;
export const TOTAL_SESSIONS = 8;

export const WHEEL_SEGMENTS = [
  { label: '+5', pts: 5, color: '#22c55e' },
  { label: '+10', pts: 10, color: '#3b82f6' },
  { label: '+15', pts: 15, color: '#8b5cf6' },
  { label: '🎁 +25', pts: 25, color: '#ec4899' },
  { label: '+5', pts: 5, color: '#06b6d4' },
  { label: 'لا شيء', pts: 0, color: '#64748b' },
  { label: '+20', pts: 20, color: '#f59e0b' },
  { label: '+10', pts: 10, color: '#14b8a6' }
];
export const SEG = 360 / WHEEL_SEGMENTS.length;

const ATT_VALUES = new Set(['present', 'absent', 'late', 'excused']);
const GROUP_VALUES = new Set([1, 2, 3, 4]);

const BASE_STUDENTS = [
  { id: 1,  name: "أحمد محمد",       group: 1, points: 185, hwDone: 9, hwTotal: 10, sumDone: 8, sumTotal: 10, streak: 5 },
  { id: 2,  name: "يوسف خالد",       group: 1, points: 172, hwDone: 8, hwTotal: 10, sumDone: 7, sumTotal: 10, streak: 3 },
  { id: 3,  name: "محمد علي",        group: 1, points: 160, hwDone: 7, hwTotal: 10, sumDone: 8, sumTotal: 10, streak: 2 },
  { id: 4,  name: "عبدالله محمود",   group: 1, points: 155, hwDone: 8, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 4 },
  { id: 5,  name: "مروان طارق",      group: 1, points: 140, hwDone: 6, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 2 },
  { id: 6,  name: "حمزة أشرف",       group: 1, points: 118, hwDone: 5, hwTotal: 10, sumDone: 5, sumTotal: 10, streak: 1 },
  { id: 7,  name: "عمر أشرف",        group: 2, points: 178, hwDone: 9, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 4 },
  { id: 8,  name: "زياد مصطفى",      group: 2, points: 165, hwDone: 7, hwTotal: 10, sumDone: 7, sumTotal: 10, streak: 3 },
  { id: 9,  name: "كريم حاتم",       group: 2, points: 152, hwDone: 8, hwTotal: 10, sumDone: 5, sumTotal: 10, streak: 2 },
  { id: 10, name: "طه إبراهيم",      group: 2, points: 134, hwDone: 6, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 2 },
  { id: 11, name: "أنس سامي",        group: 2, points: 110, hwDone: 5, hwTotal: 10, sumDone: 4, sumTotal: 10, streak: 1 },
  { id: 12, name: "يحيى شريف",       group: 2, points: 95,  hwDone: 4, hwTotal: 10, sumDone: 4, sumTotal: 10, streak: 1 },
  { id: 13, name: "محمود عبدالرحمن", group: 3, points: 190, hwDone: 10, hwTotal: 10, sumDone: 9, sumTotal: 10, streak: 6 },
  { id: 14, name: "مصطفى حسين",      group: 3, points: 168, hwDone: 8, hwTotal: 10, sumDone: 7, sumTotal: 10, streak: 3 },
  { id: 15, name: "آدم وليد",        group: 3, points: 148, hwDone: 7, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 2 },
  { id: 16, name: "سيف أحمد",        group: 3, points: 130, hwDone: 6, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 1 },
  { id: 17, name: "رامي ياسر",       group: 3, points: 105, hwDone: 5, hwTotal: 10, sumDone: 5, sumTotal: 10, streak: 1 },
  { id: 18, name: "معاذ صلاح",       group: 3, points: 88,  hwDone: 4, hwTotal: 10, sumDone: 3, sumTotal: 10, streak: 0 },
  { id: 19, name: "خالد منصور",      group: 4, points: 175, hwDone: 9, hwTotal: 10, sumDone: 8, sumTotal: 10, streak: 4 },
  { id: 20, name: "إسلام عادل",      group: 4, points: 162, hwDone: 8, hwTotal: 10, sumDone: 7, sumTotal: 10, streak: 3 },
  { id: 21, name: "فارس عمرو",       group: 4, points: 144, hwDone: 7, hwTotal: 10, sumDone: 6, sumTotal: 10, streak: 2 },
  { id: 22, name: "بلال نبيل",       group: 4, points: 125, hwDone: 6, hwTotal: 10, sumDone: 5, sumTotal: 10, streak: 2 },
  { id: 23, name: "سليم رضا",        group: 4, points: 102, hwDone: 5, hwTotal: 10, sumDone: 4, sumTotal: 10, streak: 1 },
  { id: 24, name: "نوح هاني",        group: 4, points: 84,  hwDone: 4, hwTotal: 10, sumDone: 4, sumTotal: 10, streak: 1 },
  { id: 25, name: "زين مجدي",        group: 4, points: 70,  hwDone: 3, hwTotal: 10, sumDone: 3, sumTotal: 10, streak: 0 }
];

function makeStudent(base) {
  return {
    archived: false, purchases: [], paymentHistory: [],
    attendance: {}, attendanceDeducted: {},
    subscription: { due: DEFAULT_SUBSCRIPTION, paid: 0, status: 'unpaid', method: '', paidDate: '', note: '' },
    monthlyFullBonusGiven: false,
    ...base
  };
}

export const DEFAULT_STATE = {
  theme: 'dark', soundOn: true,
  rewards: { first: 500, second: 300, third: 100 },
  activeShopStudent: 1, activeWheelStudent: 1, activeProfileId: 1,
  totalSessions: TOTAL_SESSIONS, defaultSubscription: DEFAULT_SUBSCRIPTION,
  currentMonth: { id: '2026-12', label: 'ديسمبر 2026', totalSessions: TOTAL_SESSIONS },
  monthlyArchives: [],
  students: BASE_STUDENTS.map(makeStudent),
  rules: [
    { reason: "حل الواجب", points: 5 },
    { reason: "عمل التلخيص", points: 10 },
    { reason: "مشاركة / إجابة مميزة", points: 5 },
    { reason: "سلوك جيد / موقف إيجابي", points: 5 },
    { reason: "عدم حل الواجب", points: -5 },
    { reason: "عدم عمل التلخيص", points: -10 },
    { reason: "غياب", points: -10 },
    { reason: "تأخير عن الحصة", points: -3 }
  ],
  shop: [
    { id: 'disc50', name: 'خصم 50% على المصاريف', cost: 500, icon: '🏷️', desc: 'كود خصم خاص' },
    { id: 'freebook', name: 'مذكرة مجانية', cost: 300, icon: '📘', desc: 'أي مذكرة من المركز' },
    { id: 'nowh', name: 'صفر واجب ليوم', cost: 200, icon: '🎫', desc: 'إعفاء من واجب واحد' },
    { id: 'ask', name: 'حق الاستعانة بالمدرس', cost: 150, icon: '❓', desc: 'سؤال مباشر إضافي' },
    { id: 'snack', name: 'حلاوة الحصة', cost: 100, icon: '🍬', desc: 'هدية صغيرة' },
    { id: 'sticker', name: 'ستيكر تحفيزي', cost: 50, icon: '⭐', desc: 'ملصق نجاح' }
  ],
  logs: []
};

/* ---------- Validation Helpers ---------- */
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const toNum = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
const toNonNeg = (v, fb = 0) => Math.max(0, toNum(v, fb));

// تطبيع طالب كامل مع حماية الأنواع وضبط الحدود
export function normalizeStudent(s, defaultSub = DEFAULT_SUBSCRIPTION) {
  s = isObj(s) ? s : {};
  const attendance = {};
  const attendanceDeducted = {};
  if (isObj(s.attendance)) {
    for (let i = 1; i <= TOTAL_SESSIONS; i++) {
      const val = s.attendance[i];
      if (ATT_VALUES.has(val)) attendance[i] = val;
    }
  }
  // نستخدم attendanceDeducted فقط للبيانات الجديدة (v9+) — البيانات القديمة لا تُسترجع نقاطها تلقائياً
  if (isObj(s.attendanceDeducted)) {
    for (const k of Object.keys(s.attendanceDeducted)) {
      const v = Math.min(10, toNonNeg(s.attendanceDeducted[k]));
      if (v > 0) attendanceDeducted[k] = v;
    }
  }

  const due = toNonNeg(s.subscription?.due, defaultSub);
  const paid = toNonNeg(s.subscription?.paid, 0);
  let status = 'unpaid';
  if (!due || paid >= due) status = 'paid';
  else if (paid > 0) status = 'partial';

  const hwTotal = toNonNeg(s.hwTotal, 10);
  const hwDone = Math.min(hwTotal, toNonNeg(s.hwDone, 0));
  const sumTotal = toNonNeg(s.sumTotal, 10);
  const sumDone = Math.min(sumTotal, toNonNeg(s.sumDone, 0));

  return {
    id: Number.isFinite(Number(s.id)) ? Number(s.id) : uid(),
    name: String(s.name ?? '').trim().slice(0, 100) || 'طالب بدون اسم',
    group: GROUP_VALUES.has(Number(s.group)) ? Number(s.group) : 1,
    points: toNonNeg(s.points, 0),
    hwDone, hwTotal, sumDone, sumTotal,
    streak: toNonNeg(s.streak, 0),
    archived: Boolean(s.archived),
    purchases: Array.isArray(s.purchases) ? s.purchases.slice(0, 100) : [],
    paymentHistory: Array.isArray(s.paymentHistory) ? s.paymentHistory.slice(0, 200) : [],
    attendance, attendanceDeducted,
    subscription: {
      due, paid, status,
      method: String(s.subscription?.method ?? '').slice(0, 50),
      paidDate: String(s.subscription?.paidDate ?? '').slice(0, 50),
      note: String(s.subscription?.note ?? '').slice(0, 200)
    },
    monthlyFullBonusGiven: Boolean(s.monthlyFullBonusGiven)
  };
}

// دمج وتطبيع الحالة الكاملة مع الافتراضيات
function normalizeState(raw) {
  const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
  if (!isObj(raw)) return base;
  const defaultSub = toNonNeg(raw.defaultSubscription, DEFAULT_SUBSCRIPTION) || DEFAULT_SUBSCRIPTION;

  // تطبيع الأرشيف الشهري بحماية من البيانات الناقصة
  const archives = Array.isArray(raw.monthlyArchives)
    ? raw.monthlyArchives
        .filter(a => isObj(a) && Array.isArray(a.students))
        .map(a => ({
          id: a.id ?? uid(),
          monthLabel: String(a.monthLabel ?? 'شهر مؤرشف'),
          archivedAt: String(a.archivedAt ?? ''),
          totalSessions: toNonNeg(a.totalSessions, TOTAL_SESSIONS),
          students: a.students.map(st => ({
            id: Number(st?.id) || uid(),
            name: String(st?.name ?? ''),
            group: GROUP_VALUES.has(Number(st?.group)) ? Number(st.group) : 1,
            attendance: isObj(st?.attendance) ? { ...st.attendance } : {},
            subscription: {
              due: toNonNeg(st?.subscription?.due, 0),
              paid: toNonNeg(st?.subscription?.paid, 0)
            },
            pointsAtArchive: toNonNeg(st?.pointsAtArchive, 0)
          }))
        }))
    : [];

  const rules = Array.isArray(raw.rules)
    ? raw.rules.filter(r => isObj(r) && typeof r.reason === 'string' && Number.isFinite(Number(r.points)))
        .map(r => ({ reason: String(r.reason).slice(0, 100), points: toNum(r.points) }))
    : base.rules;

  const shop = Array.isArray(raw.shop)
    ? raw.shop.filter(i => isObj(i) && typeof i.id === 'string' && Number.isFinite(Number(i.cost)))
        .map(i => ({
          id: String(i.id), name: String(i.name ?? ''), icon: String(i.icon ?? '⭐'),
          desc: String(i.desc ?? ''), cost: toNonNeg(i.cost)
        }))
    : base.shop;

  return {
    ...base, ...raw,
    defaultSubscription: defaultSub,
    totalSessions: TOTAL_SESSIONS,
    theme: raw.theme === 'light' ? 'light' : 'dark',
    soundOn: raw.soundOn !== false,
    rewards: {
      first: toNonNeg(raw.rewards?.first, 500),
      second: toNonNeg(raw.rewards?.second, 300),
      third: toNonNeg(raw.rewards?.third, 100)
    },
    currentMonth: { ...base.currentMonth, ...(isObj(raw.currentMonth) ? raw.currentMonth : {}), totalSessions: TOTAL_SESSIONS },
    monthlyArchives: archives,
    rules, shop,
    logs: Array.isArray(raw.logs) ? raw.logs.filter(isObj).slice(0, 300) : [],
    students: Array.isArray(raw.students) && raw.students.length
      ? raw.students.map(s => normalizeStudent(s, defaultSub))
      : base.students
  };
}

/* ---------- Load / Save ---------- */
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
    return normalizeState(JSON.parse(raw));
  } catch { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
}

export const state = loadState();

// حفظ الحالة — يرجع false وبيظهر تنبيه للمستخدم عند الفشل
export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('[CenterPlus] Save failed:', err);
    try { showToast('⚠️ تم تنفيذ العملية لكن فشل الحفظ الدائم في المتصفح'); } catch {}
    return false;
  }
}

/* ---------- Undo Stack (multi-level) ---------- */
const MAX_UNDO = 20;
const undoStack = [];

const SNAPSHOT_FIELDS = [
  'students', 'logs', 'monthlyArchives', 'currentMonth',
  'totalSessions', 'defaultSubscription', 'rewards',
  'rules', 'shop', 'activeShopStudent', 'activeWheelStudent', 'activeProfileId'
];

// حفظ نسخة كاملة من الحالة قبل أي عملية قابلة للتراجع
export function snapshotState() {
  const snap = {};
  for (const k of SNAPSHOT_FIELDS) snap[k] = JSON.parse(JSON.stringify(state[k]));
  undoStack.push(snap);
  if (undoStack.length > MAX_UNDO) undoStack.shift();
}

// التراجع عن آخر عملية (يدعم التراجع المتعدد)
export function undoLastState() {
  if (!undoStack.length) return false;
  const snap = undoStack.pop();
  for (const k of SNAPSHOT_FIELDS) state[k] = snap[k];
  saveState();
  return true;
}

export function canUndo() { return undoStack.length > 0; }

/* ---------- Import Validation ---------- */
// التحقق العميق من صحة البيانات المستوردة
export function validateImportedState(parsed) {
  if (!isObj(parsed)) return { ok: false, error: 'الملف لا يحتوي على كائن JSON صالح' };
  if (!Array.isArray(parsed.students) || !parsed.students.length)
    return { ok: false, error: 'الملف لا يحتوي على قائمة طلاب' };

  const seen = new Set();
  for (const raw of parsed.students) {
    if (!isObj(raw)) return { ok: false, error: 'بيانات طالب غير صالحة' };
    if (typeof raw.name !== 'string' || !raw.name.trim())
      return { ok: false, error: 'يوجد طالب بدون اسم' };
    const pts = Number(raw.points);
    if (!Number.isFinite(pts) || pts < 0)
      return { ok: false, error: `نقاط الطالب «${raw.name}» غير صالحة` };
    // ضمان تفرد المعرفات
    let id = Number(raw.id);
    if (!Number.isFinite(id) || seen.has(id)) {
      id = uid();
      raw.id = id;
    }
    seen.add(id);
  }

  if (parsed.monthlyArchives && !Array.isArray(parsed.monthlyArchives))
    return { ok: false, error: 'أرشيف الشهور غير صالح' };
  if (parsed.rules && !Array.isArray(parsed.rules))
    return { ok: false, error: 'قواعد النقاط غير صالحة' };
  if (parsed.shop && !Array.isArray(parsed.shop))
    return { ok: false, error: 'بيانات المتجر غير صالحة' };

  return { ok: true, data: normalizeState(parsed) };
}

/* ---------- Export Backup ---------- */
// تنزيل نسخة احتياطية JSON من كل بيانات النظام
export function exportStateBackup() {
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `centerplus-backup-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // تأجيل إلغاء الرابط لضمان اكتمال التنزيل في كل المتصفحات
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch (err) {
    console.error('[CenterPlus] Export failed:', err);
    return false;
  }
}