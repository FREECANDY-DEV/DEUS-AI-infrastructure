/**
 * Keeps docs import/analysis running in a hidden iframe while the user is on other pages.
 */
(function () {
    const IMPORT_JOB_KEY = 'deus_docs_import_job';
    const ANALYSIS_JOB_KEY = 'deus_docs_import_analysis';
    const RUNNER_LOCK_KEY = 'deus_docs_import_runner_lock';
    const INDICATOR_ID = 'deusImportBackgroundIndicator';

    const isDocsPage = /\/docs\/?$/i.test(location.pathname) || /docs\.html$/i.test(location.pathname);

    const readJson = (key) => {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    };

    const isRunnerLockActive = () => {
        const lock = readJson(RUNNER_LOCK_KEY);
        return !!(lock && (Date.now() - (lock.at || 0)) < 12000);
    };

    const hasActiveImport = () => {
        const job = readJson(IMPORT_JOB_KEY);
        return !!(job && !job.stopped && job.phase !== 'done' && job.phase !== 'idle');
    };

    const hasActiveAnalysis = () => {
        const job = readJson(ANALYSIS_JOB_KEY);
        return !!(job && ['analyzing', 'awaiting_analysis_file', 'awaiting_config', 'awaiting_pattern_config'].includes(job.phase));
    };

    const hasActiveWork = () => hasActiveImport() || hasActiveAnalysis();

    const getWorkLabel = () => {
        const importJob = readJson(IMPORT_JOB_KEY);
        if (importJob && !importJob.stopped && importJob.phase !== 'done') {
            if (importJob.phase === 'extracting') {
                return `Importing ${importJob.fileName || 'database'}…`;
            }
            if (importJob.phase === 'paused' || importJob.phase === 'awaiting_file') {
                return `Import paused · ${importJob.fileName || 'database'}`;
            }
            return `Importing ${importJob.fileName || 'database'}…`;
        }
        const analysisJob = readJson(ANALYSIS_JOB_KEY);
        if (analysisJob?.phase === 'analyzing') return `Analyzing ${analysisJob.fileName || 'database'}…`;
        if (analysisJob?.phase === 'awaiting_config') return `Import analysis ready · ${analysisJob.fileName || 'database'}`;
        return 'Background import task running…';
    };

    const removeIndicator = () => {
        document.getElementById(INDICATOR_ID)?.remove();
    };

    const updateIndicator = () => {
        if (isDocsPage || !hasActiveWork()) {
            removeIndicator();
            return;
        }
        let el = document.getElementById(INDICATOR_ID);
        if (!el) {
            el = document.createElement('a');
            el.id = INDICATOR_ID;
            el.href = '/docs/';
            el.title = 'Open Docs to view import progress';
            el.style.cssText = [
                'position:fixed',
                'left:16px',
                'bottom:16px',
                'z-index:99999',
                'display:flex',
                'align-items:center',
                'gap:8px',
                'padding:8px 12px',
                'border-radius:999px',
                'background:rgba(8,8,8,0.88)',
                'border:1px solid rgba(255,255,255,0.14)',
                'color:rgba(255,255,255,0.86)',
                'font:500 11px/1.3 system-ui,-apple-system,sans-serif',
                'text-decoration:none',
                'box-shadow:0 8px 24px rgba(0,0,0,0.35)',
                'backdrop-filter:blur(10px)'
            ].join(';');
            document.body.appendChild(el);
        }
        const pulse = isRunnerLockActive() ? '●' : '◌';
        el.innerHTML = `<span style="opacity:0.9">${pulse}</span><span>${getWorkLabel()}</span><span style="opacity:0.55">Open Docs →</span>`;
    };

    const ensureRunner = () => {
        if (isDocsPage) return;
        updateIndicator();
        if (!hasActiveWork()) return;
        if (document.getElementById('deusImportRunner')) return;
        const iframe = document.createElement('iframe');
        iframe.id = 'deusImportRunner';
        iframe.name = 'deusImportRunner';
        iframe.src = '/docs/?background=1';
        iframe.setAttribute('aria-hidden', 'true');
        iframe.tabIndex = -1;
        iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none';
        document.body.appendChild(iframe);
    };

    const boot = () => {
        ensureRunner();
        updateIndicator();
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

    window.addEventListener('storage', (e) => {
        if ([IMPORT_JOB_KEY, ANALYSIS_JOB_KEY, RUNNER_LOCK_KEY, 'deus_import_completed_at', 'deus_import_background_requested'].includes(e.key)) {
            if (e.key === RUNNER_LOCK_KEY) {
                const lock = readJson(RUNNER_LOCK_KEY);
                if (lock?.holder === 'foreground') {
                    document.getElementById('deusImportRunner')?.remove();
                }
            }
            if (e.key === 'deus_import_completed_at') {
                document.getElementById('deusImportRunner')?.remove();
            }
            if (e.key === 'deus_import_background_requested') {
                ensureRunner();
            }
            ensureRunner();
            updateIndicator();
        }
    });

    window.setInterval(() => {
        ensureRunner();
        updateIndicator();
    }, 1500);
})();
