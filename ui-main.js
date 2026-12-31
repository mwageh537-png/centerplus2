// ==========================================
// Main Views Renderer — عرض الشاشات الرئيسية
// مسؤول عن: الرئيسية، الطلاب، لوحة الشرف، النقاط السريعة، السجل، التقارير، القواعد، الملف الشخصي
// ==========================================

import { $, $$, escapeHtml, fmtTime, animateNum } from './utils.js';
import { state, saveState } from './state.js';
import {
  getActiveStudents,
  getArchivedStudents,
  getSortedStudents,
  findStudent,
  getBadges,
  getAttendanceStats,
  hasConsecutiveAbsences
} from './logic.js';

let currentGroupFilter = 'all';
let groupsChart = null;
let radarChart = null;

/* ================= Dashboard ================= */

// عرض لوحة التحكم الرئيسية (الإحصائيات + التنبيه الذكي + كارت الاقتراح + أكثر الطلاب + سباق المجموعات)
export function renderDashboard() {
  const active = getActiveStudents();
  const sorted = getSortedStudents();
  const total = active.length;
  const avg = total ? Math.round(active.reduce((a, b) => a + b.points, 0) / total) : 0;
  const hwAvg = total
    ? Math.round(active.reduce((a, b) => a + (b.hwTotal ? b.hwDone / b.hwTotal : 0), 0) / total * 100)
    : 0;

  animateNum($('#stat-total'), total);
  animateNum($('#stat-avg'), avg);
  animateNum($('#stat-completion'), hwAvg);
  $('#stat-completion').innerText = hwAvg + '%';
  $('#stat-top').innerText = sorted[0]?.name || '-';

  renderSmartAbsenceAlert(active);
  renderInsight(sorted, avg);
  renderTopList(sorted);
  renderGroupBattle(active);
}

