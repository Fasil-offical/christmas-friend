import '../styles.css';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import {
  auth,
  authPersistenceReady,
  db,
  DEFAULT_EVENT_ID,
  googleProvider,
  handleFirestoreError,
  isAdminUser,
  OperationType
} from './firebase.js';
import * as TestDB from './local-db.js';
import * as LoginCache from './login-cache.js';

// Normalize 127.0.0.1 -> localhost so Firebase Auth authorized domains match
const standaloneUrl = new URL(window.location.href);
if (standaloneUrl.hostname === '127.0.0.1') {
  standaloneUrl.hostname = 'localhost';
  window.location.replace(standaloneUrl.toString());
}

const THEME_KEY = 'cf-color-scheme';
const SNOW_KEY = 'cf-snow-enabled';
const REDUCED_MOTION = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const $ = (id) => document.getElementById(id);

const els = {
  snowCanvas: $('snowCanvas'),
  confettiCanvas: $('confettiCanvas'),
  settingsBtn: $('settingsBtn'),
  headerAuthBtn: $('headerAuthBtn'),
  headerAvatar: $('headerAvatar'),
  headerUserLabel: $('headerUserLabel'),
  globalError: $('globalError'),
  loadingView: $('loadingView'),
  authGateView: $('authGateView'),
  signInGoogleBtn: $('signInGoogleBtn'),
  enterTestModeBtn: $('enterTestModeBtn'),
  testModeBar: $('testModeBar'),
  exitTestModeBtn: $('exitTestModeBtn'),
  testUserSelect: $('testUserSelect'),
  testTriggerSpinBtn: $('testTriggerSpinBtn'),
  testResetDrawBtn: $('testResetDrawBtn'),
  testAddFriendForm: $('testAddFriendForm'),
  testFriendName: $('testFriendName'),
  testFriendWish: $('testFriendWish'),
  authFallbackBox: $('authFallbackBox'),
  authFallbackMsg: $('authFallbackMsg'),
  openStandaloneLink: $('openStandaloneLink'),
  appView: $('appView'),
  noEventNotice: $('noEventNotice'),
  noEventMsg: $('noEventMsg'),
  eventHeroCard: $('eventHeroCard'),
  eventRoleTag: $('eventRoleTag'),
  eventTitleHeading: $('eventTitleHeading'),
  eventMetaLine: $('eventMetaLine'),
  downloadIcsBtn: $('downloadIcsBtn'),
  eventNoteBox: $('eventNoteBox'),
  cardSpinWindow: $('cardSpinWindow'),
  cardGiftWindow: $('cardGiftWindow'),
  tlSpinDate: $('tlSpinDate'),
  tlSpinStatus: $('tlSpinStatus'),
  tlGiftDate: $('tlGiftDate'),
  tlGiftStatus: $('tlGiftStatus'),
  spinRevealCard: $('spinRevealCard'),
  spinUnlockBadge: $('spinUnlockBadge'),
  reelStage: $('reelStage'),
  spinEnvelope: $('spinEnvelope'),
  reelLabel: $('reelLabel'),
  reelWindow: $('reelWindow'),
  reelName: $('reelName'),
  reelWish: $('reelWish'),
  reelCountdownNote: $('reelCountdownNote'),
  spinRevealBtn: $('spinRevealBtn'),
  copySlipWrap: $('copySlipWrap'),
  slipCopySource: $('slipCopySource'),
  spinError: $('spinError'),
  joinCard: $('joinCard'),
  joinHeading: $('joinHeading'),
  joinSub: $('joinSub'),
  joinBadge: $('joinBadge'),
  joinForm: $('joinForm'),
  joinName: $('joinName'),
  joinWishlist: $('joinWishlist'),
  joinError: $('joinError'),
  leaveEventBtn: $('leaveEventBtn'),
  joinSubmitBtn: $('joinSubmitBtn'),
  groupCard: $('groupCard'),
  participantsCountPill: $('participantsCountPill'),
  participantsGrid: $('participantsGrid'),
  participantsEmpty: $('participantsEmpty'),
  adminCard: $('adminCard'),
  adminEventForm: $('adminEventForm'),
  adminTitle: $('adminTitle'),
  adminSpinAt: $('adminSpinAt'),
  adminGiftAt: $('adminGiftAt'),
  adminBudget: $('adminBudget'),
  adminNote: $('adminNote'),
  adminSaveError: $('adminSaveError'),
  adminSaveScheduleBtn: $('adminSaveScheduleBtn'),
  adminNewRoundBtn: $('adminNewRoundBtn'),
  rememberedLoginNote: $('rememberedLoginNote'),
  newRoundDialog: $('newRoundDialog'),
  newRoundForm: $('newRoundForm'),
  newRoundTitle: $('newRoundTitle'),
  newRoundSpinAt: $('newRoundSpinAt'),
  newRoundGiftAt: $('newRoundGiftAt'),
  newRoundError: $('newRoundError'),
  cancelNewRoundBtn: $('cancelNewRoundBtn'),
  confirmNewRoundBtn: $('confirmNewRoundBtn'),
  toast: $('toast'),
  accountDialog: $('accountDialog'),
  profileAvatar: $('profileAvatar'),
  profileName: $('profileName'),
  profileEmail: $('profileEmail'),
  profileRolePill: $('profileRolePill'),
  signOutBtn: $('signOutBtn'),
  settingsDialog: $('settingsDialog'),
  snowToggle: $('snowToggle')
};

let currentUser = null;
let isAdmin = false;
let testMode = false;
let testAssignments = [];
let eventData = null;
let participants = [];
let myAssignment = null;
let myAssignmentRevealedLocal = false;
let isSpinningReveal = false;
let unsubscribers = [];
let assignmentUnsub = null;
let autoDrawInFlight = false;
let autoDrawAttemptedForSpin = null;
let snowEnabled = loadSnowPref();
let toastTimer = null;
let lastCopyMessage = '';
const copyTimers = new WeakMap();

els.openStandaloneLink.href = standaloneUrl.toString();

