        let workspaces = [];
        let folders = [];
        let currentFolder = null;
        let currentWorkspace = null;
        let currentTarget = null;
        let vpnStatus = { connected: false, logs: [] };
        let activeVpnFile = '';
        let saveNotesTimeout = null;
        let bountyRouteInitialized = false;

        function getBountyRouteFromUrl() {
            const params = new URLSearchParams(window.location.search);
            return {
                folderId: params.get('folder') || null,
                workspaceId: params.get('ws') || null,
                targetId: params.get('target') || null,
            };
        }

        function updateBountyUrl() {
            const params = new URLSearchParams();
            if (currentFolder && !currentWorkspace) params.set('folder', currentFolder.id);
            if (currentWorkspace) params.set('ws', currentWorkspace.id);
            if (currentTarget) params.set('target', currentTarget.id);
            const qs = params.toString();
            const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
            window.history.replaceState({ bountyView: true }, '', nextUrl);
        }

        function restoreBountyRoute() {
            const { folderId, workspaceId, targetId } = getBountyRouteFromUrl();
            if (!folderId && !workspaceId) return;

            if (folderId && !workspaceId) {
                const folder = folders.find(f => f.id === folderId);
                if (folder) {
                    currentFolder = folder;
                    renderWorkspaces();
                    return;
                }
            }

            if (!workspaceId) return;
            const workspace = workspaces.find(w => w.id === workspaceId);
            if (!workspace) return;

            enterWorkspace(workspace.id, { skipUrlUpdate: true });

            if (targetId) {
                const target = (workspace.targets || []).find(t => t.id === targetId);
                if (target) enterTarget(target.id, { skipUrlUpdate: true });
            }

            updateBountyUrl();
        }

        // Fetch Data
        async function fetchWorkspaces() {
            try {
                const res = await fetch('/api/bounty/workspaces');
                const data = await res.json();
                workspaces = data.workspaces || [];
                folders = data.folders || [];

                if (!bountyRouteInitialized) {
                    bountyRouteInitialized = true;
                    restoreBountyRoute();
                    if (currentWorkspace || currentFolder) return;
                }

                renderWorkspaces();
                
                // Keep active workspace synchronized
                if (currentWorkspace) {
                    const updatedWs = workspaces.find(w => w.id === currentWorkspace.id);
                    if (updatedWs) {
                        currentWorkspace = updatedWs;
                        if (currentTarget) {
                            const updatedTarget = (currentWorkspace.targets || []).find(t => t.id === currentTarget.id);
                            if (updatedTarget) {
                                currentTarget = updatedTarget;
                                updateTargetDetails();
                            }
                        } else {
                            renderTargets();
                        }
                    }
                }
            } catch(e) {
                console.error(e);
            }
        }

        async function fetchVpnStatus() {
            try {
                const res = await fetch('/api/bounty/vpn/status');
                const data = await res.json();
                vpnStatus = data;
                activeVpnFile = data.ovpnFile || '';
                
                // Update global IP header display
                const globalIpEl = document.getElementById('vpnGlobalIpDisplay');
                if (globalIpEl) {
                    if (vpnStatus.connected && vpnStatus.ip) {
                        globalIpEl.textContent = `IP: ${vpnStatus.ip}`;
                        globalIpEl.style.display = 'inline-block';
                    } else {
                        globalIpEl.style.display = 'none';
                    }
                }
                
                // Update VPN UI
                if (currentTarget) {
                    const isThisVpnRunning = vpnStatus.connected && activeVpnFile === currentTarget.ovpnFile;

                    
                    const statusInd = document.getElementById('vpnStatusIndicator');
                    const btnArea = document.getElementById('vpnActionBtnArea');
                    const activeFileNameEl = document.getElementById('activeVpnFileName');

                    if (activeFileNameEl) {
                        activeFileNameEl.textContent = currentTarget.ovpnFile 
                            ? `Active Config: ${currentTarget.ovpnFile.split('_')[0]}.ovpn` 
                            : 'No profile loaded';
                    }

                    if (isThisVpnRunning) {
                        const ipText = vpnStatus.ip ? `<span style="margin-left:8px; padding-left:8px; border-left:1px solid rgba(255,255,255,0.2); color:#60a5fa;">IP: ${vpnStatus.ip}</span>` : '';
                        const routeWarn = vpnStatus.routeWarnings ? `<span style="margin-left:8px; color:#f59e0b; font-size:10px;">Routes incomplete</span>` : '';
                        statusInd.innerHTML = `
                            <span style="display:inline-block; width:6px; height:6px; border-radius:50%; background:#10b981; animation: pulse 1s infinite;"></span>
                            <span style="color:#10b981; font-weight:bold; font-size: 11px;">CONNECTED</span>
                            ${ipText}
                            ${routeWarn}
                        `;
                        btnArea.innerHTML = `<button class="btn-vpn-disconnect action-icon-btn" style="display:flex; align-items:center; gap:6px; background:rgba(239, 68, 68, 0.15); color:#ef4444; border:1px solid rgba(239, 68, 68, 0.4); font-weight:normal; font-size:11px; padding:4px 8px; border-radius:3px; cursor:pointer;" onclick="disconnectVpn()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12"></rect></svg>
                            Stop Connection
                        </button>`;
                    } else if (vpnStatus.connecting && activeVpnFile === currentTarget.ovpnFile) {
                        statusInd.innerHTML = `
                            <span style="display:inline-block; width:6px; height:6px; border-radius:50%; background:#eab308; animation: pulse 1s infinite;"></span>
                            <span style="color:#eab308; font-weight:bold; font-size: 11px;">CONNECTING…</span>
                        `;
                        btnArea.innerHTML = `<button class="btn-vpn-disconnect action-icon-btn" style="display:flex; align-items:center; gap:6px; background:rgba(239, 68, 68, 0.15); color:#ef4444; border:1px solid rgba(239, 68, 68, 0.4); font-weight:normal; font-size:11px; padding:4px 8px; border-radius:3px; cursor:pointer;" onclick="disconnectVpn()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12"></rect></svg>
                            Cancel
                        </button>`;
                    } else if (vpnStatus.connected) {
                        statusInd.innerHTML = `<span style="color:var(--text-muted); font-size:11px;">Other Active</span>`;
                        btnArea.innerHTML = `<button style="display:flex; align-items:center; gap:6px; background:rgba(255,255,255,0.05); color:var(--text-muted); border:1px solid rgba(255,255,255,0.1); font-weight:normal; font-size:11px; padding:4px 8px; border-radius:3px; opacity:0.5; pointer-events:none;">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                            Tunnel Busy
                        </button>`;
                    } else if (currentTarget.ovpnFile) {
                        statusInd.innerHTML = `<span style="color:var(--text-muted); font-size:11px;">Profile Loaded</span>`;
                        btnArea.innerHTML = `<button class="btn-vpn-connect action-icon-btn" style="display:flex; align-items:center; gap:6px; background:rgba(16, 185, 129, 0.15); color:#10b981; border:1px solid rgba(16, 185, 129, 0.4); font-weight:normal; font-size:11px; padding:4px 8px; border-radius:3px; cursor:pointer;" onclick="connectVpn('${currentTarget.ovpnFile}')">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                            Start Connection
                        </button>`;
                    } else {
                        statusInd.innerHTML = `<span style="color:var(--text-muted); font-size:11px;">No VPN</span>`;
                        btnArea.innerHTML = `<button style="display:flex; align-items:center; gap:6px; background:rgba(255,255,255,0.05); color:var(--text-muted); border:1px solid rgba(255,255,255,0.1); font-weight:normal; font-size:11px; padding:4px 8px; border-radius:3px; opacity:0.5; pointer-events:none;">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                            No Profile
                        </button>`;
                    }
                }
                // Update logs
                const logsContainer = document.getElementById('vpnInlineLogs');
                if (logsContainer && vpnStatus.logs) {
                    logsContainer.textContent = vpnStatus.logs.join('\n') || 'Waiting for connection...';
                    logsContainer.scrollTop = logsContainer.scrollHeight;
                }
                
                renderWorkspaces();
                updateNmapConnectivityStatus();
            } catch(e) {}
        }

        async function copyVpnLogs() {
            const btn = document.getElementById('vpnCopyLogsBtn');
            const fromStatus = Array.isArray(vpnStatus?.logs) ? vpnStatus.logs.join('\n') : '';
            const fromDom = document.getElementById('vpnInlineLogs')?.textContent || '';
            const text = (fromStatus.trim() || fromDom.trim() || 'No VPN logs yet.');
            const payload = [
                '=== DEUS VPN Debug Logs ===',
                `Time: ${new Date().toISOString()}`,
                `Connected: ${vpnStatus?.connected ? 'yes' : 'no'}`,
                `IP: ${vpnStatus?.ip || 'n/a'}`,
                `Profile: ${vpnStatus?.ovpnFile || activeVpnFile || 'n/a'}`,
                '---',
                text,
                '=== End ===',
            ].join('\n');
            try {
                await navigator.clipboard.writeText(payload);
                if (btn) {
                    const prev = btn.textContent;
                    btn.textContent = 'Copied!';
                    btn.style.color = '#6ee7b7';
                    setTimeout(() => {
                        btn.textContent = prev || 'Copy logs';
                        btn.style.color = '#34d399';
                    }, 1500);
                }
            } catch (e) {
                // Fallback for older browsers / denied clipboard
                const ta = document.createElement('textarea');
                ta.value = payload;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
                if (btn) btn.textContent = 'Copied!';
                alert('VPN logs copied to clipboard.');
            }
        }

        function renderWorkspaces() {
            const grid = document.getElementById('projectGrid');
            grid.innerHTML = '';
            
            // If we are viewing a specific folder
            if (currentFolder) {
                // Render a back button card
                const backCard = document.createElement('div');
                backCard.className = 'project-card project-card--back';
                backCard.ondragover = (e) => { e.preventDefault(); backCard.classList.add('is-drag-over'); };
                backCard.ondragleave = () => { backCard.classList.remove('is-drag-over'); };
                backCard.ondrop = (e) => {
                    e.preventDefault();
                    backCard.classList.remove('is-drag-over');
                    const wsId = e.dataTransfer.getData('workspaceId');
                    if(wsId) {
                        const w = workspaces.find(w => w.id === wsId);
                        if(w && w.folderId === currentFolder.id) {
                            w.folderId = null;
                            saveData();
                            renderWorkspaces();
                        }
                    }
                };
                backCard.onclick = () => {
                    currentFolder = null;
                    renderWorkspaces();
                    updateBountyUrl();
                };
                backCard.innerHTML = `<div style="text-align:center; color:var(--text-muted);"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:8px;"><polyline points="15 18 9 12 15 6"></polyline></svg><br>Back to Hub</div>`;
                grid.appendChild(backCard);
                
                // Render workspaces in this folder
                const wsInFolder = workspaces.filter(w => w.folderId === currentFolder.id);
                wsInFolder.forEach(w => grid.appendChild(createWorkspaceCard(w)));
                return;
            }

            // Render Folders first
            folders.forEach(f => {
                const fWorkspaces = workspaces.filter(w => w.folderId === f.id);
                
                let previewGridHtml = '';
                for(let i=0; i<4; i++) {
                    if(i < fWorkspaces.length) {
                        let w = fWorkspaces[i];
                        let bg = 'rgba(255,255,255,0.05)';
                        let bgImage = w.imageFile ? `url('/api/bounty/img/${w.imageFile}')` : '';
                        
                        if(!w.imageFile) {
                            if(w.type === 'tryhackme') bg = 'linear-gradient(135deg, #ef4444, #7f1d1d)';
                            else if(w.type === 'hackthebox') bg = 'linear-gradient(135deg, #10b981, #064e3b)';
                        }
                        
                        let styleStr = '';
                        if (bgImage) {
                            styleStr = `background-image: ${bgImage};`;
                        } else {
                            styleStr = `background: ${bg};`;
                        }
                        previewGridHtml += `<div class="folder-preview-cell" style="${styleStr}"></div>`;
                    } else {
                        previewGridHtml += `<div class="folder-preview-cell folder-preview-cell--empty"></div>`;
                    }
                }
                
                const previewHtml = `
                    <div class="folder-preview-grid">
                        ${previewGridHtml}
                    </div>
                    <div class="folder-preview-overlay">
                        <div class="card-title folder-preview-title"><span>${f.name}</span></div>
                        <div class="folder-preview-count">${fWorkspaces.length} Project${fWorkspaces.length !== 1 ? 's' : ''}</div>
                    </div>
                `;
                
                const card = document.createElement('div');
                card.className = 'project-card project-card--folder';
                card.onclick = () => enterFolder(f.id);
                card.ondragover = (e) => { e.preventDefault(); card.classList.add('is-drag-over'); };
                card.ondragleave = () => { card.classList.remove('is-drag-over'); };
                card.ondrop = (e) => dropWorkspaceIntoFolder(e, f.id, card);
                
                card.innerHTML = `
                    ${fWorkspaces.length === 0 ? `
                    <div class="card-content" style="display:flex; flex-direction:column; justify-content:center; align-items:center; height:100%; text-align:center; position: relative; z-index: 3;">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:12px; opacity:0.7;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                        <div class="card-title" style="font-weight: 500; font-size: 11px;"><span>${f.name}</span></div>
                        <div style="font-size: 9px; color: var(--text-muted); margin-top: 4px;">Empty Folder</div>
                    </div>
                    ` : previewHtml}
                    <div class="card-actions" style="position:absolute; top:8px; right:8px; display:flex; z-index: 4;">
                        <button class="action-icon-btn action-icon-btn--overlay" onclick="event.stopPropagation(); deleteFolder('${f.id}')" title="Delete folder (keeps workspaces)">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                    </div>
                `;
                grid.appendChild(card);
            });

            // Render root workspaces
            const rootWorkspaces = workspaces.filter(w => !w.folderId);
            rootWorkspaces.forEach(w => grid.appendChild(createWorkspaceCard(w)));
        }
        
        function createWorkspaceCard(w) {
            const card = document.createElement('div');
            card.className = 'project-card';
            card.draggable = true;
            card.ondragstart = (e) => {
                e.dataTransfer.setData('workspaceId', w.id);
            };
            card.ondragover = (e) => {
                e.preventDefault();
                if (!w.folderId) card.style.opacity = '0.7';
            };
            card.ondragleave = (e) => {
                card.style.opacity = '1';
            };
            card.ondrop = (e) => {
                card.style.opacity = '1';
                if (!w.folderId) dropWorkspaceOntoWorkspace(e, w.id);
            };
            
            let bannerClass = 'default-banner-custom';
            if (w.type === 'tryhackme') bannerClass = 'default-banner-thm';
            else if (w.type === 'hackthebox') bannerClass = 'default-banner-htb';
            
            const bannerStyle = w.imageFile 
                ? `background-image: url('/api/bounty/img/${w.imageFile}')` 
                : '';

            card.innerHTML = `
                <div class="card-banner ${w.imageFile ? '' : bannerClass}" style="${bannerStyle}">
                    <span class="type-badge ${w.type}">${w.type === 'tryhackme' ? 'TryHackMe' : (w.type === 'hackthebox' ? 'HackTheBox' : 'Custom')}</span>
                    <div class="card-actions">
                        <button class="action-icon-btn" onclick="event.stopPropagation(); openEditWorkspaceModal('${w.id}')" title="Edit workspace">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                        </button>
                        <button class="action-icon-btn" onclick="event.stopPropagation(); deleteWorkspace('${w.id}')" title="Delete workspace">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                    </div>
                </div>
                <div class="card-content">
                    <div class="card-title">
                        <span>${w.name}</span>
                    </div>
                    <p class="card-desc">${w.description || 'No objectives defined.'}</p>
                    <button class="card-btn" onclick="enterWorkspace('${w.id}')">View Targets →</button>
                </div>
            `;
            return card;
        }

        // Drag and drop handlers
        async function dropWorkspaceOntoWorkspace(e, targetWsId) {
            e.preventDefault();
            const sourceWsId = e.dataTransfer.getData('workspaceId');
            if (!sourceWsId || sourceWsId === targetWsId) return;

            const folderName = prompt('Group these workspaces into a folder. Enter folder name:');
            if (!folderName) return;

            try {
                // 1. Create folder
                let res = await fetch('/api/bounty/folders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: folderName })
                });
                let data = await res.json();
                if (!data.success) return;
                
                const newFolderId = data.folder.id;

                // 2. Assign both workspaces to the new folder
                await fetch(`/api/bounty/workspaces/${sourceWsId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ folderId: newFolderId })
                });
                await fetch(`/api/bounty/workspaces/${targetWsId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ folderId: newFolderId })
                });

                fetchWorkspaces();
            } catch(err) {
                console.error('Error grouping workspaces:', err);
            }
        }

        async function dropWorkspaceIntoFolder(e, folderId, cardEl) {
            e.preventDefault();
            cardEl.classList.remove('is-drag-over');
            const sourceWsId = e.dataTransfer.getData('workspaceId');
            if (!sourceWsId) return;

            try {
                await fetch(`/api/bounty/workspaces/${sourceWsId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ folderId: folderId })
                });
                fetchWorkspaces();
            } catch(err) {
                console.error('Error moving workspace to folder:', err);
            }
        }

        async function deleteFolder(folderId) {
            if (!confirm('Delete this folder? The workspaces inside will be kept.')) return;
            try {
                await fetch(`/api/bounty/folders/${folderId}`, { method: 'DELETE' });
                fetchWorkspaces();
            } catch(err) {
                console.error(err);
            }
        }

        function enterFolder(folderId) {
            const f = folders.find(fld => fld.id === folderId);
            if (!f) return;
            currentFolder = f;
            currentWorkspace = null;
            currentTarget = null;
            renderWorkspaces();
            updateBountyUrl();
        }

        function renderTargets() {
            if (!currentWorkspace) return;
            const grid = document.getElementById('targetGrid');
            grid.innerHTML = '';
            
            document.getElementById('targetListTitle').textContent = `${currentWorkspace.name} Targets`;

            const targets = currentWorkspace.targets || [];
            if (targets.length === 0) {
                grid.innerHTML = '<p style="color:var(--text-muted); font-size:14px; padding:20px;">No targets created yet. Add one above.</p>';
            }

            targets.forEach(t => {
                const card = document.createElement('div');
                card.className = 'project-card project-card--target';
                
                let subName = '';
                if (currentWorkspace.type === 'tryhackme') subName = `Room: ${t.roomName || 'unnamed'}`;
                else if (currentWorkspace.type === 'hackthebox') subName = `Machine: ${t.machineName || 'unnamed'}`;

                card.innerHTML = `
                    <div class="card-content" style="height: 100%; display: flex; flex-direction: column;">
                        <div class="card-title" style="display:flex; justify-content:space-between; align-items:flex-start;">
                            <div>
                                <span>${t.name}</span>
                                <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${subName}</div>
                                <div style="font-size:11px; color:#10b981; margin-top:2px;">IP: ${t.targetIp || 'None'}</div>
                            </div>
                            <div class="card-actions" style="position:static; opacity:1; padding:0; background:none;">
                                <button class="action-icon-btn" onclick="event.stopPropagation(); openEditTargetModal('${t.id}')" title="Edit target">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                                </button>
                                <button class="action-icon-btn" onclick="event.stopPropagation(); deleteTarget('${t.id}')" title="Delete target">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                                </button>
                            </div>
                        </div>
                        <p class="card-desc" style="flex:1;">${t.description || 'No details provided.'}</p>
                        <button class="card-btn" onclick="enterTarget('${t.id}')">Enter Workspace →</button>
                    </div>
                `;
                grid.appendChild(card);
            });
        }

        // Navigation logic
        function enterWorkspace(id, options = {}) {
            const w = workspaces.find(ws => ws.id === id);
            if (!w) return;
            currentWorkspace = w;
            currentTarget = null;
            currentFolder = null;
            
            document.getElementById('hubView').style.display = 'none';
            document.getElementById('workspaceView').style.display = 'none';
            document.getElementById('targetListView').style.display = 'block';
            document.getElementById('bountyTitle').innerHTML = `Workspace: ${w.name} <span class="cursor">_</span>`;
            
            renderTargets();
            if (!options.skipUrlUpdate) updateBountyUrl();
        }
        
        function enterTarget(id, options = {}) {
            if (!currentWorkspace) return;
            const t = (currentWorkspace.targets || []).find(target => target.id === id);
            if (!t) return;
            currentTarget = t;
            
            document.getElementById('targetListView').style.display = 'none';
            document.getElementById('workspaceView').style.display = 'grid';
            document.getElementById('bountyTitle').textContent = `Target: ${t.name}`;
            
            updateTargetDetails();
            fetchVpnStatus();
            if (!options.skipUrlUpdate) updateBountyUrl();
        }

        function showHub() {
            currentWorkspace = null;
            currentTarget = null;
            currentFolder = null;
            document.getElementById('targetListView').style.display = 'none';
            document.getElementById('workspaceView').style.display = 'none';
            document.getElementById('vpnToggleHeaderBtn').style.display = 'none';
            document.getElementById('vpnHeaderBar').style.display = 'none';
            document.getElementById('hubView').style.display = 'block';
            document.getElementById('bountyTitle').innerHTML = 'Bounty <span class="cursor">_</span>';
            updateBountyUrl();
            fetchWorkspaces();
        }

        function handleBountyBack() {
            if (currentTarget) {
                currentTarget = null;
                document.getElementById('workspaceView').style.display = 'none';
                document.getElementById('targetListView').style.display = 'block';
                document.getElementById('vpnToggleHeaderBtn').style.display = 'none';
                document.getElementById('vpnHeaderBar').style.display = 'none';
                document.getElementById('bountyTitle').innerHTML = `Workspace: ${currentWorkspace.name} <span class="cursor">_</span>`;
                renderTargets();
                updateBountyUrl();
            } else if (currentWorkspace) {
                showHub();
            } else if (currentFolder) {
                currentFolder = null;
                renderWorkspaces();
                updateBountyUrl();
            } else {
                if (window.DeusNav) DeusNav.goBack('/');
                else window.location.href = '/';
            }
        }
        window.handleBountyBack = handleBountyBack;

        function updateTargetDetails() {
            if (!currentWorkspace || !currentTarget) return;
            const t = currentTarget;

            document.getElementById('wsTitle').textContent = t.name;
            
            let sub = 'Custom Target';
            if (currentWorkspace.type === 'tryhackme') sub = `Room: ${t.roomName || 'unnamed'}`;
            else if (currentWorkspace.type === 'hackthebox') sub = `Machine: ${t.machineName || 'unnamed'}`;
            document.getElementById('wsSubtitle').textContent = sub;

            const badge = document.getElementById('wsTypeBadge');
            badge.className = `type-badge ${currentWorkspace.type}`;
            badge.textContent = currentWorkspace.type === 'tryhackme' ? 'TryHackMe' : (currentWorkspace.type === 'hackthebox' ? 'HackTheBox' : 'Custom');

            document.getElementById('wsTargetIp').textContent = t.targetIp || '10.10.10.10';
            document.getElementById('wsDesc').textContent = t.description || 'No scope described.';
            
            // Show VPN toggle in header (always available for targets)
            document.getElementById('vpnToggleHeaderBtn').style.display = 'flex';
            
            // Reset VPN header dropdown state
            isVpnHeaderExpanded = false;
            document.getElementById('vpnHeaderBarWrapper').style.maxHeight = '0px';
            document.getElementById('vpnToggleHeaderBtn').style.background = 'rgba(16, 185, 129, 0.15)';

            // Notes section removed
            // Render Checklist
            renderChecklist();
        }

        let isVpnHeaderExpanded = false;
        window.toggleVpnHeader = function() {
            const wrapper = document.getElementById('vpnHeaderBarWrapper');
            if (!wrapper) return;
            isVpnHeaderExpanded = !isVpnHeaderExpanded;
            if (isVpnHeaderExpanded) {
                wrapper.style.maxHeight = '1000px';
                wrapper.style.marginBottom = '20px';
                document.getElementById('vpnToggleHeaderBtn').style.background = 'rgba(16, 185, 129, 0.25)';
            } else {
                wrapper.style.maxHeight = '0px';
                wrapper.style.marginBottom = '0px';
                document.getElementById('vpnToggleHeaderBtn').style.background = 'rgba(16, 185, 129, 0.15)';
            }
        }

        function copyTargetIp() {
            const ip = document.getElementById('wsTargetIp').textContent;
            navigator.clipboard.writeText(ip);
        }

        // Checklist logic
        // Checklist logic
        // Checklist logic
        function renderChecklist() {
            const list = document.getElementById('checklistItems');
            list.innerHTML = '';
            
            const tasks = currentTarget.checklist || [];
            
            if (tasks.length === 0) {
                // Prepopulate Cyber Kill Chain
                tasks.push({ text: 'Reconnaissance: Gathering information about the target.', completed: false });
                tasks.push({ text: 'Weaponization: Creating a malicious payload.', completed: false });
                tasks.push({ text: 'Delivery: Transmitting the payload to the target.', completed: false });
                tasks.push({ text: 'Exploitation: Executing the payload to exploit vulnerabilities.', completed: false });
                tasks.push({ text: 'Installation: Installing malware on the target system.', completed: false });
                tasks.push({ text: 'Command and Control (C2): Establishing a communication channel with the compromised system.', completed: false });
                tasks.push({ text: 'Actions on Objectives: Carrying out the intended actions, such as data theft or system damage', completed: false });
                currentTarget.checklist = tasks;
                saveTargetState();
            }

            tasks.forEach((t, i) => {
                const text = (t.text || '').toLowerCase();
                let phase = null;
                if (i === 0 || text.includes('reconnaissance')) phase = 'recon';
                else if (i === 1 || text.includes('weaponization')) phase = 'weaponize';
                else if (i === 2 || text.includes('delivery')) phase = 'delivery';
                else if (i === 3 || text.includes('exploitation')) phase = 'exploit';
                else if (i === 4 || text.includes('installation')) phase = 'install';
                else if (i === 5 || text.includes('command and control') || text.includes('c2')) phase = 'c2';
                else if (i === 6 || text.includes('actions on objectives')) phase = 'actions';

                const el = document.createElement('div');
                el.className = `kill-chain-item${phase ? ` kill-chain-item--${phase}` : ''}${t.completed ? ' completed' : ''}`;
                el.innerHTML = `
                    <div class="kill-chain-circle" onclick="toggleTask(${i})">
                        ${t.completed ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
                    </div>
                    <div class="kill-chain-content">
                        <span class="kill-chain-text">${t.text}</span>
                        ${phase ? renderPhaseToolbox(phase) : ''}
                    </div>
                    ${phase === 'recon' ? `
                    <div class="kill-chain-asset" aria-hidden="true">
                        <img src="assets/penplus.gif" alt="" class="kill-chain-penplus-gif" />
                    </div>` : ''}
                `;
                list.appendChild(el);
            });

            if (activeReconTool) {
                const meta = ReconTools.TOOL_META[activeReconTool];
                const panel = document.getElementById(`${meta?.phase}ConfigPanel`) || getActiveConfigPanel();
                if (panel) {
                    panel.classList.add('open');
                    document.querySelectorAll('.btn-recon-config').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.tool === activeReconTool);
                    });
                    renderReconConfigPanel();
                    if (activeReconTool === 'nmap') updateNmapConnectivityStatus();
                    else updateReconConnectivityStatus(activeReconTool);
                }
            }
        }

        let activeReconTool = null;
        const reconConfigs = {};
        const RECON_SECTION_DEFAULTS = { profile: true, options: false, preview: true };

        function renderPhaseToolbox(phase) {
            const ids = typeof ReconTools.toolsForPhase === 'function'
                ? ReconTools.toolsForPhase(phase)
                : [];
            
            if (ids.length === 0) return '';

            const groups = typeof ReconTools.groupToolsByCategory === 'function'
                ? ReconTools.groupToolsByCategory(ids)
                : [{ category: 'Tools', tools: ids }];
            
            let title = 'Tools';
            if (phase === 'recon') title = 'Recon tools (THM · HTB)';
            else if (phase === 'weaponize') title = 'Weaponization tools';
            else if (phase === 'delivery') title = 'Delivery tools';
            else if (phase === 'exploit') title = 'Exploit tools (THM · HTB)';
            else if (phase === 'install') title = 'Installation tools';
            else if (phase === 'c2') title = 'C2 Frameworks';
            else if (phase === 'actions') title = 'Post-Exploitation tools';

            const panelId = `${phase}ConfigPanel`;
            const statusId = `${phase}ConnectivityStatus`;

            return `
                <div class="recon-toolbox" data-phase="${phase}">
                    <div class="recon-toolbox-label">${title}</div>
                    ${groups.map(g => `
                        <div class="recon-tool-category">
                            <div class="recon-tool-category-label">${g.category}</div>
                            <div class="recon-tools-grid">
                                ${g.tools.map(id => {
                                    const m = ReconTools.TOOL_META[id];
                                    return `
                                    <div class="recon-tool-item" data-tool="${id}">
                                        <button type="button" class="btn-recon-run accent-${m.accent}" onclick="runReconTool('${id}')" title="Run ${m.label}">${m.label}</button>
                                        <button type="button" class="btn-recon-config" data-tool="${id}" onclick="toggleReconConfig('${id}')" title="Configure ${m.label}" aria-label="Configure ${m.label}">
                                            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>
                                        </button>
                                    </div>`;
                                }).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
                <div id="${panelId}" class="nmap-config-panel"></div>
                <div id="${statusId}" class="nmap-connectivity-status"></div>`;
        }

        function getReconTargetContext() {
            return {
                ip: document.getElementById('wsTargetIp')?.textContent?.trim() || '',
                name: currentTarget?.name || '',
            };
        }

        function getReconConfig(toolId) {
            if (toolId === 'nmap') return nmapConfig;
            if (!reconConfigs[toolId]) reconConfigs[toolId] = ReconTools.loadConfig(toolId);
            return reconConfigs[toolId];
        }

        function setReconConfig(toolId, config) {
            if (toolId === 'nmap') {
                nmapConfig = config;
                NmapConfig.saveNmapConfig(config);
                return;
            }
            const normalized = typeof ReconTools.normalizeConfig === 'function'
                ? ReconTools.normalizeConfig(toolId, config)
                : config;
            reconConfigs[toolId] = normalized;
            ReconTools.saveConfig(toolId, normalized);
        }

        function getActiveConfigPanel() {
            const phase = activeReconTool ? ReconTools.TOOL_META[activeReconTool]?.phase : null;
            if (phase) {
                const el = document.getElementById(`${phase}ConfigPanel`);
                if (el) return el;
            }
            return document.getElementById('reconConfigPanel');
        }

        function getActiveStatusBox() {
            const phase = activeReconTool ? ReconTools.TOOL_META[activeReconTool]?.phase : null;
            if (phase) {
                const el = document.getElementById(`${phase}ConnectivityStatus`);
                if (el) return el;
            }
            return document.getElementById('reconConnectivityStatus');
        }

        function loadReconSectionExpanded(toolId) {
            try {
                return { ...RECON_SECTION_DEFAULTS, ...JSON.parse(localStorage.getItem('reconSectionExpanded_' + toolId) || '{}') };
            } catch (_) {
                return { ...RECON_SECTION_DEFAULTS };
            }
        }

        function reconAccordionSection(toolId, sectionId, title, hint, bodyHtml) {
            const expanded = loadReconSectionExpanded(toolId);
            const open = !!expanded[sectionId];
            return `
                <div class="nmap-accordion ${open ? 'open' : ''}" data-section="${sectionId}">
                    <button type="button" class="nmap-accordion-toggle" onclick="toggleReconSection('${toolId}', '${sectionId}')" aria-expanded="${open}">
                        <span class="nmap-accordion-left">
                            <span class="nmap-accordion-indicator" aria-hidden="true">
                                <span class="ind-plus">+</span>
                                <span class="ind-minus">−</span>
                            </span>
                            <span class="nmap-section-label">${title}</span>
                        </span>
                        ${hint ? `<span class="nmap-section-hint">${hint}</span>` : ''}
                    </button>
                    <div class="nmap-accordion-body"${open ? '' : ' hidden'}>
                        <div class="nmap-accordion-inner">${bodyHtml}</div>
                    </div>
                </div>
            `;
        }

        function toggleReconSection(toolId, sectionId) {
            const section = document.querySelector(`#reconConfigPanel .nmap-accordion[data-section="${sectionId}"], #exploitConfigPanel .nmap-accordion[data-section="${sectionId}"]`);
            if (!section) return;
            const willOpen = !section.classList.contains('open');
            section.classList.toggle('open', willOpen);
            section.querySelector('.nmap-accordion-toggle')?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            const body = section.querySelector('.nmap-accordion-body');
            if (body) body.hidden = !willOpen;
            const expanded = loadReconSectionExpanded(toolId);
            expanded[sectionId] = willOpen;
            localStorage.setItem('reconSectionExpanded_' + toolId, JSON.stringify(expanded));
        }

        function renderReconField(toolId, field) {
            const fid = `recon_${toolId}_${field.key}`;
            if (field.type === 'preset' || field.type === 'select') {
                const cfg = getReconConfig(toolId);
                const opts = (field.options || []).map(([val, label]) =>
                    `<option value="${val}"${cfg[field.key] === val ? ' selected' : ''}>${label}</option>`
                ).join('');
                const change = field.type === 'preset'
                    ? `applyReconPreset('${toolId}', this.value)`
                    : `updateReconConfigField('${toolId}', '${field.key}', this.value)`;
                return `<label class="nmap-field${field.type === 'preset' ? '' : ''}">${field.label || 'Option'}
                    <select id="${fid}" class="nmap-select" onchange="${change}">${opts}</select>
                </label>`;
            }
            if (field.type === 'text') {
                const cfg = getReconConfig(toolId);
                return `<label class="nmap-field nmap-field-wide">${field.label}
                    <input id="${fid}" class="nmap-input" type="text" placeholder="${field.placeholder || ''}" value="${cfg[field.key] || ''}" oninput="updateReconConfigField('${toolId}', '${field.key}', this.value)">
                </label>`;
            }
            if (field.type === 'checkbox') {
                const cfg = getReconConfig(toolId);
                const checked = cfg[field.key] ? ' checked' : '';
                return `<label class="nmap-chip"><input type="checkbox" id="${fid}"${checked} onchange="updateReconConfigField('${toolId}', '${field.key}', this.checked)"><span>${field.label}</span></label>`;
            }
            return '';
        }

        function renderGenericReconPanel(toolId) {
            const panel = getActiveConfigPanel();
            const schema = ReconTools.getPanelSchema(toolId);
            if (!panel || !schema) return;
            const { ip, name } = getReconTargetContext();
            const config = getReconConfig(toolId);
            const validation = ReconTools.validate(toolId, config, ip, name);
            const preview = validation.target
                ? ReconTools.buildCommand(toolId, config, ip, name)
                : 'Set a target to preview the command';

            const sectionsHtml = schema.sections.map(sec =>
                reconAccordionSection(toolId, sec.id, sec.title, sec.hint,
                    `<div class="nmap-config-grid">${sec.fields.map(f => renderReconField(toolId, f)).join('')}</div>`
                )
            ).join('');

            panel.innerHTML = `
                <div class="nmap-panel-header">
                    <div class="nmap-panel-heading">
                        <div class="nmap-panel-title">${schema.title}</div>
                        <div class="nmap-panel-subtitle">${ReconTools.TOOL_META[toolId].label} · ${validation.target || ip || name || 'no target set'}</div>
                    </div>
                    <div class="nmap-panel-header-actions">
                        <span class="nmap-valid-badge ${validation.valid ? 'ok' : 'bad'}">${validation.valid ? 'Valid' : 'Invalid'}</span>
                        <button class="nmap-panel-close" onclick="toggleReconConfig('', true)" title="Close">×</button>
                    </div>
                </div>
                <div class="nmap-panel-body nmap-scroll">
                    <div class="nmap-accordion-list">${sectionsHtml}
                        ${reconAccordionSection(toolId, 'preview', 'Command Preview', 'Copy · run', `
                            <div class="nmap-preview-row">
                                <button type="button" class="btn-nmap-ghost" onclick="copyReconPreview('${toolId}')">Copy command</button>
                            </div>
                            <div class="nmap-command-preview ${validation.valid ? '' : 'invalid'}">
                                <code id="reconCommandPreview">${preview.replace(/</g, '&lt;')}</code>
                            </div>
                        `)}
                    </div>
                </div>
                <div class="nmap-config-actions">
                    <button class="btn-nmap-primary" id="reconRunBtn" onclick="runReconTool('${toolId}')" ${validation.valid ? '' : 'disabled'}>Run ${ReconTools.TOOL_META[toolId].label}</button>
                </div>
            `;
            syncReconConfigForm(toolId);
        }

        function renderReconConfigPanel() {
            if (!activeReconTool) return;
            if (activeReconTool === 'nmap') renderNmapConfigPanel();
            else renderGenericReconPanel(activeReconTool);
        }

        function syncReconConfigForm(toolId) {
            const config = getReconConfig(toolId);
            const schema = ReconTools.getPanelSchema(toolId);
            if (!schema) return;
            schema.sections.forEach(sec => {
                sec.fields.forEach(field => {
                    const el = document.getElementById(`recon_${toolId}_${field.key}`);
                    if (!el) return;
                    if (field.type === 'checkbox') {
                        el.checked = !!config[field.key];
                        el.closest('.nmap-chip')?.classList.toggle('active', !!config[field.key]);
                    } else if (el.tagName === 'SELECT' || el.tagName === 'INPUT') {
                        el.value = config[field.key] ?? '';
                    }
                });
            });
            refreshReconPreview(toolId);
        }

        function applyReconPreset(toolId, preset) {
            const next = ReconTools.applyPreset(toolId, preset, getReconConfig(toolId));
            setReconConfig(toolId, next);
            renderReconConfigPanel();
        }

        function updateReconConfigField(toolId, key, value) {
            const config = { ...getReconConfig(toolId), [key]: value, preset: 'custom' };
            setReconConfig(toolId, config);
            // Re-render when mode/OS changes so incompatible fields clear in the UI
            if (key === 'mode' || key === 'os' || key === 'preset') {
                renderReconConfigPanel();
                return;
            }
            refreshReconPreview(toolId);
            syncReconConfigForm(toolId);
        }

        function refreshReconPreview(toolId) {
            if (toolId === 'nmap') {
                refreshNmapPreview();
                return;
            }
            const { ip, name } = getReconTargetContext();
            const config = getReconConfig(toolId);
            const result = ReconTools.validate(toolId, config, ip, name);
            const preview = document.getElementById('reconCommandPreview');
            if (preview) {
                preview.textContent = result.target
                    ? ReconTools.buildCommand(toolId, config, ip, name)
                    : 'Set a target to preview the command';
            }
            const panel = getActiveConfigPanel();
            const badge = panel?.querySelector('.nmap-valid-badge');
            if (badge) {
                badge.textContent = result.valid && result.target ? 'Valid' : 'Invalid';
                badge.className = `nmap-valid-badge ${result.valid && result.target ? 'ok' : 'bad'}`;
            }
            const previewWrap = panel?.querySelector('.nmap-command-preview');
            if (previewWrap) previewWrap.classList.toggle('invalid', !result.valid);
            const runBtn = document.getElementById('reconRunBtn');
            if (runBtn) runBtn.disabled = !result.valid || !result.target;
            const warnBox = getActiveStatusBox();
            if (warnBox && result.warnings?.length) {
                warnBox.innerHTML = result.warnings.slice(0, 3).map(w => `<span class="nmap-status-info">${w}</span>`).join(' ');
            }
        }

        function copyReconPreview(toolId) {
            const { ip, name } = getReconTargetContext();
            const cmd = ReconTools.buildCommand(toolId, getReconConfig(toolId), ip, name);
            if (cmd) navigator.clipboard.writeText(cmd);
        }

        function toggleReconConfig(toolId, forceClose = false) {
            // Close any open panels first when switching phases/tools
            document.querySelectorAll('.nmap-config-panel').forEach(p => p.classList.remove('open'));

            const meta = toolId ? ReconTools.TOOL_META[toolId] : null;
            const phase = meta?.phase || 'recon';
            const panel = document.getElementById(phase === 'exploit' ? 'exploitConfigPanel' : 'reconConfigPanel')
                || getActiveConfigPanel();
            if (!panel) return;

            if (forceClose || !toolId) {
                activeReconTool = null;
                document.querySelectorAll('.btn-recon-config').forEach(btn => btn.classList.remove('active'));
                return;
            }

            if (activeReconTool === toolId) {
                activeReconTool = null;
                document.querySelectorAll('.btn-recon-config').forEach(btn => btn.classList.remove('active'));
                return;
            }

            activeReconTool = toolId;
            panel.classList.add('open');
            document.querySelectorAll('.btn-recon-config').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tool === toolId);
            });
            renderReconConfigPanel();
            if (toolId === 'nmap') updateNmapConnectivityStatus();
            else updateReconConnectivityStatus(toolId);
        }

        function updateReconConnectivityStatus(toolId) {
            const meta = ReconTools.TOOL_META[toolId];
            const box = document.getElementById(meta?.phase === 'exploit' ? 'exploitConnectivityStatus' : 'reconConnectivityStatus')
                || getActiveStatusBox();
            if (!box) return;
            const { ip, name } = getReconTargetContext();
            const result = ReconTools.validate(toolId, getReconConfig(toolId), ip, name);
            if (!result.target) {
                box.innerHTML = '<span class="nmap-status-warn">Set a target name (domain) or IP on the workspace.</span>';
                return;
            }
            box.innerHTML = result.warnings.slice(0, 2).map(w => `<span class="nmap-status-info">${w}</span>`).join(' ');
        }

        async function runReconTool(toolId) {
            if (toolId === 'nmap') {
                runNmapScan();
                return;
            }
            const { ip, name } = getReconTargetContext();
            const config = getReconConfig(toolId);
            const result = ReconTools.validate(toolId, config, ip, name);
            if (!result.valid) {
                alert('Fix validation errors before running:\n\n' + result.errors.join('\n'));
                toggleReconConfig(toolId);
                refreshReconPreview(toolId);
                return;
            }
            const meta = ReconTools.TOOL_META[toolId];
            if (meta.needsVpn && !vpnStatus.connected) {
                if (!confirm('VPN is not connected. Run anyway?')) return;
            }
            
            const command = ReconTools.buildCommand(toolId, config, ip, name);
            await executeToolAutomated(meta.label, command, meta.tabLabel || meta.label);
        }

        let nmapConfig = NmapConfig.loadNmapConfig();
        let nmapScriptSearchQuery = '';

        const NMAP_SECTION_DEFAULTS = {
            profile: true,
            scan: false,
            scripts: false,
            ports: false,
            validation: false,
            preview: false,
        };

        function loadNmapSectionExpanded() {
            try {
                return { ...NMAP_SECTION_DEFAULTS, ...JSON.parse(localStorage.getItem('nmapSectionExpanded') || '{}') };
            } catch (_) {
                return { ...NMAP_SECTION_DEFAULTS };
            }
        }

        let nmapSectionExpanded = loadNmapSectionExpanded();

        function nmapAccordionSection(id, title, hint, bodyHtml) {
            const open = !!nmapSectionExpanded[id];
            return `
                <div class="nmap-accordion ${open ? 'open' : ''}" data-section="${id}">
                    <button type="button" class="nmap-accordion-toggle" onclick="toggleNmapSection('${id}')" aria-expanded="${open}">
                        <span class="nmap-accordion-left">
                            <span class="nmap-accordion-indicator" aria-hidden="true">
                                <span class="ind-plus">+</span>
                                <span class="ind-minus">−</span>
                            </span>
                            <span class="nmap-section-label">${title}</span>
                        </span>
                        ${hint ? `<span class="nmap-section-hint">${hint}</span>` : ''}
                    </button>
                    <div class="nmap-accordion-body"${open ? '' : ' hidden'}>
                        <div class="nmap-accordion-inner">${bodyHtml}</div>
                    </div>
                </div>
            `;
        }

        function toggleNmapSection(id) {
            const section = document.querySelector(`.nmap-accordion[data-section="${id}"]`);
            if (!section) return;
            const willOpen = !section.classList.contains('open');
            section.classList.toggle('open', willOpen);
            section.querySelector('.nmap-accordion-toggle')?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            const body = section.querySelector('.nmap-accordion-body');
            if (body) body.hidden = !willOpen;
            nmapSectionExpanded[id] = willOpen;
            localStorage.setItem('nmapSectionExpanded', JSON.stringify(nmapSectionExpanded));
        }

        function renderNmapConfigPanel() {
            const panel = document.getElementById('reconConfigPanel') || getActiveConfigPanel();
            if (!panel) return;
            nmapSectionExpanded = loadNmapSectionExpanded();
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim() || '';
            const validation = NmapConfig.validateNmapConfig(nmapConfig, ip || '0.0.0.0');
            const preview = ip ? NmapConfig.buildNmapCommand(ip, nmapConfig) : 'nmap …';

            panel.innerHTML = `
                <div class="nmap-panel-header">
                    <div class="nmap-panel-heading">
                        <div class="nmap-panel-title">Nmap Scan Builder</div>
                        <div class="nmap-panel-subtitle">Validated command construction · ${ip || 'no target set'}</div>
                    </div>
                    <div class="nmap-panel-header-actions">
                        <span class="nmap-valid-badge ${validation.valid ? 'ok' : 'bad'}">${validation.valid ? 'Valid' : 'Invalid'}</span>
                        <button class="nmap-panel-close" onclick="toggleReconConfig('', true)" title="Close">×</button>
                    </div>
                </div>

                <div class="nmap-panel-body nmap-scroll">
                    <div class="nmap-accordion-list">
                    ${nmapAccordionSection('profile', 'Scan Profile', 'Presets', `
                        <select id="nmapPreset" class="nmap-select" onchange="applyNmapPreset(this.value)">
                            <option value="lab-default">Lab Default · -Pn -sV -sC · top 1000</option>
                            <option value="host-discovery">Host Discovery · -sn (from notes)</option>
                            <option value="full-syn">Full SYN · -sS -sV -sC -O -p-</option>
                            <option value="quick">Quick Recon · -Pn -sT · top 100</option>
                            <option value="full">Full Audit · -Pn -A · all ports</option>
                            <option value="stealth">Stealth · -Pn -sS · T2</option>
                            <option value="vuln-audit">Vuln Scripts · --script vuln</option>
                            <option value="custom">Custom</option>
                        </select>
                    `)}

                    ${nmapAccordionSection('scan', 'Host Discovery & Scan Type', 'Flags', `
                        <div class="nmap-chip-grid nmap-chip-grid-4">
                            <label class="nmap-chip"><input type="checkbox" id="nmapSkipPing" onchange="updateNmapConfigField('skipPing', this.checked)"><span>-Pn</span><small>Skip ping</small></label>
                            <label class="nmap-chip"><input type="checkbox" id="nmapVersion" onchange="updateNmapConfigField('version', this.checked)"><span>-sV</span><small>Version</small></label>
                            <label class="nmap-chip"><input type="checkbox" id="nmapAggressive" onchange="updateNmapConfigField('aggressive', this.checked)"><span>-A</span><small>OS + traceroute</small></label>
                            <label class="nmap-chip"><input type="checkbox" id="nmapSynScan" onchange="updateNmapConfigField('synScan', this.checked)"><span>-sS</span><small>SYN scan</small></label>
                            <label class="nmap-chip"><input type="checkbox" id="nmapConnectScan" onchange="updateNmapConfigField('connectScan', this.checked)"><span>-sT</span><small>TCP connect</small></label>
                        </div>
                    `)}

                    ${nmapAccordionSection('scripts', 'NSE Scripts', 'Search · wildcards', `
                        <div class="nmap-script-mode-row">
                            <label class="nmap-mode-option"><input type="radio" name="nmapScriptMode" value="none" onchange="setNmapScriptMode('none')"><span>None</span></label>
                            <label class="nmap-mode-option"><input type="radio" name="nmapScriptMode" value="default" onchange="setNmapScriptMode('default')"><span>Default (-sC)</span></label>
                            <label class="nmap-mode-option"><input type="radio" name="nmapScriptMode" value="custom" onchange="setNmapScriptMode('custom')"><span>Custom</span></label>
                        </div>
                        <div id="nmapScriptPicker" class="nmap-script-picker">
                            <div class="nmap-script-toolbar">
                                <input id="nmapScriptSearch" class="nmap-input" type="text" placeholder="Search scripts or wildcards…" oninput="filterNmapScripts(this.value)">
                                <button type="button" class="btn-nmap-ghost" onclick="addNmapWildcardPrompt()">+ Wildcard</button>
                            </div>
                            <div id="nmapSelectedScripts" class="nmap-selected-scripts"></div>
                            <div id="nmapScriptList" class="nmap-script-list nmap-scroll"></div>
                            <div class="nmap-script-custom-row">
                                <input id="nmapCustomScriptInput" class="nmap-input" type="text" placeholder="Manual script e.g. banner or ssl-*">
                                <button type="button" class="btn-nmap-ghost" onclick="addCustomNmapScriptFromInput()">Add</button>
                            </div>
                        </div>
                    `)}

                    ${nmapAccordionSection('ports', 'Ports & Performance', 'Timing · ranges', `
                        <div class="nmap-config-grid">
                            <label class="nmap-field">Timing Template
                                <select id="nmapTiming" class="nmap-select" onchange="updateNmapConfigField('timing', this.value)">
                                    ${['T0','T1','T2','T3','T4','T5'].map(t => `<option value="${t}">${t}</option>`).join('')}
                                </select>
                            </label>
                            <label class="nmap-field">Top Ports
                                <input id="nmapTopPorts" class="nmap-input" type="text" placeholder="1000" oninput="updateNmapConfigField('topPorts', this.value)">
                            </label>
                            <label class="nmap-field nmap-field-wide">Explicit Port Range (-p)
                                <input id="nmapPortRange" class="nmap-input" type="text" placeholder="22,80,443 or 1-1000" oninput="updateNmapConfigField('portRange', this.value)">
                            </label>
                            <label class="nmap-field nmap-field-wide">Safe Extra Flags
                                <input id="nmapExtraArgs" class="nmap-input" type="text" placeholder="--open -vv" oninput="updateNmapConfigField('extraArgs', this.value)">
                            </label>
                        </div>
                        <div class="nmap-safe-flags-hint">Allowed: --open, -v, -vv, -vvv, -n, --reason, --version-light, --version-all</div>
                    `)}

                    ${nmapAccordionSection('validation', 'Validation', 'Live checks', `
                        <div id="nmapValidationBox" class="nmap-validation-box"></div>
                    `)}

                    ${nmapAccordionSection('preview', 'Command Preview', 'Copy · run', `
                        <div class="nmap-preview-row">
                            <button type="button" class="btn-nmap-ghost" onclick="copyNmapPreview()">Copy command</button>
                        </div>
                        <div class="nmap-command-preview ${validation.valid ? '' : 'invalid'}">
                            <code id="nmapCommandPreview">${preview}</code>
                        </div>
                    `)}
                    </div>
                </div>

                <div class="nmap-config-actions">
                    <button class="btn-nmap-ghost" onclick="testTargetConnectivity()">Test Connection</button>
                    <button class="btn-nmap-ghost" onclick="repairVpnRoutes()">Repair Routes</button>
                    <button class="btn-nmap-primary" id="nmapRunBtn" onclick="runNmapScan()" ${validation.valid ? '' : 'disabled'}>Run Scan</button>
                </div>
            `;
            syncNmapConfigForm();
        }

        function renderNmapValidationBox() {
            const box = document.getElementById('nmapValidationBox');
            if (!box) return;
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim() || '';
            const result = NmapConfig.validateNmapConfig(nmapConfig, ip || '0.0.0.0');
            const runBtn = document.getElementById('nmapRunBtn');
            if (runBtn) runBtn.disabled = !result.valid || !ip;

            let html = '';
            if (result.errors.length) {
                html += result.errors.map(e => `<div class="nmap-val-error">✕ ${e}</div>`).join('');
            } else {
                html += '<div class="nmap-val-ok">✓ Command passes validation checks</div>';
            }
            if (result.warnings.length) {
                html += result.warnings.map(w => `<div class="nmap-val-warn">! ${w}</div>`).join('');
            }
            box.innerHTML = html;

            const badge = document.querySelector('.nmap-valid-badge');
            if (badge) {
                badge.textContent = result.valid && ip ? 'Valid' : 'Invalid';
                badge.className = `nmap-valid-badge ${result.valid && ip ? 'ok' : 'bad'}`;
            }
            const previewWrap = document.querySelector('.nmap-command-preview');
            if (previewWrap) previewWrap.classList.toggle('invalid', !result.valid);

            if (result.errors.length) {
                const valSection = document.querySelector('.nmap-accordion[data-section="validation"]');
                if (valSection && !valSection.classList.contains('open')) {
                    toggleNmapSection('validation');
                }
            }
        }

        function renderNmapScriptList() {
            const list = document.getElementById('nmapScriptList');
            const selectedBox = document.getElementById('nmapSelectedScripts');
            if (!list || !selectedBox) return;

            const scripts = NmapConfig.searchScripts(nmapScriptSearchQuery);
            list.innerHTML = scripts.map(s => `
                <button type="button" class="nmap-script-item ${nmapConfig.customScripts.includes(s.id) ? 'selected' : ''}" onclick="toggleNmapScript('${s.id.replace(/'/g, "\\'")}')">
                    <span class="nmap-script-id">${s.id}${s.wildcard ? ' *' : ''}</span>
                    <span class="nmap-script-label">${s.label}</span>
                    <span class="nmap-script-cat">${s.category}</span>
                </button>
            `).join('') || '<div class="nmap-script-empty">No scripts match your search.</div>';

            selectedBox.innerHTML = nmapConfig.customScripts.length
                ? nmapConfig.customScripts.map(s => `
                    <span class="nmap-script-tag">${s}<button type="button" onclick="removeNmapScript('${s.replace(/'/g, "\\'")}')">×</button></span>
                `).join('')
                : '<span class="nmap-script-empty-inline">No custom scripts selected</span>';
        }

        function setNmapScriptMode(mode) {
            nmapConfig.scriptMode = mode;
            nmapConfig = NmapConfig.normalizeNmapConfig(nmapConfig);
            nmapConfig.preset = 'custom';
            NmapConfig.saveNmapConfig(nmapConfig);
            if (mode === 'custom') {
                nmapSectionExpanded.scripts = true;
                localStorage.setItem('nmapSectionExpanded', JSON.stringify(nmapSectionExpanded));
                document.querySelector('.nmap-accordion[data-section="scripts"]')?.classList.add('open');
            }
            syncNmapConfigForm();
        }

        function toggleNmapScript(id) {
            if (nmapConfig.scriptMode !== 'custom') setNmapScriptMode('custom');
            const idx = nmapConfig.customScripts.indexOf(id);
            if (idx === -1) nmapConfig.customScripts.push(id);
            else nmapConfig.customScripts.splice(idx, 1);
            nmapConfig = NmapConfig.normalizeNmapConfig(nmapConfig);
            nmapConfig.preset = 'custom';
            NmapConfig.saveNmapConfig(nmapConfig);
            renderNmapScriptList();
            refreshNmapPreview();
        }

        function removeNmapScript(id) {
            nmapConfig.customScripts = nmapConfig.customScripts.filter(s => s !== id);
            NmapConfig.saveNmapConfig(nmapConfig);
            renderNmapScriptList();
            refreshNmapPreview();
        }

        function addCustomNmapScriptFromInput() {
            const input = document.getElementById('nmapCustomScriptInput');
            if (!input) return;
            const val = input.value.trim();
            if (!val) return;
            if (!NmapConfig.validateScriptToken(val)) {
                alert('Invalid script name. Use letters, numbers, hyphens, underscores, or * wildcards.');
                return;
            }
            if (nmapConfig.scriptMode !== 'custom') setNmapScriptMode('custom');
            if (!nmapConfig.customScripts.includes(val)) nmapConfig.customScripts.push(val);
            input.value = '';
            nmapConfig.preset = 'custom';
            NmapConfig.saveNmapConfig(nmapConfig);
            renderNmapScriptList();
            refreshNmapPreview();
        }

        function addNmapWildcardPrompt() {
            const val = prompt('Enter wildcard script pattern (e.g. http-*, smb-vuln-*, ssl-*):', 'http-*');
            if (!val) return;
            if (!NmapConfig.validateScriptToken(val)) {
                alert('Invalid wildcard pattern.');
                return;
            }
            if (nmapConfig.scriptMode !== 'custom') setNmapScriptMode('custom');
            if (!nmapConfig.customScripts.includes(val)) nmapConfig.customScripts.push(val);
            nmapConfig.preset = 'custom';
            NmapConfig.saveNmapConfig(nmapConfig);
            renderNmapScriptList();
            refreshNmapPreview();
        }

        function filterNmapScripts(query) {
            nmapScriptSearchQuery = query;
            renderNmapScriptList();
        }

        function copyNmapPreview() {
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim();
            if (!ip) return;
            navigator.clipboard.writeText(NmapConfig.buildNmapCommand(ip, nmapConfig));
        }

        function syncNmapConfigForm() {
            const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
            const setChk = (id, val) => {
                const el = document.getElementById(id);
                if (!el) return;
                el.checked = !!val;
                el.closest('.nmap-chip')?.classList.toggle('active', !!val);
                el.closest('.nmap-chip')?.classList.toggle('disabled', el.disabled);
            };

            nmapConfig = NmapConfig.normalizeNmapConfig(nmapConfig);
            setVal('nmapPreset', nmapConfig.preset || 'lab-default');
            setVal('nmapTiming', nmapConfig.timing || 'T4');
            setVal('nmapTopPorts', nmapConfig.topPorts || '');
            setVal('nmapPortRange', nmapConfig.portRange || '');
            setVal('nmapExtraArgs', nmapConfig.extraArgs || '');
            setChk('nmapSkipPing', nmapConfig.skipPing);
            setChk('nmapVersion', nmapConfig.version);
            setChk('nmapAggressive', nmapConfig.aggressive);
            setChk('nmapSynScan', nmapConfig.synScan);
            setChk('nmapConnectScan', nmapConfig.connectScan);

            const versionEl = document.getElementById('nmapVersion');
            const synEl = document.getElementById('nmapSynScan');
            const connEl = document.getElementById('nmapConnectScan');
            if (nmapConfig.aggressive) {
                if (versionEl) { versionEl.disabled = true; versionEl.closest('.nmap-chip')?.classList.add('disabled'); }
                if (synEl) { synEl.disabled = true; synEl.closest('.nmap-chip')?.classList.add('disabled'); }
                if (connEl) { connEl.disabled = true; connEl.closest('.nmap-chip')?.classList.add('disabled'); }
            } else {
                if (versionEl) versionEl.disabled = false;
                if (synEl) { synEl.disabled = nmapConfig.connectScan; }
                if (connEl) { connEl.disabled = nmapConfig.synScan; }
            }

            document.querySelectorAll('input[name="nmapScriptMode"]').forEach(r => {
                r.checked = r.value === (nmapConfig.scriptMode || 'default');
            });

            const picker = document.getElementById('nmapScriptPicker');
            if (picker) picker.classList.toggle('disabled', nmapConfig.scriptMode !== 'custom');

            renderNmapScriptList();
            refreshNmapPreview();
        }

        function applyNmapPreset(preset) {
            if (NmapConfig.NMAP_PRESETS[preset]) {
                nmapConfig = { ...NmapConfig.normalizeNmapConfig(NmapConfig.NMAP_PRESETS[preset]), preset };
            } else {
                nmapConfig.preset = preset;
            }
            NmapConfig.saveNmapConfig(nmapConfig);
            syncNmapConfigForm();
        }

        function updateNmapConfigField(key, value) {
            if (key === 'topPorts' && String(value).trim()) nmapConfig.portRange = '';
            if (key === 'portRange' && String(value).trim()) nmapConfig.topPorts = '';
            if (key === 'synScan' && value) nmapConfig.connectScan = false;
            if (key === 'connectScan' && value) nmapConfig.synScan = false;
            if (key === 'aggressive' && value) {
                nmapConfig.synScan = false;
                nmapConfig.connectScan = false;
            }
            nmapConfig[key] = value;
            nmapConfig.preset = 'custom';
            nmapConfig = NmapConfig.normalizeNmapConfig(nmapConfig);
            NmapConfig.saveNmapConfig(nmapConfig);
            const presetEl = document.getElementById('nmapPreset');
            if (presetEl) presetEl.value = 'custom';
            syncNmapConfigForm();
        }

        function refreshNmapPreview() {
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim() || '';
            const preview = document.getElementById('nmapCommandPreview');
            if (preview) preview.textContent = ip ? NmapConfig.buildNmapCommand(ip, nmapConfig) : 'Set a target IP to preview the command';
            renderNmapValidationBox();
        }

        function buildNmapCommand(ip, config) {
            return NmapConfig.buildNmapCommand(ip, config);
        }

        function toggleNmapConfig(forceClose = false) {
            if (forceClose) toggleReconConfig('', true);
            else toggleReconConfig('nmap');
        }

        async function updateNmapConnectivityStatus() {
            const box = document.getElementById('reconConnectivityStatus');
            if (!box) return;
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim();
            if (!ip) {
                box.innerHTML = '<span class="nmap-status-warn">Set a target IP to test connectivity.</span>';
                return;
            }
            if (!vpnStatus.connected) {
                box.innerHTML = '<span class="nmap-status-warn">VPN not connected — connect before scanning lab targets.</span>';
                return;
            }
            if (vpnStatus.routeWarnings) {
                box.innerHTML = '<span class="nmap-status-warn">VPN routes may be missing. Try “Repair Routes” or run the app as Administrator.</span>';
                return;
            }
            box.innerHTML = `<span class="nmap-status-ok">VPN connected (${vpnStatus.ip || 'tunnel active'}). Lab targets often block ping — use -Pn.</span>`;
        }

        async function testTargetConnectivity() {
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim();
            const box = document.getElementById('reconConnectivityStatus');
            if (!ip || !box) return;
            box.innerHTML = '<span class="nmap-status-pending">Testing reachability...</span>';
            try {
                const res = await fetch('/api/bounty/vpn/test-target', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ targetIp: ip })
                });
                const data = await res.json();
                const cls = (data.pingOk || data.tcpOk) ? 'nmap-status-ok' : (data.routeWarnings ? 'nmap-status-warn' : 'nmap-status-info');
                box.innerHTML = `<span class="${cls}">${data.recommendation || 'Test complete.'}</span>`;
            } catch (_) {
                box.innerHTML = '<span class="nmap-status-warn">Connectivity test failed.</span>';
            }
        }

        async function repairVpnRoutes() {
            const box = document.getElementById('reconConnectivityStatus');
            if (box) box.innerHTML = '<span class="nmap-status-pending">Repairing VPN routes...</span>';
            try {
                const res = await fetch('/api/bounty/vpn/fix-routes', { method: 'POST' });
                const data = await res.json();
                if (box) {
                    box.innerHTML = data.success
                        ? `<span class="nmap-status-ok">Routes repaired via ${data.gateway}. Try the scan again.</span>`
                        : '<span class="nmap-status-warn">Could not repair routes. Run as Administrator.</span>';
                }
                fetchVpnStatus();
            } catch (_) {
                if (box) box.innerHTML = '<span class="nmap-status-warn">Route repair failed.</span>';
            }
        }

        function getActiveTerminalPane() {
            const tab = terminalTabs.find(t => t.id === activeTabId);
            if (!tab) return null;
            const visibleId = tab.layoutTree ? getFirstPaneId(tab.layoutTree) : tab.panes[0]?.id;
            return tab.panes.find(p => p.id === visibleId) || tab.panes[0] || null;
        }

        function getFirstPaneId(node) {
            if (!node) return null;
            if (node.type === 'pane') return node.paneId;
            return getFirstPaneId(node.children?.[0]);
        }

        function sendToActivePane(command, retries = 20) {
            const pane = getActiveTerminalPane();
            if (pane?.ws?.readyState === WebSocket.OPEN) {
                pane.ws.send(JSON.stringify({ type: 'input', data: command }));
                return true;
            }
            if (retries <= 0) return false;
            setTimeout(() => sendToActivePane(command, retries - 1), 250);
            return true;
        }

        // --- Execution Automation ---
        let activeExecutionContext = 'wsl';
        window.setExecutionContext = (ctx) => {
            activeExecutionContext = ctx;
            document.querySelectorAll('.execution-context-btn').forEach(b => b.classList.remove('active'));
            const btn = document.getElementById(`ctx-${ctx}`);
            if (btn) btn.classList.add('active');
            
            const nameMap = { wsl: 'WSL', bash: 'Bash', powershell: 'PowerShell', cmd: 'CMD' };
            if (window.selectShell && nameMap[ctx]) selectShell(ctx, nameMap[ctx]);
        };

        async function executeToolAutomated(toolName, command, tabLabel) {
            // Check dependency directly using the terminal WebSocket logic
            // The actual validation happens on the backend during PTY spawn,
            // but we can simulate the UI flow catching it if needed, or simply proceed
            // and let the backend dependency logic handle it via the 'dependency_missing' websocket event.
            
            await proceedWithExecution(toolName, command, tabLabel);
        }

        async function proceedWithExecution(toolName, command, tabLabel) {
            // 2. Add to checklist
            await addChecklistTaskWithDelay(`Run ${toolName} on ${document.getElementById('wsTargetIp')?.textContent || 'Target'} via ${activeExecutionContext}`);
            
            // 3. Execution
            if (!isTerminalVisible) toggleTerminalView();
            if (terminalTabs.length === 0) createTerminalTab(tabLabel || toolName);
            
            // Ensure the active tab matches the execution context or create one
            let activeTab = terminalTabs.find(t => t.id === activeTabId);
            let activePane = activeTab && activeTab.panes.length > 0 ? activeTab.panes[0] : null;
            if (!activePane || activePane.shell !== activeExecutionContext) {
                createTerminalTab(tabLabel || toolName);
            }
            
            // Focus terminal view
            const sidePanel = document.getElementById('sideTerminalPanel');
            if (sidePanel && !sidePanel.classList.contains('open')) {
                sidePanel.classList.add('open');
                isTerminalVisible = true;
                const toggleBtn = document.getElementById('toggleTerminalBtn');
                if (toggleBtn) {
                    toggleBtn.style.background = 'rgba(239, 68, 68, 0.15)';
                    toggleBtn.style.borderColor = 'rgba(239, 68, 68, 0.4)';
                    toggleBtn.style.color = '#ef4444';
                    toggleBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg> Close VM';
                }
            }
            
            sendToActivePane(command + '\r');
            
            // 4. AI Summary & Notebook & Tip (Simulate async)
            setTimeout(() => {
                const summary = `AI execution logic intercepted this command context (${activeExecutionContext}). Command successfully delegated to terminal.`;
                appendToolAiSummary(toolName, summary);
                if (window.saveToNotebook) {
                    window.saveToNotebook(`${toolName} Results`, `Executed via ${activeExecutionContext}: ${command}\n\n${summary}\n`);
                }
                if (window.generateAiTip) {
                    window.generateAiTip(toolName);
                }
            }, 3000);
        }

        async function addChecklistTaskWithDelay(taskText) {
            if (!window.addChecklistItem) return;
            // Hacky way to add an item directly by invoking the UI logic
            const id = 'task_' + Date.now();
            if (currentWorkspace && currentTarget) {
                if (!currentTarget.checklist) currentTarget.checklist = [];
                currentTarget.checklist.push({ id, text: taskText, state: 'done' });
                saveWorkspaceState();
                renderChecklist();
            }
        }

        function appendToolAiSummary(toolName, text) {
            const panel = document.getElementById('reconConfigPanel') || getActiveConfigPanel();
            if (panel) {
                const summaryDiv = document.createElement('div');
                summaryDiv.className = 'tool-ai-summary';
                summaryDiv.innerHTML = `<strong>🤖 Agent Summary (${toolName}):</strong> ${text}`;
                panel.querySelector('.nmap-panel-body')?.appendChild(summaryDiv);
                
                // Also optionally scroll to bottom
                const scrollBody = panel.querySelector('.nmap-panel-body');
                if (scrollBody) scrollBody.scrollTop = scrollBody.scrollHeight;
            }
        }

        async function runNmapScan() {
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim();
            if (!ip) {
                alert('Set a target IP before running nmap.');
                return;
            }

            nmapConfig = NmapConfig.loadNmapConfig();
            let result = NmapConfig.validateNmapConfig(nmapConfig, ip);
            if (!result.valid) {
                alert('Fix validation errors before running the scan:\n\n' + result.errors.join('\n'));
                refreshNmapPreview();
                return;
            }

            if (!vpnStatus.connected) {
                if (!confirm('VPN is not connected. Scan anyway?')) return;
            }

            // Resolve / install nmap on this machine (PATH alone is not enough on many Windows PCs).
            let nmapBin = 'nmap';
            let finalCommand = '';
            
            if (activeExecutionContext === 'powershell' || activeExecutionContext === 'cmd') {
                try {
                    const box = document.getElementById('reconConnectivityStatus');
                    if (box) box.innerHTML = '<span class="nmap-status-pending">Checking / installing Nmap…</span>';
                    const res = await fetch('/api/bounty/tools/ensure-nmap', { method: 'POST' });
                    const data = await res.json();
                    if (!data.success) {
                        alert((data.error || 'Nmap is not available') + (data.hint ? `\n\n${data.hint}` : ''));
                        if (box) box.innerHTML = `<span class="nmap-status-warn">${data.error || 'Nmap missing'}</span>`;
                        return;
                    }
                    nmapBin = data.path || data.quoted || 'nmap';
                    if (data.installedNow) {
                        alert('Nmap was installed. If the shell still says "not recognized", open a new terminal tab and Run Scan again.');
                    }
                    // -sS needs Npcap + often Admin on Windows; fall back to -sT automatically.
                    if (result.config.synScan && data.npcap === false) {
                        const useTcp = confirm(
                            'Npc is not installed — SYN scan (-sS) will likely fail on Windows.\n\n' +
                            'OK = switch this run to Connect scan (-sT)\nCancel = keep -sS anyway'
                        );
                        if (useTcp) {
                            result = {
                                ...result,
                                config: { ...result.config, synScan: false, connectScan: true },
                            };
                        }
                    }
                    if (box) {
                        box.innerHTML = `<span class="nmap-status-ok">Nmap: ${data.path}${data.npcap ? '' : ' · no Npcap (−sT recommended)'}</span>`;
                    }
                } catch (e) {
                    alert('Could not prepare Nmap: ' + e.message);
                    return;
                }
                finalCommand = NmapConfig.buildNmapCommand(ip, result.config, nmapBin);
            } else {
                // WSL or Bash
                nmapBin = 'nmap';
                const box = document.getElementById('reconConnectivityStatus');
                if (box) box.innerHTML = `<span class="nmap-status-ok">Nmap: Native Linux</span>`;
                
                // For Linux, wrap the command in an auto-installer check
                const baseCommand = NmapConfig.buildNmapCommand(ip, result.config, nmapBin);
                // Windows -sS relies on Npcap, on Linux -sS requires root. We'll just run it with sudo if -sS or other privileged flags are used.
                // Or simply always use sudo for nmap to be safe in Kali since SYN scan is default for root.
                const needsSudo = result.config.synScan || result.config.osDetection || result.config.udpScan;
                const cmdWithSudo = needsSudo ? `sudo ${baseCommand}` : baseCommand;
                
                finalCommand = `if ! command -v nmap &> /dev/null; then echo -e "\\e[33m[!] Nmap not found. Automating installation in Kali Linux...\\e[0m"; sudo apt-get update && sudo apt-get install -y nmap; clear; fi; ${cmdWithSudo}`;
            }

            await executeToolAutomated('Nmap Scan', finalCommand, 'Nmap Scan');
        }

        function toggleTask(index) {
            currentTarget.checklist[index].completed = !currentTarget.checklist[index].completed;
            renderChecklist();
            saveTargetState();
        }

        function addChecklistItem() {
            const text = prompt('Enter task objective details:');
            if (!text) return;
            currentTarget.checklist.push({ text, completed: false });
            renderChecklist();
            saveTargetState();
        }

        function deleteTask(index) {
            currentTarget.checklist.splice(index, 1);
            renderChecklist();
            saveTargetState();
        }

        async function saveWorkspaceState() {
            if (!currentWorkspace) return;
            try {
                await fetch(`/api/bounty/workspaces/${currentWorkspace.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(currentWorkspace)
                });
            } catch(e) {
                console.error('Failed to save workspace state:', e);
            }
        }
        
        async function saveTargetState() {
            if (!currentWorkspace || !currentTarget) return;
            try {
                await fetch(`/api/bounty/workspaces/${currentWorkspace.id}/targets/${currentTarget.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(currentTarget)
                });
            } catch(e) {
                console.error('Failed to save target state:', e);
            }
        }

        // VPN operations
        async function connectVpn(file) {
            activeVpnFile = file;
            try {
                const res = await fetch('/api/bounty/vpn/connect', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ovpnFile: file, wsId: currentWorkspace?.id })
                });
                const data = await res.json();
                if (!data.success) {
                    // Prefer VPN log panel over a giant alert — keep a short notice.
                    const short = String(data.error || 'VPN connect failed')
                        .split('\n')
                        .filter(Boolean)
                        .slice(0, 3)
                        .join('\n');
                    const hint = data.hint ? `\n\n${data.hint}` : '';
                    alert(short + hint + '\n\nCheck VPN Connection Logs — approve UAC if Windows asks.');
                }
                fetchVpnStatus();
            } catch(e) {
                console.error(e);
            }
        }

        async function disconnectVpn() {
            try {
                const res = await fetch('/api/bounty/vpn/disconnect', { method: 'POST' });
                const data = await res.json();
                if (data.success) {
                    activeVpnFile = '';
                }
                fetchVpnStatus();
            } catch(e) {
                console.error(e);
            }
        }

        // Workspace Modal
        function openWorkspaceModal() {
            document.getElementById('wsModalTitle').textContent = 'Create Workspace';
            document.getElementById('wsId').value = '';
            document.getElementById('wsType').value = 'tryhackme';
            document.getElementById('wsName').value = '';
            document.getElementById('wsDesc').value = '';
            document.getElementById('wsImageFile').value = '';
            document.getElementById('imageUploadStatus').textContent = 'Click to upload banner/logo';
            document.getElementById('workspaceModal').style.display = 'flex';
        }

        function openEditWorkspaceModal(id) {
            const w = workspaces.find(ws => ws.id === id);
            if (!w) return;
            document.getElementById('wsModalTitle').textContent = 'Edit Workspace';
            document.getElementById('wsId').value = w.id;
            document.getElementById('wsType').value = w.type || 'custom';
            document.getElementById('wsName').value = w.name;
            document.getElementById('wsDesc').value = w.description || '';
            document.getElementById('wsImageFile').value = w.imageFile || '';
            document.getElementById('imageUploadStatus').textContent = w.imageFile ? `Uploaded Image` : 'Click to upload banner/logo';
            document.getElementById('workspaceModal').style.display = 'flex';
        }

        function closeWorkspaceModal() {
            document.getElementById('workspaceModal').style.display = 'none';
        }

        async function saveWorkspace(e) {
            e.preventDefault();
            const id = document.getElementById('wsId').value;
            const payload = {
                type: document.getElementById('wsType').value,
                name: document.getElementById('wsName').value,
                description: document.getElementById('wsDesc').value,
                imageFile: document.getElementById('wsImageFile').value
            };

            const method = id ? 'PUT' : 'POST';
            const url = id ? `/api/bounty/workspaces/${id}` : '/api/bounty/workspaces';

            try {
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (data.success) {
                    closeWorkspaceModal();
                    fetchWorkspaces();
                }
            } catch(err) {
                console.error(err);
            }
        }

        async function deleteWorkspace(id) {
            if (!confirm('Are you sure you want to delete this workspace and all its targets?')) return;
            try {
                const res = await fetch(`/api/bounty/workspaces/${id}`, { method: 'DELETE' });
                const data = await res.json();
                if (data.success) {
                    if (currentWorkspace && currentWorkspace.id === id) {
                        showHub();
                    }
                    fetchWorkspaces();
                }
            } catch(e) {
                console.error(e);
            }
        }

        // Target Modal
        function openTargetModal() {
            document.getElementById('targetModalTitle').textContent = 'Create Target';
            document.getElementById('targetId').value = '';
            document.getElementById('targetName').value = '';
            document.getElementById('roomName').value = '';
            document.getElementById('machineName').value = '';
            document.getElementById('targetIp').value = '';
            document.getElementById('targetDesc').value = '';
            document.getElementById('ovpnFile').value = '';
            document.getElementById('ovpnUploadStatus').textContent = 'Click to upload .ovpn profile';
            
            // Toggle fields based on parent workspace type
            document.getElementById('thmFields').style.display = currentWorkspace.type === 'tryhackme' ? 'block' : 'none';
            document.getElementById('htbFields').style.display = currentWorkspace.type === 'hackthebox' ? 'block' : 'none';
            
            document.getElementById('targetModal').style.display = 'flex';
        }

        function openEditTargetModal(id) {
            const t = (currentWorkspace.targets || []).find(target => target.id === id);
            if (!t) return;
            document.getElementById('targetModalTitle').textContent = 'Edit Target';
            document.getElementById('targetId').value = t.id;
            document.getElementById('targetName').value = t.name;
            document.getElementById('roomName').value = t.roomName || '';
            document.getElementById('machineName').value = t.machineName || '';
            document.getElementById('targetIp').value = t.targetIp || '';
            document.getElementById('targetDesc').value = t.description || '';
            document.getElementById('ovpnFile').value = t.ovpnFile || '';
            document.getElementById('ovpnUploadStatus').textContent = t.ovpnFile ? `Uploaded: ${t.ovpnFile.split('_')[0]}.ovpn` : 'Click to upload .ovpn profile';
            
            document.getElementById('thmFields').style.display = currentWorkspace.type === 'tryhackme' ? 'block' : 'none';
            document.getElementById('htbFields').style.display = currentWorkspace.type === 'hackthebox' ? 'block' : 'none';
            
            document.getElementById('targetModal').style.display = 'flex';
        }

        function closeTargetModal() {
            document.getElementById('targetModal').style.display = 'none';
        }

        async function saveTarget(e) {
            e.preventDefault();
            const id = document.getElementById('targetId').value;
            const payload = {
                name: document.getElementById('targetName').value,
                roomName: document.getElementById('roomName').value,
                machineName: document.getElementById('machineName').value,
                targetIp: document.getElementById('targetIp').value,
                description: document.getElementById('targetDesc').value,
                ovpnFile: document.getElementById('ovpnFile').value
            };

            const method = id ? 'PUT' : 'POST';
            const url = id ? `/api/bounty/workspaces/${currentWorkspace.id}/targets/${id}` : `/api/bounty/workspaces/${currentWorkspace.id}/targets`;

            try {
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (data.success) {
                    closeTargetModal();
                    fetchWorkspaces();
                }
            } catch(err) {
                console.error(err);
            }
        }

        async function deleteTarget(id) {
            if (!confirm('Are you sure you want to delete this target?')) return;
            try {
                const res = await fetch(`/api/bounty/workspaces/${currentWorkspace.id}/targets/${id}`, { method: 'DELETE' });
                const data = await res.json();
                if (data.success) {
                    if (currentTarget && currentTarget.id === id) {
                        currentTarget = null;
                        document.getElementById('workspaceView').style.display = 'none';
                        document.getElementById('targetListView').style.display = 'block';
                    }
                    fetchWorkspaces();
                }
            } catch(e) {
                console.error(e);
            }
        }

        let isVpnCollapsed = false;
        function toggleVpnLogsCollapse() {
            const body = document.getElementById('vpnCollapseBody');
            const chevron = document.getElementById('vpnChevron');
            isVpnCollapsed = !isVpnCollapsed;
            if (isVpnCollapsed) {
                body.style.maxHeight = '0px';
                chevron.style.transform = 'rotate(-90deg)';
            } else {
                body.style.maxHeight = '500px';
                chevron.style.transform = 'rotate(0deg)';
            }
        }

        async function uploadTargetOvpn(e) {
            const file = e.target.files[0];
            if (!file || !currentTarget) return;

            const formData = new FormData();
            formData.append('ovpn', file);

            try {
                const res = await fetch(`/api/bounty/upload-ovpn?wsId=${currentWorkspace?.id || ''}`, {
                    method: 'POST',
                    body: formData
                });
                const data = await res.json();
                if (data.success) {
                    currentTarget.ovpnFile = data.filename;
                    await saveTargetState();
                    fetchVpnStatus();
                } else {
                    alert('Upload failed: ' + (data.error || 'unknown error'));
                }
            } catch(err) {
                alert('Error uploading OVPN config: ' + err.message);
            }
        }

        async function uploadImageFile(e) {
            const file = e.target.files[0];
            if (!file) return;

            const formData = new FormData();
            formData.append('image', file);
            
            document.getElementById('imageUploadStatus').textContent = 'Uploading...';

            try {
                const res = await fetch('/api/bounty/upload-image', {
                    method: 'POST',
                    body: formData
                });
                const data = await res.json();
                if (data.success) {
                    document.getElementById('wsImageFile').value = data.filename;
                    document.getElementById('imageUploadStatus').textContent = 'Uploaded: ' + file.name;
                } else {
                    alert('Upload failed: ' + (data.error || 'unknown error'));
                    document.getElementById('imageUploadStatus').textContent = 'Upload failed';
                }
            } catch(err) {
                alert('Error uploading image: ' + err.message);
                document.getElementById('imageUploadStatus').textContent = 'Error uploading';
            }
        }

        const eyeWanderingSvg = `
            <svg class="eye-wandering" viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255, 255, 255, 0.2)" stroke-width="1" />
                <path d="M10 50 Q50 15 90 50 Q50 85 10 50 Z" fill="none" stroke="rgba(255, 255, 255, 0.4)" stroke-width="1.5" />
                <circle cx="50" cy="50" r="18" fill="none" stroke="rgba(255, 255, 255, 0.3)" stroke-width="1.5" />
                <circle id="iris" cx="50" cy="50" r="8" fill="rgba(255, 255, 255, 0.7)" />
            </svg>
        `;
        const bgEye = document.getElementById('bgEyeCanvas');
        if (bgEye) {
            bgEye.innerHTML = eyeWanderingSvg;
            const iris = document.getElementById('iris');
            document.addEventListener('mousemove', (e) => {
                const x = (e.clientX / window.innerWidth) - 0.5;
                const y = (e.clientY / window.innerHeight) - 0.5;
                if (iris) {
                    iris.setAttribute('cx', 50 + x * 10);
                    iris.setAttribute('cy', 50 + y * 10);
                }
            });
        }

        // Noise canvas
        const noiseCanvas = document.getElementById('noiseCanvas');
        if (noiseCanvas) {
            const noiseCtx = noiseCanvas.getContext('2d');
            const resizeNoise = () => { noiseCanvas.width = window.innerWidth; noiseCanvas.height = window.innerHeight; };
            window.addEventListener('resize', resizeNoise);
            resizeNoise();

            const renderNoise = () => {
                if (!noiseCanvas.width || !noiseCanvas.height) { requestAnimationFrame(renderNoise); return; }
            const imgData = noiseCtx.createImageData(noiseCanvas.width, noiseCanvas.height);
                const data = imgData.data;
                for (let i = 0; i < data.length; i += 4) {
                    const val = Math.random() * 255;
                    data[i] = val;
                    data[i+1] = val;
                    data[i+2] = val;
                    data[i+3] = 15;
                }
                noiseCtx.putImageData(imgData, 0, 0);
                requestAnimationFrame(renderNoise);
            };
            renderNoise();
        }

        // Render ascii logo
        const asciiContainer = document.getElementById('asciiContainer');
        const changeAscii = () => {
            if (asciiContainer && typeof asciiVariants !== 'undefined' && asciiVariants.length > 0) {
                const variant = asciiVariants[Math.floor(Math.random() * asciiVariants.length)].trim();
                asciiContainer.innerText = variant;
                
                const lines = variant.split('\n');
                const maxLines = lines.length;
                const maxLineLen = Math.max(...lines.map(l => l.length));
                
                const fontSizeW = 48 / (maxLineLen * 0.6);
                const fontSizeH = 24 / (maxLines * 1.1);
                
                const newFontSize = Math.min(fontSizeW, fontSizeH);
                asciiContainer.style.fontSize = Math.max(2, Math.min(newFontSize, 10)) + 'px';
            }
        };

        changeAscii();
        setInterval(changeAscii, 2500);

        function generateAsciiPattern() {
            const patternBg = document.getElementById('asciiPatternBg');
            if (!patternBg) return;
            const bgAsciiArt = `⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⡀⣄⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠠⣿⣬⣷⢦⢀⠀⠀⠀⠀⠀⠀⣰⣦⣞⣳⡄⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⣀⣠⣤⣤⣄⣀⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠻⢽⣿⣿⣼⡆⡀⠀⢰⢸⣠⣿⣾⣷⠞⠃⠀⠀⠀⠀⠀⠀⠀⠀⠀⣀⣠⣤⣤⣤⣀⣀⡀⠀⠀⠀⠀⠀
⠀⣠⣴⣾⠟⠛⠉⠉⠉⠉⠛⣿⠶⠶⣤⣄⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠐⠿⠯⣿⣷⠇⡀⢸⣼⣿⣿⣿⠃⠀⠀⠀⠀⠀⢀⣀⣤⡶⠾⠟⠛⠉⣉⣿⠟⠉⠉⠛⢻⡶⣦⣀⠀
⢰⣿⣍⠸⣷⡀⠀⠀⠀⠀⠀⠈⢷⡀⠀⠈⠉⠙⠓⠲⠶⣶⣤⣤⣀⣀⣀⣀⣀⣙⣛⣿⣿⣿⣿⣿⣍⣭⣠⣤⣤⣴⣶⣶⣾⣛⡉⠁⠀⠀⠀⣠⣾⠟⠁⠀⠀⠀⢀⣿⠇⠈⢻⣇
⠈⢿⣷⡄⠈⠻⣦⣀⠀⠀⠀⠀⠀⠙⣦⡀⠀⠀⠀⠉⠀⠚⢷⣌⣭⣽⠿⣿⣿⣿⣿⣿⣿⣿⣿⣿⡉⠉⢉⠟⠛⢻⣷⣿⡿⠇⠀⠀⠀⣠⣾⠟⠁⠀⠀⠀⠀⣠⡿⠃⠀⢠⣾⡟
⠀⠀⠙⢿⣷⣄⡀⢉⠛⠷⣄⠀⠀⠀⠈⠻⣦⡀⣀⣤⣤⡀⠀⠙⢿⣶⡛⢩⡥⠻⣿⣇⢉⡅⠈⣿⠁⠀⠁⠠⣤⡞⢉⣤⣴⣦⣤⣴⣿⠟⠁⠀⠀⠀⢀⣠⡾⠋⠀⣠⣼⣿⠟⠃
⠀⠀⠀⠀⠉⠛⢿⣷⣔⠀⠈⠻⣄⠀⠀⠀⠘⢿⡏⢭⡙⣿⡆⠀⠀⠈⠻⣆⠈⠿⣿⣿⣼⢱⣀⣿⠟⠃⡰⠃⠀⠀⣿⡇⡶⢾⣿⡏⠀⠀⠀⢀⣠⡶⠟⢁⢀⣤⣾⠿⠋⠁⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠈⢿⣧⡀⠀⠈⢷⣄⠀⠀⠸⠷⣶⣾⡿⢷⣄⠀⠀⠀⠙⣷⣤⣼⣿⣿⣈⣿⠿⢷⣿⣇⣀⣠⡴⠿⠷⢶⠾⠛⠁⠀⢀⣴⡿⠋⠀⣠⣾⡿⠋⠁⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠻⣿⣄⠀⠀⠙⢦⣀⠀⠀⠀⠀⠀⠀⠈⠻⢦⣤⣼⡿⠟⠋⠙⣿⣿⠟⠀⠀⢷⠙⡻⣷⣤⡀⠀⠀⠀⠀⢀⣰⡿⠋⠀⢀⣴⣿⠋⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠙⢿⣷⣤⡂⠀⠛⢷⣄⡀⠀⢀⣀⣤⣾⡿⠟⠋⡀⠀⢀⣴⠛⣿⣄⠤⠀⣠⡾⠃⠀⠙⢻⣷⣦⣤⣴⣟⣋⣀⣀⣴⣿⠟⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠉⠻⠿⠷⠶⢶⡾⠿⠷⠿⣿⣿⣯⡀⠀⠀⠈⠳⠶⠴⣦⣿⡄⠰⠿⠋⠀⠀⠀⢀⣼⣿⠉⠙⠿⠿⠿⠿⠿⠛⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢻⣿⡙⢿⣦⣀⡀⠀⠀⠀⠀⢸⠀⠀⠀⠀⠀⣀⣴⠞⣹⡏⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠻⣿⣦⡉⠛⠿⢷⣦⣤⣤⣼⣦⣤⡴⠶⠛⠋⣡⣼⡿⠃⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠻⠿⣷⣤⣤⣄⣠⣼⡿⢿⣶⣦⣶⣾⡿⠟⠋⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢉⡉⠛⠛⠉⠀⠀⢈⠉⠉⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀`;
            
            const lines = bgAsciiArt.split('\n');
            const tspans = lines.map((line, i) => 
                `<tspan x="0" y="${20 + i * 12}">${line.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</tspan>`
            ).join('');
            
            const svgContent = `
            <svg xmlns="http://www.w3.org/2000/svg" width="550" height="250">
                <text fill="rgba(255, 255, 255, 0.45)" font-family="monospace" font-size="10" white-space="pre">
                    ${tspans}
                </text>
            </svg>
            `;
            
            const encoded = btoa(unescape(encodeURIComponent(svgContent)));
            patternBg.style.backgroundImage = `url('data:image/svg+xml;base64,${encoded}')`;
            patternBg.style.backgroundRepeat = 'repeat';
            patternBg.style.backgroundSize = '275px 125px';
        }

        generateAsciiPattern();

        // Noise Animation overlay
        const bgNoiseCanvas = document.createElement('canvas');
        bgNoiseCanvas.id = 'noiseBgCanvas';
        bgNoiseCanvas.style.position = 'fixed';
        bgNoiseCanvas.style.top = '0';
        bgNoiseCanvas.style.left = '0';
        bgNoiseCanvas.style.width = '100vw';
        bgNoiseCanvas.style.height = '100vh';
        bgNoiseCanvas.style.pointerEvents = 'none';
        bgNoiseCanvas.style.zIndex = '-1';
        bgNoiseCanvas.style.opacity = '0.04';
        document.body.appendChild(bgNoiseCanvas);
        
        const bgNoiseCtx = bgNoiseCanvas.getContext('2d');
        const noiseData = [];
        const generateNoiseTiles = () => {
            const size = 256;
            for(let i=0; i<4; i++) {
                const cvs = document.createElement('canvas');
                cvs.width = size; cvs.height = size;
                const c = cvs.getContext('2d');
                const img = c.createImageData(size, size);
                for(let j=0; j<img.data.length; j+=4) {
                    const v = Math.random()*255;
                    img.data[j] = img.data[j+1] = img.data[j+2] = v;
                    img.data[j+3] = 255;
                }
                c.putImageData(img, 0, 0);
                noiseData.push(cvs);
            }
        };
        generateNoiseTiles();
        let nFrame = 0;
        let nTick = 0;
        const drawNoise = () => {
            if(bgNoiseCanvas.width !== window.innerWidth) bgNoiseCanvas.width = window.innerWidth;
            if(bgNoiseCanvas.height !== window.innerHeight) bgNoiseCanvas.height = window.innerHeight;
            nTick++;
            if(nTick%3 === 0) {
                nFrame = (nFrame+1)%4;
                const pat = bgNoiseCtx.createPattern(noiseData[nFrame], 'repeat');
                bgNoiseCtx.fillStyle = pat;
                bgNoiseCtx.fillRect(0,0,bgNoiseCanvas.width, bgNoiseCanvas.height);
            }
            requestAnimationFrame(drawNoise);
        };
        drawNoise();

        // Terminal Logic
        let isTerminalVisible = false;
        let terminalTabs = [];
        let activeTabId = null;
        let tabCounter = 0;
        let paneCounter = 0;
        let currentDock = 'right';

        function toggleTerminalView() {
            const sidePanel = document.getElementById('sideTerminalPanel');
            const mainView = document.getElementById('mainHomeView');
            const toggleBtn = document.getElementById('toggleTerminalBtn');
            
            isTerminalVisible = !isTerminalVisible;
            
            if (isTerminalVisible) {
                if (sidePanel) sidePanel.classList.add('open');
                if (mainView) mainView.classList.add(`terminal-dock-${currentDock}`);

                if (toggleBtn) {
                    toggleBtn.style.background = 'rgba(239, 68, 68, 0.15)';
                    toggleBtn.style.borderColor = 'rgba(239, 68, 68, 0.4)';
                    toggleBtn.style.color = '#ef4444';
                    toggleBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg> Close VM';
                }
                
                if (terminalTabs.length === 0) {
                    createTerminalTab();
                } else {
                    const activeTab = terminalTabs.find(t => t.id === activeTabId);
                    const activePane = activeTab && activeTab.panes.length > 0 ? activeTab.panes[0] : null;
                    if (activePane && activePane.shell !== activeExecutionContext) {
                        createTerminalTab();
                    } else {
                        setTimeout(() => resizeAllPanes(), 400);
                    }
                }
                const sidebar = document.getElementById('terminalTreeSidebar');
                if (sidebar) {
                    sidebar.style.display = 'flex';
                    renderTerminalTree();
                }
            } else {
                if (sidePanel) sidePanel.classList.remove('open');
                if (mainView) mainView.classList.remove('terminal-dock-right', 'terminal-dock-left', 'terminal-dock-top', 'terminal-dock-bottom');

                if (toggleBtn) {
                    toggleBtn.style.background = 'rgba(16, 185, 129, 0.15)';
                    toggleBtn.style.borderColor = 'rgba(16, 185, 129, 0.4)';
                    toggleBtn.style.color = '#10b981';
                    toggleBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg> Launch VM';
                }
            }
        }

        function setTerminalDock(dock) {
            currentDock = dock;
            const panel = document.getElementById('sideTerminalPanel');
            const mainView = document.getElementById('mainHomeView');
            
            panel.classList.remove('dock-right', 'dock-left', 'dock-top', 'dock-bottom');
            if (mainView) mainView.classList.remove('terminal-dock-right', 'terminal-dock-left', 'terminal-dock-top', 'terminal-dock-bottom');
            
            panel.classList.add(`dock-${dock}`);
            if (isTerminalVisible && mainView) {
                mainView.classList.add(`terminal-dock-${dock}`);
            }

            document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('active'));
            const titleMap = { left: 'Dock Left', right: 'Dock Right', top: 'Dock Top', bottom: 'Dock Bottom' };
            const activeBtn = document.querySelector(`.dock-btn[title="${titleMap[dock]}"]`);
            if (activeBtn) activeBtn.classList.add('active');

            setTimeout(() => resizeAllPanes(), 450);
        }

        // --- Tabs ---
        function createTerminalTab(name = null) {
            tabCounter++;
            const tabId = `tab-${tabCounter}`;
            const tabObj = { id: tabId, name: name || `Terminal ${tabCounter}`, panes: [], layoutTree: null };
            terminalTabs.push(tabObj);
            
            addPaneToTab(tabId);
            switchTerminalTab(tabId);
        }

        function renderTabsBar() {
            const container = document.getElementById('terminalTabsContainer');
            if(!container) return;
            container.innerHTML = '';
            
            terminalTabs.forEach(t => {
                const tabEl = document.createElement('div');
                tabEl.className = `terminal-tab ${t.id === activeTabId ? 'active' : ''} tab-drop-target`;
                tabEl.dataset.tabId = t.id;
                tabEl.onclick = () => switchTerminalTab(t.id);
                tabEl.innerHTML = `
                    <span class="tab-status-dot ${t.panes.some(p => p.ws?.readyState === WebSocket.OPEN) ? 'live' : 'idle'}"></span>
                    <span class="tab-title" title="Double click to rename" ondblclick="renameTab('${t.id}')">${t.name}</span>
                    <span class="tab-pane-count">${t.panes.length}</span>
                    <button class="tab-edit-btn" onclick="event.stopPropagation(); renameTab('${t.id}')" title="Rename Tab">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                    </button>
                    <button class="tab-close-btn" onclick="event.stopPropagation(); closeTerminalTab('${t.id}')">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                `;
                bindTabDropTarget(tabEl);
                container.appendChild(tabEl);
            });
            bindTabDropTarget(document.getElementById('terminalTabDropZone'));
            updateTreeSessionCount();
        }

        function switchTerminalTab(id) {
            activeTabId = id;
            renderTabsBar();
            renderTabPanes(id);
        }

        function renameTab(id) {
            const tab = terminalTabs.find(t => t.id === id);
            if (!tab) return;
            const newName = prompt('Enter new tab name:', tab.name);
            if (newName) {
                tab.name = newName;
                renderTabsBar();
            }
        }

        function renamePane(tabId, paneId) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab) return;
            const pane = tab.panes.find(p => p.id === paneId);
            if (!pane) return;
            const newName = prompt('Enter new pane name:', pane.shell);
            if (newName) {
                pane.shell = newName;
                const titleSpan = document.getElementById(`pane-title-${pane.id}`);
                if (titleSpan) titleSpan.textContent = newName;
                renderTerminalTree();
            }
        }

        function closeTerminalTab(id) {
            const tabIndex = terminalTabs.findIndex(t => t.id === id);
            if (tabIndex === -1) return;
            const tab = terminalTabs[tabIndex];
            
            tab.panes.forEach(p => closeTabPane(id, p.id, true));
            terminalTabs.splice(tabIndex, 1);
            
            if (terminalTabs.length > 0) {
                if (activeTabId === id) switchTerminalTab(terminalTabs[terminalTabs.length-1].id);
                else renderTabsBar();
            } else {
                activeTabId = null;
                document.getElementById('terminalPanesContainer').innerHTML = '';
                renderTabsBar();
                if (isTerminalVisible) toggleTerminalView(); // close if no tabs left
            }
        }

        // --- Panes ---
        let selectedShellValue = 'powershell';

        function toggleShellDropdown() {
            const list = document.getElementById('shellDropdownList');
            list.style.display = list.style.display === 'none' ? 'block' : 'none';
        }

        function selectShell(value, name) {
            selectedShellValue = value;
            const btn = document.getElementById('activeShellBtn');
            const list = document.getElementById('shellDropdownList');
            
            // Get icon from the corresponding option
            const option = Array.from(list.querySelectorAll('.shell-option')).find(el => el.textContent.includes(name));
            if (option) {
                const iconSvg = option.querySelector('svg').outerHTML;
                btn.innerHTML = `${iconSvg} <span>${name}</span> <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
            }
            list.style.display = 'none';
        }

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            const container = document.getElementById('shellDropdownContainer');
            const list = document.getElementById('shellDropdownList');
            if (container && list && !container.contains(e.target)) {
                list.style.display = 'none';
            }
        });

        function addPaneToTab(tabId, shell = null) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab) return;
            
            paneCounter++;
            const pane = {
                id: `pane-${paneCounter}`,
                shell: shell || activeExecutionContext,
                term: null, fitAddon: null, ws: null, el: null
            };
            tab.panes.push(pane);
            
            if (!tab.layoutTree) {
                tab.layoutTree = { type: 'pane', paneId: pane.id };
            }
            return pane;
        }

        function renderTabPanes(tabId) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab || activeTabId !== tabId) return;
            
            const container = document.getElementById('terminalPanesContainer');
            if(!container) return;
            container.innerHTML = '';
            
            function buildLayoutDOM(node) {
                if (node.type === 'pane') {
                    const pane = tab.panes.find(p => p.id === node.paneId);
                    if (!pane) return document.createElement('div');
                    
                    if (!pane.el) {
                        pane.el = document.createElement('div');
                        pane.el.className = 'terminal-pane';
                        pane.el.style.flex = '1';
                        pane.el.style.minWidth = '200px';
                        pane.el.style.minHeight = '150px';
                        pane.el.innerHTML = `
                            <div class="pane-header">
                                <span title="Double click to rename pane" ondblclick="renamePane('${tabId}', '${pane.id}')" id="pane-title-${pane.id}" style="cursor: pointer; display:flex; align-items:center; gap: 4px;">
                                    ${pane.shell}
                                    <button onclick="renamePane('${tabId}', '${pane.id}')" style="background:transparent; border:none; color:inherit; opacity:0.5; cursor:pointer; padding:0;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg></button>
                                </span>
                                <div class="pane-actions">
                                    <button class="pane-btn" onclick="flipNode('${tabId}', '${pane.id}')" title="Flip Layout Orientation">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3l4 4-4 4"></path><path d="M3 17l4 4 4-4"></path><path d="M21 7H13a4 4 0 0 0-4 4v6"></path><path d="M3 17h8a4 4 0 0 0 4-4V7"></path></svg>
                                    </button>
                                    <button class="pane-btn" onclick="backgroundTabPane('${tabId}', '${pane.id}')" title="Run in Background">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2v6h-6"></path><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M3 22v-6h6"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path></svg>
                                    </button>
                                    <button class="pane-btn" onclick="splitTabPane('${tabId}', '${pane.id}', 'row')" title="Split Horizontally">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>
                                    </button>
                                    <button class="pane-btn" onclick="splitTabPane('${tabId}', '${pane.id}', 'col')" title="Split Vertically">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="12" x2="21" y2="12"/></svg>
                                    </button>
                                    <button class="pane-btn" onclick="closeTabPane('${tabId}', '${pane.id}')" title="Close Pane">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                    </button>
                                </div>
                            </div>
                            <div class="pane-body" id="container-${pane.id}"></div>
                        `;
                    }
                    if (!pane.term) setTimeout(() => initPaneTerminal(pane), 0);
                    return pane.el;
                }
                
                const div = document.createElement('div');
                div.style.display = 'flex';
                div.style.flex = node.flexGrow || 1;
                div.style.minHeight = '0';
                div.style.minWidth = '0';
                div.style.flexDirection = node.type === 'row' ? 'row' : 'column';
                div.style.gap = '0'; // We use resizers instead
                div.style.background = 'transparent';
                
                node.children.forEach((child, index) => {
                    if (index > 0) {
                        const resizer = document.createElement('div');
                        resizer.className = `pane-resizer ${node.type}`;
                        resizer.onmousedown = (e) => {
                            e.preventDefault();
                            resizer.classList.add('active');
                            const prevEl = div.children[index * 2 - 2];
                            const nextEl = div.children[index * 2];
                            document.body.style.cursor = node.type === 'row' ? 'col-resize' : 'row-resize';
                            
                            activeResizer = {
                                el: resizer,
                                prevEl: prevEl,
                                nextEl: nextEl,
                                prevChildNode: node.children[index - 1],
                                nextChildNode: child,
                                type: node.type,
                                startX: e.clientX,
                                startY: e.clientY,
                                startPrevSize: node.type === 'row' ? prevEl.getBoundingClientRect().width : prevEl.getBoundingClientRect().height,
                                startNextSize: node.type === 'row' ? nextEl.getBoundingClientRect().width : nextEl.getBoundingClientRect().height
                            };
                        };
                        div.appendChild(resizer);
                    }
                    
                    const childEl = buildLayoutDOM(child);
                    if (child.flexGrow) childEl.style.flex = child.flexGrow;
                    div.appendChild(childEl);
                });
                return div;
            }
            
            if (tab.layoutTree) {
                container.appendChild(buildLayoutDOM(tab.layoutTree));
            }
            setTimeout(() => resizeAllPanes(), 50);
        }

        function splitTabPane(tabId, paneId, direction) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab) return;
            
            const newPane = addPaneToTab(tabId);
            
            function splitNode(node) {
                if (node.type === 'pane' && node.paneId === paneId) {
                    node.type = direction === 'row' ? 'row' : 'col';
                    node.children = [
                        { type: 'pane', paneId: paneId },
                        { type: 'pane', paneId: newPane.id }
                    ];
                    delete node.paneId;
                    return true;
                }
                if (node.children) {
                    for (let child of node.children) {
                        if (splitNode(child)) return true;
                    }
                }
                return false;
            }
            if (tab.layoutTree) splitNode(tab.layoutTree);
            
            renderTabPanes(tabId);
            renderTerminalTree();
        }
        
        function flipNode(tabId, paneId) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab || !tab.layoutTree) return;
            
            function findParent(node, targetPaneId) {
                if (node.type === 'pane') return null;
                for (let child of node.children) {
                    if (child.type === 'pane' && child.paneId === targetPaneId) return node;
                    const found = findParent(child, targetPaneId);
                    if (found) return found;
                }
                return null;
            }
            
            const parent = findParent(tab.layoutTree, paneId);
            if (parent) {
                parent.type = parent.type === 'row' ? 'col' : 'row';
                renderTabPanes(tabId);
                renderTerminalTree();
            }
        }

        let backgroundPanes = [];
        let draggedPaneMeta = null;

        function getShellLabel(shell) {
            const labels = { powershell: 'PowerShell', cmd: 'CMD', bash: 'Bash', wsl: 'WSL', python_venv: 'Python VM' };
            return labels[shell] || shell || 'Shell';
        }

        function getPaneStatusClass(pane) {
            if (!pane) return 'idle';
            if (pane.ws?.readyState === WebSocket.OPEN) return 'live';
            if (pane.ws?.readyState === WebSocket.CONNECTING) return 'connecting';
            return 'exited';
        }

        function updateTreeSessionCount() {
            const el = document.getElementById('treeSessionCount');
            if (!el) return;
            const activeCount = terminalTabs.reduce((sum, t) => sum + t.panes.length, 0);
            el.textContent = `${activeCount + backgroundPanes.length}`;
        }

        function toggleTerminalTree() {
            const sidebar = document.getElementById('terminalTreeSidebar');
            if (!sidebar) return;
            const open = sidebar.style.display === 'none' || !sidebar.style.display;
            sidebar.style.display = open ? 'flex' : 'none';
            if (open) renderTerminalTree();
        }

        function bindPaneDrag(nodeEl, meta) {
            nodeEl.draggable = true;
            nodeEl.addEventListener('dragstart', (e) => {
                draggedPaneMeta = meta;
                nodeEl.classList.add('dragging');
                document.getElementById('terminalTabDropZone')?.classList.add('visible');
                e.dataTransfer.setData('text/plain', JSON.stringify(meta));
                e.dataTransfer.effectAllowed = 'move';
            });
            nodeEl.addEventListener('dragend', () => {
                nodeEl.classList.remove('dragging');
                draggedPaneMeta = null;
                document.getElementById('terminalTabDropZone')?.classList.remove('visible');
                document.querySelectorAll('.tab-drop-target.drag-over, .terminal-tab-dropzone.drag-over').forEach(el => el.classList.remove('drag-over'));
            });
        }

        function bindTabDropTarget(el) {
            if (!el) return;
            el.addEventListener('dragover', (e) => {
                if (!draggedPaneMeta) return;
                e.preventDefault();
                el.classList.add('drag-over');
            });
            el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
            el.addEventListener('drop', (e) => {
                e.preventDefault();
                el.classList.remove('drag-over');
                if (!draggedPaneMeta) return;
                const targetTabId = el.dataset?.tabId || null;
                handlePaneDrop(draggedPaneMeta, targetTabId);
            });
        }

        function extractPaneFromSource(meta) {
            if (meta.source === 'background') {
                const idx = backgroundPanes.findIndex(p => p.id === meta.paneId);
                if (idx === -1) return null;
                const pane = backgroundPanes.splice(idx, 1)[0];
                pane.el = null;
                return pane;
            }
            const tab = terminalTabs.find(t => t.id === meta.tabId);
            if (!tab) return null;
            const pIdx = tab.panes.findIndex(p => p.id === meta.paneId);
            if (pIdx === -1) return null;
            const pane = tab.panes[pIdx];
            tab.panes.splice(pIdx, 1);
            if (pane.el && pane.el.parentNode) pane.el.parentNode.removeChild(pane.el);
            pane.el = null;
            if (tab.layoutTree?.type === 'pane' && tab.layoutTree.paneId === meta.paneId) {
                tab.layoutTree = null;
            } else {
                removeNodeFromTree(tab.layoutTree, meta.paneId);
                tab.layoutTree = simplifyTree(tab.layoutTree);
            }
            if (!tab.layoutTree && tab.panes.length === 0) {
                const tabIndex = terminalTabs.findIndex(t => t.id === tab.id);
                if (tabIndex !== -1) terminalTabs.splice(tabIndex, 1);
                if (activeTabId === tab.id) activeTabId = terminalTabs[0]?.id || null;
                renderTabsBar();
            } else if (tab.id === activeTabId) {
                renderTabPanes(tab.id);
            }
            return pane;
        }

        function handlePaneDrop(meta, targetTabId) {
            if (meta.source === 'tab' && meta.tabId === targetTabId) return;
            const pane = extractPaneFromSource(meta);
            if (!pane) return;

            if (!targetTabId) {
                tabCounter++;
                const tabId = `tab-${tabCounter}`;
                const tabObj = {
                    id: tabId,
                    name: pane.label || getShellLabel(pane.shell),
                    panes: [pane],
                    layoutTree: { type: 'pane', paneId: pane.id }
                };
                terminalTabs.push(tabObj);
                switchTerminalTab(tabId);
            } else {
                const tab = terminalTabs.find(t => t.id === targetTabId);
                if (!tab) return;
                tab.panes.push(pane);
                if (!tab.layoutTree) {
                    tab.layoutTree = { type: 'pane', paneId: pane.id };
                } else if (tab.layoutTree.type === 'pane') {
                    tab.layoutTree = { type: 'row', children: [tab.layoutTree, { type: 'pane', paneId: pane.id }] };
                } else {
                    tab.layoutTree = { type: 'row', children: [tab.layoutTree, { type: 'pane', paneId: pane.id }] };
                }
                switchTerminalTab(targetTabId);
            }
            renderTabsBar();
            renderTerminalTree();
        }

        function focusPane(tabId, paneId) {
            switchTerminalTab(tabId);
            const tab = terminalTabs.find(t => t.id === tabId);
            const pane = tab?.panes.find(p => p.id === paneId);
            if (pane?.el) {
                pane.el.classList.add('pane-focused');
                setTimeout(() => pane.el.classList.remove('pane-focused'), 1200);
            }
        }

        function killAllBackgroundPanes() {
            if (!backgroundPanes.length) return;
            if (!confirm(`Kill ${backgroundPanes.length} background session(s)?`)) return;
            backgroundPanes.slice().forEach(p => killBackgroundPane(p.id));
        }
        
        function getPaneIdsInNode(node) {
            let ids = [];
            if (node.type === 'pane') {
                ids.push(node.paneId);
            } else if (node.children) {
                node.children.forEach(c => {
                    ids = ids.concat(getPaneIdsInNode(c));
                });
            }
            return ids;
        }

        function buildTreeDOM(node, tabId, depth = 0) {
            const div = document.createElement('div');
            div.className = 'tree-node';
            div.style.marginLeft = `${depth * 10}px`;
            
            if (node.type === 'pane') {
                const tab = terminalTabs.find(t => t.id === tabId);
                const pane = tab?.panes.find(p => p.id === node.paneId);
                if (!pane) return div;
                const status = getPaneStatusClass(pane);
                div.innerHTML = `
                    <div class="tree-node-content tree-pane-active" data-pane-id="${pane.id}">
                        <div class="tree-node-main" onclick="focusPane('${tabId}', '${pane.id}')">
                            <span class="tree-status-dot ${status}"></span>
                            <span class="tree-node-icon">${getShellLabel(pane.shell).slice(0, 2).toUpperCase()}</span>
                            <span class="tree-node-label">${pane.label || getShellLabel(pane.shell)}</span>
                            <span class="tree-node-id">${pane.id.replace('pane-', '#')}</span>
                        </div>
                        <div class="tree-node-actions">
                            <button onclick="backgroundTabPane('${tabId}', '${pane.id}')" title="Send to background">BG</button>
                            <button onclick="closeTabPane('${tabId}', '${pane.id}')" title="Close pane">×</button>
                        </div>
                    </div>
                `;
                bindPaneDrag(div.querySelector('.tree-node-content'), { source: 'tab', tabId, paneId: pane.id });
            } else {
                div.innerHTML = `
                    <div class="tree-node-content tree-split-node">
                        <span class="tree-split-label">${node.type === 'row' ? 'Horizontal split' : 'Vertical split'}</span>
                        <span class="tree-split-count">${getPaneIdsInNode(node).length} panes</span>
                    </div>
                    <div class="tree-children"></div>
                `;
                const container = div.querySelector('.tree-children');
                node.children.forEach(child => container.appendChild(buildTreeDOM(child, tabId, depth + 1)));
            }
            return div;
        }

        function renderTerminalTree() {
            const tabsList = document.getElementById('terminalTreeTabsList');
            const bgList = document.getElementById('terminalTreeBackgroundList');
            if (!tabsList || !bgList) return;

            tabsList.innerHTML = '';
            bgList.innerHTML = '';

            if (terminalTabs.length === 0) {
                tabsList.innerHTML = '<div class="tree-empty">No open tabs yet</div>';
            } else {
                terminalTabs.forEach(tab => {
                    const tabBlock = document.createElement('div');
                    tabBlock.className = `tree-tab-block ${tab.id === activeTabId ? 'active-tab-block' : ''}`;
                    tabBlock.innerHTML = `
                        <div class="tree-tab-header" onclick="switchTerminalTab('${tab.id}')">
                            <span class="tree-tab-chevron">▸</span>
                            <span class="tree-tab-name">${tab.name}</span>
                            <span class="tree-tab-meta">${tab.panes.length} pane${tab.panes.length !== 1 ? 's' : ''}</span>
                        </div>
                        <div class="tree-tab-body"></div>
                    `;
                    const body = tabBlock.querySelector('.tree-tab-body');
                    if (tab.layoutTree) body.appendChild(buildTreeDOM(tab.layoutTree, tab.id));
                    else body.innerHTML = '<div class="tree-empty">Empty tab</div>';
                    bindTabDropTarget(tabBlock);
                    tabBlock.dataset.tabId = tab.id;
                    tabsList.appendChild(tabBlock);
                });
            }

            if (backgroundPanes.length > 0) {
                backgroundPanes.forEach(p => {
                    const div = document.createElement('div');
                    div.className = 'tree-node';
                    const status = getPaneStatusClass(p);
                    div.innerHTML = `
                        <div class="tree-node-content tree-pane-bg">
                            <div class="tree-node-main">
                                <span class="tree-status-dot ${status}"></span>
                                <span class="tree-node-icon">BG</span>
                                <span class="tree-node-label">${p.label || getShellLabel(p.shell)}</span>
                            </div>
                            <div class="tree-node-actions">
                                <button onclick="restoreBackgroundPane('${p.id}')" title="Restore">↩</button>
                                <button onclick="movePaneToNewTabFromBackground('${p.id}')" title="Open as new tab">Tab</button>
                                <button onclick="killBackgroundPane('${p.id}')" title="Kill">×</button>
                            </div>
                        </div>
                    `;
                    bindPaneDrag(div.querySelector('.tree-node-content'), { source: 'background', paneId: p.id });
                    bgList.appendChild(div);
                });
            } else {
                bgList.innerHTML = '<div class="tree-empty">No background sessions</div>';
            }

            updateTreeSessionCount();
        }

        function movePaneToNewTabFromBackground(paneId) {
            draggedPaneMeta = { source: 'background', paneId };
            handlePaneDrop(draggedPaneMeta, null);
            draggedPaneMeta = null;
        }

        function removeNodeFromTree(node, paneId) {
            if (!node || node.type === 'pane') return false;
            
            for (let i = 0; i < node.children.length; i++) {
                const child = node.children[i];
                if (child.type === 'pane' && child.paneId === paneId) {
                    node.children.splice(i, 1);
                    return true;
                }
                if (child.children && removeNodeFromTree(child, paneId)) return true;
            }
            return false;
        }
        
        function simplifyTree(node) {
            if (!node || node.type === 'pane') return node;
            
            node.children = node.children.map(simplifyTree).filter(Boolean);
            
            if (node.children.length === 0) return null;
            if (node.children.length === 1) return node.children[0];
            return node;
        }
        
        function backgroundTabPane(tabId, paneId, skipRender = false) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab) return;
            
            const pIdx = tab.panes.findIndex(p => p.id === paneId);
            if (pIdx === -1) return;
            const pane = tab.panes[pIdx];
            
            tab.panes.splice(pIdx, 1);
            if (pane.el && pane.el.parentNode) pane.el.parentNode.removeChild(pane.el);
            
            if (tab.layoutTree.type === 'pane' && tab.layoutTree.paneId === paneId) {
                tab.layoutTree = null;
            } else {
                removeNodeFromTree(tab.layoutTree, paneId);
                tab.layoutTree = simplifyTree(tab.layoutTree);
            }
            
            backgroundPanes.push(pane);
            
            if (!skipRender) {
                if (!tab.layoutTree) closeTerminalTab(tabId);
                else renderTabPanes(tabId);
                renderTerminalTree();
            }
        }
        
        function backgroundMultiplePanes(tabId, paneIds) {
            paneIds.forEach(paneId => {
                backgroundTabPane(tabId, paneId, true);
            });
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab) return;
            if (!tab.layoutTree) closeTerminalTab(tabId);
            else renderTabPanes(tabId);
            renderTerminalTree();
        }
        
        function restoreBackgroundPane(paneId) {
            const pIdx = backgroundPanes.findIndex(p => p.id === paneId);
            if (pIdx === -1) return;
            const pane = backgroundPanes[pIdx];
            
            backgroundPanes.splice(pIdx, 1);
            
            if (activeTabId) {
                const tab = terminalTabs.find(t => t.id === activeTabId);
                if (tab) {
                    tab.panes.push(pane);
                    if (!tab.layoutTree) {
                        tab.layoutTree = { type: 'pane', paneId: pane.id };
                    } else {
                        tab.layoutTree = {
                            type: 'row',
                            children: [tab.layoutTree, { type: 'pane', paneId: pane.id }]
                        };
                    }
                    renderTabPanes(activeTabId);
                }
            } else {
                createTerminalTab(pane.shell);
                const tab = terminalTabs[terminalTabs.length - 1];
                // Replace the default pane with our restored one
                closeTabPane(tab.id, tab.panes[0].id, true);
                tab.panes.push(pane);
                tab.layoutTree = { type: 'pane', paneId: pane.id };
                renderTabPanes(tab.id);
            }
            renderTerminalTree();
            setTimeout(() => { if (pane.fitAddon) pane.fitAddon.fit(); }, 50);
        }
        
        function killBackgroundPane(paneId) {
            const pIdx = backgroundPanes.findIndex(p => p.id === paneId);
            if (pIdx === -1) return;
            const pane = backgroundPanes[pIdx];
            if (pane.ws) { pane.ws.close(); }
            if (pane.term) { pane.term.dispose(); }
            backgroundPanes.splice(pIdx, 1);
            renderTerminalTree();
        }

        function closeTabPane(tabId, paneId, skipRender = false) {
            const tab = terminalTabs.find(t => t.id === tabId);
            if (!tab) return;
            
            const pIdx = tab.panes.findIndex(p => p.id === paneId);
            if (pIdx === -1) return;
            const pane = tab.panes[pIdx];
            
            if (pane.ws) pane.ws.close();
            if (pane.term) pane.term.dispose();
            if (pane.el) pane.el.remove();
            
            tab.panes.splice(pIdx, 1);
            
            if (tab.layoutTree.type === 'pane' && tab.layoutTree.paneId === paneId) {
                tab.layoutTree = null;
            } else {
                removeNodeFromTree(tab.layoutTree, paneId);
                tab.layoutTree = simplifyTree(tab.layoutTree);
            }
            
            if (!tab.layoutTree) {
                closeTerminalTab(tabId);
            } else if (!skipRender) {
                renderTabPanes(tabId);
            }
            renderTerminalTree();
        }

        // --- Terminal Core ---
        function initPaneTerminal(pane) {
            const container = document.getElementById(`container-${pane.id}`);
            if (!container) return;
            if (typeof Terminal === 'undefined') {
                container.innerHTML = '<div style="padding:16px;color:#ef4444;font-size:13px;">Terminal library failed to load. Refresh the page.</div>';
                return;
            }

            pane.term = new Terminal({
                theme: {
                    background: '#000000', foreground: '#e5e5e5', cursor: '#4fc3f7',
                    selection: 'rgba(79, 195, 247, 0.3)',
                    black: '#000', red: '#ef4444', green: '#10b981', yellow: '#eab308',
                    blue: '#3b82f6', magenta: '#d946ef', cyan: '#06b6d4', white: '#fff'
                },
                fontFamily: '"Fira Code", "JetBrains Mono", Consolas, monospace',
                fontSize: 13, cursorBlink: true, allowProposedApi: true
            });
            pane.fitAddon = new FitAddon.FitAddon();
            pane.term.loadAddon(pane.fitAddon);
            
            pane.term.open(container);
            pane.fitAddon.fit();
            
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsNameParam = currentWorkspace ? `&workspaceName=${encodeURIComponent(currentWorkspace.name.replace(/[^a-zA-Z0-9_-]/g, '_'))}` : '';
            pane.ws = new WebSocket(`${protocol}//${window.location.host}/api/terminal?shell=${encodeURIComponent(pane.shell)}${wsNameParam}&paneId=${pane.id}`);
            
            pane.ws.onopen = () => {
                pane.fitAddon.fit();
                pane.ws.send(JSON.stringify({ type: 'resize', cols: pane.term.cols, rows: pane.term.rows }));
            };
            pane.ws.onmessage = (event) => {
                if (typeof event.data === 'string') {
                    try {
                        const parsed = JSON.parse(event.data);
                        if (parsed.type === 'dependency_missing') {
                            showDependencyMissingUI(pane, parsed);
                            return;
                        }
                    } catch(e) {}
                    pane.term.write(event.data);
                }
                else {
                    const reader = new FileReader();
                    reader.onload = () => pane.term.write(reader.result);
                    reader.readAsText(event.data);
                }
            };
            pane.ws.onclose = () => { pane.term.write('\r\n\x1b[31m[Process Exited]\x1b[0m\r\n'); };
            
            pane.term.onData(data => {
                if (pane.ws.readyState === WebSocket.OPEN) pane.ws.send(JSON.stringify({ type: 'input', data }));
            });
        }
        
        function showDependencyMissingUI(pane, payload) {
            const container = document.getElementById(`pane-${pane.id}`);
            if (!container) return;
            
            const overlay = document.createElement('div');
            overlay.className = 'dependency-overlay';
            overlay.innerHTML = `
                <div class="dependency-box">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: #ef4444; margin-bottom: 12px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                    <h3>${payload.package} is Missing</h3>
                    <p>This package is required for the workspace terminal environment.</p>
                    <button class="dependency-install-btn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                        Install Automatically
                    </button>
                </div>
            `;
            
            const btn = overlay.querySelector('.dependency-install-btn');
            btn.onclick = () => {
                pane.ws.send(JSON.stringify({ type: 'install_dependency', command: payload.command }));
                overlay.remove();
            };
            
            container.appendChild(overlay);
        }

        function resizeAllPanes() {
            terminalTabs.forEach(t => t.panes.forEach(p => {
                if (p.fitAddon) {
                    try {
                        p.fitAddon.fit();
                        if (p.ws && p.ws.readyState === WebSocket.OPEN && p.term) {
                            p.ws.send(JSON.stringify({ type: 'resize', cols: p.term.cols, rows: p.term.rows }));
                        }
                    } catch(e){}
                }
            }));
        }

        window.addEventListener('resize', () => {
            if (isTerminalVisible) resizeAllPanes();
        });

        function switchTerminalShell() {
            // Can be used to change shell for future panes or the entire active tab.
            // For now, it just dictates the shell for the next created pane.
        }

        function clearTerminal() {
            const tab = terminalTabs.find(t => t.id === activeTabId);
            if (tab) tab.panes.forEach(p => p.term && p.term.clear());
        }

        // Init
        fetchWorkspaces();
        fetchVpnStatus();
        setInterval(fetchVpnStatus, 2000); // Poll VPN status & logs every 2 seconds
        // Global Resizer Logic
        let activeResizer = null;
        
        document.addEventListener('mousemove', (e) => {
            if (!activeResizer) return;
            const { prevEl, nextEl, type, startX, startY, startPrevSize, startNextSize } = activeResizer;
            const delta = type === 'row' ? e.clientX - startX : e.clientY - startY;
            
            const totalSize = startPrevSize + startNextSize;
            let newPrevSize = startPrevSize + delta;
            let newNextSize = startNextSize - delta;
            
            if (newPrevSize < 50) {
                newPrevSize = 50;
                newNextSize = totalSize - 50;
            } else if (newNextSize < 50) {
                newNextSize = 50;
                newPrevSize = totalSize - 50;
            }
            
            prevEl.style.flex = newPrevSize;
            nextEl.style.flex = newNextSize;
            activeResizer.newPrevSize = newPrevSize;
            activeResizer.newNextSize = newNextSize;
        });
        
        document.addEventListener('mouseup', () => {
            if (activeResizer) {
                if (activeResizer.newPrevSize !== undefined) {
                    activeResizer.prevChildNode.flexGrow = activeResizer.newPrevSize;
                    activeResizer.nextChildNode.flexGrow = activeResizer.newNextSize;
                }
                activeResizer.el.classList.remove('active');
                activeResizer = null;
                document.body.style.cursor = '';
                setTimeout(() => resizeAllPanes(), 50);
            }
        });

        function saveState() {
            const state = {
                activeTabId, paneCounter, tabCounter, isTerminalVisible,
                backgroundPanes: backgroundPanes.map(p => ({ id: p.id, shell: p.shell, tabId: p.tabId })),
                terminalTabs: terminalTabs.map(t => ({
                    id: t.id, name: t.name, workspace: t.workspace, layoutTree: t.layoutTree,
                    panes: t.panes.map(p => ({ id: p.id, shell: p.shell }))
                }))
            };
            localStorage.setItem('terminalState', JSON.stringify(state));
        }

        function loadState() {
            const saved = localStorage.getItem('terminalState');
            if (saved) {
                try {
                    const state = JSON.parse(saved);
                    activeTabId = state.activeTabId;
                    paneCounter = state.paneCounter || 0;
                    tabCounter = state.tabCounter || 0;
                    backgroundPanes = state.backgroundPanes || [];
                    terminalTabs = state.terminalTabs || [];
                    if (state.isTerminalVisible) {
                        toggleTerminalView();
                        renderTabsBar();
                        if (activeTabId) renderTabPanes(activeTabId);
                        renderTerminalTree();
                    }
                } catch(e) {}
            }
        }
        
        loadState();

setInterval(saveState, 1000);

// --- AI CTF Workflow Panel Logic ---
const AI_CTF_STEPS = [
    { id: 'network', title: 'Network Recon', desc: 'Running Nmap stealth scans to identify open ports and services.', tools: ['Nmap'] },
    { id: 'dns', title: 'DNS Enumeration', desc: 'Resolving domain structures and discovering subdomains.', tools: ['dig', 'dnsenum', 'dnsrecon', 'subfinder', 'amass'] },
    { id: 'web', title: 'Web Discovery', desc: 'Fuzzing directories, vhosts, and crawling endpoints.', tools: ['ffuf', 'curl', 'Burp Suite'] },
    { id: 'osint', title: 'OSINT Gathering', desc: 'Aggregating open-source intelligence on target architecture.', tools: ['Shodan', 'Maltego', 'theHarvester'] },
    { id: 'vuln', title: 'Vulnerability Scanning', desc: 'Scanning discovered endpoints for known CVEs and misconfigs.', tools: ['Censys', 'LFI Tests'] },
    { id: 'exploit', title: 'Exploitation', desc: 'Executing exploits and establishing a foothold.', tools: ['Metasploit', 'Impacket'] },
    { id: 'post', title: 'Post-Exploitation', desc: 'Enumerating local system for privilege escalation vectors.', tools: ['Linux Enum'] }
];

let currentAiStep = -1;
let isAiCtfRunning = false;



let ctfStepTimer = null;
let ctfLiveFeedTimer = null;
let isAiCtfPaused = false;
let ctfFeedLines = [];

const C2_MOCK_LOGS = {
    network: [
        "> Initializing Nmap stealth scan against target IP...",
        "> nmap -sS -sV -p- -T4 --min-rate 1000 10.10.10.10",
        "> Discovered open port: 22/tcp (SSH)",
        "> Discovered open port: 80/tcp (HTTP)",
        "> Discovered open port: 445/tcp (SMB)",
        "> Nmap scan completed. Saving XML output to workspace notebook."
    ],
    dns: [
        "> Starting DNS Enumeration module.",
        "> No valid domain found for reverse lookup. Checking /etc/hosts mapping.",
        "> Attempting zone transfer via dig (axfr)... failed.",
        "> Running subfinder passive reconnaissance...",
        "> DNS phase complete. No subdomains discovered."
    ],
    web: [
        "> Target has HTTP (Port 80). Launching ffuf directory fuzzer.",
        "> ffuf -w common.txt -u http://10.10.10.10/FUZZ -mc 200,301",
        "> [FOUND] /development (Status: 301)",
        "> [FOUND] /development/secret.txt (Status: 200)",
        "> Downloading secret.txt... Flag 1 obtained!"
    ],
    osint: [
        "> Querying Shodan API for target historical data...",
        "> Target IP not indexed in Shodan.",
        "> Running theHarvester against discovered endpoints...",
        "> Found developer email: admin@target.thm"
    ],
    vuln: [
        "> Scanning discovered endpoints for LFI vulnerabilities...",
        "> Testing /development?page= payload...",
        "> Vulnerability detected: Local File Inclusion (LFI) present.",
        "> Extracted /etc/passwd via LFI. Parsing hashes."
    ],
    exploit: [
        "> Launching Exploitation framework...",
        "> Identifying SMB Null Session vulnerability.",
        "> Running smbclient anonymous login...",
        "> Found readable share: IPC$",
        "> Using Impacket psexec.py for lateral movement... Foothold established!"
    ],
    post: [
        "> Upgrading reverse shell to pseudo-terminal...",
        "> Running LinPEAS enumeration script.",
        "> SUID binary found: /usr/bin/python3",
        "> Executing privilege escalation: python3 -c 'import os; os.execl(\"/bin/sh\", \"sh\", \"-p\")'",
        "> root shell obtained. Capturing root.txt... Flag 2 obtained!"
    ]
};

window.renderAiSteps = () => {
    const container = document.getElementById('aiStepsContainer');
    if (!container) return;
    
    container.innerHTML = AI_CTF_STEPS.map((step, idx) => {
        const isActive = idx === currentAiStep && !isAiCtfPaused;
        const isPaused = idx === currentAiStep && isAiCtfPaused;
        const isCompleted = idx < currentAiStep;
        
        let stateClass = '';
        if (isActive) stateClass = 'active';
        else if (isPaused) stateClass = 'active paused';
        else if (isCompleted) stateClass = 'completed';
        
        const toolsHtml = step.tools.map(t => `<span class="step-tool-badge">${t}</span>`).join('');
        
        return `
            <div class="ai-step ${stateClass}" id="ai-step-${idx}">
                <div class="step-indicator" style="${isPaused ? 'border-color: #f59e0b; color: #f59e0b;' : ''}">${isCompleted ? '✓' : (idx + 1)}</div>
                <div class="step-content">
                    <div class="step-title">${step.title} ${isPaused ? '<span style="color:#f59e0b; font-size:10px;">(PAUSED)</span>' : ''}</div>
                    <div class="step-desc">${step.desc}</div>
                    <div class="step-tools">${toolsHtml}</div>
                </div>
            </div>
        `;
    }).join('');
};

window.addLogToFeed = (text, color = '#34d399') => {
    const feed = document.getElementById('aiLiveFeed');
    if (!feed) return;
    const line = document.createElement('div');
    line.style.color = color;
    line.innerHTML = text;
    feed.appendChild(line);
    feed.scrollTop = feed.scrollHeight;
};

window.startAiCtfCapture = () => {
    if (isAiCtfRunning && !isAiCtfPaused) return;
    
    isAiCtfRunning = true;
    isAiCtfPaused = false;
    
    const btn = document.getElementById('startAiCtfBtn');
    btn.classList.add('active');
    btn.style.display = 'none'; // Hide start button
    
    const controls = document.getElementById('aiProcessControls');
    if (controls) controls.style.display = 'flex'; // Show process controls
    
    if (currentAiStep === -1) {
        currentAiStep = 0;
        document.getElementById('aiLiveFeed').innerHTML = ''; // Clear feed
        addLogToFeed("> System initialized. Booting multi-agent C2 framework...", "#60a5fa");
    } else {
        addLogToFeed("> C2 Engine Resumed.", "#f59e0b");
    }
    

    
    renderAiSteps();
    
    const agentsList = document.getElementById('aiSubAgentsList');
    if (agentsList && currentAiStep === 0) {
        agentsList.innerHTML = `
            <div class="agent-item building">
                <span class="agent-indicator"></span>
                <span class="agent-name" style="font-size: 12px; color: #f59e0b;">Recon Agent Active</span>
            </div>
            <div class="agent-item building">
                <span class="agent-indicator"></span>
                <span class="agent-name" style="font-size: 12px; color: #f59e0b;">Web Enumeration Agent Active</span>
            </div>
        `;
    }

    const processNextLog = () => {
        if (!isAiCtfRunning || isAiCtfPaused) return;
        
        if (currentAiStep >= AI_CTF_STEPS.length) {
            finishCapture();
            return;
        }

        const stepKey = AI_CTF_STEPS[currentAiStep].id;
        const logs = C2_MOCK_LOGS[stepKey];
        
        if (!ctfFeedLines.length) {
            ctfFeedLines = [...logs];
            addLogToFeed(`<br><b>[--- PHASE ${currentAiStep + 1}: ${AI_CTF_STEPS[currentAiStep].title.toUpperCase()} ---]</b>`, "#fff");
        }

        if (ctfFeedLines.length > 0) {
            const line = ctfFeedLines.shift();
            let color = "#34d399";
            if (line.includes("[FOUND]")) color = "#60a5fa";
            if (line.includes("Flag")) color = "#f59e0b";
            if (line.includes("root shell")) color = "#ef4444";
            
            addLogToFeed(line, color);
            
            // Auto add to checklist if it's a flag
            if (line.includes("Flag")) {
                const parts = line.split("...");
                addChecklistItemToUI(parts[parts.length - 1].trim());
            }

            ctfLiveFeedTimer = setTimeout(processNextLog, Math.random() * 800 + 400); // Fast typing speed
        } else {
            currentAiStep++;
            renderAiSteps();
            
            const activeEl = document.getElementById('ai-step-' + currentAiStep);
            if (activeEl) {
                activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            
            ctfStepTimer = setTimeout(processNextLog, 2000); // Pause between phases
        }
    };
    
    processNextLog();
};

window.pauseAiCtfCapture = () => {
    if (!isAiCtfRunning || isAiCtfPaused) return;
    isAiCtfPaused = true;
    clearTimeout(ctfStepTimer);
    clearTimeout(ctfLiveFeedTimer);
    addLogToFeed("> C2 Engine Paused.", "#f59e0b");
    renderAiSteps();
    
    // Switch the start button to "Resume" and show it
    const btn = document.getElementById('startAiCtfBtn');
    btn.style.display = 'flex';
    btn.classList.remove('active');
    btn.querySelector('span').innerText = 'Resume AI CTF Capture';
    document.getElementById('aiProcessControls').style.display = 'none';
};

window.stopAiCtfCapture = () => {
    isAiCtfRunning = false;
    isAiCtfPaused = false;
    currentAiStep = -1;
    ctfFeedLines = [];
    clearTimeout(ctfStepTimer);
    clearTimeout(ctfLiveFeedTimer);
    addLogToFeed("> C2 Engine Terminated by Operator.", "#ef4444");
    
    renderAiSteps();
    
    const btn = document.getElementById('startAiCtfBtn');
    btn.style.display = 'flex';
    btn.classList.remove('active');
    btn.querySelector('span').innerText = 'Start AI CTF Capture';
    document.getElementById('aiProcessControls').style.display = 'none';
    
    const agentsList = document.getElementById('aiSubAgentsList');
    if (agentsList) {
        agentsList.innerHTML = `
            <div class="agent-item idle">
                <span class="agent-indicator"></span>
                <span class="agent-name" style="font-size: 12px; color: #ef4444;">Agents Terminated</span>
            </div>
        `;
    }
};

function finishCapture() {
    isAiCtfRunning = false;
    clearTimeout(ctfStepTimer);
    clearTimeout(ctfLiveFeedTimer);
    
    const btn = document.getElementById('startAiCtfBtn');
    btn.style.display = 'flex';
    btn.classList.remove('active');
    btn.querySelector('span').innerText = 'AI Capture Completed';
    document.getElementById('aiProcessControls').style.display = 'none';
    
    addLogToFeed("<br>> AI memory model updated with successful exploit path.", "#10b981");
    addLogToFeed("> Saved parameters to local knowledge base for future CTFs.", "#10b981");
    
    const agentsList = document.getElementById('aiSubAgentsList');
    if (agentsList) {
        agentsList.innerHTML = `
            <div class="agent-item active">
                <span class="agent-indicator"></span>
                <span class="agent-name" style="font-size: 12px; color: #10b981;">Learning Agent: Memory Updated</span>
            </div>
        `;
    }
}

function addChecklistItemToUI(text) {
    const list = document.getElementById('checklistItems');
    if (!list) return;
    const item = document.createElement('div');
    item.style.display = 'flex';
    item.style.alignItems = 'center';
    item.style.gap = '8px';
    item.style.background = 'rgba(255,255,255,0.03)';
    item.style.padding = '8px';
    item.style.borderRadius = '6px';
    item.style.border = '1px solid rgba(16, 185, 129, 0.4)';
    item.innerHTML = `
        <input type="checkbox" checked style="accent-color: #10b981;">
        <span style="font-size:12px; color:#10b981; font-weight: 700;">${text} (Auto-captured)</span>
    `;
    list.appendChild(item);
}

// --- REAL C2 EXECUTION ENGINE ---
let aiFindingsState = {
    ports: [],
    dirs: [],
    creds: [],
    flags: [],
    rawNotebook: ""
};

function updateFindingsBadge() {
    const total = aiFindingsState.ports.length + aiFindingsState.dirs.length + aiFindingsState.creds.length + aiFindingsState.flags.length;
    const badge = document.getElementById('aiFindingsBadge');
    const count = document.getElementById('aiFindingsCount');
    if (badge) {
        badge.innerText = total;
        badge.style.display = total > 0 ? 'inline-block' : 'none';
    }
    if (count) count.innerText = total;
}

function addFinding(type, text) {
    if (!aiFindingsState[type].includes(text)) {
        aiFindingsState[type].push(text);
        
        const listId = `ai${type.charAt(0).toUpperCase() + type.slice(1)}List`;
        const countId = `ai${type.charAt(0).toUpperCase() + type.slice(1)}Count`;
        
        const list = document.getElementById(listId);
        const count = document.getElementById(countId);
        
        if (list) {
            // Remove empty placeholder if exists
            const empty = list.querySelector('.ai-finding-empty');
            if (empty) empty.remove();
            
            const li = document.createElement('li');
            li.className = 'ai-finding-item';
            
            let icon = '';
            if (type === 'flags') {
                li.style.color = '#f59e0b';
                li.style.fontWeight = 'bold';
                icon = '🚩 ';
                addChecklistItemToUI(text);
            } else if (type === 'creds') {
                li.style.color = '#ef4444';
                icon = '🔑 ';
            } else if (type === 'dirs') {
                li.style.color = '#60a5fa';
                icon = '📂 ';
            }
            
            li.innerText = icon + text;
            list.appendChild(li);
        }
        
        if (count) count.innerText = aiFindingsState[type].length;
        updateFindingsBadge();
        updateAiNotebook(`[NEW FINDING] ${type.toUpperCase()}: ${text}`);
    }
}

function updateAiNotebook(text) {
    aiFindingsState.rawNotebook += text + "\n";
    const nb = document.getElementById('aiNotebookContent');
    if (nb) {
        const placeholder = nb.querySelector('.ai-notebook-placeholder');
        if (placeholder) placeholder.remove();
        
        const div = document.createElement('div');
        div.innerText = text;
        nb.appendChild(div);
        nb.scrollTop = nb.scrollHeight;
    }
}

window.copyNotebook = () => {
    navigator.clipboard.writeText(aiFindingsState.rawNotebook);
    alert('Notebook copied to clipboard!');
};

window.clearNotebook = () => {
    aiFindingsState.rawNotebook = "";
    const nb = document.getElementById('aiNotebookContent');
    if (nb) {
        nb.innerHTML = `
            <div class="ai-notebook-placeholder">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.3; margin-bottom:8px;">
                    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                </svg>
                <span>Investigation report will appear here once the AI begins its analysis.</span>
            </div>
        `;
    }
};

async function executeCtfCommand(cmdStr, phase) {
    if (!isAiCtfRunning || isAiCtfPaused) return null;
    
    addLogToFeed(`> Running: ${cmdStr}`, '#f8fafc');
    
    // Visually echo to terminal if open
    if (typeof sendToActivePane === 'function') {
        try { sendToActivePane(cmdStr + '\r'); } catch(e) {}
    }
    
    try {
        const res = await fetch('/api/bounty/exec', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ command: cmdStr, shellType: 'wsl' })
        });
        const data = await res.json();
        
        // Simple heuristic parsing based on phase
        if (phase === 'network') {
            const ports = [...data.stdout.matchAll(/([0-9]+)\/tcp\s+open\s+([a-zA-Z0-9-]+)/g)];
            ports.forEach(p => addFinding('ports', `Port ${p[1]} (${p[2]})`));
        } else if (phase === 'web') {
            const dirs = [...data.stdout.matchAll(/(?:\n|^)([a-zA-Z0-9_-]+)\s+\[Status:\s+(200|301|302|403)/g)];
            dirs.forEach(d => addFinding('dirs', `/${d[1]} (HTTP ${d[2]})`));
        } else if (phase === 'post') {
            const flags = [...data.stdout.matchAll(/(THM\{[^}]+\})/g)];
            flags.forEach(f => addFinding('flags', f[1]));
        }
        
        return data;
    } catch (e) {
        addLogToFeed(`> Exec Error: ${e.message}`, '#ef4444');
        return null;
    }
}

