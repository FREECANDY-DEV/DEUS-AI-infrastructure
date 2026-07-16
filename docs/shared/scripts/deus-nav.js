/**
 * Remembers where the user came from and navigates back on Deus/back clicks.
 */
(function (global) {
    const STORAGE_KEY = 'deus_nav_return';

    function normalizeReturnUrl(url) {
        if (!url) return null;
        try {
            const parsed = new URL(url, global.location.origin);
            if (parsed.origin !== global.location.origin) return null;
            return parsed.pathname + parsed.search + parsed.hash;
        } catch (_) {
            return null;
        }
    }

    function recordEntry() {
        const fromRef = normalizeReturnUrl(global.document.referrer);
        if (!fromRef) return;
        const current = global.location.pathname + global.location.search;
        if (fromRef === current) return;
        try {
            global.sessionStorage.setItem(STORAGE_KEY, fromRef);
        } catch (_) {}
    }

    function setReturnUrl(url) {
        const normalized = normalizeReturnUrl(url || global.location.href);
        if (!normalized) return;
        try {
            global.sessionStorage.setItem(STORAGE_KEY, normalized);
        } catch (_) {}
    }

    function goBack(fallback) {
        let target = null;
        try {
            target = global.sessionStorage.getItem(STORAGE_KEY);
            if (target) global.sessionStorage.removeItem(STORAGE_KEY);
        } catch (_) {}

        if (target && target !== global.location.pathname + global.location.search) {
            global.location.href = target;
            return;
        }

        if (global.history.length > 1) {
            global.history.back();
            return;
        }

        global.location.href = fallback || '/';
    }

    global.DeusNav = { recordEntry, setReturnUrl, goBack };

    if (global.document.readyState === 'loading') {
        global.document.addEventListener('DOMContentLoaded', recordEntry);
    } else {
        recordEntry();
    }
})(typeof window !== 'undefined' ? window : globalThis);
