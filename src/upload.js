// /upload: the system file picker (Android: Files app and Gallery; desktop/browser: the
// usual open dialog). A plain <input type=file> is used, so no plugin or permission is needed:
// the user hands over exactly the file they pick.

export const MAX_UPLOAD = 200 * 1024 * 1024; // the file is held in memory while it uploads

/**
 * Opens the picker. mediaOnly limits it to photos and videos (the Gallery).
 * Resolves with the File, or null if the user closed the picker.
 */
export function pickFile({ mediaOnly = false } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = mediaOnly ? 'image/*,video/*' : '*/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    let done = false;
    const finish = (f) => {
      if (done) return;
      done = true;
      window.removeEventListener('focus', onFocus);
      input.remove();
      resolve(f);
    };
    // Older WebViews have no "cancel" event: when the app regains focus and nothing was
    // chosen a moment later, the picker was closed.
    const onFocus = () => setTimeout(() => finish((input.files && input.files[0]) || null), 1500);
    input.addEventListener('change', () => finish((input.files && input.files[0]) || null));
    input.addEventListener('cancel', () => finish(null));
    window.addEventListener('focus', onFocus);
    input.click();
  });
}
