// Numbers, money and dates.


export const sum = numbers => numbers.reduce((a, b) => a + b, 0);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

export function iso(year, month, day) {
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

export function today() {
  const d = new Date();
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

// A loan that starts on the 31st is due on the last day of shorter months.
export function addMonths(date, count) {
  const [y, m, d] = date.split('-').map(Number);
  const index = y * 12 + (m - 1) + count;
  const year = Math.floor(index / 12);
  const month = index % 12 + 1;
  return iso(year, month, Math.min(d, new Date(year, month, 0).getDate()));
}
const pesos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
export const money = centavos => pesos.format(centavos / 100);

export function formatDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

// MM/dd/yyyy, like 01/05/2027
// Like 'December 05, 2026'.
export const longDate = date => new Date(date.slice(0, 4), date.slice(5, 7) - 1, date.slice(8, 10))
  .toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
export const numericDate = date => date.slice(5, 7) + '/' + date.slice(8, 10) + '/' + date.slice(0, 4);

// Reads 1/5/2027 or 01052027. Returns '2027-01-05', or '' if it isn't a real date.
export function parseDate(text) {
  const match = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) || text.trim().match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!match) return '';
  const [month, day, year] = match.slice(1).map(Number);
  const real = year >= 1900 && month >= 1 && month <= 12 && day >= 1 && day <= new Date(year, month, 0).getDate();
  return real ? iso(year, month, day) : '';
}

// Accepts 2500, 2,500 and 2,500.50. Returns centavos, or null if unclear.
export function parseMoney(text) {
  let s = text.replace(/[\s₱]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(s)) s = s.replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const centavos = Math.round(Number(s) * 100);
  return centavos > 0 && centavos <= 99999999999 ? centavos : null;
}

export function parseCount(text) {
  const s = text.trim();
  return /^\d{1,3}$/.test(s) ? Number(s) : null;
}

// Centavos as the text of an amount box, like 2,500.00
export const amountText = centavos => (centavos / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Adds the thousands commas to an amount being typed. Anything that isn't
// a number is left alone, so the form can say what is wrong with it.
export function withCommas(text) {
  const plain = text.replace(/[,\s₱]/g, '');
  if (!/^\d*(\.\d*)?$/.test(plain)) return text;
  return plain.replace(/^\d+/, whole => whole.replace(/\B(?=(\d{3})+$)/g, ','));
}