// Overwrite start logic to use real engine (if targets exist)
const oldStartAiCtfCapture = window.startAiCtfCapture;
window.startAiCtfCapture = async () => {
    // If no target IP is set, fallback to mock demo
    if (!activeTarget || !activeTarget.targetIp || activeTarget.targetIp === '127.0.0.1') {
        return oldStartAiCtfCapture();
    }

    if (isAiCtfRunning && !isAiCtfPaused) return;
    
    isAiCtfRunning = true;
    isAiCtfPaused = false;
    
    const btn = document.getElementById('startAiCtfBtn');
    btn.classList.add('active');
    btn.style.display = 'none';
    
    const controls = document.getElementById('aiProcessControls');
    if (controls) controls.style.display = 'flex';
    
    if (currentAiStep === -1) {
        currentAiStep = 0;
        document.getElementById('aiLiveFeed').innerHTML = '';
        addLogToFeed("> System initialized. Booting Real C2 framework...", "#60a5fa");
        addLogToFeed(`> Target locked: ${activeTarget.targetIp}`, "#60a5fa");
        
        // Force open the visual terminal
        if (!isTerminalVisible) {
            toggleTerminalView();
        }
        if (terminalTabs.length === 0) {
            createTerminalTab();
        }
    } else {
        addLogToFeed("> C2 Engine Resumed.", "#f59e0b");
    }
    
    renderAiSteps();

    // Engine loop
    const engineLoop = async () => {
        if (!isAiCtfRunning || isAiCtfPaused) return;
        
        if (currentAiStep >= AI_CTF_STEPS.length) {
            finishCapture();
            return;
        }

        const step = AI_CTF_STEPS[currentAiStep];
        addLogToFeed(`<br><b>[--- PHASE ${currentAiStep + 1}: ${step.title.toUpperCase()} ---]</b>`, "#fff");
        
        // Dynamic command generation based on phase
        let cmd = '';
        if (step.id === 'network') {
            cmd = NmapConfig ? NmapConfig.buildNmapCommand(activeTarget.targetIp, NmapConfig.PRESETS['quick']) : `nmap -F ${activeTarget.targetIp}`;
        } else if (step.id === 'dns') {
            cmd = ReconTools ? ReconTools.buildCommand('dig', ReconTools.PRESETS.dig.records, activeTarget.targetIp) : `dig ANY ${activeTarget.targetIp}`;
        } else if (step.id === 'web') {
            if (aiFindingsState.ports.some(p => p.includes('80') || p.includes('443'))) {
                cmd = ReconTools ? ReconTools.buildCommand('ffuf', ReconTools.PRESETS.ffuf.common, activeTarget.targetIp) : `ffuf -u http://${activeTarget.targetIp}/FUZZ -w /usr/share/wordlists/dirb/common.txt`;
            } else {
                addLogToFeed("> Skipping Web Phase: No HTTP ports discovered.", "#f59e0b");
            }
        }
        
        if (cmd) {
            await executeCtfCommand(cmd, step.id);
        }
        
        if (!isAiCtfRunning || isAiCtfPaused) return;
        
        currentAiStep++;
        renderAiSteps();
        
        const activeEl = document.getElementById('ai-step-' + currentAiStep);
        if (activeEl) activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        
        ctfStepTimer = setTimeout(engineLoop, 2000);
    };
    
    engineLoop();
};

