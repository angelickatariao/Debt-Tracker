// Signing out.

import { state } from './state.js';

// Signing out also removes this device's copy, so the next person can't read it.
export async function signOutNow() {
  const sent = await Promise.race([
    state.fb.waitForPendingWrites(state.fb.db).then(() => true, () => false),
    new Promise(resolve => setTimeout(resolve, 4000, false))
  ]);
  if (!sent && !confirm('Some changes haven’t been uploaded yet and will be lost. Sign out anyway?')) return;
  if (state.stopListening) state.stopListening();
  if (state.stopBudget) state.stopBudget();
  try {
    await state.fb.signOut(state.fb.auth);
    await state.fb.terminate(state.fb.db);
    await state.fb.clearIndexedDbPersistence(state.fb.db);
  } catch (error) {
    console.error(error); // clearing fails if the app is open in another tab
  }
  location.reload();
}
