// The budget: what is left of one month's income after debts and expenses.
import { sum, today, money, formatDate, plural } from '../../shared/format.js';
import { el } from '../../shared/ui.js';
import { view } from '../../shared/views.js';
import { periodFilter, rangeProblem } from '../../shared/period-filter/period-filter.js';
import { budgetFor, budgetBetween, shiftMonth, isPaid, categoryOf } from '../../shared/budget-calculations.js';
import { shown, amountsHidden, eyeButton } from '../../shared/privacy.js';
import { schedule } from '../../shared/calculations.js';
import { ask } from '../../shared/confirm/confirm.js';
import { setPaid } from '../../shared/budget-store.js';
import { openAccount } from '../../shared/navigation.js';
import { backLink } from '../../shared/back-link.js';
import { state, render } from '../../shared/state.js';
import { openBudgetForm } from '../budget-form/budget-form.js';

let picked = null; // month picked in the filter, like '2027-01'; null means this month
let dates = null;  // { from, to } when the filter shows a date range instead

const monthName = month => new Date(month.slice(0, 4), month.slice(5) - 1, 1).toLocaleDateString('en-PH', { month: 'long' });

function row(name, detail, amount, onclick) {
  const [root, part] = view('budget-row');
  part.name.textContent = name;
  part.detail.textContent = detail;
  part.amount.textContent = shown(amount);
  part.open.onclick = onclick;
  part.pay.remove();
  return root;
}

async function togglePaid(item, month, amount) {
  const paid = !isPaid(item, month);
  const what = money(amount) + ' for ' + item.name + ', ' + monthName(month) + ' ' + month.slice(0, 4);
  const sure = await ask(paid
    ? { title: 'Mark as paid?', message: 'Record ' + what + ', as paid.', action: 'Mark as paid' }
    : { title: 'Mark as unpaid?', message: what + ', will show as not paid yet.', action: 'Mark as unpaid' });
  if (sure && state.budget.some(i => i.id === item.id)) setPaid(item.id, month, paid);
}

// Expenses of one month get a Mark as paid button beside them.
function expenseRow(entry) {
  const { item, amount, month } = entry;
  const [root, part] = view('budget-row');
  part.item.classList.add('due', 'expense');
  part.name.textContent = item.name;
  part.detail.textContent = categoryOf(item) + ' · ' + (item.every ? 'Every month' : 'This month only');
  part.amount.textContent = shown(amount);
  part.open.onclick = () => openBudgetForm(item.kind, month, item);
  const paid = isPaid(item, month);
  (paid ? part.mark : part.paid).remove();
  part.paid.setAttribute('aria-label', item.name + ' is paid. Tap to undo.');
  part.paid.onclick = part.mark.onclick = () => togglePaid(item, month, amount);
  return root;
}

function section(title, total, rows, nothing, still) {
  const [root, part] = view('budget-section');
  part.title.textContent = title;
  part.total.textContent = shown(total);
  part.still.hidden = !still;
  part.still.textContent = still || '';
  if (rows.length) part.list.append(...rows);
  else part.list.replaceWith(el('div', { class: 'empty' }, el('p', { class: 'muted' }, nothing)));
  return root;
}

// entry: { item, amount, months, month } — one month's item, or its total over a date range.
function itemRow({ item, amount, months, month }) {
  let detail = item.every ? 'Every month' : 'This month only';
  if (dates) detail = item.every ? 'Every month · ' + plural(months, 'month') : 'Once · ' + monthName(month) + ' ' + month.slice(0, 4);
  if (item.kind === 'expense') detail = categoryOf(item) + ' · ' + detail;
  return row(item.name, detail, amount, () => openBudgetForm(item.kind, month, item));
}

const debtRow = i => row(i.account.name, 'From your debts · ' + (i.left ? 'due ' + formatDate(i.due) : '✓ paid'),
  i.account.monthly, () => openAccount(i.account.id));

// The leftover becomes a one-time income next month. One per month, so tapping again changes it.
function carryButton(button, text, month, left) {
  const next = shiftMonth(month, 1);
  const id = 'carry-' + month;
  const carried = state.budget.find(i => i.id === id);
  const nextName = monthName(next);
  button.hidden = left <= 0;
  text.hidden = !carried || left <= 0;
  button.textContent = (carried ? 'Change amount carried to ' : 'Carry to ') + nextName;
  if (carried) text.textContent = 'Carried to ' + nextName + ': ' + shown(Math.min(carried.amount, left));
  button.onclick = () => {
    const draft = { id, name: 'Left from ' + monthName(month), month: next, every: false };
    draft.amount = left;
    openBudgetForm('income', next, carried, carried ? { amount: left } : draft);
  };
}