function loadSnowPref() {
  try {
    const val = localStorage.getItem(SNOW_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

function getInitials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function sanitizePhotoUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return '';
  return url.length <= 2048 ? url : '';
}

function showError(el, msg) {
  el.textContent = msg;
  el.hidden = !msg;
}

function showToast(msg) {
  clearTimeout(toastTimer);
  els.toast.textContent = msg;
  els.toast.classList.add('is-visible');
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 2800);
}

function toDate(ts) {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') return ts.toDate();
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toLocalInputValue(ts) {
  const d = toDate(ts);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInputValue(str) {
  if (!str) return null;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
}

function formatDateTime(ts) {
  const d = toDate(ts);
  if (!d) return null;
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(d);
}

function formatCountdown(targetDate) {
  const diff = targetDate.getTime() - Date.now();
  if (diff <= 0) return 'Live now';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m ${secs}s left`;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`;
}

function isSpinTimeReachedNow() {
  const spin = toDate(eventData?.spinAt);
  if (!spin) return false;
  return Date.now() >= spin.getTime();
}

/* ---------- Theme & Animated Dialog Fallback ---------- */
function getStoredTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(mode) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (mode === 'light' || mode === 'dark') {
    try { localStorage.setItem(THEME_KEY, mode); } catch {}
    if (meta) meta.content = mode;
  } else {
    try { localStorage.removeItem(THEME_KEY); } catch {}
    if (meta) meta.content = 'light dark';
  }
  for (const btn of els.settingsDialog.querySelectorAll('[data-theme]')) {
    btn.classList.toggle('is-active', btn.dataset.theme === mode);
  }
}

window.addEventListener('storage', (e) => {
  if (e.key === THEME_KEY) applyTheme(getStoredTheme());
});

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

async function closeAnimatedDialog(dialog) {
  if (!dialog.open) return;
  if (!(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay())) {
    dialog.setAttribute('data-closing', '');
    const anims = dialog.getAnimations({ subtree: true });
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400))
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

for (const dialog of document.querySelectorAll('dialog.modal')) {
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeAnimatedDialog(dialog);
  });
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOut = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOut = outside(e); });
    dialog.addEventListener('pointerup', (e) => { if (pressedOut && outside(e)) closeAnimatedDialog(dialog); });
  }
}

/* ---------- Snowfall & Confetti ---------- */
const snowCtx = els.snowCanvas.getContext('2d');
const confettiCtx = els.confettiCanvas.getContext('2d');
let flakes = [];
let snowRaf = null;
let confettiPieces = [];
let confettiRaf = null;

function resizeCanvas(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.floor(window.innerWidth * dpr);
  c.height = Math.floor(window.innerHeight * dpr);
  c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
}

function initFlakes() {
  const count = Math.min(44, Math.max(18, Math.floor(window.innerWidth / 30)));
  flakes = Array.from({ length: count }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: 1.2 + Math.random() * 2.3,
    vy: 0.3 + Math.random() * 0.65,
    vx: -0.2 + Math.random() * 0.4,
    wobble: Math.random() * Math.PI * 2
  }));
}

function drawSnow() {
  if (!snowEnabled || REDUCED_MOTION?.matches) {
    snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    snowRaf = null;
    return;
  }
  snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  snowCtx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--snow-color').trim() || 'rgba(200,200,200,0.4)';
  for (const f of flakes) {
    f.wobble += 0.015;
    f.x += f.vx + Math.sin(f.wobble) * 0.25;
    f.y += f.vy;
    if (f.y > window.innerHeight + 6) { f.y = -6; f.x = Math.random() * window.innerWidth; }
    if (f.x < -8) f.x = window.innerWidth + 8;
    if (f.x > window.innerWidth + 8) f.x = -8;
    snowCtx.beginPath();
    snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    snowCtx.fill();
  }
  snowRaf = requestAnimationFrame(drawSnow);
}

function syncSnow() {
  resizeCanvas(els.snowCanvas);
  if (!flakes.length) initFlakes();
  if (snowEnabled && !REDUCED_MOTION?.matches) {
    if (!snowRaf) snowRaf = requestAnimationFrame(drawSnow);
  } else if (snowRaf) {
    cancelAnimationFrame(snowRaf);
    snowRaf = null;
    snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function burstConfetti() {
  if (REDUCED_MOTION?.matches) return;
  resizeCanvas(els.confettiCanvas);
  const colors = ['#174231', '#d4a64a', '#9f2d2c', '#f4e6c1', '#2f6f54'];
  const cx = window.innerWidth / 2;
  const cy = Math.min(window.innerHeight * 0.42, 340);
  for (let i = 0; i < 65; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 3 + Math.random() * 7;
    confettiPieces.push({
      x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3,
      w: 5 + Math.random() * 6, h: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI, vrot: -0.18 + Math.random() * 0.36,
      color: colors[i % colors.length], life: 1
    });
  }
  if (!confettiRaf) tickConfetti();
}

function tickConfetti() {
  confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  confettiPieces = confettiPieces.filter((p) => p.life > 0.02);
  for (const p of confettiPieces) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.16; p.rot += p.vrot; p.life -= 0.014;
    confettiCtx.save();
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate(p.rot);
    confettiCtx.globalAlpha = Math.max(0, p.life);
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    confettiCtx.restore();
  }
  confettiRaf = confettiPieces.length ? requestAnimationFrame(tickConfetti) : null;
  if (!confettiRaf) confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', () => { resizeCanvas(els.snowCanvas); resizeCanvas(els.confettiCanvas); initFlakes(); });

/* ---------- Copy Handler ---------- */
function legacyCopy(text) {
  const prev = document.activeElement;
  const f = Object.assign(document.createElement('textarea'), { value: text });
  f.setAttribute('readonly', '');
  f.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(f);
  f.select();
  try { return document.execCommand('copy'); } finally { f.remove(); prev?.focus({ preventScroll: true }); }
}

function reportCopy(btn, ok) {
  const tip = btn.nextElementSibling;
  clearTimeout(copyTimers.get(btn));
  btn.removeAttribute('data-copied');
  btn.removeAttribute('data-failed');
  let msg = ok ? 'Copied' : 'Copy failed';
  if (msg === lastCopyMessage) msg += '\u00A0';
  lastCopyMessage = msg;
  if (tip) tip.textContent = '';
  void btn.offsetWidth;
  btn.setAttribute(ok ? 'data-copied' : 'data-failed', '');
  requestAnimationFrame(() => { if (tip) tip.textContent = msg; });
  copyTimers.set(btn, setTimeout(() => {
    btn.removeAttribute('data-copied'); btn.removeAttribute('data-failed'); if (tip) tip.textContent = '';
  }, 2000));
}

async function copyFromTarget(btn, target) {
  const text = target.matches('input, textarea') ? target.value : target.textContent.trim();
  if (!text) return;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else if (!legacyCopy(text)) throw new Error('no clipboard');
    reportCopy(btn, true);
  } catch {
    reportCopy(btn, legacyCopy(text));
  }
}

if ('CommandEvent' in window) {
  document.addEventListener('command', (e) => { if (e.command === '--copy') copyFromTarget(e.source, e.target); }, true);
} else {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const btn = e.target.closest('button[command="--copy"]');
    if (!btn) return;
    const t = document.getElementById(btn.getAttribute('commandfor'));
    if (t) copyFromTarget(btn, t);
  });
}

