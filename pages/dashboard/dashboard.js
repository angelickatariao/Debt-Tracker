// The first screen: the two sections and a pie chart.
import { sum, today, money, formatDate } from '../../shared/format.js';
import { $, showDialog, collapsible } from '../../shared/ui.js';
import { signOutNow } from '../../shared/auth.js';
import { dueSoon } from '../../shared/due-soon.js';
import { byCategory, categoryColors } from './breakdown.js';
import { categoryCard } from './categories.js';
import { summaryCard } from './summary.js';
import { view } from '../../shared/views.js';
import { periodFilter, rangeProblem } from '../../shared/period-filter/period-filter.js';
import { remaining, schedule } from '../../shared/calculations.js';
import { budgetFor, budgetBetween } from '../../shared/budget-calculations.js';
import { shown, amountsHidden, eyeButton } from '../../shared/privacy.js';
import { openSection } from '../../shared/navigation.js';
import { state, render } from '../../shared/state.js';

// Checked to stay apart for colorblind readers. The legend names every slice too.
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
const OTHER = '#8a958e';
const LEFT = '#cfe3d5'; // pale, so what is left stands apart from the categories

let picked = null; // month picked in the filter, like '2027-01'; null means this month
let dates = null;  // { from, to } when the filter shows a date range instead

// Where the income of a month or date range goes.
function incomeChart(budget, colors) {
  return {
    title: 'Where your income goes',
    subtitle: budget.income ? '' : 'No income entered for this ' + (dates ? 'range.' : 'month.'),
    center: budget.income ? { label: 'Income', value: shown(budget.income) } : null,
    short: budget.income && budget.left < 0 ? 'Your bills are ' + (amountsHidden() ? '' : money(-budget.left) + ' ') + 'more than your income.' : '',
    slices: [
      ...byCategory(budget, colors),
      { label: 'Left', value: Math.max(0, budget.left), color: LEFT }
    ]
  };
}

// How the remaining debt is split. Small accounts are grouped so the chart stays readable.
function debtChart() {
  const owed = state.accounts.map(a => ({ label: a.name, value: remaining(a) })).filter(a => a.value > 0)
    .sort((a, b) => b.value - a.value);
  const slices = owed.slice(0, COLORS.length).map((a, i) => ({ ...a, color: COLORS[i] }));
  const rest = owed.slice(COLORS.length);
  if (rest.length) slices.push({ label: 'Other', value: sum(rest.map(a => a.value)), color: OTHER });
  return {
    title: 'Debt by account',
    subtitle: 'Remaining ' + shown(sum(owed.map(a => a.value))) + '. Add income in Budget to see where it goes.',
    short: '',
    slices
  };
}

function shape(tag, attributes, label) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
  title.textContent = label; // shown when the pointer rests on the slice
  node.append(title);
  return node;
}

// A hole in the middle of the pie, with the whole amount written in it.
function drawCenter(svg, { label, value }) {
  const write = (text, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    for (const [key, v] of Object.entries(attributes)) node.setAttribute(key, v);
    node.textContent = text;
    return node;
  };
  const hole = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  hole.setAttribute('r', 66);
  hole.setAttribute('class', 'hole');
  const size = Math.min(20, Math.floor(200 / value.length)); // long amounts get smaller
  svg.append(hole, write(label, { y: -8, class: 'hole-label' }), write(value, { y: 16, class: 'hole-value', 'font-size': size }));
}

// Slices start at the top and go clockwise.
function drawPie(svg, slices, total) {
  let done = 0;
  const point = share => [100 * Math.sin(share * 2 * Math.PI), -100 * Math.cos(share * 2 * Math.PI)].map(n => n.toFixed(3)).join(' ');
  for (const slice of slices) {
    const share = slice.value / total;
    const label = slice.label + ': ' + shown(slice.value);
    svg.append(slices.length === 1
      ? shape('circle', { r: 100, fill: slice.color }, label)
      : shape('path', { d: 'M0 0 L' + point(done) + ' A100 100 0 ' + (share > 0.5 ? 1 : 0) + ' 1 ' + point(done + share) + ' Z', fill: slice.color }, label));
    done += share;
  }
}