// --- Model Selection Logic ---
window.selectBountyModel = (modelName) => {
    document.getElementById('bountyAiDropdownToggleText').innerText = `🤖 ${modelName}`;
    document.getElementById('bountyAiDropdownMenu').style.display = 'none';
    
    // Update the visual active state in the list
    document.querySelectorAll('#bountyAiTreeMenu .ai-tree-item').forEach(el => {
        if (el.innerText.trim() === modelName) {
            el.classList.add('active');
            el.style.background = 'rgba(16, 185, 129, 0.1)';
            el.style.color = '#10b981';
        } else {
            el.classList.remove('active');
            el.style.background = 'transparent';
            el.style.color = '#fff';
        }
    });
};

document.getElementById('bountyAiDropdownToggle')?.addEventListener('click', (e) => {
    const menu = document.getElementById('bountyAiDropdownMenu');
    menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
    e.stopPropagation();
});

document.addEventListener('click', (e) => {
    const menu = document.getElementById('bountyAiDropdownMenu');
    const toggle = document.getElementById('bountyAiDropdownWrapper');
    if (menu && toggle && !toggle.contains(e.target)) {
        menu.style.display = 'none';
    }
});

// Initialize UI on load
document.addEventListener('DOMContentLoaded', () => {
    window.renderAiSteps();
});

