// Firebase: synced, with a copy on this device.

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
export async function loadFirebase() {
  const [app, auth, store] = await Promise.all(['app', 'auth', 'firestore'].map(name => import(SDK + name + '.js')));
  const instance = app.initializeApp(firebaseConfig);
  const db = store.initializeFirestore(instance, {
    localCache: store.persistentLocalCache({ tabManager: store.persistentMultipleTabManager() })
  });
  return { ...auth, ...store, auth: auth.getAuth(instance), db };
}
// Changes show at once and are sent when there is a connection, so this does
// not wait for the server. Firebase undoes a change that the server refuses.
export function save(change) {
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
