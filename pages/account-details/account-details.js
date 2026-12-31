// One account: balance, schedule and payments.
import { today, money, formatDate } from '../../shared/format.js';
import { view } from '../../shared/views.js';
import { save } from '../../shared/database.js';
import { total, paid, remaining, schedule } from '../../shared/calculations.js';
import { accountRef, updateAccount, addPayment } from '../../shared/store.js';
import { scheduleStatus } from '../../shared/schedule-status.js';
import { state, render } from '../../shared/state.js';
import { openAccountForm } from '../account-form/account-form.js';
import { openPayForm } from '../payment-form/payment-form.js';
import { shareReminders } from './reminders.js';

function scheduleRow(installment, account) {
  const [root, part] = view('schedule-row');
  part.label.textContent = installment.number + '. ' + formatDate(installment.due);
  part.amount.textContent = money(account.monthly);
  part.status.replaceWith(scheduleStatus(installment, account));
  return root;
}

function paymentRow(account, payment) {
  const [root, part] = view('payment-row');
  part.amount.textContent = money(payment.amount);
  part.date.textContent = formatDate(payment.date);
  part.remove.setAttribute('aria-label', 'Remove payment of ' + money(payment.amount) + ' on ' + formatDate(payment.date));
  part.remove.onclick = () => removePayment(account, payment);
  return root;
}

export function detailsScreen(account) {
  const rows = schedule(account);
  const next = rows.find(i => i.left > 0);
  const payments = [...account.payments].sort((a, b) => b.date.localeCompare(a.date));

  const [root, part] = view('account-details');
  part.back.onclick = () => history.back();
  part.edit.onclick = () => openAccountForm(account);
  part.name.textContent = account.name;
  part.heading.textContent = next ? 'Remaining balance' : 'Paid off';
  part.balance.textContent = money(remaining(account));
  part.paidOf.textContent = money(paid(account)) + ' paid of ' + money(total(account));
  part.progress.max = total(account);
  part.progress.value = paid(account);
  part.monthly.textContent = money(account.monthly);
  part.monthsLeft.textContent = rows.filter(i => i.left > 0).length + ' of ' + account.months;
  part.lastDue.textContent = formatDate(rows[rows.length - 1].due);
  if (account.note) part.note.textContent = account.note;
  else part.note.remove();

  if (next) {
    part.payNext.textContent = 'Mark ' + formatDate(next.due) + ' as paid (' + money(next.left) + ')';
    part.payNext.onclick = event => {
      event.currentTarget.disabled = true; // a double tap must not pay two months
      if (!addPayment(account, next.left, today())) render();
    };
    part.payOther.onclick = () => openPayForm(next.left);
    part.reminders.onclick = () => shareReminders(account);
  } else {
    part.actions.remove();
  }

  part.schedule.append(...rows.map(i => scheduleRow(i, account)));
  if (payments.length) {
    part.historyTitle.textContent = 'Payment history (' + payments.length + ')';
    part.payments.append(...payments.map(p => paymentRow(account, p)));
  } else {
    part.history.remove();
  }
  part.delete.onclick = () => deleteAccount(account);
  return [root];
}

function removePayment(account, payment) {
  if (!confirm('Remove this payment of ' + money(payment.amount) + '?')) return;
  updateAccount(account.id, { payments: state.fb.arrayRemove(payment) });
}

function deleteAccount(account) {
  if (!confirm('Delete ' + account.name + ' and its payment history? This can’t be undone.')) return;
  if (save(() => state.fb.deleteDoc(accountRef(account.id)))) history.back();
}
