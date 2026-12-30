(function () {
  'use strict';

  const STORAGE_KEY = 'christmas-friend-state-v1';
  const SAMPLE_NAMES = ['Asha', 'Ben', 'Diya', 'Joel', 'Maya', 'Nikhil'];

  const state = loadState();
  let activeRevealGiver = null;
  let organizerUnlocked = false;
  let lastCopyMessage = '';
  const copyTimers = new WeakMap();

  const els = {
    headerActions: document.getElementById('headerActions'),
    editSetupBtn: document.getElementById('editSetupBtn'),
    redrawBtn: document.getElementById('redrawBtn'),
    setupView: document.getElementById('setupView'),
    revealView: document.getElementById('revealView'),
    addForm: document.getElementById('addParticipantForm'),
    participantInput: document.getElementById('participantInput'),
    toggleBulkBtn: document.getElementById('toggleBulkBtn'),
    bulkArea: document.getElementById('bulkArea'),
    bulkInput: document.getElementById('bulkInput'),
    importBulkBtn: document.getElementById('importBulkBtn'),
    cancelBulkBtn: document.getElementById('cancelBulkBtn'),
    setupError: document.getElementById('setupError'),
    participantCount: document.getElementById('participantCount'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    clearAllBtn: document.getElementById('clearAllBtn'),
    participantList: document.getElementById('participantList'),
    singleCycleToggle: document.getElementById('singleCycleToggle'),
    noMutualToggle: document.getElementById('noMutualToggle'),
    mutualRuleRow: document.getElementById('mutualRuleRow'),
    exclusionCount: document.getElementById('exclusionCount'),
    excludeFrom: document.getElementById('excludeFrom'),
    excludeTo: document.getElementById('excludeTo'),
    excludeMutual: document.getElementById('excludeMutual'),
    addExclusionBtn: document.getElementById('addExclusionBtn'),
    exclusionError: document.getElementById('exclusionError'),
    exclusionList: document.getElementById('exclusionList'),
    eventTitle: document.getElementById('eventTitle'),
    eventBudget: document.getElementById('eventBudget'),
    eventDate: document.getElementById('eventDate'),
    drawBtn: document.getElementById('drawBtn'),
    revealProgress: document.getElementById('revealProgress'),
    eventSummary: document.getElementById('eventSummary'),
    revealGrid: document.getElementById('revealGrid'),
    organizerToggleBtn: document.getElementById('organizerToggleBtn'),
    resetRevealsBtn: document.getElementById('resetRevealsBtn'),
    organizerPanel: document.getElementById('organizerPanel'),
    organizerTableBody: document.getElementById('organizerTableBody'),
    copySummarySource: document.getElementById('copySummarySource'),
    downloadCsvBtn: document.getElementById('downloadCsvBtn'),
    downloadJsonBtn: document.getElementById('downloadJsonBtn'),
    revealDialog: document.getElementById('revealDialog'),
    confirmGiverName: document.getElementById('confirmGiverName'),
    confirmRevealBtn: document.getElementById('confirmRevealBtn'),
    revealStepConfirm: document.getElementById('revealStepConfirm'),
    revealStepResult: document.getElementById('revealStepResult'),
    resultGiverName: document.getElementById('resultGiverName'),
    resultReceiverName: document.getElementById('resultReceiverName'),
    resultEventNote: document.getElementById('resultEventNote'),
    singleCopySource: document.getElementById('singleCopySource'),
    organizerDialog: document.getElementById('organizerDialog')
  };

  function defaultState() {
    return {
      participants: [],
      exclusions: [],
      singleCycle: true,
      noMutualPairs: true,
      eventTitle: '',
      eventBudget: '',
      eventDate: '',
      result: null,
      revealed: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }

  function showError(el, message) {
    el.textContent = message;
    el.hidden = !message;
  }

  function formatEventLine() {
    const bits = [];
    if (state.eventTitle.trim()) bits.push(state.eventTitle.trim());
    if (state.eventBudget.trim()) bits.push(`Budget: ${state.eventBudget.trim()}`);
    if (state.eventDate.trim()) bits.push(`Date: ${state.eventDate.trim()}`);
    return bits.join(' • ');
  }

  function addNames(rawNames) {
    const existingKeys = new Set(state.participants.map((n) => n.toLowerCase()));
    const added = [];
    const skipped = [];

    for (const raw of rawNames) {
      const clean = String(raw).trim().replace(/\s+/g, ' ');
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (existingKeys.has(key)) {
        skipped.push(clean);
        continue;
      }
      existingKeys.add(key);
      state.participants.push(clean);
      added.push(clean);
    }

    if (added.length > 0) {
      saveState();
      renderSetup();
    }

    if (skipped.length > 0 && added.length === 0) {
      showError(els.setupError, `Already added: ${skipped.join(', ')}.`);
    } else if (skipped.length > 0) {
      showError(els.setupError, `Added ${added.length}. Skipped duplicate(s): ${skipped.join(', ')}.`);
    } else {
      showError(els.setupError, '');
    }
  }

  function pruneInvalidExclusions() {
    const validKeys = new Set(state.participants.map((n) => n.toLowerCase()));
    state.exclusions = state.exclusions.filter(
      (rule) => validKeys.has(rule.from.toLowerCase()) && validKeys.has(rule.to.toLowerCase())
    );
  }

  function renderSetup() {
    const count = state.participants.length;
    els.participantCount.textContent = `${count} participant${count === 1 ? '' : 's'}`;
    els.clearAllBtn.hidden = count === 0;

    els.participantList.replaceChildren();
    for (const name of state.participants) {
      const li = document.createElement('li');
      li.className = 'chip';

      const label = document.createElement('span');
      label.textContent = name;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-remove';
      btn.setAttribute('aria-label', `Remove ${name}`);
      btn.textContent = '×';
      btn.addEventListener('click', () => {
        state.participants = state.participants.filter((p) => p !== name);
        pruneInvalidExclusions();
        saveState();
        renderSetup();
      });

      li.append(label, btn);
      els.participantList.append(li);
    }

    // Rule checkboxes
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
    const fillSelect = (select) => {
      const prev = select.value;
      select.replaceChildren();
      if (state.participants.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Add participants first';
        select.append(opt);
        return;
      }
      for (const name of state.participants) {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        select.append(opt);
      }
      if (state.participants.includes(prev)) {
        select.value = prev;
      }
    };
    fillSelect(els.excludeFrom);
    fillSelect(els.excludeTo);
    if (state.participants.length >= 2 && els.excludeFrom.value === els.excludeTo.value) {
      els.excludeTo.selectedIndex = 1;
    }

    // Exclusion list
    els.exclusionCount.hidden = state.exclusions.length === 0;
    els.exclusionCount.textContent = String(state.exclusions.length);
    els.exclusionList.replaceChildren();
    state.exclusions.forEach((rule, index) => {
      const li = document.createElement('li');
      li.className = 'rule-item';

      const text = document.createElement('span');
      text.textContent = rule.mutual
        ? `${rule.from} ↔ ${rule.to} (both ways)`
        : `${rule.from} → ${rule.to}`;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute('aria-label', `Remove exclusion ${rule.from} and ${rule.to}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        state.exclusions.splice(index, 1);
        saveState();
        renderSetup();
      });

      li.append(text, removeBtn);
      els.exclusionList.append(li);
    });

    // Event fields
    els.eventTitle.value = state.eventTitle;
    els.eventBudget.value = state.eventBudget;
    els.eventDate.value = state.eventDate;
  }

  function renderReveal() {
    const pairs = state.result?.pairs || [];
    const revealedSet = new Set(state.revealed);
    els.revealProgress.textContent = `${revealedSet.size} / ${pairs.length} revealed`;

    const eventLine = formatEventLine();
    els.eventSummary.textContent = eventLine;
    els.eventSummary.hidden = !eventLine;

    els.revealGrid.replaceChildren();
    for (const pair of pairs) {
      const isDone = revealedSet.has(pair.giver);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `person-card${isDone ? ' is-revealed' : ''}`;
      card.addEventListener('click', () => openRevealDialog(pair.giver));

      const nameEl = document.createElement('span');
      nameEl.className = 'person-card-name';
      nameEl.textContent = pair.giver;

      const statusEl = document.createElement('span');
      statusEl.className = 'person-card-status';
      statusEl.textContent = isDone ? 'Viewed (tap to view again)' : 'Tap to reveal';

      card.append(nameEl, statusEl);
      els.revealGrid.append(card);
    }

    // Organizer table + copy text
    els.organizerPanel.hidden = !organizerUnlocked;
    els.organizerToggleBtn.textContent = organizerUnlocked ? 'Hide all pairings' : 'View all pairings';

    const header = eventLine ? `${eventLine}\n` : 'Christmas Friend Pairings\n';
    els.copySummarySource.textContent = header + pairs.map((p) => `${p.giver} -> ${p.receiver}`).join('\n');

    els.organizerTableBody.replaceChildren();
    for (const pair of pairs) {
      const tr = document.createElement('tr');
      const tdGiver = document.createElement('td');
      tdGiver.textContent = pair.giver;
      const tdReceiver = document.createElement('td');
      tdReceiver.textContent = pair.receiver;
      tr.append(tdGiver, tdReceiver);
      els.organizerTableBody.append(tr);
    }
  }

  function showView(mode) {
    const inReveal = mode === 'reveal' && Boolean(state.result);
    els.setupView.hidden = inReveal;
    els.revealView.hidden = !inReveal;
    els.headerActions.hidden = !inReveal;
    if (inReveal) {
      renderReveal();
    } else {
      renderSetup();
    }
  }

  function runDraw() {
    showError(els.setupError, '');
    try {
      const result = window.ChristmasFriend.generateAssignments(state.participants, {
        exclusions: state.exclusions,
        singleCycle: state.singleCycle,
        noMutualPairs: state.singleCycle ? true : state.noMutualPairs
      });
      state.result = result;
      state.revealed = [];
      organizerUnlocked = false;
      saveState();
      showView('reveal');
    } catch (err) {
      showError(els.setupError, err.message);
      showView('setup');
    }
  }

  function openRevealDialog(giver) {
    const pair = state.result?.pairs.find((p) => p.giver === giver);
    if (!pair) return;

    activeRevealGiver = giver;
    els.confirmGiverName.textContent = giver;
    els.resultGiverName.textContent = giver;
    els.resultReceiverName.textContent = pair.receiver;

    const eventLine = formatEventLine();
    els.resultEventNote.textContent = eventLine;
    els.resultEventNote.hidden = !eventLine;
    els.singleCopySource.textContent =
      `Hi ${giver}, your Christmas Friend is ${pair.receiver}!` + (eventLine ? ` (${eventLine})` : '');

    els.revealStepConfirm.hidden = false;
    els.revealStepResult.hidden = true;
    els.revealDialog.showModal();
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function escapeCsvCell(value) {
    const str = String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  // Copy button handling (Invoker Commands + fallback)
  function legacyCopy(text) {
    const previousFocus = document.activeElement;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } finally {
      field.remove();
      previousFocus?.focus({ preventScroll: true });
    }
  }

  function reportCopy(button, ok) {
    const tip = button.nextElementSibling;
    clearTimeout(copyTimers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');
    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastCopyMessage) message += '\u00A0';
    lastCopyMessage = message;
    if (tip) tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    requestAnimationFrame(() => {
      if (tip) tip.textContent = message;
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
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else if (!legacyCopy(text)) {
        throw new Error('Clipboard unavailable');
      }
      reportCopy(button, true);
    } catch {
      if (legacyCopy(text)) {
        reportCopy(button, true);
      } else {
        reportCopy(button, false);
      }
    }
  }

  if ('CommandEvent' in window) {
    document.addEventListener(
      'command',
      (event) => {
        if (event.command === '--copy') {
          copyFromTarget(event.source, event.target);
        }
      },
      true
    );
  } else {
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented) return;
      const button = event.target.closest('button[command="--copy"]');
      if (!button) return;
      const target = document.getElementById(button.getAttribute('commandfor'));
      if (target) copyFromTarget(button, target);
    });
  }

  // Fallback for browsers without <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    }
  }

  // Wire UI events
  els.addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = els.participantInput.value.trim();
    if (!value) return;
    addNames(value.split(','));
    els.participantInput.value = '';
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
    const raw = els.bulkInput.value;
    addNames(raw.split(/[\n,;]+/));
    els.bulkInput.value = '';
    els.bulkArea.hidden = true;
    els.toggleBulkBtn.setAttribute('aria-expanded', 'false');
  });

  els.loadSampleBtn.addEventListener('click', () => {
    state.participants = SAMPLE_NAMES.slice();
    state.exclusions = [{ from: 'Asha', to: 'Ben', mutual: true }];
    saveState();
    showError(els.setupError, '');
    renderSetup();
  });

  els.clearAllBtn.addEventListener('click', () => {
    state.participants = [];
    state.exclusions = [];
    state.result = null;
    state.revealed = [];
    saveState();
    showError(els.setupError, '');
    renderSetup();
  });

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

    if (!from || !to) {
      showError(els.exclusionError, 'Add at least two participants first.');
      return;
    }
    if (from === to) {
      showError(els.exclusionError, 'A participant is already excluded from drawing themselves.');
      return;
    }

    const exists = state.exclusions.some(
      (r) =>
        (r.from === from && r.to === to && (r.mutual || !mutual)) ||
        (r.mutual && r.from === to && r.to === from)
    );
    if (exists) {
      showError(els.exclusionError, 'That rule is already added.');
      return;
    }

    state.exclusions.push({ from, to, mutual });
    saveState();
    showError(els.exclusionError, '');
    renderSetup();
  });

  for (const [el, key] of [
    [els.eventTitle, 'eventTitle'],
    [els.eventBudget, 'eventBudget'],
    [els.eventDate, 'eventDate']
  ]) {
    el.addEventListener('input', () => {
      state[key] = el.value;
      saveState();
    });
  }

  els.drawBtn.addEventListener('click', runDraw);
  els.redrawBtn.addEventListener('click', runDraw);
  els.editSetupBtn.addEventListener('click', () => {
    organizerUnlocked = false;
    showView('setup');
  });

  els.confirmRevealBtn.addEventListener('click', () => {
    if (!activeRevealGiver) return;
    if (!state.revealed.includes(activeRevealGiver)) {
      state.revealed.push(activeRevealGiver);
      saveState();
    }
    els.revealStepConfirm.hidden = true;
    els.revealStepResult.hidden = false;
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
  });

  els.downloadCsvBtn.addEventListener('click', () => {
    if (!state.result) return;
    const rows = [['Giver', 'Christmas Friend (Receiver)']];
    for (const p of state.result.pairs) {
      rows.push([escapeCsvCell(p.giver), escapeCsvCell(p.receiver)]);
    }
    downloadFile('christmas-friend-pairings.csv', rows.map((r) => r.join(',')).join('\n'), 'text/csv;charset=utf-8');
  });

  els.downloadJsonBtn.addEventListener('click', () => {
    if (!state.result) return;
    const payload = {
      event: {
        title: state.eventTitle.trim() || 'Christmas Friend',
        budget: state.eventBudget.trim() || null,
        date: state.eventDate.trim() || null
      },
      ...state.result
    };
    downloadFile('christmas-friend-pairings.json', JSON.stringify(payload, null, 2), 'application/json');
  });

  showView(state.result ? 'reveal' : 'setup');
})();
