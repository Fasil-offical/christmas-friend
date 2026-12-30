import '../styles.css';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import * as ChristmasFriend from '../christmas-friend.js';
import {
  auth,
  db,
  DEFAULT_EVENT_ID,
  googleProvider,
  handleFirestoreError,
  isAdminUser,
  OperationType
} from './firebase.js';

// Normalize 127.0.0.1 -> localhost so Firebase Auth authorized domain matches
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
  tabsWrap: $('tabsWrap'),
  tabHome: $('tabHome'),
  tabGroup: $('tabGroup'),
  tabAdmin: $('tabAdmin'),
  groupCountBadge: $('groupCountBadge'),
  globalError: $('globalError'),
  loadingView: $('loadingView'),
  authGateView: $('authGateView'),
  signInGoogleBtn: $('signInGoogleBtn'),
  authFallbackBox: $('authFallbackBox'),
  authFallbackMsg: $('authFallbackMsg'),
  openStandaloneLink: $('openStandaloneLink'),
  homeView: $('homeView'),
  groupView: $('groupView'),
  adminView: $('adminView'),
  noEventNotice: $('noEventNotice'),
  noEventMsg: $('noEventMsg'),
  adminCreateEventBtn: $('adminCreateEventBtn'),
  eventHeroCard: $('eventHeroCard'),
  eventRoleTag: $('eventRoleTag'),
  eventTitleHeading: $('eventTitleHeading'),
  eventMetaLine: $('eventMetaLine'),
  downloadIcsBtn: $('downloadIcsBtn'),
  eventNoteBox: $('eventNoteBox'),
  cardLoginWindow: $('cardLoginWindow'),
  cardSpinWindow: $('cardSpinWindow'),
  cardGiftWindow: $('cardGiftWindow'),
  tlLoginDate: $('tlLoginDate'),
  tlLoginStatus: $('tlLoginStatus'),
  tlSpinDate: $('tlSpinDate'),
  tlSpinStatus: $('tlSpinStatus'),
  tlGiftDate: $('tlGiftDate'),
  tlGiftStatus: $('tlGiftStatus'),
  joinCard: $('joinCard'),
  joinHeading: $('joinHeading'),
  joinSub: $('joinSub'),
  joinBadge: $('joinBadge'),
  joinForm: $('joinForm'),
  joinName: $('joinName'),
  joinPhone: $('joinPhone'),
  joinWishlist: $('joinWishlist'),
  joinError: $('joinError'),
  leaveEventBtn: $('leaveEventBtn'),
  joinSubmitBtn: $('joinSubmitBtn'),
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
  participantsCountPill: $('participantsCountPill'),
  participantsGrid: $('participantsGrid'),
  participantsEmpty: $('participantsEmpty'),
  adminEventForm: $('adminEventForm'),
  adminTitle: $('adminTitle'),
  adminLoginStart: $('adminLoginStart'),
  adminLoginEnd: $('adminLoginEnd'),
  adminSpinAt: $('adminSpinAt'),
  adminGiftAt: $('adminGiftAt'),
  adminBudget: $('adminBudget'),
  adminVenue: $('adminVenue'),
  adminNote: $('adminNote'),
  adminSingleCycle: $('adminSingleCycle'),
  adminMutualWrap: $('adminMutualWrap'),
  adminNoMutual: $('adminNoMutual'),
  adminSaveError: $('adminSaveError'),
  adminSaveScheduleBtn: $('adminSaveScheduleBtn'),
  drawStatusPill: $('drawStatusPill'),
  exFrom: $('exFrom'),
  exTo: $('exTo'),
  exMutual: $('exMutual'),
  addExBtn: $('addExBtn'),
  exList: $('exList'),
  adminRunDrawBtn: $('adminRunDrawBtn'),
  adminResetDrawBtn: $('adminResetDrawBtn'),
  adminDrawError: $('adminDrawError'),
  adminTogglePairsBtn: $('adminTogglePairsBtn'),
  adminCsvBtn: $('adminCsvBtn'),
  adminPairsWrap: $('adminPairsWrap'),
  adminPairsBody: $('adminPairsBody'),
  adminContactsBody: $('adminContactsBody'),
  toast: $('toast'),
  accountDialog: $('accountDialog'),
  profileAvatar: $('profileAvatar'),
  profileName: $('profileName'),
  profileEmail: $('profileEmail'),
  profileRolePill: $('profileRolePill'),
  signOutBtn: $('signOutBtn'),
  settingsDialog: $('settingsDialog'),
  snowToggle: $('snowToggle'),
  shuffleOverlay: $('shuffleOverlay'),
  shuffleTicker: $('shuffleTicker')
};

// App state (synced live from Firestore)
let currentUser = null;
let isAdmin = false;
let currentView = 'home';
let eventData = null;
let participants = [];
let privateContacts = new Map();
let exclusions = [];
let adminAssignments = [];
let myAssignment = null;
let myAssignmentRevealedLocal = false;
let adminPairsVisible = false;
let unsubscribers = [];
let assignmentUnsub = null;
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

