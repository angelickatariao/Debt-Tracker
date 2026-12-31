// The sign in screen.
import { view } from '../../shared/views.js';
import { state } from '../../shared/state.js';

const authProblems = {
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/email-already-in-use': 'That email already has an account. Tap Sign in.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many tries. Wait a while and try again.',
  'auth/network-request-failed': 'No internet connection.',
  'auth/admin-restricted-operation': 'Creating new state.accounts is turned off.'
};

export function signInScreen() {
  const [root, part] = view('sign-in');
  let busy = false;
  const attempt = async action => {
    if (busy) return;
    busy = true;
    part.message.textContent = '';
    try {
      await action(part.email.value.trim());
    } catch (error) {
      console.error(error.code || error);
      part.message.textContent = authProblems[error.code] || 'That didn’t work. Please try again.';
    }
    busy = false;
  };
  const withPassword = method => attempt(address => state.fb[method](state.fb.auth, address, part.password.value));

  part.form.onsubmit = event => { event.preventDefault(); withPassword('signInWithEmailAndPassword'); };
  part.create.onclick = () => withPassword('createUserWithEmailAndPassword');
  part.forgot.onclick = () => attempt(async address => {
    await state.fb.sendPasswordResetEmail(state.fb.auth, address);
    part.message.textContent = 'If that email has an account, a reset link is on its way.';
  });
  return root;
}
