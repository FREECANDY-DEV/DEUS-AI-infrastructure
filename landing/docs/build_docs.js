const fs = require('fs');
const html = 
        <div class="glass-box glass-box-col" style="position: relative;">
            <!-- Search & Actions -->
            <div class="search-container">
                <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                <input type="text" class="search-input" id="docsSearchInput" placeholder="Search blueprints...">
            </div>
            
            <!-- Views -->
            <div id="docsGridArea" style="padding: 80px 40px 60px 40px; display: flex; flex-wrap: wrap; gap: 36px;">
                <!-- Cards will render here -->
                <button class="icon-btn" id="newDossierBtn" style="position: absolute; top: 20px; left: 20px; background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8; width: auto; padding: 6px 16px; font-weight: bold; border-radius: 6px;" onclick="openEditForm()">
                    + NEW DOSSIER
                </button>
            </div>

            <div id="blueprintView" style="display: none; padding: 40px; flex: 1; overflow-y: auto; color: #fff;">
                <button class="icon-btn" onclick="closeBlueprint()" style="margin-bottom: 20px;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg> Back
                </button>
                <button class="icon-btn" onclick="openEditForm(currentBlueprintId)" style="position: absolute; top: 40px; right: 40px; background: rgba(56,189,248,0.2); color: #38bdf8;">
                    Edit
                </button>
                
                <div style="display: flex; gap: 40px;">
                    <div style="width: 300px;">
                        <img id="bpImage" src="" style="width: 100%; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);">
                    </div>
                    <div style="flex: 1;">
                        <h1 id="bpName" style="margin-top: 0; color: #38bdf8; font-size: 32px;"></h1>
                        <p style="color: #a1a1aa; margin-bottom: 24px;"><strong>Aliases:</strong> <span id="bpAliases"></span></p>
                        
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: rgba(0,0,0,0.4); padding: 20px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.05);">
                            <div><strong>DOB/Age:</strong> <span id="bpDOB"></span></div>
                            <div><strong>Nationality:</strong> <span id="bpNationality"></span></div>
                            <div><strong>Height:</strong> <span id="bpHeight"></span></div>
                            <div><strong>Weight:</strong> <span id="bpWeight"></span></div>
                            <div><strong>Hair Color:</strong> <span id="bpHair"></span></div>
                            <div><strong>Eye Color:</strong> <span id="bpEyes"></span></div>
                            <div><strong>Occupation:</strong> <span id="bpOccupation"></span></div>
                            <div style="grid-column: span 2;"><strong>Distinguishing Marks:</strong> <span id="bpMarks"></span></div>
                        </div>
                        
                        <h3 style="margin-top: 32px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px;">Background / Bio</h3>
                        <div id="bpBio" style="line-height: 1.6; color: #e4e4e7;"></div>
                    </div>
                </div>
            </div>

            <!-- Edit Form -->
            <div id="editView" style="display: none; padding: 40px; flex: 1; overflow-y: auto; color: #fff;">
                <h2 id="editTitle">New Dossier</h2>
                <div style="display: flex; flex-direction: column; gap: 16px; max-width: 600px;">
                    <input type="text" id="editName" placeholder="Full Name" class="search-input" style="padding-left: 12px;">
                    <input type="text" id="editAliases" placeholder="Aliases" class="search-input" style="padding-left: 12px;">
                    <div style="display: flex; gap: 16px;">
                        <input type="text" id="editDOB" placeholder="DOB/Age" class="search-input" style="padding-left: 12px;">
                        <input type="text" id="editNationality" placeholder="Nationality" class="search-input" style="padding-left: 12px;">
                    </div>
                    <div style="display: flex; gap: 16px;">
                        <input type="text" id="editHeight" placeholder="Height" class="search-input" style="padding-left: 12px;">
                        <input type="text" id="editWeight" placeholder="Weight" class="search-input" style="padding-left: 12px;">
                    </div>
                    <div style="display: flex; gap: 16px;">
                        <input type="text" id="editHair" placeholder="Hair Color" class="search-input" style="padding-left: 12px;">
                        <input type="text" id="editEyes" placeholder="Eye Color" class="search-input" style="padding-left: 12px;">
                    </div>
                    <input type="text" id="editOccupation" placeholder="Occupation" class="search-input" style="padding-left: 12px;">
                    <input type="text" id="editMarks" placeholder="Distinguishing Marks" class="search-input" style="padding-left: 12px;">
                    <textarea id="editBio" placeholder="Background / Bio" class="search-input" style="padding-left: 12px; height: 150px; resize: vertical;"></textarea>
                    
                    <div>
                        <label style="display: block; margin-bottom: 8px;">Profile Image</label>
                        <input type="file" id="editImageFile" accept="image/*" style="margin-bottom: 8px;">
                        <img id="editImagePreview" style="max-width: 200px; display: none; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);">
                        <input type="hidden" id="editImageBase64">
                    </div>

                    <div style="display: flex; gap: 16px; margin-top: 20px;">
                        <button onclick="saveBlueprint()" class="icon-btn" style="background: rgba(56, 189, 248, 0.2); color: #38bdf8; padding: 8px 24px; width: auto; border-radius: 6px;">Save Dossier</button>
                        <button onclick="cancelEdit()" class="icon-btn" style="padding: 8px 24px; width: auto; border-radius: 6px;">Cancel</button>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Eye Animation Logic -->
    <script src="bgEye.js"></script>
    <script>
        // Noise effect
        const canvas = document.getElementById( noiseCanvas);
        const ctx = canvas.getContext(2d);
        function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
        window.addEventListener(resize, resize); resize();
        function drawNoise() {
            const w = canvas.width, h = canvas.height;
            const imgData = ctx.createImageData(w, h);
            const data = imgData.data;
            for(let i=0; i<data.length; i+=4) {
                const val = Math.random() * 255;
                data[i] = val; data[i+1] = val; data[i+2] = val; data[i+3] = 40;
            }
            ctx.putImageData(imgData, 0, 0);
            requestAnimationFrame(drawNoise);
        }
        drawNoise();

        // DOCS Data Logic
        let docsData = JSON.parse(localStorage.getItem('deus_docs_data')) || { blueprints: [] };
        function saveDocsData() {
            localStorage.setItem('deus_docs_data', JSON.stringify(docsData));
        }

        let currentBlueprintId = null;
        let searchQuery = '';

        document.getElementById('docsSearchInput').addEventListener('input', (e) => {
            searchQuery = e.target.value.toLowerCase();
            renderDocsGrid();
        });

        // Image file to Base64
        document.getElementById('editImageFile').addEventListener('change', function(e) {
            const file = e.target.files[0];
            if(!file) return;
            const reader = new FileReader();
            reader.onload = function(event) {
                document.getElementById('editImageBase64').value = event.target.result;
                const preview = document.getElementById('editImagePreview');
                preview.src = event.target.result;
                preview.style.display = 'block';
            };
            reader.readAsDataURL(file);
        });

        function renderDocsGrid() {
            const gridArea = document.getElementById('docsGridArea');
            // clear old cards but keep the new dossier button
            Array.from(gridArea.children).forEach(child => {
                if(child.id !== 'newDossierBtn') child.remove();
            });

            docsData.blueprints.forEach(bp => {
                if (searchQuery && !bp.name.toLowerCase().includes(searchQuery) && !(bp.aliases||'').toLowerCase().includes(searchQuery)) return;

                const card = document.createElement('div');
                card.style.cssText = 
                    width: 200px;
                    background: rgba(10, 10, 15, 0.6);
                    border: 1px solid rgba(255,255,255,0.1);
                    border-radius: 8px;
                    padding: 12px;
                    cursor: pointer;
                    transition: transform 0.2s, background 0.2s;
                    display: flex; flex-direction: column; align-items: center;
                ;
                card.onmouseover = () => { card.style.transform = 'translateY(-4px)'; card.style.background = 'rgba(20, 20, 25, 0.8)'; };
                card.onmouseout = () => { card.style.transform = 'translateY(0)'; card.style.background = 'rgba(10, 10, 15, 0.6)'; };
                card.onclick = () => openBlueprint(bp.id);

                const img = document.createElement('div');
                img.style.cssText = \width: 100%; height: 220px; background-image: url('\'); background-size: cover; background-position: center; border-radius: 6px; margin-bottom: 12px; border: 1px solid rgba(255,255,255,0.05); background-color: rgba(0,0,0,0.5);\;
                
                const name = document.createElement('div');
                name.style.cssText = 'color: #38bdf8; font-weight: bold; font-size: 16px; text-align: center; margin-bottom: 4px;';
                name.textContent = bp.name || 'UNKNOWN';

                const occ = document.createElement('div');
                occ.style.cssText = 'color: #a1a1aa; font-size: 11px; text-align: center;';
                occ.textContent = bp.occupation || 'N/A';

                card.appendChild(img);
                card.appendChild(name);
                card.appendChild(occ);
                gridArea.appendChild(card);
            });
        }

        function openEditForm(id = null) {
            currentBlueprintId = id;
            document.getElementById('docsGridArea').style.display = 'none';
            document.getElementById('blueprintView').style.display = 'none';
            document.getElementById('editView').style.display = 'block';

            const title = document.getElementById('editTitle');
            const preview = document.getElementById('editImagePreview');
            
            if (id) {
                const bp = docsData.blueprints.find(b => b.id === id);
                title.textContent = 'Edit Dossier';
                document.getElementById('editName').value = bp.name || '';
                document.getElementById('editAliases').value = bp.aliases || '';
                document.getElementById('editDOB').value = bp.dob || '';
                document.getElementById('editNationality').value = bp.nationality || '';
                document.getElementById('editHeight').value = bp.height || '';
                document.getElementById('editWeight').value = bp.weight || '';
                document.getElementById('editHair').value = bp.hair || '';
                document.getElementById('editEyes').value = bp.eyes || '';
                document.getElementById('editOccupation').value = bp.occupation || '';
                document.getElementById('editMarks').value = bp.marks || '';
                document.getElementById('editBio').value = bp.bio || '';
                document.getElementById('editImageBase64').value = bp.profileImage || '';
                if(bp.profileImage) {
                    preview.src = bp.profileImage;
                    preview.style.display = 'block';
                } else {
                    preview.style.display = 'none';
                }
            } else {
                title.textContent = 'New Dossier';
                document.querySelectorAll('#editView input[type=text], #editView textarea, #editView input[type=hidden]').forEach(el => el.value = '');
                document.getElementById('editImageFile').value = '';
                preview.style.display = 'none';
            }
        }

        function cancelEdit() {
            document.getElementById('editView').style.display = 'none';
            if (currentBlueprintId) {
                openBlueprint(currentBlueprintId);
            } else {
                document.getElementById('docsGridArea').style.display = 'flex';
            }
        }

        function saveBlueprint() {
            const bp = {
                id: currentBlueprintId || 'bp_' + Date.now(),
                name: document.getElementById('editName').value,
                aliases: document.getElementById('editAliases').value,
                dob: document.getElementById('editDOB').value,
                nationality: document.getElementById('editNationality').value,
                height: document.getElementById('editHeight').value,
                weight: document.getElementById('editWeight').value,
                hair: document.getElementById('editHair').value,
                eyes: document.getElementById('editEyes').value,
                occupation: document.getElementById('editOccupation').value,
                marks: document.getElementById('editMarks').value,
                bio: document.getElementById('editBio').value,
                profileImage: document.getElementById('editImageBase64').value
            };

            if (currentBlueprintId) {
                const idx = docsData.blueprints.findIndex(b => b.id === currentBlueprintId);
                if(idx > -1) docsData.blueprints[idx] = bp;
            } else {
                docsData.blueprints.push(bp);
            }

            saveDocsData();
            openBlueprint(bp.id);
        }

        function openBlueprint(id) {
            currentBlueprintId = id;
            const bp = docsData.blueprints.find(b => b.id === id);
            if(!bp) return;

            document.getElementById('docsGridArea').style.display = 'none';
            document.getElementById('editView').style.display = 'none';
            document.getElementById('blueprintView').style.display = 'block';

            document.getElementById('bpImage').src = bp.profileImage || '';
            document.getElementById('bpName').textContent = bp.name || 'UNKNOWN';
            document.getElementById('bpAliases').textContent = bp.aliases || 'None';
            document.getElementById('bpDOB').textContent = bp.dob || 'Unknown';
            document.getElementById('bpNationality').textContent = bp.nationality || 'Unknown';
            document.getElementById('bpHeight').textContent = bp.height || 'Unknown';
            document.getElementById('bpWeight').textContent = bp.weight || 'Unknown';
            document.getElementById('bpHair').textContent = bp.hair || 'Unknown';
            document.getElementById('bpEyes').textContent = bp.eyes || 'Unknown';
            document.getElementById('bpOccupation').textContent = bp.occupation || 'Unknown';
            document.getElementById('bpMarks').textContent = bp.marks || 'None';
            document.getElementById('bpBio').textContent = bp.bio || 'No background information available.';
        }

        function closeBlueprint() {
            currentBlueprintId = null;
            document.getElementById('blueprintView').style.display = 'none';
            document.getElementById('docsGridArea').style.display = 'flex';
            renderDocsGrid();
        }

        // Init
        document.querySelector('.nav-tab[onclick*=notebook.html]').classList.remove('active');
        document.querySelector('.nav-tab[onclick*=docs.html]').classList.add('active');
        renderDocsGrid();
    </script>
</body>
</html>

fs.appendFileSync('c:\\Users\\emilt\\Downloads\\Agent Code Editor\\Agent Code Editor\\landing\\docs_new.html', html);