function isLoginOpenNow() {
  if (!eventData) return false;
  const now = Date.now();
  const start = toDate(eventData.loginWindowStart);
  const end = toDate(eventData.loginWindowEnd);
  if (start && now < start.getTime()) return false;
  if (end && now > end.getTime()) return false;
  return true;
}

function isSpinUnlockedNow() {
  if (!eventData) return false;
  const spin = toDate(eventData.spinAt);
  if (!spin) return true;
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
  const count = Math.min(46, Math.max(18, Math.floor(window.innerWidth / 30)));
  flakes = Array.from({ length: count }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: 1.2 + Math.random() * 2.3,
    vy: 0.32 + Math.random() * 0.7,
    vx: -0.22 + Math.random() * 0.44,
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
    f.x += f.vx + Math.sin(f.wobble) * 0.28;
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

/* ---------- Copy Handler (Modern Web Guidance) ---------- */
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

/* ---------- .ics Calendar Export ---------- */
function toIcsUtc(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
function escapeIcs(v) {
  return String(v ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
function downloadEventIcs() {
  const gift = toDate(eventData?.giftAt);
  if (!gift) return showToast('Admin has not set the gift meeting date yet.');
  const end = new Date(gift.getTime() + 90 * 60 * 1000);
  const desc = [
    eventData.budget ? `Gift budget: ${eventData.budget}` : '',
    eventData.note || '',
    eventData.spinAt ? `Spin unlocks: ${formatDateTime(eventData.spinAt)}` : ''
  ].filter(Boolean).join('\n');

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Christmas Friend//Firebase App//EN',
    'BEGIN:VEVENT', `UID:cf-${DEFAULT_EVENT_ID}-${gift.getTime()}@christmas-friend`,
    `DTSTAMP:${toIcsUtc(new Date())}`, `DTSTART:${toIcsUtc(gift)}`, `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcs(eventData.title || 'Christmas Friend Gift Exchange')}`,
    `LOCATION:${escapeIcs(eventData.venue || '')}`,
    `DESCRIPTION:${escapeIcs(desc)}`,
    'END:VEVENT', 'END:VCALENDAR'
  ];
  downloadFile('christmas-friend-meeting.ics', lines.join('\r\n'), 'text/calendar;charset=utf-8');
  showToast('Calendar invite (.ics) downloaded.');
}

/* ---------- Firestore Listeners & Profile Sync ---------- */
function clearListeners() {
  for (const unsub of unsubscribers) {
    try { unsub(); } catch {}
  }
  unsubscribers = [];
  if (assignmentUnsub) { try { assignmentUnsub(); } catch {} assignmentUnsub = null; }
}

function sanitizePhotoUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return '';
  return url.length <= 2048 ? url : '';
}

async function syncUserProfile(user) {
  const pubRef = doc(db, 'users', user.uid);
  const privRef = doc(db, 'users_private', user.uid);
  const trimmedName = String(user.displayName || '').trim();
  const displayName = (trimmedName || user.email?.split('@')[0] || 'Friend').slice(0, 80);
  const photoURL = sanitizePhotoUrl(user.photoURL);

  try {
    await setDoc(pubRef, { uid: user.uid, displayName, photoURL, updatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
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
    handleFirestoreError(err, OperationType.WRITE, `users_private/${user.uid}`);
  }
}

function attachAssignmentListener() {
  if (assignmentUnsub) { try { assignmentUnsub(); } catch {} assignmentUnsub = null; }
  if (!currentUser || !eventData?.drawLocked) {
    myAssignment = null;
    renderSpinReveal();
    return;
  }

  if (!isAdmin && !isSpinUnlockedNow()) {
    myAssignment = null;
    renderSpinReveal();
    return;
  }

  const path = `events/${DEFAULT_EVENT_ID}/assignments/${currentUser.uid}`;
  assignmentUnsub = onSnapshot(
    doc(db, 'events', DEFAULT_EVENT_ID, 'assignments', currentUser.uid),
    (snap) => {
      myAssignment = snap.exists() ? snap.data() : null;
      renderSpinReveal();
    },
    (err) => {
      // Expected if spin window just locked server-side
      if (String(err?.message || '').includes('permission')) {
        myAssignment = null;
        renderSpinReveal();
        return;
      }
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

function startDataListeners() {
  clearListeners();
  const evRef = doc(db, 'events', DEFAULT_EVENT_ID);

  unsubscribers.push(
    onSnapshot(
      evRef,
      (snap) => {
        eventData = snap.exists() ? snap.data() : null;
        attachAssignmentListener();
        renderAll();
      },
      (err) => handleFirestoreError(err, OperationType.GET, `events/${DEFAULT_EVENT_ID}`)
    )
  );

  unsubscribers.push(
    onSnapshot(
      collection(db, 'events', DEFAULT_EVENT_ID, 'participants'),
      (snap) => {
        participants = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
        renderAll();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `events/${DEFAULT_EVENT_ID}/participants`)
    )
  );

  if (isAdmin) {
    unsubscribers.push(
      onSnapshot(
        collection(db, 'events', DEFAULT_EVENT_ID, 'participants_private'),
        (snap) => {
          privateContacts = new Map(snap.docs.map((d) => [d.id, d.data()]));
          renderAdminTables();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `events/${DEFAULT_EVENT_ID}/participants_private`)
      )
    );
    unsubscribers.push(
      onSnapshot(
        collection(db, 'events', DEFAULT_EVENT_ID, 'exclusions'),
        (snap) => {
          exclusions = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          renderAdminExclusions();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `events/${DEFAULT_EVENT_ID}/exclusions`)
      )
    );
    unsubscribers.push(
      onSnapshot(
        collection(db, 'events', DEFAULT_EVENT_ID, 'assignments'),
        (snap) => {
          adminAssignments = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          renderAdminTables();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `events/${DEFAULT_EVENT_ID}/assignments`)
      )
    );
  }
}

/* ---------- Rendering ---------- */
function switchView(view) {
  if (view === 'admin' && !isAdmin) view = 'home';
  currentView = view;
  els.homeView.hidden = view !== 'home';
  els.groupView.hidden = view !== 'group';
  els.adminView.hidden = view !== 'admin';
  for (const btn of [els.tabHome, els.tabGroup, els.tabAdmin]) {
    btn.classList.toggle('is-active', btn.dataset.view === view);
  }
}

function renderSchedule() {
  if (!eventData) {
    els.noEventNotice.hidden = false;
    els.noEventMsg.textContent = isAdmin
      ? 'You are signed in as Admin. Click below to initialize the Christmas Friend event and set the login window, spin date, and gift meeting date.'
      : 'The admin hasn’t published the Christmas Friend schedule yet. Check back soon!';
    els.adminCreateEventBtn.hidden = !isAdmin;
    els.eventHeroCard.hidden = true;
    els.joinCard.hidden = true;
    els.spinRevealCard.hidden = true;
    return;
  }

  els.noEventNotice.hidden = true;
  els.eventHeroCard.hidden = false;
  els.joinCard.hidden = false;
  els.spinRevealCard.hidden = false;

  els.eventRoleTag.textContent = isAdmin ? 'Admin • Christmas Friend Event' : 'Christmas Friend Event';
  els.eventTitleHeading.textContent = eventData.title || 'Christmas Friend';
  const metaBits = [];
  if (eventData.budget) metaBits.push(`Budget: ${eventData.budget}`);
  if (eventData.venue) metaBits.push(`Venue: ${eventData.venue}`);
  els.eventMetaLine.textContent = metaBits.join(' • ');
  els.eventNoteBox.textContent = eventData.note || '';
  els.eventNoteBox.hidden = !eventData.note;
  els.downloadIcsBtn.hidden = !eventData.giftAt;

  // Timeline 1: Login / Join window
  const loginStart = toDate(eventData.loginWindowStart);
  const loginEnd = toDate(eventData.loginWindowEnd);
  const loginOpen = isLoginOpenNow();
  els.cardLoginWindow.classList.toggle('is-open', loginOpen);
  if (!loginStart && !loginEnd) {
    els.tlLoginDate.textContent = 'Open anytime';
    els.tlLoginStatus.textContent = 'Join is open';
  } else if (loginStart && Date.now() < loginStart.getTime()) {
    els.tlLoginDate.textContent = formatDateTime(loginStart);
    els.tlLoginStatus.textContent = `Opens in ${formatCountdown(loginStart)}`;
  } else if (loginEnd && Date.now() > loginEnd.getTime()) {
    els.tlLoginDate.textContent = `Closed ${formatDateTime(loginEnd)}`;
    els.tlLoginStatus.textContent = 'Login window closed';
  } else {
    els.tlLoginDate.textContent = loginEnd ? `Until ${formatDateTime(loginEnd)}` : 'Open now';
    els.tlLoginStatus.textContent = loginEnd ? formatCountdown(loginEnd) : 'Join is open';
  }

  // Timeline 2: Spin & Reveal date
  const spinAt = toDate(eventData.spinAt);
  const spinOpen = isSpinUnlockedNow();
  els.cardSpinWindow.classList.toggle('is-open', Boolean(spinOpen && eventData.drawLocked));
  if (!spinAt) {
    els.tlSpinDate.textContent = 'Open once drawn';
    els.tlSpinStatus.textContent = eventData.drawLocked ? 'Ready to spin!' : 'Waiting for draw';
  } else {
    els.tlSpinDate.textContent = formatDateTime(spinAt);
    els.tlSpinStatus.textContent = spinOpen ? 'Spin unlocked!' : formatCountdown(spinAt);
  }

  // Timeline 3: Gift meeting date
  const giftAt = toDate(eventData.giftAt);
  if (!giftAt) {
    els.tlGiftDate.textContent = 'To be announced';
    els.tlGiftStatus.textContent = 'Check back soon';
  } else {
    els.tlGiftDate.textContent = formatDateTime(giftAt);
    els.tlGiftStatus.textContent = formatCountdown(giftAt);
  }
}

function renderJoinCard() {
  if (!eventData || !currentUser) return;
  const mine = participants.find((p) => p.uid === currentUser.uid);
  const open = isLoginOpenNow();

  if (mine) {
    els.joinBadge.textContent = 'Joined ✓';
    els.joinHeading.textContent = 'Your participant card';
    els.joinSub.textContent = 'Update your name, private phone, or gift wishlist hint anytime.';
    els.joinSubmitBtn.textContent = 'Update wishlist & details';
    els.leaveEventBtn.hidden = Boolean(eventData.drawLocked && !isAdmin);
    if (document.activeElement !== els.joinName) els.joinName.value = mine.displayName || '';
    if (document.activeElement !== els.joinWishlist) els.joinWishlist.value = mine.wishlist || '';
    els.joinSubmitBtn.disabled = false;
  } else {
    const canJoin = isAdmin || (open && !eventData.drawLocked);
    els.joinBadge.textContent = eventData.drawLocked ? 'Draw locked' : (open || isAdmin ? 'Open' : 'Closed');
    els.joinHeading.textContent = 'Join the draw';
    els.joinSub.textContent = eventData.drawLocked && !isAdmin
      ? 'The draw has already been completed and locked by the admin.'
      : canJoin
        ? 'Enter your name and gift wishlist hint to join this Christmas Friend event.'
        : 'The login/join window is currently closed. Ask the admin if you need access.';
    els.joinSubmitBtn.textContent = 'Join Christmas Friend';
    els.leaveEventBtn.hidden = true;
    els.joinSubmitBtn.disabled = !canJoin;
    if (!els.joinName.value) els.joinName.value = currentUser.displayName || '';
  }
}

function renderSpinReveal() {
  if (!eventData || !currentUser) return;
  const mine = participants.find((p) => p.uid === currentUser.uid);
  const spinAt = toDate(eventData.spinAt);
  const spinUnlocked = isSpinUnlockedNow();

  els.spinError.hidden = true;
  els.copySlipWrap.hidden = true;
  els.reelWish.hidden = true;
  els.reelCountdownNote.textContent = '';

  if (!mine) {
    els.spinUnlockBadge.textContent = 'Join first';
    els.reelLabel.textContent = 'Join the draw above to participate';
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.spinRevealBtn.hidden = true;
    return;
  }

  if (!eventData.drawLocked) {
    els.spinUnlockBadge.textContent = 'Waiting for draw';
    els.reelLabel.textContent = 'Waiting for admin to run the draw';
    els.reelCountdownNote.textContent = spinAt
      ? `Scheduled spin unlock: ${formatDateTime(spinAt)} (${formatCountdown(spinAt)})`
      : 'Once everyone joins, the admin will run the fair draw.';
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.spinRevealBtn.hidden = true;
    return;
  }

  if (!spinUnlocked && !isAdmin) {
    els.spinUnlockBadge.textContent = 'Locked';
    els.reelLabel.textContent = 'Your match is sealed until spin time';
    els.reelCountdownNote.textContent = `Unlocks ${formatDateTime(spinAt)} • ${formatCountdown(spinAt)}`;
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.spinRevealBtn.hidden = true;
    return;
  }

  // Unlocked!
  els.spinUnlockBadge.textContent = spinUnlocked ? 'Unlocked' : 'Admin Preview';
  const alreadyRevealed = Boolean(myAssignment?.revealedAt || myAssignmentRevealedLocal);

  if (alreadyRevealed && myAssignment) {
    els.spinEnvelope.hidden = true;
    els.reelWindow.hidden = false;
    els.reelLabel.textContent = 'Your Christmas Friend is';
    els.reelName.textContent = myAssignment.receiverName;
    if (myAssignment.receiverWishlist) {
      els.reelWish.textContent = `Wishlist hint: ${myAssignment.receiverWishlist}`;
      els.reelWish.hidden = false;
    }
    const meet = eventData.giftAt ? `Gift meeting: ${formatDateTime(eventData.giftAt)}` : '';
    const venue = eventData.venue ? ` • ${eventData.venue}` : '';
    const budget = eventData.budget ? ` • Budget: ${eventData.budget}` : '';
    els.reelCountdownNote.textContent = `${meet}${venue}${budget}`.trim();
    els.slipCopySource.textContent =
      `My Christmas Friend is ${myAssignment.receiverName}!` +
      (myAssignment.receiverWishlist ? ` Wishlist: ${myAssignment.receiverWishlist}.` : '') +
      (meet ? ` ${meet}${venue}${budget}.` : '');
    els.copySlipWrap.hidden = false;
    els.spinRevealBtn.hidden = true;
  } else {
    els.spinEnvelope.hidden = false;
    els.reelWindow.hidden = true;
    els.reelLabel.textContent = 'Ready to spin!';
    els.reelCountdownNote.textContent = 'Make sure nobody else is peeking, then tap below to reveal your match.';
    els.spinRevealBtn.hidden = false;
    els.spinRevealBtn.disabled = !myAssignment;
  }
}

function renderParticipantsList() {
  els.groupCountBadge.textContent = String(participants.length);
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

function renderAdminForm() {
  if (!isAdmin) return;
  if (!eventData) {
    if (!els.adminTitle.value) els.adminTitle.value = 'Christmas Friend 2026';
    if (!els.adminBudget.value) els.adminBudget.value = '₹500';
    return;
  }
  const active = document.activeElement;
  if (!els.adminEventForm.contains(active)) {
    els.adminTitle.value = eventData.title || '';
    els.adminLoginStart.value = toLocalInputValue(eventData.loginWindowStart);
    els.adminLoginEnd.value = toLocalInputValue(eventData.loginWindowEnd);
    els.adminSpinAt.value = toLocalInputValue(eventData.spinAt);
    els.adminGiftAt.value = toLocalInputValue(eventData.giftAt);
    els.adminBudget.value = eventData.budget || '';
    els.adminVenue.value = eventData.venue || '';
    els.adminNote.value = eventData.note || '';
    els.adminSingleCycle.checked = Boolean(eventData.singleCycle);
    els.adminNoMutual.checked = Boolean(eventData.noMutualPairs || eventData.singleCycle);
  }
  els.adminNoMutual.disabled = els.adminSingleCycle.checked;
  els.adminMutualWrap.classList.toggle('is-disabled', els.adminSingleCycle.checked);
  els.drawStatusPill.textContent = eventData.drawLocked ? 'Drawn & locked' : 'Not drawn';
  els.adminResetDrawBtn.hidden = !eventData.drawLocked;
  els.adminCsvBtn.hidden = adminAssignments.length === 0;
}

function renderAdminExclusions() {
  if (!isAdmin) return;
  const fill = (sel) => {
    const prev = sel.value;
    sel.replaceChildren();
    if (!participants.length) {
      sel.append(Object.assign(document.createElement('option'), { value: '', textContent: 'No participants yet' }));
      return;
    }
    for (const p of participants) {
      sel.append(Object.assign(document.createElement('option'), { value: p.uid, textContent: p.displayName }));
    }
    if (participants.some((p) => p.uid === prev)) sel.value = prev;
  };
  fill(els.exFrom);
  fill(els.exTo);
  if (participants.length >= 2 && els.exFrom.value === els.exTo.value) els.exTo.selectedIndex = 1;

  const byUid = new Map(participants.map((p) => [p.uid, p.displayName]));
  els.exList.replaceChildren(
    ...exclusions.map((r) => {
      const li = document.createElement('li');
      li.className = 'rule-item';
      const label = document.createElement('span');
      const fromName = byUid.get(r.fromUid) || r.fromUid;
      const toName = byUid.get(r.toUid) || r.toUid;
      label.textContent = r.mutual ? `${fromName} ↔ ${toName} (both ways)` : `${fromName} → ${toName}`;
      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'chip-remove'; rm.textContent = '×';
      rm.setAttribute('aria-label', `Remove rule ${fromName} and ${toName}`);
      rm.addEventListener('click', async () => {
        try {
          await deleteDoc(doc(db, 'events', DEFAULT_EVENT_ID, 'exclusions', r.id));
          showToast('Exclusion removed.');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `events/${DEFAULT_EVENT_ID}/exclusions/${r.id}`);
        }
      });
      li.append(label, rm);
      return li;
    })
  );
}

function renderAdminTables() {
  if (!isAdmin) return;
  const byUid = new Map(participants.map((p) => [p.uid, p]));

  els.adminPairsWrap.hidden = !adminPairsVisible;
  els.adminTogglePairsBtn.textContent = adminPairsVisible ? 'Hide pairings' : 'Show pairings';
  els.adminCsvBtn.hidden = adminAssignments.length === 0;

  els.adminPairsBody.replaceChildren(
    ...adminAssignments.map((a) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.textContent = byUid.get(a.giverUid)?.displayName || a.giverUid;
      const td2 = document.createElement('td');
      td2.textContent = a.receiverName;
      const td3 = document.createElement('td');
      td3.textContent = a.receiverWishlist || '—';
      const td4 = document.createElement('td');
      td4.textContent = a.revealedAt ? 'Yes' : 'Not yet';
      tr.append(td1, td2, td3, td4);
      return tr;
    })
  );

  els.adminContactsBody.replaceChildren(
    ...participants.map((p) => {
      const priv = privateContacts.get(p.uid);
      const tr = document.createElement('tr');
      const td1 = document.createElement('td'); td1.textContent = p.displayName;
      const td2 = document.createElement('td'); td2.textContent = priv?.email || '—';
      const td3 = document.createElement('td'); td3.textContent = priv?.phone || '—';
      const td4 = document.createElement('td'); td4.textContent = p.wishlist || '—';
      const td5 = document.createElement('td');
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'btn btn-quiet table-action-btn danger-link';
      rmBtn.textContent = 'Remove';
      rmBtn.addEventListener('click', async () => {
        try {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', p.uid));
          batch.delete(doc(db, 'events', DEFAULT_EVENT_ID, 'participants_private', p.uid));
          await batch.commit();
          showToast(`Removed ${p.displayName}.`);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `events/${DEFAULT_EVENT_ID}/participants/${p.uid}`);
        }
      });
      td5.append(rmBtn);
      tr.append(td1, td2, td3, td4, td5);
      return tr;
    })
  );
}

function renderAll() {
  if (!currentUser) return;
  renderSchedule();
  renderJoinCard();
  renderSpinReveal();
  renderParticipantsList();
  renderAdminForm();
  renderAdminExclusions();
  renderAdminTables();
}

/* ---------- Auth Actions ---------- */
function showAuthFallback(msg) {
  els.authFallbackMsg.textContent = msg;
  els.authFallbackBox.hidden = false;
}

els.signInGoogleBtn.addEventListener('click', async () => {
  showError(els.globalError, '');
  els.authFallbackBox.hidden = true;
  if (window.self !== window.top) {
    showAuthFallback('Embedded preview blocks Google Sign-In popups. Open this page in a browser tab to sign in.');
  }
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    const code = err?.code || '';
    if (['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'].includes(code)) {
      showAuthFallback(`Sign-in could not complete in this window (${code}). Open in a full browser tab and try again.`);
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
  await signOut(auth);
  closeAnimatedDialog(els.accountDialog);
  showToast('Signed out.');
});

/* ---------- Join / Leave Actions ---------- */
els.joinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser || !eventData) return;
  showError(els.joinError, '');

  const displayName = els.joinName.value.trim().slice(0, 80);
  const phone = els.joinPhone.value.trim().slice(0, 40);
  const wishlist = els.joinWishlist.value.trim().slice(0, 300);
  if (!displayName) return showError(els.joinError, 'Please enter your display name.');

  const pubRef = doc(db, 'events', DEFAULT_EVENT_ID, 'participants', currentUser.uid);
  const privRef = doc(db, 'events', DEFAULT_EVENT_ID, 'participants_private', currentUser.uid);
  const existing = participants.find((p) => p.uid === currentUser.uid);

  try {
    const batch = writeBatch(db);
    if (!existing) {
      batch.set(pubRef, {
        uid: currentUser.uid,
        displayName,
        photoURL: sanitizePhotoUrl(currentUser.photoURL),
        wishlist,
        hasRevealed: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      batch.set(privRef, {
        uid: currentUser.uid,
        email: currentUser.email,
        phone,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.update(pubRef, {
        displayName,
        photoURL: sanitizePhotoUrl(currentUser.photoURL),
        wishlist,
        updatedAt: serverTimestamp()
      });
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        batch.update(privRef, { phone, updatedAt: serverTimestamp() });
      } else {
        batch.set(privRef, { uid: currentUser.uid, email: currentUser.email, phone, updatedAt: serverTimestamp() });
      }
    }
    await batch.commit();
    showToast(existing ? 'Wishlist updated!' : 'You joined the Christmas Friend draw!');
  } catch (err) {
    showError(els.joinError, err?.message?.includes('permission')
      ? 'Login/join window is currently closed or permission was denied.'
      : err.message);
    handleFirestoreError(err, OperationType.WRITE, `events/${DEFAULT_EVENT_ID}/participants/${currentUser.uid}`);
  }
});

els.leaveEventBtn.addEventListener('click', async () => {
  if (!currentUser) return;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', currentUser.uid));
    batch.delete(doc(db, 'events', DEFAULT_EVENT_ID, 'participants_private', currentUser.uid));
    await batch.commit();
    showToast('You left the draw.');
  } catch (err) {
    showError(els.joinError, 'Cannot leave after the draw is locked.');
  }
});

/* ---------- Spin & Reveal ---------- */
els.spinRevealBtn.addEventListener('click', async () => {
  if (!currentUser || !myAssignment) return;
  showError(els.spinError, '');
  els.spinRevealBtn.disabled = true;
  els.spinEnvelope.hidden = true;
  els.reelWindow.hidden = false;
  els.reelStage.classList.add('is-spinning');
  els.reelLabel.textContent = 'Spinning for your Christmas Friend…';

  if (!REDUCED_MOTION?.matches) {
    const pool = participants.map((p) => p.displayName).filter((n) => n !== currentUser.displayName);
    for (let i = 0; i < 16; i += 1) {
      els.reelName.textContent = pool[i % Math.max(1, pool.length)] || '★';
      await new Promise((r) => setTimeout(r, 55 + i * 8));
    }
  }

  els.reelStage.classList.remove('is-spinning');
  els.reelStage.classList.add('is-landed');
  myAssignmentRevealedLocal = true;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'events', DEFAULT_EVENT_ID, 'assignments', currentUser.uid), {
      revealedAt: serverTimestamp()
    });
    batch.update(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', currentUser.uid), {
      hasRevealed: true,
      updatedAt: serverTimestamp()
    });
    await batch.commit();
  } catch (err) {
    showError(els.spinError, err?.message?.includes('permission') ? 'Spin time has not opened yet.' : err.message);
    myAssignmentRevealedLocal = false;
    handleFirestoreError(err, OperationType.UPDATE, `events/${DEFAULT_EVENT_ID}/assignments/${currentUser.uid}`);
  }

  burstConfetti();
  renderSpinReveal();
});

/* ---------- Admin Controls ---------- */
els.adminCreateEventBtn.addEventListener('click', () => {
  switchView('admin');
  els.adminTitle.focus();
});

els.adminSingleCycle.addEventListener('change', () => {
  const sc = els.adminSingleCycle.checked;
  els.adminNoMutual.disabled = sc;
  if (sc) els.adminNoMutual.checked = true;
  els.adminMutualWrap.classList.toggle('is-disabled', sc);
});

els.adminEventForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isAdmin) return;
  showError(els.adminSaveError, '');

  const title = els.adminTitle.value.trim().slice(0, 100);
  if (!title) return showError(els.adminSaveError, 'Enter an event title.');

  const loginWindowStart = fromLocalInputValue(els.adminLoginStart.value);
  const loginWindowEnd = fromLocalInputValue(els.adminLoginEnd.value);
  const spinAt = fromLocalInputValue(els.adminSpinAt.value);
  const giftAt = fromLocalInputValue(els.adminGiftAt.value);

  if (loginWindowStart && loginWindowEnd && loginWindowStart.toMillis() > loginWindowEnd.toMillis()) {
    return showError(els.adminSaveError, 'Login close time must be after login open time.');
  }

  const payload = {
    title,
    loginWindowStart,
    loginWindowEnd,
    spinAt,
    giftAt,
    budget: els.adminBudget.value.trim().slice(0, 60),
    venue: els.adminVenue.value.trim().slice(0, 200),
    note: els.adminNote.value.trim().slice(0, 500),
    singleCycle: els.adminSingleCycle.checked,
    noMutualPairs: els.adminSingleCycle.checked ? true : els.adminNoMutual.checked,
    updatedAt: serverTimestamp()
  };

  try {
    const ref = doc(db, 'events', DEFAULT_EVENT_ID);
    if (!eventData) {
      await setDoc(ref, {
        ...payload,
        ownerId: currentUser.uid,
        drawLocked: false,
        drawCompletedAt: null
      });
    } else {
      await updateDoc(ref, payload);
    }
    showToast('Schedule & settings saved!');
  } catch (err) {
    showError(els.adminSaveError, err.message);
    handleFirestoreError(err, OperationType.WRITE, `events/${DEFAULT_EVENT_ID}`);
  }
});

