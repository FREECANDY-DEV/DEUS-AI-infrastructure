        let workspaces = [];
        let folders = [];
        let currentFolder = null;
        let currentWorkspace = null;
        let currentTarget = null;
        let vpnStatus = { connected: false, logs: [] };
        let activeVpnFile = '';
        let saveNotesTimeout = null;

        // Fetch Data
        async function fetchWorkspaces() {
            try {
                const res = await fetch('/api/bounty/workspaces');
                const data = await res.json();
                workspaces = data.workspaces || [];
                folders = data.folders || [];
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
                        statusInd.innerHTML = `
                            <span style="display:inline-block; width:6px; height:6px; border-radius:50%; background:#10b981; animation: pulse 1s infinite;"></span>
                            <span style="color:#10b981; font-weight:bold; font-size: 11px;">CONNECTED</span>
                            ${ipText}
                        `;
                        btnArea.innerHTML = `<button class="btn-vpn-disconnect action-icon-btn" style="display:flex; align-items:center; gap:6px; background:rgba(239, 68, 68, 0.15); color:#ef4444; border:1px solid rgba(239, 68, 68, 0.4); font-weight:normal; font-size:11px; padding:4px 8px; border-radius:3px; cursor:pointer;" onclick="disconnectVpn()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12"></rect></svg>
                            Stop Connection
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
            } catch(e) {}
        }

        function renderWorkspaces() {
            const grid = document.getElementById('projectGrid');
            grid.innerHTML = '';
            
            // If we are viewing a specific folder
            if (currentFolder) {
                // Render a back button card
                const backCard = document.createElement('div');
                backCard.className = 'project-card';
                backCard.style.display = 'flex';
                backCard.style.alignItems = 'center';
                backCard.style.justifyContent = 'center';
                backCard.style.cursor = 'pointer';
                backCard.style.minHeight = '140px';
                backCard.ondragover = (e) => { e.preventDefault(); backCard.style.borderColor = '#10b981'; backCard.style.background = 'rgba(16,185,129,0.1)'; };
                backCard.ondragleave = (e) => { backCard.style.borderColor = 'rgba(255,255,255,0.08)'; backCard.style.background = ''; };
                backCard.ondrop = (e) => {
                    e.preventDefault();
                    backCard.style.borderColor = 'rgba(255,255,255,0.08)';
                    backCard.style.background = '';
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
                        
                        let styleStr = `width: 100%; height: 100%; border-radius: 8px; background-size: cover; background-position: center;`;
                        if (bgImage) {
                            styleStr += ` background-image: ${bgImage};`;
                        } else {
                            styleStr += ` background: ${bg};`;
                        }
                        previewGridHtml += `<div style="${styleStr}"></div>`;
                    } else {
                        previewGridHtml += `<div style="width: 100%; height: 100%; border-radius: 8px; background: rgba(255,255,255,0.02);"></div>`;
                    }
                }
                
                const previewHtml = `
                    <div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 6px; padding: 6px; background: rgba(0,0,0,0.7); z-index: 1;">
                        ${previewGridHtml}
                    </div>
                    <div style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: linear-gradient(to bottom, rgba(0,0,0,0) 40%, rgba(0,0,0,0.95) 100%); z-index: 2; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; padding-bottom: 16px;">
                        <div class="card-title" style="font-weight: 600; font-size: 14px; text-shadow: 0 2px 4px rgba(0,0,0,1); z-index: 3;"><span>${f.name}</span></div>
                        <div style="font-size: 11px; color: #a1a1aa; margin-top: 4px; text-shadow: 0 1px 2px rgba(0,0,0,1); z-index: 3;">${fWorkspaces.length} Project${fWorkspaces.length !== 1 ? 's' : ''}</div>
                    </div>
                `;
                
                const card = document.createElement('div');
                card.className = 'project-card';
                card.style.border = '1px solid rgba(16, 185, 129, 0.4)';
                card.style.background = 'linear-gradient(145deg, rgba(20, 30, 25, 0.8) 0%, rgba(10, 15, 12, 0.9) 100%)';
                card.style.boxShadow = 'inset 0 1px 0 rgba(16, 185, 129, 0.15)';
                card.style.cursor = 'pointer';
                card.onclick = () => enterFolder(f.id);
                card.ondragover = (e) => { e.preventDefault(); card.style.borderColor = '#10b981'; card.style.boxShadow = '0 0 15px rgba(16,185,129,0.3), inset 0 1px 0 rgba(16,185,129,0.2)'; };
                card.ondragleave = (e) => { card.style.borderColor = 'rgba(16, 185, 129, 0.4)'; card.style.boxShadow = 'inset 0 1px 0 rgba(16, 185, 129, 0.15)'; };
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
                        <button class="action-icon-btn" onclick="event.stopPropagation(); deleteFolder('${f.id}')" title="Delete folder (keeps workspaces)" style="background: rgba(0,0,0,0.6); backdrop-filter: blur(4px);">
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
            cardEl.style.borderColor = '#10b981'; // reset style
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
            renderWorkspaces();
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
                card.className = 'project-card';
                card.style.minHeight = '140px';
                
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
        function enterWorkspace(id) {
            const w = workspaces.find(ws => ws.id === id);
            if (!w) return;
            currentWorkspace = w;
            currentTarget = null;
            
            document.getElementById('hubView').style.display = 'none';
            document.getElementById('workspaceView').style.display = 'none';
            document.getElementById('targetListView').style.display = 'block';
            document.getElementById('bountyTitle').innerHTML = `Workspace: ${w.name} <span class="cursor">_</span>`;
            
            renderTargets();
        }
        
        function enterTarget(id) {
            if (!currentWorkspace) return;
            const t = (currentWorkspace.targets || []).find(target => target.id === id);
            if (!t) return;
            currentTarget = t;
            
            document.getElementById('targetListView').style.display = 'none';
            document.getElementById('workspaceView').style.display = 'grid';
            document.getElementById('bountyTitle').textContent = `Target: ${t.name}`;
            
            updateTargetDetails();
            fetchVpnStatus();
        }

        function showHub() {
            currentWorkspace = null;
            currentTarget = null;
            document.getElementById('targetListView').style.display = 'none';
            document.getElementById('workspaceView').style.display = 'none';
            document.getElementById('vpnToggleHeaderBtn').style.display = 'none';
            document.getElementById('vpnHeaderBar').style.display = 'none';
            document.getElementById('hubView').style.display = 'block';
            document.getElementById('bountyTitle').innerHTML = 'Bounty <span class="cursor">_</span>';
            fetchWorkspaces();
        }

        function handleBountyBack() {
            if (currentTarget) {
                // We are in Target Detail View, go back to Target List
                currentTarget = null;
                document.getElementById('workspaceView').style.display = 'none';
                document.getElementById('targetListView').style.display = 'block';
                document.getElementById('vpnToggleHeaderBtn').style.display = 'none';
                document.getElementById('vpnHeaderBar').style.display = 'none';
                document.getElementById('bountyTitle').innerHTML = `Workspace: ${currentWorkspace.name} <span class="cursor">_</span>`;
                renderTargets();
            } else if (currentWorkspace) {
                // We are in Target List view, go back to Hub
                showHub();
            } else {
                // We are at root Hub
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
        function toggleVpnHeader() {
            const wrapper = document.getElementById('vpnHeaderBarWrapper');
            if (!wrapper) return;
            isVpnHeaderExpanded = !isVpnHeaderExpanded;
            if (isVpnHeaderExpanded) {
                wrapper.style.maxHeight = '400px';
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
                const el = document.createElement('div');
                el.className = `kill-chain-item ${t.completed ? 'completed' : ''}`;
                el.innerHTML = `
                    <div class="kill-chain-circle" onclick="toggleTask(${i})">
                        ${t.completed ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
                    </div>
                    <div class="kill-chain-content">
                        <span class="kill-chain-text">${t.text}</span>
                    </div>
                    <button class="action-icon-btn kill-chain-delete" onclick="deleteTask(${i})" title="Remove item">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                `;
                list.appendChild(el);
            });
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
                    body: JSON.stringify({ ovpnFile: file })
                });
                const data = await res.json();
                if (!data.success) {
                    alert(data.error);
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
                const res = await fetch('/api/bounty/upload-ovpn', {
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
                    setTimeout(() => resizeAllPanes(), 400);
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
                tabEl.className = `terminal-tab ${t.id === activeTabId ? 'active' : ''}`;
                tabEl.onclick = () => switchTerminalTab(t.id);
                tabEl.innerHTML = `
                    <span class="tab-title" title="Double click to rename" ondblclick="renameTab('${t.id}')">${t.name}</span>
                    <button class="tab-edit-btn" onclick="event.stopPropagation(); renameTab('${t.id}')" title="Rename Tab" style="background: none; border: none; color: inherit; opacity: 0.5; cursor: pointer; padding: 2px; margin-left: 4px;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                    </button>
                    <button class="tab-close-btn" onclick="event.stopPropagation(); closeTerminalTab('${t.id}')" style="margin-left: auto;">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                `;
                container.appendChild(tabEl);
            });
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
                shell: shell || selectedShellValue,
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

        function toggleTerminalTree() {
            const sidebar = document.getElementById('terminalTreeSidebar');
            if (sidebar.style.display === 'none') {
                sidebar.style.display = 'flex';
                renderTerminalTree();
            } else {
                sidebar.style.display = 'none';
            }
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

        function buildTreeDOM(node, tabId) {
            const div = document.createElement('div');
            div.className = 'tree-node';
            
            if (node.type === 'pane') {
                const tab = terminalTabs.find(t => t.id === tabId);
                const pane = tab.panes.find(p => p.id === node.paneId);
                if (!pane) return div;
                div.innerHTML = `
                    <div class="tree-node-content tree-pane-active">
                        <span style="display:flex; align-items:center; gap:4px;">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>
                            ${pane.shell}
                        </span>
                        <button onclick="backgroundTabPane('${tabId}', '${pane.id}')" title="Send to Background" style="background:transparent; border:none; color:inherit; cursor:pointer;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2v6h-6"></path><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M3 22v-6h6"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path></svg></button>
                    </div>
                `;
            } else {
                const childIds = getPaneIdsInNode(node);
                const childIdsStr = JSON.stringify(childIds).replace(/"/g, '&quot;');
                
                div.innerHTML = `
                    <div class="tree-node-content">
                        <span onclick="const n = this.parentElement.nextElementSibling; n.style.display = n.style.display === 'none' ? 'block' : 'none';" style="display:flex; align-items:center; gap: 4px; flex: 1;">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                            ${node.type === 'row' ? 'Row Split' : 'Column Split'}
                        </span>
                        <button onclick="backgroundMultiplePanes('${tabId}', ${childIdsStr})" title="Background all panes in this split" style="background:transparent; border:none; color:inherit; cursor:pointer; margin-left: 4px;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2v6h-6"></path><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M3 22v-6h6"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path></svg></button>
                        <button onclick="flipNode('${tabId}', '${childIds[0]}')" title="Flip Split Orientation" style="background:transparent; border:none; color:inherit; cursor:pointer;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3l4 4-4 4"></path><path d="M3 17l4 4 4-4"></path><path d="M21 7H13a4 4 0 0 0-4 4v6"></path><path d="M3 17h8a4 4 0 0 0 4-4V7"></path></svg></button>
                    </div>
                    <div class="tree-children" style="display:block;"></div>
                `;
                const container = div.querySelector('.tree-children');
                node.children.forEach(child => {
                    container.appendChild(buildTreeDOM(child, tabId));
                });
            }
            return div;
        }

        function renderTerminalTree() {
            const activeList = document.getElementById('terminalTreeActiveList');
            const bgList = document.getElementById('terminalTreeBackgroundList');
            if (!activeList || !bgList) return;
            
            activeList.innerHTML = '';
            bgList.innerHTML = '';
            
            if (activeTabId) {
                const tab = terminalTabs.find(t => t.id === activeTabId);
                if (tab && tab.layoutTree) {
                    const rootNode = buildTreeDOM(tab.layoutTree, tab.id);
                    rootNode.style.marginLeft = '0';
                    activeList.appendChild(rootNode);
                } else {
                    activeList.innerHTML = '<div style="font-size:11px; color:#555;">No active panes</div>';
                }
            }
            
            if (backgroundPanes.length > 0) {
                backgroundPanes.forEach(p => {
                    const div = document.createElement('div');
                    div.className = 'tree-node';
                    div.innerHTML = `
                        <div class="tree-node-content tree-pane-bg">
                            <span style="display:flex; align-items:center; gap:4px;">
                                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>
                                ${p.shell}
                            </span>
                            <div style="display:flex; gap: 4px;">
                                <button onclick="restoreBackgroundPane('${p.id}')" title="Restore to Grid" style="background:transparent; border:none; color:inherit; cursor:pointer;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg></button>
                                <button onclick="killBackgroundPane('${p.id}')" title="Kill Process" style="background:transparent; border:none; color:#ef4444; cursor:pointer;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
                            </div>
                        </div>
                    `;
                    bgList.appendChild(div);
                });
            } else {
                bgList.innerHTML = '<div style="font-size:11px; color:#555;">No background tasks</div>';
            }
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
                        isTerminalVisible = true;
                        document.getElementById('terminalOverlay').style.display = 'flex';
                        renderTabsBar();
                        if (activeTabId) renderTabPanes(activeTabId);
                        renderTerminalTree();
                    }
                } catch(e) {}
            }
        }
        
        loadState();

setInterval(saveState, 1000);
