/** Safe localStorage access — Edge tracking prevention can block storage without breaking the app. */
export const safeStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Tracking prevention or private mode — settings fall back to server config.
    }
  },
};
