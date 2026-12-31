// ==========================================
// Utilities — أدوات مساعدة مشتركة
// ==========================================

export const $  = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// مولّد معرفات أحادية الزيادة (monotonic) يضمن التفرد دون تعارض مع البيانات القديمة
let uidCounter = 0;
export const uid = () => {
  const now = Date.now();
  uidCounter = now > uidCounter ? now : uidCounter + 1;
  return uidCounter;
};

export const fmtTime = (ts) => new Date(ts).toLocaleString('ar-EG');

// تحويل أي نص إلى HTML آمن لمنع XSS
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------- Toast ---------- */
let toastTimer = null;

export function showToast(msg, withUndo = false) {
  const t = $('#toast');
  if (!t) return;
  const m = $('#toast-msg');
  if (m) m.innerText = msg;
  const u = $('#toast-undo');
  if (u) u.style.display = withUndo ? 'inline-block' : 'none';
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), withUndo ? 5000 : 2600);
}

export function hideToast() {
  $('#toast')?.classList.remove('show');
}

/* ---------- Sound ---------- */
let audioCtx = null;
function playTone(freq, dur = 0.12, type = 'sine', vol = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    o.connect(g); g.connect(audioCtx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.stop(audioCtx.currentTime + dur);
  } catch {}
}
export function playPositive() { playTone(660, 0.1); setTimeout(() => playTone(880, 0.12), 90); }
export function playNegative() { playTone(200, 0.2, 'sawtooth', 0.04); }

export function updateSoundIcon(soundOn) {
  const icon = $('#sound-btn i');
  if (icon) icon.className = soundOn ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
}

/* ---------- Confetti ---------- */
export function confettiBurst(opts = {}) {
  if (typeof window.confetti !== 'function') return;
  window.confetti({
    particleCount: 90, spread: 80, origin: { y: 0.6 },
    colors: ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6'],
    ...opts
  });
}

/* ---------- Number Animation ---------- */
const animTokens = new WeakMap();
export function animateNum(el, to, dur = 500) {
  if (!el) return;
  const token = (animTokens.get(el) || 0) + 1;
  animTokens.set(el, token);
  const from = Number(el.dataset.val ?? to);
  el.dataset.val = to;
  const dashActive = $('#view-dashboard')?.classList.contains('active');
  if (from === to || !dashActive) { el.innerText = to; return; }
  const start = performance.now();
  function frame(t) {
    if (animTokens.get(el) !== token) return;
    const p = Math.min(1, (t - start) / dur);
    el.innerText = Math.round(from + (to - from) * p);
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------- Theme ---------- */
export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = $('#theme-btn i');
  if (icon) icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  if (window.Chart) {
    Chart.defaults.color = theme === 'dark' ? '#8ea0c5' : '#475569';
    Chart.defaults.borderColor = theme === 'dark' ? 'rgba(255,255,255,.08)' : 'rgba(15,23,42,.08)';
  }
}