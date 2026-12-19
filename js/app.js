/**
 * CampusBite — Main Application Controller
 */
(function (global) {
  'use strict';

  const { config, data, storage, planner, ui } = global.CanteenPlanner;
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const DEFAULT_PREFS = {
    budget: config.defaultBudget,
    diet: 'all',
    goal: 'balanced',
    slots: ['breakfast', 'lunch', 'snack', 'dinner'],
    maxSpice: 3,
    excludeAllergens: [],
    locked: {},
    seed: 1
  };

  const state = {
    view: 'planner',
    prefs: { ...DEFAULT_PREFS, ...(storage.getPrefs() || {}), locked: {} },
    customItems: storage.getCustomItems(),
    savedPlans: storage.getSavedPlans(),
    weeklyPlan: storage.getWeeklyPlan(),
    generatedPlans: [],
    activePlanIndex: 0,
    pendingAssignPlan: null,
    swapTargetSlot: null
  };

  function getFullMenu() {
    return [...data.DEFAULT_MENU, ...state.customItems];
  }

  function persistPrefs() {
    const toSave = { ...state.prefs, locked: {} };
    storage.savePrefs(toSave);
  }

  // ==================== THEME ====================
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const icon = document.getElementById('theme-icon');
    if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
    storage.saveTheme(theme);
  }

  // ==================== NAVIGATION ====================
  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.view').forEach((sec) => {
      const match = sec.id === `view-${viewName}`;
      sec.hidden = !match;
      sec.classList.toggle('is-active', match);
    });
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });

    if (viewName === 'menu') renderMenuView();
    if (viewName === 'weekly') renderWeeklyView();
    if (viewName === 'saved') renderSavedView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateNavCounts() {
    const menuCount = getFullMenu().length;
    document.getElementById('nav-menu-count').textContent = menuCount;
    document.getElementById('hero-dish-count').textContent = `${menuCount}`;
    document.getElementById('nav-weekly-count').textContent = Object.keys(state.weeklyPlan).length;
    document.getElementById('nav-saved-count').textContent = state.savedPlans.length;
  }

  // ==================== CONTROLS RENDERING ====================
  function renderControls() {
    const budgetInput = document.getElementById('budget-input');
    const budgetSlider = document.getElementById('budget-slider');
    const budgetReadout = document.getElementById('budget-readout');

    budgetInput.value = state.prefs.budget;
    budgetSlider.value = Math.min(300, Math.max(30, state.prefs.budget));
    budgetReadout.textContent = ui.formatMoney(state.prefs.budget);

    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.classList.toggle('is-selected', Number(chip.dataset.budget) === Number(state.prefs.budget));
    });

    // Diet pills
    const dietContainer = document.getElementById('diet-options');
    dietContainer.innerHTML = Object.values(data.DIET_META)
      .map((d) => {
        const sel = state.prefs.diet === d.id ? 'is-selected' : '';
        return `<button type="button" class="pill-btn ${sel}" data-diet="${d.id}" role="radio" aria-checked="${state.prefs.diet === d.id}">${ui.escapeHtml(d.badge)}</button>`;
      })
      .join('');

    // Goals
    document.querySelectorAll('#goal-options .goal-card').forEach((btn) => {
      const sel = btn.dataset.goal === state.prefs.goal;
      btn.classList.toggle('is-selected', sel);
      btn.setAttribute('aria-checked', String(sel));
    });

    // Slots
    const slotContainer = document.getElementById('slot-options');
    slotContainer.innerHTML = Object.values(data.SLOT_META)
      .map((slot) => {
        const checked = state.prefs.slots.includes(slot.id);
        return `
          <label class="slot-check ${checked ? 'is-checked' : ''}">
            <input type="checkbox" value="${slot.id}" ${checked ? 'checked' : ''} />
            <span class="slot-check-text">
              <strong>${ui.escapeHtml(slot.label.replace('Evening ', ''))}</strong>
              <small>${ui.escapeHtml(slot.time.split('–')[0].trim())}</small>
            </span>
          </label>
        `;
      })
      .join('');

    // Spice
    const spiceLabels = { 1: 'Mild', 2: 'Medium', 3: 'Any' };
    document.getElementById('spice-label').textContent = spiceLabels[state.prefs.maxSpice] || 'Any';
    document.querySelectorAll('#spice-options button').forEach((btn) => {
      const sel = Number(btn.dataset.spice) === Number(state.prefs.maxSpice);
      btn.classList.toggle('is-selected', sel);
      btn.setAttribute('aria-checked', String(sel));
    });

    // Allergens
    const allergenContainer = document.getElementById('allergen-options');
    allergenContainer.innerHTML = data.ALLERGENS.map((a) => {
      const sel = state.prefs.excludeAllergens.includes(a.id) ? 'is-selected' : '';
      return `<button type="button" class="allergen-chip ${sel}" data-allergen="${a.id}" aria-pressed="${Boolean(sel)}">No ${ui.escapeHtml(a.label)}</button>`;
    }).join('');

    renderLockedBanner();
  }

  function renderLockedBanner() {
    const lockedKeys = Object.keys(state.prefs.locked || {});
    const banner = document.getElementById('locked-banner');
    if (lockedKeys.length === 0) {
      banner.hidden = true;
    } else {
      banner.hidden = false;
      document.getElementById('locked-summary').textContent = `${lockedKeys.length} dish${lockedKeys.length > 1 ? 'es' : ''} pinned`;
    }
  }

  // ==================== PLANNER GENERATION ====================
  function showAlert(errors, suggestion) {
    const box = document.getElementById('planner-alert');
    box.hidden = false;
    const list = errors.map((e) => `<li>${ui.escapeHtml(e)}</li>`).join('');
    let actionHtml = '';
    if (suggestion && suggestion.minBudget) {
      actionHtml = `
        <div class="alert-actions">
          <button type="button" class="btn btn-primary btn-sm" id="auto-raise-budget-btn" data-new-budget="${suggestion.minBudget}">
            Set Budget to ${ui.formatMoney(suggestion.minBudget)}
          </button>
        </div>
      `;
    }
    box.innerHTML = `<strong>Couldn’t build a plan yet</strong><ul>${list}</ul>${actionHtml}`;
    const raiseBtn = document.getElementById('auto-raise-budget-btn');
    if (raiseBtn) {
      raiseBtn.addEventListener('click', () => {
        state.prefs.budget = Number(raiseBtn.dataset.newBudget);
        renderControls();
        runPlanner();
      });
    }
  }

  function hideAlert() {
    const box = document.getElementById('planner-alert');
    box.hidden = true;
    box.innerHTML = '';
  }

  function getPlanSignature(plan) {
    return Object.entries(plan.items)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([slot, item]) => `${slot}:${item ? item.id : ''}`)
      .join('|');
  }

  function runPlanner() {
    persistPrefs();
    const res = planner.generatePlans(getFullMenu(), state.prefs);
    const switcher = document.getElementById('plan-switcher');
    const container = document.getElementById('active-plan-container');

    if (!res.ok) {
      state.generatedPlans = [];
      switcher.hidden = true;
      container.innerHTML = '';
      showAlert(res.errors, res.suggestion);
      return;
    }

    hideAlert();
    state.generatedPlans = res.plans;
    state.activePlanIndex = 0;
    renderGeneratedPlans();
  }

  function renderGeneratedPlans() {
    const switcher = document.getElementById('plan-switcher');
    const container = document.getElementById('active-plan-container');
    if (!state.generatedPlans.length) return;

    switcher.hidden = false;
    switcher.innerHTML = ui.renderPlanSwitcher(state.generatedPlans, state.activePlanIndex);

    const activePlan = state.generatedPlans[state.activePlanIndex];
    const usedIds = Object.values(activePlan.items).filter(Boolean).map((i) => i.id);
    const addOns = planner.getLeftoverAddOns(getFullMenu(), state.prefs, activePlan.remaining, usedIds);
    const sig = getPlanSignature(activePlan);
    const isSaved = state.savedPlans.some((p) => p.sig === sig);

    container.innerHTML = ui.renderActivePlan(activePlan, {
      budget: state.prefs.budget,
      slots: state.prefs.slots,
      locked: state.prefs.locked,
      addOns,
      isSaved
    });
  }

  // ==================== SWAP MODAL ====================
  function openSwapModal(slot) {
    const plan = state.generatedPlans[state.activePlanIndex];
    if (!plan) return;
    state.swapTargetSlot = slot;
    const options = planner.getSwapOptions(getFullMenu(), state.prefs, plan.items, slot);
    const meta = data.SLOT_META[slot];
    const currentItem = plan.items[slot];

    document.getElementById('swap-modal-title').textContent = `Swap ${meta.label}`;
    document.getElementById('swap-modal-subtitle').textContent = `Currently: ${currentItem?.name || 'None'} (${ui.formatMoney(currentItem?.price || 0)})`;

    const body = document.getElementById('swap-modal-body');
    if (!options.length) {
      body.innerHTML = '<p class="muted">No alternate dishes available under current filters.</p>';
    } else {
      body.innerHTML = options
        .map(({ item, fitsBudget, priceDiff }) => {
          const diffLabel =
            priceDiff === 0
              ? 'Same price'
              : priceDiff > 0
              ? `+${ui.formatMoney(priceDiff)}`
              : `Save ${ui.formatMoney(Math.abs(priceDiff))}`;
          const isCurrent = currentItem && currentItem.id === item.id;
          return `
            <div class="swap-option ${fitsBudget ? '' : 'is-over'}">
              <div>
                <h4>${ui.getDietMarkHtml(item)} ${ui.escapeHtml(item.name)}</h4>
                <p>${item.calories} kcal · ${item.protein}g protein · ${ui.escapeHtml(item.counter || 'Main Canteen')}</p>
              </div>
              <div class="swap-option-right">
                <strong>${ui.formatMoney(item.price)}</strong>
                <span class="tiny-badge">${fitsBudget ? diffLabel : `Over budget (${diffLabel})`}</span>
                <button type="button" class="btn ${fitsBudget ? 'btn-primary' : 'btn-secondary'} btn-sm"
                  data-pick-swap="${ui.escapeHtml(item.id)}" ${isCurrent ? 'disabled' : ''}>
                  ${isCurrent ? 'Selected' : 'Select'}
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }
    openModal('swap-modal');
  }

  function applySwap(itemId) {
    const plan = state.generatedPlans[state.activePlanIndex];
    const slot = state.swapTargetSlot;
    if (!plan || !slot) return;
    const item = getFullMenu().find((i) => i.id === itemId);
    if (!item) return;

    plan.items[slot] = item;
    plan.totals = planner.computeTotals(plan.items);
    plan.remaining = Math.round((state.prefs.budget - plan.totals.cost) * 10) / 10;
    plan.balance = planner.computeBalanceScore(plan.items, state.prefs.budget, state.prefs.slots, plan.goal);

    closeModal('swap-modal');
    renderGeneratedPlans();
    if (plan.remaining < 0) {
      ui.showToast(`Swapped to ${item.name} (${ui.formatMoney(Math.abs(plan.remaining))} over budget)`);
    } else {
      ui.showToast(`Swapped ${data.SLOT_META[slot].label} to ${item.name}`);
    }
  }

  // ==================== SAVE / WEEKLY / COPY ====================
  function toggleSaveCurrentPlan() {
    const plan = state.generatedPlans[state.activePlanIndex];
    if (!plan) return;
    const sig = getPlanSignature(plan);
    const existingIdx = state.savedPlans.findIndex((p) => p.sig === sig);

    if (existingIdx >= 0) {
      state.savedPlans.splice(existingIdx, 1);
      ui.showToast('Removed from Saved Plans');
    } else {
      state.savedPlans.unshift({
        savedId: `sv-${Date.now()}`,
        sig,
        label: plan.label,
        budget: state.prefs.budget,
        goal: plan.goal,
        slots: [...state.prefs.slots],
        items: JSON.parse(JSON.stringify(plan.items)),
        totals: { ...plan.totals },
        balance: JSON.parse(JSON.stringify(plan.balance)),
        savedAt: new Date().toISOString()
      });
      ui.showToast('Meal plan saved!');
    }
    storage.saveSavedPlans(state.savedPlans);
    updateNavCounts();
    renderGeneratedPlans();
  }

  function openAssignDayModal(plan) {
    state.pendingAssignPlan = plan;
    const body = document.getElementById('assign-day-body');
    body.innerHTML = DAYS.map((day) => {
      const hasPlan = Boolean(state.weeklyPlan[day]);
      return `
        <button type="button" class="btn ${hasPlan ? 'btn-secondary' : 'btn-ghost'}" data-assign-day="${day}">
          ${day} ${hasPlan ? '•' : ''}
        </button>
      `;
    }).join('');
    openModal('assign-day-modal');
  }

  function assignPlanToDay(day) {
    if (!state.pendingAssignPlan) return;
    state.weeklyPlan[day] = {
      label: state.pendingAssignPlan.label,
      items: JSON.parse(JSON.stringify(state.pendingAssignPlan.items)),
      totals: { ...state.pendingAssignPlan.totals }
    };
    storage.saveWeeklyPlan(state.weeklyPlan);
    updateNavCounts();
    closeModal('assign-day-modal');
    ui.showToast(`Added meal plan to ${day}`);
    if (state.view === 'weekly') renderWeeklyView();
  }

  function copyCurrentPlan() {
    const plan = state.generatedPlans[state.activePlanIndex];
    if (!plan) return;
    const lines = [
      `CampusBite — ${plan.label}`,
      `Budget: ${ui.formatMoney(state.prefs.budget)} | Spent: ${ui.formatMoney(plan.totals.cost)} | Saved: ${ui.formatMoney(plan.remaining)}`,
      `Protein: ${plan.totals.protein}g | Calories: ${plan.totals.calories} kcal | Balance Score: ${plan.balance.score}/100`,
      ''
    ];
    state.prefs.slots.forEach((slot) => {
      const item = plan.items[slot];
      if (item) {
        lines.push(`${data.SLOT_META[slot].label}: ${item.name} — ${ui.formatMoney(item.price)} (${item.counter || 'Main Canteen'})`);
      }
    });
    const text = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => ui.showToast('Meal plan copied to clipboard!'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      ui.showToast('Meal plan copied!');
    } catch (_) {
      ui.showToast('Could not copy automatically.');
    }
    ta.remove();
  }

  // ==================== MENU VIEW ====================
  function renderMenuView() {
    const query = document.getElementById('menu-search').value.trim().toLowerCase();
    const slotFilter = document.getElementById('menu-slot-filter').value;
    const dietFilter = document.getElementById('menu-diet-filter').value;
    const sortBy = document.getElementById('menu-sort').value;

    let items = getFullMenu().filter((item) => {
      if (slotFilter !== 'all' && !item.slots.includes(slotFilter)) return false;
      if (dietFilter !== 'all') {
        if (dietFilter === 'egg' && !(item.diet.includes('veg') || item.diet.includes('egg'))) return false;
        else if (dietFilter === 'non-veg' && !item.diet.includes('non-veg')) return false;
        else if (dietFilter !== 'egg' && dietFilter !== 'non-veg' && !item.diet.includes(dietFilter)) return false;
      }
      if (query) {
        const hay = `${item.name} ${item.counter || ''} ${item.note || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    items = [...items].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'protein-desc') return b.protein - a.protein;
      if (sortBy === 'value-desc') return b.protein / Math.max(1, b.price) - a.protein / Math.max(1, a.price);
      return 0;
    });

    document.getElementById('menu-grid').innerHTML = ui.renderMenuGrid(items);
  }

  function handleAddCustomItem(event) {
    event.preventDefault();
    const errBox = document.getElementById('add-item-error');
    const name = document.getElementById('ci-name').value.trim();
    const price = Number(document.getElementById('ci-price').value);
    const calories = Number(document.getElementById('ci-calories').value);
    const protein = Number(document.getElementById('ci-protein').value);
    const carbs = Number(document.getElementById('ci-carbs').value) || Math.round(calories * 0.12);
    const fat = Number(document.getElementById('ci-fat').value) || Math.round(calories * 0.03);
    const counter = document.getElementById('ci-counter').value.trim() || 'Campus Canteen';
    const diet = document.getElementById('ci-diet').value;
    const spice = Number(document.getElementById('ci-spice').value);
    const note = document.getElementById('ci-note').value.trim() || 'Custom dish added from your canteen';
    const slots = Array.from(document.querySelectorAll('input[name="ci-slot"]:checked')).map((el) => el.value);

    const errors = [];
    if (name.length < 2) errors.push('Enter a dish name (at least 2 characters).');
    if (!Number.isFinite(price) || price < 5 || price > 500) errors.push('Price must be between ₹5 and ₹500.');
    if (!Number.isFinite(calories) || calories < 20) errors.push('Enter valid calories (≥ 20).');
    if (!Number.isFinite(protein) || protein < 0) errors.push('Enter valid protein grams.');
    if (!slots.length) errors.push('Select at least one meal slot.');

    if (errors.length) {
      errBox.hidden = false;
      errBox.innerHTML = `<ul>${errors.map((e) => `<li>${ui.escapeHtml(e)}</li>`).join('')}</ul>`;
      return;
    }

    errBox.hidden = true;
    const dietTags = diet === 'vegan' ? ['veg', 'vegan'] : diet === 'jain' ? ['veg', 'jain'] : [diet];
    const foodGroups = ['grain'];
    if (protein >= 8) foodGroups.push('protein');
    if (diet === 'veg' || diet === 'vegan' || diet === 'jain') foodGroups.push('veg');

    const newItem = {
      id: `custom-${Date.now()}`,
      name,
      slots,
      price: Math.round(price),
      calories: Math.round(calories),
      protein: Math.round(protein * 10) / 10,
      carbs: Math.round(carbs * 10) / 10,
      fat: Math.round(fat * 10) / 10,
      fiber: 3,
      diet: dietTags,
      allergens: diet === 'egg' ? ['egg'] : [],
      foodGroups,
      spice,
      counter,
      prepMins: 5,
      popular: false,
      isCustom: true,
      note
    };

    state.customItems.unshift(newItem);
    storage.saveCustomItems(state.customItems);
    updateNavCounts();
    renderMenuView();
    event.target.reset();
    closeModal('add-item-modal');
    ui.showToast(`Added "${name}" to your canteen menu!`);
  }

  // ==================== WEEKLY & SAVED VIEWS ====================
  function renderWeeklyView() {
    const { summaryHtml, gridHtml } = ui.renderWeeklyView(state.weeklyPlan, DAYS);
    document.getElementById('weekly-summary').innerHTML = summaryHtml;
    document.getElementById('weekly-grid').innerHTML = gridHtml;
  }

  function renderSavedView() {
    document.getElementById('saved-grid').innerHTML = ui.renderSavedGrid(state.savedPlans);
  }

  // ==================== MODALS ====================
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  // ==================== EVENT BINDING ====================
  function bindEvents() {
    // Theme toggle
    document.getElementById('theme-toggle').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // Top navigation
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Budget input & slider
    const budgetInput = document.getElementById('budget-input');
    const budgetSlider = document.getElementById('budget-slider');
    const budgetReadout = document.getElementById('budget-readout');

    budgetInput.addEventListener('input', () => {
      const val = Number(budgetInput.value);
      state.prefs.budget = budgetInput.value;
      if (Number.isFinite(val) && val > 0) {
        budgetReadout.textContent = ui.formatMoney(val);
        budgetSlider.value = Math.min(300, Math.max(30, val));
        document.querySelectorAll('.preset-chip').forEach((c) => {
          c.classList.toggle('is-selected', Number(c.dataset.budget) === val);
        });
      }
    });

    budgetSlider.addEventListener('input', () => {
      const val = Number(budgetSlider.value);
      state.prefs.budget = val;
      budgetInput.value = val;
      budgetReadout.textContent = ui.formatMoney(val);
      document.querySelectorAll('.preset-chip').forEach((c) => {
        c.classList.toggle('is-selected', Number(c.dataset.budget) === val);
      });
    });

    budgetSlider.addEventListener('change', () => runPlanner());

    // Preset chips
    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.prefs.budget = Number(chip.dataset.budget);
        renderControls();
        runPlanner();
      });
    });

    // Diet pills (delegated)
    document.getElementById('diet-options').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-diet]');
      if (!btn) return;
      state.prefs.diet = btn.dataset.diet;
      state.prefs.locked = {};
      renderControls();
      runPlanner();
    });

    // Goal cards
    document.getElementById('goal-options').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-goal]');
      if (!btn) return;
      state.prefs.goal = btn.dataset.goal;
      renderControls();
      runPlanner();
    });

    // Meal slots
    document.getElementById('slot-options').addEventListener('change', (e) => {
      if (e.target.type !== 'checkbox') return;
      const selected = Array.from(document.querySelectorAll('#slot-options input:checked')).map((el) => el.value);
      state.prefs.slots = selected;
      // Drop any locks for unchecked slots
      Object.keys(state.prefs.locked).forEach((s) => {
        if (!selected.includes(s)) delete state.prefs.locked[s];
      });
      renderControls();
      runPlanner();
    });

    // Spice selector
    document.getElementById('spice-options').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-spice]');
      if (!btn) return;
      state.prefs.maxSpice = Number(btn.dataset.spice);
      renderControls();
      runPlanner();
    });

    // Allergens
    document.getElementById('allergen-options').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-allergen]');
      if (!btn) return;
      const id = btn.dataset.allergen;
      const set = new Set(state.prefs.excludeAllergens);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      state.prefs.excludeAllergens = Array.from(set);
      state.prefs.locked = {};
      renderControls();
      runPlanner();
    });

    // Clear locks
    document.getElementById('clear-locks-btn').addEventListener('click', () => {
      state.prefs.locked = {};
      renderLockedBanner();
      renderGeneratedPlans();
      ui.showToast('All pinned dishes cleared');
    });

    // Submit form
    document.getElementById('planner-form').addEventListener('submit', (e) => {
      e.preventDefault();
      runPlanner();
    });

    // Shuffle combos
    document.getElementById('shuffle-btn').addEventListener('click', () => {
      state.prefs.seed = (state.prefs.seed || 1) + 1;
      runPlanner();
      ui.showToast('Generated fresh meal combinations!');
    });

    // Reset preferences
    document.getElementById('reset-prefs-btn').addEventListener('click', () => {
      state.prefs = { ...DEFAULT_PREFS, locked: {}, seed: 1 };
      renderControls();
      runPlanner();
      ui.showToast('Preferences reset to defaults');
    });

    // Plan switcher
    document.getElementById('plan-switcher').addEventListener('click', (e) => {
      const card = e.target.closest('[data-plan-index]');
      if (!card) return;
      state.activePlanIndex = Number(card.dataset.planIndex);
      renderGeneratedPlans();
    });

    // Active plan delegated actions
    document.getElementById('active-plan-container').addEventListener('click', (e) => {
      const pinBtn = e.target.closest('[data-pin-slot]');
      if (pinBtn) {
        const slot = pinBtn.dataset.pinSlot;
        const plan = state.generatedPlans[state.activePlanIndex];
        if (!plan) return;
        if (state.prefs.locked[slot]) {
          delete state.prefs.locked[slot];
          ui.showToast(`Unpinned ${data.SLOT_META[slot].label}`);
        } else {
          state.prefs.locked[slot] = plan.items[slot];
          ui.showToast(`Pinned ${plan.items[slot].name}`);
        }
        renderLockedBanner();
        renderGeneratedPlans();
        return;
      }

      const swapBtn = e.target.closest('[data-swap-slot]');
      if (swapBtn) {
        openSwapModal(swapBtn.dataset.swapSlot);
        return;
      }

      if (e.target.closest('#save-plan-btn')) {
        toggleSaveCurrentPlan();
      } else if (e.target.closest('#assign-week-btn')) {
        const plan = state.generatedPlans[state.activePlanIndex];
        if (plan) openAssignDayModal(plan);
      } else if (e.target.closest('#copy-plan-btn')) {
        copyCurrentPlan();
      } else if (e.target.closest('#print-plan-btn')) {
        window.print();
      }
    });

    // Menu toolbar
    ['menu-search', 'menu-slot-filter', 'menu-diet-filter', 'menu-sort'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener(id === 'menu-search' ? 'input' : 'change', renderMenuView);
    });

    // Delete custom dish
    document.getElementById('menu-grid').addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-delete-custom]');
      if (!delBtn) return;
      const id = delBtn.dataset.deleteCustom;
      state.customItems = state.customItems.filter((i) => i.id !== id);
      storage.saveCustomItems(state.customItems);
      updateNavCounts();
      renderMenuView();
      ui.showToast('Custom dish removed');
    });

    // Add custom item modal
    document.getElementById('open-add-item-btn').addEventListener('click', () => {
      document.getElementById('add-item-error').hidden = true;
      openModal('add-item-modal');
    });
    document.getElementById('add-item-form').addEventListener('submit', handleAddCustomItem);

    // Swap modal selection
    document.getElementById('swap-modal-body').addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick-swap]');
      if (!pick || pick.disabled) return;
      applySwap(pick.dataset.pickSwap);
    });

    // Assign day modal selection
    document.getElementById('assign-day-body').addEventListener('click', (e) => {
      const pick = e.target.closest('[data-assign-day]');
      if (!pick) return;
      assignPlanToDay(pick.dataset.assignDay);
    });

    // Weekly view actions
    document.getElementById('weekly-grid').addEventListener('click', (e) => {
      const clearBtn = e.target.closest('[data-clear-day]');
      if (!clearBtn) return;
      delete state.weeklyPlan[clearBtn.dataset.clearDay];
      storage.saveWeeklyPlan(state.weeklyPlan);
      updateNavCounts();
      renderWeeklyView();
      ui.showToast(`Cleared ${clearBtn.dataset.clearDay}`);
    });
    document.getElementById('clear-weekly-btn').addEventListener('click', () => {
      if (!Object.keys(state.weeklyPlan).length) return;
      state.weeklyPlan = {};
      storage.saveWeeklyPlan(state.weeklyPlan);
      updateNavCounts();
      renderWeeklyView();
      ui.showToast('Weekly plan cleared');
    });
    document.getElementById('print-weekly-btn').addEventListener('click', () => window.print());

    // Saved view actions
    document.getElementById('saved-grid').addEventListener('click', (e) => {
      const gotoBtn = e.target.closest('[data-goto-view]');
      if (gotoBtn) {
        switchView(gotoBtn.dataset.gotoView);
        return;
      }

      const loadBtn = e.target.closest('[data-load-saved]');
      if (loadBtn) {
        const plan = state.savedPlans.find((p) => p.savedId === loadBtn.dataset.loadSaved);
        if (!plan) return;
        state.prefs.budget = plan.budget;
        state.prefs.slots = [...plan.slots];
        state.prefs.goal = plan.goal || 'balanced';
        state.generatedPlans = [
          {
            ...plan,
            tag: 'Loaded Saved',
            remaining: Math.round((plan.budget - plan.totals.cost) * 10) / 10,
            insights: ['Loaded from your saved campus meal plans.']
          }
        ];
        state.activePlanIndex = 0;
        renderControls();
        renderGeneratedPlans();
        switchView('planner');
        ui.showToast(`Loaded "${plan.label}"`);
        return;
      }

      const assignBtn = e.target.closest('[data-assign-saved]');
      if (assignBtn) {
        const plan = state.savedPlans.find((p) => p.savedId === assignBtn.dataset.assignSaved);
        if (plan) openAssignDayModal(plan);
        return;
      }

      const delBtn = e.target.closest('[data-delete-saved]');
      if (delBtn) {
        state.savedPlans = state.savedPlans.filter((p) => p.savedId !== delBtn.dataset.deleteSaved);
        storage.saveSavedPlans(state.savedPlans);
        updateNavCounts();
        renderSavedView();
        ui.showToast('Deleted saved plan');
      }
    });

    // Close modals via button, backdrop click, or Escape key
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((m) => (m.hidden = true));
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    applyTheme(storage.getTheme());
    updateNavCounts();
    renderControls();
    bindEvents();
    runPlanner();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
