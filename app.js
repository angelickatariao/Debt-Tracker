'use strict';

const $ = (selector, root = document) => root.querySelector(selector);

// Each account: { id, name, monthly, first, months, note?, payments: [{ id, amount, date }] }
// Amounts are whole centavos so sums are never off by a rounding error.
let accounts = [];
let openId = null;    // account shown on the details screen
let editingId = null; // account being edited, or null when adding

// ---------- Database (Firebase: synced, with a copy on this device) ----------

// These settings are meant to be public. The database rules protect the data.
const firebaseConfig = {
  apiKey: 'AIzaSyBlzU9NnHpsZs8Mn--qb3z3eNP4GO70U4U',
  authDomain: 'debt-tracker-65b1d.firebaseapp.com',
  projectId: 'debt-tracker-65b1d',
  storageBucket: 'debt-tracker-65b1d.firebasestorage.app',
  messagingSenderId: '276541945825',
  appId: '1:276541945825:web:37f1d53e6ad46908ee04a0'
};
// Keep this version the same as the one in sw.js.
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';

let fb;               // Firebase functions, plus our auth and db
let user;             // undefined while checking, null when signed out
let loaded = false;   // true once the accounts have arrived
let stopListening = null;

async function loadFirebase() {
  const [app, auth, store] = await Promise.all(['app', 'auth', 'firestore'].map(name => import(SDK + name + '.js')));
  const instance = app.initializeApp(firebaseConfig);
  const db = store.initializeFirestore(instance, {
    localCache: store.persistentLocalCache({ tabManager: store.persistentMultipleTabManager() })
  });
  return { ...auth, ...store, auth: auth.getAuth(instance), db };
}

const accountsRef = () => fb.collection(fb.db, 'users', user.uid, 'accounts');
const accountRef = id => fb.doc(fb.db, 'users', user.uid, 'accounts', id);

// Changes show at once and are sent when there is a connection, so this does
// not wait for the server. Firebase undoes a change that the server refuses.
function save(change) {
  const failed = error => {
    console.error(error);
    alert('This change could not be saved. Check that you are signed in, then retry.');
  };
  try {
    change().catch(failed);
  } catch (error) {
    failed(error);
    return false;
  }
  return true;
}

const saveAccount = account => save(() => fb.setDoc(accountRef(account.id), account));
// Changes only the named fields, so two devices don't overwrite each other.
const updateAccount = (id, changes) => save(() => fb.updateDoc(accountRef(id), changes));

// Deletes and writes many accounts, in groups because Firestore limits each one.
function writeMany(remove, put) {
  const changes = [
    ...remove.map(id => batch => batch.delete(accountRef(id))),
    ...put.map(a => batch => batch.set(accountRef(a.id), a))
  ];
  const commits = [];
  for (let i = 0; i < changes.length; i += 400) {
    const batch = fb.writeBatch(fb.db);
    changes.slice(i, i + 400).forEach(change => change(batch));
    commits.push(batch.commit());
  }
  return Promise.all(commits);
}

