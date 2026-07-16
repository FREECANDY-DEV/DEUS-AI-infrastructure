(function(){
            const pct = importState.fileSize
                ? Math.min(100, Math.round((importState.bytesProcessed / importState.fileSize) * 100))
                : (importState.totalChunks ? Math.round((importState.currentChunk / importState.totalChunks) * 100) : 0);

            if (bar) bar.style.width = pct + '%';
            if (fileEl) {
                fileEl.textContent = importState.fileName || '—';
                fileEl.title = importState.fileName || '';
            }
            if (stats) {
                const fmt = importState.formatLabel && importState.formatLabel !== 'Text' ? `${importState.formatLabel} · ` : '';
                const rowsTotal = importState.pipelineMeta?.rowsTotal || importState.pipelineMeta?.totalRows;
                const schemaRowsDone = importState.pipelineMeta?.schemaStreamState?.rowsDone ?? importState.pipelineMeta?.rowOffset;
                const rowsDone = importState.pipelineMeta?.cursors?.reduce((s, c) => s + (c.rowsDone || 0), 0);
                let statsText = '—';
                if (schemaRowsDone != null && rowsTotal) {
                    statsText = `${fmt}${Number(schemaRowsDone).toLocaleString()}/${Number(rowsTotal).toLocaleString()} rows · +${importState.recordsCreated} · ↺${importState.recordsMerged}`;
                } else if (rowsTotal && rowsDone != null && importState.pipelineMeta?.keyset) {
                    statsText = `${fmt}${rowsDone.toLocaleString()}/${Number(rowsTotal).toLocaleString()} rows · +${importState.recordsCreated} · ↺${importState.recordsMerged}`;
                } else if (importState.totalChunks) {
                    statsText = `${fmt}${importState.currentChunk}/${importState.totalChunks} · +${importState.recordsCreated} · ↺${importState.recordsMerged}`;
                }
                setImportStatsText(statsText, { animate: importState.running });
            }
            if (pauseBtn) {
                const bgActive = isBackgroundRunnerActive();
                const isPaused = importState.paused || importState.phase === 'paused' || importState.phase === 'awaiting_file' || importState.phase === 'error' || importState.phase === 'awaiting_pattern_config';
                const canPause = importState.running && !importState.paused && !bgActive;
                const canResume = !bgActive && (
                    (importState.running && importState.paused) ||
                    (!importState.running && isPaused) ||
                    (!importState.running && importState.phase === 'extracting')
                );
                const showPauseIcon = canPause;
                pauseBtn.textContent = showPauseIcon ? '⏸' : '▶';
                pauseBtn.title = showPauseIcon ? 'Pause import' : 'Resume import';
                pauseBtn.setAttribute('aria-label', showPauseIcon ? 'Pause import' : 'Resume import');
                pauseBtn.classList.toggle('hidden', !(canPause || canResume));
            }
            if (stopBtn) {
                const bgActive = isBackgroundRunnerActive();
})();
