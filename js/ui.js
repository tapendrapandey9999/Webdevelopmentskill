/**
 * XSS-safe DOM rendering helpers for CampusBite.
 */
(function (global) {
  'use strict';

  const { config, data } = global.CanteenPlanner;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    const num = Number(amount) || 0;
    return `${config.currency}${Number.isInteger(num) ? num : num.toFixed(1)}`;
  }

  function getDietMarkHtml(item) {
    const tags = item.diet || [];
    if (tags.includes('non-veg')) {
      return '<span class="diet-mark is-nonveg" title="Non-Vegetarian" aria-label="Non-Vegetarian"></span>';
    }
    if (tags.includes('egg')) {
      return '<span class="diet-mark is-egg" title="Contains Egg" aria-label="Contains Egg"></span>';
    }
    return '<span class="diet-mark" title="Vegetarian" aria-label="Vegetarian"></span>';
  }

  function getSpiceText(level) {
    if (level === 0) return 'No spice';
    if (level === 1) return 'Mild';
    if (level === 2) return 'Medium';
    return 'Spicy';
  }

  function renderScoreRing(score) {
    const r = 32;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - Math.max(0, Math.min(100, score)) / 100);
    return `
      <div class="score-ring" aria-label="Balance score ${score} out of 100">
        <svg viewBox="0 0 78 78">
          <circle class="score-ring-track" cx="39" cy="39" r="${r}"></circle>
          <circle class="score-ring-fill" cx="39" cy="39" r="${r}"
            stroke-dasharray="${circ.toFixed(2)}"
            stroke-dashoffset="${offset.toFixed(2)}"></circle>
        </svg>
        <div class="score-ring-text">
          <strong>${score}</strong>
          <span>Score</span>
        </div>
      </div>
    `;
  }

  function renderPlanSwitcher(plans, activeIndex) {
    return plans
      .map((plan, idx) => {
        const active = idx === activeIndex ? 'is-active' : '';
        return `
          <button type="button" class="switch-card ${active}" data-plan-index="${idx}" aria-pressed="${idx === activeIndex}">
            <span class="switch-tag">${escapeHtml(plan.tag)}</span>
            <div class="switch-card-cost">
              ${formatMoney(plan.totals.cost)}
              <span>${plan.balance.score}/100</span>
            </div>
            <div class="switch-card-meta">
              ${plan.totals.protein}g protein · ${plan.totals.calories} kcal · Save ${formatMoney(plan.remaining)}
            </div>
          </button>
        `;
      })
      .join('');
  }

  function renderActivePlan(plan, ctx) {
    const { budget, slots, locked, addOns, isSaved } = ctx;
    const targets = plan.balance.targets;

    const proteinPct = Math.min(100, Math.round((plan.totals.protein / Math.max(1, targets.protein)) * 100));
    const carbsPct = Math.min(100, Math.round((plan.totals.carbs / config.dailyTargets.carbs) * 100));
    const fatPct = Math.min(100, Math.round((plan.totals.fat / config.dailyTargets.fat) * 100));
    const fiberPct = Math.min(100, Math.round((plan.totals.fiber / Math.max(1, targets.fiber)) * 100));

    const mealRows = slots
      .map((slot) => {
        const item = plan.items[slot];
        if (!item) return '';
        const meta = data.SLOT_META[slot];
        const isPinned = Boolean(locked[slot]);
        return `
          <div class="meal-row">
            <div class="meal-slot-col">
              <strong>${escapeHtml(meta.label)}</strong>
              <span>${escapeHtml(meta.time)}</span>
            </div>
            <div class="meal-info">
              <div class="meal-info-title">
                ${getDietMarkHtml(item)}
                <h3>${escapeHtml(item.name)}</h3>
                ${item.isCustom ? '<span class="custom-tag">Custom</span>' : ''}
              </div>
              <p class="meal-note">${escapeHtml(item.note || '')}</p>
              <div class="meal-meta-row">
                <span class="pill-counter">${escapeHtml(item.counter || 'Main Canteen')}</span>
                <span>${item.calories} kcal</span>
                <span>${item.protein}g protein</span>
                <span>${item.carbs}g carbs</span>
                <span>${escapeHtml(getSpiceText(item.spice))}</span>
              </div>
            </div>
            <div class="meal-right">
              <span class="meal-price">${formatMoney(item.price)}</span>
              <div class="meal-actions">
                <button type="button" class="meal-action-btn ${isPinned ? 'is-pinned' : ''}" data-pin-slot="${slot}" title="${isPinned ? 'Unpin dish' : 'Pin dish when shuffling'}">
                  ${isPinned ? 'Pinned' : 'Pin'}
                </button>
                <button type="button" class="meal-action-btn" data-swap-slot="${slot}">
                  Swap
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const insightsHtml = plan.insights
      .map((tip) => `<div>• ${escapeHtml(tip)}</div>`)
      .join('');

    const addOnsHtml = addOns.length
      ? `
        <div class="addons-box">
          <h4>Bonus Add-ons with your ${formatMoney(plan.remaining)} leftover</h4>
          <div class="addons-list">
            ${addOns
              .map(
                (item) => `
                  <div class="addon-chip">
                    <div>
                      <strong>${escapeHtml(item.name)}</strong>
                      <span>${item.protein}g protein · ${item.calories} kcal</span>
                    </div>
                    <span class="addon-price">${formatMoney(item.price)}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <article class="plan-card" aria-label="${escapeHtml(plan.label)}">
        <div class="plan-hero">
          <div class="plan-hero-left">
            ${renderScoreRing(plan.balance.score)}
            <div class="plan-title-wrap">
              <h2>${escapeHtml(plan.label)}</h2>
              <div class="plan-badges">
                <span class="badge badge-green">${escapeHtml(plan.balance.grade)}</span>
                <span class="badge">${slots.length} meal${slots.length > 1 ? 's' : ''}</span>
                <span class="badge badge-amber">${plan.totals.foodGroups.length} food groups</span>
              </div>
            </div>
          </div>
          <div class="plan-hero-stats">
            <div class="hero-money">
              <strong>${formatMoney(plan.totals.cost)}</strong>
              <span>of ${formatMoney(budget)}</span>
            </div>
            <div class="hero-money is-saved">
              <strong>${formatMoney(plan.remaining)}</strong>
              <span>Saved today</span>
            </div>
          </div>
        </div>

        <div class="macro-panel">
          <div>
            <div class="macro-item-head">
              <strong>Protein</strong>
              <span>${plan.totals.protein}g / ${targets.protein}g</span>
            </div>
            <div class="macro-bar"><div class="macro-bar-fill macro-protein" style="width:${proteinPct}%"></div></div>
          </div>
          <div>
            <div class="macro-item-head">
              <strong>Carbs</strong>
              <span>${plan.totals.carbs}g</span>
            </div>
            <div class="macro-bar"><div class="macro-bar-fill macro-carbs" style="width:${carbsPct}%"></div></div>
          </div>
          <div>
            <div class="macro-item-head">
              <strong>Fat</strong>
              <span>${plan.totals.fat}g</span>
            </div>
            <div class="macro-bar"><div class="macro-bar-fill macro-fat" style="width:${fatPct}%"></div></div>
          </div>
          <div>
            <div class="macro-item-head">
              <strong>Fiber</strong>
              <span>${plan.totals.fiber}g / ${targets.fiber}g</span>
            </div>
            <div class="macro-bar"><div class="macro-bar-fill macro-fiber" style="width:${fiberPct}%"></div></div>
          </div>
        </div>

        <div class="meal-list">${mealRows}</div>

        <div class="insights-strip">${insightsHtml}</div>
        ${addOnsHtml}

        <div class="plan-footer-actions">
          <div class="btn-group">
            <button type="button" class="btn btn-primary btn-sm" id="save-plan-btn">
              ${isSaved ? 'Saved ♥' : '♡ Save Plan'}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="assign-week-btn">
              + Add to Week
            </button>
          </div>
          <div class="btn-group">
            <button type="button" class="btn btn-ghost btn-sm" id="copy-plan-btn">Copy Text</button>
            <button type="button" class="btn btn-ghost btn-sm" id="print-plan-btn">Print Slip</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderMenuGrid(items) {
    if (!items.length) {
      return `
        <div class="empty-state">
          <h3>No dishes match your search</h3>
          <p>Try clearing filters or add a new item from your own campus canteen.</p>
        </div>
      `;
    }
    return items
      .map((item) => {
        const slotLabels = item.slots.map((s) => data.SLOT_META[s]?.label.split(' ')[0] || s).join(' · ');
        const proteinPer10 = (item.protein / Math.max(1, item.price)) * 10;
        return `
          <article class="dish-card">
            <div>
              <div class="dish-card-top">
                <div>
                  <h3>${getDietMarkHtml(item)} ${escapeHtml(item.name)}</h3>
                  <p class="muted">${escapeHtml(item.note || '')}</p>
                </div>
                <span class="dish-price">${formatMoney(item.price)}</span>
              </div>
            </div>
            <div class="dish-macros">
              <div><strong>${item.calories}</strong><span>kcal</span></div>
              <div><strong>${item.protein}g</strong><span>protein</span></div>
              <div><strong>${item.carbs}g</strong><span>carbs</span></div>
              <div><strong>${proteinPer10.toFixed(1)}g</strong><span>pro/₹10</span></div>
            </div>
            <div class="dish-card-foot">
              <span>${escapeHtml(item.counter || 'Main Canteen')} · ${escapeHtml(slotLabels)}</span>
              ${
                item.isCustom
                  ? `<button type="button" class="text-link danger-text" data-delete-custom="${escapeHtml(item.id)}">Remove</button>`
                  : `<span class="custom-tag" style="background:var(--primary-soft);color:var(--primary);">${escapeHtml(getSpiceText(item.spice))}</span>`
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderWeeklyView(weeklyPlan, days) {
    let plannedDays = 0;
    let totalCost = 0;
    let totalProtein = 0;
    let totalCalories = 0;

    days.forEach((day) => {
      const entry = weeklyPlan[day];
      if (entry) {
        plannedDays++;
        totalCost += entry.totals.cost;
        totalProtein += entry.totals.protein;
        totalCalories += entry.totals.calories;
      }
    });

    const avgCost = plannedDays ? totalCost / plannedDays : 0;
    const avgProtein = plannedDays ? totalProtein / plannedDays : 0;
    const avgCals = plannedDays ? totalCalories / plannedDays : 0;

    const summaryHtml = `
      <div class="kpi-card"><span>Days Planned</span><strong>${plannedDays} / 7</strong></div>
      <div class="kpi-card"><span>Total Weekly Spend</span><strong>${formatMoney(totalCost)}</strong></div>
      <div class="kpi-card"><span>Avg Cost / Day</span><strong>${formatMoney(avgCost)}</strong></div>
      <div class="kpi-card"><span>Avg Protein / Day</span><strong>${avgProtein.toFixed(1)}g</strong></div>
    `;

    const gridHtml = days
      .map((day) => {
        const entry = weeklyPlan[day];
        if (!entry) {
          return `
            <div class="day-card">
              <div class="day-card-head">
                <h3>${day}</h3>
                <span class="muted">Unplanned</span>
              </div>
              <p class="day-empty">No meals assigned yet. Generate a plan and click “Add to Week”.</p>
            </div>
          `;
        }

        const listHtml = Object.entries(entry.items)
          .filter(([, item]) => Boolean(item))
          .map(
            ([slot, item]) => `
              <li>
                <span><small>${escapeHtml(data.SLOT_META[slot]?.label.split(' ')[0] || slot)}:</small> ${escapeHtml(item.name)}</span>
                <strong>${formatMoney(item.price)}</strong>
              </li>
            `
          )
          .join('');

        return `
          <div class="day-card">
            <div class="day-card-head">
              <h3>${day}</h3>
              <span class="badge badge-green">${formatMoney(entry.totals.cost)}</span>
            </div>
            <ul class="day-meal-list">${listHtml}</ul>
            <div class="dish-card-foot" style="margin-top:auto;padding-top:8px;border-top:1px dashed var(--border);">
              <span>${entry.totals.protein}g protein · ${entry.totals.calories} kcal</span>
              <button type="button" class="text-link danger-text" data-clear-day="${day}">Clear</button>
            </div>
          </div>
        `;
      })
      .join('');

    return { summaryHtml, gridHtml, avgCals: Math.round(avgCals) };
  }

  function renderSavedGrid(savedPlans) {
    if (!savedPlans.length) {
      return `
        <div class="empty-state">
          <h3>No saved meal plans yet</h3>
          <p>When you find a campus combo you love, click “Save Plan” to keep it handy for busy exam weeks.</p>
          <button type="button" class="btn btn-primary" data-goto-view="planner">Go to Planner</button>
        </div>
      `;
    }

    return savedPlans
      .map((plan) => {
        const list = Object.entries(plan.items)
          .filter(([, item]) => Boolean(item))
          .map(
            ([slot, item]) => `
              <li>
                <span><small>${escapeHtml(data.SLOT_META[slot]?.label.split(' ')[0] || slot)}:</small> ${escapeHtml(item.name)}</span>
                <strong>${formatMoney(item.price)}</strong>
              </li>
            `
          )
          .join('');

        return `
          <article class="saved-card">
            <div>
              <div class="day-card-head">
                <h3>${escapeHtml(plan.label)}</h3>
                <span class="badge badge-green">${formatMoney(plan.totals.cost)}</span>
              </div>
              <p class="muted" style="margin-bottom:10px;">
                Budget ${formatMoney(plan.budget)} · ${plan.totals.protein}g protein · Score ${plan.balance.score}/100
              </p>
              <ul class="day-meal-list">${list}</ul>
            </div>
            <div class="btn-group" style="padding-top:8px;border-top:1px dashed var(--border);">
              <button type="button" class="btn btn-primary btn-sm" data-load-saved="${escapeHtml(plan.savedId)}">Load</button>
              <button type="button" class="btn btn-secondary btn-sm" data-assign-saved="${escapeHtml(plan.savedId)}">Add to Week</button>
              <button type="button" class="btn btn-ghost btn-sm danger-text" data-delete-saved="${escapeHtml(plan.savedId)}">Delete</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2900);
  }

  global.CanteenPlanner = global.CanteenPlanner || {};
  global.CanteenPlanner.ui = {
    escapeHtml,
    formatMoney,
    getDietMarkHtml,
    getSpiceText,
    renderPlanSwitcher,
    renderActivePlan,
    renderMenuGrid,
    renderWeeklyView,
    renderSavedGrid,
    showToast
  };
})(window);
