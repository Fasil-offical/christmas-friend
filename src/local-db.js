import * as ChristmasFriend from '../christmas-friend.js';

const DB_NAME = 'christmas-friend-test-db';
const DB_VERSION = 1;
const EVENT_KEY = 'main';

function openTestDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('participants')) db.createObjectStore('participants', { keyPath: 'uid' });
      if (!db.objectStoreNames.contains('assignments')) db.createObjectStore('assignments', { keyPath: 'giverUid' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function seedIfEmpty() {
  const db = await openTestDb();
  const tx = db.transaction(['events', 'participants'], 'readwrite');
  const evStore = tx.objectStore('events');
  const existingEv = await reqPromise(evStore.get(EVENT_KEY));
  if (!existingEv) {
    const now = Date.now();
    const spinMs = now + 5 * 60 * 1000;
    const giftMs = now + 2 * 24 * 60 * 60 * 1000;
    evStore.put({
      id: EVENT_KEY,
      title: 'Test Christmas Friend',
      spinAt: new Date(spinMs).toISOString(),
      giftAt: new Date(giftMs).toISOString(),
      budget: '₹500',
      note: 'Local IndexedDB test mode — no login required.',
      drawLocked: false,
      drawCompletedAt: null
    });
    const pStore = tx.objectStore('participants');
    const sample = [
      { uid: 'test-fasil', displayName: 'Fasil (Admin)', wishlist: 'Coffee mug' },
      { uid: 'test-asha', displayName: 'Asha', wishlist: 'Mystery novel' },
      { uid: 'test-ben', displayName: 'Ben', wishlist: 'Desk plant' },
      { uid: 'test-diya', displayName: 'Diya', wishlist: 'Scented candle' },
      { uid: 'test-joel', displayName: 'Joel', wishlist: 'Dark chocolates' }
    ];
    for (const p of sample) {
      pStore.put({
        ...p,
        hasRevealed: false,
        joinedAt: new Date().toISOString()
      });
    }
  }
  await txPromise(tx);
  db.close();
}

export async function loadSnapshot() {
  await seedIfEmpty();
  const db = await openTestDb();
  const tx = db.transaction(['events', 'participants', 'assignments'], 'readonly');
  const event = await reqPromise(tx.objectStore('events').get(EVENT_KEY));
  const participants = await reqPromise(tx.objectStore('participants').getAll());
  const assignments = await reqPromise(tx.objectStore('assignments').getAll());
  db.close();
  participants.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  return { event, participants, assignments };
}

export async function saveTestEvent(fields) {
  const db = await openTestDb();
  const tx = db.transaction('events', 'readwrite');
  const store = tx.objectStore('events');
  const current = (await reqPromise(store.get(EVENT_KEY))) || { id: EVENT_KEY, drawLocked: false };
  store.put({
    ...current,
    ...fields,
    id: EVENT_KEY
  });
  await txPromise(tx);
  db.close();
}

export async function addOrUpdateTestParticipant(participant) {
  const db = await openTestDb();
  const tx = db.transaction('participants', 'readwrite');
  const store = tx.objectStore('participants');
  const existing = await reqPromise(store.get(participant.uid));
  store.put({
    uid: participant.uid,
    displayName: participant.displayName,
    wishlist: participant.wishlist || '',
    hasRevealed: existing ? Boolean(existing.hasRevealed) : false,
    joinedAt: existing?.joinedAt || new Date().toISOString()
  });
  await txPromise(tx);
  db.close();
}

export async function removeTestParticipant(uid) {
  const db = await openTestDb();
  const tx = db.transaction(['participants', 'assignments'], 'readwrite');
  tx.objectStore('participants').delete(uid);
  tx.objectStore('assignments').delete(uid);
  await txPromise(tx);
  db.close();
}

export async function runTestAutoDraw() {
  const db = await openTestDb();
  const tx = db.transaction(['events', 'participants', 'assignments'], 'readwrite');
  const evStore = tx.objectStore('events');
  const pStore = tx.objectStore('participants');
  const aStore = tx.objectStore('assignments');

  const ev = await reqPromise(evStore.get(EVENT_KEY));
  if (ev?.drawLocked) {
    db.close();
    return { status: 'already_drawn' };
  }

  const participants = await reqPromise(pStore.getAll());
  if (participants.length < 2) {
    db.close();
    return { status: 'need_more' };
  }

  const uids = participants.map((p) => p.uid);
  const byUid = new Map(participants.map((p) => [p.uid, p]));
  const useLoop = uids.length >= 3;
  const draw = ChristmasFriend.generateAssignments(uids, {
    singleCycle: useLoop,
    noMutualPairs: useLoop
  });

  const nowIso = new Date().toISOString();
  aStore.clear();
  for (const pair of draw.pairs) {
    const rec = byUid.get(pair.receiver);
    aStore.put({
      giverUid: pair.giver,
      receiverUid: pair.receiver,
      receiverName: rec?.displayName || 'Friend',
      receiverWishlist: rec?.wishlist || '',
      assignedAt: nowIso,
      revealedAt: null
    });
  }
  evStore.put({
    ...ev,
    drawLocked: true,
    drawCompletedAt: nowIso
  });

  await txPromise(tx);
  db.close();
  return { status: 'drawn', count: uids.length };
}

export async function markTestRevealed(uid) {
  const db = await openTestDb();
  const tx = db.transaction(['participants', 'assignments'], 'readwrite');
  const pStore = tx.objectStore('participants');
  const aStore = tx.objectStore('assignments');

  const p = await reqPromise(pStore.get(uid));
  const a = await reqPromise(aStore.get(uid));
  const nowIso = new Date().toISOString();
  if (p) pStore.put({ ...p, hasRevealed: true });
  if (a) aStore.put({ ...a, revealedAt: a.revealedAt || nowIso });

  await txPromise(tx);
  db.close();
}

export async function resetTestDraw() {
  const db = await openTestDb();
  const tx = db.transaction(['events', 'participants', 'assignments'], 'readwrite');
  const evStore = tx.objectStore('events');
  const pStore = tx.objectStore('participants');
  const aStore = tx.objectStore('assignments');

  const ev = await reqPromise(evStore.get(EVENT_KEY));
  const allP = await reqPromise(pStore.getAll());
  aStore.clear();
  for (const p of allP) {
    pStore.put({ ...p, hasRevealed: false });
  }
  if (ev) {
    const now = Date.now();
    evStore.put({
      ...ev,
      spinAt: new Date(now + 5 * 60 * 1000).toISOString(),
      drawLocked: false,
      drawCompletedAt: null
    });
  }
  await txPromise(tx);
  db.close();
}

export async function clearAndCreateNewTestRound({ title, spinAt, giftAt, budget, note }) {
  const db = await openTestDb();
  const tx = db.transaction(['events', 'participants', 'assignments'], 'readwrite');
  tx.objectStore('assignments').clear();
  tx.objectStore('participants').clear();
  tx.objectStore('events').put({
    id: EVENT_KEY,
    title: title || 'Christmas Friend',
    spinAt,
    giftAt,
    budget: budget || '',
    note: note || '',
    drawLocked: false,
    drawCompletedAt: null
  });
  await txPromise(tx);
  db.close();
}
