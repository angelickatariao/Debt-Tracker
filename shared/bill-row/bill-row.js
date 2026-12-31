// One bill row, shown under Due soon and Monthly due.
import { plural, sum, today, money, longDate } from '../format.js';
import { view } from '../views.js';
import { ask } from '../confirm/confirm.js';
import { unpaid, findAccount, remaining } from '../calculations.js';
import { addPayment } from '../store.js';
import { openAccount } from '../navigation.js';
import { scheduleStatus } from '../schedule-status.js';
import { render } from '../state.js';

// Payments cover the oldest unpaid month first, so marking a month also pays any before it.
async function markPaid(installment, button) {
  const { account, number } = installment;
  const owed = unpaid(account).filter(i => i.number <= number);
  const amount = sum(owed.map(i => i.left));
  const earlier = owed.length - 1;
  const also = earlier ? ' This includes ' + plural(earlier, 'earlier unpaid month') + '.' : '';
  const message = 'Record ' + money(amount) + ' paid today for ' + account.name + '.' + also;
  if (!await ask({ title: 'Mark as paid?', message, action: 'Mark as paid' })) return;
  // It may have been paid or deleted on another device while the question was open.
  const current = findAccount(account.id);
  if (!current || remaining(current) < amount) return render();
  button.disabled = true; // a double tap must not pay twice
  if (!addPayment(account, amount, today())) render();
}

export function billRow(installment) {
  const [root, part] = view('bill-row');
  part.open.onclick = () => openAccount(installment.account.id);
  part.name.textContent = installment.account.name;
  part.number.textContent = installment.number + '/' + installment.account.months + ' payment';
  part.amount.textContent = money(installment.account.monthly);
  part.due.textContent = longDate(installment.due);
  if (installment.left) part.status.replaceWith(scheduleStatus(installment, installment.account));
  else part.status.remove();
  if (installment.left) part.paid.remove();
  else part.pay.remove();
  part.pay.onclick = event => markPaid(installment, event.target);
  return root;
}
