/*
 * DeusSounds - elegant, classic UI sound effects synthesized with the Web Audio API.
 * No audio assets required. Exposed globally as window.DeusSounds.
 *
 * Sounds:
 *   DeusSounds.click()  - soft muted tick for button presses (auto-wired to all buttons)
 *   DeusSounds.send()   - gentle ascending note when the user sends a message
 *   DeusSounds.notify() - warm two-note chime for AI response arrival
 *   DeusSounds.error()  - low, muted descending tone for failures
 *   DeusSounds.toggle() - subtle mid tick for switches / mode changes
 *   DeusSounds.setMuted(bool) / DeusSounds.isMuted()
 */
(function () {
    const STORAGE_KEY = 'deus_sounds_muted';
    let ctx = null;
    let masterGain = null;
    let muted = (() => { try { return localStorage.getItem(STORAGE_KEY) === 'true'; } catch (_) { return false; } })();
    let lastClickTime = 0;

    const initCtx = () => {
        if (ctx) return ctx;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.12;
        // Gentle high-shelf cut takes the edge off every sound.
        const softener = ctx.createBiquadFilter();
        softener.type = 'highshelf';
        softener.frequency.value = 2200;
        softener.gain.value = -9;
        masterGain.connect(softener);
        softener.connect(ctx.destination);
        return ctx;
    };

    const ensureCtx = () => ctx;

    // Keep mute state in sync if it is changed from another page/tab.
    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) muted = e.newValue === 'true';
    });

    // Browsers require a user gesture before audio can start.
    const unlock = () => {
        const c = initCtx();
        if (c && c.state === 'suspended') void c.resume();
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });

    /**
     * Play one tone.
     * @param {object} o - { freq, type, attack, decay, gain, delay, filterFreq, detune }
     */
    const tone = (o) => {
        if (muted) return;
        const c = ensureCtx();
        if (!c) return;
        const t0 = c.currentTime + (o.delay || 0);
        const osc = c.createOscillator();
        osc.type = o.type || 'sine';
        osc.frequency.value = o.freq;
        if (o.detune) osc.detune.value = o.detune;

        const g = c.createGain();
        const attack = o.attack || 0.004;
        const decay = o.decay || 0.25;
        const peak = o.gain != null ? o.gain : 0.5;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);

        let node = osc;
        if (o.filterFreq) {
            const f = c.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = o.filterFreq;
            f.Q.value = 0.7;
            osc.connect(f);
            node = f;
        }
        node.connect(g);
        g.connect(masterGain);
        osc.start(t0);
        osc.stop(t0 + attack + decay + 0.05);
    };

    const sounds = {
        // Barely-there felt tap - low, round, no click edge.
        click() {
            const now = performance.now();
            if (now - lastClickTime < 60) return; // debounce double-fires
            lastClickTime = now;
            tone({ freq: 740, type: 'sine', attack: 0.008, decay: 0.09, gain: 0.14, filterFreq: 1400 });
            tone({ freq: 220, type: 'sine', attack: 0.008, decay: 0.11, gain: 0.09 });
        },

        // Soft breath upward - message on its way (A4 to E5, slow bloom).
        send() {
            tone({ freq: 440.0, type: 'sine', attack: 0.03, decay: 0.3, gain: 0.16, filterFreq: 1800 });
            tone({ freq: 659.26, type: 'sine', attack: 0.04, decay: 0.45, gain: 0.12, delay: 0.13, filterFreq: 1800 });
        },

        // Distant warm chime, like a music box heard from another room - AI response arrived.
        notify() {
            // E5 then A5, slow attacks, long tails, faint octave shimmer
            tone({ freq: 659.26, type: 'sine', attack: 0.05, decay: 0.9, gain: 0.15 });
            tone({ freq: 1318.51, type: 'sine', attack: 0.05, decay: 0.6, gain: 0.035 });
            tone({ freq: 880.0, type: 'sine', attack: 0.06, decay: 1.3, gain: 0.14, delay: 0.22 });
            tone({ freq: 1760.0, type: 'sine', attack: 0.06, decay: 0.8, gain: 0.03, delay: 0.22 });
        },

        // A quiet low sigh - something went wrong, without alarm.
        error() {
            tone({ freq: 277.18, type: 'sine', attack: 0.03, decay: 0.45, gain: 0.16, filterFreq: 900 });           // Db4
            tone({ freq: 207.65, type: 'sine', attack: 0.04, decay: 0.7, gain: 0.14, delay: 0.2, filterFreq: 800 }); // Ab3
        },

        // Soft neutral touch for toggles and mode switches.
        toggle() {
            tone({ freq: 520, type: 'sine', attack: 0.01, decay: 0.13, gain: 0.1, filterFreq: 1300 });
        },

        setMuted(v) {
            muted = !!v;
            try { localStorage.setItem(STORAGE_KEY, muted ? 'true' : 'false'); } catch (_) { /* tracking prevention */ }
        },
        isMuted() { return muted; }
    };

    // Auto-wire: soft click for every button-like element, on any page that includes this file.
    document.addEventListener('click', (e) => {
        const el = e.target.closest(
            'button, [role="button"], input[type="submit"], input[type="checkbox"], input[type="radio"], select, a[href]'
        );
        if (el && !el.disabled && !el.hasAttribute('data-no-sound')) {
            sounds.click();
        }
    }, true);

    window.DeusSounds = sounds;
})();