// Debts saved by the earlier version of this app, before sign-in existed.
function readOldAccounts() {
  return new Promise(resolve => {
    const request = indexedDB.open('debt-tracker', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('accounts', { keyPath: 'id' });
    request.onerror = () => resolve([]);
    request.onsuccess = () => {
      const all = request.result.transaction('accounts').objectStore('accounts').getAll();
      all.onsuccess = () => resolve(all.result);
      all.onerror = () => resolve([]);
    };
  });
}

// Offers to copy those debts to the signed-in user, once per device.
async function moveOldAccounts() {
  if (localStorage.getItem('moved')) return;
  const old = (await readOldAccounts()).filter(a => isAccount(a) && !findAccount(a.id));
  if (!old.length) return;
  if (!confirm('This device has ' + plural(old.length, 'account') + ' saved from before. Add to ' + user.email + '?')) return;
  if (save(() => writeMany([], old))) localStorage.setItem('moved', 'yes');
}

function listen() {
  let checkedOld = false;
  stopListening = fb.onSnapshot(accountsRef(), { includeMetadataChanges: true }, snapshot => {
    accounts = snapshot.docs.map(d => d.data()).filter(isAccount);
    const fromServer = !snapshot.metadata.fromCache;
    loaded = loaded || fromServer || accounts.length > 0;
    render();
    // Wait for the server's list, so debts are not copied twice.
    if (fromServer && !checkedOld) {
      checkedOld = true;
      moveOldAccounts();
    }
  }, error => {
    console.error(error);
    showMessage('Your debts couldn’t be loaded', 'Check your connection and the database rules, then reopen the app.',
      button('Sign out', 'btn', signOutNow));
  });
}

// ---------- Calculations ----------

const sum = numbers => numbers.reduce((a, b) => a + b, 0);
const total = a => a.monthly * a.months;
const paid = a => sum(a.payments.map(p => p.amount));
const remaining = a => Math.max(0, total(a) - paid(a)); // two devices could both pay the same month
const findAccount = id => accounts.find(a => a.id === id);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

function iso(year, month, day) {
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function today() {
  const d = new Date();
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

// A loan that starts on the 31st is due on the last day of shorter months.
function addMonths(date, count) {
  const [y, m, d] = date.split('-').map(Number);
  const index = y * 12 + (m - 1) + count;
  const year = Math.floor(index / 12);
  const month = index % 12 + 1;
  return iso(year, month, Math.min(d, new Date(year, month, 0).getDate()));
}

// Payments cover the oldest unpaid month first.
function schedule(account) {
  let money = paid(account);
  return Array.from({ length: account.months }, (_, i) => {
    const covered = Math.min(money, account.monthly);
    money -= covered;
    return { number: i + 1, due: addMonths(account.first, i), left: account.monthly - covered };
  });
}

const unpaid = account => schedule(account).filter(i => i.left > 0);

const pesos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const money = centavos => pesos.format(centavos / 100);

function formatDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

// MM/dd/yyyy, like 01/05/2027
const numericDate = date => date.slice(5, 7) + '/' + date.slice(8, 10) + '/' + date.slice(0, 4);

// Reads 1/5/2027 or 01052027. Returns '2027-01-05', or '' if it isn't a real date.
function parseDate(text) {
  const match = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) || text.trim().match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!match) return '';
  const [month, day, year] = match.slice(1).map(Number);
  const real = year >= 1900 && month >= 1 && month <= 12 && day >= 1 && day <= new Date(year, month, 0).getDate();
  return real ? iso(year, month, day) : '';
}

// Accepts 2500, 2,500 and 2,500.50. Returns centavos, or null if unclear.
function parseMoney(text) {
  let s = text.replace(/[\s₱]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(s)) s = s.replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const centavos = Math.round(Number(s) * 100);
  return centavos > 0 && centavos <= 99999999999 ? centavos : null;
}

function parseCount(text) {
  const s = text.trim();
  return /^\d{1,3}$/.test(s) ? Number(s) : null;
}

// ---------- Screens ----------

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('aria-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children.filter(c => c !== null));
  return node;
}

const button = (label, className, onclick) => el('button', { type: 'button', class: className, onclick }, label);
const line = (left, right, className = '') => el('div', { class: 'line ' + className }, el('span', {}, left), el('span', { class: 'money' }, right));

// A date you can type as MM/dd/yyyy or pick from the calendar. The date input keeps the value;
// it sits invisibly over the calendar icon, because it can't be told which format to show.
function dateBox(picker) {
  const text = el('input', { type: 'text', class: 'datetext', inputMode: 'numeric', autocomplete: 'off', placeholder: 'mm/dd/yyyy', maxLength: 10 });
  const box = el('span', { class: 'datebox' });
  if (picker.parentNode) picker.before(box);
  box.append(text, el('span', { class: 'calendar' }, picker));

  picker.setAttribute('aria-label', 'Open calendar');
  picker.sync = () => { text.value = picker.value ? numericDate(picker.value) : ''; };
  picker.sync();
  picker.addEventListener('input', picker.sync);
  picker.onclick = () => {
    try { picker.showPicker(); } catch {} // older browsers open the picker by themselves
  };
  text.oninput = event => {
    // Phone number pads have no "/", so add it while typing.
    if (!(event.inputType || '').startsWith('delete')) {
      text.value = text.value.replace(/\/\/+/g, '/').replace(/^(\d\d|\d\d\/\d\d)$/, '$1/');
    }
    picker.value = parseDate(text.value);
  };
  return box;
}

function progressBar(done, all) {
  return el('progress', { max: all, value: done, 'aria-label': 'Amount paid' });
}

function dueText(due) {
  if (due < today()) return el('span', { class: 'late' }, 'Overdue since ' + formatDate(due));
  if (due === today()) return el('span', { class: 'late' }, 'Due today');
  return el('span', { class: 'muted' }, 'Due ' + formatDate(due));
}

let renderedOn = null; // date the screen was last drawn, or null before the first time

function showMessage(title, text, ...extra) {
  $('#app').replaceChildren(el('div', { class: 'empty' },
    el('p', { class: 'name' }, title), el('p', { class: 'muted' }, text), ...extra));
}

function render() {
  if (user === undefined) return showMessage('Loading…', '');
  if (!user) return $('#app').replaceChildren(signInScreen());
  if (!loaded) {
    return showMessage('Loading your debts…', 'If this stays, check your internet connection.',
      button('Sign out', 'btn', signOutNow));
  }
  const account = openId && findAccount(openId);
  $('#app').replaceChildren(...(account ? detailsScreen(account) : homeScreen()));
  renderedOn = today();
}

// ---------- Sign in ----------

const authProblems = {
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/email-already-in-use': 'That email already has an account. Tap Sign in.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many tries. Wait a while and try again.',
  'auth/network-request-failed': 'No internet connection.',
  'auth/admin-restricted-operation': 'Creating new accounts is turned off.'
};

function signInScreen() {
  const email = el('input', { name: 'email', type: 'email', autocomplete: 'username' });
  const password = el('input', { name: 'password', type: 'password', autocomplete: 'current-password' });
  const message = el('p', { class: 'error', role: 'alert' });
  let busy = false;
  const attempt = async action => {
    if (busy) return;
    busy = true;
    message.textContent = '';
    try {
      await action(email.value.trim());
    } catch (error) {
      console.error(error.code || error);
      message.textContent = authProblems[error.code] || 'That didn’t work. Please try again.';
    }
    busy = false;
  };
  const withPassword = method => attempt(address => fb[method](fb.auth, address, password.value));
  const submit = event => { event.preventDefault(); withPassword('signInWithEmailAndPassword'); };

  return el('form', { class: 'card', noValidate: true, onsubmit: submit },
    el('h1', {}, 'Debt Tracker'),
    el('p', { class: 'muted' }, 'Sign in to see your debts on any device.'),
    el('label', { class: 'field' }, 'Email', email),
    el('label', { class: 'field' }, 'Password', password),
    message,
    el('div', { class: 'stack' },
      el('button', { type: 'submit', class: 'btn primary' }, 'Sign in'),
      button('Create account', 'btn', () => withPassword('createUserWithEmailAndPassword'))),
    button('Forgot password?', 'link', () => attempt(async address => {
      await fb.sendPasswordResetEmail(fb.auth, address);
      message.textContent = 'If that email has an account, a reset link is on its way.';
    })));
}

// Signing out also removes this device's copy, so the next person can't read it.
async function signOutNow() {
  const sent = await Promise.race([
    fb.waitForPendingWrites(fb.db).then(() => true, () => false),
    new Promise(resolve => setTimeout(resolve, 4000, false))
  ]);
  if (!sent && !confirm('Some changes haven’t been uploaded yet and will be lost. Sign out anyway?')) return;
  if (stopListening) stopListening();
  try {
    await fb.signOut(fb.auth);
    await fb.terminate(fb.db);
    await fb.clearIndexedDbPersistence(fb.db);
  } catch (error) {
    console.error(error); // clearing fails if the app is open in another tab
  }
  location.reload();
}

// The app can stay open for days, so update the due dates when it is reopened.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && renderedOn && renderedOn !== today()) render();
});

