/**
 * Smart campus canteen meal combination engine.
 * Pure functions — no DOM dependencies, easy to test and reuse.
 */
(function (global) {
  'use strict';

  const { config, data } = global.CanteenPlanner;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function validateInput(prefs) {
    const errors = [];
    const budget = Number(prefs.budget);

    if (!Number.isFinite(budget) || String(prefs.budget).trim() === '') {
      errors.push('Please enter a valid numeric daily budget.');
    } else if (budget < config.minBudget) {
      errors.push(`Minimum daily budget is ${config.currency}${config.minBudget}.`);
    } else if (budget > config.maxBudget) {
      errors.push(`Maximum supported daily budget is ${config.currency}${config.maxBudget}.`);
    }

    if (!Array.isArray(prefs.slots) || prefs.slots.length === 0) {
      errors.push('Select at least one meal slot (Breakfast, Lunch, Snack, or Dinner).');
    }

    return {
      valid: errors.length === 0,
      errors,
      budget: Math.round(budget)
    };
  }

  function matchesDiet(item, diet) {
    const tags = item.diet || [];
    switch (diet) {
      case 'all':
      case 'non-veg':
        return true;
      case 'egg':
        return tags.includes('veg') || tags.includes('egg');
      case 'veg':
        return tags.includes('veg');
      case 'vegan':
        return tags.includes('vegan');
      case 'jain':
        return tags.includes('jain');
      case 'gluten-free':
        return tags.includes('gluten-free');
      default:
        return true;
    }
  }

  function filterMenu(menu, prefs) {
    const excludedAllergens = new Set(prefs.excludeAllergens || []);
    const maxSpice = prefs.maxSpice !== undefined ? Number(prefs.maxSpice) : 3;

    return menu.filter((item) => {
      if (!matchesDiet(item, prefs.diet || 'all')) return false;
      if (item.spice > maxSpice) return false;
      if ((item.allergens || []).some((a) => excludedAllergens.has(a))) return false;
      return true;
    });
  }

  function computeTotals(comboMap) {
    const items = Object.values(comboMap).filter(Boolean);
    const totals = items.reduce(
      (acc, item) => {
        acc.cost += item.price;
        acc.calories += item.calories;
        acc.protein += item.protein;
        acc.carbs += item.carbs;
        acc.fat += item.fat;
        acc.fiber += item.fiber || 0;
        (item.foodGroups || []).forEach((g) => acc.groups.add(g));
        return acc;
      },
      { cost: 0, calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, groups: new Set() }
    );

    return {
      cost: Math.round(totals.cost * 10) / 10,
      calories: Math.round(totals.calories),
      protein: Math.round(totals.protein * 10) / 10,
      carbs: Math.round(totals.carbs * 10) / 10,
      fat: Math.round(totals.fat * 10) / 10,
      fiber: Math.round(totals.fiber * 10) / 10,
      foodGroups: Array.from(totals.groups)
    };
  }

  function getSlotTargets(slots) {
    const totalTargetCals = slots.reduce((sum, s) => sum + (data.SLOT_META[s]?.targetCals || 400), 0);
    const ratio = Math.min(1.05, totalTargetCals / config.dailyTargets.calories);
    return {
      calories: Math.round(totalTargetCals),
      protein: Math.max(15, Math.round(config.dailyTargets.protein * ratio)),
      fiber: Math.max(8, Math.round(config.dailyTargets.fiber * ratio))
    };
  }

  function computeBalanceScore(comboMap, budget, slots, goal) {
    const totals = computeTotals(comboMap);
    const targets = getSlotTargets(slots);
    const targetCals = goal === 'light' ? Math.round(targets.calories * 0.82) : targets.calories;

    // 1. Protein adequacy (0–32)
    const proteinRatio = totals.protein / Math.max(1, targets.protein);
    const proteinScore = Math.min(32, Math.round(proteinRatio * 28) + (proteinRatio >= 1 ? 4 : 0));

    // 2. Calorie alignment (0–24)
    const calDiffRatio = Math.abs(totals.calories - targetCals) / Math.max(1, targetCals);
    const calScore = Math.max(0, Math.round(24 * (1 - calDiffRatio * 1.45)));

    // 3. Food group diversity (0–22) — ideal: grain, protein, veg, dairy/fruit
    const coreGroups = totals.foodGroups.filter((g) => g !== 'beverage');
    const diversityScore = Math.min(22, coreGroups.length * 4.5 + (totals.fiber >= targets.fiber * 0.7 ? 4 : 1));

    // 4. Budget efficiency (0–14) — rewards staying within budget nicely without wasting
    const spendRatio = totals.cost / Math.max(1, budget);
    let budgetScore = 0;
    if (totals.cost <= budget) {
      if (goal === 'savings') {
        budgetScore = Math.min(14, Math.round((1 - spendRatio * 0.65) * 18));
      } else {
        budgetScore = spendRatio >= 0.78 ? 14 : Math.round(10 + spendRatio * 5);
      }
    }

    // 5. Variety bonus (0–8) — distinct dish IDs across slots
    const chosenIds = Object.values(comboMap).filter(Boolean).map((i) => i.id);
    const uniqueCount = new Set(chosenIds).size;
    const varietyScore = chosenIds.length > 0 ? Math.round((uniqueCount / chosenIds.length) * 8) : 0;

    const total = Math.max(0, Math.min(100, Math.round(proteinScore + calScore + diversityScore + budgetScore + varietyScore)));

    let grade = 'Good';
    if (total >= 86) grade = 'Excellent';
    else if (total >= 74) grade = 'Well Balanced';
    else if (total >= 60) grade = 'Solid Pick';
    else grade = 'Budget Stretch';

    return {
      score: total,
      grade,
      targets,
      breakdown: {
        protein: proteinScore,
        calories: calScore,
        diversity: Math.round(diversityScore),
        budget: budgetScore,
        variety: varietyScore
      }
    };
  }

  function scoreComboObjective(comboMap, budget, slots, goal, dietPref, rng) {
    const balance = computeBalanceScore(comboMap, budget, slots, goal);
    const totals = computeTotals(comboMap);
    const chosenIds = Object.values(comboMap).filter(Boolean).map((i) => i.id);
    const duplicatePenalty = (chosenIds.length - new Set(chosenIds).size) * 18;

    let objective = balance.score - duplicatePenalty;

    if (goal === 'protein') {
      objective = balance.score * 0.55 + totals.protein * 1.15 - duplicatePenalty;
    } else if (goal === 'light') {
      const underBonus = totals.calories <= balance.targets.calories * 0.88 ? 14 : -((totals.calories - balance.targets.calories * 0.88) / 25);
      objective = balance.score * 0.6 + underBonus + totals.fiber * 0.8 - duplicatePenalty;
    } else if (goal === 'savings') {
      const savings = Math.max(0, budget - totals.cost);
      const calFloorRatio = totals.calories / Math.max(1, balance.targets.calories);
      const starvePenalty = calFloorRatio < 0.62 ? (0.62 - calFloorRatio) * 120 : 0;
      const proteinFloorPenalty = totals.protein < balance.targets.protein * 0.55 ? 25 : 0;
      objective = balance.score * 0.85 + Math.min(35, savings) * 0.7 - starvePenalty - proteinFloorPenalty - duplicatePenalty;
    }

    // Mild nudge so non-veg users see non-veg picks when affordable
    if (dietPref === 'non-veg') {
      const hasNonVeg = Object.values(comboMap).some((i) => i && i.diet.includes('non-veg'));
      if (hasNonVeg) objective += 5;
    }

    // Subtle preference for popular campus staples
    const popCount = Object.values(comboMap).filter((i) => i && i.popular).length;
    objective += popCount * 0.8;

    // Gentle jitter when shuffling
    if (rng) objective += (rng() - 0.5) * 4.5;

    return objective;
  }

  function comboSignature(comboMap, slots) {
    return slots.map((s) => (comboMap[s] ? comboMap[s].id : 'none')).join('|');
  }

  function pickCandidatesForSlot(pool, slot, lockedItem) {
    if (lockedItem) return [lockedItem];
    const primary = pool.filter((item) => item.slots.includes(slot));
    return primary;
  }

  /**
   * Generates up to 3 distinct meal plan recommendations.
   */
  function generatePlans(menu, prefs) {
    const validation = validateInput(prefs);
    if (!validation.valid) {
      return { ok: false, errors: validation.errors, plans: [] };
    }

    const budget = validation.budget;
    const slots = prefs.slots;
    const locked = prefs.locked || {};
    const goal = prefs.goal || 'balanced';
    const seed = prefs.seed || 1;
    const filtered = filterMenu(menu, prefs);

    // Check slot availability and calculate minimum feasible cost
    const slotPools = {};
    let minCost = 0;
    const missingSlots = [];

    for (const slot of slots) {
      const lockedItem = locked[slot] || null;
      const candidates = pickCandidatesForSlot(filtered, slot, lockedItem);
      if (candidates.length === 0) {
        missingSlots.push(data.SLOT_META[slot]?.label || slot);
      } else {
        // Sort by price ascending for feasibility check
        candidates.sort((a, b) => a.price - b.price || b.protein - a.protein);
        slotPools[slot] = candidates;
        minCost += candidates[0].price;
      }
    }

    if (missingSlots.length > 0) {
      return {
        ok: false,
        errors: [
          `No matching dishes found for ${missingSlots.join(', ')} with your current diet, spice, or allergen filters. Try loosening one filter or adding a custom canteen item in the Menu tab.`
        ],
        plans: [],
        availableCount: filtered.length
      };
    }

    if (minCost > budget) {
      const diff = Math.ceil(minCost - budget);
      return {
        ok: false,
        errors: [
          `Budget is ${config.currency}${diff} short for ${slots.length} meal${slots.length > 1 ? 's' : ''} with current filters/locks. Minimum needed is ${config.currency}${Math.ceil(minCost)}.`
        ],
        suggestion: {
          minBudget: Math.ceil(minCost),
          shortBy: diff
        },
        plans: [],
        availableCount: filtered.length
      };
    }

    // Build suffix min cost array for pruning
    const suffixMin = new Array(slots.length + 1).fill(0);
    for (let i = slots.length - 1; i >= 0; i--) {
      suffixMin[i] = suffixMin[i + 1] + slotPools[slots[i]][0].price;
    }

    // Cap per-slot candidates intelligently to keep search instant (<5ms)
    const prunedPools = {};
    slots.forEach((slot, idx) => {
      const list = slotPools[slot];
      const maxForSlot = budget - (minCost - list[0].price);
      const affordable = list.filter((i) => i.price <= maxForSlot);
      if (affordable.length <= 14) {
        prunedPools[slot] = affordable;
      } else {
        // Keep cheapest, highest protein, highest value, and randomized picks
        const rngLocal = mulberry32(seed * 97 + idx * 31);
        const byPrice = affordable.slice(0, 4);
        const byProtein = [...affordable].sort((a, b) => b.protein - a.protein).slice(0, 4);
        const byValue = [...affordable].sort((a, b) => (b.protein / Math.max(1, b.price)) - (a.protein / Math.max(1, a.price))).slice(0, 4);
        const shuffled = [...affordable].sort(() => rngLocal() - 0.5).slice(0, 4);
        const seen = new Set();
        const merged = [];
        [...byPrice, ...byProtein, ...byValue, ...shuffled].forEach((item) => {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        });
        prunedPools[slot] = merged.sort((a, b) => a.price - b.price);
      }
    });

    // Generate ranked combinations using beam search + full pruning so we
    // never get trapped in the cheapest prefix of the search tree.
    const rng = mulberry32(seed * 7919);
    let beam = [{}];
    const BEAM_WIDTH = 160;

    for (let idx = 0; idx < slots.length; idx++) {
      const slot = slots[idx];
      const candidates = prunedPools[slot];
      const remainAfter = suffixMin[idx + 1];
      const next = [];

      for (let b = 0; b < beam.length; b++) {
        const partial = beam[b];
        const spent = Object.values(partial).reduce((s, it) => s + (it ? it.price : 0), 0);
        const usedIds = new Set(Object.values(partial).filter(Boolean).map((it) => it.id));

        for (let c = 0; c < candidates.length; c++) {
          const item = candidates[c];
          if (spent + item.price + remainAfter > budget) break;
          const combo = { ...partial, [slot]: item };
          const dupPen = usedIds.has(item.id) ? 14 : 0;
          const partialProtein = Object.values(combo).reduce((s, it) => s + it.protein, 0);
          const partialGroups = new Set();
          Object.values(combo).forEach((it) => (it.foodGroups || []).forEach((g) => partialGroups.add(g)));
          const roughScore = partialProtein * 1.3 + partialGroups.size * 5 - dupPen + (rng() - 0.5) * 3;
          next.push({ combo, roughScore });
        }
      }

      if (next.length === 0) break;

      if (idx < slots.length - 1 && next.length > BEAM_WIDTH) {
        // Keep top balanced partials + a slice of cheaper partials for savings combos
        const byScore = [...next].sort((a, b) => b.roughScore - a.roughScore);
        const byCheap = [...next].sort((a, b) => {
          const ca = Object.values(a.combo).reduce((s, it) => s + it.price, 0);
          const cb = Object.values(b.combo).reduce((s, it) => s + it.price, 0);
          return ca - cb || b.roughScore - a.roughScore;
        });
        const merged = [];
        const seen = new Set();
        const partialSlots = slots.slice(0, idx + 1);
        const addItem = (entry) => {
          const sig = comboSignature(entry.combo, partialSlots);
          if (!seen.has(sig)) {
            seen.add(sig);
            merged.push(entry.combo);
          }
        };
        byScore.slice(0, 120).forEach(addItem);
        byCheap.slice(0, 60).forEach(addItem);
        beam = merged;
      } else {
        beam = next.map((e) => e.combo);
      }
    }

    const allCombos = beam.filter((c) => slots.every((s) => Boolean(c[s])));

    if (allCombos.length === 0) {
      return {
        ok: false,
        errors: ['Could not assemble a combination within the budget. Try adjusting filters.'],
        plans: []
      };
    }

    const usedSignatures = new Set();
    const results = [];

    function pickBest(label, tag, lensGoal, useRng) {
      let bestCombo = null;
      let bestObj = -Infinity;

      for (let i = 0; i < allCombos.length; i++) {
        const combo = allCombos[i];
        const sig = comboSignature(combo, slots);
        if (usedSignatures.has(sig)) continue;

        // Encourage real variety across the 3 cards (at least 1 different dish)
        const obj = scoreComboObjective(combo, budget, slots, lensGoal, prefs.diet, useRng ? rng : null);
        if (obj > bestObj) {
          bestObj = obj;
          bestCombo = combo;
        }
      }

      if (!bestCombo) return;
      usedSignatures.add(comboSignature(bestCombo, slots));
      const totals = computeTotals(bestCombo);
      const balance = computeBalanceScore(bestCombo, budget, slots, lensGoal);
      results.push({
        id: `plan-${seed}-${results.length}`,
        label,
        tag,
        goal: lensGoal,
        items: bestCombo,
        totals,
        remaining: Math.round((budget - totals.cost) * 10) / 10,
        balance,
        insights: buildInsights(bestCombo, totals, budget, balance)
      });
    }

    const goalLabels = {
      balanced: ['Best Balanced Match', 'Top Pick'],
      protein: ['Highest Protein Match', 'High Protein'],
      light: ['Light & Fiber Match', 'Lighter Choice'],
      savings: ['Smartest Saver Match', 'Max Savings']
    };

    const [primaryLabel, primaryTag] = goalLabels[goal] || goalLabels.balanced;
    pickBest(primaryLabel, primaryTag, goal, seed > 1);

    if (goal !== 'savings') {
      pickBest('Pocket-Saver Combo', 'Best Value', 'savings', seed > 1);
    } else {
      pickBest('Most Balanced Upgrade', 'Balanced', 'balanced', seed > 1);
    }

    if (goal !== 'protein') {
      pickBest('Protein-Boosted Combo', 'Extra Protein', 'protein', seed > 1);
    } else {
      pickBest('Balanced Daily Combo', 'Well Rounded', 'balanced', seed > 1);
    }

    return {
      ok: true,
      errors: [],
      plans: results,
      meta: {
        availableCount: filtered.length,
        combosEvaluated: allCombos.length,
        minPossibleCost: Math.ceil(minCost)
      }
    };
  }

  function buildInsights(comboMap, totals, budget, balance) {
    const tips = [];
    const remaining = Math.round(budget - totals.cost);

    if (totals.protein >= balance.targets.protein) {
      tips.push(`Hits ${Math.round((totals.protein / balance.targets.protein) * 100)}% of your daily protein target.`);
    } else {
      tips.push(`Add roasted chana, sattu, or boiled eggs if you have ${config.currency}15–25 extra for more protein.`);
    }

    if (remaining >= 10) {
      tips.push(`Saves ${config.currency}${remaining} today — enough for a masala chai, banana, or campus savings!`);
    } else if (remaining >= 0) {
      tips.push(`Tightly optimized with ${config.currency}${remaining} left over.`);
    }

    if (totals.foodGroups.includes('veg') && totals.foodGroups.includes('protein') && totals.foodGroups.includes('grain')) {
      tips.push('Covers core carbs, plant/animal protein, and vegetables.');
    }

    return tips.slice(0, 2);
  }

  /**
   * Returns valid swap alternatives for a single slot within the remaining budget.
   */
  function getSwapOptions(menu, prefs, currentItems, targetSlot) {
    const filtered = filterMenu(menu, prefs);
    const budget = Number(prefs.budget);
    const otherCost = Object.entries(currentItems).reduce((sum, [slot, item]) => {
      if (slot === targetSlot || !item) return sum;
      return sum + item.price;
    }, 0);
    const maxAllowed = Math.max(0, budget - otherCost);

    return filtered
      .filter((item) => item.slots.includes(targetSlot))
      .map((item) => ({
        item,
        fitsBudget: item.price <= maxAllowed,
        priceDiff: item.price - (currentItems[targetSlot]?.price || 0)
      }))
      .sort((a, b) => {
        if (a.fitsBudget !== b.fitsBudget) return a.fitsBudget ? -1 : 1;
        return b.item.protein - a.item.protein || a.item.price - b.item.price;
      });
  }

  /**
   * Recommends affordable add-ons that fit inside the leftover budget.
   */
  function getLeftoverAddOns(menu, prefs, remaining, alreadySelectedIds) {
    if (remaining < 10) return [];
    const filtered = filterMenu(menu, prefs);
    const used = new Set(alreadySelectedIds || []);
    return filtered
      .filter((item) => item.price <= remaining && !used.has(item.id) && (item.slots.includes('snack') || item.price <= 20))
      .sort((a, b) => b.protein - a.protein || a.price - b.price)
      .slice(0, 3);
  }

  global.CanteenPlanner = global.CanteenPlanner || {};
  global.CanteenPlanner.planner = {
    validateInput,
    filterMenu,
    computeTotals,
    computeBalanceScore,
    generatePlans,
    getSwapOptions,
    getLeftoverAddOns
  };
})(window);
