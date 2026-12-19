/**
 * Safe localStorage persistence helper.
 * Gracefully falls back to in-memory storage if localStorage is unavailable.
 */
(function (global) {
  'use strict';

  const prefix = (global.CanteenPlanner?.config?.storagePrefix) || 'campusbite_v1_';
  const memoryFallback = {};

  function safeGet(key, fallback) {
    try {
      const raw = global.localStorage.getItem(prefix + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return Object.prototype.hasOwnProperty.call(memoryFallback, key)
        ? memoryFallback[key]
        : fallback;
    }
  }

  function safeSet(key, value) {
    try {
      global.localStorage.setItem(prefix + key, JSON.stringify(value));
      return true;
    } catch (_) {
      memoryFallback[key] = value;
      return false;
    }
  }

  global.CanteenPlanner = global.CanteenPlanner || {};
  global.CanteenPlanner.storage = {
    getPrefs: () => safeGet('prefs', null),
    savePrefs: (prefs) => safeSet('prefs', prefs),

    getSavedPlans: () => safeGet('saved_plans', []),
    saveSavedPlans: (list) => safeSet('saved_plans', list),

    getWeeklyPlan: () => safeGet('weekly_plan', {}),
    saveWeeklyPlan: (weekObj) => safeSet('weekly_plan', weekObj),

    getCustomItems: () => safeGet('custom_items', []),
    saveCustomItems: (items) => safeSet('custom_items', items),

    getTheme: () => safeGet('theme', 'light'),
    saveTheme: (theme) => safeSet('theme', theme)
  };
})(window);
