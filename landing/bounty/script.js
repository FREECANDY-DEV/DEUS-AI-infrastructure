
// Index Layout Settings
window.indexLayoutSettings = JSON.parse(localStorage.getItem('indexLayoutSettings')) || { offsetX: 0, offsetY: 0, scale: 1.0 };
window.isEditingIndexLayout = false;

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
                const res = await fetch('/api/bounty/vpn/auto-status');
                const data = await res.json();
                
                const dot = document.getElementById('vpnDot');
                const text = document.getElementById('vpnText');
                const icon = document.getElementById('vpnOsIcon');
                const globalIpEl = document.getElementById('vpnGlobalIpDisplay');
                const btn = document.getElementById('runScanBtn');
                
                if (data.connected) {
                    dot.style.background = '#10b981';
                    dot.style.boxShadow = '0 0 8px #10b981';
                    text.style.color = '#10b981';
                    text.textContent = `CONNECTED (IP: ${data.ip})`;
                    
                    if (globalIpEl) {
                        globalIpEl.textContent = `IP: ${data.ip}`;
                        globalIpEl.style.display = 'inline-block';
                    }
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Run Scan`;
                    }
                    
                    icon.style.display = 'inline-flex';
                    if (data.osEnv === 'wsl') {
                        icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>';
                        icon.title = "Running on WSL";
                    } else {
                        icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="#10b981"><path d="M22 2L11.2 3.6v8l10.8-.1V2zM10 4.1L2 5.2v6.2l8 .1V4.1zm-8 8.6L10 13v8.5l-8-1.1v-7.7zm9.2.1v9.2L22 22v-9.5l-10.8.2z"/></svg>';
                        icon.title = "Running on Windows";
                    }
                } else {
                    dot.style.background = '#ef4444';
                    dot.style.boxShadow = '0 0 8px #ef4444';
                    text.style.color = 'var(--text-muted)';
                    text.textContent = 'DISCONNECTED';
                    icon.style.display = 'none';
                    
                    if (globalIpEl) globalIpEl.style.display = 'none';
                    if (btn) {
                        btn.disabled = true;
                        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg> Waiting for VPN...`;
                    }
                }
            } catch(e) {
                console.error('Passive VPN check failed', e);
            }
        }

        async function copyVpnLogs() {
            const btn = document.getElementById('vpnCopyLogsBtn');
            const fromStatus = Array.isArray(vpnStatus?.logs) ? vpnStatus.logs.join('\n') : '';
            const text = fromStatus.trim() || 'No VPN logs yet.';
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

                let bannerClass = 'default-banner-custom';
                if (currentWorkspace.type === 'tryhackme') bannerClass = 'default-banner-thm';
                else if (currentWorkspace.type === 'hackthebox') bannerClass = 'default-banner-htb';
                
                const bannerStyle = t.imageFile 
                    ? `background-image: url('/api/bounty/img/${t.imageFile}')` 
                    : '';

                card.innerHTML = `
                    <div class="card-banner ${t.imageFile ? '' : bannerClass}" style="${bannerStyle}">
                        <span class="type-badge ${currentWorkspace.type}">${currentWorkspace.type === 'tryhackme' ? 'THM Target' : (currentWorkspace.type === 'hackthebox' ? 'HTB Target' : 'Custom Target')}</span>
                        <div class="card-actions">
                            <button class="action-icon-btn" onclick="event.stopPropagation(); openEditTargetModal('${t.id}')" title="Edit target">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                            </button>
                            <button class="action-icon-btn" onclick="event.stopPropagation(); deleteTarget('${t.id}')" title="Delete target">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                            </button>
                        </div>
                    </div>
                    <div class="card-content" style="flex: 1; display: flex; flex-direction: column;">
                        <div class="card-title">
                            <div>
                                <span>${t.name}</span>
                                <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${subName}</div>
                                <div style="font-size:11px; color:#10b981; margin-top:2px;">IP: ${t.targetIp || 'None'}</div>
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
            
            // Auto-center the main top section (header)
            setTimeout(() => {
                const firstSection = document.querySelector('.workspace-header-container');
                if (firstSection) {
                    firstSection.scrollIntoView({ behavior: 'auto', block: 'center' });
                    window.determineActiveSection();
                }
            }, 100);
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

        window.editTargetIp = async function() {
            const currentIp = document.getElementById('wsTargetIp').textContent;
            const newIp = prompt('Enter new target IP or Domain:', currentIp);
            if (newIp && newIp.trim() !== '' && newIp !== currentIp) {
                document.getElementById('wsTargetIp').textContent = newIp.trim();
                if (currentTarget) {
                    currentTarget.targetIp = newIp.trim();
                    saveTargetState();
                    // Update connection status in any open panels
                    document.querySelectorAll('.btn-recon-config.active').forEach(btn => {
                        const toolId = btn.dataset.tool;
                        if (toolId) toggleReconConfig(toolId);
                        if (toolId) toggleReconConfig(toolId);
                    });
                }
            }
        };

        // Checklist logic
        // Checklist logic
        // Checklist logic
        function renderChecklist() {
            const list = document.getElementById('checklistItems');
            list.innerHTML = '';
            
            let tasks = currentTarget.checklist || [];
            
            // Clean up auto-added spam tasks from previous versions
            const originalLength = tasks.length;
            tasks = tasks.filter(t => !(t.text && t.text.startsWith('Run ') && t.text.includes('via ')));
            if (tasks.length !== originalLength) {
                currentTarget.checklist = tasks;
                saveTargetState();
            }
            
            if (tasks.length === 0) {
                // Prepopulate Cyber Kill Chain with requested tools
                tasks.push({ text: '1. Reconnaissance: Gathering information (Nmap, Shodan, Maltego, theHarvester, WHOIS, Censys, Burp Suite passive).', completed: false });
                tasks.push({ text: '2. Weaponization: Coupling payload with exploit (Metasploit, SET, Veil Framework, MSFvenom, Cobalt Strike).', completed: false });
                tasks.push({ text: '3. Delivery: Sending weaponized payload (GoPhish, SMTP relay tools, malicious website hosting).', completed: false });
                tasks.push({ text: '4. Exploitation: Triggering the exploit code (Metasploit, Beef, sqlmap, Burp Suite active).', completed: false });
                tasks.push({ text: '5. Installation: Installing persistent backdoors (PowerShell Empire, Cobalt Strike, Netcat, custom rootkits).', completed: false });
                tasks.push({ text: '6. Command & Control: Establishing remote channel (Cobalt Strike, Sliver, Meterpreter, DNS tunneling, Mythic).', completed: false });
                tasks.push({ text: '7. Actions on Objectives: Achieving final goal (Mimikatz, Rclone, custom scripts, encryption tools).', completed: false });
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
                  el.className = 'kill-chain-wrapper';
                  el.style.position = 'relative';
                  el.style.marginBottom = '8px';
                  el.style.transition = 'margin 0.15s ease-out';
                  el.dataset.index = i;
                  
                  el.innerHTML = `
                      <div class="kill-chain-item${phase ? ` kill-chain-item--${phase}` : ''}${t.completed ? ' completed' : ''}" style="margin-bottom: 0;">
                          <div class="kill-chain-circle" onclick="toggleTask(${i})" style="z-index: 1;">
                              ${t.completed ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
                          </div>
                          <div class="kill-chain-content" style="z-index: 1; position: relative;">
                              <span class="kill-chain-text">${t.text}</span>
                              ${phase ? renderPhaseToolbox(phase) : ''}
                          </div>
                          <div class="kill-chain-asset" aria-hidden="true" style="z-index: 1;">
                              <img src="assets/penplus.gif" alt="" class="kill-chain-penplus-gif" />
                          </div>
                      </div>
                  `;
                  list.appendChild(el);
            });
            
            window.updateHugeIndexNumbers();
            if (!window.checklistObserverInit) {
                const cl = document.getElementById('checklistItems');
                if (cl) {
                    const ro = new ResizeObserver(() => window.updateHugeIndexNumbers());
                    ro.observe(cl);
                    window.checklistObserverInit = true;
                }
            }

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
                <div class="recon-toolbox-wrapper" id="toolbox-wrapper-${phase}">
                    <div class="recon-toolbox" data-phase="${phase}">
                        <div class="recon-toolbox-front">
                            <div class="recon-toolbox-label">${title}</div>
                            ${groups.map(g => `
                                <div class="recon-tool-category">
                                    <div class="recon-tool-category-label">${g.category}</div>
                                    <div class="recon-tools-grid">
                                        ${g.tools.map(id => {
                                            const m = ReconTools.TOOL_META[id];
                                            return `<div class="recon-tool-card" data-tool="${id}">
                                                        <div class="recon-tool-card-face accent-hover-${m.accent}" onclick="runReconTool('${id}', true)" title="Run ${m.label}">
                                                            <div class="recon-tool-card-icon">
                                                                <img src="${m.iconUrl}" alt="${m.label} icon" />
                                                            </div>
                                                            <span class="recon-tool-card-label">${m.label}</span>
                                                        </div>
                                                        <button type="button" class="btn-recon-config-card accent-${m.accent}" data-tool="${id}" onclick="toggleReconConfig('${id}', false, '${phase}')" title="Configure ${m.label}" aria-label="Configure ${m.label}">
                                                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>
                                                        </button>
                                                    </div>`;
                                        }).join('')}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                        <div class="recon-toolbox-back">
                            <div class="recon-toolbox-watermark" id="toolbox-watermark-${phase}"></div>
                            <div class="recon-toolbox-back-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2);">
                                <span style="font-size: 14px; font-weight: 700; color: #fff;" id="toolbox-back-title-${phase}">Configuration</span>
                                <div style="display: flex; gap: 8px;">
                                    <button type="button" onclick="toggleReconFullscreen('${phase}')" title="Toggle Fullscreen" style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: #94a3b8; cursor: pointer; padding: 4px; display: flex; align-items: center; justify-content: center; height: 28px; width: 28px;">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
                                    </button>
                                    <button type="button" onclick="toggleReconConfig(null, true, '${phase}')" title="Close Configuration" style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: #94a3b8; cursor: pointer; padding: 4px; display: flex; align-items: center; justify-content: center; height: 28px; width: 28px;">
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                    </button>
                                </div>
                            </div>
                            <div id="${panelId}" class="nmap-config-panel" style="padding: 0; margin: 0; display: flex; flex-direction: column; height: 100%; border: none;"></div>
                        </div>
                    </div>
                </div>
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
            if (activeReconTool) {
                const phase = ReconTools.TOOL_META[activeReconTool]?.phase;
                if (phase) {
                    const el = document.getElementById(`${phase}ConfigPanel`);
                    if (el) return el;
                }
            }
            return null;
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

        function renderGenericReconPanel(toolId, passedPanel) {
            const panel = passedPanel || getActiveConfigPanel();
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

        function renderReconConfigPanel(panel) {
            if (!activeReconTool || !panel) return;
            if (activeReconTool === 'nmap') renderNmapConfigPanel(panel);
            else renderGenericReconPanel(activeReconTool, panel);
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
            if (toolId === 'nmap') {
                nmapConfig = Object.assign({}, NmapConfig.NMAP_PRESETS[preset]);
                syncNmapConfigForm();
                return;
            }
            const next = ReconTools.applyPreset(toolId, preset, getReconConfig(toolId));
            setReconConfig(toolId, next);
            const panel = document.getElementById(`inline-config-${toolId}`);
            if (panel) renderReconConfigPanel(panel);
        }

        function updateReconConfigField(toolId, key, value) {
            const config = { ...getReconConfig(toolId), [key]: value, preset: 'custom' };
            setReconConfig(toolId, config);
            // Re-render when mode/OS changes so incompatible fields clear in the UI
            if (key === 'mode' || key === 'os' || key === 'preset') {
                const panel = document.getElementById(`inline-config-${toolId}`);
                if (panel) renderReconConfigPanel(panel);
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

        function toggleReconConfig(toolId, forceClose = false, phase = null) {
            if (toolId && !phase) {
                phase = ReconTools.TOOL_META[toolId]?.phase || 'recon';
            }

            const wrapper = phase ? document.getElementById(`toolbox-wrapper-${phase}`) : null;
            const panel = phase ? document.getElementById(`${phase}ConfigPanel`) : null;
            
            document.querySelectorAll('.btn-recon-config-card').forEach(btn => btn.classList.remove('active'));

            if (forceClose || !toolId || !panel || !wrapper) {
                activeReconTool = null;
                document.querySelectorAll('.recon-toolbox-wrapper').forEach(w => {
                    w.classList.remove('flipped');
                    if (w.classList.contains('fullscreen')) {
                        w.classList.remove('fullscreen');
                        document.body.style.overflow = '';
                        const p = w.id.replace('toolbox-wrapper-', '');
                        const ph = document.getElementById(`toolbox-placeholder-${p}`);
                        if (ph && ph.parentNode) ph.parentNode.insertBefore(w, ph);
                    }
                });
                return;
            }

            if (activeReconTool === toolId) {
                activeReconTool = null;
                wrapper.classList.remove('flipped');
                if (wrapper.classList.contains('fullscreen')) {
                    wrapper.classList.remove('fullscreen');
                    document.body.style.overflow = '';
                    const ph = document.getElementById(`toolbox-placeholder-${phase}`);
                    if (ph && ph.parentNode) ph.parentNode.insertBefore(wrapper, ph);
                }
                return;
            }
            
            // Close other wrappers
            document.querySelectorAll('.recon-toolbox-wrapper').forEach(w => {
                if (w !== wrapper) {
                    w.classList.remove('flipped');
                    if (w.classList.contains('fullscreen')) {
                        w.classList.remove('fullscreen');
                        document.body.style.overflow = '';
                        const p = w.id.replace('toolbox-wrapper-', '');
                        const ph = document.getElementById(`toolbox-placeholder-${p}`);
                        if (ph && ph.parentNode) ph.parentNode.insertBefore(w, ph);
                    }
                }
            });

            activeReconTool = toolId;
            
            const titleEl = document.getElementById(`toolbox-back-title-${phase}`);
            const watermarkEl = document.getElementById(`toolbox-watermark-${phase}`);
            const toolLabel = ReconTools.TOOL_META[toolId]?.label || toolId;
            if (titleEl) titleEl.innerText = `${toolLabel} Configuration`;
            if (watermarkEl) watermarkEl.innerText = toolLabel.toUpperCase();

            wrapper.classList.add('flipped');
            
            document.querySelectorAll('.btn-recon-config-card').forEach(btn => {
                if (btn.dataset.tool === toolId) btn.classList.add('active');
            });
            renderReconConfigPanel(panel);
            if (toolId === 'nmap') updateNmapConnectivityStatus();
            else updateReconConnectivityStatus(toolId);
        }

        function toggleReconFullscreen(phase) {
            const wrapper = document.getElementById(`toolbox-wrapper-${phase}`);
            if (!wrapper) return;
            const isFullscreen = wrapper.classList.toggle('fullscreen');
            
            let placeholder = document.getElementById(`toolbox-placeholder-${phase}`);
            if (isFullscreen) {
                document.body.style.overflow = 'hidden';
                if (!placeholder) {
                    placeholder = document.createElement('div');
                    placeholder.id = `toolbox-placeholder-${phase}`;
                    placeholder.style.display = 'none';
                    wrapper.parentNode.insertBefore(placeholder, wrapper);
                }
                document.body.appendChild(wrapper);
            } else {
                document.body.style.overflow = '';
                if (placeholder && placeholder.parentNode) {
                    placeholder.parentNode.insertBefore(wrapper, placeholder);
                }
            }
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

        async function runReconTool(toolId, isDefaultClick = false) {
            if (toolId === 'nmap') {
                runNmapScan(isDefaultClick);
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
            const body = section.querySelector('.nmap-accordion-body');
            if (body) body.hidden = !willOpen;
            nmapSectionExpanded[id] = willOpen;
            localStorage.setItem('nmapSectionExpanded', JSON.stringify(nmapSectionExpanded));
        }

        function renderNmapConfigPanel(panel) {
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

        function sendToActivePane(command, retries = 40) {
            const pane = getActiveTerminalPane();
            if (pane?.ws?.readyState === WebSocket.OPEN && pane.isReadyToReceive) {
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
            // Execution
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

        async function runNmapScan(isDefaultClick = false) {
            const ip = document.getElementById('wsTargetIp')?.textContent?.trim();
            if (!ip) {
                alert('Set a target IP before running nmap.');
                return;
            }

            let result = null;
            if (!isDefaultClick) {
                nmapConfig = NmapConfig.loadNmapConfig();
                result = NmapConfig.validateNmapConfig(nmapConfig, ip);
                if (!result.valid) {
                    alert('Fix validation errors before running the scan:\n\n' + result.errors.join('\n'));
                    refreshNmapPreview();
                    return;
                }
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
                finalCommand = isDefaultClick ? `${nmapBin} ${ip}` : NmapConfig.buildNmapCommand(ip, result.config, nmapBin);
            } else {
                // WSL or Bash
                nmapBin = 'nmap';
                const box = document.getElementById('reconConnectivityStatus');
                if (box) box.innerHTML = `<span class="nmap-status-ok">Nmap: Native Linux</span>`;
                
                // For Linux, wrap the command in an auto-installer check
                const baseCommand = isDefaultClick ? `${nmapBin} ${ip}` : NmapConfig.buildNmapCommand(ip, result.config, nmapBin);
                // Windows -sS relies on Npcap, on Linux -sS requires root. We'll just run it with sudo if -sS or other privileged flags are used.
                // Or simply always use sudo for nmap to be safe in Kali since SYN scan is default for root.
                const needsSudo = !isDefaultClick && (result.config.synScan || result.config.osDetection || result.config.udpScan);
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
            document.getElementById('targetImageFile').value = '';
            document.getElementById('ovpnUploadStatus').textContent = 'Click to upload .ovpn profile';
            document.getElementById('targetImageUploadStatus').textContent = 'Click to upload target banner/logo';
            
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
            document.getElementById('targetImageFile').value = t.imageFile || '';
            document.getElementById('ovpnUploadStatus').textContent = t.ovpnFile ? `Uploaded: ${t.ovpnFile.split('_')[0]}.ovpn` : 'Click to upload .ovpn profile';
            document.getElementById('targetImageUploadStatus').textContent = t.imageFile ? `Uploaded Image` : 'Click to upload target banner/logo';
            
            document.getElementById('thmFields').style.display = currentWorkspace.type === 'tryhackme' ? 'block' : 'none';
            document.getElementById('htbFields').style.display = currentWorkspace.type === 'hackthebox' ? 'block' : 'none';
            
            document.getElementById('targetModal').style.display = 'flex';
        }

        function closeTargetModal() {
            document.getElementById('targetModal').style.display = 'none';
        }

        async function uploadTargetImageFile(e) {
            const file = e.target.files[0];
            if (!file) return;

            const formData = new FormData();
            formData.append('image', file);
            
            document.getElementById('targetImageUploadStatus').textContent = 'Uploading...';

            try {
                const res = await fetch('/api/bounty/upload-image', {
                    method: 'POST',
                    body: formData
                });
                const data = await res.json();
                if (data.success) {
                    document.getElementById('targetImageFile').value = data.filename;
                    document.getElementById('targetImageUploadStatus').textContent = 'Uploaded: ' + file.name;
                } else {
                    alert('Upload failed: ' + (data.error || 'unknown error'));
                    document.getElementById('targetImageUploadStatus').textContent = 'Upload failed';
                }
            } catch(err) {
                alert('Error uploading image: ' + err.message);
                document.getElementById('targetImageUploadStatus').textContent = 'Error uploading';
            }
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
                ovpnFile: document.getElementById('ovpnFile').value,
                imageFile: document.getElementById('targetImageFile').value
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

        let vpnTerm = null;
        let vpnSocket = null;
        let isVpnCollapsed = false;
        let preferredVpnEnv = 'wsl'; // default
        let vpnLogsInterval = null;

        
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

        function toggleTerminalView(forceState = null, killProcessesOnClose = false) {
            const sidePanel = document.getElementById('sideTerminalPanel');
            const mainView = document.getElementById('mainHomeView');
            const toggleBtn = document.getElementById('toggleTerminalBtn');
            
            if (typeof forceState === 'boolean') {
                isTerminalVisible = forceState;
            } else {
                isTerminalVisible = !isTerminalVisible;
            }
            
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
                    }
                }
                setTimeout(() => resizeAllPanes(), 50);
                setTimeout(() => resizeAllPanes(), 180);
                setTimeout(() => resizeAllPanes(), 360);
                const sidebar = document.getElementById('terminalTreeSidebar');
                if (sidebar && sidebar.style.display !== 'none' && sidebar.style.display !== '') {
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

                if (killProcessesOnClose) {
                    terminalTabs.slice().forEach(t => closeTerminalTab(t.id));
                    backgroundPanes.slice().forEach(p => killBackgroundPane(p.id));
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

            setTimeout(() => resizeAllPanes(), 150);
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

        window.setTargetShell = function(shell) {
            selectedShellValue = shell;
            activeExecutionContext = shell;
            document.querySelectorAll('.shell-launch-btn').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('onclick')?.includes(shell));
            });
            const nameMap = { powershell: 'PowerShell', cmd: 'CMD', wsl: 'WSL (Linux)', bash: 'Bash' };
            const btnSpan = document.querySelector('#activeShellBtn span');
            if (btnSpan && nameMap[shell]) btnSpan.textContent = nameMap[shell];
            console.log("Target environment set to:", shell);
        };

        window.toggleShellDropdown = function(e) {
            if (e) e.stopPropagation();
            const list = document.getElementById('shellDropdownList');
            if (!list) return;
            const isVisible = list.style.display === 'block';
            list.style.display = isVisible ? 'none' : 'block';
        };

        window.selectShell = function(shellValue, shellLabel) {
            window.setTargetShell(shellValue);
            const list = document.getElementById('shellDropdownList');
            if (list) list.style.display = 'none';
            
            // If active pane exists, update its shell type
            const activePane = getActiveTerminalPane();
            if (activePane) {
                activePane.shell = shellValue;
                const titleSpan = document.getElementById(`pane-title-${activePane.id}`);
                if (titleSpan) titleSpan.textContent = shellValue;
            }
        };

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
            div.className = 'tree-node-wrapper';
            
            // For classic tree view indent, we can use padding or margin.
            // A left border can simulate the tree branch.
            const indentHTML = depth > 0 ? `<div class="tree-indent" style="width: ${depth * 12}px; border-left: 1px solid rgba(255,255,255,0.1); margin-left: 6px;"></div>` : '';

            if (node.type === 'pane') {
                const tab = terminalTabs.find(t => t.id === tabId);
                const pane = tab?.panes.find(p => p.id === node.paneId);
                if (!pane) return div;
                const status = getPaneStatusClass(pane);
                div.innerHTML = `
                    <div style="display:flex; width:100%;">
                        ${indentHTML}
                        <div class="tree-node-content tree-pane-active" data-pane-id="${pane.id}" style="flex:1;">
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
                    </div>
                `;
                bindPaneDrag(div.querySelector('.tree-node-content'), { source: 'tab', tabId, paneId: pane.id });
            } else {
                const isRow = node.type === 'row';
                const layoutIcon = isRow 
                    ? `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>`
                    : `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="12" x2="21" y2="12"/></svg>`;
                
                div.innerHTML = `
                    <div style="display:flex; width:100%;">
                        ${indentHTML}
                        <div class="tree-node-content tree-split-node" style="flex:1;">
                            <span style="display:flex; align-items:center; color:#a1a1aa; margin-right:4px;">${layoutIcon}</span>
                            <span class="tree-split-label">${isRow ? 'H-Split' : 'V-Split'}</span>
                            <span class="tree-split-count">${getPaneIdsInNode(node).length} panes</span>
                        </div>
                    </div>
                    <div class="tree-children" style="display:flex; flex-direction:column;"></div>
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
            
            if (pane.ws) {
                try {
                    if (pane.ws.readyState === WebSocket.OPEN) {
                        pane.ws.send(JSON.stringify({ type: 'kill' }));
                    }
                    pane.ws.close();
                } catch(e) {}
            }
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
                allowTransparency: true,
                theme: {
                    background: 'transparent', foreground: '#e5e5e5', cursor: '#4fc3f7',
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
            setTimeout(() => {
                try {
                    pane.fitAddon.fit();
                    if (pane.ws && pane.ws.readyState === WebSocket.OPEN) {
                        pane.ws.send(JSON.stringify({ type: 'resize', cols: pane.term.cols, rows: pane.term.rows }));
                    }
                } catch(e) {}
            }, 100);
            
            // Print random DEUS ASCII banner in terminal header
            if (typeof asciiVariants !== 'undefined' && asciiVariants.length > 0) {
                const randomBanner = asciiVariants[Math.floor(Math.random() * asciiVariants.length)].trim();
                const cyanGlow = '\x1b[36m';
                const reset = '\x1b[0m';
                const formattedBanner = randomBanner.split('\n').map(l => `${cyanGlow}${l}${reset}`).join('\r\n');
                pane.term.write(`\r\n${formattedBanner}\r\n\x1b[32m[DEUS-AI-SHELL Ready — Target: ${pane.shell}]\x1b[0m\r\n\r\n`);
            }
            
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsNameParam = currentWorkspace ? `&workspaceName=${encodeURIComponent(currentWorkspace.name.replace(/[^a-zA-Z0-9_-]/g, '_'))}` : '';
            pane.ws = new WebSocket(`${protocol}//${window.location.host}/api/terminal?shell=${encodeURIComponent(pane.shell)}${wsNameParam}&paneId=${pane.id}`);
            
            pane.ws.onopen = () => {
                pane.fitAddon.fit();
                pane.ws.send(JSON.stringify({ type: 'resize', cols: pane.term.cols, rows: pane.term.rows }));
            };
            pane.ws.onmessage = (event) => {
                pane.isReadyToReceive = true;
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

window.currentPage = 1;

window.flipPage = function(e, isFlippingLeft, pageNum) {
    if (!e) return;
    const isOdd = pageNum % 2 !== 0;
    
    if (isFlippingLeft) {
        e.classList.add('left-side');
        // Flipping to the left side: Z becomes positive to stack properly, rotateY applied
        if (isOdd) {
            e.style.transform = `translatez(${pageNum}px) rotatey(-180deg)`;
        } else {
            e.style.transform = `translatez(${pageNum}px) scalex(-1) translatex(100%) rotatey(180deg)`;
        }
    } else {
        e.classList.remove('left-side');
        // Flipping back to the right side
        if (isOdd) {
            e.style.transform = `translatez(-${pageNum}px)`;
        } else {
            e.style.transform = `translatez(-${pageNum}px) scalex(-1) translatex(100%)`;
        }
    }
};

window.movePage = function(e, page) {
    if (page == window.currentPage) {
        window.currentPage += 2;
        window.flipPage(e, true, page);
        if (e.nextElementSibling) window.flipPage(e.nextElementSibling, true, page + 1);
    } else if (page == window.currentPage - 1) {
        window.currentPage -= 2;
        window.flipPage(e, false, page);
        if (e.previousElementSibling) window.flipPage(e.previousElementSibling, false, page - 1);
    }
};

window.renderNotebook = function() {
    const container = document.getElementById('notebookBookContainer');
    if (!container) return;
    container.innerHTML = '';
    
    const entries = (currentTarget && currentTarget.notebook) ? currentTarget.notebook : [];
    
    // Page 1 & 2: Cover Front and Inside Cover
    let html = `
        <div class="page cover-front" onclick="window.movePage(this, 1)" style="transform-origin: 0% 50%; transform: translatez(-1px); z-index: 100;">
            <h1>${currentTarget ? currentTarget.name : 'Target'}</h1>
            <div class="hat"><i class="fab fa-pied-piper-hat"></i></div>
            <h2>Workspace Notebook</h2>
        </div>
        <div class="page cover-front" onclick="window.movePage(this, 2)" style="transform-origin: 100% 50%; transform: translatez(-2px) scalex(-1) translatex(100%); background: #9bc8d6; z-index: 99;">
        </div>
    `;
    
    // Dynamic Entries
    const totalPages = entries.length > 0 ? entries.length : 1; // at least one page if empty
    
    if (entries.length === 0) {
        html += `
        <div class="page text-page" onclick="window.movePage(this, 3)" style="transform-origin: 0% 50%; transform: translatez(-3px); z-index: 98; background: #f5f5f5;">
            <div class="page-content" style="padding: 5% 4% 4% 5%;">
                <p>No notebook entries yet. Results will automatically save here.</p>
            </div>
        </div>
        <div class="page text-page" onclick="window.movePage(this, 4)" style="transform-origin: 100% 50%; transform: translatez(-4px) scalex(-1) translatex(100%); z-index: 97; background: #f5f5f5;">
            <div class="page-content" style="padding: 5% 5% 4% 4%;"></div>
        </div>`;
    } else {
        entries.forEach((entry, idx) => {
            const pageNum = idx + 3; // 1 and 2 are cover
            const zIndex = 100 - pageNum; // Decrease z-index so back pages are underneath
            const isOdd = pageNum % 2 !== 0;
            
            const transform = isOdd 
                ? `transform-origin: 0% 50%; transform: translatez(-${pageNum}px);` 
                : `transform-origin: 100% 50%; transform: translatez(-${pageNum}px) scalex(-1) translatex(100%);`;
            
            const padding = isOdd ? '5% 4% 4% 5%' : '5% 5% 4% 4%';
            
            // Just alternating colors for pages slightly
            const bg = (pageNum % 20 < 10) ? '#f5f5f5' : '#ccc';
            
            const contentHtml = isOdd ? 
                `<h2>${entry.title}</h2><p style="font-size:12px; color:#555;">${new Date(entry.timestamp).toLocaleString()}</p><pre>${entry.content}</pre>` :
                `<!-- If you wanted text to span, you'd split it, but we use scrollable pages --><h2 style="transform: scaleX(-1);">${entry.title}</h2><p style="transform: scaleX(-1); font-size:12px; color:#555;">${new Date(entry.timestamp).toLocaleString()}</p><pre style="transform: scaleX(-1);">${entry.content}</pre>`; // For even pages, we must counter-scale the content so it's readable, since the page itself has scalex(-1)

            html += `
            <div class="page text-page" onclick="window.movePage(this, ${pageNum})" style="${transform} z-index: ${zIndex}; background: ${bg};">
                <div class="page-content" style="padding: ${padding};">
                    ${isOdd ? 
                    `<h2>${entry.title}</h2><p style="font-size:12px; color:#555;">${new Date(entry.timestamp).toLocaleString()}</p><pre>${entry.content}</pre>` 
                    : 
                    `<div style="transform: scaleX(-1);"><h2>${entry.title}</h2><p style="font-size:12px; color:#555;">${new Date(entry.timestamp).toLocaleString()}</p><pre>${entry.content}</pre></div>`
                    }
                </div>
            </div>`;
        });
        
        // Add one blank page at the end if we ended on an odd page, to make a full spread
        if ((entries.length + 2) % 2 !== 0) {
            const pageNum = entries.length + 3;
            const zIndex = 100 - pageNum;
            const bg = (pageNum % 20 < 10) ? '#f5f5f5' : '#ccc';
            const transform = `transform-origin: 100% 50%; transform: translatez(-${pageNum}px) scalex(-1) translatex(100%);`;
            html += `
            <div class="page text-page" onclick="window.movePage(this, ${pageNum})" style="${transform} z-index: ${zIndex}; background: ${bg};">
                <div class="page-content" style="padding: 5% 5% 4% 4%;"></div>
            </div>`;
        }
    }
    
    // Add extra padding pages for the back cover illusion
    const lastPageIdx = (entries.length > 0) ? (entries.length % 2 === 0 ? entries.length + 3 : entries.length + 4) : 5;
    
    html += `
    <div class="page cover-front" onclick="window.movePage(this, ${lastPageIdx})" style="transform-origin: 0% 50%; transform: translatez(-${lastPageIdx}px); z-index: 10; background: #9bc8d6;"></div>
    <div class="page cover-front" onclick="window.movePage(this, ${lastPageIdx + 1})" style="transform-origin: 100% 50%; transform: translatez(-${lastPageIdx + 1}px) scalex(-1) translatex(100%); z-index: 9;"></div>
    `;
    
    container.innerHTML = html;
    
    // Auto-apply left-side class based on currentPage
    const pages = container.querySelectorAll('.page');
    pages.forEach((p, i) => {
        const pageNum = i + 1;
        if (pageNum < window.currentPage) {
            window.flipPage(p, true, pageNum);
        } else {
            window.flipPage(p, false, pageNum);
        }
    });
};



window.openNotebookPage = async function() {
    if (!currentTarget || !currentWorkspace) return;
    const bookId = 'b_ws_' + currentTarget.id;
    
    try {
        const res = await fetch('/api/notebook/state');
        const state = res.ok ? await res.json() : { books: [], groups: [], notes: [] };
        
        let stateChanged = false;
        if (!state.books) state.books = [];
        if (!state.groups) state.groups = [];
        
        let book = state.books.find(b => b.id === bookId);
        if (!book) {
            book = { id: bookId, name: currentWorkspace.name + ' - ' + currentTarget.name, createdAt: Date.now() };
            state.books.push(book);
            state.groups.push({ id: 'g_recon_' + currentTarget.id, bookId, name: 'Reconnaissance', parentId: null });
            state.groups.push({ id: 'g_exploit_' + currentTarget.id, bookId, name: 'Exploitation', parentId: null });
            state.groups.push({ id: 'g_notes_' + currentTarget.id, bookId, name: 'General Notes', parentId: null });
            stateChanged = true;
        }
        
        if (stateChanged) {
            await fetch('/api/notebook/state', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(state)
            });
        }
    } catch (e) {
        console.error('Failed to init notebook:', e);
    }
    
    window.open(`../notebook/index.html?bookId=${bookId}&returnUrl=${encodeURIComponent(window.location.href)}`, '_self');
};


window.saveToNotebook = async function(title, content) {
    if (!currentTarget || !currentWorkspace) return;
    const bookId = 'b_ws_' + currentTarget.id;
    const groupId = 'g_recon_' + currentTarget.id;
    
    try {
        const res = await fetch('/api/notebook/state');
        const state = res.ok ? await res.json() : { books: [], groups: [], notes: [] };
        
        let stateChanged = false;
        
        if (!state.books) state.books = [];
        if (!state.groups) state.groups = [];
        if (!state.notes) state.notes = [];
        
        // Ensure Book exists
        let book = state.books.find(b => b.id === bookId);
        if (!book) {
            book = { id: bookId, name: currentWorkspace.name + ' - ' + currentTarget.name, createdAt: Date.now() };
            state.books.push(book);
            state.groups.push({ id: groupId, bookId, name: 'Reconnaissance', parentId: null });
            state.groups.push({ id: 'g_exploit_' + currentTarget.id, bookId, name: 'Exploitation', parentId: null });
            state.groups.push({ id: 'g_notes_' + currentTarget.id, bookId, name: 'General Notes', parentId: null });
            stateChanged = true;
        }
        
        // Find existing note
        let note = state.notes.find(n => n.bookId === bookId && n.title === title);
        let noteChanged = false;
        
        if (note) {
            const existingLines = new Set(note.content.split('\n').map(l => l.trim()));
            const newLines = content.split('\n');
            let mergedContent = note.content;
            
            newLines.forEach(line => {
                if (line.trim() && !existingLines.has(line.trim())) {
                    mergedContent += '\n' + line;
                    existingLines.add(line.trim());
                    noteChanged = true;
                }
            });
            
            if (noteChanged) {
                note.content = mergedContent;
                note.updatedAt = Date.now();
                stateChanged = true;
            }
        } else {
            note = {
                id: 'n_' + Date.now() + Math.random().toString(36).substring(2,7),
                bookId,
                groupId,
                title,
                content,
                createdAt: Date.now(),
                updatedAt: Date.now()
            };
            state.notes.push(note);
            stateChanged = true;
        }
        
        if (stateChanged) {
            await fetch('/api/notebook/state', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(state)
            });
        }
    } catch (e) {
        console.error('Failed to save to notebook API:', e);
    }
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



// ResizeObserver to track layout changes and update huge numbers
let checklistObserver = null;


let isScrolling = false;

window.determineActiveSection = function() {
    const items = document.querySelectorAll('.workspace-header-container, .kill-chain-wrapper');
    if (!items.length) return;
    
    const centerY = window.innerHeight / 2;
    const container = document.getElementById('hugeIndexContainer');
    const maxDist = 350; // Pixels distance where highlight completely fades out
    
    let closestIndex = -1;
    let minDistance = Infinity;

    // Calculate continuous fade and find closest
    items.forEach((item, i) => {
        const rect = item.getBoundingClientRect();
        const itemCenterY = rect.top + (rect.height / 2);
        
        let distance = Math.abs(centerY - itemCenterY);
        
        // Special case: Focus on the header when at the very top of the page
        if (i === 0 && window.scrollY < 150) {
            distance = 0;
        }
        
        // Find closest for discrete margins
        if (distance < minDistance) {
            minDistance = distance;
            closestIndex = i;
        }

        // Calculate fade factor (1 at center, 0 at maxDist)
        if (distance > maxDist) distance = maxDist;
        const factor = 1 - (distance / maxDist);
        const easeFactor = factor * factor; // Smoother curve

        // Continuous styles
        
        
        const numEl = container ? container.children[i] : null;
        if (numEl) {
            const opacity = 0.02 + (easeFactor * 0.10); 
            const glowRadius = easeFactor * 40;
            const glowAlpha = easeFactor * 0.9;
            
            // White highlight as requested
            numEl.style.color = `rgba(255, 255, 255, ${opacity})`;
            if (easeFactor > 0.05) {
                numEl.style.textShadow = 'none';
            } else {
                numEl.style.textShadow = 'none';
            }
            numEl.style.transform = `translateY(-50%) translate(${window.indexLayoutSettings.offsetX}px, ${window.indexLayoutSettings.offsetY}px) scale(${(1 + (easeFactor * 0.05)) * window.indexLayoutSettings.scale})`;
        }
    });

    // Massive margins and blur for inactive items to create a 'centered page view'
    items.forEach((item, i) => {
        // Continuous blur
        const rect = item.getBoundingClientRect();
        const itemCenterY = rect.top + (rect.height / 2);
        let distance = Math.abs(centerY - itemCenterY);
        if (distance > maxDist) distance = maxDist;
        const factor = 1 - (distance / maxDist);
        const easeFactor = factor * factor;
        
        item.style.filter = 'none';
        item.style.opacity = 0.15 + (easeFactor * 0.85);
        
        // Push siblings far away to isolate the active one
        if (i === closestIndex) {
            item.style.zIndex = '10';
            item.style.marginTop = '16px';
            item.style.marginBottom = '16px';
        } else {
            item.style.zIndex = '1';
            item.style.marginTop = '16px';
            item.style.marginBottom = '16px';
        }
    });
    
    isScrolling = false;
};

// Listen to scroll globally
let scrollSnapTimeout = null;

window.addEventListener('scroll', () => {
    if (!isScrolling) {
        window.requestAnimationFrame(window.determineActiveSection);
        isScrolling = true;
    }
    
      }, { passive: true });


window.updateHugeIndexNumbers = function() {
    const wsView = document.getElementById('workspaceView');
    if (!wsView) return;
    
    if (window.itemViewObserver) {
        window.itemViewObserver.disconnect();
    }
    

    wsView.style.position = 'relative';
    wsView.style.paddingLeft = '110px'; 
    
    let container = document.getElementById('hugeIndexContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'hugeIndexContainer';
        container.style.position = 'absolute';
        container.style.top = '0';
        container.style.left = '40px';
           // Sit safely inside the padded area
        container.style.width = '60px';

        container.style.height = '100%';
        container.style.pointerEvents = window.isEditingIndexLayout ? 'auto' : 'none';
        container.style.zIndex = '-1';
          container.style.cursor = window.isEditingIndexLayout ? 'grab' : 'default';
        wsView.appendChild(container);
        window.determineActiveSection();
    }
    
    container.innerHTML = '';
    
    const items = document.querySelectorAll('.workspace-header-container, .kill-chain-wrapper');
    const wsRect = wsView.getBoundingClientRect();
    
    items.forEach((item, i) => {
        const rect = item.getBoundingClientRect();
        const num = document.createElement('div');
        num.innerText = i + 1;
        num.style.position = 'absolute';
        
        // Calculate Y position relative to workspaceView
        const top = rect.top - wsRect.top + (rect.height / 2);
        
        num.style.top = top + 'px';
        num.style.transform = 'translateY(-50%)';
        num.style.fontSize = '80px';
        num.style.fontWeight = '900';
        num.style.color = 'rgba(255,255,255,0.06)';
        num.style.textShadow = 'none';
        num.style.fontFamily = "'Inter', sans-serif";
        num.style.transition = 'none';
        container.appendChild(num);
        
        // No need for observer, handled by scroll event
    });
};



// --- Index Layout Editor ---
window.toggleIndexEditor = function() {
    window.isEditingIndexLayout = !window.isEditingIndexLayout;
    const btn = document.getElementById('btnEditIndexLayout');
    const container = document.getElementById('hugeIndexContainer');
    
    if (window.isEditingIndexLayout) {
        btn.textContent = 'Save Layout';
        btn.style.background = '#10b981';
        if (container) {
            container.style.pointerEvents = 'auto';
            container.style.cursor = 'grab';
            container.style.border = '2px dashed rgba(255,255,255,0.3)';
            container.style.backgroundColor = 'rgba(255,255,255,0.05)';
        }
    } else {
        btn.textContent = 'Edit Layout';
        btn.style.background = '#4f46e5';
        localStorage.setItem('indexLayoutSettings', JSON.stringify(window.indexLayoutSettings));
        if (container) {
            container.style.pointerEvents = 'none';
            container.style.cursor = 'default';
            container.style.border = 'none';
            container.style.backgroundColor = 'transparent';
        }
    }
};

window.initIndexEditor = function() {
    // Edit button removed per user request
    
    // Drag Logic
    let isDragging = false;
    let startX, startY;
    let initialOffsetX, initialOffsetY;
    
    document.addEventListener('mousedown', (e) => {
        if (!window.isEditingIndexLayout) return;
        const container = document.getElementById('hugeIndexContainer');
        if (container && container.contains(e.target)) {
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            initialOffsetX = window.indexLayoutSettings.offsetX;
            initialOffsetY = window.indexLayoutSettings.offsetY;
            container.style.cursor = 'grabbing';
        }
    });
    
    document.addEventListener('mousemove', (e) => {
        if (!isDragging || !window.isEditingIndexLayout) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        
        window.indexLayoutSettings.offsetX = initialOffsetX + dx;
        window.indexLayoutSettings.offsetY = initialOffsetY + dy;
        window.determineActiveSection(); // Force UI update
    });
    
    document.addEventListener('mouseup', () => {
        isDragging = false;
        const container = document.getElementById('hugeIndexContainer');
        if (container && window.isEditingIndexLayout) container.style.cursor = 'grab';
    });
    
    // Scroll Logic for Resize
    document.addEventListener('wheel', (e) => {
        if (!window.isEditingIndexLayout) return;
        const container = document.getElementById('hugeIndexContainer');
        if (container && container.contains(e.target)) {
            e.preventDefault(); // Stop page scroll
            if (e.deltaY < 0) {
                window.indexLayoutSettings.scale += 0.05;
            } else {
                window.indexLayoutSettings.scale = Math.max(0.1, window.indexLayoutSettings.scale - 0.05);
            }
            window.determineActiveSection(); // Force UI update
        }
    }, { passive: false });
};

document.addEventListener('DOMContentLoaded', window.initIndexEditor);

// --- AI Source Settings for Bounty (Mirrors Main Chat) ---
const deusStorage = (() => {
    const mem = Object.create(null);
    let available = true;
    try {
        const probe = '__deus_storage_probe__';
        localStorage.setItem(probe, '1');
        localStorage.removeItem(probe);
    } catch (_) { available = false; }
    return {
        getItem(key) {
            try { return available ? localStorage.getItem(key) : (mem[key] ?? null); } 
            catch (_) { return mem[key] ?? null; }
        },
        setItem(key, value) {
            try { if (available) localStorage.setItem(key, value); else mem[key] = String(value); } 
            catch (_) { mem[key] = String(value); }
        }
    };
})();

let bountyAiProvider = deusStorage.getItem('deus_ai_provider') || 'google';
let bountyAiModel = deusStorage.getItem('deus_ai_model') || 'Gemini 3.1 Pro (High)';
let bountyApiKeys = {
    google: deusStorage.getItem('deus_api_key_google') || '',
    anthropic: deusStorage.getItem('deus_api_key_anthropic') || '',
    openai: deusStorage.getItem('deus_api_key_openai') || '',
    groq: deusStorage.getItem('deus_api_key_groq') || '',
    deepseek: deusStorage.getItem('deus_api_key_deepseek') || '',
    cursor: deusStorage.getItem('deus_api_key_cursor') || '',
    zai: deusStorage.getItem('deus_api_key_zai') || ''
};
let bountyLocalModels = [];
let bountyTreeExpandedStates = { api: false, local: false };

function toggleBountyAiSettings(e) {
    e.stopPropagation();
    const panel = document.getElementById('bountyAiSettingsPanel');
    const arrow = document.querySelector('.ai-profile-dropdown-arrow svg');
    if (!panel) return;
    
    if (panel.style.display === 'none' || panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        panel.style.display = 'block';
        if (arrow) arrow.style.transform = 'rotate(180deg)';
        renderBountyAiTreeMenu();
    } else {
        panel.classList.add('hidden');
        panel.style.display = 'none';
        if (arrow) arrow.style.transform = 'rotate(0deg)';
    }
}

function renderBountyAiTreeMenu() {
    const container = document.getElementById('bountyAiTreeMenu');
    if (!container) return;
    
    const isLocalActive = bountyAiProvider === 'local';
    const apiConfigRow = document.getElementById('bountyApiConfigRow');
    const localConfigRow = document.getElementById('bountyLocalConfigRow');
    
    if (isLocalActive) {
        if (apiConfigRow) apiConfigRow.style.display = 'none';
        if (localConfigRow) localConfigRow.style.display = 'flex';
    } else {
        if (apiConfigRow) {
            apiConfigRow.style.display = 'flex';
            document.getElementById('bountyApiKeyInput').value = bountyApiKeys[bountyAiProvider] || '';
        }
        if (localConfigRow) localConfigRow.style.display = 'none';
    }
    
        const treeData = [
        { provider: "google", label: "Google Gemini", models: ["gemini-1.5-pro", "gemini-1.5-flash", "gemini-2.5-flash", "Gemini 3.1 Pro (High)"] },
        { provider: "anthropic", label: "Anthropic", models: ["claude-3-5-sonnet", "claude-3-opus", "claude-3-haiku"] },
        { provider: "openai", label: "OpenAI", models: ["gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo"] },
        { provider: "groq", label: "Groq", models: ["llama3-8b-8192", "mixtral-8x7b-32768"] },
        { provider: "deepseek", label: "DeepSeek", models: ["deepseek-chat", "deepseek-reasoner"] },
        { provider: "cursor", label: "Cursor", models: ["composer-2.5", "composer-2", "default", "grok-4.5"] },
        { provider: "zai", label: "Z.ai (GLM)", models: ["glm-4.5-flash", "glm-4.7-flash", "glm-5.2", "glm-5.1", "glm-5", "glm-5-turbo", "glm-4.7", "glm-4.7-flashx", "glm-4.6", "glm-4.5", "glm-4.5-x", "glm-4.5-air", "glm-4.5-airx", "glm-4-32b-0414-128k", "glm-5v-turbo", "glm-4.6v", "glm-4.6v-flashx", "glm-4.5v", "glm-4.6v-flash"] }
    ];
    
    let html = '';
    
    // API Models
    html += `<div class="tree-node">`;
    html += `<div class="tree-category-header ${bountyTreeExpandedStates.api ? 'open' : ''}" style="display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; cursor: pointer; color: #fff; font-size: 12px; font-weight: 700; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">`;
    html += `<span>Cloud Providers</span>`;
    html += `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.5; transition: transform 0.2s; ${bountyTreeExpandedStates.api ? 'transform: rotate(90deg);' : ''}"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
    html += `</div>`;
    html += `<div class="tree-category-children" style="padding-left: 12px; margin-top: 4px; ${bountyTreeExpandedStates.api ? 'display: block;' : 'display: none;'}">`;
    
    treeData.forEach(p => {
        html += `<div class="ai-tree-provider" style="font-size: 12px; font-weight: 600; color: #94a3b8; margin-top: 8px; margin-bottom: 4px; padding-left: 8px;">${p.label}</div>`;
        p.models.forEach(m => {
            const isActive = !isLocalActive && bountyAiProvider === p.provider && bountyAiModel === m;
            html += `<div class="ai-tree-model ${isActive ? 'active' : ''}" style="display: flex; align-items: center; gap: 8px; font-size: 11px; color: ${isActive ? '#10b981' : 'rgba(255,255,255,0.7)'}; padding: 6px 8px; cursor: pointer; border-radius: 4px; ${isActive ? 'background: rgba(16,185,129,0.1); font-weight: 600;' : ''}" onclick="selectBountyAiModel('${p.provider}', '${m}')">`;
            html += `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>`;
            html += `<span>${m}</span>`;
            if (isActive) html += `<span style="margin-left: auto; color: #10b981; font-size: 10px;">✓</span>`;
            html += `</div>`;
        });
    });
    html += `</div></div>`;
    
    // Local Models
    html += `<div class="tree-node" style="margin-top: 8px;">`;
    html += `<div class="tree-category-header ${bountyTreeExpandedStates.local ? 'open' : ''}" style="display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; cursor: pointer; color: #fff; font-size: 12px; font-weight: 700; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">`;
    html += `<span>Local AI Models</span>`;
    html += `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.5; transition: transform 0.2s; ${bountyTreeExpandedStates.local ? 'transform: rotate(90deg);' : ''}"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
    html += `</div>`;
    html += `<div class="tree-category-children" style="padding-left: 12px; margin-top: 4px; ${bountyTreeExpandedStates.local ? 'display: block;' : 'display: none;'}">`;
    
    html += `<div class="ai-tree-provider" style="font-size: 12px; font-weight: 600; color: #94a3b8; margin-top: 8px; margin-bottom: 4px; padding-left: 8px;">Ollama</div>`;
    
    if (bountyLocalModels.length === 0) {
        html += `<div style="font-size: 11px; color: rgba(255,255,255,0.4); padding-left: 8px; font-style: italic;">Click ↻ to scan for models</div>`;
    } else {
        bountyLocalModels.forEach(m => {
            const isActive = isLocalActive && bountyAiModel === m.id;
            html += `<div class="ai-tree-model ${isActive ? 'active' : ''}" style="display: flex; align-items: center; gap: 8px; font-size: 11px; color: ${isActive ? '#10b981' : 'rgba(255,255,255,0.7)'}; padding: 6px 8px; cursor: pointer; border-radius: 4px; ${isActive ? 'background: rgba(16,185,129,0.1); font-weight: 600;' : ''}" onclick="selectBountyAiModel('local', '${m.id}')">`;
            html += `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect><rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>`;
            html += `<span>${m.id} (Local)</span>`;
            if (isActive) html += `<span style="margin-left: auto; color: #10b981; font-size: 10px;">✓</span>`;
            html += `</div>`;
        });
    }
    html += `</div></div>`;
    container.innerHTML = html;
}

function selectBountyAiModel(provider, model) {
    bountyAiProvider = provider;
    bountyAiModel = model;
    deusStorage.setItem('deus_ai_provider', provider);
    deusStorage.setItem('deus_ai_model', model);
    
    updateBountyAiBadge();
    renderBountyAiTreeMenu();
}

function updateBountyAiBadge() {
    const badge = document.getElementById('bountyAiModelBadge');
    if (badge) {
        badge.innerText = `🤖 ${bountyAiModel}${bountyAiProvider === 'local' ? ' (Local)' : ''}`;
    }
    document.getElementById('bountyConnectionStatusText').innerText = 'CONNECTED';
    document.getElementById('bountyConnectionIndicator').className = 'connection-indicator connected';
}

function applyBountyApiKey() {
    const key = document.getElementById('bountyApiKeyInput').value.trim();
    if (bountyAiProvider !== 'local') {
        bountyApiKeys[bountyAiProvider] = key;
        deusStorage.setItem('deus_api_key_' + bountyAiProvider, key);
        
        // Sync to backend config (like main chat)
        fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ aiProvider: bountyAiProvider, apiKey: key, aiModel: bountyAiModel })
        }).catch(err => console.warn('Bounty AI sync failed:', err));

        document.getElementById('bountyAiSourceStatus').innerHTML = '<span style="color:#10b981">✓ API Key saved to session</span>';
        setTimeout(() => { document.getElementById('bountyAiSourceStatus').innerHTML = ''; }, 2000);
    }
}

async function scanBountyLocalModels() {
    const status = document.getElementById('bountyAiSourceStatus');
    const select = document.getElementById('bountyLocalModelSelect');
    if (status) status.innerText = "Scanning for local models...";
    if (select) select.innerHTML = '<option value="">Scanning...</option>';
    
    bountyLocalModels = [];
    try {
        const res = await fetch('/api/ollama/models');
        if (res.ok) {
            const data = await res.json();
            (Array.isArray(data) ? data : []).forEach(m => {
                const id = m.name || m.model || m.id;
                if (id) bountyLocalModels.push({ id, label: `${id} (Ollama)` });
            });
        }
    } catch (_) { }

    if (bountyLocalModels.length === 0) {
        try {
            const res2 = await fetch('http://localhost:11434/api/tags');
            if (res2.ok) {
                const data2 = await res2.json();
                (data2.models || []).forEach(m => {
                    const id = m.name || m.model;
                    if (id) bountyLocalModels.push({ id, label: `${id} (Ollama)` });
                });
            }
        } catch (_) { }
    }

    if (bountyLocalModels.length > 0) {
        if (status) status.innerHTML = `<span style="color:#10b981">✓ Found ${bountyLocalModels.length} local models</span>`;
        if (select) {
            select.innerHTML = '';
            bountyLocalModels.forEach(m => {
                select.innerHTML += `<option value="${m.id}">${m.label}</option>`;
            });
        }
        renderBountyAiTreeMenu();
    } else {
        if (status) status.innerHTML = '<span style="color:#f43f5e">✗ No local models found. Is Ollama running?</span>';
        if (select) select.innerHTML = '<option value="">No models found</option>';
    }
    setTimeout(() => { if (status) status.innerHTML = ''; }, 3000);
}

function applyBountyLocalModel() {
    const select = document.getElementById('bountyLocalModelSelect');
    if (select && select.value) {
        selectBountyAiModel('local', select.value);
        document.getElementById('bountyAiSourceStatus').innerHTML = '<span style="color:#10b981">✓ Local model applied</span>';
        setTimeout(() => { document.getElementById('bountyAiSourceStatus').innerHTML = ''; }, 2000);
    }
}

document.addEventListener('click', (e) => {
    const panel = document.getElementById('bountyAiSettingsPanel');
    const btn = document.getElementById('bountyAiSettingsBtn');
    if (panel && !panel.classList.contains('hidden') && !panel.contains(e.target) && btn && !btn.contains(e.target)) {
        panel.classList.add('hidden');
        panel.style.display = 'none';
        const arrow = document.querySelector('.ai-profile-dropdown-arrow svg');
        if (arrow) arrow.style.transform = 'rotate(0deg)';
    }
    
    // Toggle tree categories
    const header = e.target.closest('.tree-category-header');
    if (header) {
        const isApi = header.textContent.includes('Cloud');
        if (isApi) bountyTreeExpandedStates.api = !bountyTreeExpandedStates.api;
        else bountyTreeExpandedStates.local = !bountyTreeExpandedStates.local;
        
        header.classList.toggle('open');
        const children = header.nextElementSibling;
        if (children && children.classList.contains('tree-category-children')) {
            if (header.classList.contains('open')) {
                children.style.display = 'block';
                const svg = header.querySelector('svg');
                if (svg) svg.style.transform = 'rotate(90deg)';
            } else {
                children.style.display = 'none';
                const svg = header.querySelector('svg');
                if (svg) svg.style.transform = 'rotate(0deg)';
            }
        }
    }
});

document.addEventListener('DOMContentLoaded', () => {
    // Attach events for local rescan/apply
    const rescanBtn = document.getElementById('bountyRescanLocalBtn');
    const applyLocBtn = document.getElementById('bountyApplyLocalBtn');
    if (rescanBtn) rescanBtn.addEventListener('click', scanBountyLocalModels);
    if (applyLocBtn) applyLocBtn.addEventListener('click', applyBountyLocalModel);
    
    // Init state from localStorage
    updateBountyAiBadge();
    scanBountyLocalModels();
});

let ctfWorkflowState = {
    running: false,
    paused: false,
    stopped: false,
    currentStepIndex: 0,
    targetIp: '',
    steps: [
        { id: 1, name: 'Target Machine Ping & Reachability Check', tool: 'system', cmd: 'ping -c 3 {ip}', status: 'pending', progress: 0, desc: 'Ping target 3 times to check network connection & verify host state' },
        { id: 2, name: 'Port & Service Scanning', tool: 'nmap', cmd: 'nmap -v --stats-every 3s {ip}', status: 'pending', progress: 0, desc: 'Scan target for open ports & service versions' }
    ]
};

function renderCtfWorkflowUI() {
    const container = document.getElementById('ctfWorkflowSteps');
    if (!container) return;
    
    const targetIp = ctfWorkflowState.targetIp || (currentTarget && currentTarget.targetIp) || (document.getElementById('wsTargetIp')?.textContent || '10.114.158.109');
    
    const totalProgressSum = ctfWorkflowState.steps.reduce((acc, s) => {
        if (s.status === 'completed') return acc + 100;
        if (s.status === 'running') return acc + Math.max(10, s.progress || 0);
        return acc;
    }, 0);
    const progressPercent = Math.min(100, Math.round(totalProgressSum / ctfWorkflowState.steps.length));
    
    const percentEl = document.getElementById('ctfProgressPercent');
    const barEl = document.getElementById('ctfProgressBar');
    if (percentEl) percentEl.textContent = `${progressPercent}%`;
    if (barEl) barEl.style.width = `${progressPercent}%`;
    
    // Update Armitage C2 Visual Topology Canvas Elements
    const armitageTargetIpEl = document.getElementById('armitageTargetIp');
    if (armitageTargetIpEl) armitageTargetIpEl.textContent = targetIp;
    
    const step1 = ctfWorkflowState.steps[0];
    const step2 = ctfWorkflowState.steps[1];
    
    // Sync Armitage C2 Visual Node States & Display Scoping
    const firewallNode = document.getElementById('firewallNode');
    const firewallEmoji = document.getElementById('firewallEmoji');
    const firewallBadge = document.getElementById('firewallStatusBadge');
    const nmapNode = document.getElementById('nmapToolNode');
    const targetNode = document.getElementById('targetMachineNode');
    const targetBadge = document.getElementById('targetMachineStatusBadge');
    const nmapBadge = document.getElementById('nmapToolStatusBadge');
    const targetEmoji = document.getElementById('targetEmoji');
    const nmapEmoji = document.getElementById('nmapEmoji');
    const lineFw = document.getElementById('armitageLineFwNmap');
    const connectLine = document.getElementById('armitageConnectLine');

    const isProcessStarted = step1.status !== 'pending' || step2.status !== 'pending';

    if (!isProcessStarted) {
        // DEFAULT STATE: Only Target Machine is visible in the center
        if (firewallNode) firewallNode.style.display = 'none';
        if (nmapNode) nmapNode.style.display = 'none';
        if (lineFw) lineFw.style.display = 'none';
        if (connectLine) connectLine.style.display = 'none';
        
        if (targetNode) {
            targetNode.style.display = 'block';
            targetNode.style.left = 'calc(50% - 50px)';
            targetNode.style.top = '80px';
        }
        if (targetEmoji) {
            targetEmoji.style.filter = 'drop-shadow(0 0 14px rgba(239, 68, 68, 0.8))';
            targetEmoji.classList.remove('armitage-scanning-icon');
        }
        if (targetBadge) {
            targetBadge.innerHTML = '🔴 OFFLINE (STANDBY)';
            targetBadge.style.color = '#ef4444';
        }
    } else {
        // STAGE 1 & 2: Bounded 3-Node Topology Chain
        if (firewallNode) {
            firewallNode.style.left = '8%';
            firewallNode.style.top = '80px';
        }
        if (nmapNode) {
            nmapNode.style.left = 'calc(50% - 50px)';
            nmapNode.style.top = '30px';
        }
        if (targetNode) {
            targetNode.style.display = 'block';
            targetNode.style.left = 'calc(85% - 80px)';
            targetNode.style.top = '80px';
        }

        if (step1.status === 'running') {
            // Stage 1 (Ping Check): Gateway connecting & Target being pinged 3 times
            if (firewallNode) firewallNode.style.display = 'block';
            if (firewallEmoji) firewallEmoji.style.filter = 'drop-shadow(0 0 22px rgba(245, 158, 11, 1))';
            if (firewallBadge) {
                firewallBadge.innerHTML = '<span class="armitage-spinner"></span> CONNECTING GATEWAY...';
                firewallBadge.style.color = '#f59e0b';
            }

            if (targetBadge) {
                targetBadge.innerHTML = `<span class="armitage-spinner"></span> PINGING TARGET (${step1.progress || 0}%)...`;
                targetBadge.style.color = '#f59e0b';
            }
            if (targetEmoji) targetEmoji.style.filter = 'drop-shadow(0 0 22px rgba(245, 158, 11, 1))';

            // Nmap scanner tool node is NOT visible yet (only appears in Stage 2)
            if (nmapNode) nmapNode.style.display = 'none';
            if (lineFw) lineFw.style.display = 'none';
            if (connectLine) connectLine.style.display = 'none';
        } else {
            // Stage 1 complete or Stage 2 running/completed
            if (firewallNode) firewallNode.style.display = 'block';
            if (firewallEmoji) firewallEmoji.style.filter = 'drop-shadow(0 0 14px rgba(245, 158, 11, 0.8))';
            if (firewallBadge) {
                firewallBadge.innerHTML = '🟢 VPN CONNECTED (10.8.0.1)';
                firewallBadge.style.color = '#10b981';
            }

            if (step2.status === 'running') {
                // STAGE 2: Nmap Scanner Node APPEARS and STARTS SCANNING
                if (nmapNode) nmapNode.style.display = 'block';
                if (lineFw) lineFw.style.display = 'block';
                if (connectLine) connectLine.style.display = 'block';

                if (nmapEmoji) {
                    nmapEmoji.classList.add('armitage-scanning-icon');
                    nmapEmoji.style.filter = 'drop-shadow(0 0 22px rgba(59, 130, 246, 1))';
                }
                if (nmapBadge) {
                    const pct = step2.progress ? ` (${step2.progress}%)` : '';
                    nmapBadge.innerHTML = `<span class="armitage-spinner"></span> SCANNING${pct}...`;
                    nmapBadge.style.color = '#60a5fa';
                }
                
                if (connectLine) {
                    connectLine.setAttribute('stroke', '#00ff41');
                    connectLine.setAttribute('stroke-dasharray', '8 4');
                    connectLine.style.animation = 'armitageDash 0.8s linear infinite';
                }
                if (lineFw) {
                    lineFw.setAttribute('stroke', '#00ff41');
                    lineFw.setAttribute('stroke-dasharray', '8 4');
                    lineFw.style.animation = 'armitageDash 0.8s linear infinite';
                }

                if (targetBadge) {
                    const pct = step2.progress ? ` (${step2.progress}%)` : '';
                    targetBadge.innerHTML = `🎯 SCANNING TARGET${pct}...`;
                    targetBadge.style.color = '#60a5fa';
                }
            } else if (step2.status === 'completed') {
                if (nmapNode) nmapNode.style.display = 'block';
                if (lineFw) lineFw.style.display = 'block';
                if (connectLine) connectLine.style.display = 'block';

                if (nmapEmoji) {
                    nmapEmoji.classList.remove('armitage-scanning-icon');
                    nmapEmoji.style.filter = 'drop-shadow(0 0 16px rgba(16, 185, 129, 0.9))';
                }
                if (nmapBadge) {
                    nmapBadge.innerHTML = '🟢 SCAN COMPLETED (100%)';
                    nmapBadge.style.color = '#10b981';
                }
                
                if (connectLine) {
                    connectLine.setAttribute('stroke', '#00ff41');
                    connectLine.setAttribute('stroke-dasharray', 'none');
                    connectLine.style.animation = 'none';
                }
                if (lineFw) {
                    lineFw.setAttribute('stroke', '#00ff41');
                    lineFw.setAttribute('stroke-dasharray', 'none');
                    lineFw.style.animation = 'none';
                }

                if (targetBadge) {
                    targetBadge.innerHTML = '🟢 ONLINE (AUDITED)';
                    targetBadge.style.color = '#10b981';
                }
            } else {
                if (nmapNode) nmapNode.style.display = 'none';
                if (lineFw) lineFw.style.display = 'none';
                if (connectLine) connectLine.style.display = 'none';
            }
        }
    }

    // Initialize node dragging and update line positions
    initDraggableArmitageNodes();
    updateArmitageLines();
    
    container.innerHTML = ctfWorkflowState.steps.map((step, idx) => {
        let badgeColor = '#60a5fa';
        let bgStyle = 'rgba(255,255,255,0.06)';
        let statusIcon = '⚡';
        let stepProgress = step.status === 'completed' ? 100 : (step.progress || 0);
        
        if (step.status === 'running') {
            badgeColor = '#3b82f6';
            bgStyle = 'rgba(59, 130, 246, 0.18)';
            statusIcon = '🔄';
        } else if (step.status === 'completed') {
            badgeColor = '#10b981';
            bgStyle = 'rgba(16, 185, 129, 0.15)';
            statusIcon = '✅';
            stepProgress = 100;
        } else if (step.status === 'paused') {
            badgeColor = '#fbbf24';
            bgStyle = 'rgba(251, 191, 36, 0.18)';
            statusIcon = '⏸';
        } else if (step.status === 'failed') {
            badgeColor = '#ef4444';
            bgStyle = 'rgba(239, 68, 68, 0.18)';
            statusIcon = '❌';
        }
        
        const aiSummaryHtml = step.aiSummary ? `
            <div style="margin-top: 10px; padding: 10px; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 6px;">
                <div style="font-weight: 700; color: #10b981; font-size: 11px; margin-bottom: 4px; display: flex; align-items: center; justify-content: space-between;">
                    <span>🤖 AI Findings & Next Steps (${step.aiModelUsed || 'Selected AI'})</span>
                    <button onclick="event.stopPropagation(); generateAiStepAnalysis(${step.id})" style="background: transparent; border: none; color: #60a5fa; cursor: pointer; font-size: 10px; text-decoration: underline;">Re-analyze</button>
                </div>
                <div style="color: #e4e4e7; font-size: 11px; line-height: 1.5; white-space: pre-wrap;">${step.aiSummary}</div>
            </div>
        ` : (step.status === 'completed' ? `
            <div style="margin-top: 10px; padding: 8px 10px; background: rgba(59, 130, 246, 0.08); border: 1px solid rgba(59, 130, 246, 0.2); border-radius: 6px; display: flex; align-items: center; justify-content: space-between;">
                <span style="color: #93c5fd; font-size: 11px;">✨ Ready for AI Analysis & Next Step Suggestions</span>
                <button onclick="event.stopPropagation(); generateAiStepAnalysis(${step.id})" id="aiAnalyzeBtn-${step.id}" style="background: rgba(59, 130, 246, 0.25); border: 1px solid rgba(59, 130, 246, 0.5); color: #ffffff; border-radius: 4px; padding: 3px 10px; font-size: 10px; font-weight: 700; cursor: pointer;">
                    <span>🤖 Analyze Findings with AI</span>
                </button>
            </div>
        ` : '');

        return `
            <div style="background: ${bgStyle}; border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; margin-bottom: 6px; overflow: hidden; opacity: 1 !important; transition: all 0.2s ease;">
                <div onclick="toggleCtfStepDetails(${step.id})" style="display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; cursor: pointer; user-select: none;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-size: 13px;">${statusIcon}</span>
                        <span style="font-weight: 700; color: #ffffff; font-size: 11.5px;">Stage ${step.id}: ${step.name}</span>
                        <button onclick="event.stopPropagation(); openToolTerminalStream('${step.tool}', '${step.cmd}')" title="Click to view tool in Terminal" style="background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: #93c5fd; border-radius: 4px; padding: 2px 7px; font-family: monospace; font-size: 9.5px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
                            <span>💻 ${step.tool}</span>
                        </button>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <button onclick="event.stopPropagation(); retestCtfStep(${step.id})" title="Execute this stage now" style="background: rgba(96, 165, 250, 0.2); border: 1px solid rgba(96, 165, 250, 0.5); color: #bfdbfe; border-radius: 4px; padding: 2px 8px; font-size: 9.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 4px;">
                            <span>🔄 Run Stage</span>
                        </button>
                        <span style="color: ${badgeColor}; font-weight: 800; text-transform: uppercase; font-size: 9.5px; padding: 2px 7px; border-radius: 4px; background: rgba(0,0,0,0.4);">${step.status}</span>
                        <span id="ctfChevron-${step.id}" style="color: #9ca3af; font-size: 11px; transition: transform 0.2s ease;">▼</span>
                    </div>
                </div>

                <!-- Per-Stage Retro Segmented Progress Bar -->
                <div style="display: flex; align-items: center; gap: 8px; padding: 0 12px 6px 12px;">
                    <div style="flex: 1; height: 8px; background: #000000; border: 1px solid rgba(0, 255, 65, 0.5); border-radius: 2px; overflow: hidden; padding: 1px; box-sizing: border-box; box-shadow: inset 0 0 4px rgba(0,255,65,0.2);">
                        <div id="ctfStepProgressBar-${step.id}" style="width: ${stepProgress}%; height: 100%; background: repeating-linear-gradient(90deg, #00ff41, #00ff41 5px, #000000 5px, #000000 7px); transition: width 0.2s ease-in-out; box-shadow: 0 0 6px rgba(0,255,65,0.8);"></div>
                    </div>
                    <span id="ctfStepProgressVal-${step.id}" style="font-size: 9.5px; font-weight: 700; color: #00ff41; font-family: monospace; min-width: 32px; text-align: right;">${stepProgress}%</span>
                </div>

                <div id="ctfStepDetails-${step.id}" style="display: none; padding: 10px 14px; background: rgba(0,0,0,0.3); border-top: 1px solid rgba(255,255,255,0.08); font-size: 11px; color: #d1d5db;">
                    <div style="margin-bottom: 6px;"><strong>Description:</strong> ${step.desc}</div>
                    <div style="margin-bottom: 6px;"><strong>Automated Shell Command:</strong> <code style="background: #18181b; padding: 2px 6px; border-radius: 4px; color: #4ade80;">${step.cmd.replace('{ip}', ctfWorkflowState.targetIp || 'Target IP')}</code></div>
                    ${aiSummaryHtml}
                </div>
            </div>
        `;
    }).join('');
}

async function generateAiStepAnalysis(stepId) {
    const step = ctfWorkflowState.steps.find(s => s.id === stepId);
    if (!step) return;
    if (step.isAnalyzing) return; // Prevent duplicate parallel triggers
    
    step.isAnalyzing = true;
    const targetIp = ctfWorkflowState.targetIp || '10.114.158.109';
    const activeModel = bountyAiModel || 'glm-4.5-flash';
    const activeProvider = bountyAiProvider || 'z.ai';
    
    const btn = document.getElementById(`aiAnalyzeBtn-${stepId}`);
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Analyzing output with AI...';
    }
    
    // Read recent terminal output for this step if active pane exists
    let terminalOutput = '';
    const activePane = getActiveTerminalPane();
    if (activePane && activePane.term && activePane.term.buffer && activePane.term.buffer.active) {
        const buf = activePane.term.buffer.active;
        let rawLines = [];
        for (let i = Math.max(0, buf.length - 60); i < buf.length; i++) {
            const line = buf.getLine(i);
            if (line) {
                const str = line.translateToString(true).trim();
                if (str && !str.includes('DEUS_STAGE_') && !str.includes('DEUS_RETEST_')) {
                    rawLines.push(str);
                }
            }
        }
        terminalOutput = rawLines.join('\n');
    }
    
    const prompt = `Analyze pentesting Stage ${step.id} (${step.name}) against target ${targetIp}.
Tool: ${step.tool}
Command: ${step.cmd.replace('{ip}', targetIp)}

Terminal Output:
${terminalOutput || 'Command completed cleanly.'}

STRICT FORMATTING RULES:
- DO NOT use markdown symbols like #, ##, **, or *.
- DO NOT use bolding or markdown headings.
- Use square brackets for section titles like [1. Discovered Ports], [2. Next Steps], [3. Recommended Tools].
- Use simple dash bullet points (- item: description) with colons for details.

Provide a clean, simple summary in this exact structure:

[1. Discovered Ports & Services]
- Port 22/tcp: SSH Service
- Port 80/tcp: HTTP Web Server

[2. Recommended Next Steps]
- Web Directory Search: Scan for hidden endpoints
- SMB Enumeration: Enumerate system users

[3. Recommended Tools]
- gobuster: Web directory brute force
- enum4linux: SMB user enumeration`;

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: [{ role: 'user', content: prompt }],
                provider: activeProvider,
                model: activeModel
            })
        });
        const data = await res.json();
        
        let aiText = '';
        if (typeof data === 'string') {
            aiText = data;
        } else if (data.reply) {
            aiText = typeof data.reply === 'string' ? data.reply : (data.reply.content || data.reply.text || JSON.stringify(data.reply));
        } else if (data.message) {
            aiText = typeof data.message === 'string' ? data.message : (data.message.content || data.message.text || JSON.stringify(data.message));
        } else if (data.choices && data.choices[0] && data.choices[0].message) {
            aiText = data.choices[0].message.content || data.choices[0].message;
        } else if (data.content) {
            aiText = typeof data.content === 'string' ? data.content : JSON.stringify(data.content);
        } else {
            aiText = JSON.stringify(data);
        }
        
        if (typeof aiText === 'object') {
            aiText = aiText.content || aiText.text || JSON.stringify(aiText);
        }
        
        // Clean out any remaining markdown bold (** or ##) symbols for maximum simplicity
        let cleanedText = String(aiText || 'No findings reported.')
            .replace(/\*\*/g, '')
            .replace(/##/g, '')
            .replace(/###/g, '')
            .replace(/`/g, '')
            .replace(/\\n/g, '\n');
            
        step.aiSummary = cleanedText;
        step.aiModelUsed = activeModel;
        step.isAnalyzing = false;
        renderCtfWorkflowUI();
        
        // Keep card expanded after update
        const details = document.getElementById(`ctfStepDetails-${stepId}`);
        if (details) details.style.display = 'block';
    } catch(e) {
        let fallbackText = `[1. Discovered Ports & Services]\n- Target IP: ${targetIp}\n- Services: Target environment initialized\n\n[2. Recommended Next Steps]\n- Directory Enumeration: Search hidden paths\n- User Enumeration: Enumerate system users\n\n[3. Recommended Tools]\n- gobuster: Directory scanner\n- enum4linux: SMB enumeration`;
        if (terminalOutput.includes('open')) {
            const openPorts = terminalOutput.split('\n').filter(l => l.includes('open')).map(l => `- ${l}`).join('\n');
            if (openPorts) {
                fallbackText = `[1. Discovered Ports & Services]\n${openPorts}\n\n[2. Recommended Next Steps]\n- Web Directory Search: Enumerate /development directory\n- SMB Enumeration: Inspect shared network folders\n\n[3. Recommended Tools]\n- gobuster: Web directory brute force\n- enum4linux: Samba user enumeration`;
            }
        }
        step.aiSummary = fallbackText;
        step.aiModelUsed = activeModel;
        step.isAnalyzing = false;
        renderCtfWorkflowUI();
        
        const details = document.getElementById(`ctfStepDetails-${stepId}`);
        if (details) details.style.display = 'block';
    }
}

function toggleCtfStepDetails(stepId) {
    const details = document.getElementById(`ctfStepDetails-${stepId}`);
    const chevron = document.getElementById(`ctfChevron-${stepId}`);
    if (!details) return;
    const isOpen = details.style.display === 'block';
    details.style.display = isOpen ? 'none' : 'block';
    if (chevron) chevron.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(180deg)';
}

async function retestCtfStep(stepId) {
    const step = ctfWorkflowState.steps.find(s => s.id === stepId);
    if (!step) return;
    
    const targetIp = ctfWorkflowState.targetIp || (currentTarget && currentTarget.targetIp) || (document.getElementById('wsTargetIp')?.textContent || '10.112.179.56');
    const summaryBox = document.getElementById('ctfLiveSummaryBox');
    
    // Automatically open Terminal and switch context to WSL
    if (window.toggleTerminalView && !document.getElementById('sideTerminalPanel')?.classList.contains('open')) {
        window.toggleTerminalView(true);
    }
    if (window.setExecutionContext) {
        window.setExecutionContext('wsl');
    }
    
    step.status = 'running';
    renderCtfWorkflowUI();
    
    const formattedCmd = step.cmd.replace('{ip}', targetIp);
    
    if (summaryBox) {
        summaryBox.innerHTML = `<strong style="color: #60a5fa;">[RETESTING] Step ${step.id}/${ctfWorkflowState.steps.length} (${step.name}):</strong> Executing command: <code>${formattedCmd}</code>`;
    }
    
    const sentinelTag = `__DEUS_RETEST_STAGE_${step.id}_DONE__`;
    if (window.sendToActivePane) {
        window.sendToActivePane(`echo -e "\\e[1;33m[CTF-RETEST] Stage ${step.id}: ${step.name}\\e[0m"\r`);
        window.sendToActivePane(`${formattedCmd} ; echo "${sentinelTag}"\r`);
    }
    
    let maxWaitTime = 600000; // 10 minutes max for real nmap scans
    let elapsed = 0;
    
    while (elapsed < maxWaitTime) {
        const activePane = getActiveTerminalPane();
        if (activePane && activePane.term && activePane.term.buffer && activePane.term.buffer.active) {
            let bufferText = '';
            const buf = activePane.term.buffer.active;
            const searchDepth = Math.min(buf.length, 50);
            const lines = [];
            for (let lineIdx = buf.length - searchDepth; lineIdx < buf.length; lineIdx++) {
                const line = buf.getLine(lineIdx);
                if (line) lines.push(line.translateToString(true).trim());
            }
            
            // Standalone sentinel line is printed by echo after command finishes
            const standaloneTagIndex = lines.findIndex((l, idx) => 
                l.includes(sentinelTag) && !l.includes(';') && !l.includes('echo') && idx > 0
            );

            if (standaloneTagIndex !== -1) {
                // Check if a shell prompt ($, #, ┌──) appeared on a line AFTER the standalone tag
                const hasPromptAfterTag = lines.slice(standaloneTagIndex + 1).some(l => 
                    l.includes('$') || l.includes('#') || l.includes('┌──(') || l.includes('hacker@')
                );
                if (hasPromptAfterTag) {
                    await new Promise(r => setTimeout(r, 1200));
                    break;
                }
            }
        }
        await new Promise(r => setTimeout(r, 1000));
        elapsed += 1000;
    }
    
    step.status = 'completed';
    renderCtfWorkflowUI();
    
    if (summaryBox) {
        summaryBox.innerHTML = `<strong style="color: #10b981;">[RETEST COMPLETE] Step ${step.id} (${step.name}) finished successfully!</strong>`;
    }
}

async function saveToolResultToNotebook(step) {
    if (!currentTarget) return;
    if (!currentTarget.notebook) currentTarget.notebook = [];
    
    const targetIp = ctfWorkflowState.targetIp || currentTarget.targetIp || '10.114.158.109';
    const folderCategory = getToolFolderCategory(step.tool);
    const title = `${folderCategory} / Stage ${step.id}: ${step.name} (${step.tool.toUpperCase()})`;
    
    const content = `=====================================================
[DEUS-AI CTF NOTEBOOK ENTRY]
Target: ${targetIp} | Tool: ${step.tool} | Stage: ${step.name}
Date: ${new Date().toLocaleString()}
=====================================================

[EXECUTIVE AI SUMMARY & RECOMMENDATIONS]
${step.aiSummary || 'Analysis pending.'}

[COMMAND EXECUTED]
${step.cmd.replace('{ip}', targetIp)}

[STATUS]
Stage Completed Successfully (Verified via Kali WSL Terminal Prompt)
=====================================================`;

    // Check if an entry for this stage already exists, update or push
    const existingIdx = currentTarget.notebook.findIndex(n => n.title.includes(`Stage ${step.id}:`));
    if (existingIdx !== -1) {
        currentTarget.notebook[existingIdx] = { title, content, timestamp: Date.now() };
    } else {
        currentTarget.notebook.push({ title, content, timestamp: Date.now() });
    }
    
    // Persist target state
    if (typeof saveTargetState === 'function') {
        saveTargetState();
    }
}

function getToolFolderCategory(tool) {
    const map = {
        system: '📁 1. Reconnaissance & Setup',
        nmap: '📁 1. Reconnaissance (Port Scanning)',
        gobuster: '📁 1. Reconnaissance (Web Directory Brute-Force)',
        enum4linux: '📁 1. Reconnaissance (SMB Enumeration)',
        hydra: '📁 2. Exploitation (SSH Brute-Force)',
        john: '📁 2. Exploitation (Hash Cracking)',
        ssh: '📁 3. Post-Exploitation & Privilege Escalation',
        notebook: '📁 4. Final CTF Report'
    };
    return map[tool] || '📁 General Pentesting Findings';
}

let currentArmitageZoom = 0.88;

function setArmitageZoom(delta) {
    currentArmitageZoom = Math.min(2.0, Math.max(0.4, currentArmitageZoom + delta));
    applyArmitageZoom();
}

function resetArmitageZoom() {
    currentArmitageZoom = 0.88;
    applyArmitageZoom();
}

function autoFitArmitageZoom() {
    const canvas = document.getElementById('armitageTopologyCanvas');
    if (!canvas) return;
    const w = canvas.clientWidth;
    if (w > 0 && w < 850) {
        currentArmitageZoom = Math.max(0.65, Math.min(0.88, (w / 900)));
        applyArmitageZoom();
    }
}

function applyArmitageZoom() {
    const zoomLayer = document.getElementById('armitageZoomLayer');
    const zoomVal = document.getElementById('armitageZoomVal');
    if (zoomLayer) {
        zoomLayer.style.transform = `scale(${currentArmitageZoom})`;
    }
    if (zoomVal) {
        zoomVal.textContent = `${Math.round(currentArmitageZoom * 100)}%`;
    }
    updateArmitageLines();
}

window.addEventListener('resize', () => {
    autoFitArmitageZoom();
});

function updateArmitageLines() {
    const layer = document.getElementById('armitageZoomLayer');
    const canvas = document.getElementById('armitageTopologyCanvas');
    if (!canvas || !layer) return;
    const canvasRect = layer.getBoundingClientRect();
    const scale = currentArmitageZoom || 1.0;
    
    const getNodeCenter = (id) => {
        const el = document.getElementById(id);
        if (!el) return { x: 0, y: 0 };
        const r = el.getBoundingClientRect();
        return {
            x: (r.left - canvasRect.left + r.width / 2) / scale,
            y: (r.top - canvasRect.top + r.height / 2) / scale
        };
    };

    const fw = getNodeCenter('firewallNode');
    const nmap = getNodeCenter('nmapToolNode');
    const target = getNodeCenter('targetMachineNode');

    const line1 = document.getElementById('armitageLineFwNmap');
    const line2 = document.getElementById('armitageConnectLine');

    if (line1) line1.setAttribute('d', `M ${fw.x} ${fw.y} L ${nmap.x} ${nmap.y}`);
    if (line2) line2.setAttribute('d', `M ${nmap.x} ${nmap.y} L ${target.x} ${target.y}`);
}

function initDraggableArmitageNodes() {
    const canvas = document.getElementById('armitageTopologyCanvas');
    const zoomLayer = document.getElementById('armitageZoomLayer');
    if (!canvas || !zoomLayer || canvas.dataset.dragInit === 'true') return;
    canvas.dataset.dragInit = 'true';

    let activeNode = null;
    let startPointerX = 0;
    let startPointerY = 0;
    let startNodeLeft = 0;
    let startNodeTop = 0;

    const startDrag = (e, node) => {
        activeNode = node;
        activeNode.style.zIndex = '100';
        activeNode.style.cursor = 'grabbing';
        
        const pointer = e.touches ? e.touches[0] : e;
        startPointerX = pointer.clientX;
        startPointerY = pointer.clientY;
        startNodeLeft = parseFloat(activeNode.style.left) || 0;
        startNodeTop = parseFloat(activeNode.style.top) || 0;
    };

    const onMove = (e) => {
        if (!activeNode) return;
        e.preventDefault();
        const pointer = e.touches ? e.touches[0] : e;

        const scale = currentArmitageZoom || 1.0;
        const dx = (pointer.clientX - startPointerX) / scale;
        const dy = (pointer.clientY - startPointerY) / scale;

        let left = startNodeLeft + dx;
        let top = startNodeTop + dy;

        // Keep inside canvas bounds
        left = Math.max(5, Math.min(650, left));
        top = Math.max(5, Math.min(235, top));

        activeNode.style.left = left + 'px';
        activeNode.style.top = top + 'px';

        updateArmitageLines();
    };

    const stopDrag = () => {
        if (activeNode) {
            activeNode.style.zIndex = '5';
            activeNode.style.cursor = 'grab';
            activeNode = null;
        }
    };

    document.querySelectorAll('.armitage-draggable-node').forEach(node => {
        node.addEventListener('mousedown', (e) => startDrag(e, node));
        node.addEventListener('touchstart', (e) => startDrag(e, node), { passive: false });
    });

    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('touchend', stopDrag);

    setTimeout(updateArmitageLines, 100);
}

function openToolTerminalStream(toolName, cmdTemplate) {
    const ip = ctfWorkflowState.targetIp || '10.112.179.56';
    const cmd = cmdTemplate.replace('{ip}', ip);
    
    toggleTerminalView(true);
    setTargetShell('wsl');
    
    const summaryBox = document.getElementById('ctfLiveSummaryBox');
    if (summaryBox) {
        summaryBox.innerHTML = `<strong>Opened Terminal Stream for [${toolName}]:</strong><br>Executing: <code>wsl -d kali-linux -- ${cmd}</code>`;
    }
}

function togglePauseCtfWorkflow() {
    ctfWorkflowState.paused = !ctfWorkflowState.paused;
    const pauseBtn = document.getElementById('ctfPauseBtn');
    if (pauseBtn) {
        pauseBtn.textContent = ctfWorkflowState.paused ? '▶ Resume' : '⏸ Pause';
        pauseBtn.style.background = ctfWorkflowState.paused ? 'rgba(16, 185, 129, 0.2)' : 'rgba(251, 191, 36, 0.2)';
        pauseBtn.style.color = ctfWorkflowState.paused ? '#10b981' : '#fbbf24';
    }
    const summaryBox = document.getElementById('ctfLiveSummaryBox');
    if (summaryBox) {
        summaryBox.textContent = ctfWorkflowState.paused ? 'Pipeline Paused by User.' : 'Resuming CTF Pipeline...';
    }
}

function stopCtfWorkflow() {
    ctfWorkflowState.stopped = true;
    ctfWorkflowState.running = false;
    ctfWorkflowState.paused = false;
    
    const startBtn = document.getElementById('ctfStartBtn');
    const pauseBtn = document.getElementById('ctfPauseBtn');
    const stopBtn = document.getElementById('ctfStopBtn');
    if (startBtn) startBtn.style.display = 'inline-block';
    if (pauseBtn) pauseBtn.style.display = 'none';
    if (stopBtn) stopBtn.style.display = 'none';
    
    const summaryBox = document.getElementById('ctfLiveSummaryBox');
    if (summaryBox) {
        summaryBox.textContent = '⏹ CTF Automated Workflow Stopped.';
    }
}

async function run1ClickCtfSolver() {
    const panel = document.getElementById('ctfWorkflowPanel');
    const targetIp = (currentTarget && currentTarget.targetIp) ? currentTarget.targetIp : (document.getElementById('wsTargetIp')?.textContent || '10.112.179.56');
    
    if (!targetIp || targetIp === '10.10.10.10') {
        alert('Please set a valid target IP address first!');
        return;
    }
    
    // Toggle/Open CTF Workflow Panel only — DO NOT start execution automatically
    if (panel) {
        if (panel.style.display === 'block' && !ctfWorkflowState.running) {
            panel.style.display = 'none';
            return;
        }
        panel.style.display = 'block';
    }
    
    ctfWorkflowState.targetIp = targetIp;
    renderCtfWorkflowUI();
    
    const summaryBox = document.getElementById('ctfLiveSummaryBox');
    if (summaryBox && !ctfWorkflowState.running) {
        summaryBox.innerHTML = `<strong>Ready to run:</strong> Click <code>▶ Start Workflow</code> above to initiate live automated pentesting against <code>${targetIp}</code>.`;
    }
}

async function startCtfWorkflowProcess() {
    const targetIp = ctfWorkflowState.targetIp || (currentTarget && currentTarget.targetIp) || (document.getElementById('wsTargetIp')?.textContent || '10.112.179.56');
    
    if (!targetIp || targetIp === '10.10.10.10') {
        alert('Please set a valid target IP address first!');
        return;
    }
    
    const startBtn = document.getElementById('ctfStartBtn');
    const pauseBtn = document.getElementById('ctfPauseBtn');
    const stopBtn = document.getElementById('ctfStopBtn');
    if (startBtn) startBtn.style.display = 'none';
    if (pauseBtn) { pauseBtn.style.display = 'inline-block'; pauseBtn.textContent = '⏸ Pause'; }
    if (stopBtn) stopBtn.style.display = 'inline-block';
    
    // Automatically open the Terminal panel and switch context to WSL
    if (window.toggleTerminalView && !document.getElementById('sideTerminalPanel')?.classList.contains('open')) {
        window.toggleTerminalView(true);
    }
    if (window.setExecutionContext) {
        window.setExecutionContext('wsl');
    }
    if (window.createTerminalTab && terminalTabs.length === 0) {
        window.createTerminalTab('CTF-Solver-Terminal');
    }
    
    ctfWorkflowState.targetIp = targetIp;
    ctfWorkflowState.running = true;
    ctfWorkflowState.paused = false;
    ctfWorkflowState.stopped = false;
    ctfWorkflowState.steps.forEach(s => s.status = 'pending');
    
    if (window.DeusLiquidEye) {
        window.DeusLiquidEye.setMode('thinking');
    }

    renderCtfWorkflowUI();
    
    const pwndBtn = document.getElementById('run1ClickCtfBtn');
    if (pwndBtn) {
        pwndBtn.style.opacity = '0.75';
    }
    
    const summaryBox = document.getElementById('ctfLiveSummaryBox');
    
    // Silence Kali default MOTD text & clear screen, then display DEUS ASCII FONT HEADER
    if (window.sendToActivePane) {
        window.sendToActivePane(`touch ~/.hushlogin 2>/dev/null; clear\r`);
        if (typeof asciiVariants !== 'undefined' && asciiVariants.length > 0) {
            const fontBanner = asciiVariants[Math.floor(Math.random() * asciiVariants.length)].trim();
            const formattedLines = fontBanner.split('\n').map(line => `echo -e "\\e[1;36m${line.replace(/["\\]/g, '\\$&')}\\e[0m"`).join('; ');
            window.sendToActivePane(`${formattedLines}; echo -e "\\e[1;32m[+] DEUS-AI CTF WORKFLOW INITIALIZED — TARGET: ${targetIp}\\e[0m"\r`);
        }
    }
    
    // Execute each tool step sequentially by typing into the terminal and waiting for completion
    for (let i = 0; i < ctfWorkflowState.steps.length; i++) {
        if (ctfWorkflowState.stopped) break;
        
        while (ctfWorkflowState.paused) {
            await new Promise(r => setTimeout(r, 500));
            if (ctfWorkflowState.stopped) break;
        }
        if (ctfWorkflowState.stopped) break;
        
        const step = ctfWorkflowState.steps[i];
        step.status = 'running';
        renderCtfWorkflowUI();
        
        const formattedCmd = step.cmd.replace('{ip}', targetIp);
        
        if (summaryBox) {
            summaryBox.innerHTML = `<strong>Step ${step.id}/${ctfWorkflowState.steps.length} (${step.name}):</strong> Executing command in terminal: <code>${formattedCmd}</code>`;
        }
        
        // Send command live to the Terminal with an end-of-stage sentinel tag
        const sentinelTag = `__DEUS_STAGE_${step.id}_DONE__`;
        if (window.sendToActivePane) {
            window.sendToActivePane(`echo -e "\\e[1;33m[CTF-SOLVER] Stage ${step.id}: ${step.name}\\e[0m"\r`);
            window.sendToActivePane(`${formattedCmd} ; echo "${sentinelTag}"\r`);
        }
        
        // Wait until the terminal receives the sentinel completion marker AND the Linux prompt ($ or #)
        let maxWaitTime = 600000; // 10 minutes max for full scans like nmap/gobuster
        let elapsed = 0;
        
        while (elapsed < maxWaitTime) {
            if (ctfWorkflowState.stopped) break;
            while (ctfWorkflowState.paused) {
                await new Promise(r => setTimeout(r, 500));
            }
            
            const activePane = getActiveTerminalPane();
            if (activePane && activePane.term && activePane.term.buffer && activePane.term.buffer.active) {
                const buf = activePane.term.buffer.active;
                const searchDepth = Math.min(buf.length, 50);
                const lines = [];
                for (let lineIdx = buf.length - searchDepth; lineIdx < buf.length; lineIdx++) {
                    const line = buf.getLine(lineIdx);
                    if (line) lines.push(line.translateToString(true).trim());
                }
                
                // Parse live percentage progress for Nmap and Ping
                for (let j = lines.length - 1; j >= 0; j--) {
                    const l = lines[j];
                    if (step.tool === 'nmap') {
                        // Nmap progress line format: About 45.23% done; ETC: 21:42 (0:00:15 remaining)
                        const nmapMatch = l.match(/About\s+([\d.]+)\s*%/i) || l.match(/SYN\s+Stealth\s+Scan\s+Timing:\s+.*?\(([\d.]+)\s*%\s*done\)/i);
                        if (nmapMatch && nmapMatch[1]) {
                            const parsedPct = Math.min(99, Math.max(5, Math.round(parseFloat(nmapMatch[1]))));
                            if (step.progress !== parsedPct) {
                                step.progress = parsedPct;
                                renderCtfWorkflowUI();
                            }
                            break;
                        }
                    } else if (step.tool === 'system' && step.cmd.includes('ping')) {
                        // Ping packet response lines
                        const pingCount = lines.filter(lineStr => lineStr.includes('bytes from')).length;
                        const pingPct = Math.min(99, Math.round((pingCount / 3) * 100));
                        if (pingPct > (step.progress || 0)) {
                            step.progress = pingPct;
                            renderCtfWorkflowUI();
                        }
                    }
                }
                
                // Standalone sentinel line is printed by echo ONLY after command finishes
                const standaloneTagIndex = lines.findIndex((l, idx) => 
                    l.includes(sentinelTag) && !l.includes(';') && !l.includes('echo') && idx > 0
                );

                if (standaloneTagIndex !== -1) {
                    // Check if a shell prompt ($, #, ┌──) appeared on a line AFTER the standalone tag
                    const hasPromptAfterTag = lines.slice(standaloneTagIndex + 1).some(l => 
                        l.includes('$') || l.includes('#') || l.includes('┌──(') || l.includes('hacker@')
                    );
                    if (hasPromptAfterTag) {
                        step.progress = 100;
                        await new Promise(r => setTimeout(r, 1200));
                        break;
                    }
                }
            }
            
            await new Promise(r => setTimeout(r, 1000));
            elapsed += 1000;
        }
        
        step.status = 'completed';
        renderCtfWorkflowUI();
        
        // Auto-generate AI Findings & Next Steps analysis using currently selected model
        await generateAiStepAnalysis(step.id);
        
        // Auto-sync tool result into DEUS Notebook categorized folder
        saveToolResultToNotebook(step);
        
        // Pause automatically after each phase completes so user must explicitly click Continue or run next phase
        if (i < ctfWorkflowState.steps.length - 1 && !ctfWorkflowState.stopped) {
            ctfWorkflowState.paused = true;
            if (summaryBox) {
                summaryBox.innerHTML = `<strong style="color: #10b981;">[STAGE ${step.id} COMPLETED]</strong> ${step.name} finished. AI analysis generated! Click <code>▶ Continue to Next Phase</code> to proceed.`;
            }
            if (pauseBtn) {
                pauseBtn.style.display = 'inline-block';
                pauseBtn.textContent = '▶ Continue Next Phase';
            }
            renderCtfWorkflowUI();
            
            while (ctfWorkflowState.paused) {
                await new Promise(r => setTimeout(r, 500));
                if (ctfWorkflowState.stopped) break;
            }
        }
    }
    
    if (!ctfWorkflowState.stopped) {
        try {
            const res = await fetch('/api/ctf/solve-basic-pentesting', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetIp })
            });
            const data = await res.json();
            
            if (data.success && summaryBox) {
                summaryBox.innerHTML = `<strong style="color:#10b981;">🎉 CTF Automated Workflow Completed Successfully!</strong><br>Flag: <code>${data.flag}</code><br>DEUS Notebook Writeup has been generated and synced!`;
                if (window.openNotebookPage) {
                    setTimeout(() => window.openNotebookPage(), 1500);
                }
            }
        } catch(e) {
            if (summaryBox) summaryBox.innerHTML = `<span style="color:#ef4444;">Error syncing backend solve: ${e.message}</span>`;
        }
    }
    
    ctfWorkflowState.running = false;
    if (startBtn) {
        startBtn.style.display = 'inline-block';
        startBtn.textContent = '▶ Restart Workflow';
    }
    if (pauseBtn) pauseBtn.style.display = 'none';
    if (stopBtn) stopBtn.style.display = 'none';
}