function note({ income, debt, spent, left }) {
  if (left < 0) {
    if (!income) return 'Add your income to see what is left.';
    return amountsHidden() ? 'Your bills are more than your income.' : 'Your bills are ' + money(-left) + ' more than your income.';
  }
  return income ? Math.round((debt + spent) / income * 100) + '% of your income is already spoken for' : 'Nothing to count yet.';
}

function stillToPay(expenses, month) {
  if (!expenses.length) return '';
  const left = sum(expenses.filter(e => !isPaid(e.item, month)).map(e => e.amount));
  return left ? 'Still to pay: ' + shown(left) : 'All paid';
}

function results(month) {
  const [root, part] = view('budget-results');
  let budget;
  if (dates) {
    budget = budgetBetween(state.budget, state.accounts, dates);
  } else {
    const one = budgetFor(state.budget, state.accounts, month);
    const entry = item => ({ item, amount: item.amount, months: 1, month });
    budget = { ...one, incomes: one.incomes.map(entry), expenses: one.expenses.map(entry) };
  }

  const when = dates ? 'in this range' : 'this month';
  const debts = () => section('Debt payments', budget.debt, budget.debts.map(debtRow), 'No debt payment is due ' + when + '.');
  if (!state.budget.length) {
    part.summary.remove();
    part.sections.replaceWith(debts());
    return root;
  }

  part.empty.remove();
  const short = budget.left < 0;
  const spoken = budget.debt + budget.spent;
  part.heading.textContent = short ? (dates ? 'Short in this range' : 'Short this month') : 'Left after bills';
  part.left.textContent = (short ? '− ' : '') + shown(Math.abs(budget.left));
  part.left.classList.toggle('short', short);
  part.progress.classList.toggle('short', short);
  part.progress.max = budget.income || spoken || 1;
  part.progress.value = Math.min(spoken, part.progress.max);
  part.note.textContent = note(budget);
  part.rangeNote.hidden = !dates;
  part.income.textContent = shown(budget.income);
  part.debt.textContent = '− ' + shown(budget.debt);
  part.spent.textContent = '− ' + shown(budget.spent);
  eyeButton(part.eye, part.slash);
  // Carrying money over is from one month to the next.
  if (dates) {
    part.carry.remove();
    part.carried.remove();
  } else {
    carryButton(part.carry, part.carried, month, budget.left);
  }
  part.sections.replaceWith(
    section('Income', budget.income, budget.incomes.map(itemRow), 'No income for ' + when + '.'),
    debts(),
    dates
      ? section('Expenses', budget.spent, budget.expenses.map(itemRow), 'No expenses for ' + when + '.')
      : section('Expenses', budget.spent, budget.expenses.map(expenseRow), 'No expenses for ' + when + '.', stillToPay(budget.expenses, month)));
  return root;
}

export function budgetScreen() {
  if (state.budgetStatus !== 'ready') {
    const [title, text] = state.budgetStatus === 'error'
      ? ['Your budget couldn’t be loaded', 'Check the database rules allow your budget, then reopen the app.']
      : ['Loading your budget…', 'If this stays, check your internet connection.'];
    return [backLink(), el('div', { class: 'empty' }, el('p', { class: 'name' }, title), el('p', { class: 'muted' }, text))];
  }

  const month = picked || today().slice(0, 7);
  const [root, part] = view('budget');

  // In a date range, something new starts in the first month of the range.
  const add = kind => () => openBudgetForm(kind, dates?.from ? dates.from.slice(0, 7) : month);
  part.addIncome.onclick = add('income');
  part.addExpense.onclick = add('expense');

  // Only the results are redrawn when a date changes, so typing a date isn't interrupted.
  const box = part.results;
  const showResults = () => {
    const problem = rangeProblem(dates);
    box.replaceChildren(problem ? el('div', { class: 'empty' }, el('p', { class: 'muted' }, problem)) : results(month));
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
  return [backLink(), root];
}