function accountRow(account) {
  const next = unpaid(account);
  return el('li', {}, el('button', { type: 'button', class: 'row', onclick: () => openAccount(account.id) },
    el('span', { class: 'line' },
      el('span', { class: 'name' }, account.name),
      el('span', { class: 'money' }, next.length ? money(remaining(account)) : 'Paid off')),
    next.length
      ? el('span', { class: 'line' },
        el('span', { class: 'muted' }, 'Monthly amortization'),
        el('span', { class: 'muted' }, money(account.monthly)))
      : null,
    next.length
      ? el('span', { class: 'line' }, dueText(next[0].due), el('span', { class: 'muted' }, plural(next.length, 'month') + ' left'))
      : el('span', { class: 'muted' }, money(total(account)) + ' paid')));
}

let panel = null;      // what's open on the dashboard: 'accounts', 'due' or nothing
let dueMonth = null;   // month picked under Monthly due, like '2027-01'; null means this month
let dueRange = null;   // { from, to } when Monthly due shows a date range instead

const monthName = number => new Date(2000, number - 1, 1).toLocaleDateString('en-PH', { month: 'short' });

// Payments cover the oldest unpaid month first, so marking a month also pays any before it.
function payControl(installment) {
  const { account, number, left } = installment;
  if (!left) return el('div', { class: 'pay' }, el('span', { class: 'badge' }, '✓ Paid'));
  return el('div', { class: 'pay' }, button('Mark as paid', 'btn', event => {
    const owed = unpaid(account).filter(i => i.number <= number);
    const amount = sum(owed.map(i => i.left));
    const earlier = owed.length - 1;
    const also = earlier ? ' This includes ' + plural(earlier, 'earlier unpaid month') + '.' : '';
    if (!confirm('Record ' + money(amount) + ' paid today for ' + account.name + '?' + also)) return;
    event.target.disabled = true; // a double tap must not pay twice
    if (!addPayment(account, amount, today())) render();
  }));
}

