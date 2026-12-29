(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});
  const C = SiSePai.Cards;
  const R = SiSePai.Rules;

  const $ = (id) => document.getElementById(id);

  function createCardEl(card, opts) {
    const o = opts || {};
    const el = document.createElement('div');
    el.className = `sise-card c-${card.color}`;
    if (o.extraClass) el.className += ` ${o.extraClass}`;
    el.dataset.cardId = card.id;
    el.title = o.title || C.getCardFullName(card);

    const top = document.createElement('span');
    top.className = 'card-glyph top';
    top.textContent = card.label || C.getChar(card.color, card.rank);

    const mid = document.createElement('span');
    mid.className = 'card-center-ornament';

    const bot = document.createElement('span');
    bot.className = 'card-glyph bottom';
    bot.textContent = card.label || C.getChar(card.color, card.rank);

    el.append(top, mid, bot);

    if (card.rank === 'K' && !o.hideCrown) {
      const crown = document.createElement('span');
      crown.className = 'card-crown';
      crown.textContent = '王';
      el.appendChild(crown);
    }

    if (o.hintLabel) {
      const tag = document.createElement('span');
      tag.className = 'hint-tag';
      tag.textContent = o.hintLabel;
      el.appendChild(tag);
    }

    return el;
  }

  function renderWelcomeFan() {
    const fan = $('welcomeFan');
    if (!fan || fan.childElementCount > 0) return;
    const samples = [
      C.makeSampleCard('red', 'K', 1001),
      C.makeSampleCard('yellow', 'E', 1002),
      C.makeSampleCard('green', 'H', 1003),
      C.makeSampleCard('white', 'P', 1004),
    ];
    for (const s of samples) {
      fan.appendChild(createCardEl(s, { hideCrown: true }));
    }
  }

  function getMeldBadgeClass(type) {
    if (type === 'mingkai' || type === 'ankai') return 'badge-kai';
    if (type === 'p3' || type === 'p4') return 'badge-p3';
    if (type === 'kae') return 'badge-kae';
    return '';
  }

  function getShortMeldLabel(m) {
    if (m.type === 'kae') return `將士象 +${m.hu}`;
    if (m.type === 'rhc') return `車馬包 +${m.hu}`;
    if (m.type === 'p3') return `三色兵 +${m.hu}`;
    if (m.type === 'p4') return `四色兵 +${m.hu}`;
    if (m.type === 'mingke') return `碰 +${m.hu}`;
    if (m.type === 'mingkai') return `開 +${m.hu}`;
    if (m.type === 'ankai') return `暗開 +${m.hu}`;
    if (m.type === 'anke') return `暗刻 +${m.hu}`;
    if (m.type === 'k_pair') return `將對 +${m.hu}`;
    if (m.type === 'k_solo') return `${m.color === 'red' ? '帥' : '將'} +${m.hu}`;
    if (m.type === 'pair') return '對子';
    return m.label || '孤張';
  }

  function renderExposedMelds(containerEl, exposed, isPlayer) {
    containerEl.innerHTML = '';
    if (!exposed || exposed.length === 0) {
      if (isPlayer) {
        const span = document.createElement('span');
        span.className = 'exposed-empty';
        span.textContent = '明牌區（吃／碰／開會放在這裡）';
        containerEl.appendChild(span);
      }
      return;
    }

    for (const m of exposed) {
      const grp = document.createElement('div');
      grp.className = 'meld-group';
      const badge = document.createElement('span');
      badge.className = `meld-badge ${getMeldBadgeClass(m.type)}`;
      badge.textContent = getShortMeldLabel(m);
      grp.appendChild(badge);
      for (const card of m.cards) {
        grp.appendChild(createCardEl(card, { extraClass: 'mini', hideCrown: true }));
      }
      containerEl.appendChild(grp);
    }
  }

  function renderAllSeats(state) {
    for (let i = 0; i < 4; i++) {
      const p = state.players[i];
      const seatCard = i === 0 ? null : document.querySelector(`#seat-${i} .seat-card`);
      if (seatCard) {
        seatCard.classList.toggle('is-active', state.currentTurn === i && state.phase !== 'roundOver');
      }
      const dealerEl = $(`dealer-${i}`);
      if (dealerEl) dealerEl.hidden = state.dealerIndex !== i;

      const countEl = $(`count-${i}`);
      if (countEl) countEl.textContent = `${p.hand.length}張`;

      const scoreEl = $(`score-${i}`);
      if (scoreEl) scoreEl.textContent = `${p.score}分`;

      const analysis = R.analyzeHand(p.hand, p.exposed, state.targetHu);
      const huEl = $(`hu-${i}`);
      if (huEl) {
        // Show exposed Hu for opponents so game stays fair; full Hu for player
        if (i === 0) {
          huEl.textContent = `${analysis.totalHu}胡`;
        } else {
          huEl.textContent = `明${analysis.exposedHu}胡`;
        }
      }

      if (i !== 0) {
        const backEl = $(`back-${i}`);
        if (backEl) {
          backEl.innerHTML = '';
          const fanCount = Math.min(8, Math.max(1, Math.ceil(p.hand.length / 2.5)));
          for (let k = 0; k < fanCount; k++) {
            const b = document.createElement('div');
            b.className = 'tiny-back';
            backEl.appendChild(b);
          }
        }
      }

      renderExposedMelds($(`exposed-${i}`), p.exposed, i === 0);
    }

    // Topbar HUD pills
    const playerAnalysis = R.analyzeHand(state.players[0].hand, state.players[0].exposed, state.targetHu);
    $('hudRound').textContent = `第 ${state.roundNumber} 局`;
    $('hudDeck').innerHTML = `牌山 <strong>${state.deck.length}</strong>`;
    $('deckCount').textContent = state.deck.length;

    const hudHu = $('hudHu');
    hudHu.innerHTML = `胡數 <strong>${playerAnalysis.totalHu}</strong> / ${state.targetHu}`;
    hudHu.classList.toggle('hu-ready', playerAnalysis.totalHu >= state.targetHu);
  }

  function renderDiscardRiver(state) {
    const river = $('discardRiver');
    river.innerHTML = '';
    $('riverCount').textContent = `${state.discards.length} 張`;

    state.discards.forEach((entry, idx) => {
      const isLatest = idx === state.discards.length - 1;
      const el = createCardEl(entry.card, {
        extraClass: `river-card${isLatest ? ' latest' : ''}`,
        hideCrown: true,
        title: `${state.players[entry.playerIndex].name} 打出：${C.getCardFullName(entry.card)}`,
      });
      river.appendChild(el);
    });
    river.scrollTop = river.scrollHeight;

    // Spotlight latest discard
    const slot = $('spotlightSlot');
    const caption = $('spotlightCaption');
    slot.innerHTML = '';
    if (state.lastDiscard) {
      slot.classList.add('has-card');
      slot.appendChild(createCardEl(state.lastDiscard.card, { extraClass: 'spotlight-card', hideCrown: false }));
      caption.textContent = `${state.players[state.lastDiscard.playerIndex].name} 出：${C.getCardFullName(state.lastDiscard.card)}`;
    } else {
      slot.classList.remove('has-card');
      const empty = document.createElement('div');
      empty.className = 'spotlight-empty';
      empty.textContent = '出牌區';
      slot.appendChild(empty);
      caption.textContent = '最新出牌';
    }
  }

  function renderWaitingStrip(state) {
    const strip = $('waitingStrip');
    const container = $('waitingCards');
    if (!state.showHints || state.phase === 'roundOver' || state.phase === 'playerDiscard') {
      strip.hidden = true;
      return;
    }

    const player = state.players[0];
    const waiting = R.getWaitingTypes(player.hand, player.exposed, state.targetHu);
    if (waiting.length === 0) {
      strip.hidden = true;
      return;
    }

    strip.hidden = false;
    container.innerHTML = '';
    waiting.slice(0, 6).forEach((w) => {
      const chip = document.createElement('span');
      chip.className = `wait-chip c-${w.info.color}`;
      chip.textContent = `${C.COLOR_META[w.info.color].name}${w.info.label}`;
      chip.title = `胡 ${w.totalHu} 胡`;
      container.appendChild(chip);
    });
    if (waiting.length > 6) {
      const more = document.createElement('span');
      more.textContent = `…等${waiting.length}種`;
      container.appendChild(more);
    }
  }

  function renderPlayerHand(state, handlers) {
    const rack = $('playerHand');
    rack.innerHTML = '';
    const player = state.players[0];
    const isMyTurnDiscard = state.phase === 'playerDiscard';

    let recommendedId = null;
    if (state.showHints && isMyTurnDiscard) {
      const rec = R.getDiscardRecommendation(player.hand, player.exposed, state.targetHu);
      if (rec) recommendedId = rec.id;
    }

    const makeInteractiveCard = (card) => {
      const canDiscard = R.isDiscardable(card, player.hand);
      const classes = [];
      let hintLabel = null;

      if (state.tutorial && state.tutorial.active) {
        const targetCardId = state.tutorial.targetCardId;
        if (targetCardId != null) {
          if (card.id === targetCardId) {
            classes.push('is-tut-target');
            hintLabel = '點我!';
          } else {
            classes.push('is-tut-dim');
          }
        }
      } else {
        if (state.selectedCardId === card.id) classes.push('selected');
        if (state.lastDrawnCardId === card.id) classes.push('is-drawn');
        if (!canDiscard) classes.push('is-locked');
        if (card.id === recommendedId) {
          classes.push('is-hint-orphan');
          hintLabel = '建議';
        }
      }

      const el = createCardEl(card, {
        extraClass: classes.join(' '),
        hintLabel,
        title: !canDiscard ? `${C.getCardFullName(card)}（帥／將不可打出）` : `${C.getCardFullName(card)}（點擊選取，再點一次打出）`,
      });

      el.addEventListener('click', () => handlers.onCardClick(card));
      return el;
    };

    if (state.sortMode === 'group') {
      const analysis = R.analyzeHand(player.hand, player.exposed, state.targetHu);
      // Sort groups cleanly: complete melds -> K -> pairs -> orphans
      const order = { ankai: 0, p4: 1, p3: 2, anke: 3, kae: 4, rhc: 5, k_pair: 6, k_solo: 7, pair: 8, orphan: 9 };
      const sortedGroups = analysis.cardGroups.slice().sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9));

      for (const g of sortedGroups) {
        const cluster = document.createElement('div');
        let gCls = 'grp-orphan';
        if (['ankai', 'p4', 'p3', 'anke', 'kae', 'rhc'].includes(g.type)) gCls = 'grp-complete';
        else if (g.type === 'k_pair' || g.type === 'k_solo') gCls = 'grp-k';
        else if (g.type === 'pair') gCls = 'grp-pair';

        cluster.className = `hand-group-cluster ${gCls}`;
        const label = document.createElement('span');
        label.className = 'group-label';
        label.textContent = getShortMeldLabel(g);
        cluster.appendChild(label);

        const gCards = C.sortCards(g.cards);
        for (const card of gCards) {
          cluster.appendChild(makeInteractiveCard(card));
        }
        rack.appendChild(cluster);
      }
    } else {
      const sorted = C.sortCards(player.hand);
      for (const card of sorted) {
        rack.appendChild(makeInteractiveCard(card));
      }
    }

    // Update toolbar active states
    $('btnSortColor').classList.toggle('active', state.sortMode === 'color');
    $('btnSortGroup').classList.toggle('active', state.sortMode === 'group');
    $('btnToggleHint').classList.toggle('active', state.showHints);
    $('btnToggleHint').textContent = state.showHints ? '提示：開' : '提示：關';

    const canPressDiscard = isMyTurnDiscard && state.selectedCardId != null;
    $('btnDiscardSelected').disabled = !canPressDiscard;
  }

  function setStatus(text, tone) {
    $('statusText').textContent = text;
    const dot = $('statusDot');
    dot.className = 'status-dot';
    if (tone === 'alert') dot.classList.add('dot-alert');
    if (tone === 'win') dot.classList.add('dot-win');
  }

  const bubbleTimers = {};
  function showBubble(playerIndex, text, durationMs) {
    const el = $(`bubble-${playerIndex}`);
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    // Re-trigger pop animation
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    if (bubbleTimers[playerIndex]) clearTimeout(bubbleTimers[playerIndex]);
    bubbleTimers[playerIndex] = setTimeout(() => {
      el.hidden = true;
    }, durationMs || 1600);
  }

  function renderActionBar(actions, handlers) {
    const bar = $('actionBar');
    const chiPicker = $('chiPicker');
    chiPicker.hidden = true;

    if (!actions) {
      bar.hidden = true;
      return;
    }

    const hasAny = actions.canWin || (actions.kaiOptions && actions.kaiOptions.length > 0) || !!actions.pongOption || (actions.chiOptions && actions.chiOptions.length > 0);
    if (!hasAny) {
      bar.hidden = true;
      return;
    }

    bar.hidden = false;
    const btnWin = $('btnActWin');
    const btnKai = $('btnActKai');
    const btnPong = $('btnActPong');
    const btnChi = $('btnActChi');
    const btnPass = $('btnActPass');

    btnWin.hidden = !actions.canWin;
    btnKai.hidden = !(actions.kaiOptions && actions.kaiOptions.length > 0);
    btnPong.hidden = !actions.pongOption;
    btnChi.hidden = !(actions.chiOptions && actions.chiOptions.length > 0);
    btnPass.hidden = !actions.showPass;

    btnWin.classList.remove('is-tut-target', 'is-tut-dim');
    btnKai.classList.remove('is-tut-target', 'is-tut-dim');
    btnPong.classList.remove('is-tut-target', 'is-tut-dim');
    btnChi.classList.remove('is-tut-target', 'is-tut-dim');
    btnPass.classList.remove('is-tut-target', 'is-tut-dim');

    if (actions.tutHighlight === 'chi') {
      btnChi.classList.add('is-tut-target');
      btnWin.classList.add('is-tut-dim');
      btnKai.classList.add('is-tut-dim');
      btnPong.classList.add('is-tut-dim');
      btnPass.classList.add('is-tut-dim');
    } else if (actions.tutHighlight === 'win') {
      btnWin.classList.add('is-tut-target');
      btnKai.classList.add('is-tut-dim');
      btnPong.classList.add('is-tut-dim');
      btnChi.classList.add('is-tut-dim');
      btnPass.classList.add('is-tut-dim');
    }

    if (actions.canWin) {
      btnWin.textContent = actions.isSelfDraw ? '自摸胡牌！' : '胡牌！';
      btnWin.onclick = () => handlers.onWin();
    }
    if (actions.kaiOptions && actions.kaiOptions.length > 0) {
      btnKai.textContent = actions.kaiOptions[0].subtype === 'concealed' ? '暗開' : '開';
      btnKai.onclick = () => handlers.onKai(actions.kaiOptions[0]);
    }
    if (actions.pongOption) {
      btnPong.onclick = () => handlers.onPong(actions.pongOption);
    }
    if (actions.chiOptions && actions.chiOptions.length > 0) {
      btnChi.onclick = () => {
        if (actions.chiOptions.length === 1) {
          handlers.onChi(actions.chiOptions[0]);
        } else {
          openChiPicker(actions.chiOptions, handlers.onChi);
        }
      };
    }
    btnPass.onclick = () => {
      chiPicker.hidden = true;
      handlers.onPass();
    };
  }

  function openChiPicker(options, onChoose) {
    const picker = $('chiPicker');
    const optsEl = $('chiPickerOptions');
    optsEl.innerHTML = '';
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chi-opt-btn';

      const cardsDiv = document.createElement('div');
      cardsDiv.className = 'chi-opt-cards';
      const allCards = [...opt.handCards, opt.incomingCard];
      for (const c of allCards) {
        cardsDiv.appendChild(createCardEl(c, { extraClass: 'mini', hideCrown: true }));
      }
      const lbl = document.createElement('span');
      lbl.textContent = `${opt.label} (+${opt.hu}胡)`;
      btn.append(cardsDiv, lbl);
      btn.onclick = () => {
        picker.hidden = true;
        onChoose(opt);
      };
      optsEl.appendChild(btn);
    }
    picker.hidden = false;
  }

  // ================= VISUAL RULES GUIDE =================
  function renderRulesTab(tabName) {
    const body = $('rulesBody');
    body.innerHTML = '';

    document.querySelectorAll('.rules-tabs .tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    if (tabName === 'intro') {
      const tldr = document.createElement('div');
      tldr.className = 'tldr-box';
      tldr.innerHTML =
        '<div class="tldr-title">⚡ 3 秒秒懂版（只要記這 3 件事！）</div>' +
        '1. <strong>丟掉紅色「孤張」</strong>（打開「依組牌」就會自動幫你框好！）<br/>' +
        '2. 看到別人丟出你要的牌，按亮起的 <strong>「吃 / 碰 / 開」</strong> 湊組合。<br/>' +
        '3. 紅色孤張清光、胡數 ≥ <strong>10 胡</strong>（新手局 6 胡）就按 <strong>「胡牌！」</strong> 贏了！';
      body.appendChild(tldr);

      const p = document.createElement('p');
      p.innerHTML = '四色牌整副共 <strong>112 張</strong>，由<strong>紅、黃、綠、白</strong> 4 種底色，搭配 <strong>7 種象棋字樣</strong>，每種各 4 張組成（4 × 7 × 4 ＝ 112 張）。紅牌寫的是「帥仕相俥傌炮兵」，黃綠白寫的是「將士象車馬包卒」，兩者意義完全相同！';
      body.appendChild(p);

      const grid = document.createElement('div');
      grid.className = 'rules-intro-grid';
      const titles = { red: '紅牌（28張）', yellow: '黃牌（28張）', green: '綠牌（28張）', white: '白牌（28張）' };

      for (const color of C.COLORS) {
        const box = document.createElement('div');
        box.className = 'color-showcase';
        const h4 = document.createElement('h4');
        h4.textContent = titles[color];
        const wrap = document.createElement('div');
        wrap.className = 'showcase-cards';
        for (const rank of C.RANKS) {
          wrap.appendChild(createCardEl(C.makeSampleCard(color, rank, 2000), { extraClass: 'mini', hideCrown: rank !== 'K' }));
        }
        box.append(h4, wrap);
        grid.appendChild(box);
      }
      body.appendChild(grid);

      const note = document.createElement('p');
      note.style.marginTop = '12px';
      note.innerHTML = '💡 <strong>小提醒</strong>：右上角有金色「<strong>王</strong>」圓點的 <strong>帥／將</strong> 是整副牌的靈魂，<strong>不可隨意打出</strong>，留在手中每張都算 <strong>1 胡</strong>！';
      body.appendChild(note);
    } else if (tabName === 'melds') {
      const intro = document.createElement('p');
      intro.innerHTML = '把所有手牌都組成以下合法牌組（<strong>沒有任何孤張</strong>），且明牌＋手牌總胡數達到 <strong>10 胡</strong>（新手模式為 6 胡）即可胡牌！';
      body.appendChild(intro);

      const table = document.createElement('div');
      table.className = 'meld-table';

      const rows = [
        { title: '車馬包（同色）', hu: '1 胡', desc: '同色 俥傌炮 / 車馬包 3 張，可吃或手牌暗組', cards: [['red', 'R'], ['red', 'H'], ['red', 'C']] },
        { title: '將士象（同色）', hu: '2 胡', desc: '同色 帥仕相 / 將士象 3 張，可吃或手牌暗組', cards: [['yellow', 'K'], ['yellow', 'A'], ['yellow', 'E']] },
        { title: '三色兵卒', hu: '3 胡', desc: '3 張不同顏色的兵／卒，超好用！', cards: [['red', 'P'], ['yellow', 'P'], ['green', 'P']] },
        { title: '四色兵卒', hu: '5 胡', desc: '紅黃綠白 4 色兵卒全齊，大補胡數！', cards: [['red', 'P'], ['yellow', 'P'], ['green', 'P'], ['white', 'P']] },
        { title: '碰（明刻）', hu: '1 胡', desc: '手牌 2 張＋別人出第 3 張相同牌', cards: [['green', 'H'], ['green', 'H'], ['green', 'H']] },
        { title: '暗刻', hu: '3 胡', desc: '手牌自己湊到 3 張完全相同的牌', cards: [['white', 'E'], ['white', 'E'], ['white', 'E']] },
        { title: '開（明槓）', hu: '6 胡', desc: '4 張相同（手握3張吃第4張，或碰後加開），並補摸 1 張！', cards: [['red', 'R'], ['red', 'R'], ['red', 'R'], ['red', 'R']] },
        { title: '暗開（暗槓）', hu: '8 胡', desc: '自己湊滿 4 張相同牌直接暗開，補摸 1 張！', cards: [['yellow', 'C'], ['yellow', 'C'], ['yellow', 'C'], ['yellow', 'C']] },
        { title: '單張帥／將', hu: '1 胡', desc: '帥／將就算落單也合法，每張算 1 胡！', cards: [['red', 'K']] },
        { title: '對子（眼）', hu: '0 胡', desc: '2 張同色同字為合法對子（將對計 2 胡）', cards: [['green', 'A'], ['green', 'A']] },
      ];

      for (const r of rows) {
        const row = document.createElement('div');
        row.className = 'meld-card-row';
        const ex = document.createElement('div');
        ex.className = 'meld-card-examples';
        for (const [col, rk] of r.cards) {
          ex.appendChild(createCardEl(C.makeSampleCard(col, rk, 3000), { extraClass: 'mini', hideCrown: true }));
        }
        const info = document.createElement('div');
        info.className = 'meld-card-info';
        info.innerHTML = `<strong>${r.title}<span class="hu-pill">${r.hu}</span></strong><span>${r.desc}</span>`;
        row.append(ex, info);
        table.appendChild(row);
      }
      body.appendChild(table);
    } else if (tabName === 'flow') {
      const steps = [
        { n: 1, title: '開局發牌', text: '4 人遊玩。莊家拿 <strong>21 張</strong>先出一張牌；其餘閒家各拿 <strong>20 張</strong>。剩餘 31 張放在中央當牌山。' },
        { n: 2, title: '吃、碰、開、胡', text: '任何人打出的牌：<strong>任何玩家</strong>都能「胡」、「開」、「碰」；<strong>下家</strong>還能「吃」（組成將士象、車馬包或三／四色兵卒）。' },
        { n: 3, title: '摸牌與出牌', text: '輪到你時自動從牌山摸 1 張。若滿足自摸或開牌條件，按鈕會發光出現；否則從手牌點選 <strong>1 張孤張打出</strong>（點兩下或點選後按「打出」）。' },
        { n: 4, title: '胡牌與「中花」彩蛋', text: '湊滿目標胡數且沒有孤張即胡牌！贏家會再翻開牌山頂牌，若手中含有同色同字的牌就是 <strong>「中花」再加 2 胡</strong>！' },
      ];
      const wrap = document.createElement('div');
      wrap.className = 'flow-steps';
      for (const s of steps) {
        const div = document.createElement('div');
        div.className = 'flow-step';
        div.innerHTML = `<div class="step-num">${s.n}</div><div><strong>${s.title}</strong><br/><span>${s.text}</span></div>`;
        wrap.appendChild(div);
      }
      body.appendChild(wrap);
    } else if (tabName === 'tips') {
      const tips = [
        { n: '★', title: '善用「依組牌」按鈕', text: '按一下工具列的「<strong>依組牌</strong>」，系統會自動把你的手牌分成「完整牌組 / 將帥 / 對子 / 孤張」，一眼看清還缺什麼！' },
        { n: '★', title: '打開「提示」功能', text: '開啟提示後，系統會用金色虛線標出「<strong>建議</strong>」打出的孤張；只要進入聽牌狀態，牌桌上方會立刻顯示你在胡哪幾張牌！' },
        { n: '★', title: '優先收集「兵卒」與「將士象」', text: '三色兵（3胡）、四色兵（5胡）和將士象（2胡）是衝高胡數最快的組合，看到不同顏色的兵卒盡量先留著。' },
        { n: '★', title: '新手可以先試「六胡局」', text: '第一次玩可以從首頁或設定切換成 <strong>新手六胡局（6胡胡牌）</strong>，節奏更輕快、更容易體驗胡牌成就感！' },
      ];
      const wrap = document.createElement('div');
      wrap.className = 'flow-steps';
      for (const s of tips) {
        const div = document.createElement('div');
        div.className = 'flow-step';
        div.innerHTML = `<div class="step-num">${s.n}</div><div><strong>${s.title}</strong><br/><span>${s.text}</span></div>`;
        wrap.appendChild(div);
      }
      body.appendChild(wrap);
    }
  }

  // ================= CONFETTI CELEBRATION =================
  let confettiRaf = null;
  function launchConfetti() {
    const canvas = $('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const palette = ['#ff4d5e', '#ffd43b', '#26c47f', '#4dabf7', '#ff922b', '#fff5d6'];
    const particles = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      w: 6 + Math.random() * 7,
      h: 8 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 2.5 + Math.random() * 3.8,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.18,
      color: palette[Math.floor(Math.random() * palette.length)],
    }));

    const start = performance.now();
    if (confettiRaf) cancelAnimationFrame(confettiRaf);

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const alpha = elapsed > 3600 ? Math.max(0, 1 - (elapsed - 3600) / 1000) : 1;
      ctx.globalAlpha = alpha;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (elapsed < 4600) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    confettiRaf = requestAnimationFrame(frame);
  }

  function stopConfetti() {
    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    const canvas = $('confettiCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function showResultModal(result, state) {
    const overlay = $('resultOverlay');
    const banner = $('resultBanner');
    const title = $('resultTitle');
    const subtitle = $('resultSubtitle');
    const flowerBox = $('flowerBox');
    const breakdown = $('resultBreakdown');
    const scores = $('resultScores');

    breakdown.innerHTML = '';
    scores.innerHTML = '';
    flowerBox.hidden = true;

    if (result.type === 'draw') {
      stopConfetti();
      banner.textContent = '流局';
      banner.classList.add('is-draw');
      title.textContent = '牌山已空，本局和局！';
      subtitle.textContent = '雙方勢均力敵，再來一局試試手氣吧！';
    } else {
      const winner = state.players[result.winnerIndex];
      banner.classList.remove('is-draw');
      banner.textContent = result.winMethod === 'self' ? '自摸胡牌！' : '胡牌！';
      title.textContent = result.winnerIndex === 0 ? '🎉 恭喜你胡牌了！' : `${winner.name} 胡牌了！`;

      const fromText =
        result.winMethod === 'self'
          ? `自摸 ${C.getCardFullName(result.winningCard)}`
          : `胡 ${state.players[result.fromIndex].name} 打出的 ${C.getCardFullName(result.winningCard)}`;
      subtitle.textContent = `${fromText} · 總計 ${result.finalHu} 胡`;

      if (result.flowerCard) {
        flowerBox.hidden = false;
        flowerBox.innerHTML = '';
        const txt = document.createElement('span');
        txt.innerHTML = result.flowerMatched
          ? `🌸 中花！翻出 <strong>${C.getCardFullName(result.flowerCard)}</strong>，額外 <strong>+2 胡</strong>！`
          : `翻花牌：${C.getCardFullName(result.flowerCard)}（未中花）`;
        flowerBox.append(createCardEl(result.flowerCard, { extraClass: 'mini', hideCrown: true }), txt);
      }

      // Exposed melds + concealed groups breakdown
      const allGroups = [
        ...winner.exposed.map((m) => ({ ...m, tag: `${getShortMeldLabel(m)} (明)` })),
        ...result.analysis.cardGroups.map((g) => ({ ...g, tag: getShortMeldLabel(g) })),
      ];
      for (const g of allGroups) {
        const box = document.createElement('div');
        box.className = 'res-group';
        const cardsRow = document.createElement('div');
        cardsRow.className = 'res-group-cards';
        for (const c of g.cards) {
          cardsRow.appendChild(createCardEl(c, { extraClass: 'mini', hideCrown: true }));
        }
        const tag = document.createElement('span');
        tag.className = 'res-group-tag';
        tag.textContent = g.tag;
        box.append(cardsRow, tag);
        breakdown.appendChild(box);
      }

      if (result.winnerIndex === 0) launchConfetti();
      else stopConfetti();
    }

    // Scoreboard chips
    for (let i = 0; i < 4; i++) {
      const p = state.players[i];
      const delta = result.scoreDeltas ? result.scoreDeltas[i] : 0;
      const chip = document.createElement('div');
      chip.className = `score-chip${result.winnerIndex === i ? ' is-winner' : ''}`;
      const sign = delta > 0 ? `+${delta}` : `${delta}`;
      chip.innerHTML = `<span>${p.name}</span><strong>${p.score} 分 (${sign})</strong>`;
      scores.appendChild(chip);
    }

    overlay.hidden = false;
  }

  function renderTutorialCoach(stepInfo, onNext) {
    const coach = $('tutorialCoach');
    if (!stepInfo) {
      coach.hidden = true;
      return;
    }
    coach.hidden = false;
    $('coachBadge').textContent = stepInfo.badge;
    $('coachTitle').textContent = stepInfo.title;
    $('coachText').innerHTML = stepInfo.text;
    const actionsEl = $('coachActions');
    const nextBtn = $('btnCoachNext');
    if (stepInfo.cta) {
      actionsEl.hidden = false;
      nextBtn.textContent = stepInfo.cta;
      nextBtn.onclick = onNext;
    } else {
      actionsEl.hidden = true;
    }
  }

  SiSePai.UI = {
    createCardEl,
    renderWelcomeFan,
    renderAllSeats,
    renderDiscardRiver,
    renderWaitingStrip,
    renderPlayerHand,
    setStatus,
    showBubble,
    renderActionBar,
    renderTutorialCoach,
    renderRulesTab,
    showResultModal,
    stopConfetti,
  };
})(typeof window !== 'undefined' ? window : globalThis);