/* ---------- .ics Download ---------- */
function toIcsUtc(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
function escapeIcs(v) {
  return String(v ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}
function downloadEventIcs() {
  const gift = toDate(eventData?.giftAt);
  if (!gift) return showToast('Gift date is not set yet.');
  const end = new Date(gift.getTime() + 90 * 60 * 1000);
  const desc = [
    eventData.budget ? `Gift budget: ${eventData.budget}` : '',
    eventData.note || ''
  ].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Christmas Friend//EN',
    'BEGIN:VEVENT', `UID:cf-${DEFAULT_EVENT_ID}-${gift.getTime()}@christmas-friend`,
    `DTSTAMP:${toIcsUtc(new Date())}`, `DTSTART:${toIcsUtc(gift)}`, `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcs(eventData.title || 'Christmas Friend Gift Meeting')}`,
    `DESCRIPTION:${escapeIcs(desc)}`,
    'END:VEVENT', 'END:VCALENDAR'
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'christmas-friend-gift.ics';
  document.body.append(a); a.click(); a.remove();
  URL.revokeObjectURL(a.href);
  showToast('Gift date saved (.ics).');
}

/* ---------- Firestore Listeners & Non-Blocking Profile Sync ---------- */
function clearListeners() {
  if (assignRetryTimer) { clearTimeout(assignRetryTimer); assignRetryTimer = null; }
  if (autoDrawRetryTimer) { clearTimeout(autoDrawRetryTimer); autoDrawRetryTimer = null; }
  for (const unsub of unsubscribers) { try { unsub(); } catch {} }
  unsubscribers = [];
  if (assignmentUnsub) { try { assignmentUnsub(); } catch {} assignmentUnsub = null; }
}

async function syncUserProfile(user) {
  if (!user.emailVerified) return;
  const pubRef = doc(db, 'users', user.uid);
  const privRef = doc(db, 'users_private', user.uid);
  const trimmedName = String(user.displayName || '').trim();
  const displayName = (trimmedName || user.email?.split('@')[0] || 'Friend').slice(0, 80);
  const photoURL = sanitizePhotoUrl(user.photoURL);

  try {
    await setDoc(pubRef, { uid: user.uid, displayName, photoURL, updatedAt: serverTimestamp() }, { merge: true });
    const existing = await getDoc(privRef);
    if (!existing.exists()) {
      await setDoc(privRef, {
        uid: user.uid,
        email: user.email,
        role: isAdminUser(user) ? 'admin' : 'user',
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(privRef, { lastLoginAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
    // Do NOT block login UI if profile sync hits a transient or schema error
    console.warn('Profile sync warning:', err?.message || err);
  }
}

let assignRetryTimer = null;
let autoDrawRetryTimer = null;
let assignRetryCount = 0;

function attachAssignmentListener() {
  if (testMode) {
    myAssignment = eventData?.drawLocked
      ? (testAssignments.find((a) => a.giverUid === currentUser?.uid) || null)
      : null;
    if (!isSpinningReveal) renderSpinReveal();
    return;
  }
  if (assignRetryTimer) { clearTimeout(assignRetryTimer); assignRetryTimer = null; }
  if (assignmentUnsub) { try { assignmentUnsub(); } catch {} assignmentUnsub = null; }
  if (!currentUser || !currentUser.emailVerified || !eventData?.drawLocked || !isSpinTimeReachedNow()) {
    myAssignment = null;
    assignRetryCount = 0;
    if (!isSpinningReveal) renderSpinReveal();
    return;
  }

  const mine = participants.find((p) => p.uid === currentUser.uid);
  if (!mine) {
    myAssignment = null;
    assignRetryCount = 0;
    if (!isSpinningReveal) renderSpinReveal();
    return;
  }

  const path = `events/${DEFAULT_EVENT_ID}/assignments/${currentUser.uid}`;
  assignmentUnsub = onSnapshot(
    doc(db, 'events', DEFAULT_EVENT_ID, 'assignments', currentUser.uid),
    (snap) => {
      assignRetryCount = 0;
      myAssignment = snap.exists() ? snap.data() : null;
      if (!isSpinningReveal) renderSpinReveal();
    },
    (err) => {
      if (String(err?.message || '').includes('permission')) {
        myAssignment = null;
        if (!isSpinningReveal) renderSpinReveal();
        if (assignRetryCount < 6) {
          assignRetryCount += 1;
          assignRetryTimer = setTimeout(() => attachAssignmentListener(), Math.min(15000, 2000 * assignRetryCount));
        }
        return;
      }
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

function startDataListeners() {
  if (testMode) return;
  clearListeners();
  if (!currentUser?.emailVerified) {
    showError(els.globalError, 'Please verify your Google email address before joining.');
    return;
  }

  unsubscribers.push(
    onSnapshot(
      doc(db, 'events', DEFAULT_EVENT_ID),
      (snap) => {
        eventData = snap.exists() ? snap.data() : null;
        attachAssignmentListener();
        renderAll();
        tryAutoDraw();
      },
      (err) => handleFirestoreError(err, OperationType.GET, `events/${DEFAULT_EVENT_ID}`)
    )
  );

  unsubscribers.push(
    onSnapshot(
      collection(db, 'events', DEFAULT_EVENT_ID, 'participants'),
      (snap) => {
        participants = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
        attachAssignmentListener();
        renderAll();
        tryAutoDraw();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `events/${DEFAULT_EVENT_ID}/participants`)
    )
  );
}

/* ---------- Automatic Server-Side (or IndexedDB Test) Bijective Draw ---------- */
let autoDrawAttempts = 0;

async function tryAutoDraw() {
  if (!eventData || eventData.drawLocked) return;
  if (!isSpinTimeReachedNow()) return;
  if (participants.length < 2) {
    if (!isSpinningReveal) renderSpinReveal();
    return;
  }

  if (testMode) {
    const res = await TestDB.runTestAutoDraw();
    if (res.status === 'drawn') {
      await refreshTestMode();
      showToast('Spin time reached — test friends matched 1-to-1 in IndexedDB!');
    }
    return;
  }

  if (!currentUser?.emailVerified) return;
  const spinKey = String(toDate(eventData.spinAt)?.getTime() || '');
  if (autoDrawInFlight) return;
  if (autoDrawAttemptedForSpin === spinKey && autoDrawAttempts >= 5) return;

  autoDrawInFlight = true;
  if (autoDrawAttemptedForSpin !== spinKey) {
    autoDrawAttemptedForSpin = spinKey;
    autoDrawAttempts = 0;
  }

  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/auto-draw', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`
      }
    });
    const body = await res.json().catch(() => ({}));

    if (res.ok && body.status === 'drawn') {
      autoDrawAttempts = 0;
      showToast('Spin time reached — everyone has been matched 1-to-1!');
      return;
    }
    if (res.ok && body.status === 'already_drawn') {
      autoDrawAttempts = 0;
      return;
    }
    if (res.status === 409 && body.status === 'not_yet_open') {
      // Do not consume failure budget for client-server clock skew
      const targetMs = body.spinAt ? new Date(body.spinAt).getTime() : NaN;
      const waitMs = Number.isFinite(targetMs)
        ? Math.min(60000, Math.max(2000, targetMs - Date.now() + 1000))
        : 5000;
      if (autoDrawRetryTimer) clearTimeout(autoDrawRetryTimer);
      autoDrawRetryTimer = setTimeout(() => tryAutoDraw(), waitMs);
      return;
    }
    if (res.status === 409 && body.status === 'need_more_participants') {
      renderSpinReveal();
      return;
    }
    autoDrawAttempts += 1;
    if (!res.ok) {
      showError(els.spinError, body.error || 'Could not run automated draw yet. Retrying…');
      if (autoDrawRetryTimer && autoDrawAttempts < 5) clearTimeout(autoDrawRetryTimer);
      if (autoDrawAttempts < 5) {
        autoDrawRetryTimer = setTimeout(() => tryAutoDraw(), 4000);
      }
    }
  } catch (err) {
    autoDrawAttempts += 1;
    showError(els.spinError, 'Network error starting automated draw. Retrying…');
    if (autoDrawAttempts < 5) {
      if (autoDrawRetryTimer) clearTimeout(autoDrawRetryTimer);
      autoDrawRetryTimer = setTimeout(() => tryAutoDraw(), 4000);
    }
  } finally {
    autoDrawInFlight = false;
  }
}

/* ---------- Rendering ---------- */
function renderSchedule() {
  if (!eventData) {
    els.noEventNotice.hidden = false;
    els.noEventMsg.textContent = isAdmin
      ? 'Set the spin date and gift meeting date below to open the Christmas Friend draw.'
      : 'Waiting for the admin to set the spin date and gift date.';
    els.eventHeroCard.hidden = true;
    els.spinRevealCard.hidden = true;
    els.joinCard.hidden = true;
    els.groupCard.hidden = true;
    return;
  }

  els.noEventNotice.hidden = true;
  els.eventHeroCard.hidden = false;
  els.spinRevealCard.hidden = false;
  els.joinCard.hidden = false;
  els.groupCard.hidden = false;

  els.eventRoleTag.textContent = isAdmin ? 'Admin • Christmas Friend' : 'Christmas Friend';
  els.eventTitleHeading.textContent = eventData.title || 'Christmas Friend 2026';
  els.eventMetaLine.textContent = eventData.budget ? `Gift budget: ${eventData.budget}` : '';
  els.eventNoteBox.textContent = eventData.note || '';
  els.eventNoteBox.hidden = !eventData.note;
  els.downloadIcsBtn.hidden = !eventData.giftAt;

  const spinAt = toDate(eventData.spinAt);
  const spinReached = isSpinTimeReachedNow();
  els.cardSpinWindow.classList.toggle('is-open', spinReached);
  if (!spinAt) {
    els.tlSpinDate.textContent = 'Not set';
    els.tlSpinStatus.textContent = 'Waiting for admin';
  } else {
    els.tlSpinDate.textContent = formatDateTime(spinAt);
    els.tlSpinStatus.textContent = eventData.drawLocked
      ? 'Matched! Spin ready'
      : spinReached
        ? 'Matching now…'
        : formatCountdown(spinAt);
  }

  const giftAt = toDate(eventData.giftAt);
  if (!giftAt) {
    els.tlGiftDate.textContent = 'Not set';
    els.tlGiftStatus.textContent = 'Waiting for admin';
  } else {
    els.tlGiftDate.textContent = formatDateTime(giftAt);
    els.tlGiftStatus.textContent = formatCountdown(giftAt);
  }
}

function renderSpinReveal() {
  if (!eventData || !currentUser || isSpinningReveal) return;
  const mine = participants.find((p) => p.uid === currentUser.uid);
  const spinAt = toDate(eventData.spinAt);
  const spinReached = isSpinTimeReachedNow();

  els.copySlipWrap.hidden = true;
  els.reelWish.hidden = true;
  els.reelCountdownNote.textContent = '';

  if (!mine) {
    els.spinUnlockBadge.textContent = 'Join below';
    els.reelLabel.textContent = spinReached && eventData.drawLocked
      ? 'This draw is already locked'
      : 'Join below to be included in the draw';
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.spinRevealBtn.hidden = true;
    return;
  }

  if (!spinReached) {
    els.spinUnlockBadge.textContent = 'Scheduled';
    els.reelLabel.textContent = 'Auto-matching when spin time arrives';
    els.reelCountdownNote.textContent = spinAt
      ? `${formatDateTime(spinAt)} • ${formatCountdown(spinAt)}`
      : 'Waiting for admin to set spin time.';
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.spinRevealBtn.hidden = true;
    return;
  }

  if (!eventData.drawLocked) {
    els.spinUnlockBadge.textContent = participants.length < 2 ? 'Need 2+ friends' : 'Auto-matching…';
    els.reelLabel.textContent = participants.length < 2
      ? 'Waiting for at least 2 participants to join'
      : 'Automatically matching everyone 1-to-1…';
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.spinRevealBtn.hidden = true;
    return;
  }

  els.spinUnlockBadge.textContent = 'Ready';
  const alreadyRevealed = Boolean(myAssignment?.revealedAt || myAssignmentRevealedLocal);

  if (alreadyRevealed && myAssignment) {
    const liveRec = participants.find((p) => p.uid === myAssignment.receiverUid);
    const recName = liveRec?.displayName || myAssignment.receiverName;
    const recWish = liveRec ? (liveRec.wishlist || '') : (myAssignment.receiverWishlist || '');
    els.spinEnvelope.hidden = true;
    els.reelWindow.hidden = false;
    els.reelLabel.textContent = 'Your Christmas Friend is';
    els.reelName.textContent = recName;
    if (recWish) {
      els.reelWish.textContent = `Wishlist hint: ${recWish}`;
      els.reelWish.hidden = false;
    }
    const meet = eventData.giftAt ? `Gift meeting: ${formatDateTime(eventData.giftAt)}` : '';
    const budget = eventData.budget ? ` • Budget: ${eventData.budget}` : '';
    els.reelCountdownNote.textContent = `${meet}${budget}`.trim();
    els.slipCopySource.textContent =
      `My Christmas Friend is ${recName}!` +
      (recWish ? ` Wishlist: ${recWish}.` : '') +
      (meet ? ` ${meet}${budget}.` : '');
    els.copySlipWrap.hidden = false;
    els.spinRevealBtn.hidden = true;
  } else {
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.reelLabel.textContent = 'Everyone is matched! Ready to reveal';
    els.reelCountdownNote.textContent = 'Strictly private — only you can ever see your match.';
    els.spinRevealBtn.hidden = false;
    els.spinRevealBtn.disabled = !myAssignment;
  }
}

function renderJoinCard() {
  if (!eventData || !currentUser) return;
  const mine = participants.find((p) => p.uid === currentUser.uid);
  const locked = Boolean(eventData.drawLocked || isSpinTimeReachedNow());

  if (mine) {
    els.joinBadge.textContent = 'Joined ✓';
    els.joinHeading.textContent = 'Your entry';
    els.joinSub.textContent = 'You can update your name or wishlist hint anytime.';
    els.joinSubmitBtn.textContent = 'Update';
    els.joinSubmitBtn.disabled = false;
    els.leaveEventBtn.hidden = locked;
    if (document.activeElement !== els.joinName) els.joinName.value = mine.displayName || '';
    if (document.activeElement !== els.joinWishlist) els.joinWishlist.value = mine.wishlist || '';
  } else {
    els.joinBadge.textContent = locked ? 'Closed' : 'Open';
    els.joinHeading.textContent = 'Join the draw';
    els.joinSub.textContent = locked
      ? 'Spin time has already passed and the draw is locked.'
      : 'Join before spin time to be matched 1-to-1 with a random friend.';
    els.joinSubmitBtn.textContent = 'Join now';
    els.joinSubmitBtn.disabled = locked;
    els.leaveEventBtn.hidden = true;
    if (!els.joinName.value) els.joinName.value = (currentUser.displayName || '').trim();
  }
}

function renderParticipantsList() {
  els.participantsCountPill.textContent = `${participants.length} joined`;
  els.participantsEmpty.hidden = participants.length > 0;
  els.participantsGrid.replaceChildren(
    ...participants.map((p) => {
      const li = document.createElement('li');
      li.className = 'p-card';
      const info = document.createElement('div');
      info.className = 'p-info';
      const name = document.createElement('span');
      name.className = 'p-name';
      name.textContent = p.displayName + (p.uid === currentUser?.uid ? ' (You)' : '');
      info.append(name);
      if (p.wishlist) {
        const w = document.createElement('span');
        w.className = 'p-wish';
        w.textContent = `Wish: ${p.wishlist}`;
        info.append(w);
      }
      const badge = document.createElement('span');
      badge.className = 'mini-badge' + (p.hasRevealed ? ' done' : '');
      badge.textContent = p.hasRevealed ? 'Revealed' : 'Joined';
      li.append(info, badge);
      return li;
    })
  );
}

function renderAdminCard() {
  els.adminCard.hidden = !isAdmin;
  if (!isAdmin) return;
  if (!eventData) {
    if (!els.adminTitle.value) els.adminTitle.value = 'Christmas Friend 2026';
    if (!els.adminBudget.value) els.adminBudget.value = '₹500';
    els.adminSpinAt.disabled = false;
    els.adminNewRoundBtn.hidden = true;
    return;
  }
  if (!els.adminEventForm.contains(document.activeElement)) {
    els.adminTitle.value = eventData.title || '';
    els.adminSpinAt.value = toLocalInputValue(eventData.spinAt);
    els.adminGiftAt.value = toLocalInputValue(eventData.giftAt);
    els.adminBudget.value = eventData.budget || '';
    els.adminNote.value = eventData.note || '';
  }
  els.adminSpinAt.disabled = Boolean(eventData.drawLocked);
  els.adminNewRoundBtn.hidden = false;
}

function renderAll() {
  if (!currentUser) return;
  renderSchedule();
  renderSpinReveal();
  renderJoinCard();
  renderParticipantsList();
  renderAdminCard();
}

/* ---------- Actions ---------- */
function showAuthFallback(msg) {
  els.authFallbackMsg.textContent = msg;
  els.authFallbackBox.hidden = false;
}

els.signInGoogleBtn.addEventListener('click', async () => {
  showError(els.globalError, '');
  els.authFallbackBox.hidden = true;
  if (window.self !== window.top) {
    showAuthFallback('Embedded preview blocks Google Sign-In popups. Open this page in a browser tab.');
  }
  try {
    await authPersistenceReady;
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    const code = err?.code || '';
    if (['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'].includes(code)) {
      showAuthFallback(`Sign-in did not finish (${code}). Please open in a browser tab and try again.`);
    } else {
      showError(els.globalError, err?.message || 'Could not sign in with Google.');
    }
  }
});

els.headerAuthBtn.addEventListener('click', () => {
  if (!currentUser) return;
  els.profileAvatar.textContent = getInitials(currentUser.displayName || currentUser.email);
  els.profileName.textContent = currentUser.displayName || 'Friend';
  els.profileEmail.textContent = currentUser.email || '';
  els.profileRolePill.textContent = isAdmin ? 'Admin' : 'Participant';
  els.accountDialog.showModal();
});

els.signOutBtn.addEventListener('click', async () => {
  clearListeners();
  await LoginCache.clearRememberedLogin();
  await signOut(auth);
  closeAnimatedDialog(els.accountDialog);
  showToast('Signed out.');
});

/* ---------- Admin Clear & Create New Round ---------- */
els.adminNewRoundBtn.addEventListener('click', () => {
  if (!isAdmin) return;
  showError(els.newRoundError, '');
  const now = new Date();
  const nextSpin = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  nextSpin.setMinutes(0, 0, 0);
  const nextGift = new Date(nextSpin.getTime() + 2 * 24 * 60 * 60 * 1000);
  els.newRoundTitle.value = eventData?.title || 'Christmas Friend';
  els.newRoundSpinAt.value = toLocalInputValue(nextSpin);
  els.newRoundGiftAt.value = toLocalInputValue(nextGift);
  els.newRoundDialog.showModal();
});

els.cancelNewRoundBtn.addEventListener('click', () => {
  closeAnimatedDialog(els.newRoundDialog);
});

els.newRoundForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isAdmin || !currentUser) return;
  showError(els.newRoundError, '');

  const title = els.newRoundTitle.value.trim().slice(0, 100);
  const spinDate = els.newRoundSpinAt.value ? new Date(els.newRoundSpinAt.value) : null;
  const giftDate = els.newRoundGiftAt.value ? new Date(els.newRoundGiftAt.value) : null;
  if (!title || !spinDate || !giftDate || Number.isNaN(spinDate.getTime()) || Number.isNaN(giftDate.getTime())) {
    return showError(els.newRoundError, 'Enter title, spin date/time, and gift meeting date/time.');
  }
  if (giftDate.getTime() < spinDate.getTime()) {
    return showError(els.newRoundError, 'Gift meeting date must be on or after the spin date.');
  }

  els.confirmNewRoundBtn.disabled = true;
  try {
    if (testMode) {
      await TestDB.clearAndCreateNewTestRound({
        title,
        spinAt: spinDate.toISOString(),
        giftAt: giftDate.toISOString(),
        budget: els.adminBudget.value.trim().slice(0, 60),
        note: els.adminNote.value.trim().slice(0, 300)
      });
      myAssignmentRevealedLocal = false;
      isSpinningReveal = false;
      await refreshTestMode();
      await closeAnimatedDialog(els.newRoundDialog);
      showToast('Cleared test round! Ready for new friends.');
      return;
    }

    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/admin/new-round', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        title,
        spinAt: spinDate.toISOString(),
        giftAt: giftDate.toISOString(),
        budget: els.adminBudget.value.trim().slice(0, 60),
        note: els.adminNote.value.trim().slice(0, 300)
      })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return showError(els.newRoundError, body.error || 'Could not start a new round.');
    }

    myAssignment = null;
    myAssignmentRevealedLocal = false;
    isSpinningReveal = false;
    autoDrawAttemptedForSpin = null;
    autoDrawAttempts = 0;
    showError(els.spinError, '');
    await closeAnimatedDialog(els.newRoundDialog);
    showToast(`Cleared (${body.clearedParticipants || 0} old entries). New round is open!`);
  } catch (err) {
    showError(els.newRoundError, err?.message || 'Could not clear and create new round.');
  } finally {
    els.confirmNewRoundBtn.disabled = false;
  }
});

