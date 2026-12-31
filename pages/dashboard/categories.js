// The expenses of the month or date range, added up by category, biggest first.
import { sum } from '../../shared/format.js';
import { collapsible } from '../../shared/ui.js';
import { view } from '../../shared/views.js';
import { categoryOf } from '../../shared/budget-calculations.js';
import { colorOf } from './breakdown.js';
import { shown } from '../../shared/privacy.js';

// `expenses` are items, or for a date range { item, amount } totals.
export function categoryCard(expenses, colors) {
  const totals = new Map();
  for (const entry of expenses) {
    const category = categoryOf(entry.item || entry);
    totals.set(category, (totals.get(category) || 0) + entry.amount);
  }
  const all = sum([...totals.values()]);
  const [root, part] = view('categories');
  collapsible(part.toggle, part.body, 'closedCategories');
  part.rows.append(...[...totals].sort((a, b) => b[1] - a[1]).map(([category, amount]) => {
    const [row, item] = view('category-row');
    item.name.textContent = category;
    item.amount.textContent = shown(amount);
    item.percent.textContent = Math.round(amount / all * 100) + '%';
    item.fill.style.background = colorOf(colors, category);
    item.fill.style.width = amount / all * 100 + '%';
    return row;
  }));
  return root;
}
