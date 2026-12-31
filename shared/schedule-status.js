// The "Paid" or "Overdue" label of one month. A month not due yet has none.
import { today, money } from './format.js';
import { el } from './ui.js';

export function scheduleStatus(installment, account) {
  if (installment.left === 0) return el('span', { class: 'muted' }, '✓ Paid');
  const partly = installment.left < account.monthly ? ' (' + money(installment.left) + ' left)' : '';
  if (installment.due < today()) return el('span', { class: 'late' }, 'Overdue' + partly);
  if (installment.due === today()) return el('span', { class: 'late' }, 'Due today' + partly);
  return el('span', { class: 'muted' }, partly ? 'Partly paid' + partly : '');
}
