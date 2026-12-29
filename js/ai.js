(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});
  const R = SiSePai.Rules;

  // Evaluate whether claiming an action improves the player's hand state.
  // Returns { action: 'win'|'kai'|'pong'|'chi'|'pass', option }
  function decideClaim(player, claimData, targetHu) {
    if (claimData.canWin) {
      return { action: 'win', option: null };
    }

    const baseAnalysis = R.analyzeHand(player.hand, player.exposed, targetHu);

    // Always claim 開 (quad) because it gives a huge +6 Hu and a replacement draw
    if (claimData.kaiOption) {
      return { action: 'kai', option: claimData.kaiOption };
    }

    // Evaluate 碰 vs passing
    if (claimData.pongOption) {
      const opt = claimData.pongOption;
      const usedIds = new Set(opt.handCards.map((c) => c.id));
      const newHand = player.hand.filter((c) => !usedIds.has(c.id));
      const newExposed = [
        ...player.exposed,
        { type: 'mingke', hu: opt.hu, cards: [...opt.handCards, opt.incomingCard] },
      ];
      const after = R.analyzeHand(newHand, newExposed, targetHu);
      // After pong we must discard 1 card, so compare estimated state cleanly
      if (after.orphans <= baseAnalysis.orphans + 1 || after.totalHu >= baseAnalysis.totalHu) {
        return { action: 'pong', option: opt };
      }
    }

    // Evaluate 吃 options: pick the one giving fewest orphans then highest Hu
    if (claimData.chiOptions && claimData.chiOptions.length > 0) {
      let bestOpt = null;
      let bestGain = -Infinity;

      for (const opt of claimData.chiOptions) {
        const usedIds = new Set(opt.handCards.map((c) => c.id));
        const newHand = player.hand.filter((c) => !usedIds.has(c.id));
        const newExposed = [
          ...player.exposed,
          { type: opt.type, hu: opt.hu, cards: [...opt.handCards, opt.incomingCard] },
        ];
        const after = R.analyzeHand(newHand, newExposed, targetHu);
        // Net benefit: orphan reduction weighs heavily, Hu gain breaks ties
        const gain = (baseAnalysis.orphans - after.orphans) * 20 + (after.totalHu - baseAnalysis.totalHu) * 5;
        if (gain > bestGain) {
          bestGain = gain;
          bestOpt = opt;
        }
      }

      if (bestOpt && bestGain >= 10) {
        return { action: 'chi', option: bestOpt };
      }
    }

    return { action: 'pass', option: null };
  }

  function decideSelfKai(player, kaiOptions, targetHu) {
    if (!kaiOptions || kaiOptions.length === 0) return null;
    // Concealed quad (8 Hu) and upgrade quad (6 Hu) are almost always worth taking
    // Pick the one with highest Hu value
    const sorted = kaiOptions.slice().sort((a, b) => b.hu - a.hu);
    return sorted[0];
  }

  function decideDiscard(player, targetHu) {
    const rec = R.getDiscardRecommendation(player.hand, player.exposed, targetHu);
    if (rec) return rec;
    // Fallback to any discardable card
    for (const c of player.hand) {
      if (R.isDiscardable(c, player.hand)) return c;
    }
    return player.hand[0];
  }

  SiSePai.AI = {
    decideClaim,
    decideSelfKai,
    decideDiscard,
  };
})(typeof window !== 'undefined' ? window : globalThis);