els.joinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser || !eventData) return;
  showError(els.joinError, '');
  const displayName = els.joinName.value.trim().slice(0, 80);
  const wishlist = els.joinWishlist.value.trim().slice(0, 300);
  if (!displayName) return showError(els.joinError, 'Please enter your name.');

  if (testMode) {
    await TestDB.addOrUpdateTestParticipant({ uid: currentUser.uid, displayName, wishlist });
    currentUser = { ...currentUser, displayName };
    await refreshTestMode();
    showToast('Saved in IndexedDB!');
    return;
  }

  const ref = doc(db, 'events', DEFAULT_EVENT_ID, 'participants', currentUser.uid);
  const existing = participants.find((p) => p.uid === currentUser.uid);

  try {
    if (!existing) {
      await setDoc(ref, {
        uid: currentUser.uid,
        displayName,
        photoURL: sanitizePhotoUrl(currentUser.photoURL),
        wishlist,
        hasRevealed: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      showToast('You joined Christmas Friend!');
    } else {
      await updateDoc(ref, {
        displayName,
        photoURL: sanitizePhotoUrl(currentUser.photoURL),
        wishlist,
        updatedAt: serverTimestamp()
      });
      showToast('Updated!');
    }
  } catch (err) {
    showError(els.joinError, err?.message?.includes('permission')
      ? 'Draw is already closed or spin time has passed.'
      : err.message);
  }
});

