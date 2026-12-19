# CampusBite — Canteen Budget Meal Planner

A fast, responsive web application that helps college students plan balanced, filling, and pocket-friendly daily meals from campus canteen menus. Enter a daily food budget (for example, **₹100**), pick your dietary preferences and nutrition goal, and instantly get ranked meal combinations with nutrition scores, macro breakdowns, leftover chai/snack suggestions, and a 7-day budget tracker.

---

## Features

- **Smart Budget Optimization Engine**
  - Accepts daily budgets from **₹15 to ₹1,000** with quick presets (`₹60`, `₹80`, `₹100`, `₹150`, `₹200`) and a live slider.
  - Generates **3 distinct ranked meal combinations** per run (`Best Balanced Match`, `Pocket-Saver Combo`, `Protein-Boosted Combo`) so you can compare value, protein, and savings side by side.
  - Real-time input validation and helpful shortfall guidance (with one-click minimum budget adjustment) when a budget is too low for the selected slots or filters.
- **Preferences & Dietary Controls**
  - Dietary modes: `Everything`, `Vegetarian`, `Eggetarian`, `Non-Veg`, `Vegan`, `Jain-Friendly`, and `Gluten-Free`.
  - Optimization goals: `Balanced`, `High Protein`, `Light & Lean`, and `Max Savings`.
  - Meal slots selector (`Breakfast`, `Lunch`, `Evening Snack`, `Dinner`), spice tolerance (`Mild`, `Medium`, `Any Spice`), and allergen exclusions (`Dairy`, `Gluten`, `Nuts/Peanuts`, `Soy`, `Egg`).
- **Interactive Customization**
  - **Pin / Lock** favorite dishes and shuffle the rest of the day around them.
  - **Swap** any meal slot with filtered alternatives showing price differences and budget fit.
  - **Leftover Add-ons** automatically recommend bonus snacks/drinks when you have **₹10+** remaining.
- **Nutrition Scoring & Visuals**
  - Pure SVG Balance Score ring (0–100) evaluating protein adequacy, calorie alignment, food-group diversity, budget efficiency, and dish variety.
  - Macro progress bars for **Protein**, **Carbs**, **Fat**, and **Fiber**.
- **Full Canteen Menu & Custom Dishes**
  - Searchable, filterable, sortable catalog of **45+ Indian campus canteen dishes** across realistic counters (`Main Mess`, `South Canteen`, `North Counter`, `Snack Corner`, `Tea Stall`, `Juice & Fresh Bar`, `Hostel Night Canteen`).
  - Add (and remove) custom dishes from your own college canteen — immediately included in planning.
- **Weekly Planner, Saved Combos & Export**
  - Assign meal combinations to **Monday–Sunday** with live weekly spend, average cost/day, and average protein/day KPIs.
  - Save favorite plans, load them back later, copy formatted text to clipboard, or print a clean meal slip.
- **Accessible, Responsive & Theme-Aware**
  - Mobile-first layout, keyboard-friendly modals (`Escape` to close), ARIA labels, skip-to-content link, light/dark mode toggle, and offline `localStorage` persistence.

---

## Tech Stack

- **Frontend:** Semantic HTML5, Modern CSS3 (CSS custom properties, Grid/Flexbox, responsive print stylesheet), Vanilla ES6 JavaScript
- **Architecture:** Zero-build, zero-dependency static web app — works directly via `file://`, any local HTTP server, or GitHub Pages
- **Persistence:** Browser `localStorage` (with safe in-memory fallback)

---

## Project Structure

```text
canteen-budget-meal-planner/
├── index.html          # Semantic single-page app shell & modals
├── css/
│   └── styles.css      # Design system, light/dark themes, responsive & print CSS
├── js/
│   ├── config.js       # Runtime config defaults & optional env injection hook
│   ├── data.js         # 45+ campus canteen dishes, slots, diets & allergens
│   ├── storage.js      # Safe localStorage persistence helper
│   ├── planner.js      # Pure meal combination optimizer & nutrition scoring engine
│   ├── ui.js           # XSS-safe DOM rendering helpers, SVG score ring & toasts
│   └── app.js          # App controller, state management & event handlers
├── .env.example        # Placeholder template for optional environment configuration
├── .gitignore          # Excludes node_modules, builds, .env files, logs & OS artifacts
└── README.md           # Project documentation
```

---

## Getting Started

### Prerequisites

None required for standalone mode! Any modern browser (Chrome, Edge, Firefox, Safari) runs the app out of the box.

### Run Locally

1. **Clone the repository**
   ```bash
   git clone https://github.com/tapendrapandey9999/webdevelopmentskill.git
   cd webdevelopmentskill
   ```

2. **Open the app** using any option below:
   - **Direct open:** Double-click `index.html` (or open it in your browser).
   - **Using Python:**
     ```bash
     python -m http.server 8000
     ```
     Then visit `http://localhost:8000`.
   - **Using VS Code:** Install the *Live Server* extension, right-click `index.html`, and click **Open with Live Server**.
   - **Using Node.js (optional):**
     ```bash
     npx serve .
     ```

---

## Environment Variables

The app runs fully client-side with zero required secrets. For future deployments that connect a live canteen API or override defaults, copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Description | Default |
| --- | --- | --- |
| `APP_NAME` | Displayed application title | `CampusBite` |
| `DEFAULT_CURRENCY` | Currency symbol shown across prices | `₹` |
| `DEFAULT_CURRENCY_CODE` | ISO currency code | `INR` |
| `DEFAULT_DAILY_BUDGET` | Initial daily budget value | `100` |
| `CANTEEN_API_BASE_URL` | Optional backend URL for live menu sync | *(empty — uses built-in menu)* |
| `CANTEEN_API_KEY` | Optional API key placeholder | *(never commit real keys)* |
| `ANALYTICS_WRITE_KEY` | Optional analytics placeholder | *(leave blank if unused)* |

To supply runtime overrides during deployment, define `window.__CANTEEN_CONFIG__` before loading `js/config.js`.

---

## How Balance Score Works (0–100)

| Factor | Weight | Details |
| --- | --- | --- |
| **Protein Adequacy** | 32 pts | Compares meal protein against the proportional daily target |
| **Calorie Alignment** | 24 pts | Rewards staying close to the target kcal for selected meal slots (or lower in *Light & Lean* mode) |
| **Food-Group Diversity** | 22 pts | Encourages grains, protein, vegetables, dairy, fruit, and fiber |
| **Budget Efficiency** | 14 pts | Balances staying within budget and maximizing value (or savings) |
| **Dish Variety** | 8 pts | Rewards distinct dishes across slots |

---

## Deploying to GitHub Pages

1. Open the repository **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`, then click **Save**.
4. Your live app will be available at `https://tapendrapandey9999.github.io/webdevelopmentskill/`.

---

## Disclaimer

Menu prices and nutritional values (calories, protein, carbs, fat, fiber) are approximate estimates for typical Indian university canteen servings and are intended for educational and budgeting guidance only.
