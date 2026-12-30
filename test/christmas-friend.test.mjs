import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CF = require('../christmas-friend.js');

function makeSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('single-cycle mode creates a valid closed loop for 5 people', () => {
  const names = ['Asha', 'Ben', 'Diya', 'Joel', 'Maya'];
  const result = CF.generateAssignments(names, { singleCycle: true, rng: makeSeededRng(42) });

  assert.equal(result.pairs.length, 5);
  assert.equal(result.cycle.length, 5);
  const check = CF.verifyAssignments(names, result.pairs, { singleCycle: true });
  assert.equal(check.valid, true, check.errors.join(', '));
});

test('general derangement allows 2-person swap when singleCycle and noMutualPairs are false', () => {
  const names = ['Alice', 'Bob'];
  const result = CF.generateAssignments(names, {
    singleCycle: false,
    noMutualPairs: false,
    rng: makeSeededRng(1)
  });

  assert.deepEqual(result.pairs, [
    { giver: 'Alice', receiver: 'Bob' },
    { giver: 'Bob', receiver: 'Alice' }
  ]);
  const check = CF.verifyAssignments(names, result.pairs, {
    singleCycle: false,
    noMutualPairs: false
  });
  assert.equal(check.valid, true);
});

test('rejects duplicate names case-insensitively and ignores blanks', () => {
  assert.throws(
    () => CF.generateAssignments(['Neha', '  ', 'neha', 'Tom']),
    /Duplicate participant/
  );
  const cleaned = CF.normalizeParticipants(['  Asha  ', '', '  Bob\tRoy  ']);
  assert.deepEqual(cleaned, ['Asha', 'Bob Roy']);
});

test('respects directed and mutual exclusions in single-cycle mode', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F'];
  const exclusions = [
    { from: 'A', to: 'B', mutual: true },
    { from: 'C', to: 'D', mutual: false },
    { from: 'E', to: 'F', mutual: true }
  ];

  for (let seed = 1; seed <= 30; seed += 1) {
    const res = CF.generateAssignments(names, {
      singleCycle: true,
      exclusions,
      rng: makeSeededRng(seed)
    });
    const check = CF.verifyAssignments(names, res.pairs, {
      singleCycle: true,
      exclusions
    });
    assert.equal(check.valid, true, `seed ${seed}: ${check.errors.join(', ')}`);
  }
});

test('respects exclusions in general mode with noMutualPairs enabled', () => {
  const names = ['A', 'B', 'C', 'D', 'E'];
  const exclusions = [
    { from: 'A', to: 'B', mutual: true },
    { from: 'B', to: 'C', mutual: false }
  ];

  for (let seed = 1; seed <= 30; seed += 1) {
    const res = CF.generateAssignments(names, {
      singleCycle: false,
      noMutualPairs: true,
      exclusions,
      rng: makeSeededRng(seed)
    });
    const check = CF.verifyAssignments(names, res.pairs, {
      singleCycle: false,
      noMutualPairs: true,
      exclusions
    });
    assert.equal(check.valid, true, `seed ${seed}: ${check.errors.join(', ')}`);
  }
});

test('throws a clear error when exclusions make the draw impossible', () => {
  const names = ['A', 'B', 'C'];
  const exclusions = [
    { from: 'A', to: 'B', mutual: false },
    { from: 'A', to: 'C', mutual: false }
  ];

  assert.throws(
    () => CF.generateAssignments(names, { exclusions }),
    /No valid assignment exists/
  );
});

test('handles 40 participants cleanly with exclusions', () => {
  const names = Array.from({ length: 40 }, (_, i) => `Friend ${i + 1}`);
  const exclusions = [];
  for (let i = 0; i < 40; i += 2) {
    exclusions.push({ from: names[i], to: names[i + 1], mutual: true });
  }

  const res = CF.generateAssignments(names, {
    singleCycle: true,
    exclusions,
    rng: makeSeededRng(2026)
  });
  const check = CF.verifyAssignments(names, res.pairs, {
    singleCycle: true,
    exclusions
  });
  assert.equal(check.valid, true, check.errors.join(', '));
});

test('distribution is roughly uniform across repeated draws', () => {
  const names = ['A', 'B', 'C', 'D'];
  const counts = new Map(names.map((n) => [n, 0]));
  const runs = 400;

  for (let i = 0; i < runs; i += 1) {
    const res = CF.generateAssignments(names, { singleCycle: true });
    const aPair = res.pairs.find((p) => p.giver === 'A');
    counts.set(aPair.receiver, counts.get(aPair.receiver) + 1);
  }

  assert.equal(counts.get('A'), 0);
  for (const target of ['B', 'C', 'D']) {
    const count = counts.get(target);
    assert.ok(count > 75 && count < 195, `Expected roughly 133 for ${target}, got ${count}`);
  }
});

test('pickRandomFriend completes a full sequential draw without deadlocks', () => {
  const names = ['Asha', 'Ben', 'Diya', 'Joel', 'Maya'];
  const exclusions = [{ from: 'Asha', to: 'Ben', mutual: true }];

  for (let seed = 1; seed <= 25; seed += 1) {
    const rng = makeSeededRng(seed);
    const picks = [];
    for (const giver of names) {
      const receiver = CF.pickRandomFriend(giver, names, picks, {
        exclusions,
        noMutualPairs: true,
        rng
      });
      picks.push({ giver, receiver });
    }
    const check = CF.verifyAssignments(names, picks, {
      exclusions,
      noMutualPairs: true
    });
    assert.equal(check.valid, true, `seed ${seed}: ${check.errors.join(', ')}`);
  }
});

test('pickRandomFriend prevents self-pick trap on remaining participants', () => {
  const names = ['A', 'B', 'C'];
  const existing = [{ giver: 'A', receiver: 'B' }];
  // If B picked A, C would be stuck with C. Solver must pick C for B.
  const receiver = CF.pickRandomFriend('B', names, existing, { noMutualPairs: false });
  assert.equal(receiver, 'C');
});