els.leaveEventBtn.addEventListener('click', async () => {
  if (!currentUser) return;
  if (testMode) {
    await TestDB.removeTestParticipant(currentUser.uid);
    await refreshTestMode();
    showToast('Removed from IndexedDB test draw.');
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', currentUser.uid));
    await batch.commit();
    showToast('You left the draw.');
  } catch {
    showError(els.joinError, 'Cannot leave once spin time has started.');
  }
});

els.spinRevealBtn.addEventListener('click', async () => {
  if (!currentUser || !myAssignment || isSpinningReveal) return;
  showError(els.spinError, '');
  isSpinningReveal = true;
  els.spinRevealBtn.disabled = true;
  els.spinEnvelope.hidden = true;
  els.reelWindow.hidden = false;
  els.reelStage.classList.remove('is-landed');
  els.reelStage.classList.add('is-spinning');
  els.reelLabel.textContent = 'Spinning for your Christmas Friend…';

  try {
    if (!REDUCED_MOTION?.matches) {
      const pool = participants.map((p) => p.displayName).filter((n) => n !== currentUser.displayName);
      for (let i = 0; i < 16; i += 1) {
        els.reelName.textContent = pool[i % Math.max(1, pool.length)] || '★';
        await new Promise((r) => setTimeout(r, 55 + i * 8));
      }
    }

    els.reelStage.classList.remove('is-spinning');
    els.reelStage.classList.add('is-landed');

    if (testMode) {
      await TestDB.markTestRevealed(currentUser.uid);
      myAssignmentRevealedLocal = true;
      await refreshTestMode();
      burstConfetti();
    } else {
      if (!myAssignment.revealedAt) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'events', DEFAULT_EVENT_ID, 'assignments', currentUser.uid), {
          revealedAt: serverTimestamp()
        });
        batch.update(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', currentUser.uid), {
          hasRevealed: true,
          updatedAt: serverTimestamp()
        });
        await batch.commit();
      }
      myAssignmentRevealedLocal = true;
      burstConfetti();
    }
  } catch (err) {
    console.error('Reveal error:', err);
    showError(els.spinError, `Could not reveal match: ${err?.message || err}`);
  } finally {
    isSpinningReveal = false;
    renderSpinReveal();
  }
});

