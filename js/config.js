/**
 * Application configuration defaults.
 * Keep secrets out of client-side code. Optional runtime overrides can be
 * supplied via `window.__CANTEEN_CONFIG__` when deployed behind a build step
 * or server that injects environment variables from `.env`.
 */
(function (global) {
  'use strict';

  const runtime = global.__CANTEEN_CONFIG__ || {};

  global.CanteenPlanner = global.CanteenPlanner || {};
  global.CanteenPlanner.config = {
    appName: runtime.APP_NAME || 'CampusBite',
    appTagline: 'Canteen Budget Meal Planner',
    currency: runtime.DEFAULT_CURRENCY || '₹',
    currencyCode: runtime.DEFAULT_CURRENCY_CODE || 'INR',
    defaultBudget: Number(runtime.DEFAULT_DAILY_BUDGET) || 100,
    minBudget: 15,
    maxBudget: 1000,
    apiBaseUrl: runtime.CANTEEN_API_BASE_URL || '',
    storagePrefix: 'campusbite_v1_',
    dailyTargets: {
      calories: 1850,
      protein: 55,
      carbs: 240,
      fat: 58,
      fiber: 25
    }
  };
})(window);