// تنبيه الطلاب الذين غابوا حصتين متتاليتين ولم يسددوا الاشتراك
function renderSmartAbsenceAlert(activeList) {
  const box = $('#absence-alert-card');
  if (!box) return;
  const flagged = activeList.filter(s =>
    (s.subscription?.status || 'unpaid') !== 'paid' && hasConsecutiveAbsences(s)
  );
  if (!flagged.length) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="alert-head">
      <i class="fa-solid fa-triangle-exclamation"></i>
      <span>تنبيه متابعة (${flagged.length} طالب): غاب حصتين متتاليتين ولم يسدد الاشتراك</span>
    </div>
    ${flagged.map(s => {
      const sub = s.subscription || { due: 0, paid: 0 };
      const rem = Math.max(0, (sub.due || 0) - (sub.paid || 0));
      return `<div class="alert-row">
        <div><strong>${escapeHtml(s.name)}</strong> — المجموعة ${s.group} • متبقي: <b>${rem} ج</b></div>
        <div>
          <button class="mini-btn warn" onclick="sendAbsencePaymentWhatsApp(${s.id})"><i class="fa-brands fa-whatsapp"></i> واتساب</button>
          <button class="mini-btn" onclick="openPaymentModal(${s.id})">تسجيل دفع</button>
        </div>
      </div>`;
    }).join('')}`;
}

// كارت الاقتراح الذكي (تحفيز المتصدر أو المتراجع)
function renderInsight(sorted, avg) {
  const box = $('#insight-card');
  if (!box) return;
  const active = getActiveStudents();
  if (!active.length) { box.innerHTML = ''; return; }

  const top = sorted[0];
  const low = [...active].sort((a, b) => a.points - b.points)[0];
  let msg = `متوسط نقاط الفصل <b>${avg}</b> نقطة. استمر في المتابعة!`;
  let actionBtn = '';

  if (top && top.points > avg * 1.5) {
    msg = `الطالب <b>${escapeHtml(top.name)}</b> متصدر بفارق كبير (${top.points} نقطة). ممكن تمنحه تحفيز إضافي؟`;
    actionBtn = `<button class="btn btn-primary" onclick="quickAddPoints(${top.id},5,'تحفيز المتصدر')">+5 تحفيز</button>`;
  } else if (low && low.points < avg * 0.6) {
    msg = `الطالب <b>${escapeHtml(low.name)}</b> نقاطه أقل من المتوسط. تقترح نبعتله تحفيز سريع؟`;
    actionBtn = `<button class="btn btn-primary" onclick="quickAddPoints(${low.id},5,'تحفيز المتراجع')">+5 تحفيز</button>`;
  }
  box.innerHTML = `<div class="insight-icon">🧠</div><div>${msg}</div>${actionBtn}`;
}

// قائمة أكثر 5 طلاب نشاطاً
function renderTopList(sorted) {
  const el = $('#dashboard-top-list');
  if (!el) return;
  el.innerHTML = sorted.slice(0, 5).map((s, i) => `
    <div class="top-list-item">
      <div class="rank-medal ${i === 0 ? 'g1' : i === 1 ? 'g2' : i === 2 ? 'g3' : ''}">${i + 1}</div>
      <div class="name">${escapeHtml(s.name)}</div>
      <span class="points-badge">${s.points} نقطة</span>
    </div>`).join('') || `<div class="muted">لا يوجد طلاب نشطون</div>`;
}

// شريط سباق متوسط النقاط بين المجموعات الأربع
function renderGroupBattle(active) {
  const el = $('#group-battle');
  if (!el) return;
  const colors = ['#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6'];
  const avgs = [1, 2, 3, 4].map(g => {
    const gs = active.filter(s => s.group === g);
    return gs.length ? Math.round(gs.reduce((a, b) => a + b.points, 0) / gs.length) : 0;
  });
  const maxAvg = Math.max(...avgs, 1);
  el.innerHTML = avgs.map((v, i) => `
    <div class="battle-row">
      <div class="battle-label"><span>المجموعة ${i + 1}</span><strong>${v} نقطة</strong></div>
      <div class="battle-track">
        <div class="battle-fill" style="width:${Math.round(v / maxAvg * 100)}%; background:${colors[i]}"></div>
      </div>
    </div>`).join('');
}

/* ================= Students View ================= */

// تغيير فلتر المجموعة (all / 1..4 / archived)
export function filterGroup(g, btn) {
  currentGroupFilter = g;
  $$('#group-filters button').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderStudents();
}

// عرض جدول الطلاب مع ملخص العدد + فلاتر المجموعة + أزرار الإجراءات
export function renderStudents() {
  const summary = $('#students-summary');
  if (summary) {
    const activeCount = getActiveStudents().length;
    const archivedCount = getArchivedStudents().length;
    const groupsCount = new Set(getActiveStudents().map(s => s.group)).size;
    summary.innerHTML = `
      <span>👥 ${activeCount} طالب نشط</span><span class="dot">•</span>
      <span>📚 ${groupsCount} مجموعات</span><span class="dot">•</span>
      <span>📦 ${archivedCount} مؤرشفين</span>`;
  }

  const q = ($('#student-search')?.value || '').trim();
  const tbody = $('#students-tbody');
  if (!tbody) return;

  const filtered = state.students.filter(s => {
    if (currentGroupFilter === 'archived') return s.archived && s.name.includes(q);
    return !s.archived
      && (currentGroupFilter === 'all' || s.group === currentGroupFilter)
      && s.name.includes(q);
  }).sort((a, b) => b.points - a.points);

  if (currentGroupFilter === 'archived') {
    tbody.innerHTML = filtered.map(s => `
      <tr>
        <td>-</td>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td>المجموعة ${s.group}</td>
        <td><span class="points-badge">${s.points}</span></td>
        <td>${s.hwDone}/${s.hwTotal}</td>
        <td>
          <button class="mini-btn restore" onclick="restoreStudentAction(${s.id})"><i class="fa-solid fa-rotate-right"></i> استرجاع</button>
          <button class="mini-btn" onclick="viewStudentProfile(${s.id})">تفاصيل</button>
        </td>
      </tr>`).join('') || `<tr><td colspan="6">لا يوجد طلاب مؤرشفين</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((s, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${escapeHtml(s.name)}</strong></td>
      <td>المجموعة ${s.group}</td>
      <td><span class="points-badge">${s.points}</span></td>
      <td>${s.hwDone}/${s.hwTotal}</td>
      <td>
        <button class="mini-btn plus" onclick="quickAddPoints(${s.id},5,'سريع')">+5</button>
        <button class="mini-btn minus" onclick="quickAddPoints(${s.id},-5,'سريع')">-5</button>
        <button class="mini-btn" title="إضافة واجب (يزيد الإجمالي)" onclick="addHomeworkAction(${s.id})">➕ واجب</button>
        <button class="mini-btn plus" title="تسليم واجب" onclick="markHomeworkAction(${s.id})">✅ تسليم</button>
        <button class="mini-btn" onclick="viewStudentProfile(${s.id})">تفاصيل</button>
        <button class="mini-btn archive" title="أرشفة" onclick="archiveStudentAction(${s.id})"><i class="fa-solid fa-box-archive"></i></button>
      </td>
    </tr>`).join('') || `<tr><td colspan="6">لا يوجد طلاب مطابقون</td></tr>`;
}

/* ================= Leaderboard View ================= */

// عرض منصة التتويج (أعلى 3) + جدول الترتيب العام بالشارات
export function renderLeaderboard() {
  const sorted = getSortedStudents();
  const podium = $('#podium-container');
  if (podium) {
    podium.innerHTML = `
      <div class="podium-card second">
        <i class="fa-solid fa-medal" style="color:#94a3b8"></i>
        <h4>${escapeHtml(sorted[1]?.name || '-')}</h4>
        <span class="points-badge">${sorted[1]?.points || 0} نقطة</span>
      </div>
      <div class="podium-card first">
        <i class="fa-solid fa-crown" style="color:#f59e0b"></i>
        <h4>${escapeHtml(sorted[0]?.name || '-')}</h4>
        <span class="points-badge">${sorted[0]?.points || 0} نقطة</span>
      </div>
      <div class="podium-card third">
        <i class="fa-solid fa-award" style="color:#b45309"></i>
        <h4>${escapeHtml(sorted[2]?.name || '-')}</h4>
        <span class="points-badge">${sorted[2]?.points || 0} نقطة</span>
      </div>`;
  }

  const tbody = $('#leaderboard-tbody');
  if (tbody) {
    tbody.innerHTML = sorted.map((s, i) => {
      const badges = getBadges(s, i + 1)
        .map(b => `<span class="badge">${b.icon} ${escapeHtml(b.label)}</span>`)
        .join('');
      return `<tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td>المجموعة ${s.group}</td>
        <td><span class="points-badge">${s.points}</span></td>
        <td><div class="badges-row">${badges || '-'}</div></td>
      </tr>`;
    }).join('') || `<tr><td colspan="5">لا يوجد طلاب</td></tr>`;
  }
}

/* ================= Quick Points View ================= */

// عرض جدول النقاط السريعة (اختيار + تعديل مخصص)
export function renderQuickPoints() {
  const tbody = $('#quick-points-tbody');
  if (!tbody) return;
  tbody.innerHTML = getActiveStudents().map(s => `
    <tr>
      <td><input type="checkbox" class="student-check" value="${s.id}"></td>
      <td>${escapeHtml(s.name)}</td>
      <td>المجموعة ${s.group}</td>
      <td><span class="points-badge">${s.points}</span></td>
      <td><input type="number" id="direct-${s.id}" placeholder="+/-" style="width:80px;padding:6px;"></td>
      <td>
        <button class="mini-btn plus" onclick="quickAddPoints(${s.id},5,'سريع')">+5</button>
        <button class="mini-btn minus" onclick="quickAddPoints(${s.id},-5,'سريع')">-5</button>
      </td>
    </tr>`).join('') || `<tr><td colspan="6">لا يوجد طلاب نشطون</td></tr>`;
}

// تحديد/إلغاء تحديد كل الطلاب
export function toggleAllChecks(cb) {
  $$('.student-check').forEach(c => { c.checked = cb.checked; });
}

// إرجاع IDs الطلاب المحددين، أو كل الطلاب النشطين لو مفيش محدد
export function getSelectedOrAllIds() {
  const checked = $$('.student-check:checked').map(c => Number(c.value));
  return checked.length ? checked : getActiveStudents().map(s => s.id);
}

// تجميع قيم التعديل المخصص لكل طالب محدد
export function collectCustomDeltas() {
  const checked = $$('.student-check:checked');
  if (!checked.length) return { ok: false, msg: 'اختر طالباً واحداً على الأقل' };

  const entries = checked
    .map(chk => {
      const id = Number(chk.value);
      const delta = Number($(`#direct-${id}`)?.value || 0);
      return { id, delta };
    })
    .filter(e => e.delta !== 0);

  if (!entries.length) return { ok: false, msg: 'أدخل قيمة تعديل لطالب واحد على الأقل' };
  return { ok: true, entries };
}