els.adminEventForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isAdmin || !currentUser) return;
  showError(els.adminSaveError, '');

  const title = els.adminTitle.value.trim().slice(0, 100);
  const spinAt = eventData?.drawLocked ? eventData.spinAt : fromLocalInputValue(els.adminSpinAt.value);
  const giftAt = fromLocalInputValue(els.adminGiftAt.value);

  if (!title) return showError(els.adminSaveError, 'Enter an event title.');
  if (!spinAt || !giftAt) return showError(els.adminSaveError, 'Set both the spin date/time and gift meeting date/time.');
  if (toDate(giftAt).getTime() < toDate(spinAt).getTime()) {
    return showError(els.adminSaveError, 'Gift meeting date must be on or after the spin date.');
  }

  const budget = els.adminBudget.value.trim().slice(0, 60);
  const note = els.adminNote.value.trim().slice(0, 300);

  if (testMode) {
    await TestDB.saveTestEvent({
      title,
      spinAt: toDate(spinAt).toISOString(),
      giftAt: toDate(giftAt).toISOString(),
      budget,
      note
    });
    await refreshTestMode();
    showToast('Test dates saved in IndexedDB!');
    return;
  }

  try {
    const ref = doc(db, 'events', DEFAULT_EVENT_ID);
    if (!eventData) {
      await setDoc(ref, {
        title,
        ownerId: currentUser.uid,
        spinAt,
        giftAt,
        budget,
        note,
        drawLocked: false,
        drawCompletedAt: null,
        updatedAt: serverTimestamp()
      });
    } else if (eventData.drawLocked) {
      await updateDoc(ref, {
        title,
        giftAt,
        budget,
        note,
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        title,
        spinAt,
        giftAt,
        budget,
        note,
        updatedAt: serverTimestamp()
      });
    }
    showToast('Dates saved!');
  } catch (err) {
    showError(els.adminSaveError, err.message);
  }
});

