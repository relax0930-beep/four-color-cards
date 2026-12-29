(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});
  const C = SiSePai.Cards;

  // Pull specific cards from a fresh 112-card deck so IDs and card counts stay 100% authentic.
  function takeCard(pool, color, rank) {
    const idx = pool.findIndex((c) => c.color === color && c.rank === rank);
    if (idx === -1) throw new Error(`Tutorial card not found: ${color} ${rank}`);
    return pool.splice(idx, 1)[0];
  }

  function buildScenario() {
    const pool = C.createDeck();

    // Player starting 21-card hand (clear, readable, 100% real 十胡仔 math):
    // - 紅將士象 (+2胡)
    // - 綠車馬包 (+1胡)
    // - 三色兵卒 紅黃綠 (+3胡)
    // - 白士暗刻 (+3胡)
    // - 黃將 (+1胡) => subtotal = 10 胡!
    // - 綠士對子 (0胡), 白車對子 (0胡)
    // - 黃車 + 黃包 (差一張「黃馬」就能吃成車馬包!)
    // - 白象 (孤張 #1 — Step 2打出)
    // - 綠象 (孤張 #2 — Step 4打出)
    const playerHand = [
      takeCard(pool, 'red', 'K'),
      takeCard(pool, 'red', 'A'),
      takeCard(pool, 'red', 'E'),
      takeCard(pool, 'green', 'R'),
      takeCard(pool, 'green', 'H'),
      takeCard(pool, 'green', 'C'),
      takeCard(pool, 'red', 'P'),
      takeCard(pool, 'yellow', 'P'),
      takeCard(pool, 'green', 'P'),
      takeCard(pool, 'white', 'A'),
      takeCard(pool, 'white', 'A'),
      takeCard(pool, 'white', 'A'),
      takeCard(pool, 'yellow', 'K'),
      takeCard(pool, 'green', 'A'),
      takeCard(pool, 'green', 'A'),
      takeCard(pool, 'white', 'R'),
      takeCard(pool, 'white', 'R'),
      takeCard(pool, 'yellow', 'R'),
      takeCard(pool, 'yellow', 'C'),
      takeCard(pool, 'white', 'E'), // discard 1 (Step 2)
      takeCard(pool, 'green', 'E'), // discard 2 (Step 4)
    ];

    const discardWhiteEId = playerHand[19].id;
    const discardGreenEId = playerHand[20].id;

    // Scripted cards for the 3-step hands-on flow
    const eastYellowH = takeCard(pool, 'yellow', 'H'); // 小明 discards this -> player eats 車馬包!
    const drawWhiteP = takeCard(pool, 'white', 'P');   // Player draws this -> upgrades 三色兵 to 四色兵 & wins (13胡)!

    // Put a matching flower card on top of remaining deck so player even sees the 中花 celebration!
    const flowerRedK = takeCard(pool, 'red', 'K');

    // Remaining cards distributed cleanly to 3 opponents (20 each) + deck
    const shuffledRest = C.shuffle(pool);
    const eastHand = [eastYellowH, ...shuffledRest.splice(0, 19)];
    const northHand = shuffledRest.splice(0, 20);
    const westHand = shuffledRest.splice(0, 20);
    const deck = [drawWhiteP, flowerRedK, ...shuffledRest];

    return {
      hands: [playerHand, eastHand, northHand, westHand],
      deck,
      eastYellowH,
      drawWhiteP,
      discardWhiteEId,
      discardGreenEId,
    };
  }

  // Tutorial step copy (short, friendly, one concrete action per step)
  const STEPS = {
    intro: {
      badge: '步驟 1 / 4',
      title: '先看顏色框，不用背規則！',
      text: '已經幫你開好「依組牌」分類！<b>綠色框</b>＝湊好的組合、<b>金色框</b>＝王（不能打）、<b>藍色框</b>＝對子、<b>紅色框</b>＝孤張（多出來的牌）。',
      cta: '懂了，來打第一張！',
    },
    discard1: {
      badge: '步驟 2 / 4',
      title: '丟掉 1 張用不到的牌',
      text: '目標是把「紅色孤張」丟光！現在請點一下發光的 <b>「白象」</b> 把它打出去。',
      cta: null,
    },
    chi: {
      badge: '步驟 3 / 4',
      title: '別人丟了你要的牌 → 按「吃」！',
      text: '小明剛打出 <b>「黃馬」</b>，剛好配你手上的「黃車＋黃包」！快點下面發光的 <b>「吃」</b> 按鈕。',
      cta: null,
    },
    discard2: {
      badge: '步驟 4 / 4',
      title: '再丟最後 1 張孤張就聽牌！',
      text: '黃車馬包已收入明牌區！現在點發光的 <b>「綠象」</b> 打出去，你就只差 1 張牌胡牌囉。',
      cta: null,
    },
    win: {
      badge: '恭喜聽牌！',
      title: '摸到「白兵」→ 按「自摸胡牌！」',
      text: '你的「三色兵」自動升級成 <b>「四色兵 (+5胡)」</b>，總計 <b>13 胡</b> 且零孤張！快按下金色胡牌按鈕！',
      cta: null,
    },
  };

  SiSePai.Tutorial = {
    buildScenario,
    STEPS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