els.addExBtn.addEventListener('click', async () => {
  if (!isAdmin || !eventData) return showToast('Save the event schedule first.');
  const fromUid = els.exFrom.value;
  const toUid = els.exTo.value;
  if (!fromUid || !toUid || fromUid === toUid) {
    return showError(els.adminDrawError, 'Choose two different participants for an exclusion.');
  }
  const exId = `${fromUid}_${toUid}`;
  const exRef = doc(db, 'events', DEFAULT_EVENT_ID, 'exclusions', exId);
  const existingRule = exclusions.find((r) => r.id === exId);
  try {
    if (existingRule) {
      await updateDoc(exRef, {
        mutual: els.exMutual.checked
      });
      showToast('Exclusion rule updated.');
    } else {
      await setDoc(exRef, {
        fromUid,
        toUid,
        mutual: els.exMutual.checked,
        createdAt: serverTimestamp()
      });
      showToast('Exclusion rule added.');
    }
    showError(els.adminDrawError, '');
  } catch (err) {
    showError(els.adminDrawError, err.message);
    handleFirestoreError(err, existingRule ? OperationType.UPDATE : OperationType.CREATE, `events/${DEFAULT_EVENT_ID}/exclusions/${exId}`);
  }
});

els.adminRunDrawBtn.addEventListener('click', async () => {
  if (!isAdmin || !eventData) return;
  showError(els.adminDrawError, '');
  if (participants.length < 2) return showError(els.adminDrawError, 'Need at least 2 participants joined.');

  const uids = participants.map((p) => p.uid);
  const mappedEx = exclusions.map((r) => ({ from: r.fromUid, to: r.toUid, mutual: r.mutual }));

  let draw;
  try {
    draw = ChristmasFriend.generateAssignments(uids, {
      exclusions: mappedEx,
      singleCycle: Boolean(eventData.singleCycle),
      noMutualPairs: Boolean(eventData.singleCycle || eventData.noMutualPairs)
    });
  } catch (err) {
    return showError(els.adminDrawError, err.message);
  }

  if (!REDUCED_MOTION?.matches) {
    els.shuffleOverlay.hidden = false;
    const names = participants.map((p) => p.displayName);
    const t = setInterval(() => {
      const a = names[Math.floor(Math.random() * names.length)];
      const b = names[Math.floor(Math.random() * names.length)];
      els.shuffleTicker.textContent = `${a} • ${b}`;
    }, 90);
    await new Promise((r) => setTimeout(r, 950));
    clearInterval(t);
    els.shuffleOverlay.hidden = true;
  }

  const byUid = new Map(participants.map((p) => [p.uid, p]));
  try {
    const batch = writeBatch(db);
    const nextGivers = new Set(draw.pairs.map((pair) => pair.giver));
    // Delete only assignments for givers no longer in the draw; overwrite continuing givers via set
    for (const oldA of adminAssignments) {
      if (!nextGivers.has(oldA.id)) {
        batch.delete(doc(db, 'events', DEFAULT_EVENT_ID, 'assignments', oldA.id));
      }
    }
    for (const pair of draw.pairs) {
      const rec = byUid.get(pair.receiver);
      batch.set(doc(db, 'events', DEFAULT_EVENT_ID, 'assignments', pair.giver), {
        giverUid: pair.giver,
        receiverUid: pair.receiver,
        receiverName: rec?.displayName || 'Friend',
        receiverWishlist: rec?.wishlist || '',
        assignedAt: serverTimestamp(),
        revealedAt: null
      });
      batch.update(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', pair.giver), {
        hasRevealed: false,
        updatedAt: serverTimestamp()
      });
    }
    batch.update(doc(db, 'events', DEFAULT_EVENT_ID), {
      drawLocked: true,
      drawCompletedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    await batch.commit();
    myAssignmentRevealedLocal = false;
    burstConfetti();
    showToast('Draw complete! Matches will unlock at your Spin Date.');
  } catch (err) {
    showError(els.adminDrawError, err.message);
    handleFirestoreError(err, OperationType.WRITE, `events/${DEFAULT_EVENT_ID}/assignments`);
  }
});

els.adminResetDrawBtn.addEventListener('click', async () => {
  if (!isAdmin || !eventData) return;
  try {
    const snap = await getDocs(collection(db, 'events', DEFAULT_EVENT_ID, 'assignments'));
    const batch = writeBatch(db);
    snap.forEach((d) => batch.delete(d.ref));
    for (const p of participants) {
      batch.update(doc(db, 'events', DEFAULT_EVENT_ID, 'participants', p.uid), {
        hasRevealed: false,
        updatedAt: serverTimestamp()
      });
    }
    batch.update(doc(db, 'events', DEFAULT_EVENT_ID), {
      drawLocked: false,
      drawCompletedAt: null,
      updatedAt: serverTimestamp()
    });
    await batch.commit();
    myAssignmentRevealedLocal = false;
    showToast('Draw reset.');
  } catch (err) {
    showError(els.adminDrawError, err.message);
    handleFirestoreError(err, OperationType.DELETE, `events/${DEFAULT_EVENT_ID}/assignments`);
  }
});

els.adminTogglePairsBtn.addEventListener('click', () => {
  adminPairsVisible = !adminPairsVisible;
  renderAdminTables();
});

els.adminCsvBtn.addEventListener('click', () => {
  const byUid = new Map(participants.map((p) => [p.uid, p]));
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['Giver', 'Christmas Friend', 'Wishlist', 'Revealed']];
  for (const a of adminAssignments) {
    rows.push([
      esc(byUid.get(a.giverUid)?.displayName || a.giverUid),
      esc(a.receiverName),
      esc(a.receiverWishlist || ''),
      esc(a.revealedAt ? 'Yes' : 'No')
    ]);
  }
  downloadFile('christmas-friend-pairings.csv', rows.map((r) => r.join(',')).join('\n'), 'text/csv;charset=utf-8');
});