/* ================= Logs View ================= */

// عرض سجل العمليات مع فلترة بالطالب
export function renderLogs() {
  const sel = $('#log-filter-student');
  if (sel) {
    const cur = sel.value || 'all';
    sel.innerHTML = `<option value="all">كل الطلاب</option>` +
      state.students.map(s => `<option value="${s.id}">${escapeHtml(s.name)}${s.archived ? ' (مؤرشف)' : ''}</option>`).join('');
    sel.value = cur;
  }

  const tbody = $('#logs-tbody');
  if (!tbody) return;
  const filterId = sel?.value || 'all';
  const list = state.logs.filter(l => filterId === 'all' || l.studentId === Number(filterId));

  tbody.innerHTML = list.slice(0, 100).map(l => {
    const isPos = l.actual >= 0;
    const badge = l.requested === 0
      ? `<span class="points-badge">عملية</span>`
      : `<span class="points-badge ${isPos ? '' : 'neg'}">${isPos ? '+' : ''}${l.actual}${l.actual !== l.requested ? ` (طُلب ${l.requested})` : ''}</span>`;
    return `<tr>
      <td style="font-size:12px;color:var(--muted)">${fmtTime(l.time)}</td>
      <td><strong>${escapeHtml(l.studentName)}</strong></td>
      <td>${badge}</td>
      <td>${escapeHtml(l.reason)}</td>
    </tr>`;
  }).join('') || `<tr><td colspan="4">لا توجد عمليات مسجلة بعد</td></tr>`;
}

