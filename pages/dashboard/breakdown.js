// Spending (debt payments and expenses) split by category, with one color per category
// that is the same in every dashboard chart.
import { categoryOf, OTHER } from '../../shared/budget-calculations.js';
import { state } from '../../shared/state.js';

// Checked to stay apart for colorblind readers, in this order. Income keeps the violet.
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#ec4647'];
const GRAY = '#8a958e';

function add(totals, category, amount) {
  totals.set(category, (totals.get(category) || 0) + amount);
}

// The biggest categories of everything saved get the colors, so they don't change when
// another month is picked. The rest share Other.
export function categoryColors() {
  const totals = new Map();
  for (const a of state.accounts) add(totals, categoryOf(a), a.monthly * a.months);
  for (const i of state.budget) if (i.kind === 'expense') add(totals, categoryOf(i), i.amount * (i.every ? 12 : 1));
  totals.delete(OTHER);
  const ranked = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, COLORS.length);
  return new Map(ranked.map(([category], i) => [category, COLORS[i]]));
}

export const colorOf = (colors, category) => colors.get(category) || GRAY;

// `budget` is one month's, or a date range's. Returns [{ label, value, color }] for what was spent.
export function byCategory(budget, colors) {
  const totals = new Map();
  const put = (item, amount) => {
    const category = categoryOf(item);
    add(totals, colors.has(category) ? category : OTHER, amount);
  };
  for (const debt of budget.debts) put(debt.account, debt.account.monthly);
  for (const entry of budget.expenses) put(entry.item || entry, entry.amount);
  return [...colors.keys(), OTHER].filter(c => totals.has(c))
    .map(c => ({ label: c, value: totals.get(c), color: colorOf(colors, c) }));
}
