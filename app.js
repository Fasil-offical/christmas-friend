(function () {
  'use strict';

  const STORAGE_KEY = 'christmas-friend-state-v2';
  const SNOW_KEY = 'cf-snow-enabled';
  const THEME_KEY = 'cf-color-scheme';
  const REDUCED_MOTION = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  const SAMPLE_PARTICIPANTS = [
    { name: 'Asha', contact: 'asha@example.com', wishlist: 'Ceramic coffee mug' },
    { name: 'Ben', contact: 'ben@example.com', wishlist: 'Scented pine candle' },
    { name: 'Diya', contact: 'diya@example.com', wishlist: 'Mini desk succulent' },
    { name: 'Joel', contact: 'joel@example.com', wishlist: 'Mystery paperback' },
    { name: 'Maya', contact: 'maya@example.com', wishlist: 'Artisan chocolates' },
    { name: 'Nikhil', contact: 'nikhil@example.com', wishlist: 'Wireless mouse pad' }
  ];

  let state = loadState();
  let currentUser = null;
  let savedEvents = [];
  let currentView = state.result ? 'reveal' : 'setup';
  let activeRevealGiver = null;
  let organizerUnlocked = false;
  let authMode = 'signin';
  let lastCopyMessage = '';
  let toastTimer = null;
  let snowEnabled = loadSnowPref();
  let isSpinning = false;
  let lastSpinnerPair = null;
  const copyTimers = new WeakMap();

  const $ = (id) => document.getElementById(id);

  const els = {
    snowCanvas: $('snowCanvas'),
    confettiCanvas: $('confettiCanvas'),
    settingsBtn: $('settingsBtn'),
    accountBtn: $('accountBtn'),
    accountAvatar: $('accountAvatar'),
    accountBtnLabel: $('accountBtnLabel'),
    tabSetup: $('tabSetup'),
    tabSpinner: $('tabSpinner'),
    tabReveal: $('tabReveal'),
    tabSaved: $('tabSaved'),
    savedCountBadge: $('savedCountBadge'),
    cloudStatusText: $('cloudStatusText'),
    saveCurrentQuickBtn: $('saveCurrentQuickBtn'),
    countdownStrip: $('countdownStrip'),
    countdownTitle: $('countdownTitle'),
    countdownMeta: $('countdownMeta'),
    countdownClock: $('countdownClock'),
    heroIcsBtn: $('heroIcsBtn'),
    setupView: $('setupView'),
    spinnerView: $('spinnerView'),
    revealView: $('revealView'),
    savedView: $('savedView'),
    addForm: $('addParticipantForm'),
    participantInput: $('participantInput'),
    participantContact: $('participantContact'),
    participantWishlist: $('participantWishlist'),
    toggleBulkBtn: $('toggleBulkBtn'),
    bulkArea: $('bulkArea'),
    bulkInput: $('bulkInput'),
    importBulkBtn: $('importBulkBtn'),
    cancelBulkBtn: $('cancelBulkBtn'),
    setupError: $('setupError'),
    participantCount: $('participantCount'),
    participantSearch: $('participantSearch'),
    shuffleListBtn: $('shuffleListBtn'),
    loadSampleBtn: $('loadSampleBtn'),
    clearAllBtn: $('clearAllBtn'),
    participantList: $('participantList'),
    eventTitle: $('eventTitle'),
    eventBudget: $('eventBudget'),
    eventDate: $('eventDate'),
    eventTime: $('eventTime'),
    eventVenue: $('eventVenue'),
    eventNote: $('eventNote'),
    setupIcsRow: $('setupIcsRow'),
    setupIcsBtn: $('setupIcsBtn'),
    singleCycleToggle: $('singleCycleToggle'),
    noMutualToggle: $('noMutualToggle'),
    mutualRuleRow: $('mutualRuleRow'),
    exclusionCount: $('exclusionCount'),
    excludeFrom: $('excludeFrom'),
    excludeTo: $('excludeTo'),
    excludeMutual: $('excludeMutual'),
    addExclusionBtn: $('addExclusionBtn'),
    exclusionError: $('exclusionError'),
    exclusionList: $('exclusionList'),
    drawBtn: $('drawBtn'),
    goSpinnerBtn: $('goSpinnerBtn'),
    spinnerProgress: $('spinnerProgress'),
    spinnerGiverSelect: $('spinnerGiverSelect'),
    spinBtn: $('spinBtn'),
    spinnerError: $('spinnerError'),
    reelStage: $('reelStage'),
    reelLabel: $('reelLabel'),
    reelName: $('reelName'),
    reelWish: $('reelWish'),
    reelActions: $('reelActions'),
    hideReelResultBtn: $('hideReelResultBtn'),
    spinnerCopySource: $('spinnerCopySource'),
    spinnerDrawnList: $('spinnerDrawnList'),
    undoSpinBtn: $('undoSpinBtn'),
    resetSpinnerBtn: $('resetSpinnerBtn'),
    openAllFromSpinnerBtn: $('openAllFromSpinnerBtn'),
    revealProgress: $('revealProgress'),
    eventSummary: $('eventSummary'),
    revealGrid: $('revealGrid'),
    redrawBtn: $('redrawBtn'),
    saveEventBtn: $('saveEventBtn'),
    organizerToggleBtn: $('organizerToggleBtn'),
    resetRevealsBtn: $('resetRevealsBtn'),
    organizerPanel: $('organizerPanel'),
    organizerTableBody: $('organizerTableBody'),
    copySummarySource: $('copySummarySource'),
    downloadCsvBtn: $('downloadCsvBtn'),
    downloadJsonBtn: $('downloadJsonBtn'),
    downloadIcsBtn: $('downloadIcsBtn'),
    newEventFromSavedBtn: $('newEventFromSavedBtn'),
    savedSignedOutBox: $('savedSignedOutBox'),
    promptSignInBtn: $('promptSignInBtn'),
    savedListWrap: $('savedListWrap'),
    savedEmptyMsg: $('savedEmptyMsg'),
    savedEventsList: $('savedEventsList'),
    toast: $('toast'),
    shuffleOverlay: $('shuffleOverlay'),
    shuffleTicker: $('shuffleTicker'),
    revealDialog: $('revealDialog'),
    confirmGiverName: $('confirmGiverName'),
    confirmRevealBtn: $('confirmRevealBtn'),
    revealStepConfirm: $('revealStepConfirm'),
    revealStepResult: $('revealStepResult'),
    resultGiverName: $('resultGiverName'),
    resultReceiverName: $('resultReceiverName'),
    resultWishlist: $('resultWishlist'),
    resultEventNote: $('resultEventNote'),
    singleCopySource: $('singleCopySource'),
    authDialog: $('authDialog'),
    authSignedOutView: $('authSignedOutView'),
    authProfileView: $('authProfileView'),
    authTabSignIn: $('authTabSignIn'),
    authTabSignUp: $('authTabSignUp'),
    authForm: $('authForm'),
    authNameWrap: $('authNameWrap'),
    authName: $('authName'),
    authEmail: $('authEmail'),
    authPassword: $('authPassword'),
    togglePassBtn: $('togglePassBtn'),
    authError: $('authError'),
    authSubmitBtn: $('authSubmitBtn'),
    profileAvatar: $('profileAvatar'),
    profileName: $('profileName'),
    profileEmail: $('profileEmail'),
    profileStats: $('profileStats'),
    openSavedFromProfileBtn: $('openSavedFromProfileBtn'),
    signOutBtn: $('signOutBtn'),
    settingsDialog: $('settingsDialog'),
    snowToggle: $('snowToggle'),
    organizerDialog: $('organizerDialog')
  };

  function defaultState() {
    return {
      id: null,
      participants: [],
      exclusions: [],
      singleCycle: true,
      noMutualPairs: true,
      eventTitle: '',
      eventBudget: '',
      eventDate: '',
      eventTime: '',
      eventVenue: '',
      eventNote: '',
      result: null,
      revealed: [],
      livePicks: []
    };
  }

  function normalizeParticipantList(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map((item) => {
        if (typeof item === 'string') {
          return { name: item.trim(), contact: '', wishlist: '' };
        }
        return {
          name: String(item?.name ?? '').trim().replace(/\s+/g, ' '),
          contact: String(item?.contact ?? '').trim(),
          wishlist: String(item?.wishlist ?? '').trim()
        };
      })
      .filter((p) => p.name);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('christmas-friend-state-v1');
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...defaultState(),
        ...parsed,
        participants: normalizeParticipantList(parsed.participants),
        livePicks: Array.isArray(parsed.livePicks) ? parsed.livePicks : []
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota / privacy mode errors.
    }
  }

  function loadSnowPref() {
    try {
      const val = localStorage.getItem(SNOW_KEY);
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  }

  function getParticipantNames() {
    return state.participants.map((p) => p.name);
  }

  function findParticipant(name) {
    const key = String(name ?? '').trim().toLowerCase();
    return state.participants.find((p) => p.name.toLowerCase() === key) || null;
  }

  function getInitials(name) {
    return String(name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }

  function showError(el, msg) {
    el.textContent = msg;
    el.hidden = !msg;
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('is-visible');
    }, 2600);
  }

  /* ---------- Dialog Entry/Exit Fallback (Modern Web Guidance) ---------- */
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
  }

  async function closeAnimatedDialog(dialog, returnValue) {
    if (!dialog.open) return;
    if (!supportsTopLayerExit()) {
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
    dialog.close(returnValue);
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
      dialog.addEventListener('pointerdown', (e) => {
        pressedOut = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOut && outside(e)) closeAnimatedDialog(dialog);
      });
    }
  }

  /* ---------- Theme Toggle ---------- */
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

  /* ---------- Snowfall & Confetti Animations ---------- */
  const snowCtx = els.snowCanvas.getContext('2d');
  let flakes = [];
  let snowRaf = null;

  function resizeCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initFlakes() {
    const count = Math.min(48, Math.max(20, Math.floor(window.innerWidth / 28)));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1.2 + Math.random() * 2.4,
      vy: 0.35 + Math.random() * 0.75,
      vx: -0.25 + Math.random() * 0.5,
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
    const snowColor = getComputedStyle(document.documentElement).getPropertyValue('--snow-color').trim() || 'rgba(200,200,200,0.4)';
    snowCtx.fillStyle = snowColor;

    for (const f of flakes) {
      f.wobble += 0.015;
      f.x += f.vx + Math.sin(f.wobble) * 0.28;
      f.y += f.vy;
      if (f.y > window.innerHeight + 6) {
        f.y = -6;
        f.x = Math.random() * window.innerWidth;
      }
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
    if (flakes.length === 0) initFlakes();
    if (snowEnabled && !REDUCED_MOTION?.matches) {
      if (!snowRaf) snowRaf = requestAnimationFrame(drawSnow);
    } else if (snowRaf) {
      cancelAnimationFrame(snowRaf);
      snowRaf = null;
      snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  let confettiPieces = [];
  let confettiRaf = null;
  const confettiCtx = els.confettiCanvas.getContext('2d');

  function burstConfetti() {
    if (REDUCED_MOTION?.matches) return;
    resizeCanvas(els.confettiCanvas);
    const palette = ['#174231', '#d4a64a', '#9f2d2c', '#f4e6c1', '#2f6f54'];
    const cx = window.innerWidth / 2;
    const cy = Math.min(window.innerHeight * 0.42, 340);

    for (let i = 0; i < 65; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 7;
      confettiPieces.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.2,
        w: 5 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vrot: -0.18 + Math.random() * 0.36,
        color: palette[i % palette.length],
        life: 1
      });
    }

    if (!confettiRaf) tickConfetti();
  }

  function tickConfetti() {
    confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    confettiPieces = confettiPieces.filter((p) => p.life > 0.02);

    for (const p of confettiPieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.16;
      p.rot += p.vrot;
      p.life -= 0.014;
      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.globalAlpha = Math.max(0, p.life);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      confettiCtx.restore();
    }

    if (confettiPieces.length > 0) {
      confettiRaf = requestAnimationFrame(tickConfetti);
    } else {
      confettiRaf = null;
      confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  window.addEventListener('resize', () => {
    resizeCanvas(els.snowCanvas);
    resizeCanvas(els.confettiCanvas);
    initFlakes();
  });

  /* ---------- Gift Meeting Date/Time, Countdown & .ics ---------- */
  function getMeetingDateTime() {
    if (!state.eventDate) return null;
    const timeStr = state.eventTime || '18:00';
    const dt = new Date(`${state.eventDate}T${timeStr}:00`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  function formatMeetingSummary() {
    const dt = getMeetingDateTime();
    const parts = [];
    if (dt) {
      const dateFmt = new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      }).format(dt);
      const timeFmt = state.eventTime
        ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(dt)
        : '';
      parts.push(timeFmt ? `${dateFmt} at ${timeFmt}` : dateFmt);
    }
    if (state.eventVenue.trim()) parts.push(state.eventVenue.trim());
    if (state.eventBudget.trim()) parts.push(`Budget: ${state.eventBudget.trim()}`);
    if (state.eventNote.trim()) parts.push(state.eventNote.trim());
    return parts.join(' • ');
  }

  function renderCountdown() {
    const dt = getMeetingDateTime();
    els.setupIcsRow.hidden = !dt;
    if (!dt) {
      els.countdownStrip.hidden = true;
      return;
    }

    els.countdownStrip.hidden = false;
    els.countdownTitle.textContent = state.eventTitle.trim() || 'Christmas Friend Gift Exchange';
    els.countdownMeta.textContent = formatMeetingSummary();

    const diffMs = dt.getTime() - Date.now();
    if (diffMs <= 0) {
      els.countdownClock.innerHTML = '<span class="progress-pill">It’s gift meeting time!</span>';
      return;
    }

    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    const units = [
      ['Days', String(days)],
      ['Hrs', String(hrs).padStart(2, '0')],
      ['Min', String(mins).padStart(2, '0')],
      ['Sec', String(secs).padStart(2, '0')]
    ];

    els.countdownClock.replaceChildren(
      ...units.map(([lbl, num]) => {
        const box = document.createElement('div');
        box.className = 'cd-unit';
        const n = document.createElement('span');
        n.className = 'cd-num';
        n.textContent = num;
        const l = document.createElement('span');
        l.className = 'cd-lbl';
        l.textContent = lbl;
        box.append(n, l);
        return box;
      })
    );
  }

  function toIcsUtc(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }

  function escapeIcsText(val) {
    return String(val ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');
  }

  function downloadIcs() {
    const start = getMeetingDateTime();
    if (!start) {
      showToast('Set a gift meeting date first.');
      return;
    }
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    const title = state.eventTitle.trim() || 'Christmas Friend Gift Exchange';
    const descParts = [];
    if (state.eventBudget.trim()) descParts.push(`Gift budget: ${state.eventBudget.trim()}`);
    if (state.eventNote.trim()) descParts.push(state.eventNote.trim());
    descParts.push(`Participants: ${state.participants.length}`);

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Christmas Friend//Gift Exchange//EN',
      'BEGIN:VEVENT',
      `UID:cf-${Date.now()}@christmas-friend.local`,
      `DTSTAMP:${toIcsUtc(new Date())}`,
      `DTSTART:${toIcsUtc(start)}`,
      `DTEND:${toIcsUtc(end)}`,
      `SUMMARY:${escapeIcsText(title)}`,
      `LOCATION:${escapeIcsText(state.eventVenue.trim())}`,
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    downloadFile('christmas-friend-meeting.ics', lines.join('\r\n'), 'text/calendar;charset=utf-8');
    showToast('Calendar invite (.ics) downloaded.');
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function escapeCsvCell(v) {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  /* ---------- Copy Button (Invoker Commands + Fallback) ---------- */
  function legacyCopy(text) {
    const prev = document.activeElement;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } finally {
      field.remove();
      prev?.focus({ preventScroll: true });
    }
  }

  function reportCopy(button, ok) {
    const tip = button.nextElementSibling;
    clearTimeout(copyTimers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');
    let msg = ok ? 'Copied' : 'Copy failed';
    if (msg === lastCopyMessage) msg += '\u00A0';
    lastCopyMessage = msg;
    if (tip) tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    requestAnimationFrame(() => {
      if (tip) tip.textContent = msg;
    });
    copyTimers.set(
      button,
      setTimeout(() => {
        button.removeAttribute('data-copied');
        button.removeAttribute('data-failed');
        if (tip) tip.textContent = '';
      }, 2000)
    );
  }

  async function copyFromTarget(button, target) {
    const text = target.matches('input, textarea') ? target.value : target.textContent.trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!legacyCopy(text)) {
        throw new Error('Clipboard unavailable');
      }
      reportCopy(button, true);
    } catch {
      reportCopy(button, legacyCopy(text));
    }
  }

  if ('CommandEvent' in window) {
    document.addEventListener('command', (e) => {
      if (e.command === '--copy') copyFromTarget(e.source, e.target);
    }, true);
  } else {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      const btn = e.target.closest('button[command="--copy"]');
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute('commandfor'));
      if (target) copyFromTarget(btn, target);
    });
  }

  /* ---------- Participants & Setup ---------- */
  function addParticipants(entries) {
    const seen = new Set(state.participants.map((p) => p.name.toLowerCase()));
    let added = 0;
    const skipped = [];

    for (const entry of entries) {
      const name = String(entry.name ?? '').trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) {
        skipped.push(name);
        continue;
      }
      seen.add(key);
      state.participants.push({
        name,
        contact: String(entry.contact ?? '').trim(),
        wishlist: String(entry.wishlist ?? '').trim()
      });
      added += 1;
    }

    if (added > 0) {
      saveState();
      renderSetup();
      renderSpinner();
    }

    if (skipped.length > 0 && added === 0) {
      showError(els.setupError, `Already in list: ${skipped.join(', ')}.`);
    } else if (skipped.length > 0) {
      showError(els.setupError, `Added ${added}. Skipped duplicate(s): ${skipped.join(', ')}.`);
    } else {
      showError(els.setupError, '');
    }
  }

  function pruneExclusionsAndPicks() {
    const valid = new Set(state.participants.map((p) => p.name.toLowerCase()));
    state.exclusions = state.exclusions.filter(
      (r) => valid.has(r.from.toLowerCase()) && valid.has(r.to.toLowerCase())
    );
    state.livePicks = state.livePicks.filter(
      (p) => valid.has(p.giver.toLowerCase()) && valid.has(p.receiver.toLowerCase())
    );
  }

  function renderSetup() {
    const count = state.participants.length;
    els.participantCount.textContent = `${count} participant${count === 1 ? '' : 's'}`;
    els.clearAllBtn.hidden = count === 0;
    els.shuffleListBtn.hidden = count < 2;
    els.participantSearch.hidden = count < 5;

    const query = els.participantSearch.value.trim().toLowerCase();
    const visible = query
      ? state.participants.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            p.wishlist.toLowerCase().includes(query) ||
            p.contact.toLowerCase().includes(query)
        )
      : state.participants;

    els.participantList.replaceChildren(
      ...visible.map((p) => {
        const li = document.createElement('li');
        li.className = 'p-card';

        const info = document.createElement('div');
        info.className = 'p-info';

        const nameEl = document.createElement('span');
        nameEl.className = 'p-name';
        nameEl.textContent = p.name;
        info.append(nameEl);

        if (p.wishlist) {
          const wishEl = document.createElement('span');
          wishEl.className = 'p-wish';
          wishEl.textContent = `Wish: ${p.wishlist}`;
          info.append(wishEl);
        }
        if (p.contact) {
          const subEl = document.createElement('span');
          subEl.className = 'p-sub';
          subEl.textContent = p.contact;
          info.append(subEl);
        }

        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'chip-remove';
        rm.setAttribute('aria-label', `Remove ${p.name}`);
        rm.textContent = '×';
        rm.addEventListener('click', () => {
          state.participants = state.participants.filter((x) => x.name !== p.name);
          pruneExclusionsAndPicks();
          saveState();
          renderSetup();
          renderSpinner();
        });

        li.append(info, rm);
        return li;
      })
    );

    // Meeting fields
    els.eventTitle.value = state.eventTitle;
    els.eventBudget.value = state.eventBudget;
    els.eventDate.value = state.eventDate;
    els.eventTime.value = state.eventTime;
    els.eventVenue.value = state.eventVenue;
    els.eventNote.value = state.eventNote;

    // Rules
    els.singleCycleToggle.checked = state.singleCycle;
    if (state.singleCycle) {
      els.noMutualToggle.checked = true;
      els.noMutualToggle.disabled = true;
      els.mutualRuleRow.classList.add('is-disabled');
    } else {
      els.noMutualToggle.disabled = false;
      els.noMutualToggle.checked = state.noMutualPairs;
      els.mutualRuleRow.classList.remove('is-disabled');
    }

    // Exclusion dropdowns
    const fillSelect = (sel) => {
      const prev = sel.value;
      sel.replaceChildren();
      if (count === 0) {
        sel.append(Object.assign(document.createElement('option'), { value: '', textContent: 'Add participants first' }));
        return;
      }
      for (const p of state.participants) {
        sel.append(Object.assign(document.createElement('option'), { value: p.name, textContent: p.name }));
      }
      if (state.participants.some((p) => p.name === prev)) sel.value = prev;
    };
    fillSelect(els.excludeFrom);
    fillSelect(els.excludeTo);
    if (count >= 2 && els.excludeFrom.value === els.excludeTo.value) {
      els.excludeTo.selectedIndex = 1;
    }

    // Exclusion list
    els.exclusionCount.hidden = state.exclusions.length === 0;
    els.exclusionCount.textContent = String(state.exclusions.length);
    els.exclusionList.replaceChildren(
      ...state.exclusions.map((rule, idx) => {
        const li = document.createElement('li');
        li.className = 'rule-item';
        const span = document.createElement('span');
        span.textContent = rule.mutual ? `${rule.from} ↔ ${rule.to} (both ways)` : `${rule.from} → ${rule.to}`;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'chip-remove';
        rm.setAttribute('aria-label', `Remove rule ${rule.from} ${rule.to}`);
        rm.textContent = '×';
        rm.addEventListener('click', () => {
          state.exclusions.splice(idx, 1);
          saveState();
          renderSetup();
        });
        li.append(span, rm);
        return li;
      })
    );

    renderCountdown();
  }

  /* ---------- Full Draw with Shuffle Animation ---------- */
  async function runFullDraw() {
    showError(els.setupError, '');
    let result;
    try {
      result = window.ChristmasFriend.generateAssignments(getParticipantNames(), {
        exclusions: state.exclusions,
        singleCycle: state.singleCycle,
        noMutualPairs: state.singleCycle ? true : state.noMutualPairs
      });
    } catch (err) {
      showError(els.setupError, err.message);
      switchView('setup');
      return;
    }

    if (!REDUCED_MOTION?.matches) {
      els.shuffleOverlay.hidden = false;
      const names = getParticipantNames();
      const ticker = setInterval(() => {
        const a = names[Math.floor(Math.random() * names.length)];
        const b = names[Math.floor(Math.random() * names.length)];
        els.shuffleTicker.textContent = `${a} • ${b}`;
      }, 90);
      await new Promise((r) => setTimeout(r, 950));
      clearInterval(ticker);
      els.shuffleOverlay.hidden = true;
    }

    state.result = result;
    state.revealed = [];
    organizerUnlocked = false;
    saveState();
    switchView('reveal');
    burstConfetti();
    showToast('New Christmas Friend draw ready!');
  }

  /* ---------- Quick Random Pick Spinner ---------- */
  function renderSpinner() {
    const names = getParticipantNames();
    const drawnMap = new Set(state.livePicks.map((p) => p.giver.toLowerCase()));
    const remaining = names.filter((n) => !drawnMap.has(n.toLowerCase()));

    els.spinnerProgress.textContent = `${state.livePicks.length} / ${names.length} picked`;
    els.spinnerGiverSelect.replaceChildren();

    if (names.length === 0) {
      els.spinnerGiverSelect.append(Object.assign(document.createElement('option'), { value: '', textContent: 'Add participants in Setup first' }));
      els.spinBtn.disabled = true;
    } else if (remaining.length === 0) {
      els.spinnerGiverSelect.append(Object.assign(document.createElement('option'), { value: '', textContent: 'Everyone has drawn!' }));
      els.spinBtn.disabled = true;
    } else {
      for (const n of remaining) {
        els.spinnerGiverSelect.append(Object.assign(document.createElement('option'), { value: n, textContent: n }));
      }
      els.spinBtn.disabled = false;
    }

    els.spinnerDrawnList.replaceChildren(
      ...names.map((n) => {
        const badge = document.createElement('span');
        const done = drawnMap.has(n.toLowerCase());
        badge.className = `mini-badge${done ? ' done' : ''}`;
        badge.textContent = done ? `✓ ${n}` : n;
        return badge;
      })
    );

    els.undoSpinBtn.hidden = state.livePicks.length === 0;
    els.resetSpinnerBtn.hidden = state.livePicks.length === 0;
    els.openAllFromSpinnerBtn.hidden = state.livePicks.length < names.length || names.length < 2;
  }

  async function spinForFriend() {
    if (isSpinning) return;
    showError(els.spinnerError, '');
    const giver = els.spinnerGiverSelect.value;
    if (!giver) return;

    let receiver;
    try {
      const noMutual = !state.singleCycle ? state.noMutualPairs : state.participants.length >= 3;
      receiver = window.ChristmasFriend.pickRandomFriend(giver, getParticipantNames(), state.livePicks, {
        exclusions: state.exclusions,
        noMutualPairs: noMutual
      });
    } catch (err) {
      showError(els.spinnerError, err.message);
      return;
    }

    isSpinning = true;
    els.spinBtn.disabled = true;
    els.reelActions.hidden = true;
    els.reelWish.hidden = true;
    els.reelStage.classList.remove('is-landed');
    els.reelStage.classList.add('is-spinning');
    els.reelLabel.textContent = `Picking for ${giver}…`;

    if (!REDUCED_MOTION?.matches) {
      const pool = getParticipantNames().filter((n) => n !== giver);
      for (let i = 0; i < 16; i += 1) {
        els.reelName.textContent = pool[i % pool.length] || '?';
        await new Promise((r) => setTimeout(r, 55 + i * 8));
      }
    }

    state.livePicks.push({ giver, receiver });
    lastSpinnerPair = { giver, receiver };
    saveState();

    els.reelStage.classList.remove('is-spinning');
    els.reelStage.classList.add('is-landed');
    els.reelLabel.textContent = `${giver}’s Christmas Friend`;
    els.reelName.textContent = receiver;

    const recProfile = findParticipant(receiver);
    if (recProfile?.wishlist) {
      els.reelWish.textContent = `Wishlist hint: ${recProfile.wishlist}`;
      els.reelWish.hidden = false;
    }

    const meetLine = formatMeetingSummary();
    els.spinnerCopySource.textContent =
      `Hi ${giver}, your Christmas Friend is ${receiver}!` +
      (recProfile?.wishlist ? ` Wishlist: ${recProfile.wishlist}.` : '') +
      (meetLine ? ` Gift meeting: ${meetLine}.` : '');

    els.reelActions.hidden = false;
    isSpinning = false;
    burstConfetti();
    renderSpinner();
  }

  /* ---------- Reveal View ---------- */
  function formatSlip(pair) {
    const rec = findParticipant(pair.receiver);
    const meet = formatMeetingSummary();
    const parts = [`${pair.giver} → ${pair.receiver}`];
    if (rec?.wishlist) parts.push(`Wishlist: ${rec.wishlist}`);
    if (meet) parts.push(meet);
    return parts.join(' | ');
  }

  function renderReveal() {
    const pairs = state.result?.pairs || [];
    const revealedSet = new Set(state.revealed);
    els.revealProgress.textContent = `${revealedSet.size} / ${pairs.length} revealed`;

    const summary = formatMeetingSummary();
    const titlePrefix = state.eventTitle.trim() ? `${state.eventTitle.trim()} — ` : '';
    els.eventSummary.textContent = summary ? `${titlePrefix}${summary}` : state.eventTitle.trim();
    els.eventSummary.hidden = !els.eventSummary.textContent;

    els.revealGrid.replaceChildren(
      ...pairs.map((pair) => {
        const done = revealedSet.has(pair.giver);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `person-card${done ? ' is-revealed' : ''}`;
        btn.addEventListener('click', () => openRevealDialog(pair.giver));

        const top = document.createElement('span');
        top.className = 'person-card-seal';
        top.setAttribute('aria-hidden', 'true');
        top.textContent = done ? '✓' : '✶';

        const name = document.createElement('span');
        name.className = 'person-card-name';
        name.textContent = pair.giver;

        const status = document.createElement('span');
        status.className = 'person-card-status';
        status.textContent = done ? 'Viewed (tap again)' : 'Open sealed envelope';

        btn.append(top, name, status);
        return btn;
      })
    );

    els.organizerPanel.hidden = !organizerUnlocked;
    els.organizerToggleBtn.textContent = organizerUnlocked ? 'Hide all pairings' : 'View all pairings';

    const header = state.eventTitle.trim() ? `${state.eventTitle.trim()}\n` : 'Christmas Friend Pairings\n';
    els.copySummarySource.textContent = header + pairs.map(formatSlip).join('\n');

    els.organizerTableBody.replaceChildren(
      ...pairs.map((pair) => {
        const rec = findParticipant(pair.receiver);
        const tr = document.createElement('tr');
        const tdG = document.createElement('td');
        tdG.textContent = pair.giver;
        const tdR = document.createElement('td');
        tdR.textContent = pair.receiver;
        const tdW = document.createElement('td');
        tdW.textContent = rec?.wishlist || '—';
        tr.append(tdG, tdR, tdW);
        return tr;
      })
    );
  }

  function openRevealDialog(giver) {
    const pair = state.result?.pairs.find((p) => p.giver === giver);
    if (!pair) return;

    const rec = findParticipant(pair.receiver);
    activeRevealGiver = giver;
    els.confirmGiverName.textContent = giver;
    els.resultGiverName.textContent = giver;
    els.resultReceiverName.textContent = pair.receiver;

    els.resultWishlist.textContent = rec?.wishlist ? `Wishlist hint: ${rec.wishlist}` : '';
    els.resultWishlist.hidden = !rec?.wishlist;

    const meet = formatMeetingSummary();
    els.resultEventNote.textContent = meet;
    els.resultEventNote.hidden = !meet;

    els.singleCopySource.textContent =
      `Hi ${giver}, your Christmas Friend is ${pair.receiver}!` +
      (rec?.wishlist ? ` Wishlist: ${rec.wishlist}.` : '') +
      (meet ? ` Gift meeting: ${meet}.` : '');

    els.revealStepConfirm.hidden = false;
    els.revealStepResult.hidden = true;
    els.revealDialog.showModal();
  }

  /* ---------- Accounts & Saved Events ---------- */
  async function refreshAccountUI() {
    currentUser = await window.ChristmasFriendAuth.getSession();
    if (currentUser) {
      const initials = getInitials(currentUser.name);
      els.accountAvatar.textContent = initials;
      els.accountAvatar.hidden = false;
      els.accountBtnLabel.textContent = currentUser.name.split(' ')[0];
      els.cloudStatusText.textContent = `Signed in locally as ${currentUser.email} — saved events stay in this browser until Cloud sync is added.`;
      els.saveCurrentQuickBtn.hidden = false;
      savedEvents = await window.ChristmasFriendAuth.listEvents();
      els.savedCountBadge.hidden = savedEvents.length === 0;
      els.savedCountBadge.textContent = String(savedEvents.length);
    } else {
      els.accountAvatar.hidden = true;
      els.accountBtnLabel.textContent = 'Sign in';
      els.cloudStatusText.textContent = 'Local mode — accounts, drawings, and meeting plans stay in this browser. Cloud sync can be connected later.';
      els.saveCurrentQuickBtn.hidden = true;
      savedEvents = [];
      els.savedCountBadge.hidden = true;
    }
    renderSavedEvents();
  }

  function renderSavedEvents() {
    els.savedSignedOutBox.hidden = Boolean(currentUser);
    els.savedListWrap.hidden = !currentUser;
    if (!currentUser) return;

    els.savedEmptyMsg.hidden = savedEvents.length > 0;
    els.savedEventsList.replaceChildren(
      ...savedEvents.map((evt) => {
        const li = document.createElement('li');
        li.className = 'saved-item';

        const meta = document.createElement('div');
        meta.className = 'saved-meta';
        const title = document.createElement('strong');
        title.textContent = evt.title || 'Christmas Friend Event';
        const detail = document.createElement('span');
        detail.className = 'help-text';
        const info = [`${evt.participants?.length || 0} friends`];
        if (evt.eventDate) info.push(evt.eventDate + (evt.eventTime ? ` ${evt.eventTime}` : ''));
        if (evt.result) info.push('Draw ready');
        detail.textContent = info.join(' • ');
        meta.append(title, detail);

        const actions = document.createElement('div');
        actions.className = 'saved-actions';
        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'btn btn-secondary btn-sm';
        loadBtn.textContent = 'Open';
        loadBtn.addEventListener('click', () => {
          state = {
            ...defaultState(),
            ...evt,
            participants: normalizeParticipantList(evt.participants)
          };
          saveState();
          renderSetup();
          renderSpinner();
          switchView(state.result ? 'reveal' : 'setup');
          showToast(`Loaded "${title.textContent}".`);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-quiet btn-sm danger-link';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          await window.ChristmasFriendAuth.deleteEvent(evt.id);
          await refreshAccountUI();
          showToast('Event deleted.');
        });

        actions.append(loadBtn, delBtn);
        li.append(meta, actions);
        return li;
      })
    );
  }

  async function saveCurrentEventToAccount() {
    if (!currentUser) {
      openAuthDialog('signin');
      return;
    }
    if (state.participants.length === 0 && !state.eventTitle.trim()) {
      showToast('Add a title or participants before saving.');
      return;
    }
    try {
      const saved = await window.ChristmasFriendAuth.saveEvent(state);
      state.id = saved.id;
      saveState();
      await refreshAccountUI();
      showToast(`Saved "${saved.title}" to your local account.`);
    } catch (err) {
      showToast(err.message);
    }
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isUp = mode === 'signup';
    els.authTabSignIn.classList.toggle('is-active', !isUp);
    els.authTabSignIn.setAttribute('aria-selected', String(!isUp));
    els.authTabSignUp.classList.toggle('is-active', isUp);
    els.authTabSignUp.setAttribute('aria-selected', String(isUp));
    els.authNameWrap.hidden = !isUp;
    els.authPassword.autocomplete = isUp ? 'new-password' : 'current-password';
    els.authSubmitBtn.textContent = isUp ? 'Create local account' : 'Sign in';
    showError(els.authError, '');
  }

  function openAuthDialog(mode = 'signin') {
    showError(els.authError, '');
    if (currentUser) {
      els.authSignedOutView.hidden = true;
      els.authProfileView.hidden = false;
      els.profileAvatar.textContent = getInitials(currentUser.name);
      els.profileName.textContent = currentUser.name;
      els.profileEmail.textContent = currentUser.email;
      els.profileStats.textContent = `${savedEvents.length} saved event${savedEvents.length === 1 ? '' : 's'} on this browser.`;
    } else {
      els.authSignedOutView.hidden = false;
      els.authProfileView.hidden = true;
      setAuthMode(mode);
    }
    els.authDialog.showModal();
  }

  /* ---------- Navigation ---------- */
  function switchView(view) {
    if (view === 'reveal' && !state.result) view = 'setup';
    currentView = view;

    els.tabReveal.hidden = !state.result;
    els.setupView.hidden = view !== 'setup';
    els.spinnerView.hidden = view !== 'spinner';
    els.revealView.hidden = view !== 'reveal';
    els.savedView.hidden = view !== 'saved';

    for (const tab of [els.tabSetup, els.tabSpinner, els.tabReveal, els.tabSaved]) {
      tab.classList.toggle('is-active', tab.dataset.view === view);
    }

    if (view === 'setup') renderSetup();
    if (view === 'spinner') renderSpinner();
    if (view === 'reveal') renderReveal();
    if (view === 'saved') renderSavedEvents();
  }

  /* ---------- Wire Events ---------- */
  for (const tab of [els.tabSetup, els.tabSpinner, els.tabReveal, els.tabSaved]) {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  }

  els.addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.participantInput.value.trim();
    if (!name) return;
    addParticipants([
      {
        name,
        contact: els.participantContact.value,
        wishlist: els.participantWishlist.value
      }
    ]);
    els.participantInput.value = '';
    els.participantContact.value = '';
    els.participantWishlist.value = '';
    els.participantInput.focus();
  });

  els.toggleBulkBtn.addEventListener('click', () => {
    const open = els.bulkArea.hidden;
    els.bulkArea.hidden = !open;
    els.toggleBulkBtn.setAttribute('aria-expanded', String(open));
    if (open) els.bulkInput.focus();
  });

  els.cancelBulkBtn.addEventListener('click', () => {
    els.bulkArea.hidden = true;
    els.toggleBulkBtn.setAttribute('aria-expanded', 'false');
  });

  els.importBulkBtn.addEventListener('click', () => {
    const lines = els.bulkInput.value.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const parsed = [];
    for (const line of lines) {
      if (line.includes('|')) {
        const [name, wishlist = '', contact = ''] = line.split('|');
        parsed.push({ name, wishlist, contact });
      } else {
        for (const chunk of line.split(',')) {
          parsed.push({ name: chunk, wishlist: '', contact: '' });
        }
      }
    }
    addParticipants(parsed);
    els.bulkInput.value = '';
    els.bulkArea.hidden = true;
    els.toggleBulkBtn.setAttribute('aria-expanded', 'false');
  });

  els.participantSearch.addEventListener('input', renderSetup);

  els.shuffleListBtn.addEventListener('click', () => {
    state.participants = window.ChristmasFriend.shuffle(state.participants);
    saveState();
    renderSetup();
    showToast('Participants shuffled.');
  });

  els.loadSampleBtn.addEventListener('click', () => {
    state.participants = SAMPLE_PARTICIPANTS.map((p) => ({ ...p }));
    state.exclusions = [{ from: 'Asha', to: 'Ben', mutual: true }];
    if (!state.eventTitle) state.eventTitle = 'Christmas Friend 2026';
    if (!state.eventBudget) state.eventBudget = '₹500';
    if (!state.eventDate) {
      const next = new Date();
      next.setDate(next.getDate() + 5);
      state.eventDate = next.toISOString().slice(0, 10);
    }
    if (!state.eventTime) state.eventTime = '18:00';
    if (!state.eventVenue) state.eventVenue = 'Community Hall';
    saveState();
    showError(els.setupError, '');
    renderSetup();
    renderSpinner();
  });

  els.clearAllBtn.addEventListener('click', () => {
    state = defaultState();
    saveState();
    showError(els.setupError, '');
    switchView('setup');
  });

  for (const [el, key] of [
    [els.eventTitle, 'eventTitle'],
    [els.eventBudget, 'eventBudget'],
    [els.eventDate, 'eventDate'],
    [els.eventTime, 'eventTime'],
    [els.eventVenue, 'eventVenue'],
    [els.eventNote, 'eventNote']
  ]) {
    el.addEventListener('input', () => {
      state[key] = el.value;
      saveState();
      renderCountdown();
    });
  }

  els.setupIcsBtn.addEventListener('click', downloadIcs);
  els.heroIcsBtn.addEventListener('click', downloadIcs);
  els.downloadIcsBtn.addEventListener('click', downloadIcs);

  els.singleCycleToggle.addEventListener('change', () => {
    state.singleCycle = els.singleCycleToggle.checked;
    saveState();
    renderSetup();
  });

  els.noMutualToggle.addEventListener('change', () => {
    state.noMutualPairs = els.noMutualToggle.checked;
    saveState();
  });

  els.addExclusionBtn.addEventListener('click', () => {
    const from = els.excludeFrom.value;
    const to = els.excludeTo.value;
    const mutual = els.excludeMutual.checked;
    if (!from || !to) return showError(els.exclusionError, 'Add at least two participants first.');
    if (from === to) return showError(els.exclusionError, 'A friend is already excluded from drawing themselves.');
    const exists = state.exclusions.some(
      (r) => (r.from === from && r.to === to && (r.mutual || !mutual)) || (r.mutual && r.from === to && r.to === from)
    );
    if (exists) return showError(els.exclusionError, 'That rule already exists.');
    state.exclusions.push({ from, to, mutual });
    saveState();
    showError(els.exclusionError, '');
    renderSetup();
  });

  els.drawBtn.addEventListener('click', runFullDraw);
  els.redrawBtn.addEventListener('click', runFullDraw);
  els.goSpinnerBtn.addEventListener('click', () => switchView('spinner'));

  els.spinBtn.addEventListener('click', spinForFriend);
  els.hideReelResultBtn.addEventListener('click', () => {
    els.reelLabel.textContent = 'Ready for next friend';
    els.reelName.textContent = '?';
    els.reelWish.hidden = true;
    els.reelActions.hidden = true;
    els.reelStage.classList.remove('is-landed');
  });

  els.undoSpinBtn.addEventListener('click', () => {
    state.livePicks.pop();
    saveState();
    els.reelName.textContent = '?';
    els.reelLabel.textContent = 'Last pick undone';
    els.reelWish.hidden = true;
    els.reelActions.hidden = true;
    renderSpinner();
  });

  els.resetSpinnerBtn.addEventListener('click', () => {
    state.livePicks = [];
    saveState();
    els.reelName.textContent = '?';
    els.reelLabel.textContent = 'Ready to spin';
    els.reelWish.hidden = true;
    els.reelActions.hidden = true;
    renderSpinner();
  });

  els.openAllFromSpinnerBtn.addEventListener('click', () => {
    state.result = {
      pairs: state.livePicks.slice(),
      cycle: null,
      meta: {
        count: state.livePicks.length,
        singleCycle: false,
        noMutualPairs: state.noMutualPairs,
        createdAt: new Date().toISOString()
      }
    };
    state.revealed = state.livePicks.map((p) => p.giver);
    organizerUnlocked = false;
    saveState();
    switchView('reveal');
  });

  els.confirmRevealBtn.addEventListener('click', () => {
    if (!activeRevealGiver) return;
    if (!state.revealed.includes(activeRevealGiver)) {
      state.revealed.push(activeRevealGiver);
      saveState();
    }
    els.revealStepConfirm.hidden = true;
    els.revealStepResult.hidden = false;
    burstConfetti();
    renderReveal();
  });

  els.revealDialog.addEventListener('close', () => {
    els.revealDialog.returnValue = '';
    els.revealStepResult.hidden = true;
    els.revealStepConfirm.hidden = false;
    activeRevealGiver = null;
  });

  els.organizerToggleBtn.addEventListener('click', () => {
    if (organizerUnlocked) {
      organizerUnlocked = false;
      renderReveal();
      return;
    }
    els.organizerDialog.showModal();
  });

  els.organizerDialog.addEventListener('close', () => {
    const choice = els.organizerDialog.returnValue;
    els.organizerDialog.returnValue = '';
    if (choice === 'show') {
      organizerUnlocked = true;
      renderReveal();
    }
  });

  els.resetRevealsBtn.addEventListener('click', () => {
    state.revealed = [];
    saveState();
    renderReveal();
    showToast('Reveal badges reset.');
  });

  els.downloadCsvBtn.addEventListener('click', () => {
    if (!state.result) return;
    const rows = [['Giver', 'Christmas Friend', 'Wishlist', 'Contact']];
    for (const p of state.result.pairs) {
      const rec = findParticipant(p.receiver);
      rows.push([
        escapeCsvCell(p.giver),
        escapeCsvCell(p.receiver),
        escapeCsvCell(rec?.wishlist || ''),
        escapeCsvCell(rec?.contact || '')
      ]);
    }
    downloadFile('christmas-friend-pairings.csv', rows.map((r) => r.join(',')).join('\n'), 'text/csv;charset=utf-8');
  });

  els.downloadJsonBtn.addEventListener('click', () => {
    if (!state.result) return;
    const payload = {
      event: {
        title: state.eventTitle.trim() || 'Christmas Friend',
        budget: state.eventBudget.trim() || null,
        date: state.eventDate || null,
        time: state.eventTime || null,
        venue: state.eventVenue.trim() || null,
        note: state.eventNote.trim() || null
      },
      participants: state.participants,
      ...state.result
    };
    downloadFile('christmas-friend-pairings.json', JSON.stringify(payload, null, 2), 'application/json');
  });

  els.saveEventBtn.addEventListener('click', saveCurrentEventToAccount);
  els.saveCurrentQuickBtn.addEventListener('click', saveCurrentEventToAccount);
  els.newEventFromSavedBtn.addEventListener('click', () => {
    state = defaultState();
    saveState();
    switchView('setup');
  });

  // Auth events
  els.accountBtn.addEventListener('click', () => openAuthDialog('signin'));
  els.promptSignInBtn.addEventListener('click', () => openAuthDialog('signup'));
  els.authTabSignIn.addEventListener('click', () => setAuthMode('signin'));
  els.authTabSignUp.addEventListener('click', () => setAuthMode('signup'));

  els.togglePassBtn.addEventListener('click', () => {
    const show = els.authPassword.type === 'password';
    els.authPassword.type = show ? 'text' : 'password';
    els.togglePassBtn.textContent = show ? 'Hide' : 'Show';
    els.togglePassBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  els.authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError(els.authError, '');
    try {
      if (authMode === 'signup') {
        await window.ChristmasFriendAuth.signUp({
          name: els.authName.value,
          email: els.authEmail.value,
          password: els.authPassword.value
        });
        showToast('Local account created!');
      } else {
        await window.ChristmasFriendAuth.signIn({
          email: els.authEmail.value,
          password: els.authPassword.value
        });
        showToast('Signed in locally!');
      }
      els.authPassword.value = '';
      await refreshAccountUI();
      closeAnimatedDialog(els.authDialog);
    } catch (err) {
      showError(els.authError, err.message);
    }
  });

  els.openSavedFromProfileBtn.addEventListener('click', () => {
    closeAnimatedDialog(els.authDialog);
    switchView('saved');
  });

  els.signOutBtn.addEventListener('click', async () => {
    await window.ChristmasFriendAuth.signOut();
    await refreshAccountUI();
    closeAnimatedDialog(els.authDialog);
    showToast('Signed out.');
  });

  // Settings events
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

  // Boot
  applyTheme(getStoredTheme());
  syncSnow();
  refreshAccountUI();
  switchView(currentView);
  setInterval(renderCountdown, 1000);
})();
