/**
 * A near drop-in WebSocket replacement that plays nicely with the browser
 * Back/Forward Cache (bfcache).
 *
 * An open WebSocket makes a page ineligible for bfcache, so the browser force-closes it
 * and logs "WebSocket connection failed: Page entered Back-Forward Cache." This wrapper
 * closes the socket cleanly when the page is hidden/frozen and re-opens it when the page
 * is shown again, and auto-reconnects on unexpected drops while the page is visible.
 *
 * Usage mirrors WebSocket: assign `onmessage` / `onopen` / `onclose`, call `send()` and
 * `close()`. The handlers are re-applied automatically across reconnects.
 *
 *   const ws = createManagedSocket(url);
 *   ws.onmessage = (e) => { ... };
 *   // cleanup:
 *   ws.close();
 */
export function createManagedSocket(url, { reconnectDelay = 1500 } = {}) {
    let inner = null;
    let disposed = false;
    let reconnectTimer = null;

    const controller = {
        onmessage: null,
        onopen: null,
        onclose: null,
        onerror: null,
    };

    const clearTimer = () => {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    };

    const scheduleReconnect = () => {
        if (disposed) return;
        clearTimer();
        reconnectTimer = setTimeout(connect, reconnectDelay);
    };

    function connect() {
        if (disposed) return;
        if (inner && (inner.readyState === WebSocket.OPEN || inner.readyState === WebSocket.CONNECTING)) return;
        try {
            inner = new WebSocket(url);
        } catch (_) {
            scheduleReconnect();
            return;
        }
        inner.onopen = (e) => { if (controller.onopen) controller.onopen(e); };
        inner.onmessage = (e) => { if (controller.onmessage) controller.onmessage(e); };
        inner.onerror = (e) => { if (controller.onerror) controller.onerror(e); };
        inner.onclose = (e) => {
            if (controller.onclose) controller.onclose(e);
            if (!disposed) scheduleReconnect();
        };
    }

    // Drop the socket without firing onclose or scheduling a reconnect — used when the
    // page freezes / navigates away (bfcache), so nothing errors and nothing retries.
    const softClose = () => {
        clearTimer();
        if (inner) {
            try { inner.onclose = null; inner.onerror = null; inner.close(); } catch (_) {}
            inner = null;
        }
    };

    // Only react to bfcache navigation (pagehide/pageshow) — NOT tab-visibility changes,
    // so a background tab keeps its sockets (and terminal shell) alive.
    const onPageHide = () => softClose();
    const onPageShow = () => { if (!disposed) connect(); };

    if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', onPageHide);
        window.addEventListener('pageshow', onPageShow);
    }

    controller.send = (data) => {
        try { if (inner && inner.readyState === WebSocket.OPEN) inner.send(data); } catch (_) {}
    };
    controller.close = () => {
        disposed = true;
        clearTimer();
        if (typeof window !== 'undefined') {
            window.removeEventListener('pagehide', onPageHide);
            window.removeEventListener('pageshow', onPageShow);
        }
        softClose();
    };
    Object.defineProperty(controller, 'readyState', {
        get() { return inner ? inner.readyState : WebSocket.CLOSED; },
    });

    connect();
    return controller;
}
