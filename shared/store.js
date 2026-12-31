// Reading and changing the saved accounts.

import { newId, plural } from './format.js';
import { button, showMessage } from './ui.js';
import { save } from './database.js';
import { ask } from './confirm/confirm.js';
import { signOutNow } from './auth.js';
import { findAccount, isAccount } from './calculations.js';
import { state, render } from './state.js';

const accountsRef = () => state.fb.collection(state.fb.db, 'users', state.user.uid, 'accounts');
export const accountRef = id => state.fb.doc(state.fb.db, 'users', state.user.uid, 'accounts', id);
export const saveAccount = account => save(() => state.fb.setDoc(accountRef(account.id), account));
// Changes only the named fields, so two devices don't overwrite each other.
export const updateAccount = (id, changes) => save(() => state.fb.updateDoc(accountRef(id), changes));

// Deletes and writes many accounts, in groups because Firestore limits each one.
export function writeMany(remove, put) {
  const changes = [
    ...remove.map(id => batch => batch.delete(accountRef(id))),
    ...put.map(a => batch => batch.set(accountRef(a.id), a))
  ];
  const commits = [];
  for (let i = 0; i < changes.length; i += 400) {
    const batch = state.fb.writeBatch(state.fb.db);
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
  const message = 'This device has ' + plural(old.length, 'account') + ' saved from before. Add to ' + state.user.email + '?';
  if (!await ask({ title: 'Add saved accounts?', message, action: 'Add' })) return;
  if (save(() => writeMany([], old))) localStorage.setItem('moved', 'yes');
}

export function listen() {
  let checkedOld = false;
  state.stopListening = state.fb.onSnapshot(accountsRef(), { includeMetadataChanges: true }, snapshot => {
    state.accounts = snapshot.docs.map(d => d.data()).filter(isAccount);
    const fromServer = !snapshot.metadata.fromCache;
    state.loaded = state.loaded || fromServer || state.accounts.length > 0;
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
export function addPayment(account, amount, date) {
  return updateAccount(account.id, { payments: state.fb.arrayUnion({ id: newId(), amount, date }) });
}
