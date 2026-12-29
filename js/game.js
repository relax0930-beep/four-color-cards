(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});
  const C = SiSePai.Cards;
  const R = SiSePai.Rules;
  const AI = SiSePai.AI;
  const Sound = SiSePai.Sound;
  const UI = SiSePai.UI;

  const STORAGE_KEY = 'sisepai_prefs_v1';
  const SPEEDS = {
    slow: { draw: 700, aiThink: 1100, claim: 600 },
    normal: { draw: 420, aiThink: 700, claim: 420 },
    fast: { draw: 220, aiThink: 360, claim: 220 },
  };

  const DEFAULT_PREFS = {
    targetHu: 10,
    speed: 'normal',
    showHints: true,
    sound: true,
    music: true,
    musicVolume: 50,
    sortMode: 'group',
  };

  const PLAYER_NAMES = ['你', '小明', '大頭伯', '阿珠姨'];

  let prefs = loadPrefs();
  let state = createInitialState();
  let pendingTimer = null;
  let roundToken = 0;

  function loadPrefs() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function savePrefs() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }

  function createInitialState() {
    return {
      phase: 'welcome', // welcome | playerDiscard | playerClaim | busy | roundOver
      roundNumber: 0,
      dealerIndex: 0,
      currentTurn: 0,
      deck: [],
      discards: [],
      lastDiscard: null,
      lastDrawnCardId: null,
      selectedCardId: null,
      targetHu: prefs.targetHu,
      sortMode: prefs.sortMode,
      showHints: prefs.showHints,
      pendingClaim: null,
      tutorial: null,
      players: PLAYER_NAMES.map((name, idx) => ({
        id: idx,
        name,
        isHuman: idx === 0,
        hand: [],
        exposed: [],
        score: 0,
      })),
    };
  }

  function clearTimers() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function schedule(fn, ms) {
    clearTimers();
    const myToken = roundToken;
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      if (myToken !== roundToken) return;
      fn();
    }, ms);
  }

  function timing() {
    return SPEEDS[prefs.speed] || SPEEDS.normal;
  }

  function render() {
    UI.renderAllSeats(state);
    UI.renderDiscardRiver(state);
    UI.renderWaitingStrip(state);
    UI.renderPlayerHand(state, {
      onCardClick: handlePlayerCardClick,
    });
  }

  function startRound(keepScores, nextDealer) {
    roundToken++;
    clearTimers();
    UI.stopConfetti();
    document.getElementById('resultOverlay').hidden = true;
    document.getElementById('welcomeOverlay').hidden = true;
    UI.renderActionBar(null);
    UI.renderTutorialCoach(null);
    state.tutorial = null;

    if (!keepScores) {
      state.roundNumber = 1;
      state.dealerIndex = 0;
      state.players.forEach((p) => { p.score = 0; });
    } else {
      state.roundNumber += 1;
      state.dealerIndex = nextDealer != null ? nextDealer : (state.dealerIndex + 1) % 4;
    }

    state.targetHu = prefs.targetHu;
    state.sortMode = prefs.sortMode;
    state.showHints = prefs.showHints;
    state.discards = [];
    state.lastDiscard = null;
    state.lastDrawnCardId = null;
    state.selectedCardId = null;
    state.pendingClaim = null;

    const fullDeck = C.shuffle(C.createDeck());
    for (let i = 0; i < 4; i++) {
      state.players[i].hand = [];
      state.players[i].exposed = [];
    }

    // Authentic 4-player deal: dealer gets 21 cards, others get 20 cards
    for (let i = 0; i < 4; i++) {
      const count = i === state.dealerIndex ? 21 : 20;
      state.players[i].hand = fullDeck.splice(0, count);
    }
    state.deck = fullDeck; // 31 cards remaining
    state.currentTurn = state.dealerIndex;
    state.phase = 'busy';

    render();
    Sound.playDraw();
    UI.setStatus(`第 ${state.roundNumber} 局開始！${state.players[state.dealerIndex].name} 做莊（起手 21 張）`, 'alert');

    // Dealer immediately acts (check starting win / kai, then discard 1 card)
    schedule(() => beginActiveTurn(state.dealerIndex, null, true), timing().claim);
  }

  function beginActiveTurn(playerIndex, justDrawnCard, isInitialDealerTurn) {
    state.currentTurn = playerIndex;
    state.selectedCardId = null;
    state.lastDrawnCardId = justDrawnCard ? justDrawnCard.id : null;
    const player = state.players[playerIndex];

    const canSelfWin = R.canWinWithCard(player.hand, player.exposed, null, state.targetHu);
    const selfKaiOpts = R.getSelfKaiOptions(player.hand, player.exposed);

    if (player.isHuman) {
      state.phase = 'playerDiscard';
      render();

      if (canSelfWin || selfKaiOpts.length > 0) {
        UI.setStatus(
          canSelfWin
            ? (isInitialDealerTurn ? '天胡！你可以直接胡牌！' : '自摸！你可以胡牌了！')
            : '你可以「暗開 / 加開」或直接選一張牌打出！',
          'alert'
        );
        UI.renderActionBar(
          {
            canWin: canSelfWin,
            isSelfDraw: true,
            kaiOptions: selfKaiOpts,
            showPass: false,
          },
          {
            onWin: () => finishWithWin(0, 'self', 0, justDrawnCard || player.hand[player.hand.length - 1]),
            onKai: (opt) => executeSelfKai(0, opt),
            onPong: () => {},
            onChi: () => {},
            onPass: () => {},
          }
        );
      } else {
        UI.renderActionBar(null);
        UI.setStatus(
          justDrawnCard
            ? `你摸到 ${C.getCardFullName(justDrawnCard)}！請點選一張牌打出`
            : '輪到你！請點選一張牌打出',
          'normal'
        );
      }
      return;
    }

    // AI Turn
    state.phase = 'busy';
    UI.renderActionBar(null);
    render();
    UI.setStatus(`${player.name} 思考中…`, 'normal');

    schedule(() => {
      if (canSelfWin) {
        finishWithWin(playerIndex, 'self', playerIndex, justDrawnCard || player.hand[player.hand.length - 1]);
        return;
      }
      if (selfKaiOpts.length > 0) {
        const chosenKai = AI.decideSelfKai(player, selfKaiOpts, state.targetHu);
        if (chosenKai) {
          executeSelfKai(playerIndex, chosenKai);
          return;
        }
      }
      const discardCard = AI.decideDiscard(player, state.targetHu);
      executeDiscard(playerIndex, discardCard);
    }, timing().aiThink);
  }

  function executeSelfKai(playerIndex, opt) {
    const player = state.players[playerIndex];
    UI.renderActionBar(null);

    if (opt.subtype === 'concealed') {
      const usedIds = new Set(opt.handCards.map((c) => c.id));
      player.hand = player.hand.filter((c) => !usedIds.has(c.id));
      player.exposed.push({
        type: 'ankai',
        label: opt.label,
        hu: opt.hu,
        cards: opt.handCards.slice(),
      });
      UI.showBubble(playerIndex, '暗開！+8胡');
    } else if (opt.subtype === 'upgrade') {
      const usedCard = opt.handCards[0];
      player.hand = player.hand.filter((c) => c.id !== usedCard.id);
      const meld = player.exposed[opt.meldIndex];
      meld.type = 'mingkai';
      meld.hu = R.MELD_HU.mingkai;
      meld.label = opt.label;
      meld.cards.push(usedCard);
      UI.showBubble(playerIndex, '加開！+6胡');
    }

    Sound.playKai();
    render();

    // Replacement draw after 開
    schedule(() => {
      if (state.deck.length === 0) {
        beginActiveTurn(playerIndex, null, false);
        return;
      }
      const rep = state.deck.shift();
      player.hand.push(rep);
      Sound.playDraw();
      UI.setStatus(`${player.name} 開牌補摸 1 張`, 'alert');
      beginActiveTurn(playerIndex, rep, false);
    }, timing().draw);
  }

  function handlePlayerCardClick(card) {
    // Guided tutorial click handling (single click directly executes the highlighted card)
    if (state.tutorial && state.tutorial.active) {
      if (state.tutorial.targetCardId !== card.id) return;
      if (state.tutorial.step === 'discard1') {
        executeTutorialDiscard1(card);
      } else if (state.tutorial.step === 'discard2') {
        executeTutorialDiscard2(card);
      }
      return;
    }

    if (state.phase !== 'playerDiscard') return;
    const player = state.players[0];

    if (!R.isDiscardable(card, player.hand)) {
      UI.setStatus('帥／將不可打出喔！留在手中每張都能算 1 胡', 'alert');
      Sound.playClick();
      return;
    }

    if (state.selectedCardId === card.id) {
      executeDiscard(0, card);
    } else {
      state.selectedCardId = card.id;
      Sound.playClick();
      UI.renderPlayerHand(state, { onCardClick: handlePlayerCardClick });
      UI.setStatus(`已選取 ${C.getCardFullName(card)}，再點一次或按「打出」出牌`, 'normal');
    }
  }

  function executeDiscard(playerIndex, card) {
    const player = state.players[playerIndex];
    const idx = player.hand.findIndex((c) => c.id === card.id);
    if (idx === -1) return;

    player.hand.splice(idx, 1);
    state.selectedCardId = null;
    state.lastDrawnCardId = null;
    state.discards.push({ playerIndex, card });
    state.lastDiscard = { playerIndex, card };
    state.phase = 'busy';

    UI.renderActionBar(null);
    Sound.playDiscard();
    render();
    UI.setStatus(`${player.name} 打出 ${C.getCardFullName(card)}`, 'normal');

    schedule(() => evaluateClaims(playerIndex, card), timing().claim);
  }

  function evaluateClaims(discarderIndex, card) {
    const nextPlayerIndex = (discarderIndex + 1) % 4;
    const claims = [];

    // Collect options in priority order starting from next player
    for (let offset = 1; offset <= 3; offset++) {
      const pi = (discarderIndex + offset) % 4;
      const p = state.players[pi];
      const canWin = R.canWinWithCard(p.hand, p.exposed, card, state.targetHu);
      const kaiOption = R.getMingKaiOption(p.hand, p.exposed, card);
      const pongOption = R.getPongOption(p.hand, card);
      const chiOptions = pi === nextPlayerIndex ? R.getChiOptions(p.hand, card) : [];

      if (canWin || kaiOption || pongOption || chiOptions.length > 0) {
        claims.push({
          playerIndex: pi,
          priorityOffset: offset,
          canWin,
          kaiOption,
          pongOption,
          chiOptions,
        });
      }
    }

    // 1. Check human claim first if human can win/kai/pong/chi and no higher-priority AI is winning
    const aiWinners = claims.filter((c) => c.playerIndex !== 0 && c.canWin);
    const humanClaim = claims.find((c) => c.playerIndex === 0);

    // Priority rule for winning: closest player clockwise after discarder
    const allWinners = claims.filter((c) => c.canWin).sort((a, b) => a.priorityOffset - b.priorityOffset);
    if (allWinners.length > 0) {
      const topWinner = allWinners[0];
      if (topWinner.playerIndex === 0) {
        promptHumanClaim(humanClaim, discarderIndex, card);
        return;
      }
      // AI immediately wins!
      finishWithWin(topWinner.playerIndex, 'discard', discarderIndex, card);
      return;
    }

    // If human has any claim option (開 / 碰 / 吃), let human decide first
    if (humanClaim && aiWinners.length === 0) {
      promptHumanClaim(humanClaim, discarderIndex, card);
      return;
    }

    resolveAIClaims(claims, discarderIndex, card);
  }

  function promptHumanClaim(humanClaim, discarderIndex, card) {
    state.phase = 'playerClaim';
    state.pendingClaim = { humanClaim, discarderIndex, card };
    render();

    const opts = [];
    if (humanClaim.canWin) opts.push('胡牌');
    if (humanClaim.kaiOption) opts.push(`開(+${humanClaim.kaiOption.hu}胡)`);
    if (humanClaim.pongOption) opts.push('碰(+1胡)');
    if (humanClaim.chiOptions.length > 0) {
      const bestChi = humanClaim.chiOptions.slice().sort((a, b) => b.hu - a.hu)[0];
      opts.push(`吃成 ${bestChi.label}(+${bestChi.hu}胡)`);
    }

    UI.setStatus(`${state.players[discarderIndex].name} 打出 ${C.getCardFullName(card)}！可以：${opts.join(' / ')}`, 'alert');

    UI.renderActionBar(
      {
        canWin: humanClaim.canWin,
        isSelfDraw: false,
        kaiOptions: humanClaim.kaiOption ? [humanClaim.kaiOption] : [],
        pongOption: humanClaim.pongOption,
        chiOptions: humanClaim.chiOptions,
        showPass: true,
      },
      {
        onWin: () => finishWithWin(0, 'discard', discarderIndex, card),
        onKai: (opt) => executeClaimMeld(0, 'kai', opt, discarderIndex, card),
        onPong: (opt) => executeClaimMeld(0, 'pong', opt, discarderIndex, card),
        onChi: (opt) => executeClaimMeld(0, 'chi', opt, discarderIndex, card),
        onPass: () => {
          state.phase = 'busy';
          UI.renderActionBar(null);
          UI.setStatus('已過牌', 'normal');
          // Let AI evaluate remaining claims
          const others = getOtherAIClaims(discarderIndex, card);
          schedule(() => resolveAIClaims(others, discarderIndex, card), 220);
        },
      }
    );
  }

  function getOtherAIClaims(discarderIndex, card) {
    const nextPlayerIndex = (discarderIndex + 1) % 4;
    const claims = [];
    for (let offset = 1; offset <= 3; offset++) {
      const pi = (discarderIndex + offset) % 4;
      if (pi === 0) continue;
      const p = state.players[pi];
      const canWin = R.canWinWithCard(p.hand, p.exposed, card, state.targetHu);
      const kaiOption = R.getMingKaiOption(p.hand, p.exposed, card);
      const pongOption = R.getPongOption(p.hand, card);
      const chiOptions = pi === nextPlayerIndex ? R.getChiOptions(p.hand, card) : [];
      if (canWin || kaiOption || pongOption || chiOptions.length > 0) {
        claims.push({ playerIndex: pi, priorityOffset: offset, canWin, kaiOption, pongOption, chiOptions });
      }
    }
    return claims;
  }

  function resolveAIClaims(claims, discarderIndex, card) {
    const decisions = [];
    for (const cl of claims) {
      if (cl.playerIndex === 0) continue;
      const d = AI.decideClaim(state.players[cl.playerIndex], cl, state.targetHu);
      if (d.action !== 'pass') {
        decisions.push({ ...cl, decision: d });
      }
    }

    const actionRank = { win: 4, kai: 3, pong: 2, chi: 1 };
    decisions.sort((a, b) => {
      const dr = actionRank[b.decision.action] - actionRank[a.decision.action];
      if (dr !== 0) return dr;
      return a.priorityOffset - b.priorityOffset;
    });

    if (decisions.length > 0) {
      const chosen = decisions[0];
      if (chosen.decision.action === 'win') {
        finishWithWin(chosen.playerIndex, 'discard', discarderIndex, card);
        return;
      }
      executeClaimMeld(chosen.playerIndex, chosen.decision.action, chosen.decision.option, discarderIndex, card);
      return;
    }

    // Nobody claimed -> next player draws from deck
    const nextIdx = (discarderIndex + 1) % 4;
    drawNextTurn(nextIdx);
  }

  function executeClaimMeld(playerIndex, action, opt, discarderIndex, card) {
    const player = state.players[playerIndex];
    UI.renderActionBar(null);

    // Remove claimed card from discard river spotlight
    const lastEntry = state.discards[state.discards.length - 1];
    if (lastEntry && lastEntry.card.id === card.id) {
      state.discards.pop();
    }
    state.lastDiscard = state.discards.length > 0 ? state.discards[state.discards.length - 1] : null;

    // Remove used hand cards
    const usedIds = new Set(opt.handCards.map((c) => c.id));
    player.hand = player.hand.filter((c) => !usedIds.has(c.id));

    player.exposed.push({
      type: opt.type,
      label: opt.label,
      hu: opt.hu,
      cards: [...opt.handCards, card],
    });

    if (action === 'kai') {
      Sound.playKai();
      UI.showBubble(playerIndex, `開！+${opt.hu}胡`);
    } else if (action === 'pong') {
      Sound.playPong();
      UI.showBubble(playerIndex, '碰！');
    } else {
      Sound.playChi();
      UI.showBubble(playerIndex, `吃！${opt.label}`);
    }

    state.currentTurn = playerIndex;
    render();
    UI.setStatus(`${player.name} ${action === 'kai' ? '開' : action === 'pong' ? '碰' : '吃'}了 ${C.getCardFullName(card)}`, 'alert');

    if (action === 'kai') {
      // Replacement draw after 明開
      schedule(() => {
        if (state.deck.length === 0) {
          beginActiveTurn(playerIndex, null, false);
          return;
        }
        const rep = state.deck.shift();
        player.hand.push(rep);
        Sound.playDraw();
        beginActiveTurn(playerIndex, rep, false);
      }, timing().draw);
      return;
    }

    // After 吃 or 碰, the player must discard 1 card
    schedule(() => {
      beginActiveTurn(playerIndex, null, false);
    }, timing().claim);
  }

  function drawNextTurn(playerIndex) {
    if (state.deck.length === 0) {
      finishWithDraw();
      return;
    }

    const drawn = state.deck.shift();
    state.players[playerIndex].hand.push(drawn);
    state.currentTurn = playerIndex;
    Sound.playDraw();
    render();

    schedule(() => {
      beginActiveTurn(playerIndex, drawn, false);
    }, timing().draw);
  }

  function finishWithWin(winnerIndex, winMethod, fromIndex, winningCard) {
    clearTimers();
    state.phase = 'roundOver';
    UI.renderActionBar(null);

    const winner = state.players[winnerIndex];
    if (winMethod === 'discard' && winningCard) {
      // Add the claimed winning card temporarily into hand for exact breakdown
      if (!winner.hand.some((c) => c.id === winningCard.id)) {
        winner.hand.push(winningCard);
      }
      const lastEntry = state.discards[state.discards.length - 1];
      if (lastEntry && lastEntry.card.id === winningCard.id) {
        state.discards.pop();
        state.lastDiscard = state.discards.length > 0 ? state.discards[state.discards.length - 1] : null;
      }
    }

    const analysis = R.analyzeHand(winner.hand, winner.exposed, state.targetHu);

    // Traditional bonus: 中花 (flip top card of deck; if winner has same typeKey, +2 Hu!)
    let flowerCard = null;
    let flowerMatched = false;
    if (state.deck.length > 0) {
      flowerCard = state.deck.shift();
      const allWinnerCards = [
        ...winner.hand,
        ...winner.exposed.flatMap((m) => m.cards || []),
      ];
      flowerMatched = allWinnerCards.some((c) => c.typeKey === flowerCard.typeKey);
    }

    const finalHu = analysis.totalHu + (flowerMatched ? 2 : 0);

    // Score calculation: self-draw collects finalHu from all 3 opponents; discard win collects from discarder (and half from others? Keep clean & easy!)
    const scoreDeltas = [0, 0, 0, 0];
    if (winMethod === 'self') {
      for (let i = 0; i < 4; i++) {
        if (i !== winnerIndex) {
          scoreDeltas[i] -= finalHu;
          scoreDeltas[winnerIndex] += finalHu;
        }
      }
    } else {
      scoreDeltas[fromIndex] -= finalHu * 2;
      scoreDeltas[winnerIndex] += finalHu * 2;
    }

    for (let i = 0; i < 4; i++) {
      state.players[i].score += scoreDeltas[i];
    }

    UI.showBubble(winnerIndex, winMethod === 'self' ? '自摸胡牌！' : '胡牌！', 2800);
    if (flowerMatched) {
      Sound.playWin();
      setTimeout(() => Sound.playFlower(), 420);
    } else {
      Sound.playWin();
    }

    render();
    UI.setStatus(winnerIndex === 0 ? '恭喜你胡牌！' : `${winner.name} 胡牌！`, 'win');
    UI.showResultModal(
      {
        type: 'win',
        winnerIndex,
        winMethod,
        fromIndex,
        winningCard,
        analysis,
        flowerCard,
        flowerMatched,
        finalHu,
        scoreDeltas,
      },
      state
    );
    // Winner keeps dealer next round (classic 連莊!)
    state.nextDealer = winnerIndex;
  }

  function finishWithDraw() {
    clearTimers();
    state.phase = 'roundOver';
    UI.renderActionBar(null);
    Sound.playDrawGame();
    UI.setStatus('牌山摸完了，本局流局！', 'alert');
    UI.showResultModal(
      {
        type: 'draw',
        winnerIndex: -1,
        scoreDeltas: [0, 0, 0, 0],
      },
      state
    );
    state.nextDealer = (state.dealerIndex + 1) % 4;
  }

  // ================= GUIDED INTERACTIVE TUTORIAL =================
  function startTutorial() {
    roundToken++;
    clearTimers();
    UI.stopConfetti();
    document.getElementById('resultOverlay').hidden = true;
    document.getElementById('welcomeOverlay').hidden = true;
    document.getElementById('rulesOverlay').hidden = true;
    UI.renderActionBar(null);

    const Tut = SiSePai.Tutorial;
    const sc = Tut.buildScenario();

    state.roundNumber = 1;
    state.dealerIndex = 0;
    state.currentTurn = 0;
    state.targetHu = 10;
    state.sortMode = 'group'; // always grouped so beginners see color pods immediately!
    state.showHints = true;
    state.discards = [];
    state.lastDiscard = null;
    state.lastDrawnCardId = null;
    state.selectedCardId = null;
    state.pendingClaim = null;
    state.phase = 'busy';

    for (let i = 0; i < 4; i++) {
      state.players[i].hand = sc.hands[i];
      state.players[i].exposed = [];
      state.players[i].score = 0;
    }
    state.deck = sc.deck;

    state.tutorial = {
      active: true,
      step: 'intro',
      scenario: sc,
      targetCardId: null,
    };

    render();
    Sound.playDraw();
    UI.setStatus('新手教學局：跟著綠色提示框，1 分鐘就會玩！', 'alert');
    UI.renderTutorialCoach(Tut.STEPS.intro, () => {
      Sound.playClick();
      state.tutorial.step = 'discard1';
      state.tutorial.targetCardId = sc.discardWhiteEId;
      state.phase = 'playerDiscard';
      render();
      UI.setStatus('請點一下發光的「白象」把它打出去！', 'alert');
      UI.renderTutorialCoach(Tut.STEPS.discard1);
    });
  }

  function executeTutorialDiscard1(card) {
    const sc = state.tutorial.scenario;
    const p0 = state.players[0];
    p0.hand = p0.hand.filter((c) => c.id !== card.id);
    state.discards.push({ playerIndex: 0, card });
    state.lastDiscard = { playerIndex: 0, card };
    state.tutorial.targetCardId = null;
    state.phase = 'busy';
    Sound.playDiscard();
    render();
    UI.setStatus('打得好！接下來輪到東家「小明」出牌…', 'normal');

    schedule(() => {
      // 小明 plays 黃馬 so player can learn 吃!
      const p1 = state.players[1];
      const yh = sc.eastYellowH;
      p1.hand = p1.hand.filter((c) => c.id !== yh.id);
      state.discards.push({ playerIndex: 1, card: yh });
      state.lastDiscard = { playerIndex: 1, card: yh };
      Sound.playDiscard();
      UI.showBubble(1, '打黃馬！');

      const chiOpts = R.getChiOptions(p0.hand, yh);
      state.tutorial.step = 'chi';
      state.phase = 'playerClaim';
      render();
      UI.setStatus('小明打出黃馬！快點下面發光的「吃」按鈕！', 'alert');
      UI.renderTutorialCoach(SiSePai.Tutorial.STEPS.chi);
      UI.renderActionBar(
        {
          canWin: false,
          isSelfDraw: false,
          kaiOptions: [],
          pongOption: null,
          chiOptions: chiOpts,
          showPass: false,
          tutHighlight: 'chi',
        },
        {
          onWin: () => {},
          onKai: () => {},
          onPong: () => {},
          onChi: (opt) => executeTutorialChi(opt, yh),
          onPass: () => {},
        }
      );
    }, 850);
  }

  function executeTutorialChi(opt, card) {
    const sc = state.tutorial.scenario;
    const p0 = state.players[0];
    UI.renderActionBar(null);

    const lastEntry = state.discards[state.discards.length - 1];
    if (lastEntry && lastEntry.card.id === card.id) state.discards.pop();
    state.lastDiscard = state.discards.length > 0 ? state.discards[state.discards.length - 1] : null;

    const usedIds = new Set(opt.handCards.map((c) => c.id));
    p0.hand = p0.hand.filter((c) => !usedIds.has(c.id));
    p0.exposed.push({
      type: opt.type,
      label: opt.label,
      hu: opt.hu,
      cards: [...opt.handCards, card],
    });
    Sound.playChi();
    UI.showBubble(0, '吃！黃車馬包 +1胡');

    state.tutorial.step = 'discard2';
    state.tutorial.targetCardId = sc.discardGreenEId;
    state.phase = 'playerDiscard';
    render();
    UI.setStatus('漂亮！再把發光的「綠象」丟出去就聽牌！', 'alert');
    UI.renderTutorialCoach(SiSePai.Tutorial.STEPS.discard2);
  }

  function executeTutorialDiscard2(card) {
    const sc = state.tutorial.scenario;
    const p0 = state.players[0];
    p0.hand = p0.hand.filter((c) => c.id !== card.id);
    state.discards.push({ playerIndex: 0, card });
    state.lastDiscard = { playerIndex: 0, card };
    state.tutorial.targetCardId = null;
    state.phase = 'busy';
    Sound.playDiscard();
    render();
    UI.setStatus('🎉 你聽牌了！看上方黃色提示列，接下來摸一張牌…', 'alert');

    schedule(() => {
      const drawn = state.deck.shift(); // scripted 白兵!
      p0.hand.push(drawn);
      state.lastDrawnCardId = drawn.id;
      Sound.playDraw();
      state.tutorial.step = 'win';
      state.phase = 'playerDiscard';
      render();
      UI.setStatus('摸到「白兵」啦！快按下「自摸胡牌！」', 'win');
      UI.renderTutorialCoach(SiSePai.Tutorial.STEPS.win);
      UI.renderActionBar(
        {
          canWin: true,
          isSelfDraw: true,
          kaiOptions: [],
          pongOption: null,
          chiOptions: [],
          showPass: false,
          tutHighlight: 'win',
        },
        {
          onWin: () => {
            UI.renderTutorialCoach(null);
            state.tutorial = null;
            finishWithWin(0, 'self', 0, sc.drawWhiteP);
          },
          onKai: () => {},
          onPong: () => {},
          onChi: () => {},
          onPass: () => {},
        }
      );
    }, 1050);
  }

  // ================= EVENT BINDINGS =================
  function bindEvents() {
    UI.renderWelcomeFan();
    UI.renderRulesTab('intro');
    Sound.setEnabled(prefs.sound);
    Sound.setMusicVolume((Number.isFinite(prefs.musicVolume) ? prefs.musicVolume : 50) / 100);
    Sound.setMusicEnabled(prefs.music !== false);
    syncSettingsUI();

    // Unlock Web Audio BGM reliably across desktop & iOS/Android browsers
    const ensureUnlock = () => {
      if (prefs.music === false) return;
      if (Sound.isMusicPlaying && Sound.isMusicPlaying()) return;
      Sound.unlock();
    };
    ['click', 'touchend', 'pointerdown', 'keydown'].forEach((evt) => {
      document.addEventListener(evt, ensureUnlock, { passive: true });
    });

    // Welcome mode pills
    document.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.targetHu) === prefs.targetHu);
      btn.addEventListener('click', () => {
        prefs.targetHu = Number(btn.dataset.targetHu);
        savePrefs();
        document.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b === btn));
        syncSettingsUI();
        Sound.playClick();
      });
    });

    document.getElementById('btnStartGame').addEventListener('click', () => {
      Sound.unlock();
      startRound(false, 0);
    });
    document.getElementById('btnStartTutorial').addEventListener('click', () => {
      Sound.unlock();
      startTutorial();
    });
    document.getElementById('btnStartTutorialTop').addEventListener('click', () => startTutorial());
    document.getElementById('btnRulesStartTutorial').addEventListener('click', () => startTutorial());
    document.getElementById('btnSkipTutorial').addEventListener('click', () => startRound(false, 0));
    document.getElementById('btnNewGame').addEventListener('click', () => startRound(false, 0));
    document.getElementById('btnNextRound').addEventListener('click', () => startRound(true, state.nextDealer));
    document.getElementById('btnBackHome').addEventListener('click', () => {
      clearTimers();
      UI.stopConfetti();
      document.getElementById('resultOverlay').hidden = true;
      document.getElementById('welcomeOverlay').hidden = false;
    });

    // Rules modal
    const openRules = () => {
      document.getElementById('rulesOverlay').hidden = false;
      Sound.playClick();
    };
    const closeRules = () => {
      document.getElementById('rulesOverlay').hidden = true;
      Sound.playClick();
    };
    document.getElementById('btnOpenRules').addEventListener('click', openRules);
    document.getElementById('btnWelcomeRules').addEventListener('click', openRules);
    document.getElementById('btnCloseRules').addEventListener('click', closeRules);
    document.getElementById('btnRulesGotIt').addEventListener('click', closeRules);
    document.querySelectorAll('.rules-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.renderRulesTab(btn.dataset.tab);
        Sound.playClick();
      });
    });

    // Settings modal
    const openSettings = () => {
      syncSettingsUI();
      document.getElementById('settingsOverlay').hidden = false;
      Sound.playClick();
    };
    const closeSettings = () => {
      document.getElementById('settingsOverlay').hidden = true;
      Sound.playClick();
    };
    document.getElementById('btnOpenSettings').addEventListener('click', openSettings);
    document.getElementById('btnCloseSettings').addEventListener('click', closeSettings);
    document.getElementById('btnCloseSettingsFooter').addEventListener('click', closeSettings);
    document.getElementById('btnApplyRestart').addEventListener('click', () => {
      closeSettings();
      startRound(false, 0);
    });

    document.querySelectorAll('#settingTargetHu .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.targetHu = Number(btn.dataset.val);
        savePrefs();
        syncSettingsUI();
        Sound.playClick();
      });
    });
    document.querySelectorAll('#settingSpeed .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.speed = btn.dataset.val;
        savePrefs();
        syncSettingsUI();
        Sound.playClick();
      });
    });
    document.getElementById('settingHintToggle').addEventListener('click', () => {
      prefs.showHints = !prefs.showHints;
      state.showHints = prefs.showHints;
      savePrefs();
      syncSettingsUI();
      render();
      Sound.playClick();
    });
    document.getElementById('settingSoundToggle').addEventListener('click', () => {
      toggleSound();
    });
    document.getElementById('btnToggleSound').addEventListener('click', () => {
      toggleSound();
    });
    document.getElementById('settingMusicToggle').addEventListener('click', () => {
      toggleMusic();
    });
    document.getElementById('btnToggleMusic').addEventListener('click', () => {
      toggleMusic();
    });
    document.getElementById('settingMusicVolume').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      prefs.musicVolume = Number.isFinite(val) ? val : 50;
      Sound.setMusicVolume(prefs.musicVolume / 100);
      if (prefs.musicVolume > 0 && !prefs.music) {
        prefs.music = true;
        Sound.unlock();
        Sound.setMusicEnabled(true);
      }
      savePrefs();
      syncSettingsUI();
    });

    // Hand toolbar
    document.getElementById('btnSortColor').addEventListener('click', () => {
      prefs.sortMode = 'color';
      state.sortMode = 'color';
      savePrefs();
      Sound.playClick();
      render();
    });
    document.getElementById('btnSortGroup').addEventListener('click', () => {
      prefs.sortMode = 'group';
      state.sortMode = 'group';
      savePrefs();
      Sound.playClick();
      render();
    });
    document.getElementById('btnToggleHint').addEventListener('click', () => {
      prefs.showHints = !prefs.showHints;
      state.showHints = prefs.showHints;
      savePrefs();
      syncSettingsUI();
      Sound.playClick();
      render();
    });
    document.getElementById('btnDiscardSelected').addEventListener('click', () => {
      if (state.phase !== 'playerDiscard' || state.selectedCardId == null) return;
      const card = state.players[0].hand.find((c) => c.id === state.selectedCardId);
      if (card) executeDiscard(0, card);
    });
    document.getElementById('btnCancelChi').addEventListener('click', () => {
      document.getElementById('chiPicker').hidden = true;
      Sound.playClick();
    });

    // Close modals with Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.getElementById('rulesOverlay').hidden = true;
        document.getElementById('settingsOverlay').hidden = true;
        document.getElementById('chiPicker').hidden = true;
      }
    });

    // Render initial empty table behind welcome overlay
    render();
  }

  function toggleSound() {
    prefs.sound = !prefs.sound;
    Sound.setEnabled(prefs.sound);
    savePrefs();
    syncSettingsUI();
    if (prefs.sound) Sound.playClick();
  }

  function toggleMusic() {
    prefs.music = !prefs.music;
    if (prefs.music) {
      Sound.unlock();
    }
    Sound.setMusicEnabled(prefs.music);
    savePrefs();
    syncSettingsUI();
    if (prefs.sound) Sound.playClick();
  }

  function syncSettingsUI() {
    const musicOn = prefs.music !== false;
    const vol = Number.isFinite(prefs.musicVolume) ? prefs.musicVolume : 50;
    document.getElementById('btnToggleMusic').textContent = musicOn ? '音樂：開' : '音樂：關';
    document.getElementById('settingMusicToggle').textContent = musicOn ? '開啟' : '關閉';
    document.getElementById('settingMusicToggle').classList.toggle('active', musicOn);
    document.getElementById('settingMusicVolume').value = String(vol);
    document.getElementById('settingMusicVolumeVal').textContent = `${vol}%`;
    document.getElementById('btnToggleSound').textContent = prefs.sound ? '音效：開' : '音效：關';
    document.getElementById('settingSoundToggle').textContent = prefs.sound ? '開啟' : '關閉';
    document.getElementById('settingSoundToggle').classList.toggle('active', prefs.sound);
    document.getElementById('settingHintToggle').textContent = prefs.showHints ? '開啟' : '關閉';
    document.getElementById('settingHintToggle').classList.toggle('active', prefs.showHints);

    document.querySelectorAll('#settingTargetHu .seg-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.val) === prefs.targetHu);
    });
    document.querySelectorAll('#settingSpeed .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === prefs.speed);
    });
    document.querySelectorAll('.mode-pill').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.targetHu) === prefs.targetHu);
    });
  }

  document.addEventListener('DOMContentLoaded', bindEvents);

  SiSePai.Game = {
    getState: () => state,
    startRound,
    startTutorial,
  };
})(typeof window !== 'undefined' ? window : globalThis);