let search = ''; // text typed in the list's search box

const nameMatches = account => account.name.toLowerCase().includes(search.trim().toLowerCase());

function searchBox(onSearch) {
  return el('input', {
    type: 'search', class: 'search', value: search, placeholder: 'Search account name', 'aria-label': 'Search account name',
    oninput: event => { search = event.target.value; onSearch(); }
  });
}

// Only the lists are redrawn while typing, so the search box keeps the cursor.
function accountLists(active, done) {
  const results = el('div');
  const showResults = () => {
    const found = active.filter(nameMatches);
    const foundDone = done.filter(nameMatches);
    results.replaceChildren(
      ...(found.length ? [el('ul', { class: 'list' }, ...found.map(accountRow))] : []),
      ...(foundDone.length ? [el('h2', { class: 'section' }, 'Paid off'), el('ul', { class: 'list' }, ...foundDone.map(accountRow))] : []),
      ...(found.length || foundDone.length ? [] : [el('div', { class: 'empty' }, el('p', { class: 'muted' }, 'No account matches your search.'))]));
  };
  showResults();
  return [searchBox(showResults), results];
}

let dueStatus = 'unpaid'; // Monthly due filter: 'all', 'unpaid' or 'paid'

// One bill, with its Mark as paid button beside it.
function dueRow(i) {
  return el('li', { class: 'due' },
    el('button', { type: 'button', class: 'row', onclick: () => openAccount(i.account.id) },
      el('span', { class: 'line' },
        el('span', { class: 'name' }, i.account.name),
        el('span', { class: 'money' }, money(i.account.monthly))),
      el('span', { class: 'line' },
        el('span', { class: 'muted' }, 'Due ' + numericDate(i.due)),
        i.left ? scheduleStatus(i, i.account) : null)),
    payControl(i));
}

// Unpaid bills that are overdue or due within the next 7 days.
function dueSoon() {
  const [y, m, d] = today().split('-').map(Number);
  const end = new Date(y, m - 1, d + 7);
  const last = iso(end.getFullYear(), end.getMonth() + 1, end.getDate());
  const rows = accounts.flatMap(account => unpaid(account).filter(i => i.due <= last).map(i => ({ account, ...i })))
    .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));
  return [
    el('h2', { class: 'section' }, 'Due soon'),
    rows.length
      ? el('ul', { class: 'list' }, ...rows.map(dueRow))
      : el('div', { class: 'empty' }, el('p', { class: 'muted' }, 'Nothing is due in the next 7 days.'))
  ];
}

