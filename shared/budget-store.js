// Reading and changing the saved income and expenses.
import { save } from './database.js';
import { isBudgetItem, OTHER, LIST_KEY } from './budget-calculations.js';
import { state, render } from './state.js';

const itemsRef = () => state.fb.collection(state.fb.db, 'users', state.user.uid, 'budget');
const itemRef = id => state.fb.doc(state.fb.db, 'users', state.user.uid, 'budget', id);

// The category lists are kept beside the budget items, under their own id.
const areNames = names => Array.isArray(names) && names.every(n => typeof n === 'string');
export const areCategories = lists => !!lists && typeof lists === 'object' &&
  Object.values(LIST_KEY).every(key => lists[key] === undefined || areNames(lists[key]));
// Only the lists that were changed are kept, without Other, which is always there.
export const listsOf = doc => Object.fromEntries(Object.values(LIST_KEY)
  .filter(key => areNames(doc?.[key])).map(key => [key, doc[key].filter(n => n !== OTHER)]));
export const categoriesDoc = lists => ({ id: 'categories', kind: 'categories', ...listsOf(lists) });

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
    const docs = snapshot.docs.map(d => d.data());
    state.budget = docs.filter(isBudgetItem);
    const list = docs.find(d => d.id === 'categories');
    state.categories = list ? listsOf(list) : null;
    if (!snapshot.metadata.fromCache || state.budget.length) state.budgetStatus = 'ready';
    render();
  }, error => {
    console.error(error);
    state.budget = [];
    state.categories = null;
    state.budgetStatus = 'error';
    render();
  });
}
