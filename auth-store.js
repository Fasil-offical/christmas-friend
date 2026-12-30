(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChristmasFriendAuth = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Local-first account & saved-events store.
   *
   * NOTE: "Now just code / Later cloud"
   * This adapter persists accounts and saved Christmas Friend events in localStorage
   * so everything works offline with zero backend. To connect Firebase Auth / Firestore
   * or a custom API later, implement the same async method signatures below:
   *   - getSession()
   *   - signUp({ name, email, password })
   *   - signIn({ email, password })
   *   - signOut()
   *   - listEvents()
   *   - saveEvent(eventData)
   *   - deleteEvent(eventId)
   */

  const USERS_KEY = 'cf-local-users-v1';
  const SESSION_KEY = 'cf-local-session-v1';
  const EVENTS_KEY_PREFIX = 'cf-local-events-v1:';

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / privacy mode errors.
    }
  }

  function removeKey(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore errors.
    }
  }

  function randomHex(byteLength) {
    const bytes = new Uint8Array(byteLength);
    if (globalThis.crypto?.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < byteLength; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashPassword(password, salt) {
    const input = `${salt}:${password}`;
    if (globalThis.crypto?.subtle && typeof TextEncoder === 'function') {
      const data = new TextEncoder().encode(input);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight fallback only for non-secure contexts where SubtleCrypto is unavailable.
    let hash = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `fallback-${(hash >>> 0).toString(16)}`;
  }

  function normalizeEmail(email) {
    return String(email ?? '').trim().toLowerCase();
  }

  function toPublicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      provider: 'local'
    };
  }

  function getUsers() {
    return readJson(USERS_KEY, []);
  }

  function setUsers(users) {
    writeJson(USERS_KEY, users);
  }

  async function getSession() {
    const session = readJson(SESSION_KEY, null);
    if (!session?.userId) return null;
    const user = getUsers().find((u) => u.id === session.userId);
    return toPublicUser(user);
  }

  async function signUp({ name, email, password }) {
    const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ');
    const cleanEmail = normalizeEmail(email);
    const cleanPass = String(password ?? '');

    if (cleanName.length < 2) {
      throw new Error('Please enter your name (at least 2 characters).');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (cleanPass.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const users = getUsers();
    if (users.some((u) => u.email === cleanEmail)) {
      throw new Error('An account with this email already exists on this device. Please sign in.');
    }

    const salt = randomHex(16);
    const passwordHash = await hashPassword(cleanPass, salt);
    const user = {
      id: `local-${randomHex(8)}`,
      name: cleanName,
      email: cleanEmail,
      salt,
      passwordHash,
      createdAt: new Date().toISOString()
    };

    users.push(user);
    setUsers(users);
    writeJson(SESSION_KEY, { userId: user.id, signedInAt: new Date().toISOString() });
    return toPublicUser(user);
  }

  async function signIn({ email, password }) {
    const cleanEmail = normalizeEmail(email);
    const cleanPass = String(password ?? '');

    if (!cleanEmail || !cleanPass) {
      throw new Error('Enter both your email and password.');
    }

    const user = getUsers().find((u) => u.email === cleanEmail);
    if (!user) {
      throw new Error('No local account found with that email. Create one first.');
    }

    const candidateHash = await hashPassword(cleanPass, user.salt);
    if (candidateHash !== user.passwordHash) {
      throw new Error('Incorrect password. Please try again.');
    }

    writeJson(SESSION_KEY, { userId: user.id, signedInAt: new Date().toISOString() });
    return toPublicUser(user);
  }

  async function signOut() {
    removeKey(SESSION_KEY);
  }

  async function listEvents() {
    const user = await getSession();
    if (!user) return [];
    return readJson(`${EVENTS_KEY_PREFIX}${user.id}`, []);
  }

  async function saveEvent(eventData) {
    const user = await getSession();
    if (!user) {
      throw new Error('Sign in to save events to your account.');
    }
    const key = `${EVENTS_KEY_PREFIX}${user.id}`;
    const events = readJson(key, []);
    const now = new Date().toISOString();

    const id = eventData.id || `evt-${randomHex(6)}`;
    const record = {
      ...eventData,
      id,
      ownerId: user.id,
      title: String(eventData.eventTitle || '').trim() || 'Christmas Friend Event',
      updatedAt: now
    };

    const existingIdx = events.findIndex((e) => e.id === id);
    if (existingIdx >= 0) {
      events[existingIdx] = record;
    } else {
      events.unshift({ ...record, createdAt: now });
    }

    writeJson(key, events);
    return record;
  }

  async function deleteEvent(eventId) {
    const user = await getSession();
    if (!user) return false;
    const key = `${EVENTS_KEY_PREFIX}${user.id}`;
    const events = readJson(key, []);
    const next = events.filter((e) => e.id !== eventId);
    writeJson(key, next);
    return next.length !== events.length;
  }

  return {
    mode: 'local',
    getSession,
    signUp,
    signIn,
    signOut,
    listEvents,
    saveEvent,
    deleteEvent
  };
});