function monthlyDue() {
  const current = today().slice(0, 7);
  const selected = dueMonth || current;
  const all = accounts.flatMap(account => schedule(account).map(i => ({ account, ...i })));

  // Every year from the first due date to the last, always including this one.
  const known = [current, selected, ...all.map(i => i.due)].map(date => Number(date.slice(0, 4)));
  const lastYear = Math.max(...known);
  const years = Array.from({ length: lastYear - Math.min(...known) + 1 }, (_, i) => String(lastYear - i)); // newest first
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

  const [year, month] = selected.split('-');
  const pick = (y, m) => { dueMonth = y + '-' + m; render(); };
  const monthSelect = el('select', { onchange: event => pick(year, event.target.value) },
    ...months.map(m => el('option', { value: m, selected: m === month }, monthName(Number(m)))));
  const yearSelect = el('select', { onchange: event => pick(event.target.value, month) },
    ...years.map(y => el('option', { value: y, selected: y === year }, y)));
  // Only the results are redrawn when a date changes, so typing a date isn't interrupted.
  const results = el('div');
  const showResults = () => {
    const { from, to } = dueRange || {};
    let problem = null;
    if (dueRange && !(from && to)) problem = 'Pick both dates.';
    else if (dueRange && from > to) problem = 'The “From” date is after the “To” date.';
    const matches = dueRange ? i => i.due >= from && i.due <= to : i => i.due.slice(0, 7) === selected;
    const empty = dueRange ? 'Nothing is due between these dates.' : 'Nothing is due this month.';
    const rows = problem ? [] : all.filter(i => matches(i) && nameMatches(i.account) && (dueStatus === 'all' || (dueStatus === 'paid') === !i.left))
      .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));

    results.replaceChildren(
      el('div', { class: 'card' },
        line('Total due', money(sum(rows.map(i => i.account.monthly)))),
        line('Still to pay', money(sum(rows.map(i => i.left))))),
      rows.length
        ? el('ul', { class: 'list' }, ...rows.map(dueRow))
        : el('div', { class: 'empty' }, el('p', { class: 'muted' }, problem || (search.trim() || dueStatus !== 'all' ? 'No bill matches your search or filter.' : empty))));
  };

  // A date range starts out covering the month that was picked.
  const chooseMode = mode => {
    const [y, m] = selected.split('-').map(Number);
    dueRange = mode === 'range' ? { from: selected + '-01', to: iso(y, m, new Date(y, m, 0).getDate()) } : null;
    render();
  };
  const modeSelect = el('select', { onchange: event => chooseMode(event.target.value) },
    el('option', { value: 'month' }, 'Month'),
    el('option', { value: 'range', selected: !!dueRange }, 'Dates'));
  const dateInput = key => {
    const picker = el('input', { type: 'date', value: dueRange[key] });
    const box = dateBox(picker);
    box.oninput = () => { dueRange[key] = picker.value; showResults(); };
    return box;
  };

  const statusSelect = el('select', { onchange: event => { dueStatus = event.target.value; showResults(); } },
    ...[['all', 'All'], ['unpaid', 'Unpaid'], ['paid', 'Paid']].map(([value, label]) => el('option', { value, selected: value === dueStatus }, label)));

  showResults();
  return [
    el('div', { class: 'card filters' },
      el('label', { class: 'field' }, 'Show by', modeSelect),
      ...(dueRange
        ? [el('label', { class: 'field date' }, 'Date from', dateInput('from')),
          el('label', { class: 'field date' }, 'Date to', dateInput('to'))]
        : [el('label', { class: 'field' }, 'Month', monthSelect),
          el('label', { class: 'field' }, 'Year', yearSelect)]),
      el('label', { class: 'field' }, 'Status', statusSelect)),
    searchBox(showResults),
    results
  ];
}

// Remembered on this device, so amounts stay hidden the next time the app is opened.
let hideTotal = localStorage.getItem('hideTotal') === '1';
const shown = centavos => (hideTotal ? '₱ ••••••' : money(centavos));

// Thin line icons: an open eye, or the same eye crossed out while the total is hidden.
const eyeIcon = hidden => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' +
  (hidden ? '<path d="M4 4l16 16"/>' : '') + '</svg>';

function eyeButton() {
  const node = button('', 'eye', () => {
    hideTotal = !hideTotal;
    localStorage.setItem('hideTotal', hideTotal ? '1' : '0');
    render();
  });
  node.innerHTML = eyeIcon(hideTotal);
  node.setAttribute('aria-label', hideTotal ? 'Show amounts' : 'Hide amounts');
  return node;
}