/* ---------- IndexedDB Test Mode (No Login) ---------- */
function renderTestUserSelect() {
  if (!testMode) return;
  const prev = currentUser?.uid || '';
  els.testUserSelect.replaceChildren(
    ...participants.map((p) => {
      const opt = document.createElement('option');
      opt.value = p.uid;
      opt.textContent = p.displayName;
      return opt;
    })
  );
  if (participants.some((p) => p.uid === prev)) {
    els.testUserSelect.value = prev;
  } else if (participants.length > 0) {
    const first = participants[0];
    currentUser = {
      uid: first.uid,
      displayName: first.displayName,
      email: `${first.uid}@local.test`,
      emailVerified: true,
      photoURL: ''
    };
    isAdmin = first.uid === 'test-fasil';
    els.testUserSelect.value = first.uid;
  }
}

async function refreshTestMode() {
  const snap = await TestDB.loadSnapshot();
  eventData = snap.event;
  participants = snap.participants;
  testAssignments = snap.assignments;
  renderTestUserSelect();
  myAssignment = eventData?.drawLocked
    ? (testAssignments.find((a) => a.giverUid === currentUser?.uid) || null)
    : null;
  myAssignmentRevealedLocal = Boolean(myAssignment?.revealedAt);
  els.headerAvatar.textContent = getInitials(currentUser?.displayName || 'T');
  els.headerUserLabel.textContent = (currentUser?.displayName || 'Test').split(/\s+/)[0];
  renderAll();
}

async function enterTestMode() {
  clearListeners();
  testMode = true;
  isSpinningReveal = false;
  showError(els.globalError, '');
  showError(els.spinError, '');
  els.authGateView.hidden = true;
  els.loadingView.hidden = true;
  els.appView.hidden = false;
  els.testModeBar.hidden = false;
  els.headerAuthBtn.hidden = true;
  const snap = await TestDB.loadSnapshot();
  const initial = snap.participants[0] || { uid: 'test-fasil', displayName: 'Fasil (Admin)' };
  currentUser = {
    uid: initial.uid,
    displayName: initial.displayName,
    email: `${initial.uid}@local.test`,
    emailVerified: true,
    photoURL: ''
  };
  isAdmin = initial.uid === 'test-fasil';
  await refreshTestMode();
  showToast('Opened IndexedDB Test Mode (no login required).');
}

