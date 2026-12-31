// Calendar reminders for an account's due dates.
import { today, money } from '../../shared/format.js';
import { unpaid } from '../../shared/calculations.js';
import { shareFile } from '../../shared/share-file.js';

// One 9 AM event per unpaid month, with alerts a day before and at the time.
function calendarFile(account) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const title = ('SUMMARY:Pay ' + account.name + ' – ').replace(/([\\;,])/g, '\\$1').replace('SUMMARY\\:', 'SUMMARY:');
  const fold = text => Array.from(text).join('').match(/.{1,18}/gsu).join('\r\n ');
  const alarm = trigger => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Payment reminder', 'TRIGGER:' + trigger, 'END:VALARM'];
  const now = today();
  const events = unpaid(account).filter(i => i.due >= now).flatMap(i => {
    const day = i.due.replace(/-/g, '');
    return ['BEGIN:VEVENT', 'UID:' + account.id + '-' + i.number + '@debt-tracker', 'DTSTAMP:' + stamp,
      'DTSTART:' + day + 'T090000', 'DTEND:' + day + 'T091500',
      fold(title + money(i.left).replace(/,/g, '\\,')),
      ...alarm('-P1D'), ...alarm('PT0S'), 'END:VEVENT'];
  });
  return events.length
    ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Debt Tracker//EN', ...events, 'END:VCALENDAR', ''].join('\r\n')
    : null;
}

export function shareReminders(account) {
  const text = calendarFile(account);
  if (!text) return alert('This account has no upcoming due dates.');
  shareFile('payment-reminders.ics', 'text/calendar', text);
}