function homeScreen() {
  const active = accounts.filter(a => remaining(a) > 0)
    .sort((a, b) => unpaid(a)[0].due.localeCompare(unpaid(b)[0].due) || a.name.localeCompare(b.name));
  const done = accounts.filter(a => remaining(a) === 0).sort((a, b) => a.name.localeCompare(b.name));
  const installments = active.flatMap(unpaid);
  const now = today();
  const overdue = sum(installments.filter(i => i.due < now).map(i => i.left));
  const dueThisMonth = sum(installments.filter(i => i.due >= now && i.due.slice(0, 7) === now.slice(0, 7)).map(i => i.left));
  // Every monthly payment that falls in this month, whether or not it has been paid.
  const totalThisMonth = sum(accounts.flatMap(a =>
    schedule(a).filter(i => i.due.slice(0, 7) === now.slice(0, 7)).map(() => a.monthly)));
  const allPaid = sum(accounts.map(paid));
  const allTotal = sum(accounts.map(total));

  const screen = [
    el('div', { class: 'topbar' }, el('h1', {}, 'My debts'),
      button('Add account', 'btn primary', () => openAccountForm())),
    el('div', { class: 'card' },
      el('div', { class: 'total' }, el('p', { class: 'muted' }, 'Total debt'), eyeButton()),
      el('p', { class: 'money big' }, shown(sum(accounts.map(remaining)))),
      accounts.length ? el('p', { class: 'muted' }, shown(allPaid) + ' paid of ' + shown(allTotal)) : null,
      accounts.length ? progressBar(allPaid, allTotal) : null,
      accounts.length ? el('div', { class: 'facts' },
        overdue ? line('Overdue', shown(overdue), 'late') : null,
        line('Total due this month', shown(totalThisMonth)),
        line('Still due this month', shown(dueThisMonth)),
        line('Active accounts', String(active.length))) : null)
  ];
  if (!active.length) {
    screen.push(el('div', { class: 'empty' },
      el('p', { class: 'name' }, done.length ? 'Everything is paid off' : 'No accounts yet'),
      el('p', { class: 'muted' }, 'Tap Add account to start tracking a debt.')));
  }
  if (active.length) screen.push(...dueSoon());
  if (accounts.length) {
    const toggle = (label, name) => {
      const node = button(label, 'btn primary', () => { panel = panel === name ? null : name; search = ''; render(); });
      node.setAttribute('aria-expanded', panel === name);
      return node;
    };
    screen.push(el('div', { class: 'actions tabs' }, toggle('Accounts', 'accounts'), toggle('Monthly due', 'due')));
  }
  if (panel === 'due' && accounts.length) screen.push(...monthlyDue());
  if (panel === 'accounts' && accounts.length) screen.push(...accountLists(active, done));
  screen.push(el('div', { class: 'stack' }, button('Backup', 'btn', () => showDialog($('#backup-dialog')))));
  return screen;
}

function detailsScreen(account) {
  const rows = schedule(account);
  const next = rows.find(i => i.left > 0);
  const payments = [...account.payments].sort((a, b) => b.date.localeCompare(a.date));

  return [
    el('div', { class: 'topbar' },
      button('‹ My debts', 'link', () => history.back()),
      button('Edit', 'link', () => openAccountForm(account))),
    el('div', { class: 'card' },
      el('h1', {}, account.name),
      el('p', { class: 'muted' }, next ? 'Remaining balance' : 'Paid off'),
      el('p', { class: 'money big' }, money(remaining(account))),
      el('p', { class: 'muted' }, money(paid(account)) + ' paid of ' + money(total(account))),
      progressBar(paid(account), total(account)),
      el('div', { class: 'facts' },
        line('Monthly amortization', money(account.monthly)),
        line('Months left', rows.filter(i => i.left > 0).length + ' of ' + account.months),
        line('Final due date',formatDate(rows[rows.length - 1].due))),
      account.note ? el('p', { class: 'note' }, account.note) : null),
    next ? el('div', { class: 'stack' },
      button('Mark ' + formatDate(next.due) + ' as paid (' + money(next.left) + ')', 'btn primary', event => {
        event.currentTarget.disabled = true; // a double tap must not pay two months
        if (!addPayment(account, next.left, today())) render();
      }),
      button('Pay a different amount', 'btn', () => openPayForm(next.left)),
      button('Add reminders to Calendar', 'btn', () => shareReminders(account)),
      el('p', { class: 'muted' }, 'Calendar reminders don’t update when you pay. If you pay early, delete that month’s event from your calendar.')) : '',
    el('h2', { class: 'section' }, 'Payment schedule'),
    el('ul', { class: 'list' }, ...rows.map(i => el('li', { class: 'row' },
      el('div', { class: 'line' },
        el('span', {}, i.number + '. ' + formatDate(i.due)),
        el('span', { class: 'money' }, money(account.monthly))),
      scheduleStatus(i, account)))),
    payments.length ? el('details', {},
      el('summary', {}, 'Payment history (' + payments.length + ')'),
      el('ul', { class: 'list' }, ...payments.map(p => el('li', { class: 'row' },
        el('div', { class: 'line' },
          el('span', {}, el('span', { class: 'money' }, money(p.amount)), el('br'), el('span', { class: 'muted' }, formatDate(p.date))),
          el('button', {
            type: 'button', class: 'link', onclick: () => removePayment(account, p),
            'aria-label': 'Remove payment of ' + money(p.amount) + ' on ' + formatDate(p.date)
          }, 'Remove')))))) : '',
    el('div', { class: 'stack' }, button('Delete account', 'btn danger', () => deleteAccount(account)))
  ];
}