function exitTestMode() {
  testMode = false;
  isSpinningReveal = false;
  els.testModeBar.hidden = true;
  eventData = null;
  participants = [];
  testAssignments = [];
  myAssignment = null;
  myAssignmentRevealedLocal = false;
  const liveUser = auth.currentUser;
  currentUser = liveUser;
  isAdmin = isAdminUser(liveUser);
  if (liveUser) {
    els.authGateView.hidden = true;
    els.appView.hidden = false;
    els.headerAuthBtn.hidden = false;
    els.headerAvatar.textContent = getInitials(liveUser.displayName || liveUser.email);
    els.headerUserLabel.textContent = (liveUser.displayName || liveUser.email?.split('@')[0] || 'Account').trim().split(/\s+/)[0];
    renderAdminCard();
    startDataListeners();
  } else {
    els.authGateView.hidden = false;
    els.appView.hidden = true;
    els.headerAuthBtn.hidden = true;
  }
}

els.enterTestModeBtn.addEventListener('click', enterTestMode);
els.exitTestModeBtn.addEventListener('click', exitTestMode);

els.testUserSelect.addEventListener('change', async () => {
  if (!testMode) return;
  const uid = els.testUserSelect.value;
  const chosen = participants.find((p) => p.uid === uid);
  if (!chosen) return;
  isSpinningReveal = false;
  showError(els.spinError, '');
  currentUser = {
    uid: chosen.uid,
    displayName: chosen.displayName,
    email: `${chosen.uid}@local.test`,
    emailVerified: true,
    photoURL: ''
  };
  isAdmin = chosen.uid === 'test-fasil';
  await refreshTestMode();
});

els.testTriggerSpinBtn.addEventListener('click', async () => {
  if (!testMode) return;
  await TestDB.saveTestEvent({ spinAt: new Date(Date.now() - 1000).toISOString() });
  const res = await TestDB.runTestAutoDraw();
  await refreshTestMode();
  if (res.status === 'drawn') {
    showToast(`Matched ${res.count} test friends 1-to-1! Click Spin & reveal.`);
  } else if (res.status === 'need_more') {
    showToast('Add at least 2 test friends first.');
  } else {
    showToast('Already matched — switch test users to reveal each match!');
  }
});

els.testResetDrawBtn.addEventListener('click', async () => {
  if (!testMode) return;
  isSpinningReveal = false;
  showError(els.spinError, '');
  await TestDB.resetTestDraw();
  myAssignmentRevealedLocal = false;
  await refreshTestMode();
  showToast('Test draw reset in IndexedDB.');
});

els.testAddFriendForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!testMode) return;
  const name = els.testFriendName.value.trim().slice(0, 80);
  const wishlist = els.testFriendWish.value.trim().slice(0, 300);
  if (!name) return;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'friend';
  const uid = `test-${slug}-${Math.random().toString(36).slice(2, 6)}`;
  await TestDB.addOrUpdateTestParticipant({ uid, displayName: name, wishlist });
  els.testFriendName.value = '';
  els.testFriendWish.value = '';
  await refreshTestMode();
  showToast(`Added ${name} to IndexedDB.`);
});

els.downloadIcsBtn.addEventListener('click', downloadEventIcs);

els.settingsBtn.addEventListener('click', () => {
  applyTheme(getStoredTheme());
  els.snowToggle.checked = snowEnabled;
  els.settingsDialog.showModal();
});
for (const btn of els.settingsDialog.querySelectorAll('[data-theme]')) {
  btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
}
els.snowToggle.addEventListener('change', () => {
  snowEnabled = els.snowToggle.checked;
  try { localStorage.setItem(SNOW_KEY, String(snowEnabled)); } catch {}
  syncSnow();
});
REDUCED_MOTION?.addEventListener?.('change', syncSnow);

async function showRememberedLoginBanner() {
  const saved = await LoginCache.getRememberedLogin();
  if (saved?.email) {
    const label = saved.displayName ? `${saved.displayName} (${saved.email})` : saved.email;
    els.rememberedLoginNote.textContent = `Last signed in on this device (IndexedDB): ${label}`;
    els.rememberedLoginNote.hidden = false;
  } else {
    els.rememberedLoginNote.hidden = true;
  }
}

/* ---------- Auth State (instant UI switch!) ---------- */
onAuthStateChanged(auth, (user) => {
  if (testMode) return;
  els.loadingView.hidden = true;
  showError(els.globalError, '');
  currentUser = user;
  isAdmin = isAdminUser(user);
  myAssignmentRevealedLocal = false;
  autoDrawAttemptedForSpin = null;

  if (!user) {
    clearListeners();
    eventData = null;
    participants = [];
    myAssignment = null;
    els.authGateView.hidden = false;
    els.appView.hidden = true;
    els.headerAuthBtn.hidden = true;
    showRememberedLoginBanner();
    return;
  }

  els.rememberedLoginNote.hidden = true;
  els.authGateView.hidden = true;
  els.appView.hidden = false;
  els.testModeBar.hidden = true;
  els.headerAuthBtn.hidden = false;
  els.headerAvatar.textContent = getInitials(user.displayName || user.email);
  els.headerUserLabel.textContent = (user.displayName || user.email?.split('@')[0] || 'Account').trim().split(/\s+/)[0];
  renderAdminCard();

  LoginCache.saveRememberedLogin(user);
  syncUserProfile(user);
  startDataListeners();
});

// Update countdowns and trigger automated draw right at spinAt
let lastSpinState = false;
setInterval(() => {
  if (!currentUser || !eventData) return;
  renderSchedule();
  if (!isSpinningReveal) {
    renderSpinReveal();
  }
  renderJoinCard();
  const reached = isSpinTimeReachedNow();
  if (reached && !lastSpinState) {
    attachAssignmentListener();
    tryAutoDraw();
  }
  lastSpinState = reached;
}, 1000);

applyTheme(getStoredTheme());
syncSnow();