// --- Notebook & AI Tips ---
window.openNotebookModal = function() {
    window.renderNotebook();
    document.getElementById('notebookModal').style.display = 'flex';
};

window.closeNotebookModal = function() {
    document.getElementById('notebookModal').style.display = 'none';
};

window.renderNotebook = function() {
    const container = document.getElementById('notebookEntriesContainer');
    container.innerHTML = '';
    if (!currentTarget || !currentTarget.notebook || currentTarget.notebook.length === 0) {
        container.innerHTML = '<div style="color: #a1a1aa; font-size: 13px; text-align: center; padding: 20px;">No notebook entries yet. Results will automatically save here.</div>';
        return;
    }
    
    [...currentTarget.notebook].reverse().forEach(entry => {
        const div = document.createElement('div');
        div.style.background = 'rgba(255,255,255,0.03)';
        div.style.border = '1px solid rgba(255,255,255,0.05)';
        div.style.borderRadius = '6px';
        div.style.padding = '12px';
        div.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 8px;">
                <strong style="color: #fff; font-size: 14px;">${entry.title}</strong>
                <span style="color: #a1a1aa; font-size: 11px;">${new Date(entry.timestamp).toLocaleString()}</span>
            </div>
            <div style="color: #d4d4d8; font-size: 13px; white-space: pre-wrap; font-family: monospace;">${entry.content}</div>
        `;
        container.appendChild(div);
    });
};

window.saveToNotebook = function(title, content) {
    if (!currentTarget) return;
    if (!currentTarget.notebook) currentTarget.notebook = [];
    currentTarget.notebook.push({
        title,
        content,
        timestamp: Date.now()
    });
    saveWorkspaceState();
};

window.addManualNotebookEntry = function() {
    const input = document.getElementById('notebookManualEntry');
    const val = input.value.trim();
    if (!val) return;
    window.saveToNotebook('Manual Note', val);
    input.value = '';
    window.renderNotebook();
};

window.generateAiTip = function(toolName) {
    const container = document.getElementById('aiTipBoxContainer');
    const textEl = document.getElementById('aiTipBoxText');
    if (!container || !textEl) return;
    
    let tip = 'Based on recent findings, review the logs for unusual open ports or exposed directories.';
    if (toolName.toLowerCase().includes('nmap')) {
        tip = 'Nmap scan finished. I suggest using <strong>ffuf</strong> next to fuzz for hidden directories on any HTTP ports discovered, or using <strong>dig</strong> for DNS enumeration if port 53 is open.';
    } else if (toolName.toLowerCase().includes('ffuf') || toolName.toLowerCase().includes('dirb')) {
        tip = 'Directory fuzzing complete. Check if any 200 OK or 301 Redirect responses indicate a login portal. If so, consider running <strong>Hydra</strong> to test default credentials.';
    }
    
    textEl.innerHTML = tip;
    container.style.display = 'block';
    
    // Add a brief highlight animation
    try {
        container.animate([
            { boxShadow: 'inset 0 0 10px rgba(59, 130, 246, 0.1)' },
            { boxShadow: 'inset 0 0 30px rgba(59, 130, 246, 0.5)' },
            { boxShadow: 'inset 0 0 10px rgba(59, 130, 246, 0.1)' }
        ], { duration: 1500, easing: 'ease-in-out' });
    } catch(e) {}
};