/* ================= Reports View ================= */

// عرض التقارير (دوائر النسب + رسم بياني للمجموعات)
export function renderReports() {
  const active = getActiveStudents();
  const total = active.length || 1;
  const hw = Math.round(active.reduce((a, b) => a + (b.hwTotal ? b.hwDone / b.hwTotal : 0), 0) / total * 100);
  const sum = Math.round(active.reduce((a, b) => a + (b.sumTotal ? b.sumDone / b.sumTotal : 0), 0) / total * 100);

  const hwEl = $('#circle-hw');
  if (hwEl) { hwEl.style.setProperty('--p', hw); hwEl.querySelector('span').innerText = hw + '%'; }
  const sumEl = $('#circle-sum');
  if (sumEl) { sumEl.style.setProperty('--p', sum); sumEl.querySelector('span').innerText = sum + '%'; }

  const canvas = $('#groupsChart');
  if (canvas && window.Chart) {
    const avgs = [1, 2, 3, 4].map(g => {
      const gs = active.filter(s => s.group === g);
      return gs.length ? Math.round(gs.reduce((a, b) => a + b.points, 0) / gs.length) : 0;
    });
    if (groupsChart) { groupsChart.destroy(); groupsChart = null; }
    groupsChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['المجموعة 1', 'المجموعة 2', 'المجموعة 3', 'المجموعة 4'],
        datasets: [{
          label: 'متوسط النقاط',
          data: avgs,
          backgroundColor: ['#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6'],
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } }
      }
    });
  }
}

/* ================= Rules View ================= */

// عرض جدول قواعد النقاط
export function renderRules() {
  const tbody = $('#rules-tbody');
  if (!tbody) return;
  tbody.innerHTML = state.rules.map((r, idx) => `
    <tr>
      <td>${escapeHtml(r.reason)}</td>
      <td><span class="points-badge ${r.points < 0 ? 'neg' : ''}">${r.points > 0 ? '+' : ''}${r.points}</span></td>
      <td><button class="mini-btn minus" onclick="deleteRuleAction(${idx})">حذف</button></td>
    </tr>`).join('') || `<tr><td colspan="3">لا توجد قواعد</td></tr>`;
}

/* ================= Student Profile View ================= */

