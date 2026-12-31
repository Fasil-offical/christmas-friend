import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { generateAssignments, verifyAssignments } from './christmas-friend.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');
const port = Number(process.env.PORT || 8080);
const DEFAULT_EVENT_ID = 'main';

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

async function handleAutoDraw(req, res) {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    return sendJson(res, 401, { error: 'Missing Authorization Bearer token.' });
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(match[1]);
  } catch {
    return sendJson(res, 401, { error: 'Invalid or expired sign-in token.' });
  }

  if (decoded.email_verified !== true) {
    return sendJson(res, 403, { error: 'Verified email required.' });
  }

  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const eventRef = adminDb.collection('events').doc(DEFAULT_EVENT_ID);
      const eventSnap = await tx.get(eventRef);
      if (!eventSnap.exists) {
        return { code: 404, body: { status: 'no_event' } };
      }

      const ev = eventSnap.data();
      if (ev.drawLocked === true) {
        return { code: 200, body: { status: 'already_drawn' } };
      }

      const spinAt = ev.spinAt?.toDate ? ev.spinAt.toDate() : null;
      if (!spinAt || Date.now() < spinAt.getTime()) {
        return {
          code: 409,
          body: { status: 'not_yet_open', spinAt: spinAt ? spinAt.toISOString() : null }
        };
      }

      const participantsSnap = await tx.get(eventRef.collection('participants'));
      const participants = participantsSnap.docs.map((d) => ({ ...d.data(), uid: d.id }));
      const isParticipant = participants.some((p) => p.uid === decoded.uid);
      const isAdminCaller = decoded.email === 'fasildeathshot@gmail.com' && decoded.email_verified === true;
      if (!isParticipant && !isAdminCaller) {
        return { code: 403, body: { error: 'Only joined participants or the admin can trigger the draw.' } };
      }
      if (participants.length < 2) {
        return {
          code: 409,
          body: { status: 'need_more_participants', count: participants.length }
        };
      }
      if (participants.length > 450) {
        return {
          code: 409,
          body: { error: 'Too many participants for a single atomic draw transaction (max 450).' }
        };
      }

      const uids = participants.map((p) => p.uid);
      const byUid = new Map(participants.map((p) => [p.uid, p]));
      const useLoop = uids.length >= 3;

      const draw = generateAssignments(uids, {
        singleCycle: useLoop,
        noMutualPairs: useLoop
      });

      const check = verifyAssignments(uids, draw.pairs, {
        singleCycle: useLoop,
        noMutualPairs: useLoop
      });
      if (!check.valid) {
        throw new Error(`Bijection verification failed: ${check.errors.join(', ')}`);
      }

      const nowTs = FieldValue.serverTimestamp();
      // Write strictly private assignments; never log or return pairings.
      for (const pair of draw.pairs) {
        const rec = byUid.get(pair.receiver);
        const aRef = eventRef.collection('assignments').doc(pair.giver);
        tx.set(aRef, {
          giverUid: pair.giver,
          receiverUid: pair.receiver,
          receiverName: String(rec?.displayName || 'Friend').slice(0, 80),
          receiverWishlist: String(rec?.wishlist || '').slice(0, 300),
          assignedAt: nowTs,
          revealedAt: null
        });
      }

      tx.update(eventRef, {
        drawLocked: true,
        drawCompletedAt: nowTs,
        updatedAt: nowTs
      });

      return { code: 200, body: { status: 'drawn', count: uids.length } };
    });

    return sendJson(res, result.code, result.body);
  } catch (err) {
    console.error('Auto-draw transaction error:', err?.message || err);
    return sendJson(res, 500, { error: 'Could not complete automated draw. Please try again.' });
  }
}

function readJsonBody(req, maxBytes = 8192) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        reject(new Error('Request body too large.'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

async function deleteCollectionIds(colRef) {
  let totalDeleted = 0;
  while (true) {
    // Use .select() so only document IDs are fetched — match fields are never loaded into memory.
    const snap = await colRef.select().limit(400).get();
    if (snap.empty) break;
    const batch = adminDb.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    totalDeleted += snap.size;
    if (snap.size < 400) break;
  }
  return totalDeleted;
}

async function handleAdminNewRound(req, res) {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    return sendJson(res, 401, { error: 'Missing Authorization Bearer token.' });
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(match[1]);
  } catch (err) {
    console.error('Admin new-round verifyIdToken failed:', err?.code || err?.message || err);
    return sendJson(res, 401, { error: 'Invalid or expired sign-in token.' });
  }

  const isAdminCaller = decoded.email === 'fasildeathshot@gmail.com' && decoded.email_verified === true;
  if (!isAdminCaller) {
    return sendJson(res, 403, { error: 'Only the admin can clear and create a new round.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const now = Date.now();
  const title = String(body.title || 'Christmas Friend').trim().slice(0, 100) || 'Christmas Friend';
  const budget = String(body.budget || '').trim().slice(0, 60);
  const note = String(body.note || '').trim().slice(0, 300);

  const parsedSpin = body.spinAt ? new Date(body.spinAt) : new Date(now + 24 * 60 * 60 * 1000);
  const parsedGift = body.giftAt ? new Date(body.giftAt) : new Date(parsedSpin.getTime() + 2 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(parsedSpin.getTime()) || Number.isNaN(parsedGift.getTime())) {
    return sendJson(res, 400, { error: 'Invalid spin or gift date.' });
  }
  if (parsedGift.getTime() < parsedSpin.getTime()) {
    return sendJson(res, 400, { error: 'Gift date must be on or after the spin date.' });
  }

  try {
    const eventRef = adminDb.collection('events').doc(DEFAULT_EVENT_ID);
    const clearedAssignments = await deleteCollectionIds(eventRef.collection('assignments'));
    const clearedParticipants = await deleteCollectionIds(eventRef.collection('participants'));

    const existing = await eventRef.get();
    const ownerId = existing.exists ? (existing.data()?.ownerId || decoded.uid) : decoded.uid;

    await eventRef.set({
      title,
      ownerId,
      spinAt: parsedSpin,
      giftAt: parsedGift,
      budget,
      note,
      drawLocked: false,
      drawCompletedAt: null,
      updatedAt: FieldValue.serverTimestamp()
    });

    return sendJson(res, 200, {
      status: 'reset',
      clearedParticipants,
      clearedAssignments
    });
  } catch (err) {
    console.error('Admin new-round error:', err?.message || err);
    return sendJson(res, 500, { error: 'Could not clear and create new round. Please try again.' });
  }
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }

  if (urlPath === '/api/auto-draw' && req.method === 'POST') {
    await handleAutoDraw(req, res);
    return;
  }

  if (urlPath === '/api/admin/new-round' && req.method === 'POST') {
    await handleAdminNewRound(req, res);
    return;
  }

  let filePath = path.join(distDir, path.normalize(urlPath === '/' ? '/index.html' : urlPath));
  if (filePath !== distDir && !filePath.startsWith(distDir + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Christmas Friend server listening on port ${port}`);
});
