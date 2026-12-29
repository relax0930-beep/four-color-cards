(function (global) {
  'use strict';

  const COLORS = ['red', 'yellow', 'green', 'white'];
  const RANKS = ['K', 'A', 'E', 'R', 'H', 'C', 'P'];

  const COLOR_META = {
    red: { id: 'red', name: '紅', index: 0 },
    yellow: { id: 'yellow', name: '黃', index: 1 },
    green: { id: 'green', name: '綠', index: 2 },
    white: { id: 'white', name: '白', index: 3 },
  };

  // Traditional Taiwanese four-color cards use 帥仕相俥傌炮兵 for red
  // and 將士象車馬包卒 for yellow / green / white.
  const RANK_META = {
    K: { id: 'K', index: 0, redChar: '帥', otherChar: '將', name: '將/帥', short: '帥將' },
    A: { id: 'A', index: 1, redChar: '仕', otherChar: '士', name: '士/仕', short: '仕士' },
    E: { id: 'E', index: 2, redChar: '相', otherChar: '象', name: '象/相', short: '相象' },
    R: { id: 'R', index: 3, redChar: '俥', otherChar: '車', name: '車/俥', short: '俥車' },
    H: { id: 'H', index: 4, redChar: '傌', otherChar: '馬', name: '馬/傌', short: '傌馬' },
    C: { id: 'C', index: 5, redChar: '炮', otherChar: '包', name: '包/炮', short: '炮包' },
    P: { id: 'P', index: 6, redChar: '兵', otherChar: '卒', name: '兵/卒', short: '兵卒' },
  };

  function getChar(color, rank) {
    const rm = RANK_META[rank];
    return color === 'red' ? rm.redChar : rm.otherChar;
  }

  function getTypeKey(color, rank) {
    return `${color}_${rank}`;
  }

  function getTypeIndex(color, rank) {
    return COLOR_META[color].index * 7 + RANK_META[rank].index;
  }

  function fromTypeIndex(idx) {
    const c = COLORS[Math.floor(idx / 7)];
    const r = RANKS[idx % 7];
    return { color: c, rank: r, typeKey: getTypeKey(c, r), label: getChar(c, r) };
  }

  function getCardFullName(card) {
    const colorName = COLOR_META[card.color].name;
    const ch = card.label || getChar(card.color, card.rank);
    return `${colorName}${ch}`;
  }

  function createDeck() {
    const deck = [];
    let id = 0;
    for (let copy = 0; copy < 4; copy++) {
      for (const color of COLORS) {
        for (const rank of RANKS) {
          deck.push({
            id: id++,
            color,
            rank,
            typeKey: getTypeKey(color, rank),
            typeIndex: getTypeIndex(color, rank),
            label: getChar(color, rank),
          });
        }
      }
    }
    return deck;
  }

  function shuffle(arr, rng) {
    const random = rng || Math.random;
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function compareCards(a, b) {
    const cd = COLOR_META[a.color].index - COLOR_META[b.color].index;
    if (cd !== 0) return cd;
    const rd = RANK_META[a.rank].index - RANK_META[b.rank].index;
    if (rd !== 0) return rd;
    return a.id - b.id;
  }

  function sortCards(cards) {
    return cards.slice().sort(compareCards);
  }

  function makeSampleCard(color, rank, idOffset) {
    return {
      id: idOffset || 900 + getTypeIndex(color, rank),
      color,
      rank,
      typeKey: getTypeKey(color, rank),
      typeIndex: getTypeIndex(color, rank),
      label: getChar(color, rank),
    };
  }

  const SiSePai = (global.SiSePai = global.SiSePai || {});
  SiSePai.Cards = {
    COLORS,
    RANKS,
    COLOR_META,
    RANK_META,
    getChar,
    getTypeKey,
    getTypeIndex,
    fromTypeIndex,
    getCardFullName,
    createDeck,
    shuffle,
    compareCards,
    sortCards,
    makeSampleCard,
  };
})(typeof window !== 'undefined' ? window : globalThis);
