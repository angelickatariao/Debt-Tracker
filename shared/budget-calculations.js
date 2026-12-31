// Income and expenses for a month. Amounts are whole centavos.
// Each item: { id, kind: 'income' | 'expense', name, amount, month: '2027-01', every, end? }
// `every` repeats it monthly from `month`, up to and including `end` if it has one.
// An expense can also have `paid`: the months it has been paid for.
import { sum, addMonths } from './format.js';
import { schedule } from './calculations.js';

export const shiftMonth = (month, count) => addMonths(month + '-01', count).slice(0, 7);

export const isPaid = (item, month) => !!item.paid?.includes(month);

export const inMonth = (item, month) => item.every
  ? month >= item.month && (!item.end || month <= item.end)
  : month === item.month;

// Every debt payment that falls in the month, whether or not it has been paid.
export const debtsIn = (accounts, month) => accounts
  .flatMap(account => schedule(account).filter(i => i.due.slice(0, 7) === month).map(i => ({ account, ...i })))
  .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));

// Money carried from an earlier month (id 'carry-2027-01') can't be more than that month
// still has left, so it shrinks or disappears when its income is changed or deleted.
export function itemsIn(items, accounts, month) {
  return items.filter(i => inMonth(i, month)).flatMap(item => {
    const from = item.id.startsWith('carry-') ? item.id.slice(6) : '';
    if (!from || from >= item.month) return [item];
    const amount = Math.min(item.amount, budgetFor(items, accounts, from).left);
    return amount > 0 ? [{ ...item, amount }] : [];
  });
}

export function budgetFor(items, accounts, month) {
  const active = itemsIn(items, accounts, month).sort((a, b) => a.name.localeCompare(b.name));
  const incomes = active.filter(i => i.kind === 'income');
  const expenses = active.filter(i => i.kind === 'expense');
  const debts = debtsIn(accounts, month);
  const income = sum(incomes.map(i => i.amount));
  const spent = sum(expenses.map(i => i.amount));
  const debt = sum(debts.map(i => i.account.monthly));
  return { incomes, expenses, debts, income, spent, debt, left: income - spent - debt };
}

export function isBudgetItem(i) {
  const month = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  return !!i && typeof i.id === 'string' && (i.kind === 'income' || i.kind === 'expense') && typeof i.name === 'string' &&
    Number.isSafeInteger(i.amount) && i.amount > 0 && month(i.month) && typeof i.every === 'boolean' &&
    (i.category == null || typeof i.category === 'string') && (i.end == null || month(i.end)) && (i.paid == null || (Array.isArray(i.paid) && i.paid.every(month)));
}

// The same totals for a date range. Debt payments are those due between the dates. Income and
// expenses have no day, so each month the range touches is counted in full.
// Each income or expense is listed once: { item, amount (all months), months, month (the first) }.
export function budgetBetween(items, accounts, { from, to }) {
  const found = new Map();
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = shiftMonth(month, 1)) {
    for (const item of itemsIn(items, accounts, month)) {
      // Money carried from a month inside the range is already counted there.
      if (item.id.startsWith('carry-') && item.id.slice(6) >= from.slice(0, 7)) continue;
      const entry = found.get(item.id) || { item, amount: 0, months: 0, month };
      entry.amount += item.amount;
      entry.months++;
      found.set(item.id, entry);
    }
  }
  const list = kind => [...found.values()].filter(e => e.item.kind === kind).sort((a, b) => a.item.name.localeCompare(b.item.name));
  const incomes = list('income');
  const expenses = list('expense');
  const debts = accounts.flatMap(account => schedule(account).filter(i => i.due >= from && i.due <= to).map(i => ({ account, ...i })))
    .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));
  const income = sum(incomes.map(e => e.amount));
  const spent = sum(expenses.map(e => e.amount));
  const debt = sum(debts.map(i => i.account.monthly));
  return { incomes, expenses, debts, income, spent, debt, left: income - spent - debt };
}

// What an expense can be filed under. Older expenses have none and count as Other.
export const OTHER = 'Other'; // always there, and last
const DEFAULTS = {
  expense: ['Food', 'Bills', 'Rent', 'Transport', 'Health', 'Education', 'Shopping'],
  income: ['Salary', 'Business', 'Side job', 'Allowance'],
  debt: ['Loan', 'Credit card', 'Installment']
};
// Where each kind's list is saved. The expense one keeps its first name.
export const LIST_KEY = { expense: 'names', income: 'income', debt: 'debt' };
// `saved` holds the person's own lists, or null while they use the starting ones.
export const categoryList = (saved, kind) => [...(saved?.[LIST_KEY[kind]] || DEFAULTS[kind]).filter(n => n !== OTHER), OTHER];
export const categoryOf = item => item.category || OTHER;
