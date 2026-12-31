// Reading and changing the saved income and expenses.
import { save } from './database.js';
import { isBudgetItem } from './budget-calculations.js';
import { state, render } from './state.js';

const itemsRef = () => state.fb.collection(state.fb.db, 'users', state.user.uid, 'budget');
const itemRef = id => state.fb.doc(state.fb.db, 'users', state.user.uid, 'budget', id);

export const saveItem = item => save(() => state.fb.setDoc(itemRef(item.id), item));
// Changes only the list of paid months, so two devices don't overwrite each other.
export const setPaid = (id, month, paid) =>
  save(() => state.fb.updateDoc(itemRef(id), { paid: (paid ? state.fb.arrayUnion : state.fb.arrayRemove)(month) }));
export const deleteItem = id => save(() => state.fb.deleteDoc(itemRef(id)));

// Writes several items and deletes others, all together or not at all (up to 500).
export function writeItems(remove, put) {
  return save(() => {
    const batch = state.fb.writeBatch(state.fb.db);
    remove.forEach(id => batch.delete(itemRef(id)));
    put.forEach(item => batch.set(itemRef(item.id), item));
    return batch.commit();
  });
}

// Kept apart from the debts, so a problem here leaves the Debts screen working.
export function listenBudget() {
  return state.fb.onSnapshot(itemsRef(), { includeMetadataChanges: true }, snapshot => {
    state.budget = snapshot.docs.map(d => d.data()).filter(isBudgetItem);
    if (!snapshot.metadata.fromCache || state.budget.length) state.budgetStatus = 'ready';
    render();
  }, error => {
    console.error(error);
    state.budget = [];
    state.budgetStatus = 'error';
    render();
  });
}
