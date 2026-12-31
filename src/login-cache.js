const DB_NAME = 'christmas-friend-login';
const DB_VERSION = 1;
const STORE = 'last_login';
const KEY = 'current';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Stores non-secret login metadata (name, email, last sign-in time) in IndexedDB.
 * No passwords or tokens are stored here; Firebase Auth handles session tokens in
 * its own IndexedDB store, and all app/event data lives on the server (Firestore).
 */
export async function saveRememberedLogin(user) {
  if (!user?.uid) return;
  let db;
  try {
    db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({
        id: KEY,
        uid: user.uid,
        displayName: String(user.displayName || '').trim(),
        email: String(user.email || '').trim(),
        photoURL: typeof user.photoURL === 'string' && user.photoURL.startsWith('https://')
          ? user.photoURL
          : '',
        lastSignedInAt: new Date().toISOString()
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors in restricted browsing modes.
  } finally {
    db?.close();
  }
}

export async function getRememberedLogin() {
  let db;
  try {
    db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function clearRememberedLogin() {
  let db;
  try {
    db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch {
    // Ignore errors.
  } finally {
    db?.close();
  }
}
