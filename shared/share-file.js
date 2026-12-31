// Hands a file to the user, for calendar reminders and backups.
import { el } from './ui.js';

export async function shareFile(name, type, text) {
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