function scheduleStatus(installment, account) {
  if (installment.left === 0) return el('span', { class: 'muted' }, '✓ Paid');
  const partly = installment.left < account.monthly ? ' (' + money(installment.left) + ' left)' : '';
  if (installment.due < today()) return el('span', { class: 'late' }, 'Overdue' + partly);
  if (installment.due === today()) return el('span', { class: 'late' }, 'Due today' + partly);
  return el('span', { class: 'muted' }, (partly ? 'Partly paid' : 'Upcoming') + partly);
}

// Uses browser history so the back gesture returns to the home screen.
function openAccount(id) {
  openId = id;
  history.pushState({ id }, '');
  render();
  scrollTo(0, 0);
}

addEventListener('popstate', event => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  openId = event.state ? event.state.id : null;
  render();
  scrollTo(0, 0);
});

// ---------- Account changes ----------

function addPayment(account, amount, date) {
  return updateAccount(account.id, { payments: fb.arrayUnion({ id: newId(), amount, date }) });
}

function removePayment(account, payment) {
  if (!confirm('Remove this payment of ' + money(payment.amount) + '?')) return;
  updateAccount(account.id, { payments: fb.arrayRemove(payment) });
}

function deleteAccount(account) {
  if (!confirm('Delete ' + account.name + ' and its payment history? This can’t be undone.')) return;
  if (save(() => fb.deleteDoc(accountRef(account.id)))) history.back();
}

// ---------- Forms ----------

function showDialog(dialog) {
  $('.error', dialog).textContent = '';
  dialog.showModal();
}

document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

// Blocks a second submit while the first is still being saved.
function onSubmit(form, handler) {
  let busy = false;
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    try {
      const problem = await handler(form.elements);
      $('.error', form).textContent = problem || '';
    } finally {
      busy = false;
    }
  };
}

const accountForm = $('#account-form');

function openAccountForm(account) {
  const fields = accountForm.elements;
  accountForm.reset();
  editingId = account ? account.id : null;
  $('#account-title').textContent = account ? 'Edit account' : 'Add account';
  $('#already-field').hidden = !!account;
  if (account) {
    fields.name.value = account.name;
    fields.monthly.value = (account.monthly / 100).toFixed(2);
    fields.first.value = account.first;
    fields.months.value = account.months;
    fields.note.value = account.note || '';
  }
  fields.first.sync();
  updatePreview();
  showDialog($('#account-dialog'));
}

function updatePreview() {
  const fields = accountForm.elements;
  const monthly = parseMoney(fields.monthly.value);
  const months = parseCount(fields.months.value);
  const first = fields.first.value;
  $('#preview-total').textContent = monthly && months ? money(monthly * months) : '–';
  $('#preview-last').textContent = first && months ? numericDate(addMonths(first, months - 1)) : '–';
}
accountForm.oninput = updatePreview;
dateBox(accountForm.elements.first);

onSubmit(accountForm, async fields => {
  const name = fields.name.value.trim();
  const monthly = parseMoney(fields.monthly.value);
  const first = fields.first.value;
  const months = parseCount(fields.months.value);
  const already = fields.already.value.trim() ? parseCount(fields.already.value) : 0;
  if (!name) return 'Enter an account name.';
  if (!monthly) return 'Enter the monthly amortization, like 2500 or 2,500.50.';
  if (!first) return 'Enter the first payment date as mm/dd/yyyy.';
  if (!months) return 'Enter the number of months to pay, from 1 to 999.';

  const note = fields.note.value.trim();
  const details = { name, monthly, first, months, note };

  const existing = editingId && findAccount(editingId);
  if (editingId && !existing) return 'This account was deleted on another device.';
  if (existing) {
    if (monthly * months < paid(existing)) {
      return 'The total can’t be less than the ' + money(paid(existing)) + ' you’ve already paid.';
    }
    if (monthly !== existing.monthly && paid(existing) > 0) {
      const covers = amount => plural(Math.floor(paid(existing) / amount), 'full month');
      if (!confirm('The new monthly amount applies to every month, including past ones. The ' + money(paid(existing)) +
        ' you’ve paid will cover ' + covers(monthly) + ' (now ' + covers(existing.monthly) + '). Save this change?')) return;
    }
    if (updateAccount(existing.id, details)) $('#account-dialog').close();
    return;
  }
  if (already === null || already > months) return 'Months already paid must be from 0 to ' + months + '.';
  // Months paid ahead of their due date are recorded as paid today, not in the future.
  const paidOn = due => due > today() ? today() : due;
  const payments = Array.from({ length: already }, (_, i) => ({ id: newId() + i, amount: monthly, date: paidOn(addMonths(first, i)) }));
  if (saveAccount({ id: newId(), ...details, payments })) $('#account-dialog').close();
});