// عرض ملف الطالب الشخصي (شارات + إحصائيات + سجل دفعات + Radar chart + آخر العمليات)
export function renderProfile() {
  const s = findStudent(state.activeProfileId) || getActiveStudents()[0] || state.students[0];
  if (!s) return;

  const sorted = getSortedStudents();
  const rank = sorted.findIndex(x => x.id === s.id) + 1;
  const badges = getBadges(s, rank || 99);
  const studentLogs = state.logs.filter(l => l.studentId === s.id).slice(0, 8);
  const att = getAttendanceStats(s);
  const sub = s.subscription || { due: 0, paid: 0, status: 'unpaid' };
  const history = s.paymentHistory || [];

  const el = $('#student-profile-view');
  if (!el) return;

  el.innerHTML = `
    <div class="profile-head">
      <div class="profile-avatar">${escapeHtml(s.name[0])}</div>
      <div>
        <h2>${escapeHtml(s.name)} ${s.archived ? '<span class="badge">📦 مؤرشف</span>' : ''}</h2>
        <p class="muted">المجموعة ${s.group} ${s.archived ? '' : '• الترتيب #' + rank}</p>
        <div class="badges-row">${badges.map(b => `<span class="badge">${b.icon} ${escapeHtml(b.label)}</span>`).join('')}</div>
      </div>
    </div>
    <div class="stats-grid">
      <div class="stat-card blue"><div><span>إجمالي النقاط</span><h3>${s.points}</h3></div></div>
      <div class="stat-card green"><div><span>الواجبات</span><h3>${s.hwDone}/${s.hwTotal}</h3></div></div>
      <div class="stat-card purple"><div><span>الحضور</span><h3>${att.present}/${att.total}</h3></div></div>
      <div class="stat-card orange"><div><span>الاشتراك</span><h3>${sub.status === 'paid' ? 'مدفوع ✅' : sub.status === 'partial' ? 'جزئي 🟠' : 'غير مدفوع ❌'}</h3></div></div>
    </div>
    <div class="profile-actions">
      ${s.archived
        ? `<button class="btn btn-primary" onclick="restoreStudentAction(${s.id})">♻️ استرجاع الطالب</button>`
        : `<button class="btn btn-primary" onclick="quickAddPoints(${s.id},5,'تحفيز من الملف')">+5 نقطة</button>
           <button class="btn btn-secondary" onclick="addHomeworkAction(${s.id})">➕ واجب جديد</button>
           <button class="btn btn-secondary" onclick="markHomeworkAction(${s.id})">✅ تسليم واجب</button>
           <button class="btn btn-secondary" onclick="archiveStudentAction(${s.id})">📦 أرشفة</button>`}
      <button class="btn btn-secondary" onclick="openCert(${s.id})">شهادة تكريم</button>
      <button class="btn btn-secondary" onclick="openWhatsApp(${s.id})">تقرير واتساب</button>
    </div>
    <div class="radar-box"><canvas id="radarChart"></canvas></div>

    ${history.length ? `
      <h4 class="sub-title">💳 سجل الدفعات</h4>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>التاريخ</th><th>المبلغ</th><th>الإجمالي بعدها</th><th>الطريقة</th><th>ملاحظة</th></tr></thead>
          <tbody>
            ${history.map(h => `
              <tr>
                <td style="font-size:12px;color:var(--muted)">${escapeHtml(h.date)}</td>
                <td><span class="points-badge">+${h.amount} ج</span></td>
                <td>${h.totalAfter} ج</td>
                <td>${escapeHtml(h.method || '-')}</td>
                <td>${escapeHtml(h.note || '-')}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>` : ''}

    <h4 class="sub-title">📜 آخر عمليات الطالب</h4>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>الوقت</th><th>التغيير</th><th>السبب</th></tr></thead>
        <tbody>
          ${studentLogs.length ? studentLogs.map(l => `
            <tr>
              <td style="font-size:12px;color:var(--muted)">${fmtTime(l.time)}</td>
              <td><span class="points-badge ${l.actual >= 0 ? '' : 'neg'}">${l.requested === 0 ? 'عملية' : (l.actual > 0 ? '+' : '') + l.actual}</span></td>
              <td>${escapeHtml(l.reason)}</td>
            </tr>`).join('') : `<tr><td colspan="3">لا توجد عمليات بعد</td></tr>`}
        </tbody>
      </table>
    </div>`;

  const canvas = $('#radarChart');
  if (canvas && window.Chart) {
    if (radarChart) { radarChart.destroy(); radarChart = null; }
    radarChart = new Chart(canvas, {
      type: 'radar',
      data: {
        labels: ['الواجبات', 'التلخيص', 'السلوك', 'الحضور', 'التفاعل'],
        datasets: [{
          label: s.name,
          data: [
            Math.round(s.hwDone / (s.hwTotal || 1) * 100),
            Math.round(s.sumDone / (s.sumTotal || 1) * 100),
            85,
            att.pct,
            Math.min(100, s.points / 2)
          ],
          backgroundColor: 'rgba(59,130,246,.25)',
          borderColor: '#3b82f6',
          pointBackgroundColor: '#3b82f6'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { r: { beginAtZero: true, max: 100, ticks: { stepSize: 20, backdropColor: 'transparent' } } }
      }
    });
  }
}

// تعيين الطالب النشط لعرض ملفه الشخصي
export function setActiveProfileId(id) {
  state.activeProfileId = Number(id);
  saveState();
}