function chartCard(chart, monthly) {
  const [root, part] = view('dashboard-chart');
  const slices = chart.slices.filter(s => s.value > 0);
  const total = sum(slices.map(s => s.value));
  const notes = [chart.subtitle];
  if (monthly && dates) notes.push(formatDate(dates.from) + ' – ' + formatDate(dates.to) + '. Income and expenses count each month in full.');

  part.title.textContent = chart.title;
  part.subtitle.textContent = total ? notes.filter(Boolean).join(' ') : 'Nothing to show for this ' + (dates ? 'range.' : 'month.');
  part.subtitle.hidden = !part.subtitle.textContent;
  part.short.textContent = chart.short;
  part.short.hidden = !chart.short;
  eyeButton(part.eye, part.slash);
  collapsible(part.toggle, part.body, 'closedPie');

  if (!total) {
    part.pie.remove();
    part.legend.remove();
    return root;
  }
  part.pie.setAttribute('aria-label', chart.title + '. The amounts are listed below.');
  drawPie(part.pie, slices, total);
  if (chart.center) {
    drawCenter(part.pie, chart.center);
    part.pie.setAttribute('aria-label', chart.title + '. ' + chart.center.label + ' ' + chart.center.value + '. The amounts are listed below.');
  }
  // Without income there is nothing "left" to list.
  const listed = monthly && !chart.center ? slices : chart.slices;
  part.legend.append(...listed.map(slice => {
    const [row, item] = view('legend-row');
    item.swatch.style.background = slice.color;
    item.label.textContent = slice.label;
    item.amount.textContent = shown(slice.value);
    item.percent.textContent = Math.round(slice.value / total * 100) + '%';
    return row;
  }));
  return root;
}

export function dashboardScreen() {
  const [root, part] = view('dashboard');
  part.debts.onclick = () => openSection('debts');
  part.budget.onclick = () => openSection('budget');
  part.backup.onclick = () => showDialog($('#backup-dialog'));
  part.signOut.onclick = signOutNow;
  if (state.accounts.length) part.due.replaceWith(dueSoon('Overdue and due soon'));
  else part.due.remove();

  // Until some income is entered, there is no period to choose: show how the debt is split.
  const monthly = state.budgetStatus === 'ready' && state.budget.some(i => i.kind === 'income');
  if (!monthly) {
    part.filter.remove();
    const chart = debtChart();
    if (chart.slices.length) {
      part.empty.remove();
      part.results.replaceWith(chartCard(chart, false));
    } else {
      part.results.remove();
      part.emptyText.textContent = 'Add a debt or your income to see a chart here.';
    }
    return [root];
  }
  part.empty.remove();

  const month = picked || today().slice(0, 7);
  // Only the chart is redrawn when a date changes, so typing a date isn't interrupted.
  const results = part.results;
  const showResults = () => {
    const problem = rangeProblem(dates);
    if (problem) {
      const [card, chart] = view('dashboard-chart');
      chart.title.textContent = 'Where your income goes';
      chart.subtitle.textContent = problem;
      for (const name of ['eye', 'pie', 'legend', 'short']) chart[name].remove();
      return results.replaceChildren(card);
    }
    const budget = dates ? budgetBetween(state.budget, state.accounts, dates) : budgetFor(state.budget, state.accounts, month);
    // The six months end with the month picked, or the last month of the date range.
    const colors = categoryColors();
    results.replaceChildren(chartCard(incomeChart(budget, colors), true));
    if (budget.expenses.length) results.append(categoryCard(budget.expenses, colors));
    results.append(summaryCard(dates ? dates.to.slice(0, 7) : month, colors));
  };

  // The years of every debt payment and budget item, this year and the next.
  const years = [today(), ...state.accounts.flatMap(a => schedule(a).map(i => i.due)), ...state.budget.map(i => i.month)]
    .map(date => Number(date.slice(0, 4)));
  years.push(Number(today().slice(0, 4)) + 1);
  part.filter.replaceWith(periodFilter({
    month, range: dates, years,
    onPick: (m, range) => { picked = m; dates = range; render(); },
    onDates: () => showResults()
  }).root);
  showResults();
  return [root];
}
