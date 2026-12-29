(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});
  const C = SiSePai.Cards;

  // Exposed meld Hu values (Taiwanese 十胡仔 standard)
  const MELD_HU = {
    rhc: 1,       // 車馬包 (同色)
    kae: 2,       // 將士象 (同色)
    p3: 3,        // 三色兵卒
    p4: 5,        // 四色兵卒
    mingke: 1,    // 碰 (明刻)
    anke: 3,      // 暗刻
    mingkai: 6,   // 開 (明槓)
    ankai: 8,     // 暗開 (暗槓)
    k_solo: 1,    // 單張帥/將
    pair: 0,      // 一般對子
    k_pair: 2,    // 帥/將對子 (每張1胡)
    orphan: 0,    // 孤張
  };

  // Compare two candidate partition scores: return true if A is strictly better than B
  // Primary: fewer orphans. Secondary: higher hu. Tertiary: fewer groups (prefers combining triples/runs).
  function isBetter(a, b) {
    if (!b) return true;
    if (a.orphans !== b.orphans) return a.orphans < b.orphans;
    if (a.hu !== b.hu) return a.hu > b.hu;
    return a.groups.length < b.groups.length;
  }

  function makeCounts(cards) {
    const counts = new Array(28).fill(0);
    for (let i = 0; i < cards.length; i++) {
      counts[cards[i].typeIndex]++;
    }
    return counts;
  }

  // Exact DP solver for K-A-E triple of a single color (state space <= 125)
  function solveKAE(color, k, a, e) {
    const memo = new Map();
    const kKey = C.getTypeIndex(color, 'K');
    const aKey = C.getTypeIndex(color, 'A');
    const eKey = C.getTypeIndex(color, 'E');

    function dfs(ck, ca, ce) {
      if (ck === 0 && ca === 0 && ce === 0) {
        return { orphans: 0, hu: 0, groups: [] };
      }
      const key = ck * 25 + ca * 5 + ce;
      if (memo.has(key)) return memo.get(key);

      let best = null;
      const tryMove = (nk, na, ne, group) => {
        const sub = dfs(nk, na, ne);
        const cand = {
          orphans: sub.orphans + (group.type === 'orphan' ? 1 : 0),
          hu: sub.hu + group.hu,
          groups: [group, ...sub.groups],
        };
        if (isBetter(cand, best)) best = cand;
      };

      // Run K-A-E (same color)
      if (ck >= 1 && ca >= 1 && ce >= 1) {
        tryMove(ck - 1, ca - 1, ce - 1, {
          type: 'kae',
          label: `${C.COLOR_META[color].name}將士象`,
          hu: MELD_HU.kae,
          color,
          typeIndices: [kKey, aKey, eKey],
        });
      }

      // Concealed quads (4 of a kind)
      if (ck >= 4) tryMove(ck - 4, ca, ce, { type: 'ankai', label: '暗開', hu: MELD_HU.ankai, color, typeIndices: [kKey, kKey, kKey, kKey] });
      if (ca >= 4) tryMove(ck, ca - 4, ce, { type: 'ankai', label: '暗開', hu: MELD_HU.ankai, color, typeIndices: [aKey, aKey, aKey, aKey] });
      if (ce >= 4) tryMove(ck, ca, ce - 4, { type: 'ankai', label: '暗開', hu: MELD_HU.ankai, color, typeIndices: [eKey, eKey, eKey, eKey] });

      // Concealed triplets (3 of a kind)
      if (ck >= 3) tryMove(ck - 3, ca, ce, { type: 'anke', label: '暗刻', hu: MELD_HU.anke, color, typeIndices: [kKey, kKey, kKey] });
      if (ca >= 3) tryMove(ck, ca - 3, ce, { type: 'anke', label: '暗刻', hu: MELD_HU.anke, color, typeIndices: [aKey, aKey, aKey] });
      if (ce >= 3) tryMove(ck, ca, ce - 3, { type: 'anke', label: '暗刻', hu: MELD_HU.anke, color, typeIndices: [eKey, eKey, eKey] });

      // Pairs
      if (ck >= 2) tryMove(ck - 2, ca, ce, { type: 'k_pair', label: '將對', hu: MELD_HU.k_pair, color, typeIndices: [kKey, kKey] });
      if (ca >= 2) tryMove(ck, ca - 2, ce, { type: 'pair', label: '對子', hu: MELD_HU.pair, color, typeIndices: [aKey, aKey] });
      if (ce >= 2) tryMove(ck, ca, ce - 2, { type: 'pair', label: '對子', hu: MELD_HU.pair, color, typeIndices: [eKey, eKey] });

      // Solo K (always valid, 1 Hu) or orphan A/E
      if (ck >= 1) tryMove(ck - 1, ca, ce, { type: 'k_solo', label: color === 'red' ? '單帥' : '單將', hu: MELD_HU.k_solo, color, typeIndices: [kKey] });
      if (ca >= 1) tryMove(ck, ca - 1, ce, { type: 'orphan', label: '孤張', hu: 0, color, typeIndices: [aKey] });
      if (ce >= 1) tryMove(ck, ca, ce - 1, { type: 'orphan', label: '孤張', hu: 0, color, typeIndices: [eKey] });

      memo.set(key, best);
      return best;
    }

    return dfs(k, a, e);
  }

  // Exact DP solver for R-H-C triple of a single color (state space <= 125)
  function solveRHC(color, r, h, c) {
    const memo = new Map();
    const rKey = C.getTypeIndex(color, 'R');
    const hKey = C.getTypeIndex(color, 'H');
    const cKey = C.getTypeIndex(color, 'C');

    function dfs(cr, ch, cc) {
      if (cr === 0 && ch === 0 && cc === 0) {
        return { orphans: 0, hu: 0, groups: [] };
      }
      const key = cr * 25 + ch * 5 + cc;
      if (memo.has(key)) return memo.get(key);

      let best = null;
      const tryMove = (nr, nh, nc, group) => {
        const sub = dfs(nr, nh, nc);
        const cand = {
          orphans: sub.orphans + (group.type === 'orphan' ? 1 : 0),
          hu: sub.hu + group.hu,
          groups: [group, ...sub.groups],
        };
        if (isBetter(cand, best)) best = cand;
      };

      if (cr >= 1 && ch >= 1 && cc >= 1) {
        tryMove(cr - 1, ch - 1, cc - 1, {
          type: 'rhc',
          label: `${C.COLOR_META[color].name}車馬包`,
          hu: MELD_HU.rhc,
          color,
          typeIndices: [rKey, hKey, cKey],
        });
      }

      if (cr >= 4) tryMove(cr - 4, ch, cc, { type: 'ankai', label: '暗開', hu: MELD_HU.ankai, color, typeIndices: [rKey, rKey, rKey, rKey] });
      if (ch >= 4) tryMove(cr, ch - 4, cc, { type: 'ankai', label: '暗開', hu: MELD_HU.ankai, color, typeIndices: [hKey, hKey, hKey, hKey] });
      if (cc >= 4) tryMove(cr, ch, cc - 4, { type: 'ankai', label: '暗開', hu: MELD_HU.ankai, color, typeIndices: [cKey, cKey, cKey, cKey] });

      if (cr >= 3) tryMove(cr - 3, ch, cc, { type: 'anke', label: '暗刻', hu: MELD_HU.anke, color, typeIndices: [rKey, rKey, rKey] });
      if (ch >= 3) tryMove(cr, ch - 3, cc, { type: 'anke', label: '暗刻', hu: MELD_HU.anke, color, typeIndices: [hKey, hKey, hKey] });
      if (cc >= 3) tryMove(cr, ch, cc - 3, { type: 'anke', label: '暗刻', hu: MELD_HU.anke, color, typeIndices: [cKey, cKey, cKey] });

      if (cr >= 2) tryMove(cr - 2, ch, cc, { type: 'pair', label: '對子', hu: MELD_HU.pair, color, typeIndices: [rKey, rKey] });
      if (ch >= 2) tryMove(cr, ch - 2, cc, { type: 'pair', label: '對子', hu: MELD_HU.pair, color, typeIndices: [hKey, hKey] });
      if (cc >= 2) tryMove(cr, ch, cc - 2, { type: 'pair', label: '對子', hu: MELD_HU.pair, color, typeIndices: [cKey, cKey] });

      if (cr >= 1) tryMove(cr - 1, ch, cc, { type: 'orphan', label: '孤張', hu: 0, color, typeIndices: [rKey] });
      if (ch >= 1) tryMove(cr, ch - 1, cc, { type: 'orphan', label: '孤張', hu: 0, color, typeIndices: [hKey] });
      if (cc >= 1) tryMove(cr, ch, cc - 1, { type: 'orphan', label: '孤張', hu: 0, color, typeIndices: [cKey] });

      memo.set(key, best);
      return best;
    }

    return dfs(r, h, c);
  }

  // Exact DP solver for Soldiers across the 4 colors (state space <= 625)
  function solveSoldiers(pR, pY, pG, pW) {
    const memo = new Map();
    const keys = [
      C.getTypeIndex('red', 'P'),
      C.getTypeIndex('yellow', 'P'),
      C.getTypeIndex('green', 'P'),
      C.getTypeIndex('white', 'P'),
    ];
    const p3Subsets = [
      [0, 1, 2],
      [0, 1, 3],
      [0, 2, 3],
      [1, 2, 3],
    ];

    function dfs(counts) {
      const a = counts[0], b = counts[1], c = counts[2], d = counts[3];
      if (a === 0 && b === 0 && c === 0 && d === 0) {
        return { orphans: 0, hu: 0, groups: [] };
      }
      const key = a * 125 + b * 25 + c * 5 + d;
      if (memo.has(key)) return memo.get(key);

      let best = null;
      const tryMove = (next, group) => {
        const sub = dfs(next);
        const cand = {
          orphans: sub.orphans + (group.type === 'orphan' ? 1 : 0),
          hu: sub.hu + group.hu,
          groups: [group, ...sub.groups],
        };
        if (isBetter(cand, best)) best = cand;
      };

      // 4-color soldier set
      if (a >= 1 && b >= 1 && c >= 1 && d >= 1) {
        tryMove([a - 1, b - 1, c - 1, d - 1], {
          type: 'p4',
          label: '四色兵卒',
          hu: MELD_HU.p4,
          color: 'multi',
          typeIndices: keys.slice(),
        });
      }

      // 3-color soldier sets
      for (const s of p3Subsets) {
        if (counts[s[0]] >= 1 && counts[s[1]] >= 1 && counts[s[2]] >= 1) {
          const next = counts.slice();
          next[s[0]]--;
          next[s[1]]--;
          next[s[2]]--;
          tryMove(next, {
            type: 'p3',
            label: '三色兵卒',
            hu: MELD_HU.p3,
            color: 'multi',
            typeIndices: [keys[s[0]], keys[s[1]], keys[s[2]]],
          });
        }
      }

      // Same-color quads, triplets, pairs, orphans
      for (let i = 0; i < 4; i++) {
        if (counts[i] >= 4) {
          const next = counts.slice();
          next[i] -= 4;
          tryMove(next, {
            type: 'ankai',
            label: '暗開',
            hu: MELD_HU.ankai,
            color: C.COLORS[i],
            typeIndices: [keys[i], keys[i], keys[i], keys[i]],
          });
        }
        if (counts[i] >= 3) {
          const next = counts.slice();
          next[i] -= 3;
          tryMove(next, {
            type: 'anke',
            label: '暗刻',
            hu: MELD_HU.anke,
            color: C.COLORS[i],
            typeIndices: [keys[i], keys[i], keys[i]],
          });
        }
        if (counts[i] >= 2) {
          const next = counts.slice();
          next[i] -= 2;
          tryMove(next, {
            type: 'pair',
            label: '對子',
            hu: MELD_HU.pair,
            color: C.COLORS[i],
            typeIndices: [keys[i], keys[i]],
          });
        }
        if (counts[i] >= 1) {
          const next = counts.slice();
          next[i] -= 1;
          tryMove(next, {
            type: 'orphan',
            label: '孤張',
            hu: 0,
            color: C.COLORS[i],
            typeIndices: [keys[i]],
          });
        }
      }

      memo.set(key, best);
      return best;
    }

    return dfs([pR, pY, pG, pW]);
  }

  function analyzeCounts(counts, exposedMelds, targetHu) {
    const reqHu = targetHu == null ? 10 : targetHu;
    const exposedHu = (exposedMelds || []).reduce((sum, m) => sum + (m.hu || 0), 0);

    let handHu = 0;
    let orphans = 0;
    const groups = [];

    for (const color of C.COLORS) {
      const base = C.COLOR_META[color].index * 7;
      const kae = solveKAE(color, counts[base + 0], counts[base + 1], counts[base + 2]);
      const rhc = solveRHC(color, counts[base + 3], counts[base + 4], counts[base + 5]);
      handHu += kae.hu + rhc.hu;
      orphans += kae.orphans + rhc.orphans;
      groups.push(...kae.groups, ...rhc.groups);
    }

    const sol = solveSoldiers(counts[6], counts[13], counts[20], counts[27]);
    handHu += sol.hu;
    orphans += sol.orphans;
    groups.push(...sol.groups);

    const totalHu = exposedHu + handHu;
    const orphanIndices = [];
    for (const g of groups) {
      if (g.type === 'orphan') {
        orphanIndices.push(g.typeIndices[0]);
      }
    }

    return {
      exposedHu,
      handHu,
      totalHu,
      orphans,
      orphanIndices,
      groups,
      isWinning: orphans === 0 && totalHu >= reqHu,
      meetsHu: totalHu >= reqHu,
    };
  }

  function mapGroupsToCards(groups, cards) {
    const buckets = new Array(28).fill(null).map(() => []);
    for (const card of cards) {
      buckets[card.typeIndex].push(card);
    }
    return groups.map((g) => ({
      ...g,
      cards: g.typeIndices.map((ti) => buckets[ti].pop()).filter(Boolean),
    }));
  }

  function analyzeHand(handCards, exposedMelds, targetHu) {
    const counts = makeCounts(handCards);
    const res = analyzeCounts(counts, exposedMelds, targetHu);
    res.cardGroups = mapGroupsToCards(res.groups, handCards);
    return res;
  }

  function canWinWithCard(handCards, exposedMelds, extraCard, targetHu) {
    const counts = makeCounts(handCards);
    if (extraCard) counts[extraCard.typeIndex]++;
    return analyzeCounts(counts, exposedMelds, targetHu).isWinning;
  }

  // Returns list of typeIndices (0..27) that complete a winning hand if drawn/claimed
  function getWaitingTypes(handCards, exposedMelds, targetHu) {
    const counts = makeCounts(handCards);
    const waiting = [];
    for (let ti = 0; ti < 28; ti++) {
      if (counts[ti] >= 4) continue;
      counts[ti]++;
      const res = analyzeCounts(counts, exposedMelds, targetHu);
      if (res.isWinning) {
        waiting.push({ typeIndex: ti, totalHu: res.totalHu, info: C.fromTypeIndex(ti) });
      }
      counts[ti]--;
    }
    return waiting;
  }

  // Find cards of a specific typeKey in hand (up to count)
  function pickCardsFromHand(handCards, typeKey, count) {
    const picked = [];
    for (const c of handCards) {
      if (c.typeKey === typeKey && picked.length < count) picked.push(c);
    }
    return picked;
  }

  // All valid 吃 (chi) options for an incoming card
  function getChiOptions(handCards, card) {
    const options = [];
    const { color, rank } = card;
    const byKey = {};
    for (const hc of handCards) {
      if (!byKey[hc.typeKey]) byKey[hc.typeKey] = [];
      byKey[hc.typeKey].push(hc);
    }
    const has = (c, r) => (byKey[C.getTypeKey(c, r)] || []).length > 0;
    const take = (c, r) => byKey[C.getTypeKey(c, r)][0];

    if (rank === 'K' || rank === 'A' || rank === 'E') {
      const needed = ['K', 'A', 'E'].filter((r) => r !== rank);
      if (has(color, needed[0]) && has(color, needed[1])) {
        options.push({
          type: 'kae',
          label: `${C.COLOR_META[color].name}將士象`,
          hu: MELD_HU.kae,
          handCards: [take(color, needed[0]), take(color, needed[1])],
          incomingCard: card,
        });
      }
    } else if (rank === 'R' || rank === 'H' || rank === 'C') {
      const needed = ['R', 'H', 'C'].filter((r) => r !== rank);
      if (has(color, needed[0]) && has(color, needed[1])) {
        options.push({
          type: 'rhc',
          label: `${C.COLOR_META[color].name}車馬包`,
          hu: MELD_HU.rhc,
          handCards: [take(color, needed[0]), take(color, needed[1])],
          incomingCard: card,
        });
      }
    } else if (rank === 'P') {
      const others = C.COLORS.filter((c) => c !== color && has(c, 'P'));
      // 4-color soldier option if all 3 other colors present
      if (others.length === 3) {
        options.push({
          type: 'p4',
          label: '四色兵卒',
          hu: MELD_HU.p4,
          handCards: others.map((c) => take(c, 'P')),
          incomingCard: card,
        });
      }
      // 3-color soldier options
      if (others.length >= 2) {
        for (let i = 0; i < others.length; i++) {
          for (let j = i + 1; j < others.length; j++) {
            const c1 = others[i];
            const c2 = others[j];
            options.push({
              type: 'p3',
              label: `三色兵卒（${C.COLOR_META[color].name}${C.COLOR_META[c1].name}${C.COLOR_META[c2].name}）`,
              hu: MELD_HU.p3,
              handCards: [take(c1, 'P'), take(c2, 'P')],
              incomingCard: card,
            });
          }
        }
      }
    }
    return options;
  }

  function getPongOption(handCards, card) {
    const matches = pickCardsFromHand(handCards, card.typeKey, 2);
    if (matches.length >= 2) {
      return {
        type: 'mingke',
        label: `碰 ${C.getCardFullName(card)}`,
        hu: MELD_HU.mingke,
        handCards: matches.slice(0, 2),
        incomingCard: card,
      };
    }
    return null;
  }

  function getMingKaiOption(handCards, exposedMelds, card) {
    const matches = pickCardsFromHand(handCards, card.typeKey, 3);
    if (matches.length >= 3) {
      return {
        type: 'mingkai',
        subtype: 'from_hand',
        label: `開 ${C.getCardFullName(card)}`,
        hu: MELD_HU.mingkai,
        handCards: matches.slice(0, 3),
        incomingCard: card,
      };
    }
    return null;
  }

  // Self-turn concealed quad (暗開) or upgrading an exposed 碰 (加開)
  function getSelfKaiOptions(handCards, exposedMelds) {
    const opts = [];
    const byKey = {};
    for (const c of handCards) {
      if (!byKey[c.typeKey]) byKey[c.typeKey] = [];
      byKey[c.typeKey].push(c);
    }
    for (const key of Object.keys(byKey)) {
      if (byKey[key].length === 4) {
        opts.push({
          type: 'ankai',
          subtype: 'concealed',
          label: `暗開 ${C.getCardFullName(byKey[key][0])}`,
          hu: MELD_HU.ankai,
          handCards: byKey[key].slice(0, 4),
          typeKey: key,
        });
      }
    }
    for (let i = 0; i < (exposedMelds || []).length; i++) {
      const m = exposedMelds[i];
      if (m.type === 'mingke' && m.cards && m.cards.length === 3) {
        const key = m.cards[0].typeKey;
        if (byKey[key] && byKey[key].length >= 1) {
          opts.push({
            type: 'mingkai',
            subtype: 'upgrade',
            meldIndex: i,
            label: `加開 ${C.getCardFullName(byKey[key][0])}`,
            hu: MELD_HU.mingkai,
            handCards: [byKey[key][0]],
            typeKey: key,
          });
        }
      }
    }
    return opts;
  }

  function isDiscardable(card, handCards) {
    if (card.rank !== 'K') return true;
    // Traditional rule: 帥/將 cannot be discarded unless literally every card in hand is a K
    return handCards.every((c) => c.rank === 'K');
  }

  function getDiscardRecommendation(handCards, exposedMelds, targetHu) {
    const counts = makeCounts(handCards);
    let bestCard = null;
    let bestScore = -Infinity;

    const seenTypes = new Set();
    for (const card of handCards) {
      if (!isDiscardable(card, handCards)) continue;
      if (seenTypes.has(card.typeIndex)) continue;
      seenTypes.add(card.typeIndex);

      counts[card.typeIndex]--;
      const res = analyzeCounts(counts, exposedMelds, targetHu);
      const waitCount = countWaitingTypesQuick(counts, exposedMelds, targetHu);
      counts[card.typeIndex]++;

      // Score: fewer orphans strongly preferred, more waiting outs, higher hu, prefer discarding duplicate/isolated cards
      let score = -res.orphans * 100 + res.totalHu * 6 + waitCount * 14;
      if (card.rank === 'P') {
        const diffColors = C.COLORS.filter((col) => counts[C.getTypeIndex(col, 'P')] > 0).length;
        if (diffColors >= 3) score -= 18;
      }
      // Slightly prefer keeping cards that form partial pairs/runs
      score += partialSynergyPenalty(card, counts);

      if (score > bestScore) {
        bestScore = score;
        bestCard = card;
      }
    }
    return bestCard;
  }

  function countWaitingTypesQuick(counts, exposedMelds, targetHu) {
    let w = 0;
    for (let ti = 0; ti < 28; ti++) {
      if (counts[ti] >= 4) continue;
      counts[ti]++;
      if (analyzeCounts(counts, exposedMelds, targetHu).isWinning) w += 4 - (counts[ti] - 1);
      counts[ti]--;
    }
    return w;
  }

  function partialSynergyPenalty(card, counts) {
    let pen = 0;
    const sameCount = counts[card.typeIndex];
    if (sameCount === 2) pen -= 8; // breaking a pair is costly
    if (sameCount === 3) pen -= 20; // breaking a triplet is very costly

    if (card.rank === 'A' || card.rank === 'E') {
      const other = card.rank === 'A' ? 'E' : 'A';
      if (counts[C.getTypeIndex(card.color, 'K')] > 0) pen -= 9;
      if (counts[C.getTypeIndex(card.color, other)] > 0) pen -= 5;
    } else if (card.rank === 'R' || card.rank === 'H' || card.rank === 'C') {
      const mates = ['R', 'H', 'C'].filter((r) => r !== card.rank);
      let mateCnt = 0;
      for (const m of mates) if (counts[C.getTypeIndex(card.color, m)] > 0) mateCnt++;
      if (mateCnt === 2) pen -= 18;
      else if (mateCnt === 1) pen -= 4;
    }
    return pen;
  }

  SiSePai.Rules = {
    MELD_HU,
    analyzeHand,
    analyzeCounts,
    makeCounts,
    canWinWithCard,
    getWaitingTypes,
    getChiOptions,
    getPongOption,
    getMingKaiOption,
    getSelfKaiOptions,
    isDiscardable,
    getDiscardRecommendation,
  };
})(typeof window !== 'undefined' ? window : globalThis);
