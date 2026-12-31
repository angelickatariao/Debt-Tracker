// What is owed, paid and due. Amounts are whole centavos so sums are never off.
// Each account: { id, name, monthly, first, months, note?, payments: [{ id, amount, date }] }

import { sum, addMonths } from './format.js';
import { state } from './state.js';

export const total = a => a.monthly * a.months;
export const paid = a => sum(a.payments.map(p => p.amount));
export const remaining = a => Math.max(0, total(a) - paid(a)); // two devices could both pay the same month
export const findAccount = id => state.accounts.find(a => a.id === id);
// Payments cover the oldest unpaid month first.
export function schedule(account) {
  let money = paid(account);
  return Array.from({ length: account.months }, (_, i) => {
    const covered = Math.min(money, account.monthly);
    money -= covered;
    return { number: i + 1, due: addMonths(account.first, i), left: account.monthly - covered };
  });
}

export const unpaid = account => schedule(account).filter(i => i.left > 0);
export function isAccount(a) {
  const amount = n => Number.isSafeInteger(n) && n > 0 && n <= 99999999999999;
  const date = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);
  return !!a && typeof a.id === 'string' && typeof a.name === 'string' && amount(a.monthly) && date(a.first) &&
    Number.isInteger(a.months) && a.months >= 1 && a.months <= 999 && Array.isArray(a.payments) &&
    (a.note == null || typeof a.note === 'string') && (a.category == null || typeof a.category === 'string') &&
    a.payments.every(p => p && typeof p.id === 'string' && amount(p.amount) && date(p.date));
}
