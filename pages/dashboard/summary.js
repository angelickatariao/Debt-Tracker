// Income against spending (debt payments and expenses, by category) for six months.
import { el, collapsible } from '../../shared/ui.js';
import { byCategory } from './breakdown.js';
import { view } from '../../shared/views.js';
import { budgetFor, shiftMonth } from '../../shared/budget-calculations.js';
import { shown, amountsHidden } from '../../shared/privacy.js';
import { state } from '../../shared/state.js';

const name = (month, style) => new Date(month.slice(0, 4), month.slice(5) - 1, 1).toLocaleDateString('en-PH', style);
const short = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1 });

function svg(tag, attributes, text = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.textContent = text;
  return node;
}

// The next round number above the largest amount, so the scale is easy to read.
function scaleTop(centavos) {
  const unit = 10 ** Math.floor(Math.log10(centavos));
  return [1, 2, 2.5, 5, 10].find(step => step * unit >= centavos) * unit;
}

// A bar with rounded top corners that stands on the baseline.
function bar(x, height, series, label) {
  const r = Math.min(4, height);
  const node = svg('path', { class: series, d: `M${x} 148 v${r - height} q0 ${-r} ${r} ${-r} h${14 - 2 * r} q${r} 0 ${r} ${r} v${height - r} z` });
  node.append(svg('title', {}, label)); // shown when the pointer rests on the bar
  return node;
}

// `end` is the last month shown, like '2027-01'.
// The spending bar: one segment per category, stacked, with a small gap between them.
function stack(x, parts, top, when) {
  let y = 148;
  return parts.map((p, i) => {
    const height = p.value / top * 134;
    const gap = i && height > 3 ? 1.5 : 0;
    const label = when + ' ' + p.label + ': ' + shown(p.value);
    const node = i === parts.length - 1
      ? bar(x, height - gap, '', label)
      : svg('rect', { x, y: y - height, width: 14, height: height - gap });
    if (i === parts.length - 1) node.setAttribute('transform', `translate(0 ${y - 148 - gap})`);
    else node.append(svg('title', {}, label));
    node.style.fill = p.color;
    y -= height;
    return node;
  });
}

export function summaryCard(end, colors) {
  const months = Array.from({ length: 6 }, (_, i) => {
    const month = shiftMonth(end, i - 5);
    const budget = budgetFor(state.budget, state.accounts, month);
    return { month, income: budget.income, spending: budget.debt + budget.spent, left: budget.left, parts: byCategory(budget, colors) };
  });
  const [root, part] = view('summary');
  collapsible(part.toggle, part.body, 'closedMonths');
  part.subtitle.textContent = name(months[0].month, { month: 'short', year: 'numeric' }) + ' – ' + name(end, { month: 'short', year: 'numeric' });

  const top = scaleTop(Math.max(100, ...months.flatMap(m => [m.income, m.spending])));
  for (const share of [0, 0.5, 1]) {
    const y = 148 - share * 134;
    part.bars.append(svg('line', { class: 'grid', x1: 44, x2: 320, y1: y, y2: y }));
    if (!amountsHidden()) part.bars.append(svg('text', { class: 'scale', x: 40, y: y + 4 }, short.format(top * share / 100)));
  }
  months.forEach((m, i) => {
    const middle = 44 + 46 * i + 23;
    const when = name(m.month, { month: 'long', year: 'numeric' });
    if (m.income) part.bars.append(bar(middle - 15, m.income / top * 134, 'income', when + ' income: ' + shown(m.income)));
    part.bars.append(...stack(middle + 1, m.parts, top, when));
    part.bars.append(svg('text', { class: 'month', x: middle, y: 164 }, name(m.month, { month: 'short' })));
  });

  // The key names every category that shows up in these months.
  const seen = new Map(months.flatMap(m => m.parts).map(p => [p.label, p.color]));
  part.key.append(...[...colors.keys(), 'Other'].filter(c => seen.has(c)).map(c => {
    const swatch = el('span', { class: 'swatch' });
    swatch.style.background = seen.get(c);
    return el('span', {}, swatch, c);
  }));

  part.rows.append(...months.map(m => el('tr', {},
    el('th', { scope: 'row' }, name(m.month, { month: 'short' })),
    el('td', {}, shown(m.income)),
    el('td', {}, shown(m.spending)),
    el('td', { class: m.left < 0 ? 'late' : '' }, (m.left < 0 ? '− ' : '') + shown(Math.abs(m.left))))));
  return root;
}