/* ---------- UI Tabs, Settings & ICS ---------- */
for (const btn of [els.tabHome, els.tabGroup, els.tabAdmin]) {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
}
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

/* ---------- Live Auth Gate & Timer Tick ---------- */
onAuthStateChanged(auth, async (user) => {
  els.loadingView.hidden = true;
  currentUser = user;
  isAdmin = isAdminUser(user);
  myAssignmentRevealedLocal = false;

  if (!user) {
    clearListeners();
    eventData = null;
    participants = [];
    adminAssignments = [];
    myAssignment = null;
    els.authGateView.hidden = false;
    els.tabsWrap.hidden = true;
    els.headerAuthBtn.hidden = true;
    els.homeView.hidden = true;
    els.groupView.hidden = true;
    els.adminView.hidden = true;
    return;
  }

  els.authGateView.hidden = true;
  els.tabsWrap.hidden = false;
  els.headerAuthBtn.hidden = false;
  els.headerAvatar.textContent = getInitials(user.displayName || user.email);
  els.headerUserLabel.textContent = (user.displayName || user.email?.split('@')[0] || 'Account').split(' ')[0];
  els.tabAdmin.hidden = !isAdmin;
  switchView(currentView === 'admin' && !isAdmin ? 'home' : currentView);

  await syncUserProfile(user);
  startDataListeners();
});

// Keep countdown timers & spin-unlock check fresh every second
let lastUnlockedState = false;
setInterval(() => {
  if (!currentUser || !eventData) return;
  renderSchedule();
  const nowUnlocked = isSpinUnlockedNow();
  if (nowUnlocked && !lastUnlockedState && eventData.drawLocked) {
    attachAssignmentListener();
  }
  lastUnlockedState = nowUnlocked;
}, 1000);

applyTheme(getStoredTheme());
syncSnow();