const payForm = $('#pay-form');

function openPayForm(amount) {
  payForm.elements.amount.value = (amount / 100).toFixed(2);
  payForm.elements.date.max = today();
  payForm.elements.date.value = today();
  payForm.elements.date.sync();
  showDialog($('#pay-dialog'));
}
dateBox(payForm.elements.date);

onSubmit(payForm, async fields => {
  const account = findAccount(openId);
  const amount = parseMoney(fields.amount.value);
  if (!account) return 'This account was deleted on another device.';
  if (!amount) return 'Enter the amount you paid, like 2500 or 2,500.50.';
  if (amount > remaining(account)) return 'Only ' + money(remaining(account)) + ' is left on this account.';
  if (!fields.date.value) return 'Enter the date you paid as mm/dd/yyyy.';
  if (fields.date.value > today()) return 'The date paid can’t be in the future.';
  if (addPayment(account, amount, fields.date.value)) $('#pay-dialog').close();
});

// ---------- Files: Calendar reminders and backup ----------

async function shareFile(name, type, text) {
  const file = new File([text], name, { type });
  // iPhone: the share sheet. Computer: a normal download.
  if (navigator.maxTouchPoints > 0 && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // closed by the user
    }
  }
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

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

function shareReminders(account) {
  const text = calendarFile(account);
  if (!text) return alert('This account has no upcoming due dates.');
  shareFile('payment-reminders.ics', 'text/calendar', text);
}

function isAccount(a) {
  const amount = n => Number.isSafeInteger(n) && n > 0 && n <= 99999999999999;
  const date = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);
  return !!a && typeof a.id === 'string' && typeof a.name === 'string' && amount(a.monthly) && date(a.first) &&
    Number.isInteger(a.months) && a.months >= 1 && a.months <= 999 && Array.isArray(a.payments) &&
    (a.note == null || typeof a.note === 'string') &&
    a.payments.every(p => p && typeof p.id === 'string' && amount(p.amount) && date(p.date));
}

$('#export').onclick = () =>
  shareFile('debt-backup-' + today() + '.json', 'application/json', JSON.stringify({ app: 'debt-tracker', version: 1, accounts }, null, 2));

$('#import').onclick = () => $('#import-file').click();

$('#import-file').onchange = async event => {
  const file = event.target.files[0];
  const error = $('#backup-dialog .error');
  error.textContent = '';
  if (!file) return;
  let data = null;
  try { data = JSON.parse(await file.text()); } catch { /* reported below */ }
  event.target.value = '';
  if (!data || data.app !== 'debt-tracker' || !Array.isArray(data.accounts) || !data.accounts.every(isAccount)) {
    error.textContent = 'That file isn’t a Debt Tracker backup. Nothing was changed.';
    return;
  }
  if (!confirm('Replace the ' + plural(accounts.length, 'account') + ' you have now with the ' + plural(data.accounts.length, 'account') + ' in this backup?')) return;
  const keep = new Set(data.accounts.map(a => a.id));
  const remove = accounts.map(a => a.id).filter(id => !keep.has(id));
  if (save(() => writeMany(remove, data.accounts))) $('#backup-dialog').close();
};

$('#sign-out').onclick = () => {
  $('#backup-dialog').close();
  signOutNow();
};

// ---------- Start ----------

async function start() {
  history.replaceState(null, '');
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(console.error);
  }
  try {
    fb = await loadFirebase();
  } catch (error) {
    console.error(error);
    showMessage('The app couldn’t start', 'Connect to the internet, then open it again.');
    return;
  }
  fb.onAuthStateChanged(fb.auth, current => {
    if (stopListening) stopListening();
    stopListening = null;
    user = current;
    accounts = [];
    loaded = false;
    openId = null;
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    render();
    if (user) listen();
  });
  // Ask the browser not to clear the saved copy when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

const ready = start();
