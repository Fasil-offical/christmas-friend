(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChristmasFriend = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Returns a uniformly distributed random integer in [0, max).
   * Uses Web Crypto / Node crypto when available for fair draws.
   */
  function randomInt(max, rng) {
    if (typeof rng === 'function') {
      return Math.floor(rng() * max);
    }
    const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const limit = Math.floor(0x100000000 / max) * max;
      const buf = new Uint32Array(1);
      let value;
      do {
        cryptoObj.getRandomValues(buf);
        value = buf[0];
      } while (value >= limit);
      return value % max;
    }
    return Math.floor(Math.random() * max);
  }

  /**
   * In-place Fisher-Yates shuffle returning a new shuffled array.
   */
  function shuffle(items, rng) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1, rng);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Normalizes a list of participant names: trims whitespace, removes blanks,
   * and validates that there are no case-insensitive duplicates.
   */
  function normalizeParticipants(rawParticipants) {
    if (!Array.isArray(rawParticipants)) {
      throw new Error('Participants must be provided as an array of names.');
    }
    const seen = new Set();
    const participants = [];

    for (const entry of rawParticipants) {
      const name = String(entry ?? '').trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) {
        throw new Error(`Duplicate participant name: "${name}". Please make every name unique.`);
      }
      seen.add(key);
      participants.push(name);
    }
    return participants;
  }

  /**
   * Parses exclusion pairs ([giver, receiver] or { from, to }) into an index-based
   * adjacency array of forbidden receivers per giver.
   */
  function buildExclusionSets(participants, rawExclusions) {
    const indexByKey = new Map(participants.map((name, idx) => [name.toLowerCase(), idx]));
    const excluded = participants.map(() => new Set());

    if (!rawExclusions) return excluded;
    if (!Array.isArray(rawExclusions)) {
      throw new Error('Exclusions must be an array of { from, to } pairs.');
    }

    for (const rule of rawExclusions) {
      let fromName;
      let toName;
      let mutual = false;

      if (Array.isArray(rule)) {
        [fromName, toName] = rule;
      } else if (rule && typeof rule === 'object') {
        fromName = rule.from;
        toName = rule.to;
        mutual = Boolean(rule.mutual);
      } else {
        throw new Error('Each exclusion rule must be a [giver, receiver] tuple or { from, to } object.');
      }

      const fromKey = String(fromName ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      const toKey = String(toName ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!fromKey || !toKey) continue;

      if (!indexByKey.has(fromKey) || !indexByKey.has(toKey)) {
        continue;
      }

      const fromIdx = indexByKey.get(fromKey);
      const toIdx = indexByKey.get(toKey);
      excluded[fromIdx].add(toIdx);
      if (mutual) {
        excluded[toIdx].add(fromIdx);
      }
    }

    return excluded;
  }

  /**
   * Builds allowed receiver lists for every giver (excluding self and explicit rules).
   */
  function buildAllowedLists(n, excluded) {
    return Array.from({ length: n }, (_, giver) => {
      const list = [];
      for (let receiver = 0; receiver < n; receiver += 1) {
        if (receiver !== giver && !excluded[giver].has(receiver)) {
          list.push(receiver);
        }
      }
      return list;
    });
  }

  /**
   * Fast feasibility check before backtracking.
   */
  function checkBasicFeasibility(allowed) {
    const n = allowed.length;
    const inDegree = new Array(n).fill(0);

    for (let g = 0; g < n; g += 1) {
      if (allowed[g].length === 0) {
        return false;
      }
      for (const r of allowed[g]) {
        inDegree[r] += 1;
      }
    }

    for (let r = 0; r < n; r += 1) {
      if (inDegree[r] === 0) {
        return false;
      }
    }

    return true;
  }

  /**
   * Finds a randomized Hamiltonian cycle (single loop A -> B -> C -> ... -> A)
   * respecting all exclusions.
   */
  function solveSingleCycle(allowed, rng, maxSteps) {
    const n = allowed.length;
    const order = new Array(n).fill(-1);
    const visited = new Array(n).fill(false);
    const start = randomInt(n, rng);
    order[0] = start;
    visited[start] = true;

    const allowedSets = allowed.map((list) => new Set(list));
    let steps = 0;

    function backtrack(depth) {
      if (steps > maxSteps) return false;
      steps += 1;

      const current = order[depth - 1];
      if (depth === n) {
        return allowedSets[current].has(start);
      }

      const candidates = [];
      for (const next of allowed[current]) {
        if (!visited[next]) {
          candidates.push(next);
        }
      }

      if (candidates.length === 0) return false;

      // Shuffle first so ties are broken uniformly, then sort by Warnsdorff-like degree
      // (fewest onward unvisited options) to solve constrained graphs quickly.
      const shuffled = shuffle(candidates, rng);
      shuffled.sort((a, b) => {
        let degA = 0;
        let degB = 0;
        for (const x of allowed[a]) if (!visited[x] || x === start) degA += 1;
        for (const x of allowed[b]) if (!visited[x] || x === start) degB += 1;
        return degA - degB;
      });

      for (const next of shuffled) {
        visited[next] = true;
        order[depth] = next;
        if (backtrack(depth + 1)) {
          return true;
        }
        visited[next] = false;
      }

      return false;
    }

    if (!backtrack(1)) {
      return null;
    }

    const mapping = new Array(n);
    for (let i = 0; i < n; i += 1) {
      const giver = order[i];
      const receiver = order[(i + 1) % n];
      mapping[giver] = receiver;
    }
    return mapping;
  }

  /**
   * Finds a randomized valid derangement respecting exclusions and optional no-mutual-pairs.
   * Uses backtracking with Minimum Remaining Values (MRV) heuristic.
   */
  function solveGeneralMatching(allowed, noMutualPairs, rng, maxSteps) {
    const n = allowed.length;
    const assigned = new Array(n).fill(-1);
    const receiverUsed = new Array(n).fill(false);
    let steps = 0;

    function getCandidates(giver) {
      const list = [];
      for (const receiver of allowed[giver]) {
        if (receiverUsed[receiver]) continue;
        if (noMutualPairs && assigned[receiver] === giver) continue;
        list.push(receiver);
      }
      return list;
    }

    function backtrack(remaining) {
      if (remaining === 0) return true;
      if (steps > maxSteps) return false;
      steps += 1;

      // Pick unassigned giver with the fewest valid candidates (MRV).
      // Tie-break randomly via shuffled index scan.
      let bestGiver = -1;
      let bestCandidates = null;
      const givers = shuffle(
        Array.from({ length: n }, (_, i) => i).filter((i) => assigned[i] === -1),
        rng
      );

      for (const giver of givers) {
        const candidates = getCandidates(giver);
        if (candidates.length === 0) return false;
        if (bestCandidates === null || candidates.length < bestCandidates.length) {
          bestGiver = giver;
          bestCandidates = candidates;
          if (candidates.length === 1) break;
        }
      }

      const shuffledCandidates = shuffle(bestCandidates, rng);
      for (const receiver of shuffledCandidates) {
        assigned[bestGiver] = receiver;
        receiverUsed[receiver] = true;
        if (backtrack(remaining - 1)) {
          return true;
        }
        receiverUsed[receiver] = false;
        assigned[bestGiver] = -1;
      }

      return false;
    }

    return backtrack(n) ? assigned : null;
  }

  /**
   * Generates Christmas Friend (Secret Santa) assignments.
   *
   * @param {string[]} rawParticipants - List of unique participant names.
   * @param {Object} [options]
   * @param {Array<{from: string, to: string, mutual?: boolean} | [string, string]>} [options.exclusions]
   * @param {boolean} [options.singleCycle=true] - Connect everyone in one closed loop.
   * @param {boolean} [options.noMutualPairs=true] - Prevent A -> B and B -> A simultaneously.
   * @param {() => number} [options.rng] - Optional deterministic RNG returning [0, 1).
   * @param {number} [options.maxSteps=200000] - Safety cap for backtracking search.
   * @returns {{ pairs: Array<{giver: string, receiver: string}>, cycle: string[] | null, meta: Object }}
   */
  function generateAssignments(rawParticipants, options = {}) {
    const participants = normalizeParticipants(rawParticipants);
    const n = participants.length;
    const singleCycle = options.singleCycle !== undefined ? Boolean(options.singleCycle) : true;
    const noMutualPairs = options.noMutualPairs !== undefined ? Boolean(options.noMutualPairs) : true;
    const rng = options.rng;
    const maxSteps = options.maxSteps ?? 200000;

    if (n < 2) {
      throw new Error('Add at least 2 participants to draw Christmas Friends.');
    }
    if (singleCycle && n < 3) {
      throw new Error('Single-loop mode needs at least 3 participants. Disable "Single loop" for a 2-person swap.');
    }
    if (noMutualPairs && n < 3) {
      throw new Error('At least 3 participants are needed to avoid mutual pairs (A ↔ B).');
    }

    const excluded = buildExclusionSets(participants, options.exclusions);
    const allowed = buildAllowedLists(n, excluded);

    if (!checkBasicFeasibility(allowed)) {
      throw new Error('No valid assignment exists with these exclusions. Every participant needs at least one allowed match to give to and receive from.');
    }

    // Fast path for unconstrained single cycle: a single Fisher-Yates shuffle is perfectly uniform.
    const hasExclusions = excluded.some((set) => set.size > 0);
    let mapping = null;

    if (singleCycle && !hasExclusions) {
      const order = shuffle(Array.from({ length: n }, (_, i) => i), rng);
      mapping = new Array(n);
      for (let i = 0; i < n; i += 1) {
        mapping[order[i]] = order[(i + 1) % n];
      }
    } else if (singleCycle) {
      mapping = solveSingleCycle(allowed, rng, maxSteps);
    } else {
      mapping = solveGeneralMatching(allowed, noMutualPairs, rng, maxSteps);
    }

    if (!mapping) {
      throw new Error('Could not find a valid Christmas Friend draw matching all rules. Try relaxing one or more exclusions.');
    }

    const pairs = participants.map((giver, idx) => ({
      giver,
      receiver: participants[mapping[idx]]
    }));

    let cycle = null;
    if (singleCycle) {
      cycle = [];
      let current = 0;
      for (let i = 0; i < n; i += 1) {
        cycle.push(participants[current]);
        current = mapping[current];
      }
    }

    const result = {
      pairs,
      cycle,
      meta: {
        count: n,
        singleCycle,
        noMutualPairs: singleCycle ? true : noMutualPairs,
        exclusionsApplied: excluded.reduce((sum, set) => sum + set.size, 0),
        createdAt: new Date().toISOString()
      }
    };

    const check = verifyAssignments(participants, result.pairs, {
      exclusions: options.exclusions,
      singleCycle,
      noMutualPairs: singleCycle ? true : noMutualPairs
    });
    if (!check.valid) {
      throw new Error(`Internal verification failed: ${check.errors.join(' ')}`);
    }

    return result;
  }

  /**
   * Verifies that an assignment satisfies all Christmas Friend invariants.
   */
  function verifyAssignments(rawParticipants, pairs, options = {}) {
    const errors = [];
    let participants;
    try {
      participants = normalizeParticipants(rawParticipants);
    } catch (err) {
      return { valid: false, errors: [err.message] };
    }

    const n = participants.length;
    if (!Array.isArray(pairs) || pairs.length !== n) {
      return { valid: false, errors: [`Expected ${n} assignments, got ${Array.isArray(pairs) ? pairs.length : 'none'}.`] };
    }

    const singleCycle = Boolean(options.singleCycle);
    const noMutualPairs = Boolean(options.noMutualPairs || singleCycle);
    const excluded = buildExclusionSets(participants, options.exclusions);
    const indexByKey = new Map(participants.map((name, idx) => [name.toLowerCase(), idx]));
    const givenCount = new Array(n).fill(0);
    const receivedCount = new Array(n).fill(0);
    const mapping = new Array(n).fill(-1);

    for (const pair of pairs) {
      const gKey = String(pair?.giver ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      const rKey = String(pair?.receiver ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!indexByKey.has(gKey) || !indexByKey.has(rKey)) {
        errors.push(`Unknown participant in pair: ${pair?.giver} -> ${pair?.receiver}.`);
        continue;
      }
      const g = indexByKey.get(gKey);
      const r = indexByKey.get(rKey);
      if (g === r) errors.push(`${participants[g]} cannot be assigned to themselves.`);
      if (excluded[g].has(r)) errors.push(`Excluded pair violated: ${participants[g]} -> ${participants[r]}.`);
      givenCount[g] += 1;
      receivedCount[r] += 1;
      mapping[g] = r;
    }

    for (let i = 0; i < n; i += 1) {
      if (givenCount[i] !== 1) errors.push(`${participants[i]} must give exactly once (got ${givenCount[i]}).`);
      if (receivedCount[i] !== 1) errors.push(`${participants[i]} must receive exactly once (got ${receivedCount[i]}).`);
    }

    if (noMutualPairs && n >= 3) {
      for (let i = 0; i < n; i += 1) {
        const target = mapping[i];
        if (target >= 0 && mapping[target] === i) {
          errors.push(`Mutual pair found: ${participants[i]} <-> ${participants[target]}.`);
        }
      }
    }

    if (singleCycle && errors.length === 0) {
      const visited = new Set();
      let current = 0;
      while (current >= 0 && !visited.has(current)) {
        visited.add(current);
        current = mapping[current];
      }
      if (visited.size !== n || current !== 0) {
        errors.push('Assignments do not form a single closed loop.');
      }
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Picks one random valid Christmas Friend for a specific giver during a live
   * one-by-one draw, ensuring the remaining unassigned participants can still
   * complete a valid draw (so the last person never gets stuck with themselves).
   *
   * @param {string} giverName
   * @param {string[]} rawParticipants
   * @param {Array<{giver: string, receiver: string}>} existingPairs
   * @param {Object} [options]
   * @param {Array<{from: string, to: string, mutual?: boolean} | [string, string]>} [options.exclusions]
   * @param {boolean} [options.noMutualPairs=false]
   * @param {() => number} [options.rng]
   * @param {number} [options.maxSteps=100000]
   * @returns {string} Chosen receiver name
   */
  function pickRandomFriend(giverName, rawParticipants, existingPairs = [], options = {}) {
    const participants = normalizeParticipants(rawParticipants);
    const n = participants.length;
    if (n < 2) {
      throw new Error('Add at least 2 participants to pick a random Christmas Friend.');
    }

    const indexByKey = new Map(participants.map((name, idx) => [name.toLowerCase(), idx]));
    const giverKey = String(giverName ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!indexByKey.has(giverKey)) {
      throw new Error(`Participant "${giverName}" is not in the list.`);
    }

    const giverIdx = indexByKey.get(giverKey);
    const excluded = buildExclusionSets(participants, options.exclusions);
    const allowed = buildAllowedLists(n, excluded);
    const noMutualPairs = Boolean(options.noMutualPairs);
    const rng = options.rng;
    const maxSteps = options.maxSteps ?? 100000;

    const assigned = new Array(n).fill(-1);
    const receiverUsed = new Array(n).fill(false);

    for (const pair of existingPairs) {
      const gKey = String(pair?.giver ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      const rKey = String(pair?.receiver ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!indexByKey.has(gKey) || !indexByKey.has(rKey)) continue;
      const g = indexByKey.get(gKey);
      const r = indexByKey.get(rKey);
      assigned[g] = r;
      receiverUsed[r] = true;
    }

    if (assigned[giverIdx] !== -1) {
      throw new Error(`${participants[giverIdx]} already drew a Christmas Friend.`);
    }

    function canFinish() {
      const remaining = [];
      for (let i = 0; i < n; i += 1) {
        if (assigned[i] === -1) remaining.push(i);
      }
      if (remaining.length === 0) return true;

      let steps = 0;
      function bt(left) {
        if (left === 0) return true;
        if (steps > maxSteps) return false;
        steps += 1;

        let bestG = -1;
        let bestList = null;
        for (const g of remaining) {
          if (assigned[g] !== -1) continue;
          const cands = [];
          for (const r of allowed[g]) {
            if (receiverUsed[r]) continue;
            if (noMutualPairs && assigned[r] === g) continue;
            cands.push(r);
          }
          if (cands.length === 0) return false;
          if (!bestList || cands.length < bestList.length) {
            bestG = g;
            bestList = cands;
            if (cands.length === 1) break;
          }
        }

        for (const r of bestList) {
          assigned[bestG] = r;
          receiverUsed[r] = true;
          if (bt(left - 1)) {
            receiverUsed[r] = false;
            assigned[bestG] = -1;
            return true;
          }
          receiverUsed[r] = false;
          assigned[bestG] = -1;
        }
        return false;
      }

      return bt(remaining.length);
    }

    const candidates = shuffle(
      allowed[giverIdx].filter((r) => !receiverUsed[r] && (!noMutualPairs || assigned[r] !== giverIdx)),
      rng
    );

    for (const candidate of candidates) {
      assigned[giverIdx] = candidate;
      receiverUsed[candidate] = true;
      const solvable = canFinish();
      receiverUsed[candidate] = false;
      assigned[giverIdx] = -1;
      if (solvable) {
        return participants[candidate];
      }
    }

    throw new Error(`No valid random Christmas Friend left for ${participants[giverIdx]} under the current rules.`);
  }

  return {
    shuffle,
    normalizeParticipants,
    generateAssignments,
    verifyAssignments,
    pickRandomFriend
  };
});
