const noiseCanvas = document.getElementById('noiseCanvas');
        const noiseCtx = noiseCanvas.getContext('2d');
        const noiseTiles = [];
        const metalNoiseTiles = [];
        const tileSize = 256;
        let noiseFrame = 0;
        let noiseTick = 0;

        for (let i = 0; i < 8; i++) {
            const tile = document.createElement('canvas');
            tile.width = tileSize;
            tile.height = tileSize;
            const tileCtx = tile.getContext('2d');
            const imgData = tileCtx.createImageData(tileSize, tileSize);
            for (let j = 0; j < imgData.data.length; j += 4) {
                const isNoise = Math.random() < 0.35;
                const val = isNoise ? Math.random() * 85 + 35 : Math.random() * 15;
                imgData.data[j] = val;
                imgData.data[j+1] = val;
                imgData.data[j+2] = val;
                imgData.data[j+3] = 255;
            }
            tileCtx.putImageData(imgData, 0, 0);
            noiseTiles.push(tile);
        }

        for (let i = 0; i < 4; i++) {
            const tile = document.createElement('canvas');
            tile.width = tileSize;
            tile.height = tileSize;
            const tileCtx = tile.getContext('2d');
            const imgData = tileCtx.createImageData(tileSize, tileSize);
            for (let j = 0; j < imgData.data.length; j += 4) {
                let val = 128;
                if (Math.random() < 0.20) {
                    val = Math.random() < 0.5 ? Math.random() * 50 : 205 + Math.random() * 50;
                } else {
                    val = 112 + Math.random() * 32;
                }
                imgData.data[j] = val;
                imgData.data[j+1] = val;
                imgData.data[j+2] = val;
                imgData.data[j+3] = 255;
            }
            tileCtx.putImageData(imgData, 0, 0);
            metalNoiseTiles.push(tile);
        }

        const drawAsciiPattern = (ctx, asciiStr, x, y, size = 10, color = 'rgba(255, 255, 255, 0.45)') => {
            ctx.font = `bold ${size}px monospace`;
            ctx.fillStyle = color;
            const lines = asciiStr.split('\n');
            let currentY = y;
            for (let line of lines) {
                ctx.fillText(line, x, currentY);
                currentY += size * 1.1;
            }
        };

        const updateNoiseBackground = () => {
            if (document.body.classList.contains('chat-collapse-flip')) return;
            if (noiseCanvas.width !== window.innerWidth || noiseCanvas.height !== window.innerHeight) {
                noiseCanvas.width = window.innerWidth;
                noiseCanvas.height = window.innerHeight;
            }
            noiseTick++;
            if (noiseTick % 3 === 0) {
                noiseFrame = (noiseFrame + 1) % noiseTiles.length;
                const currentTile = noiseTiles[noiseFrame];
                const pattern = noiseCtx.createPattern(currentTile, 'repeat');
                noiseCtx.fillStyle = pattern;
                noiseCtx.fillRect(0, 0, noiseCanvas.width, noiseCanvas.height);
                
                // Mask and clear pattern using the DEUS text variants (denser, shown on main page / free view too)
                if (typeof asciiVariants !== 'undefined' && asciiVariants.length > 0) {
                    const prevGCO = noiseCtx.globalCompositeOperation;
                    noiseCtx.globalCompositeOperation = 'source-over';
                    
                    const variant1 = asciiVariants[14] || asciiVariants[0];
                    const variant2 = asciiVariants[17] || asciiVariants[0];
                    
                    const cellWidth = 240;
                    const cellHeight = 100;
                    
                    for (let xOffset = -50; xOffset < noiseCanvas.width + cellWidth; xOffset += cellWidth) {
                        for (let yOffset = -50; yOffset < noiseCanvas.height + cellHeight; yOffset += cellHeight) {
                            const useFirst = (Math.floor(xOffset / cellWidth) + Math.floor(yOffset / cellHeight)) % 2 === 0;
                            const variant = useFirst ? variant1 : variant2;
                            drawAsciiPattern(noiseCtx, variant, xOffset, yOffset, 6, 'rgba(255, 255, 255, 0.45)');
                        }
                    }
                    noiseCtx.globalCompositeOperation = prevGCO;
                }
            }
        };

        const liquidNoiseCanvas = document.createElement('canvas');
        liquidNoiseCanvas.width = 512;
        liquidNoiseCanvas.height = 512;
        const lnCtx = liquidNoiseCanvas.getContext('2d');
        lnCtx.fillStyle = '#808080';
        lnCtx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 1200; i++) {
            let x = Math.random() * 512;
            let y = Math.random() * 512;
            let length = 40 + Math.random() * 80;
            let width = 3 + Math.random() * 12;
            let alpha = 0.05 + Math.random() * 0.12;
            let isBright = Math.random() > 0.45;
            let colorVal = isBright ? 255 : 0;
            lnCtx.strokeStyle = `rgba(${colorVal}, ${colorVal}, ${colorVal}, ${alpha})`;
            lnCtx.lineWidth = width;
            lnCtx.lineCap = 'round';
            lnCtx.beginPath();
            lnCtx.moveTo(x, y);
            let cp1x = x + length * 0.33;
            let cp1y = y + Math.sin(i * 0.1) * 16;
            let cp2x = x + length * 0.66;
            let cp2y = y - Math.sin(i * 0.1) * 16;
            let destX = x + length;
            let destY = y + Math.cos(i * 0.1) * 6;
            lnCtx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, destX, destY);
            lnCtx.stroke();
            lnCtx.beginPath();
            lnCtx.moveTo(x - 512, y);
            lnCtx.bezierCurveTo(cp1x - 512, cp1y, cp2x - 512, cp2y, destX - 512, destY);
            lnCtx.stroke();
            lnCtx.beginPath();
            lnCtx.moveTo(x, y - 512);
            lnCtx.bezierCurveTo(cp1x, cp1y - 512, cp2x, cp2y - 512, destX, destY - 512);
            lnCtx.stroke();
        }
        const blurCanvas = document.createElement('canvas');
        blurCanvas.width = 512;
        blurCanvas.height = 512;
        const blurCtx = blurCanvas.getContext('2d');
        blurCtx.filter = 'blur(6px)';
        blurCtx.drawImage(liquidNoiseCanvas, 0, 0);
        lnCtx.clearRect(0, 0, 512, 512);
        lnCtx.drawImage(blurCanvas, 0, 0);

        const liquidNoiseCanvas2 = document.createElement('canvas');
        liquidNoiseCanvas2.width = 512;
        liquidNoiseCanvas2.height = 512;
        const lnCtx2 = liquidNoiseCanvas2.getContext('2d');
        lnCtx2.fillStyle = '#808080';
        lnCtx2.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 900; i++) {
            let x = Math.random() * 512;
            let y = Math.random() * 512;
            let length = 50 + Math.random() * 90;
            let width = 2 + Math.random() * 9;
            let alpha = 0.04 + Math.random() * 0.10;
            let isBright = Math.random() > 0.5;
            let colorVal = isBright ? 245 : 10;
            lnCtx2.strokeStyle = `rgba(${colorVal}, ${colorVal}, ${colorVal}, ${alpha})`;
            lnCtx2.lineWidth = width;
            lnCtx2.lineCap = 'round';
            lnCtx2.beginPath();
            lnCtx2.moveTo(x, y);
            let cp1x = x + Math.cos(i * 0.08) * 15;
            let cp1y = y + length * 0.33;
            let cp2x = x - Math.cos(i * 0.08) * 15;
            let cp2y = y + length * 0.66;
            let destX = x + Math.sin(i * 0.08) * 5;
            let destY = y + length;
            lnCtx2.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, destX, destY);
            lnCtx2.stroke();
            lnCtx2.beginPath();
            lnCtx2.moveTo(x - 512, y);
            lnCtx2.bezierCurveTo(cp1x - 512, cp1y, cp2x - 512, cp2y, destX - 512, destY);
            lnCtx2.stroke();
            lnCtx2.beginPath();
            lnCtx2.moveTo(x, y - 512);
            lnCtx2.bezierCurveTo(cp1x, cp1y - 512, cp2x, cp2y - 512, destX, destY - 512);
            lnCtx2.stroke();
        }
        const blurCanvas2 = document.createElement('canvas');
        blurCanvas2.width = 512;
        blurCanvas2.height = 512;
        const blurCtx2 = blurCanvas2.getContext('2d');
        blurCtx2.filter = 'blur(5px)';
        blurCtx2.drawImage(liquidNoiseCanvas2, 0, 0);
        lnCtx2.clearRect(0, 0, 512, 512);
        lnCtx2.drawImage(blurCanvas2, 0, 0);

        class Droplet {
            constructor(baseRadius) {
                this.angle = Math.random() * 2 * Math.PI;
                this.dist = Math.random() * (baseRadius * 1.6 - baseRadius * 1.1) + baseRadius * 1.1;
                this.base_dist = this.dist;
                this.size = Math.random() * (16 - 6) + 6;
                this.base_size = this.size;
                this.speed = Math.random() * 0.01 - 0.005;
                this.phase = Math.random() * Math.PI * 2;
                this.state = "outside";
                this.state_timer = Math.random() * 1.4 + 0.8;
                this.surface_bias = Math.random() * 0.16 - 0.08;
                this.merge = 0.0;
                this.offsetX = 0;
                this.offsetY = 0;
                this.vx = 0;
                this.vy = 0;
            }
            update(time_step, surface_radius, wThink, wDisc, wNormal, fatigue) {
                let speed_mult = wDisc * 3.0 + wNormal * (1.0 - fatigue * 0.5) + wThink * 1.0;
                this.angle += (this.speed + Math.sin(time_step * 0.6 + this.phase) * 0.0012) * speed_mult;
                this.state_timer -= 0.025;
                if (this.state_timer <= 0) {
                    this.state = this.state === "outside" ? "inside" : "outside";
                    this.state_timer = Math.random() * 1.5 + 0.9;
                }
                let target_dist = this.base_dist;
                let target_size = this.base_size;
                if (this.state === "inside") {
                    target_dist = Math.max(8, surface_radius * (0.84 + this.surface_bias));
                    target_size = this.base_size * 0.82;
                    this.merge = Math.min(1.0, this.merge + 0.08);
                } else {
                    let float_dist = wDisc * 12 + (wThink + wNormal) * 8;
                    target_dist = this.base_dist + Math.sin(time_step * 1.2 + this.phase) * float_dist + Math.cos(time_step * 0.6 + this.phase * 1.4) * 4;
                    target_size = this.base_size;
                    this.merge = Math.max(0.0, this.merge - 0.08);
                }
                this.dist += (target_dist - this.dist) * 0.07 * (1 - wThink);
                this.size += (target_size - this.size) * 0.08;
                if (wThink > 0.001) {
                    this.dist -= 3.8 * wThink;
                    let absorption_threshold = this.base_dist * 0.7;
                    if (this.dist < absorption_threshold) {
                        let shrinkTarget = Math.max(0.1, this.base_size * (this.dist / absorption_threshold));
                        this.size += (shrinkTarget - this.size) * wThink * 0.3;
                        this.merge = Math.min(1.0, this.merge + 0.12 * wThink);
                    }
                }
                if (this.dist <= 8) {
                    this.dist = this.base_dist * (1.3 + Math.random() * 0.4);
                    this.angle = Math.random() * Math.PI * 2;
                    this.size = this.base_size;
                    this.merge = 0.0;
                }
                this.offsetX += this.vx;
                this.offsetY += this.vy;
                this.vx *= (0.84 * wDisc);
                this.vy *= (0.84 * wDisc);
                this.vx += (0 - this.offsetX) * (0.035 * wDisc);
                this.vy += (0 - this.offsetY) * (0.035 * wDisc);
                this.offsetX += (0 - this.offsetX) * (0.15 * (1 - wDisc));
                this.offsetY += (0 - this.offsetY) * (0.15 * (1 - wDisc));
            }
        }

        class LocalizedWavePulse {
            constructor(baseRadius) {
                this.baseRadius = baseRadius;
                this.reset();
                this.age = Math.random();
            }
            reset() {
                this.angle = Math.random() * Math.PI * 2;
                this.spread = 0.3 + Math.random() * 1.0; 
                this.speed = 0.008 + Math.random() * 0.015;
                this.maxRadius = this.baseRadius * (1.1 + Math.random() * 1.1);
                this.age = 0; 
                this.lineWidth = 3 + Math.random() * 8;
                this.wobbleFreq = 3 + Math.floor(Math.random() * 5);
                this.wobbleAmp = 5 + Math.random() * 9;
            }
            update(wThink, wDisc, wNormal) {
                let speedMult = wThink * 2.5 + wDisc * 1.8 + wNormal * 1.0;
                let direction = 1 - 2 * wThink;
                this.age += this.speed * speedMult * direction;
                if (this.age >= 1.0) {
                    this.reset();
                    this.age = 0.01;
                } else if (this.age <= 0.0) {
                    this.reset();
                    this.age = 0.99;
                }
            }
            draw(ctx, center, time_step) {
                let currentR = this.maxRadius * this.age;
                let alpha = Math.sin(this.age * Math.PI); 
                ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 * alpha})`;
                ctx.lineWidth = this.lineWidth;
                ctx.lineCap = 'round';
                ctx.beginPath();
                let startAng = this.angle - this.spread / 2;
                let endAng = this.angle + this.spread / 2;
                let steps = 30; 
                for (let i = 0; i <= steps; i++) {
                    let a = startAng + (endAng - startAng) * (i / steps);
                    let wobble = Math.sin(a * this.wobbleFreq - time_step * 5.0) * this.wobbleAmp * (0.3 + this.age * 0.7);
                    wobble += Math.cos(a * 12 + time_step * 2.5) * 3; 
                    let finalR = Math.max(5, currentR + wobble);
                    let x = center.x + Math.cos(a) * finalR;
                    let y = center.y + Math.sin(a) * finalR;
                    if (i === 0) {
                        ctx.moveTo(x, y);
                    } else {
                        ctx.lineTo(x, y);
                    }
                }
                ctx.stroke();
            }
        }

        const canvas = document.getElementById('eyeCanvas');
        const ctx = canvas.getContext('2d');
        const normalBtn = document.getElementById('normalBtn');
        const thinkingBtn = document.getElementById('thinkingBtn');
        const disconnectedBtn = document.getElementById('disconnectedBtn');
        const cameraBtn = document.getElementById('cameraBtn');
        const fatigueSlider = document.getElementById('fatigueSlider');
        const fatigueValueDisplay = document.getElementById('fatigueValue');

        const size = 512;
        const liquidScale = 0.24;

        const n = 90;
        const base_radius = size * liquidScale;
        const angles = Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n);
        const radii = Array(n).fill(base_radius);
        const velocities = Array(n).fill(0.0);

        const center = { x: size / 2, y: size / 2 };
        let eye_center = { x: size / 2, y: size / 2 };
        let liquid_center = { x: size / 2, y: size / 2 };

        const droplets = Array.from({ length: 11 }, () => new Droplet(base_radius));
        const wavePulses = Array.from({ length: 10 }, () => new LocalizedWavePulse(base_radius));

        let time_step = 0.0;
        const k = 0.018;
        const neighbor_k = 0.08;
        const damping = 0.22;

        const eye_radius = Math.max(40, size * 0.10);
        const iris_radius = Math.max(24, eye_radius * 0.55);
        const pupil_radius = Math.max(10, iris_radius * 0.40);

        let globalMouse = { x: size / 2, y: size / 2 };
        let blink_timer = Math.random() * 3 + 2;
        let blink_progress = 0.0;
        let blink_state = "idle";
        let currentMode = "disconnected";
        let previousMode = "disconnected";
        let modeBlendT = 1.0; 
        
        let targetEyeX = window.innerWidth / 2;
        let targetEyeY = window.innerHeight / 2;
        let currentEyeX = targetEyeX;
        let currentEyeY = targetEyeY;
        let particleOffsetX = 0;
        let particleOffsetY = 0;
        const MODE_TRANSITION_STEP = 0.045; 
        let isCameraActive = false;
        let cameraStream = null;
        let videoElement = null;
        let pupilScaleTarget = 1.0;
        let pupilScaleCurrent = 1.0;
        let pupilTimer = 0;
        let isSpeaking = false;
        let speechPulseEnergy = 0;
        let speechPulseTarget = 0;

        // LIQUID DRAG STATE
        let isDraggingLiquid = false;
        let isLiquidReturning = false;
        let liquidDragOriginX = 0;
        let liquidDragOriginY = 0;
        let liquidDragDropX = 0;
        let liquidDragDropY = 0;
        let liquidDropVelocityX = 0;
        let liquidDropVelocityY = 0;
        let liquidDropRadius = 15;
        let liquidOriginRadius = 18;
        let liquidDragCanvasContext = null;

        const liquidOverlay = document.getElementById('liquidOverlayCanvas');
        if (liquidOverlay) {
            liquidOverlay.width = window.innerWidth;
            liquidOverlay.height = window.innerHeight;
            liquidDragCanvasContext = liquidOverlay.getContext('2d');
        }

        window.addEventListener('resize', () => {
            const overlay = document.getElementById('liquidOverlayCanvas');
            if (overlay) {
                overlay.width = window.innerWidth;
                overlay.height = window.innerHeight;
            }

            // Keep sticky notes within bounds when screen shrinks
            const renderedNotes = document.querySelectorAll('.sticky-note');
            renderedNotes.forEach(noteEl => {
                const rect = noteEl.getBoundingClientRect();
                let newX = rect.left;
                let newY = rect.top;
                let changed = false;

                if (rect.right > window.innerWidth) {
                    newX = Math.max(10, window.innerWidth - rect.width - 10);
                    changed = true;
                }
                if (rect.bottom > window.innerHeight) {
                    newY = Math.max(10, window.innerHeight - rect.height - 10);
                    changed = true;
                }
                
                if (changed) {
                    // Update DOM
                    noteEl.style.left = `${newX}px`;
                    noteEl.style.top = `${newY}px`;
                    
                    // Update Data (convert back to percentages to persist correctly)
                    const id = noteEl.id.replace('note-', '');
                    const noteObj = stickyNotes.find(n => String(n.id) === id);
                    if (noteObj) {
                        noteObj.x = (newX / window.innerWidth) * 100;
                        noteObj.y = (newY / window.innerHeight) * 100;
                        saveStickyNotesToStorage();
                    }
                }
            });

            if (isIntroMode) {
            }
        });

        document.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const target = e.target.closest('.ai-profile-avatar-wrapper, .ai-avatar-container');
            if (target) {
                e.preventDefault();
                const rect = target.getBoundingClientRect();
                liquidDragOriginX = rect.left + rect.width / 2;
                liquidDragOriginY = rect.top + rect.height / 2;
                liquidDragDropX = e.clientX;
                liquidDragDropY = e.clientY;
                liquidDropVelocityX = 0;
                liquidDropVelocityY = 0;
                isDraggingLiquid = true;
                isLiquidReturning = false;
                target.setPointerCapture(e.pointerId);
            }
        });

        document.addEventListener('pointermove', (e) => {
            if (isDraggingLiquid) {
                liquidDragDropX = e.clientX;
                liquidDragDropY = e.clientY;
            }
        });

        document.addEventListener('pointerup', (e) => {
            if (isDraggingLiquid) {
                isDraggingLiquid = false;
                isLiquidReturning = true;
                if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) {
                    e.target.releasePointerCapture(e.pointerId);
                }
            }
        });
        let speechTalkEnergy = 0;
        let speechClockOffset = 0;
        let speechWordsPerSec = 2.2;
        let speechWaveIndex = 0;

        const triggerSpeechWave = () => {
            const pulse = wavePulses[speechWaveIndex % wavePulses.length];
            pulse.reset();
            pulse.age = 0.01;
            pulse.lineWidth = 4 + Math.random() * 5;
            pulse.spread = 0.9 + Math.random() * 1.4;
            speechWaveIndex++;
            speechPulseTarget = 1.2;
            
            if (typeof velocities !== 'undefined' && typeof n !== 'undefined') {
                for (let i = 0; i < n; i++) {
                    velocities[i] += Math.sin(i * 0.4) * 0.35;
                }
            }
        };
        fatigueSlider.disabled = true;
        const aiFatigueDisplay = document.getElementById('aiFatigueDisplay');
        setInterval(() => {
            const d = new Date();
            const time = d.getHours() + d.getMinutes() / 60;
            let f = 0;
            if (time >= 6 && time < 24) {
                f = (time - 6) / 18;
            } else {
                f = 1.0;
            }
            const currentFatigue = Math.round(f * 100);
            fatigueSlider.value = currentFatigue;
            fatigueValueDisplay.innerText = `${currentFatigue}% (Auto)`;
            if (aiFatigueDisplay) aiFatigueDisplay.innerText = `Fatigue: ${currentFatigue}%`;
        }, 1000);

        const settingsToggleBtn = document.getElementById('settingsToggleBtn');
        const settingsPanel = document.getElementById('settingsPanel');
        const settingsCloseBtn = document.getElementById('settingsCloseBtn');
        
        const pluginsToggleBtn = document.getElementById('pluginsToggleBtn');
        const pluginsPanel = document.getElementById('pluginsPanel');
        const pluginsCloseBtn = document.getElementById('pluginsCloseBtn');
        const pluginFinanceToggle = document.getElementById('pluginFinanceToggle');
        const pluginFinanceInfoBtn = document.getElementById('pluginFinanceInfoBtn');
        const pluginFinanceInfoPanel = document.getElementById('pluginFinanceInfoPanel');
        const SMALL_VIEW_EYE_TOP_RATIO = 0.19;
        const SMALL_VIEW_LAYOUT = {
            chatTop: '33%',
            chatTopPrimed: '46%',
            chatTopIncognito: '40%',
            chatTopIncognitoPrimed: '52%',
        };

        // Load plugin states
        let enabledPlugins = [];
        try {
            const savedPlugins = localStorage.getItem('deus_plugins');
            if (savedPlugins) {
                enabledPlugins = JSON.parse(savedPlugins);
                if (enabledPlugins.includes('finance')) {
                    pluginFinanceToggle.checked = true;
                }
            }
        } catch (e) { console.error('Error loading plugins state', e); }

        pluginFinanceToggle.addEventListener('change', (e) => {
            if (e.target.checked) {
                if (!enabledPlugins.includes('finance')) enabledPlugins.push('finance');
            } else {
                enabledPlugins = enabledPlugins.filter(p => p !== 'finance');
            }
            localStorage.setItem('deus_plugins', JSON.stringify(enabledPlugins));
            if (typeof renderCapabilityTags === 'function') renderCapabilityTags();
        });

        const toggleSettingsPanel = (forceState) => {
            const shouldOpen = forceState !== undefined ? forceState : !settingsPanel.classList.contains('open');
            if (shouldOpen) togglePluginsPanel(false); // close plugins if opening settings
            settingsPanel.classList.toggle('open', shouldOpen);
            settingsToggleBtn.classList.toggle('active', shouldOpen);
        };
        settingsToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleSettingsPanel(); });
        settingsCloseBtn.addEventListener('click', () => toggleSettingsPanel(false));
        
        const togglePluginsPanel = (forceState) => {
            const shouldOpen = forceState !== undefined ? forceState : !pluginsPanel.classList.contains('open');
            if (shouldOpen) {
                toggleSettingsPanel(false);
                if (typeof deusHistoryOpen !== 'undefined' && deusHistoryOpen) {
                    deusHistoryOpen = false;
                    deusStorage.setItem('deus_history_open', '0');
                    if (typeof updateStickyNotesVisibility === 'function') updateStickyNotesVisibility();
                }
            }
            pluginsPanel.classList.toggle('open', shouldOpen);
            pluginsToggleBtn.classList.toggle('active', shouldOpen);
        };
        pluginsToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); togglePluginsPanel(); });
        pluginsCloseBtn.addEventListener('click', () => togglePluginsPanel(false));
        if (pluginFinanceInfoBtn && pluginFinanceInfoPanel) {
            pluginFinanceInfoBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = pluginFinanceInfoPanel.classList.toggle('open');
                pluginFinanceInfoBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            });
        }

        document.addEventListener('click', (e) => {
            if (settingsPanel.classList.contains('open') && !settingsPanel.contains(e.target) && e.target !== settingsToggleBtn) {
                toggleSettingsPanel(false);
            }
            if (pluginsPanel.classList.contains('open') && !pluginsPanel.contains(e.target) && e.target !== pluginsToggleBtn) {
                togglePluginsPanel(false);
            }
        });

        let previousPreviewMode = "disconnected";
        let currentPreviewMode = "disconnected";
        let previewModeBlendT = 1.0;
        let previewWNormal = 0, previewWThink = 0, previewWDisc = 1;

        const updatePreviewButtons = (activeBtn) => {
            [normalBtn, thinkingBtn, disconnectedBtn].forEach(btn => { if (btn) btn.classList.remove('active'); });
            if (activeBtn) activeBtn.classList.add('active');
        };

        const setPreviewMode = (mode, btn) => {
            if (mode !== currentPreviewMode) { previousPreviewMode = currentPreviewMode; previewModeBlendT = 0; }
            currentPreviewMode = mode; updatePreviewButtons(btn);
        };

        const updateButtons = (activeBtn) => {
            // No longer used to control settings panel buttons
        };
        normalBtn.addEventListener('click', () => setPreviewMode("normal", normalBtn));
        thinkingBtn.addEventListener('click', () => setPreviewMode("thinking", thinkingBtn));
        disconnectedBtn.addEventListener('click', () => setPreviewMode("disconnected", disconnectedBtn));
        cameraBtn.addEventListener('click', async () => {
            if (isCameraActive) {
                if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
                cameraStream = null; isCameraActive = false;
                cameraBtn.classList.remove('active'); cameraBtn.innerText = "Enable Camera";
            } else {
                try {
                    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { width: 512, height: 512 } });
                    if (!videoElement) {
                        videoElement = document.createElement('video');
                        videoElement.autoplay = true; videoElement.playsInline = true; videoElement.muted = true;
                    }
                    videoElement.srcObject = cameraStream;
                    videoElement.onloadedmetadata = () => videoElement.play();
                    isCameraActive = true; cameraBtn.classList.add('active'); cameraBtn.innerText = "Disable Camera";
                } catch (err) {
                    console.error("Camera error:", err);
                    const originalText = cameraBtn.innerText;
                    cameraBtn.innerText = "Denied / No Camera";
                    cameraBtn.style.borderColor = "#ef4444"; cameraBtn.style.color = "#ef4444";
                    setTimeout(() => { cameraBtn.innerText = originalText; cameraBtn.style.borderColor = ""; cameraBtn.style.color = ""; }, 3000);
                }
            }
        });

        const chatInput = document.getElementById('chatInput');
        const CHAT_INPUT_MIN_H = 38;
        const CHAT_INPUT_MAX_H = 160;
        const CHAT_INPUT_EXPAND_H = 50;
        const CHAT_INPUT_COLLAPSE_H = 42;
        const adjustTextareaHeight = (el = chatInput) => {
            if (!el) return;
            const row = el.closest('.chat-input-row');
            if (!row) return;

            const wasExpanded = row.classList.contains('is-expanded');
            const hasLineBreak = el.value.includes('\n');

            row.classList.add('is-expanded');
            el.style.height = 'auto';
            const fullWidthHeight = el.scrollHeight;

            let shouldExpand = hasLineBreak || fullWidthHeight > CHAT_INPUT_EXPAND_H;
            if (wasExpanded) {
                shouldExpand = hasLineBreak || fullWidthHeight > CHAT_INPUT_COLLAPSE_H;
            }

            row.classList.toggle('is-expanded', shouldExpand);

            el.style.height = 'auto';
            const nextHeight = Math.min(
                CHAT_INPUT_MAX_H,
                Math.max(CHAT_INPUT_MIN_H, el.scrollHeight)
            );
            el.style.height = `${nextHeight}px`;
        };
        const micBtn = document.getElementById('micBtn');
        const webSearchBtn = document.getElementById('webSearchBtn');
        let webSearchEnabled = false;
        const sendBtn = document.getElementById('sendBtn');
        const attachBtn = document.getElementById('attachBtn');
        const chatFileInput = document.getElementById('chatFileInput');
        const attachmentPreview = document.getElementById('attachmentPreview');
        let attachedFiles = [];
        let chatResponse = document.getElementById('chatResponse');
        const apiConfigRow = document.getElementById('apiConfigRow');
        const localConfigRow = document.getElementById('localConfigRow');
        const apiKeyInput = document.getElementById('apiKeyInput');
        const localModelSelect = document.getElementById('localModelSelect');
        const applyProviderBtn = document.getElementById('applyProviderBtn');
        const applyLocalBtn = document.getElementById('applyLocalBtn');
        const aiTreeMenu = document.getElementById('aiTreeMenu');
        const rescanLocalBtn = document.getElementById('rescanLocalBtn');
        const aiSourceStatus = document.getElementById('aiSourceStatus');

        // Safe storage wrapper — avoids crashes when browser tracking prevention blocks localStorage.
        const deusStorage = (() => {
            const mem = Object.create(null);
            let available = true;
            try {
                const probe = '__deus_storage_probe__';
                localStorage.setItem(probe, '1');
                localStorage.removeItem(probe);
            } catch (_) {
                available = false;
            }
            return {
                getItem(key) {
                    try {
                        return available ? localStorage.getItem(key) : (mem[key] ?? null);
                    } catch (_) {
                        return mem[key] ?? null;
                    }
                },
                setItem(key, value) {
                    try {
                        if (available) localStorage.setItem(key, value);
                        else mem[key] = String(value);
                    } catch (_) {
                        mem[key] = String(value);
                    }
                },
                removeItem(key) {
                    try {
                        if (available) localStorage.removeItem(key);
                    } catch (_) { /* ignore */ }
                    delete mem[key];
                }
            };
        })();

        let aiProvider = deusStorage.getItem('deus_ai_provider') || 'local';
        let aiModel = deusStorage.getItem('deus_ai_model') || '';
        
        // Live usage / allowed-models state (replaces the old mock counter).
        let showApiUsage = deusStorage.getItem('deus_show_api_usage') !== 'false'; // on by default
        let providerUsage = null; // latest /api/providers/inspect or /usage payload
        let allowedModelsByProvider = {}; // providerId -> Set of model ids from live API
        let providerIdentity = null;

        const detectProviderFromKey = (key) => {
            const k = String(key || '').trim();
            if (!k) return null;
            if (/^crsr_/i.test(k) || /^key_/i.test(k)) return 'cursor';
            if (/^sk-ant-/i.test(k)) return 'anthropic';
            if (/^gsk_/i.test(k)) return 'groq';
            if (/^AIza/i.test(k)) return 'gemini';
            if (/^sk-/i.test(k)) return aiProvider === 'deepseek' ? 'deepseek' : 'openai';
            return null;
        };

        const QUOTA_TRACKED_PROVIDERS = new Set(['cursor', 'openai', 'anthropic', 'gemini', 'groq', 'deepseek']);

        const supportsQuotaTracking = (provider, key) => {
            const p = provider || detectProviderFromKey(key);
            return Boolean(p && QUOTA_TRACKED_PROVIDERS.has(p));
        };

        const fetchProviderUsage = async (rawKey, provider) => {
            const key = String(rawKey || '').trim();
            const prov = provider || detectProviderFromKey(key) || aiProvider;
            if (!key || !supportsQuotaTracking(prov, key)) return null;
            try {
                const res = await fetch(`/api/providers/usage?provider=${encodeURIComponent(prov || '')}`, {
                    headers: { Authorization: `Bearer ${key}` }
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) return null;
                applyUsageToUi(data);
                return data;
            } catch (_) {
                return null;
            }
        };

        const recordProviderUsage = async (provider, rawKey, { model, inputTokens = 0, outputTokens = 0, totalTokens = 0 } = {}) => {
            window._lastAiResponseUsage = {
                inputTokens: Number(inputTokens) || 0,
                outputTokens: Number(outputTokens) || 0,
                totalTokens: Number(totalTokens) || (Number(inputTokens) || 0) + (Number(outputTokens) || 0),
            };
            const key = String(rawKey || '').trim();
            const prov = provider || detectProviderFromKey(key);
            if (!key || !supportsQuotaTracking(prov, key)) return null;
            try {
                const res = await fetch('/api/providers/record', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${key}`
                    },
                    body: JSON.stringify({ provider: prov, model, inputTokens, outputTokens, totalTokens, apiKey: key })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    applyUsageToUi(data);
                    if (aiTreeMenu && aiTreeMenu.innerHTML !== '') renderTreeMenu();
                }
                return data;
            } catch (_) {
                return null;
            }
        };

        const formatTokenCount = (n) => {
            const v = Number(n) || 0;
            if (v >= 1_000_000) return (v / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
            if (v >= 1_000) return (v / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
            return String(v);
        };

        const applyUsageToUi = (summary) => {
            if (!summary) return;
            providerUsage = summary;
            const meter = summary.meter || {};
            const pct = Math.min(100, Number(meter.percentUsed) || 0);
            const aiFatigueDisplay = document.getElementById('aiFatigueDisplay');
            if (aiFatigueDisplay) {
                const label = summary.plan?.label || summary.provider || 'API';
                aiFatigueDisplay.innerText = `USAGE: ${pct}% · ${label}`;
                aiFatigueDisplay.title = meter.note || 'Tracked usage for this API key';
            }
            // Soft-link eye fatigue to usage so the avatar also reflects remaining budget.
            try {
                if (typeof fatigueSlider !== 'undefined' && fatigueSlider) {
                    fatigueSlider.value = pct;
                    if (fatigueValueDisplay) fatigueValueDisplay.innerText = `${pct}% (Usage)`;
                }
            } catch (_) {}
        };

        const inspectApiKey = async (rawKey, { autoSwitch = true } = {}) => {
            const key = String(rawKey || '').trim();
            if (!key) return null;
            const detected = detectProviderFromKey(key);
            if (autoSwitch && detected && detected !== aiProvider) {
                aiProvider = detected;
                deusStorage.setItem('deus_ai_provider', aiProvider);
                apiKeys[aiProvider] = key;
                deusStorage.setItem('deus_api_key_' + aiProvider, key);
                userApiKey = key;
                treeExpandedStates[aiProvider] = true;
                treeExpandedStates.api = true;
            }
            try {
                const res = await fetch('/api/providers/inspect', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${key}`
                    },
                    body: JSON.stringify({ provider: aiProvider, apiKey: key })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    const prov = detected || aiProvider;
                    if (supportsQuotaTracking(prov, key)) {
                        await fetchProviderUsage(key, prov);
                    }
                    const statusTextEl = document.getElementById('connectionStatusText');
                    if (statusTextEl) {
                        statusTextEl.textContent = res.status === 404 ? 'USAGE ONLY' : 'KEY REJECTED';
                        statusTextEl.classList.remove('connected-text');
                        if (res.status === 404 && supportsQuotaTracking(prov, key)) {
                            statusTextEl.textContent = 'LOCAL USAGE';
                            statusTextEl.classList.add('connected-text');
                            connectionIndicator.classList.add('connected');
                            connectionIndicator.classList.remove('disconnected');
                            if (aiSourceStatus) aiSourceStatus.innerText = `Local quota tracking for ${prov} (restart backend for live model list)`;
                            updateToggleText();
                            renderTreeMenu();
                            return { provider: prov, usage: providerUsage, models: { allowed: [] } };
                        }
                    }
                    connectionIndicator.classList.remove('connected');
                    connectionIndicator.classList.add('disconnected');
                    if (aiSourceStatus) aiSourceStatus.innerText = data.error || data.message || 'Invalid API key';
                    return null;
                }

                providerIdentity = data.identity || null;
                if (data.models?.allowed?.length) {
                    const ids = data.models.allowed.map(m => (typeof m === 'string' ? m : m.id)).filter(Boolean);
                    allowedModelsByProvider[data.provider] = new Set(ids);
                    const providerObj = AI_PROVIDERS.find(p => p.id === data.provider);
                    if (providerObj) {
                        // Keep aliases expanded so UI can match selected variants.
                        const expanded = new Set(ids);
                        data.models.allowed.forEach(m => {
                            if (m && Array.isArray(m.aliases)) m.aliases.forEach(a => expanded.add(a));
                        });
                        providerObj.models = [...expanded];
                        allowedModelsByProvider[data.provider] = expanded;
                        if (!expanded.has(aiModel) && providerObj.models[0]) {
                            aiModel = providerObj.models[0];
                            deusStorage.setItem('deus_ai_model', aiModel);
                        }
                    }
                }
                if (data.usage) applyUsageToUi(data.usage);
                updateToggleText();
                updateConnectionStatus();
                renderTreeMenu();
                const who = providerIdentity?.userEmail || providerIdentity?.apiKeyName || data.provider;
                if (aiSourceStatus) {
                    aiSourceStatus.innerText = `Connected as ${who} · ${data.models?.allowed?.length || 0} allowed models`;
                }
                // Keep Pro IDE config in sync whenever a key validates.
                fetch('/api/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        defaultModel: aiModel,
                        provider: data.provider || aiProvider,
                        apiKeys: {
                            openai: apiKeys.openai || '',
                            anthropic: apiKeys.anthropic || '',
                            gemini: apiKeys.gemini || '',
                            groq: apiKeys.groq || '',
                            cursor: apiKeys.cursor || '',
                            deepseek: apiKeys.deepseek || '',
                        zai: apiKeys.zai || ''
                        }
                    })
                }).catch(() => {});
                return data;
            } catch (err) {
                console.error('inspectApiKey failed', err);
                const prov = detectProviderFromKey(key) || aiProvider;
                if (supportsQuotaTracking(prov, key)) {
                    await fetchProviderUsage(key, prov);
                }
                return null;
            }
        };
        
        let apiKeys = {
            gemini: deusStorage.getItem('deus_api_key_gemini') || "",
            openai: deusStorage.getItem('deus_api_key_openai') || "",
            anthropic: deusStorage.getItem('deus_api_key_anthropic') || "",
            groq: deusStorage.getItem('deus_api_key_groq') || "",
            deepseek: deusStorage.getItem('deus_api_key_deepseek') || "",
            cursor: deusStorage.getItem('deus_api_key_cursor') || "",
            zai: deusStorage.getItem('deus_api_key_zai') || ""
        };
        let userApiKey = apiKeys[aiProvider] || "";
        
        // Populate inputs on load
        if (apiKeyInput) apiKeyInput.value = userApiKey;
        if (localModelSelect) localModelSelect.value = deusStorage.getItem('deus_local_model_index') || "";
        
        const iconWrench = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>`;
        const iconGlobe = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
        const iconImage = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
        const iconCode = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`;
        const iconText = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="21" y1="6" x2="3" y2="6"></line><line x1="15" y1="12" x2="3" y2="12"></line><line x1="17" y1="18" x2="3" y2="18"></line></svg>`;
        const iconVideo = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>`;
        const iconBrain = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"></path><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"></path><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"></path><path d="M12 18v4"></path></svg>`;
        const iconChart = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"></path><path d="M7 16v-5"></path><path d="M12 16V8"></path><path d="M17 16v-9"></path></svg>`;

        const buildCapabilityTagHtml = (label, icon, isSite = false) => {
            const cls = isSite ? 'ai-capability-icon site-cap' : 'ai-capability-icon';
            const sizedIcon = icon.replace(/width="10"/g, 'width="12"').replace(/height="10"/g, 'height="12"');
            return `<span class="${cls}" title="${label}" aria-label="${label}">${sizedIcon}</span>`;
        };

        const inferModelCapabilities = (model, provider) => {
            if (!model) return [];
            const lower = String(model).toLowerCase();
            const prov = String(provider || '').toLowerCase();
            const caps = [];
            const seen = new Set();
            const add = (id, label, icon) => {
                if (seen.has(id)) return;
                seen.add(id);
                caps.push({ id, label, icon });
            };

            add('text', 'Text Generation', iconText);

            if (/code|coder|codestral|starcoder|devstral|granite|phind|wizard|qwen.*(?:coder|code)|deepseek|gpt-|claude|gemini|grok|composer|command|llama|mixtral|mistral|gemma|phi-|vicuna|hermes|dolphin|solar|yi-|ministral|falcon|nemotron|granite/i.test(lower) || prov === 'local') {
                add('code', 'Code Development', iconCode);
            }

            if (/gpt-4|gpt-3\.5|gpt-5|\bo[134][-\s]?|claude-3|claude-4|claude-opus|claude-sonnet|claude-haiku|gemini-1\.5|gemini-2|gemini-exp|gemini-pro|gemini-flash|grok|composer|command-r|mistral-large|mixtral|deepseek-chat|llama-3|llama-4|qwen2|qwen3|tool|function/i.test(lower)) {
                add('tools', 'Function Calling', iconWrench);
            }

            if (/vision|gpt-4o|gpt-4-turbo|gpt-4\.1|claude-3|claude-4|claude-opus|claude-sonnet|gemini-1\.5|gemini-2|gemini-pro|gemini-flash|llava|bakllava|pixtral|qwen.*vl|minicpm-v|moondream|4v|multimodal|llama-3\.2|llama-4/i.test(lower)) {
                add('vision', 'Vision', iconImage);
            }

            if (/reason|deepseek-r1|deepseek-reasoner|\bo1\b|\bo3\b|\bo4\b|qwq|think|r1-/i.test(lower)) {
                add('reasoning', 'Advanced Reasoning', iconBrain);
            }

            if (/sora|runway|veo|video-gen|luma|kling/i.test(lower)) {
                add('video', 'Video Generation', iconVideo);
            }

            return caps;
        };

        const getSiteCapabilities = () => {
            const caps = [];
            if (webSearchEnabled) caps.push({ id: 'site-web-search', label: 'DEUS Web Search', icon: iconGlobe });
            if (enabledPlugins.includes('finance')) caps.push({ id: 'site-finance', label: 'Finance Intelligence', icon: iconChart });
            return caps;
        };

        const renderCapabilityTags = () => {
            const tagsContainer = document.getElementById('aiCapabilitiesTags');
            if (!tagsContainer) return;
            const modelCaps = aiModel ? inferModelCapabilities(aiModel, aiProvider) : [];
            const siteCaps = getSiteCapabilities();
            tagsContainer.innerHTML = [
                ...modelCaps.map((cap) => buildCapabilityTagHtml(cap.label, cap.icon, false)),
                ...siteCaps.map((cap) => buildCapabilityTagHtml(cap.label, cap.icon, true)),
            ].join('');
            tagsContainer.classList.toggle('has-site-caps', siteCaps.length > 0);
            tagsContainer.classList.toggle('has-model-caps', modelCaps.length > 0);
        };

        const createResponseModelTag = (model, provider) => {
            const el = document.createElement('span');
            el.className = 'ai-response-model-tag';
            const m = model || aiModel || 'Unknown model';
            const p = provider || aiProvider || '';
            el.title = m;
            const prefix = p === 'local' ? '🤖' : '☁️';
            const display = m.length > 36 ? m.slice(0, 34) + '…' : m;
            el.textContent = `${prefix} ${display}`;
            return el;
        };

        const getModelCapabilitiesHtml = (m, provider) => {
            const modelCaps = m ? inferModelCapabilities(m, provider || aiProvider) : [];
            return modelCaps.map((cap) => buildCapabilityTagHtml(cap.label, cap.icon, false)).join('');
        };

        const updateToggleText = () => {
            const prefix = aiProvider === 'local' ? '🤖' : '☁️';
            const displayModel = aiModel || (aiProvider === 'local' ? 'Local models…' : 'Select model');
            const toggleTextEl = document.getElementById('aiDropdownToggleText');
            if (toggleTextEl) toggleTextEl.innerText = `${prefix} ${displayModel}`;
            
            const settingsModelTextEl = document.getElementById('settingsAiModelText');
            if (settingsModelTextEl) settingsModelTextEl.innerText = displayModel;

            renderCapabilityTags();
        };
        updateToggleText();

        window.addEventListener('storage', (e) => {
            if (e.key === 'deus_ai_provider' || e.key === 'deus_ai_model' || (e.key && e.key.startsWith('deus_api_key_'))) {
                aiProvider = deusStorage.getItem('deus_ai_provider') || 'local';
                aiModel = deusStorage.getItem('deus_ai_model') || '';
                apiKeys.gemini = deusStorage.getItem('deus_api_key_gemini') || "";
                apiKeys.openai = deusStorage.getItem('deus_api_key_openai') || "";
                apiKeys.anthropic = deusStorage.getItem('deus_api_key_anthropic') || "";
                apiKeys.groq = deusStorage.getItem('deus_api_key_groq') || "";
                apiKeys.cursor = deusStorage.getItem('deus_api_key_cursor') || "";
                apiKeys.zai = deusStorage.getItem('deus_api_key_zai') || "";
                userApiKey = apiKeys[aiProvider] || "";
                updateToggleText();
                if (typeof updateConnectionStatus === 'function') updateConnectionStatus();
            } else if (e.key === 'deus_plugins') {
                try {
                    enabledPlugins = JSON.parse(deusStorage.getItem('deus_plugins') || '[]');
                    if (pluginFinanceToggle) pluginFinanceToggle.checked = enabledPlugins.includes('finance');
                } catch (_) { /* ignore */ }
                if (typeof renderCapabilityTags === 'function') renderCapabilityTags();
            } else if (e.key === 'deus_sticky_notes') {
                if (typeof loadStickyNotesFromStorage === 'function') loadStickyNotesFromStorage();
                if (typeof renderStickyNotes === 'function') renderStickyNotes();
                if (typeof renderRecentConversations === 'function') renderRecentConversations();
                if (typeof renderArchiveList === 'function') renderArchiveList();
                
                if (activeNoteID) {
                    const exists = stickyNotes.find(n => String(n.id) === String(activeNoteID));
                    if (!exists && typeof clearActiveChat === 'function') {
                        clearActiveChat();
                    }
                }
            }
        });

        let localModels = [];

        const persistAiSelection = () => {
            deusStorage.setItem('deus_ai_provider', aiProvider);
            if (aiModel) deusStorage.setItem('deus_ai_model', aiModel);
            fetch('/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ defaultModel: aiModel, provider: aiProvider === 'local' ? 'ollama' : aiProvider })
            }).catch(() => {});
        };

        const restoreLocalModelSelection = (found) => {
            if (!found.length) return;
            const savedModelId = deusStorage.getItem('deus_ai_model');
            const savedIndexRaw = deusStorage.getItem('deus_local_model_index');
            let index = savedModelId ? found.findIndex((m) => m.id === savedModelId) : -1;
            if (index < 0 && savedIndexRaw !== null && savedIndexRaw !== '') {
                const savedIndex = parseInt(savedIndexRaw, 10);
                if (found[savedIndex]) index = savedIndex;
            }
            if (index < 0) index = 0;

            aiProvider = 'local';
            aiModel = found[index].id;
            if (localModelSelect) localModelSelect.value = String(index);
            deusStorage.setItem('deus_ai_provider', 'local');
            deusStorage.setItem('deus_ai_model', aiModel);
            deusStorage.setItem('deus_local_model_index', String(index));
            updateToggleText();
        };

        const getResolvedLocalModel = () => {
            if (!localModels.length && aiModel) {
                return { id: aiModel, label: aiModel, type: 'ollama', baseUrl: 'http://localhost:11434' };
            }
            const idxVal = localModelSelect?.value;
            if (idxVal !== '' && idxVal != null && localModels[idxVal]) {
                return localModels[idxVal];
            }
            const byId = localModels.findIndex(m => m.id === aiModel);
            if (byId >= 0) {
                if (localModelSelect) localModelSelect.value = String(byId);
                deusStorage.setItem('deus_local_model_index', String(byId));
                return localModels[byId];
            }
            if (aiModel) {
                return { id: aiModel, label: aiModel, type: 'ollama', baseUrl: 'http://localhost:11434' };
            }
            return null;
        };

        let currentChatMessages = [];
        let isLoadingChat = false;
        let stickyNotes = [];
        let activeNoteID = null;
        let stickyLayout = deusStorage.getItem('deus_sticky_layout') || 'docked';
        let draggedNoteId = null;
        let deusStickyUiReady = false;
        let stickyNoteStatsTimer = null;
        // Notes/history are hidden on the main screen and only revealed when the
        // user opens the history window via the History toggle button.
        let deusHistoryOpen = deusStorage.getItem('deus_history_open') === '1';
        
        let userSelectedMode = deusStorage.getItem('deus_eye_mode') || "disconnected";
        if (userSelectedMode === "thinking") userSelectedMode = "normal";
        let userSelectedBtn = null;
        let currentCursorAgentId = null;
        // Survives soft "clear": UI resets, but we keep what the session is about.
        let workingMemory = deusStorage.getItem('deus_working_memory') || '';

        // Fallback lists shown before the real models are fetched from the API key.
        // These are auto-replaced by refreshProviderModels() once a valid key is present.
        const AI_PROVIDERS = [
            { id: 'gemini', name: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro'] },
            { id: 'openai', name: 'OpenAI', models: ['gpt-4o', 'gpt-4o-mini', 'o1-mini', 'o3-mini'] },
            { id: 'anthropic', name: 'Anthropic Claude', models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'] },
            { id: 'groq', name: 'Groq', models: ['llama3-8b-8192', 'mixtral-8x7b-32768'] },
            { id: 'deepseek', name: 'DeepSeek', models: ['deepseek-chat', 'deepseek-reasoner'] },
            { id: 'cursor', name: 'Cursor', models: ['composer-2.5', 'composer-2', 'default', 'grok-4.5'] },
            { id: 'zai', name: 'Z.ai (GLM)', models: ['glm-4.5-flash', 'glm-4.7-flash', 'glm-5.2', 'glm-5.1', 'glm-5', 'glm-5-turbo', 'glm-4.7', 'glm-4.7-flashx', 'glm-4.6', 'glm-4.5', 'glm-4.5-x', 'glm-4.5-air', 'glm-4.5-airx', 'glm-4-32b-0414-128k', 'glm-5v-turbo', 'glm-4.6v', 'glm-4.6v-flashx', 'glm-4.5v', 'glm-4.6v-flash'] },
            { id: 'local', name: 'Local Model', models: [] }
        ];

        const connectionIndicator = document.getElementById('connectionIndicator');
        const alertBox = document.getElementById("alertBox");

        let isAiConnected = false;
        const updateConnectionStatus = () => {
            let connected = false;
            if (aiProvider === 'local') {
                if (getResolvedLocalModel()) connected = true;
            } else {
                if (userApiKey.trim() !== "") connected = true;
            }
            
            isAiConnected = connected;
            const statusTextEl = document.getElementById('connectionStatusText');
            if (connected) {
                connectionIndicator.classList.remove('disconnected');
                connectionIndicator.classList.add('connected');
                if (statusTextEl) {
                    statusTextEl.textContent = "ONLINE & SENSING";
                    statusTextEl.classList.add('connected-text');
                }
                if (userSelectedMode === 'disconnected' || userSelectedMode === 'thinking') { 
                    userSelectedMode = 'normal'; 
                    userSelectedBtn = document.getElementById('normalBtn'); 
                }
                setMode('normal', document.getElementById('normalBtn'));
                userSelectedMode = 'normal';
                userSelectedBtn = document.getElementById('normalBtn');
            } else {
                connectionIndicator.classList.remove('connected');
                connectionIndicator.classList.add('disconnected');
                if (statusTextEl) {
                    statusTextEl.textContent = aiProvider === 'local' ? 'OFFLINE - NO LOCAL MODEL' : 'OFFLINE - NO API KEY';
                    statusTextEl.classList.remove('connected-text');
                }
                userSelectedMode = 'disconnected'; userSelectedBtn = document.getElementById('disconnectedBtn'); 
                if (currentMode !== 'disconnected') { setMode(userSelectedMode, userSelectedBtn); }
            }

            if (typeof updateAiAlertVisibility === 'function') {
                updateAiAlertVisibility();
            }
        };

        const showAlert = (message) => {
            alertBox.innerText = message || "NO CONNECTION";
            alertBox.classList.add('show');
            if (window.DeusSounds) DeusSounds.error();
            setTimeout(() => alertBox.classList.remove('show'), 3000);
        };

        // Providers that support server-side dynamic model discovery from the API key.
        const DYNAMIC_MODEL_PROVIDERS = ['anthropic', 'openai', 'groq', 'gemini', 'cursor', 'zai'];

        // Fetch the real model list for a provider using its stored API key.
        // If the currently-selected model is no longer valid, switch to the first available one.
        const refreshProviderModels = async (providerId, { autoFixSelection = false } = {}) => {
            if (!DYNAMIC_MODEL_PROVIDERS.includes(providerId)) return false;
            if (!apiKeys[providerId]) return false;
            try {
                // For Cursor, first validate the key against /v1/me so the UI isn't "ONLINE" with a bad key.
                if (providerId === 'cursor') {
                    const meRes = await fetch('/api/cursor/me', {
                        headers: { Authorization: `Bearer ${apiKeys[providerId]}` }
                    });
                    const meData = await meRes.json().catch(() => ({}));
                    if (!meRes.ok) {
                        const statusTextEl = document.getElementById('connectionStatusText');
                        if (statusTextEl) {
                            statusTextEl.textContent = 'CURSOR KEY INVALID';
                            statusTextEl.classList.remove('connected-text');
                        }
                        connectionIndicator.classList.remove('connected');
                        connectionIndicator.classList.add('disconnected');
                        showAlert(meData.message || meData.error || 'INVALID CURSOR API KEY');
                        return false;
                    }
                }

                const res = await fetch(`/api/providers/${providerId}/models`, {
                    headers: { 'x-api-keys': JSON.stringify(apiKeys) }
                });
                if (!res.ok) return false;
                const data = await res.json();
                const providerObj = AI_PROVIDERS.find(p => p.id === providerId);
                if (providerObj && data.models && data.models.length > 0) {
                    providerObj.models = data.models;
                    // If the active model for this provider isn't in the fresh list, pick a valid one.
                    if (autoFixSelection && aiProvider === providerId && !data.models.includes(aiModel)) {
                        aiModel = data.models[0];
                        deusStorage.setItem('deus_ai_model', aiModel);
                        updateToggleText();
                        updateConnectionStatus();
                    }
                    treeExpandedStates[providerId] = true;
                    renderTreeMenu();
                    if (providerId === 'cursor') {
                        const statusTextEl = document.getElementById('connectionStatusText');
                        if (statusTextEl) {
                            statusTextEl.textContent = `ONLINE · ${data.models.length} MODELS`;
                            statusTextEl.classList.add('connected-text');
                        }
                        connectionIndicator.classList.add('connected');
                        connectionIndicator.classList.remove('disconnected');
                    }
                    return true;
                }
            } catch (err) { /* ignore, keep fallback list */ }
            return false;
        };
        window.refreshProviderModels = refreshProviderModels;

        let apiKeyDebounce = null;
        apiKeyInput.addEventListener('input', () => { 
            userApiKey = apiKeyInput.value.trim();
            const detected = detectProviderFromKey(userApiKey);
            if (detected) {
                aiProvider = detected;
                deusStorage.setItem('deus_ai_provider', aiProvider);
                treeExpandedStates[aiProvider] = true;
                treeExpandedStates.api = true;
            }
            apiKeys[aiProvider] = userApiKey;
            deusStorage.setItem('deus_api_key_' + aiProvider, userApiKey);
            updateConnectionStatus(); 
            updateToggleText();
            
            clearTimeout(apiKeyDebounce);
            apiKeyDebounce = setTimeout(() => {
                if (userApiKey) inspectApiKey(userApiKey, { autoSwitch: true });
            }, 700);
        });

        const aiDropdownToggle = document.getElementById('aiDropdownToggle');
        const aiDropdownMenu = document.getElementById('aiDropdownMenu');
        const aiDropdownWrapper = document.getElementById('aiDropdownWrapper');
        
        aiDropdownToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            aiDropdownMenu.classList.toggle('open');
            aiDropdownToggle.classList.toggle('open');
            if (aiDropdownMenu.classList.contains('open') && aiProvider === 'local' && localModels.length === 0) {
                scanLocalModels();
            }
        });
        document.addEventListener('click', (e) => {
            if (aiDropdownMenu.classList.contains('open') && !aiDropdownWrapper.contains(e.target)) {
                aiDropdownMenu.classList.remove('open');
                aiDropdownToggle.classList.remove('open');
            }
        });

        const treeExpandedStates = {
            api: aiProvider !== 'local',
            local: aiProvider === 'local',
            gemini: aiProvider === 'gemini',
            openai: aiProvider === 'openai',
            anthropic: aiProvider === 'anthropic',
            groq: aiProvider === 'groq',
            zai: aiProvider === 'zai'
        };

        const renderTreeMenu = () => {
            aiTreeMenu.innerHTML = '';

            // Ensure our config input rows are displayed/hidden correctly based on active provider
            if (aiProvider === 'local') {
                apiConfigRow.style.display = 'none';
                localConfigRow.style.display = 'flex';
            } else {
                apiConfigRow.style.display = 'flex';
                localConfigRow.style.display = 'none';
            }

            // --- Level 1 Category: API AI Models ---
            const apiCategoryNode = document.createElement('div');
            apiCategoryNode.className = 'tree-node';

            const apiCategoryHeader = document.createElement('div');
            apiCategoryHeader.className = 'tree-category-header';
            if (treeExpandedStates.api) apiCategoryHeader.classList.add('open');
            apiCategoryHeader.innerHTML = `
                <span style="display: flex; align-items: center; gap: 6px;">🌐 API AI Models</span>
                <span class="chevron-icon"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            `;

            const apiCategoryChildren = document.createElement('div');
            apiCategoryChildren.className = 'tree-children-container';
            if (treeExpandedStates.api) apiCategoryChildren.classList.add('open');
            
            // API Usage Progress Bar Widget (auto-detect + live meter)
            const apiUsageContainer = document.createElement('div');
            apiUsageContainer.style.padding = '10px 14px';
            apiUsageContainer.style.borderBottom = '1px solid rgba(255, 255, 255, 0.05)';
            apiUsageContainer.style.background = 'rgba(0, 0, 0, 0.2)';
            
            const toggleHtml = `
                <div id="toggleApiUsageBtn" style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                    <span style="font-size: 10px; color: #94a3b8; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px;">API Quota Tracking</span>
                    <div style="width: 24px; height: 12px; background: ${showApiUsage ? '#3b82f6' : '#334155'}; border-radius: 6px; position: relative; transition: background 0.3s;">
                        <div style="width: 10px; height: 10px; background: #fff; border-radius: 50%; position: absolute; top: 1px; left: ${showApiUsage ? '13px' : '1px'}; transition: left 0.3s;"></div>
                    </div>
                </div>
            `;
            
            let usageWidgetHtml = '';
            if (showApiUsage) {
                const u = providerUsage;
                const meter = u?.meter || {};
                const usage = u?.usage || {};
                const plan = u?.plan || {};
                const pct = Math.min(100, Number(meter.percentUsed) || 0);
                const barColor = pct > 90 ? '#ef4444' : pct > 75 ? '#f59e0b' : '#3b82f6';
                const who = u?.identity?.userEmail || u?.identity?.apiKeyName || providerIdentity?.userEmail || providerIdentity?.apiKeyName || (userApiKey ? `${aiProvider} key` : 'No key');
                const plans = (u?.availablePlans || []).map(p =>
                    `<option value="${p.id}" ${plan.id === p.id ? 'selected' : ''}>${p.label}</option>`
                ).join('');
                usageWidgetHtml = `
                    <div style="margin-top: 10px; padding-top: 10px; border-top: 1px dashed rgba(255, 255, 255, 0.1);">
                        <div style="font-size: 10px; color: #94a3b8; margin-bottom: 8px; line-height: 1.4;">
                            <div><span style="color:#64748b;">Owner</span> · <span style="color:#e2e8f0;">${who}</span></div>
                            <div><span style="color:#64748b;">Provider</span> · <span style="color:#e2e8f0; text-transform:uppercase;">${u?.provider || aiProvider || '—'}</span></div>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px;">
                            <span style="font-size: 10px; color: #64748b; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px;">Usage</span>
                            <span style="font-size: 10px; color: #cbd5e1; font-family: monospace;">${pct}% Used</span>
                        </div>
                        <div style="height: 4px; background: #1e293b; border-radius: 2px; overflow: hidden; margin-bottom: 6px;">
                            <div style="width: ${pct}%; height: 100%; background: ${barColor}; border-radius: 2px; transition: width 0.3s ease;"></div>
                        </div>
                        <div style="font-size: 9px; color: #64748b; font-family: monospace; line-height: 1.5;">
                            ${formatTokenCount(usage.totalTokens || 0)} / ${formatTokenCount(plan.tokenLimit || 0)} tokens
                            &bull; <span style="color:#4ade80;">${formatTokenCount(meter.tokensRemaining || 0)} left</span><br/>
                            ${usage.requests || 0} / ${plan.requestLimit || 0} requests
                            &bull; <span style="color:#4ade80;">${meter.requestsRemaining || 0} left</span>
                        </div>
                        ${plans ? `
                        <div style="margin-top: 8px; display:flex; align-items:center; gap:6px;">
                            <span style="font-size:9px; color:#64748b; text-transform:uppercase;">Plan</span>
                            <select id="apiPlanSelect" style="flex:1; background:#0f172a; color:#e2e8f0; border:1px solid #334155; border-radius:6px; font-size:10px; padding:4px 6px;">
                                ${plans}
                            </select>
                        </div>` : `
                        <div style="margin-top: 8px; font-size: 9px; color: #64748b;">Paste an API key to load live quota + allowed models.</div>
                        `}
                        ${meter.note ? `<div style="margin-top:6px; font-size:8px; color:#475569; line-height:1.35;">${meter.note}</div>` : ''}
                    </div>
                `;
            }
            
            apiUsageContainer.innerHTML = toggleHtml + usageWidgetHtml;
            
            const toggleBtn = apiUsageContainer.querySelector('#toggleApiUsageBtn');
            if (toggleBtn) {
                toggleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    showApiUsage = !showApiUsage;
                    deusStorage.setItem('deus_show_api_usage', showApiUsage.toString());
                    renderTreeMenu();
                });
            }
            const planSelect = apiUsageContainer.querySelector('#apiPlanSelect');
            if (planSelect) {
                planSelect.addEventListener('change', async (e) => {
                    e.stopPropagation();
                    if (!userApiKey) return;
                    try {
                        const res = await fetch('/api/providers/plan', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${userApiKey}`
                            },
                            body: JSON.stringify({ planId: planSelect.value, provider: aiProvider })
                        });
                        const data = await res.json();
                        if (res.ok) {
                            applyUsageToUi(data);
                            renderTreeMenu();
                        }
                    } catch (_) {}
                });
            }
            
            apiCategoryChildren.appendChild(apiUsageContainer);

            apiCategoryHeader.addEventListener('click', (e) => {
                e.stopPropagation();
                treeExpandedStates.api = !treeExpandedStates.api;
                renderTreeMenu();
            });

            // Add API Providers
            AI_PROVIDERS.forEach(provider => {
                if (provider.id === 'local') return;

                const providerNode = document.createElement('div');
                providerNode.className = 'tree-node';

                const providerHeader = document.createElement('div');
                providerHeader.className = 'tree-provider-header';
                if (treeExpandedStates[provider.id]) providerHeader.classList.add('open');
                providerHeader.innerHTML = `
                    <span>${provider.name}</span>
                    <span class="chevron-icon"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
                `;

                const providerChildren = document.createElement('div');
                providerChildren.className = 'tree-children-container';
                if (treeExpandedStates[provider.id]) providerChildren.classList.add('open');

                providerHeader.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const wasOpen = treeExpandedStates[provider.id];
                    treeExpandedStates[provider.id] = !treeExpandedStates[provider.id];
                    renderTreeMenu();
                    
                    if (!wasOpen) {
                        refreshProviderModels(provider.id);
                    }
                });

                provider.models.forEach(model => {
                    const modelItem = document.createElement('div');
                    modelItem.className = 'tree-leaf-item';
                    const isSelected = (aiModel === model && aiProvider === provider.id);
                    const allowedSet = allowedModelsByProvider[provider.id];
                    const hasLiveList = allowedSet && allowedSet.size > 0;
                    const isAllowed = !hasLiveList || allowedSet.has(model);
                    if (!isAllowed) {
                        modelItem.style.opacity = '0.35';
                        modelItem.title = 'Not available for this API key';
                    } else if (hasLiveList) {
                        modelItem.title = 'Allowed for this API key';
                    }
                    const badge = hasLiveList
                        ? (isAllowed
                            ? `<span style="font-size:8px;color:#4ade80;margin-left:6px;">ALLOWED</span>`
                            : `<span style="font-size:8px;color:#f87171;margin-left:6px;">LOCKED</span>`)
                        : '';
                    if (isSelected) {
                        modelItem.classList.add('selected');
                        modelItem.innerHTML = `
                            <span style="display:flex;align-items:center;flex-wrap:wrap;">${model}${badge}</span>
                            <span class="selected-check-indicator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>
                        `;
                    } else {
                        modelItem.innerHTML = `<span style="display:flex;align-items:center;flex-wrap:wrap;">${model}${badge}</span>`;
                    }

                    modelItem.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (hasLiveList && !isAllowed) {
                            showAlert('MODEL NOT ALLOWED FOR THIS KEY');
                            return;
                        }
                        aiProvider = provider.id;
                        aiModel = model;
                        
                        userApiKey = apiKeys[aiProvider] || "";
                        if (apiKeyInput) apiKeyInput.value = userApiKey;
                        
                        deusStorage.setItem('deus_ai_provider', aiProvider);
                        deusStorage.setItem('deus_ai_model', aiModel);
                        
                        treeExpandedStates[aiProvider] = true;
                        treeExpandedStates.api = true;
                        
                        updateToggleText();
                        renderTreeMenu();
                        updateConnectionStatus();
                        updateIncognitoApiWarning();
                        if (userApiKey) inspectApiKey(userApiKey, { autoSwitch: false });
                    });

                    providerChildren.appendChild(modelItem);
                });

                providerNode.appendChild(providerHeader);
                providerNode.appendChild(providerChildren);
                apiCategoryChildren.appendChild(providerNode);
            });

            apiCategoryNode.appendChild(apiCategoryHeader);
            apiCategoryNode.appendChild(apiCategoryChildren);
            aiTreeMenu.appendChild(apiCategoryNode);


            // --- Level 1 Category: Local AI Models ---
            const localCategoryNode = document.createElement('div');
            localCategoryNode.className = 'tree-node';

            const localCategoryHeader = document.createElement('div');
            localCategoryHeader.className = 'tree-category-header';
            if (treeExpandedStates.local) localCategoryHeader.classList.add('open');
            localCategoryHeader.innerHTML = `
                <span style="display: flex; align-items: center; gap: 6px;">🖥️ Local AI Models</span>
                <span class="chevron-icon"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            `;

            const localCategoryChildren = document.createElement('div');
            localCategoryChildren.className = 'tree-children-container';
            if (treeExpandedStates.local) localCategoryChildren.classList.add('open');

            localCategoryHeader.addEventListener('click', (e) => {
                e.stopPropagation();
                treeExpandedStates.local = !treeExpandedStates.local;
                if (treeExpandedStates.local && localModels.length === 0) {
                    scanLocalModels();
                }
                renderTreeMenu();
            });

            if (localModels.length === 0) {
                const infoItem = document.createElement('div');
                infoItem.className = 'tree-local-leaf-item';
                infoItem.style.fontStyle = 'italic';
                infoItem.style.opacity = '0.7';
                infoItem.innerText = 'No local models scanned. Click Rescan below.';
                localCategoryChildren.appendChild(infoItem);
            } else {
                localModels.forEach((model, index) => {
                    const localItem = document.createElement('div');
                    localItem.className = 'tree-local-leaf-item';
                    const isSelected = (aiProvider === 'local' && aiModel === model.id);
                    if (isSelected) {
                        localItem.classList.add('selected');
                        localItem.innerHTML = `
                            <span>${model.label}</span>
                            <span class="selected-check-indicator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>
                        `;
                    } else {
                        localItem.innerText = model.label;
                    }

                    localItem.addEventListener('click', (e) => {
                        e.stopPropagation();
                        aiProvider = 'local';
                        aiModel = model.id;
                        localModelSelect.value = String(index);
                        deusStorage.setItem('deus_local_model_index', String(index));
                        persistAiSelection();
                        treeExpandedStates.local = true;
                        updateToggleText();
                        renderTreeMenu();
                        updateConnectionStatus();
                        updateIncognitoApiWarning();
                    });

                    localCategoryChildren.appendChild(localItem);
                });
            }

            localCategoryNode.appendChild(localCategoryHeader);
            localCategoryNode.appendChild(localCategoryChildren);
            aiTreeMenu.appendChild(localCategoryNode);
        };
        renderTreeMenu();

        applyProviderBtn.addEventListener('click', () => {
            userApiKey = document.getElementById('apiKeyInput').value.trim();
            const detected = detectProviderFromKey(userApiKey);
            if (detected) aiProvider = detected;
            apiKeys[aiProvider] = userApiKey;
            deusStorage.setItem('deus_api_key_' + aiProvider, userApiKey);
            deusStorage.setItem('deus_ai_provider', aiProvider);
            deusStorage.setItem('deus_ai_model', aiModel);
            
            // Sync with backend API for Pro IDE (including API keys so Cursor works there too)
            fetch(window.location.origin + '/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    defaultModel: aiModel,
                    provider: aiProvider,
                    apiKeys: {
                        openai: apiKeys.openai || '',
                        anthropic: apiKeys.anthropic || '',
                        gemini: apiKeys.gemini || '',
                        groq: apiKeys.groq || '',
                        cursor: apiKeys.cursor || '',
                        deepseek: apiKeys.deepseek || ''
                    }
                })
            }).catch(e => console.error(e));

            updateToggleText();
            aiSourceStatus.innerText = 'Checking key…';
            inspectApiKey(userApiKey, { autoSwitch: true }).then((data) => {
                if (data) aiSourceStatus.innerText = 'Saved & verified!';
                else aiSourceStatus.innerText = 'Saved (verification failed)';
                setTimeout(() => { if (aiSourceStatus.innerText.includes('Saved')) aiSourceStatus.innerText = ''; }, 2500);
            });
            updateConnectionStatus();
            aiDropdownMenu.classList.remove('open');
            aiDropdownToggle.classList.remove('open');
            updateIncognitoApiWarning();
        });
        applyLocalBtn.addEventListener('click', () => {
            aiProvider = 'local';
            const modelIndex = localModelSelect.value;
            if (modelIndex !== "" && localModels[modelIndex]) {
                aiModel = localModels[modelIndex].id;
                deusStorage.setItem('deus_local_model_index', modelIndex);
                persistAiSelection();
                updateToggleText();
                aiSourceStatus.innerText = 'Saved!';
                setTimeout(() => aiSourceStatus.innerText = '', 2000);
                aiDropdownMenu.classList.remove('open');
                aiDropdownToggle.classList.remove('open');
                updateIncognitoApiWarning();
            } else {
                aiSourceStatus.innerText = 'Select a model first.';
            }
            updateConnectionStatus();
        });

        const LOCAL_ENDPOINTS = [
            { type: 'ollama', baseUrl: 'http://localhost:11434' },
            { type: 'openai', baseUrl: 'http://localhost:1234' },
            { type: 'openai', baseUrl: 'http://localhost:5000' },
            { type: 'openai', baseUrl: 'http://localhost:8080' },
        ];

        const fetchWithTimeout = async (url, options = {}, timeoutMs = 1500) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            try {
                const res = await fetch(url, { ...options, signal: controller.signal });
                return res;
            } finally { clearTimeout(timer); }
        };

        const scanLocalModels = async () => {
            rescanLocalBtn.classList.add('spinning');
            aiSourceStatus.innerText = "Scanning for local models…";
            localModelSelect.innerHTML = '<option value="">Scanning…</option>';
            const found = [];

            try {
                const backendRes = await fetch('/api/ollama/models');
                if (backendRes.ok) {
                    const data = await backendRes.json();
                    (Array.isArray(data) ? data : []).forEach((m) => {
                        const id = m.name || m.model || m.id;
                        if (id) found.push({ id, label: `${id} (Ollama)`, type: 'ollama', baseUrl: 'http://localhost:11434' });
                    });
                }
            } catch (_) { /* fall through to direct endpoints */ }

            if (found.length === 0) {
                for (const endpoint of LOCAL_ENDPOINTS) {
                    try {
                        if (endpoint.type === 'ollama') {
                            const res = await fetchWithTimeout(`${endpoint.baseUrl}/api/tags`);
                            if (res.ok) {
                                const data = await res.json();
                                (data.models || []).forEach(m => { found.push({ id: m.name, label: `${m.name} (Ollama)`, type: 'ollama', baseUrl: endpoint.baseUrl }); });
                            }
                        } else {
                            const res = await fetchWithTimeout(`${endpoint.baseUrl}/v1/models`);
                            if (res.ok) {
                                const data = await res.json();
                                (data.data || []).forEach(m => { found.push({ id: m.id, label: `${m.id} (${endpoint.baseUrl.split(':').pop()})`, type: 'openai', baseUrl: endpoint.baseUrl }); });
                            }
                        }
                    } catch (err) {}
                }
            }

            localModels = found;
            localModelSelect.innerHTML = '';
            if (found.length === 0) {
                localModelSelect.innerHTML = '<option value="">No local models found</option>';
                aiSourceStatus.innerText = "No local models detected. Make sure Ollama is running (ollama serve).";
            } else {
                found.forEach((m, i) => {
                    const opt = document.createElement('option');
                    opt.value = String(i);
                    opt.textContent = m.label;
                    localModelSelect.appendChild(opt);
                });

                if (aiProvider === 'local' || !deusStorage.getItem('deus_ai_provider')) {
                    restoreLocalModelSelection(found);
                } else {
                    const savedIndex = deusStorage.getItem('deus_local_model_index');
                    if (savedIndex !== null && found[parseInt(savedIndex, 10)]) {
                        localModelSelect.value = savedIndex;
                    } else if (aiModel) {
                        const byModel = found.findIndex(m => m.id === aiModel);
                        if (byModel >= 0) {
                            localModelSelect.value = String(byModel);
                            deusStorage.setItem('deus_local_model_index', String(byModel));
                        }
                    }
                }

                aiSourceStatus.innerText = `Found ${found.length} local model${found.length > 1 ? 's' : ''}.`;
            }
            renderTreeMenu();
            rescanLocalBtn.classList.remove('spinning');
            updateConnectionStatus();
        };
        rescanLocalBtn.addEventListener('click', scanLocalModels);

        // Auto-scan local models on load; only validate cloud keys when user chose a cloud provider.
        scanLocalModels();
        if (aiProvider !== 'local' && apiKeys[aiProvider] && DYNAMIC_MODEL_PROVIDERS.includes(aiProvider)) {
            inspectApiKey(apiKeys[aiProvider], { autoSwitch: false });
        }

        const setMode = (mode, btn) => {
            if (isIncognito && isAiConnected) {
                mode = 'disconnected';
                btn = document.getElementById('disconnectedBtn');
            }
            if (mode !== currentMode) { previousMode = currentMode; modeBlendT = 0; }
            currentMode = mode;
            
            // Sync preview eye and buttons with global mode
            if (mode !== currentPreviewMode) { previousPreviewMode = currentPreviewMode; previewModeBlendT = 0; }
            currentPreviewMode = mode;
            updatePreviewButtons(btn || document.getElementById(mode + 'Btn'));

            deusStorage.setItem('deus_eye_mode', mode);
            if (window.eyeModeChannel) window.eyeModeChannel.postMessage({ mode });
        };
        
        // Initial call to set the correct state on load after all variables are initialized
        setTimeout(() => {
            updateConnectionStatus();
            loadActiveChatFromStorage();
        }, 0);
        
        if (!window.eyeModeChannel) {
            window.eyeModeChannel = new BroadcastChannel('eye_mode_sync');
            window.eyeModeChannel.onmessage = (event) => {
                const { mode } = event.data;
                if (currentMode !== mode) {
                    previousMode = currentMode;
                    modeBlendT = 0;
                    currentMode = mode;
                    
                    if (mode !== currentPreviewMode) { previousPreviewMode = currentPreviewMode; previewModeBlendT = 0; }
                    currentPreviewMode = mode;
                    updatePreviewButtons(mode === 'normal' ? normalBtn : mode === 'thinking' ? thinkingBtn : disconnectedBtn);

                    deusStorage.setItem('deus_eye_mode', mode);
                    userSelectedMode = mode;
                    updateButtons(mode === 'normal' ? normalBtn : mode === 'thinking' ? thinkingBtn : disconnectedBtn);
                }
            };
        }
        [[normalBtn, "normal"], [thinkingBtn, "thinking"], [disconnectedBtn, "disconnected"]].forEach(([btn, mode]) => {
            btn.addEventListener('click', () => { userSelectedMode = mode; userSelectedBtn = btn; });
        });

        let recognition = null;
        let isRecording = false;
        const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
        const systemLang = (navigator.language || 'he-IL').toLowerCase();
        let currentInputLang = systemLang.startsWith('he') ? 'he-IL' : systemLang.startsWith('en') ? 'en-US' : (navigator.language || 'he-IL');

        const getLanguageLocale = (langPrefix) => {
            const locales = {
                en: 'en-US',
                he: 'he-IL',
                es: 'es-ES',
                fr: 'fr-FR',
                de: 'de-DE',
                it: 'it-IT',
                pt: 'pt-PT',
                tr: 'tr-TR',
                ru: 'ru-RU',
                ja: 'ja-JP',
                zh: 'zh-CN',
                ko: 'ko-KR',
                ar: 'ar-SA',
                el: 'el-GR',
                hi: 'hi-IN',
                th: 'th-TH',
                pl: 'pl-PL',
                nl: 'nl-NL',
                sv: 'sv-SE'
            };
            return locales[langPrefix] || locales.en;
        };

        const detectTextLangPrefix = (text) => {
            if (!text) return 'en';
            
            const normalizedText = text.toLowerCase();
            
            // 1. Script/Unicode range count checks
            const hebrewCount = (text.match(/[\u0590-\u05FF]/g) || []).length;
            if (hebrewCount > 5 || (text.length > 0 && hebrewCount > text.length * 0.05)) return 'he';

            const arabicCount = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
            const cyrillicCount = (text.match(/[\u0400-\u04FF]/g) || []).length;
            const greekCount = (text.match(/[\u0370-\u03FF]/g) || []).length;
            const devanagariCount = (text.match(/[\u0900-\u097F]/g) || []).length;
            const thaiCount = (text.match(/[\u0E00-\u0E7F]/g) || []).length;
            const hangulCount = (text.match(/[\uAC00-\uD7AF\u1100-\u11FF]/g) || []).length;
            const hiraganaKatakanaCount = (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length;
            const hanziCount = (text.match(/[\u4E00-\u9FFF]/g) || []).length;
            
            const counts = [
                { lang: 'he', count: hebrewCount },
                { lang: 'ar', count: arabicCount },
                { lang: 'ru', count: cyrillicCount },
                { lang: 'el', count: greekCount },
                { lang: 'hi', count: devanagariCount },
                { lang: 'th', count: thaiCount },
                { lang: 'ko', count: hangulCount },
                { lang: 'ja', count: hiraganaKatakanaCount },
                { lang: 'zh', count: hanziCount }
            ];
            
            let maxUnicode = { lang: null, count: 0 };
            for (const item of counts) {
                if (item.count > maxUnicode.count) {
                    maxUnicode = item;
                }
            }
            
            if (hiraganaKatakanaCount > 0) {
                return 'ja';
            }
            
            if (maxUnicode.count > 0) {
                return maxUnicode.lang;
            }
            
            // 2. Stop-word mapping for popular Latin-script languages
            const words = normalizedText.split(/\s+/).map(w => w.replace(/[^a-z]/g, '')).filter(w => w.length > 0);
            if (words.length === 0) return 'en';
            
            const LANG_STOPWORDS = {
                en: ['the', 'and', 'you', 'that', 'was', 'for', 'on', 'are', 'with', 'as', 'this', 'have', 'but', 'not', 'they', 'about', 'what', 'there', 'from'],
                es: ['el', 'la', 'los', 'las', 'un', 'una', 'con', 'por', 'para', 'como', 'que', 'este', 'esta', 'pero', 'sus', 'del', 'muy', 'todo', 'todos'],
                fr: ['le', 'la', 'les', 'un', 'une', 'et', 'est', 'dans', 'pour', 'avec', 'mais', 'pas', 'pourquoi', 'votre', 'sur', 'plus', 'nous', 'vous', 'qui'],
                de: ['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'mit', 'von', 'für', 'aber', 'nicht', 'sich', 'auch', 'dem', 'den', 'des', 'auf', 'zu'],
                it: ['il', 'la', 'i', 'gli', 'un', 'una', 'di', 'per', 'con', 'ma', 'non', 'questo', 'questa', 'come', 'del', 'della', 'sono', 'che', 'piu', 'tutto'],
                pt: ['o', 'a', 'os', 'as', 'um', 'uma', 'with', 'por', 'para', 'como', 'que', 'este', 'esta', 'mas', 'não', 'dos', 'das', 'mais'],
                tr: ['bir', 've', 'bu', 'ne', 'için', 'de', 'da', 'gibi', 'ama', 'o', 'çok', 'her', 'ya', 'ile', 'en', 'olan', 'olarak', 'daha'],
                pl: ['i', 'w', 'na', 'z', 'do', 'że', 'to', 'nie', 'jest', 'jak', 'dla', 'ale', 'co', 'po', 'za', 'tak', 'być', 'jego'],
                nl: ['de', 'het', 'een', 'en', 'van', 'in', 'is', 'dat', 'op', 'met', 'voor', 'niet', 'hij', 'ze', 'we', 'er', 'om', 'te'],
                sv: ['och', 'i', 'att', 'en', 'ett', 'är', 'på', 'av', 'with', 'som', 'inte', 'för', 'den', 'det', 'vi', 'han', 'hon', 'om']
            };
            
            const scores = {};
            for (const lang in LANG_STOPWORDS) {
                scores[lang] = 0;
            }
            
            for (const word of words) {
                for (const lang in LANG_STOPWORDS) {
                    if (LANG_STOPWORDS[lang].includes(word)) {
                        scores[lang]++;
                    }
                }
            }
            
            let bestLang = 'en';
            let maxScore = 0;
            for (const lang in scores) {
                if (scores[lang] > maxScore) {
                    maxScore = scores[lang];
                    bestLang = lang;
                }
            }
            
            return maxScore > 0 ? bestLang : 'en';
        };

        if (SpeechRecognitionAPI) {
            recognition = new SpeechRecognitionAPI();
            recognition.lang = currentInputLang;
            recognition.interimResults = false;
            recognition.maxAlternatives = 1;
            recognition.onstart = () => { isRecording = true; micBtn.classList.add('recording'); };
            recognition.onend = () => { isRecording = false; micBtn.classList.remove('recording'); };
            recognition.onerror = (e) => { console.error("Speech error:", e.error); isRecording = false; micBtn.classList.remove('recording'); };
            recognition.onresult = (event) => { const transcript = event.results[0][0].transcript; chatInput.value = transcript; askClaude(transcript); };
        } else {
            micBtn.title = "Speech recognition is not supported in this browser";
            micBtn.style.opacity = "0.4";
        }

        let speechUnlocked = false;
        const unlockSpeech = () => {
            if (speechUnlocked || !('speechSynthesis' in window)) return;
            speechUnlocked = true;
            try {
                if (window.speechSynthesis.resume) window.speechSynthesis.resume();
            } catch(e){}
        };
        document.addEventListener('click', unlockSpeech, { once: true });
        document.addEventListener('keydown', unlockSpeech, { once: true });
        document.addEventListener('touchstart', unlockSpeech, { once: true });

        micBtn.addEventListener('click', () => {
            unlockSpeech();
            if (!recognition) return;
            if (isRecording) {
                recognition.stop();
            } else {
                if ('speechSynthesis' in window && window.speechSynthesis) { isSpeechCanceled = true; window.speechSynthesis.cancel(); }
                const typedText = chatInput.value.trim();
                if (typedText) {
                    const detected = detectTextLangPrefix(typedText);
                    recognition.lang = getLanguageLocale(detected);
                } else {
                    recognition.lang = currentInputLang;
                }
                recognition.start();
            }
        });
        if (webSearchBtn) {
            webSearchBtn.addEventListener('click', () => {
                webSearchEnabled = !webSearchEnabled;
                if (webSearchEnabled) {
                    webSearchBtn.style.color = '#3b82f6';
                    webSearchBtn.style.backgroundColor = 'rgba(59, 130, 246, 0.15)';
                    webSearchBtn.style.boxShadow = '0 0 8px rgba(59, 130, 246, 0.4)';
                    webSearchBtn.title = "Web Search Enabled";
                } else {
                    webSearchBtn.style.color = '';
                    webSearchBtn.style.backgroundColor = '';
                    webSearchBtn.style.boxShadow = '';
                    webSearchBtn.title = "Toggle Web Search";
                }
                if (typeof renderCapabilityTags === 'function') renderCapabilityTags();
            });
        }
        let activeChatController = null;
        let chatThinkingInterval = null;

        const escapeHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

        const SCRIPT_LANGS = new Set(['bash', 'sh', 'ps1', 'cmd', 'powershell', 'node', 'js', 'javascript', 'typescript', 'ts', 'go', 'rs', 'python', 'py', 'shell', 'terminal', 'console', 'zsh']);

        const looksLikeShellScript = (code) => {
            const src = String(code || '').trim();
            if (!src || src.includes('```')) return false;
            if (/^#!\/usr\/bin\/env\s+(bash|sh|zsh)/i.test(src)) return true;
            if (/^(sudo |cd |mkdir |rmdir |rm |cp |mv |echo |cat |grep |curl |wget |git |npm |npx |yarn |pnpm |pip |python |py |node |bash |sh |powershell |pwsh |export |source |\.\/|\$env:|Get-|Set-|New-|Remove-|Write-|Invoke-)/im.test(src)) return true;
            if (/&&|\|\||;\s*\n/.test(src) && !/^(import |from |def |class |const |let |var |function )/m.test(src)) return true;
            return false;
        };

        const detectScriptLanguage = (langTag, code) => {
            const l = String(langTag || '').toLowerCase().trim();
            if (SCRIPT_LANGS.has(l)) {
                if (l === 'py') return 'python';
                if (l === 'js' || l === 'ts') return 'javascript';
                if (l === 'shell' || l === 'terminal' || l === 'console' || l === 'zsh') return null;
                return l;
            }
            const src = String(code || '').trim();
            if (!src) return null;
            const first = src.split('\n')[0] || '';
            if (/^#!\/.*python/i.test(first)) return 'python';
            if (/^#!\/.*\/(ba)?sh/i.test(first)) return 'bash';
            if (/^#!\/.*node/i.test(first)) return 'javascript';
            if (/^(import |from |def |print\(|if __name__\s*==)/m.test(src)) return 'python';
            if (/^(const |let |var |function |console\.|require\()/m.test(src)) return 'javascript';
            if (/^(\$env:|Get-|Set-|New-|Remove-|Write-|Invoke-)/im.test(src)) return 'powershell';
            if (looksLikeShellScript(src)) return null;
            return null;
        };

        const isRunnableCodeBlock = (langTag, code) => {
            const detected = detectScriptLanguage(langTag, code);
            if (detected) return true;
            if (looksLikeShellScript(code)) return true;
            const l = String(langTag || '').toLowerCase().trim();
            return SCRIPT_LANGS.has(l);
        };

        const requestToolApproval = ({ title, description, command, anchor, inline, approveAll }) => {
            return new Promise((resolve) => {
                const bar = document.createElement('div');
                bar.className = 'deus-tool-approval' + (inline ? ' deus-tool-approval-inline' : '');
                const cmdPreview = command ? `<code class="deus-tool-approval-cmd">${escapeHtml(String(command).slice(0, 180))}${command.length > 180 ? '…' : ''}</code>` : '';
                bar.innerHTML = `
                    <div class="deus-tool-approval-body">
                        ${title ? `<span class="deus-tool-approval-title">${escapeHtml(title)}</span>` : ''}
                        ${description ? `<span class="deus-tool-approval-desc">${escapeHtml(description)}</span>` : ''}
                        ${cmdPreview}
                    </div>
                    <div class="deus-tool-approval-actions">
                        <button type="button" class="deus-tool-approval-btn deus-tool-approval-reject">No</button>
                        <button type="button" class="deus-tool-approval-btn deus-tool-approval-approve">Run</button>
                        ${approveAll ? '<button type="button" class="deus-tool-approval-btn deus-tool-approval-approve-all">All</button>' : ''}
                    </div>
                `;
                const finish = (approved) => {
                    bar.remove();
                    resolve(approved);
                };
                bar.querySelector('.deus-tool-approval-approve').addEventListener('click', () => finish(true));
                bar.querySelector('.deus-tool-approval-reject').addEventListener('click', () => finish(false));
                if (approveAll) {
                    const allBtn = bar.querySelector('.deus-tool-approval-approve-all');
                    if (allBtn) allBtn.addEventListener('click', () => finish('all'));
                }
                if (anchor) {
                    const header = anchor.querySelector('.terminal-header');
                    if (header && header.nextSibling) anchor.insertBefore(bar, header.nextSibling);
                    else anchor.appendChild(bar);
                } else {
                    const wrapper = document.querySelector('.controls-wrapper');
                    if (wrapper) wrapper.insertBefore(bar, wrapper.firstChild);
                    else document.body.appendChild(bar);
                }
            });
        };
        window.requestToolApproval = requestToolApproval;

        const captureWorkingMemoryFromChat = () => {
            if (!currentChatMessages.length) return workingMemory;
            const snippet = currentChatMessages
                .slice(-8)
                .map((m) => {
                    const role = m.role === 'ai' ? 'assistant' : 'user';
                    const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
                    return text ? `${role}: ${text}` : null;
                })
                .filter(Boolean)
                .join('\n');
            if (!snippet) return workingMemory;
            const merged = [workingMemory, '---', snippet].filter(Boolean).join('\n').slice(-6000);
            workingMemory = merged;
            deusStorage.setItem('deus_working_memory', workingMemory);
            return workingMemory;
        };

        // Soft clear: wipe the visible conversation, keep Cursor agent + working memory.
        const softClearChat = ({ silent = false } = {}) => {
            captureWorkingMemoryFromChat();
            if (isLoadingChat && activeChatController) {
                try { activeChatController.abort(); } catch (_) {}
            }
            chatHistoryContainer.innerHTML = '';
            chatHistoryContainer.classList.add('empty');
            chatResponse.innerHTML = '';
            chatResponse.classList.add('empty');
            currentFullText = '';
            currentQuestion = '';
            currentChatMessages = [];
            // Keep currentCursorAgentId + workingMemory on purpose.
            attachedFiles = [];
            if (typeof updateAttachmentPreview === 'function') updateAttachmentPreview();
            if (window.speechSynthesis?.speaking) { isSpeechCanceled = true; window.speechSynthesis.cancel(); }
            deusStorage.removeItem('deus_active_chat');
            if (typeof renderRecentConversations === 'function') renderRecentConversations();
            if (!silent) showAlert('CLEARED · MEMORY KEPT');
            // Small system cue in the empty chat so the user knows context survived.
            if (workingMemory) {
                const tip = document.createElement('div');
                tip.className = 'chat-message ai';
                tip.style.opacity = '0.65';
                tip.style.fontSize = '12px';
                tip.innerText = 'Chat cleared. I still remember what we\'re working on — ask the next question.';
                chatHistoryContainer.appendChild(tip);
                chatHistoryContainer.classList.remove('empty');
            }
        };

        function startTemporaryIncognitoChat({ silent = true } = {}) {
            if (isLoadingChat && activeChatController) {
                try { activeChatController.abort(); } catch (_) { /* ignore */ }
            }
            isLoadingChat = false;
            if (chatThinkingInterval) {
                clearInterval(chatThinkingInterval);
                chatThinkingInterval = null;
            }
            chatHistoryContainer.innerHTML = '';
            chatHistoryContainer.classList.add('empty');
            chatResponse.innerHTML = '';
            chatResponse.classList.add('empty');
            currentFullText = '';
            currentQuestion = '';
            currentChatMessages = [];
            currentCursorAgentId = null;
            activeNoteID = null;
            attachedFiles = [];
            if (typeof wordSpans !== 'undefined') wordSpans = [];
            if (typeof currentSpeakingSpan !== 'undefined') currentSpeakingSpan = null;
            if (typeof updateAttachmentPreview === 'function') updateAttachmentPreview();
            if (window.speechSynthesis?.speaking) {
                isSpeechCanceled = true;
                window.speechSynthesis.cancel();
            }
            deusStorage.removeItem('deus_active_chat');
            if (typeof renderRecentConversations === 'function') renderRecentConversations();
            if (typeof updateChatScrollTopVisibility === 'function') updateChatScrollTopVisibility();
            if (!silent) showAlert('INCOGNITO · TEMP CHAT');
        }

        const handleSendChat = () => {
            if (isLoadingChat && activeChatController) {
                activeChatController.abort();
                activeChatController = null;
                isLoadingChat = false;
                if (!chatInput.value.trim() && attachedFiles.length === 0) {
                    return;
                }
            }
            unlockSpeech();
            if ('speechSynthesis' in window && !isMuted) {
                try {
                    if (window.speechSynthesis.resume) window.speechSynthesis.resume();
                    const primer = new SpeechSynthesisUtterance('a');
                    primer.volume = 0;
                    primer.rate = 10;
                    window.speechSynthesis.speak(primer);
                } catch (e) {}
            }
            const text = chatInput.value.trim();
            // Typing "clear" / "נקה" resets the visible chat without wiping working memory.
            if (/^(clear|נקה|נקה הכל|clear chat)$/i.test(text) && attachedFiles.length === 0) {
                chatInput.value = '';
                adjustTextareaHeight(chatInput);
                softClearChat();
                return;
            }
            if (text || attachedFiles.length > 0) {
                if (window.editingMessageTime) {
                    const idx = currentChatMessages.findIndex(m => m.time === window.editingMessageTime && m.text === window.editingMessageText);
                    if (idx > -1) {
                        currentChatMessages = currentChatMessages.slice(0, idx);
                        isLoadingChat = true;
                        const container = chatHistoryContainer;
                        container.innerHTML = '';
                        currentChatMessages.forEach(msg => {
                            addMessageToHistory(msg.role, msg.text, msg.time, msg.attachments, { model: msg.model, provider: msg.provider });
                        });
                        isLoadingChat = false;
                        chatResponse.innerHTML = '';
                        chatResponse.classList.add('empty');
                        if (window.syncChatsToProIde) window.syncChatsToProIde();
                    }
                    window.editingMessageTime = null;
                    window.editingMessageText = null;
                }
                const tempAttachments = [...attachedFiles];
                askClaude(text || "Attached files context:", tempAttachments);
                attachedFiles = [];
                updateAttachmentPreview();
                chatInput.value = "";
                adjustTextareaHeight(chatInput);
            }
        };

        if (randomIdeaBtn && chatInput) {
            const promptIdeas = [
                "Build a Python script that organizes files in a directory by extension",
                "Create a React Pomodoro timer application with customizable intervals",
                "Write a shell script to automate backing up a PostgreSQL database",
                "Develop a Chrome extension that summarizes long articles using AI",
                "Build a real-time chat application using Node.js, Socket.io, and React",
                "Create a CLI tool in Go to fetch and display the local weather forecast",
                "Write a script that monitors a website for changes and sends an email alert",
                "Develop a markdown to HTML converter tool in Python",
                "Create a personal finance dashboard app with React and Chart.js",
                "Build an AI-powered code reviewer using the OpenAI API"
            ];
            randomIdeaBtn.addEventListener('click', () => {
                chatInput.value = promptIdeas[Math.floor(Math.random() * promptIdeas.length)];
                adjustTextareaHeight(chatInput);
            });
        }

        sendBtn.addEventListener('click', handleSendChat);

        // Format bytes utility
        function formatBytes(bytes) {
            if (bytes === 0) return '0 B';
            const k = 1024;
            const sizes = ['B', 'KB', 'MB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
        }

        // Render/update attachment previews
        const updateAttachmentPreview = () => {
            if (!attachmentPreview) return;
            if (attachedFiles.length === 0) {
                attachmentPreview.style.display = 'none';
                attachmentPreview.innerHTML = '';
                return;
            }
            attachmentPreview.style.display = 'flex';
            attachmentPreview.innerHTML = '';
            
            attachedFiles.forEach((file, index) => {
                const chip = document.createElement('div');
                chip.className = 'attachment-chip';
                
                if (file.isImage) {
                    const img = document.createElement('img');
                    img.src = file.content;
                    chip.appendChild(img);
                } else {
                    const icon = document.createElement('span');
                    icon.className = 'attachment-chip-icon';
                    icon.innerText = '📄';
                    chip.appendChild(icon);
                }
                
                const name = document.createElement('span');
                name.className = 'attachment-chip-name';
                name.innerText = file.name;
                chip.appendChild(name);
                
                const size = document.createElement('span');
                size.className = 'attachment-chip-size';
                size.innerText = formatBytes(file.size);
                chip.appendChild(size);
                
                const removeBtn = document.createElement('button');
                removeBtn.className = 'attachment-chip-remove';
                removeBtn.innerHTML = '×';
                removeBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    attachedFiles.splice(index, 1);
                    updateAttachmentPreview();
                });
                chip.appendChild(removeBtn);
                
                attachmentPreview.appendChild(chip);
            });
        };

        // File Selection Handlers
        attachBtn.addEventListener('click', () => {
            chatFileInput.click();
        });

        const handleSelectedFiles = (files) => {
            if (!files || files.length === 0) return;
            Array.from(files).forEach(file => {
                // Limit file size to 5MB for safety
                if (file.size > 5 * 1024 * 1024) {
                    showAlert("FILE TOO LARGE (MAX 5MB)");
                    return;
                }
                
                const reader = new FileReader();
                const isImg = file.type.startsWith('image/');
                
                reader.onload = (e) => {
                    const content = e.target.result;
                    // Prevent duplicate files
                    if (attachedFiles.some(f => f.name === file.name && f.size === file.size)) return;
                    
                    attachedFiles.push({
                        name: file.name,
                        size: file.size,
                        type: file.type,
                        content: content,
                        isImage: isImg
                    });
                    updateAttachmentPreview();
                    
                    // (Removed automatic scroll down on file add so chat can be used in windowed mode)
                };
                
                if (isImg) {
                    reader.readAsDataURL(file);
                } else {
                    reader.readAsText(file);
                }
            });
            // Clear value to allow re-selection
            chatFileInput.value = '';
        };

        chatFileInput.addEventListener('change', (e) => {
            handleSelectedFiles(e.target.files);
        });

        // Drag & Drop onto Chat Container
        const chatContainer = document.querySelector('.chat-container');
        if (chatContainer) {
            ['dragenter', 'dragover'].forEach(eventName => {
                chatContainer.addEventListener(eventName, (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    chatContainer.classList.add('drag-over');
                }, false);
            });

            ['dragleave', 'drop'].forEach(eventName => {
                chatContainer.addEventListener(eventName, (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    chatContainer.classList.remove('drag-over');
                }, false);
            });

            chatContainer.addEventListener('drop', (e) => {
                const dt = e.dataTransfer;
                const files = dt.files;
                handleSelectedFiles(files);
            }, false);
        }

        chatInput.addEventListener('input', () => adjustTextareaHeight(chatInput));
        chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                if (!e.shiftKey) {
                    e.preventDefault();
                    handleSendChat();
                } else {
                    setTimeout(() => adjustTextareaHeight(chatInput), 0);
                }
            }
        });

        let isMuted = false;
        let currentFullText = "";
        let currentQuestion = "";
        let isIncognito = false;
        const updateIncognitoApiWarning = () => {
            const warning = document.getElementById('incognitoApiWarning');
            if (isIncognito && aiProvider !== 'local') {
                warning.style.display = 'block';
            } else {
                warning.style.display = 'none';
            }
        };
        const muteToggleBtn = document.getElementById('muteToggleBtn');

        const SPEAKER_ON_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
        const SPEAKER_OFF_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

        const applyMuteState = () => {
            muteToggleBtn.classList.toggle('muted', isMuted);
            muteToggleBtn.innerHTML = isMuted ? SPEAKER_OFF_SVG : SPEAKER_ON_SVG;
            muteToggleBtn.title = isMuted ? 'Unmute Sounds & Voice' : 'Mute Sounds & Voice';
        };

        // Restore persisted mute state (shared with all pages via DeusSounds)
        if (window.DeusSounds && DeusSounds.isMuted()) {
            isMuted = true;
            applyMuteState();
        }

        muteToggleBtn.addEventListener('click', () => {
            isMuted = !isMuted;
            if (window.DeusSounds) DeusSounds.setMuted(isMuted);
            if (isMuted && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                resetTTSButtons();
            }
            applyMuteState();
            // Soft confirmation when sound comes back on
            if (!isMuted && window.DeusSounds) DeusSounds.toggle();
        });

        const incognitoBtn = document.getElementById('incognitoBtn');
        const chatHistoryContainer = document.getElementById('chatHistory');
        const handleWordClick = (e) => {
            if (e.target.classList.contains('word')) {
                const charStart = parseInt(e.target.dataset.start, 10);
                const msgEl = e.target.closest('.chat-message');
                if (msgEl) {
                    const fullText = msgEl.dataset.fullText || msgEl.innerText;
                    if (fullText) speakText(fullText, charStart, msgEl);
                }
            }
        };
        chatHistoryContainer.addEventListener('click', handleWordClick);
        const activeChatResponse = document.getElementById('chatResponse');
        if (activeChatResponse) {
            activeChatResponse.addEventListener('click', handleWordClick);
        }
        const minimizeChatBtn = document.getElementById('minimizeChatBtn');
        const chatScrollTopWrap = document.getElementById('chatScrollTopWrap');
        const chatScrollTopBtn = document.getElementById('chatScrollTopBtn');

        const updateChatScrollTopVisibility = () => {
            if (!chatScrollTopWrap) return;
            const expanded = document.body.classList.contains('chat-scrolled-down');
            chatScrollTopWrap.classList.toggle('visible', expanded);
            chatScrollTopWrap.setAttribute('aria-hidden', expanded ? 'false' : 'true');
        };

        if (chatScrollTopBtn) {
            chatScrollTopBtn.addEventListener('click', () => {
                if (document.body.classList.contains('chat-scrolled-down')) {
                    collapseChatFromFullscreen({ fast: lastExpandAnimationFast });
                }
            });
        }
        window.addEventListener('resize', updateChatScrollTopVisibility, { passive: true });

        if (minimizeChatBtn) {
            minimizeChatBtn.addEventListener('click', () => {
                if (document.body.classList.contains('chat-scrolled-down')) {
                    collapseChatFromFullscreen({ fast: lastExpandAnimationFast });
                    return;
                }
                resetChatScrollPrime();
                document.body.classList.remove('chat-scrolled-down');
                toggleIntroMode(true);
            });
        }

        incognitoBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const enteringIncognito = !isIncognito;
            isIncognito = !isIncognito;
            incognitoBtn.classList.toggle('active', isIncognito);
            document.body.classList.toggle('incognito-mode-active', isIncognito);
            updateIncognitoApiWarning();
            
            if (enteringIncognito) {
                startTemporaryIncognitoChat({ silent: true });
            } else if (currentChatMessages.length === 0) {
                renderRecentConversations();
            }

            setMode(userSelectedMode, userSelectedBtn);
        });

        
        const saveActiveChat = () => {
            if (isIncognito || currentChatMessages.length === 0) {
                deusStorage.removeItem('deus_active_chat');
                return;
            }
            deusStorage.setItem('deus_active_chat', JSON.stringify({
                messages: currentChatMessages,
                cursorAgentId: currentCursorAgentId,
                activeNoteID: typeof activeNoteID !== 'undefined' ? activeNoteID : null
            }));
            
            if (typeof activeNoteID !== 'undefined' && activeNoteID) {
                const existingNote = stickyNotes.find(n => n.id === activeNoteID);
                if (existingNote) {
                    existingNote.messages = JSON.parse(JSON.stringify(currentChatMessages));
                    existingNote.cursorAgentId = currentCursorAgentId;
                    deusStorage.setItem('deus_sticky_notes', JSON.stringify(stickyNotes));
                }
            }
        };

        const loadActiveChatFromStorage = () => {
            try {
                const stored = deusStorage.getItem('deus_active_chat');
                if (stored) {
                    const data = JSON.parse(stored);
                    if (data && data.messages && data.messages.length > 0) {
                        isLoadingChat = true;
                        chatHistoryContainer.innerHTML = '';
                        currentChatMessages = JSON.parse(JSON.stringify(data.messages));
                        if (data.cursorAgentId) currentCursorAgentId = data.cursorAgentId;
                        data.messages.forEach(msg => {
                            addMessageToHistory(msg.role, msg.text, msg.time, msg.attachments, { model: msg.model, provider: msg.provider });
                        });
                        if (data.activeNoteID) {
                            activeNoteID = data.activeNoteID;
                        }
                        isLoadingChat = false;
                        // We intentionally do NOT disable intro mode here so it only opens on click
                    }
                }
            } catch (err) {
                console.error("Failed to load active chat:", err);
            }
        };

const addMessageToHistory = (role, text, time, attachments = [], options = {}) => {
            if (!text && (!attachments || attachments.length === 0)) return;
            const msgTime = time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const msgModel = options.model;
            const msgProvider = options.provider;
            if (!isLoadingChat) {
                const entry = { role, text, time: msgTime, attachments };
                if (role === 'ai') {
                    entry.model = msgModel || aiModel;
                    entry.provider = msgProvider || aiProvider;
                }
                currentChatMessages.push(entry);
                if (window.syncChatsToProIde) window.syncChatsToProIde();
                saveActiveChat();
                
                if (!isIncognito) {
                    if (!activeNoteID) {
                        // Instantiate note immediately on first message if none exists
                        const newNote = {
                            id: Date.now().toString(),
                            name: text.substring(0, 24) || "New Chat",
                            messages: JSON.parse(JSON.stringify(currentChatMessages)),
                            color: 'yellow',
                            isCollapsed: false,
                            isMinimized: true,
                            isConfiguring: false,
                            isArchived: false,
                            createdAt: new Date().toISOString(),
                            lastReadCount: currentChatMessages.length,
                            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                            x: 40,
                            y: (() => {
                                const active = stickyNotes.filter(n => !n.isArchived);
                                return active.length ? Math.max(...active.map(n => n.y)) + 150 : 40;
                            })()
                        };
                        stickyNotes.push(newNote);
                        activeNoteID = newNote.id;
                        saveStickyNotesToStorage();
                        if (typeof renderStickyNotes === 'function') renderStickyNotes();
                    } else {
                        // Sync existing note
                        const existingNote = stickyNotes.find(n => n.id === activeNoteID);
                        if (existingNote) {
                            existingNote.messages = JSON.parse(JSON.stringify(currentChatMessages));
                            existingNote.totalTokens = getNoteTotalTokens(existingNote);
                            if (String(activeNoteID) === String(existingNote.id)) {
                                existingNote.lastReadCount = currentChatMessages.length;
                            }
                            if (currentChatMessages.length === 1 && existingNote.name === "New Chat") {
                                existingNote.name = text.substring(0, 24);
                                if (typeof renderStickyNotes === 'function') renderStickyNotes();
                            }
                            saveStickyNotesToStorage();
                        }
                    }
                }
            }
            const container = chatHistoryContainer;
            
            // If this is the first message in the chat session, clear the Recent Conversations list
            if (currentChatMessages.length === 1 && !isLoadingChat && !isIncognito) {
                container.innerHTML = '';
            }
            
            if (role === 'ai') {
                const wrapper = document.createElement('div');
                wrapper.className = 'ai-message-wrapper';
                
                const avatar = document.createElement('div');
                avatar.className = 'ai-avatar-container';
                avatar.innerHTML = `
                    <canvas class="mini-eye-canvas" width="512" height="512"></canvas>
                `;
                
                const textContainer = document.createElement('div');
                textContainer.style.display = 'flex';
                textContainer.style.flexDirection = 'column';
                textContainer.style.alignItems = 'flex-start';
                textContainer.style.maxWidth = '90%';
                
                const msgDiv = document.createElement('div');
                msgDiv.className = `chat-message ai`;
                msgDiv.dataset.fullText = text;

                const responseModel = msgModel || aiModel;
                const responseProvider = msgProvider || aiProvider;
                const modelTag = createResponseModelTag(responseModel, responseProvider);
                
                const prevResponseTarget = chatResponse;
                chatResponse = msgDiv;
                renderAnswerWithWordSpans(text);
                chatResponse = prevResponseTarget;
                
                const timeSpan = document.createElement('span');
                timeSpan.className = 'chat-message-time';
                timeSpan.innerText = msgTime;
                timeSpan.style.fontSize = '9px';
                timeSpan.style.opacity = '0.4';
                
                                                const actionsBar = document.createElement('div');
                actionsBar.className = 'msg-actions-bar';
                
                const copyBtn = document.createElement('button');
                copyBtn.className = 'msg-action-btn';
                copyBtn.title = 'Copy';
                copyBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
                copyBtn.addEventListener('click', () => { navigator.clipboard.writeText(text); copyBtn.style.color = '#10b981'; setTimeout(() => copyBtn.style.color = '', 1000); });
                
                const stopBtn = document.createElement('button');
                stopBtn.className = 'msg-action-btn';
                stopBtn.title = 'Stop Voice';
                stopBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
                stopBtn.addEventListener('click', () => { 
                    if (window.speechSynthesis) {
                        if (window.speechSynthesis.resume) window.speechSynthesis.resume();
                        window.speechSynthesis.cancel(); 
                    }
                    if (typeof isSpeechCanceled !== 'undefined') isSpeechCanceled = true; 
                });
                
                const revertBtn = document.createElement('button');
                revertBtn.className = 'msg-action-btn';
                revertBtn.title = 'Revert to this';
                revertBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>`;
                revertBtn.addEventListener('click', () => { document.getElementById('chatInput').value = text; });

                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'msg-action-btn';
                deleteBtn.title = 'Delete';
                deleteBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path></svg>`;
                deleteBtn.addEventListener('click', () => {
                    wrapper.remove();
                    const idx = currentChatMessages.findIndex(m => m.time === msgTime && m.text === text);
                    if (idx > -1) currentChatMessages.splice(idx, 1);
                    if (window.syncChatsToProIde) window.syncChatsToProIde();
                    saveActiveChat();
                });
                
                actionsBar.appendChild(copyBtn);
                actionsBar.appendChild(stopBtn);
                actionsBar.appendChild(revertBtn);
                actionsBar.appendChild(deleteBtn);
                
                const bottomRow = document.createElement('div');
                bottomRow.style.display = 'flex';
                bottomRow.style.alignItems = 'center';
                bottomRow.style.justifyContent = 'space-between';
                bottomRow.style.width = '100%';
                bottomRow.style.marginTop = '4px';
                bottomRow.style.marginRight = '12px';
                bottomRow.appendChild(actionsBar);
                bottomRow.appendChild(timeSpan);
                
                textContainer.appendChild(modelTag);
                textContainer.appendChild(msgDiv);
                textContainer.appendChild(bottomRow);
                
                wrapper.appendChild(avatar);
                wrapper.appendChild(textContainer);
                
                if (attachments && attachments.length > 0) {
                    const attachmentsDiv = document.createElement('div');
                    attachmentsDiv.className = 'chat-message-attachments';
                    attachments.forEach(fileData => {
                        const img = document.createElement('img');
                        img.src = fileData;
                        attachmentsDiv.appendChild(img);
                    });
                    textContainer.insertBefore(attachmentsDiv, modelTag);
                }
                
                container.appendChild(wrapper);
                
                if (typeof charStart !== 'undefined' && !isNaN(charStart) && currentFullText && typeof speakText === 'function' && typeof messageEl !== 'undefined') speakText(currentFullText, charStart, messageEl);
            } else if (role === 'user') {
                const wrapper = document.createElement('div');
                wrapper.className = 'user-message-wrapper';
                wrapper.style.display = 'flex';
                wrapper.style.flexDirection = 'column';
                wrapper.style.alignItems = 'flex-end';
                
                const msgDiv = document.createElement('div');
                msgDiv.className = 'chat-message user';
                msgDiv.innerText = text;

                const toolsDiv = document.createElement('div');
                toolsDiv.className = 'user-msg-tools';
                toolsDiv.style.display = 'flex';
                toolsDiv.style.alignItems = 'center';
                toolsDiv.style.gap = '4px';
                toolsDiv.style.marginTop = '4px';
                toolsDiv.style.opacity = '0';
                toolsDiv.style.transition = 'opacity 0.2s';
                
                wrapper.addEventListener('mouseenter', () => toolsDiv.style.opacity = '1');
                wrapper.addEventListener('mouseleave', () => toolsDiv.style.opacity = '0');

                const editBtn = document.createElement('button');
                editBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`;
                editBtn.title = "Edit";
                editBtn.style.background = 'transparent';
                editBtn.style.border = 'none';
                editBtn.style.color = 'rgba(255,255,255,0.4)';
                editBtn.style.padding = '2px 4px';
                editBtn.style.cursor = 'pointer';
                editBtn.style.display = 'flex';
                editBtn.style.alignItems = 'center';
                editBtn.style.transition = 'color 0.2s';
                editBtn.addEventListener('mouseenter', () => editBtn.style.color = 'rgba(255,255,255,0.9)');
                editBtn.addEventListener('mouseleave', () => editBtn.style.color = 'rgba(255,255,255,0.4)');
                
                editBtn.addEventListener('click', () => {
                    msgDiv.style.display = 'none';
                    toolsDiv.style.display = 'none';

                    const editContainer = document.createElement('div');
                    editContainer.className = 'msg-edit-container';

                    const textarea = document.createElement('textarea');
                    textarea.className = 'msg-edit-textarea';
                    textarea.value = text;

                    const actions = document.createElement('div');
                    actions.className = 'msg-edit-actions';

                    const cancelBtn = document.createElement('button');
                    cancelBtn.type = 'button';
                    cancelBtn.className = 'msg-edit-btn';
                    cancelBtn.innerText = 'Cancel';
                    cancelBtn.addEventListener('click', () => {
                        wrapper.removeChild(editContainer);
                        msgDiv.style.display = 'block';
                        toolsDiv.style.display = 'flex';
                    });

                    const saveBtn = document.createElement('button');
                    saveBtn.type = 'button';
                    saveBtn.className = 'msg-edit-btn msg-edit-btn--save';
                    saveBtn.innerText = 'Save';
                    saveBtn.addEventListener('click', () => {
                        const newText = textarea.value.trim();
                        if (!newText) return;

                        const allUserDivs = Array.from(chatHistoryContainer.querySelectorAll('.user-message-wrapper'));
                        const myIndex = allUserDivs.indexOf(wrapper);
                        let msgIndex = -1;
                        let currentUserCount = -1;
                        for (let i = 0; i < currentChatMessages.length; i++) {
                            if (currentChatMessages[i].role === 'user') {
                                currentUserCount++;
                                if (currentUserCount === myIndex) {
                                    msgIndex = i;
                                    break;
                                }
                            }
                        }

                        if (msgIndex !== -1) {
                            const originalMessage = currentChatMessages[msgIndex];
                            
                            currentChatMessages = currentChatMessages.slice(0, msgIndex);
                            chatHistoryContainer.innerHTML = '';
                            const tempLoading = isLoadingChat;
                            isLoadingChat = true;
                            currentChatMessages.forEach(msg => {
                                addMessageToHistory(msg.role, msg.text, msg.time, msg.attachments, { model: msg.model, provider: msg.provider });
                            });
                            isLoadingChat = tempLoading;
                            saveActiveChat();

                            if (originalMessage.attachments && originalMessage.attachments.length > 0) {
                                attachedFiles = [...originalMessage.attachments];
                                if (typeof updateAttachmentPreview === 'function') updateAttachmentPreview();
                            }

                            chatInput.value = newText;
                            chatInput.dispatchEvent(new Event('input'));
                            handleSendChat();
                        }
                    });

                    actions.appendChild(cancelBtn);
                    actions.appendChild(saveBtn);
                    editContainer.appendChild(textarea);
                    editContainer.appendChild(actions);

                    wrapper.insertBefore(editContainer, toolsDiv);
                    textarea.focus();
                    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
                });
                
                toolsDiv.appendChild(editBtn);
                
                const timeSpan = document.createElement('span');
                timeSpan.className = 'chat-message-time';
                timeSpan.innerText = msgTime;
                
                if (attachments && attachments.length > 0) {
                    const attachmentsDiv = document.createElement('div');
                    attachmentsDiv.className = 'chat-message-attachments';
                    attachments.forEach(fileData => {
                        const img = document.createElement('img');
                        img.src = fileData;
                        attachmentsDiv.appendChild(img);
                    });
                    wrapper.appendChild(attachmentsDiv);
                }
                
                wrapper.appendChild(msgDiv);
                wrapper.appendChild(toolsDiv);
                wrapper.appendChild(timeSpan);
                container.appendChild(wrapper);
            }
        };

        let wordSpans = [];

        function buildFibRows(config) {
            return window.DeusTradingEngine ? window.DeusTradingEngine.buildFibRows(config) : [];
        }

        function buildDeusTradingChartHtml(config) {
            if (window.DeusTradingEngine) return window.DeusTradingEngine.buildTradingChartHtml(config);
            return '<!DOCTYPE html><html><body><div style="color:#ef5350;font-family:monospace;padding:20px;">[DEUS Engine] Trading engine not loaded</div></body></html>';
        }

        function createDeusChartEmbed(title) {
            setupDeusChartLiveListener();
            const wrap = document.createElement('div');
            wrap.className = 'deus-chart-embed deus-trading-chart';
            const iframe = document.createElement('iframe');
            iframe.className = 'deus-chart-frame';
            iframe.title = title || 'DEUS Trading Engine';
            iframe.setAttribute('allowfullscreen', 'true');
            wrap.appendChild(iframe);
            return { wrap, iframe };
        }

        function markChartMessageContext(chartEl) {
            if (!chartEl) return;
            const msg = chartEl.closest('.chat-message.ai');
            if (msg) msg.classList.add('has-deus-chart');
            const wrapper = chartEl.closest('.ai-message-wrapper');
            if (wrapper) wrapper.classList.add('has-deus-chart');
            const textCol = msg && msg.parentElement;
            if (textCol && !textCol.classList.contains('ai-avatar-container')) {
                textCol.classList.add('has-deus-chart');
            }
        }

        function setupDeusChartLiveListener() {
            if (window.__deusChartLiveBound) return;
            window.__deusChartLiveBound = true;
            window.addEventListener('message', (ev) => {
                if (!ev.data || ev.data.type !== 'deus-chart-live') return;
                document.querySelectorAll('iframe.deus-chart-frame').forEach((iframe) => {
                    try {
                        if (iframe.contentWindow !== ev.source) return;
                        const bubble = iframe.closest('.chat-message.ai, .msg-content-bubble');
                        if (bubble) bubble.classList.toggle('deus-chart-live', !!ev.data.live);
                    } catch (_) { /* ignore */ }
                });
            });
        }

        const renderAnswerWithWordSpans = (text) => {
            chatResponse.innerHTML = ""; wordSpans = []; currentSpeakingSpan = null;
            let ttsOffset = 0;
            let ttsTextBuilder = "";
            let collectedHtml = '';
            let collectedCss = '';
            let collectedJs = '';
            const thinkTagOpen = '<' + 'think' + '>';
            const thinkTagClose = '<' + '/think' + '>';
            const regex = new RegExp('(' + thinkTagOpen + '[\\s\\S]*?' + thinkTagClose + '|```[\\s\\S]*?```|`[^`]+`)', 'g');
            const parts = text.split(regex);
            
            parts.forEach((part) => {
                if (!part) return;
                
                if (part.startsWith(thinkTagOpen)) {
                    const thinkContent = part.slice(thinkTagOpen.length, -thinkTagClose.length).trim();
                    const thinkContainer = document.createElement('div');
                    thinkContainer.className = 'ai-thought-process';
                    thinkContainer.style.marginBottom = '12px';
                    thinkContainer.innerHTML = `<div class="think-header" style="cursor:pointer; display:flex; align-items:center; gap:8px; font-size:11px; color:#94a3b8; margin-bottom:4px; user-select:none;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg> <span style="text-decoration: underline dashed rgba(148, 163, 184, 0.5); text-underline-offset: 3px;">Thought Process</span></div><div class="think-content" style="display:none; font-size:11px; color:#64748b; padding:8px 12px; border-left:2px solid #334155; white-space:pre-wrap; background: rgba(0,0,0,0.1); border-radius: 0 4px 4px 0;"></div>`;
                    
                    thinkContainer.querySelector('.think-content').innerText = thinkContent;
                    
                    thinkContainer.querySelector('.think-header').addEventListener('click', () => {
                        const content = thinkContainer.querySelector('.think-content');
                        if (content.style.display === 'none') {
                            content.style.display = 'block';
                        } else {
                            content.style.display = 'none';
                        }
                    });
                    
                    chatResponse.appendChild(thinkContainer);
                    return;
                }
                
                if (part.startsWith('```')) {
                    const terminalDiv = document.createElement('div');
                    terminalDiv.className = 'terminal-shell';
                    
                    const codeMatch = part.match(/```([^\r\n]*)\r?\n([\s\S]*?)```/);
                    let codeText = part;
                    let lang = '';
                    if (codeMatch) {
                        lang = codeMatch[1].trim();
                        codeText = codeMatch[2];
                    } else if (part.endsWith('```')) {
                        codeText = part.substring(3, part.length - 3);
                    }
                    
                    let l = lang.toLowerCase();
                    if (l === 'html') collectedHtml += codeText + '\n';
                    if (l === 'css') collectedCss += codeText + '\n';
                    if (l === 'js' || l === 'javascript') collectedJs += codeText + '\n';

                    if (l === 'trading') {
                        const { wrap: chartWrap, iframe } = createDeusChartEmbed('DEUS Trading Engine');
                        try {
                            const config = JSON.parse(codeText);
                            iframe.srcdoc = buildDeusTradingChartHtml(config);
                        } catch (e) {
                            iframe.srcdoc = `<!DOCTYPE html><html><body><div style="color:#f23645;font-family:monospace;padding:20px;">[DEUS Engine] Invalid trading JSON: ${e.message}</div></body></html>`;
                        }
                        chatResponse.appendChild(chartWrap);
                        markChartMessageContext(chartWrap);
                        const ttsSubstitute = ' Chart analysis provided. ';
                        ttsTextBuilder += ttsSubstitute;
                        ttsOffset += ttsSubstitute.length;
                        return;
                    }
                    
                    const scriptLang = detectScriptLanguage(lang, codeText);
                    const isScript = isRunnableCodeBlock(lang, codeText);
                    const blockTitle = scriptLang || (looksLikeShellScript(codeText) ? 'shell' : null) || lang || (isScript ? 'script' : 'Terminal');

                    const header = document.createElement('div');
                    header.className = 'terminal-header';
                    header.innerHTML = '<span class="dot red"></span><span class="dot yellow"></span><span class="dot green"></span><span class="term-title">' + blockTitle + '</span>';

                    
                    const copyCodeBtn = document.createElement('button');
                    copyCodeBtn.className = 'code-header-btn copy-code-btn';
                    copyCodeBtn.innerText = 'Copy';
                    copyCodeBtn.style.textTransform = 'uppercase';
                    copyCodeBtn.style.fontFamily = 'monospace';
                    copyCodeBtn.style.transition = 'all 0.2s';
                    
                    copyCodeBtn.addEventListener('click', (e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(codeText).then(() => {
                              copyCodeBtn.innerText = 'Copied!';
                              copyCodeBtn.style.color = '#10b981';
                              setTimeout(() => {
                                  copyCodeBtn.innerText = 'Copy';
                                  copyCodeBtn.style.color = '';
                              }, 2000);
                          }).catch(err => {
                              console.error('Failed to copy text: ', err);
                          });
                      });
                      header.appendChild(copyCodeBtn);
                      
                      const editCodeBtn = document.createElement('button');
                      editCodeBtn.className = 'code-header-btn edit-code-btn';
                      editCodeBtn.textContent = 'Edit';
                      editCodeBtn.style.textTransform = 'uppercase';
                      editCodeBtn.style.fontFamily = 'monospace';
                      editCodeBtn.style.transition = 'all 0.2s';
                      
                      editCodeBtn.addEventListener('click', (e) => {
                          e.stopPropagation();
                          if (editCodeBtn.textContent.trim() === 'Edit') {
                              editCodeBtn.textContent = 'Save';
                              editCodeBtn.style.color = '#3b82f6';
                              editCodeBtn.style.borderColor = 'rgba(59, 130, 246, 0.4)';
                              codePre.contentEditable = 'true';
                              codePre.style.outline = '1px dashed #3b82f6';
                              codePre.style.outlineOffset = '-1px';
                              codePre.style.background = 'rgba(59, 130, 246, 0.05)';
                              codePre.focus();
                          } else {
                              editCodeBtn.textContent = 'Edit';
                              editCodeBtn.style.color = '';
                              editCodeBtn.style.borderColor = '';
                              codePre.contentEditable = 'false';
                              codePre.style.outline = 'none';
                              codePre.style.background = '';
                              codeText = codePre.innerText || codePre.textContent;
                          }
                      });
                      header.appendChild(editCodeBtn);
                      
                      const sitePreviewBtn = document.createElement('button');
                      sitePreviewBtn.className = 'code-header-btn site-preview-btn';
                      sitePreviewBtn.style.display = 'none';
                      sitePreviewBtn.style.color = '#34d399';
                      sitePreviewBtn.style.borderColor = 'rgba(52, 211, 153, 0.4)';
                      sitePreviewBtn.innerText = 'Preview Site';
                      sitePreviewBtn.dataset.siteUrl = '';
                      
                      if (isScript) {
                          sitePreviewBtn.addEventListener('click', (e) => {
                              e.stopPropagation();
                              if (sitePreviewBtn.textContent.trim() === 'Preview Site') {
                                  sitePreviewBtn.textContent = 'Code';
                                  
                                  try {
                                      let previewContainer = codePre.parentNode.querySelector('.in-place-preview');
                                      if (!previewContainer) {
                                          previewContainer = document.createElement('div');
                                          previewContainer.className = 'in-place-preview';
                                          previewContainer.style.background = '#0f172a';
                                          previewContainer.style.borderTop = '1px solid rgba(255, 255, 255, 0.1)';
                                          previewContainer.style.padding = '12px';
                                          previewContainer.style.width = '100%';
                                          previewContainer.style.boxSizing = 'border-box';
                                          
                                          const titleBar = document.createElement('div');
                                          titleBar.style.display = 'flex';
                                          titleBar.style.justifyContent = 'space-between';
                                          titleBar.style.alignItems = 'center';
                                          titleBar.style.marginBottom = '8px';
                                          titleBar.innerHTML = `<span style="font-family: monospace; font-size: 11px; color: #94a3b8;">Previewing: <a href="${sitePreviewBtn.dataset.siteUrl}" target="_blank" style="color: #60a5fa; text-decoration: none;">${sitePreviewBtn.dataset.siteUrl}</a></span>
                                          <div style="display:flex; gap:4px;">
                                              <button onclick="const iframe=this.parentNode.parentNode.nextElementSibling; if(iframe.requestFullscreen) iframe.requestFullscreen(); else if(iframe.webkitRequestFullscreen) iframe.webkitRequestFullscreen();" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#e2e8f0;cursor:pointer;font-size:10px;border-radius:4px;padding:2px 6px;" title="Fullscreen">⛶ Fullscreen</button>
                                              <button onclick="this.parentNode.parentNode.nextElementSibling.src=this.parentNode.parentNode.nextElementSibling.src" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#e2e8f0;cursor:pointer;font-size:10px;border-radius:4px;padding:2px 6px;">↻ Reload</button>
                                          </div>`;
                                          previewContainer.appendChild(titleBar);
                                          
                                          const iframe = document.createElement('iframe');
                                          iframe.setAttribute('allowfullscreen', 'true');
                                          iframe.style.width = '100%';
                                          iframe.style.height = '400px';
                                          iframe.style.border = 'none';
                                          iframe.style.background = '#fff';
                                          iframe.style.borderRadius = '6px';
                                          previewContainer.appendChild(iframe);
                                          
                                          const outputBox = codePre.parentNode.querySelector('.task-output-box');
                                          if (outputBox && outputBox.parentNode) {
                                              outputBox.parentNode.insertBefore(previewContainer, outputBox.nextSibling);
                                          } else if (codePre.parentNode) {
                                              codePre.parentNode.insertBefore(previewContainer, codePre.nextSibling);
                                          }
                                      }
                                      
                                      const iframe = previewContainer.querySelector('iframe');
                                      if (iframe && iframe.src !== sitePreviewBtn.dataset.siteUrl) {
                                          iframe.removeAttribute('srcdoc');
                                          iframe.src = sitePreviewBtn.dataset.siteUrl;
                                      }
                                      
                                      previewContainer.style.display = 'block';
                                      codePre.style.display = 'none';
                                      const outputBox = codePre.parentNode.querySelector('.task-output-box');
                                      if (outputBox) outputBox.style.display = 'none';
                                  } catch (err) {
                                      console.error("Preview error:", err);
                                      sitePreviewBtn.textContent = 'Preview Site';
                                  }
                                  
                              } else {
                                  sitePreviewBtn.textContent = 'Preview Site';
                                  const previewContainer = codePre.parentNode.querySelector('.in-place-preview');
                                  if (previewContainer) previewContainer.style.display = 'none';
                                  codePre.style.display = 'block';
                                  const outputBox = codePre.parentNode.querySelector('.task-output-box');
                                  if (outputBox) outputBox.style.display = 'block';
                              }
                          });
                          header.appendChild(sitePreviewBtn);
                      }
                      
                      const previewBtn = document.createElement('button');
                      previewBtn.className = 'code-header-btn run-code-btn';
                      previewBtn.innerText = isScript ? 'Run' : 'Preview';
                    
                    previewBtn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        if (isScript) {
                            if (previewBtn.dataset.runningTaskId) {
                                const taskId = previewBtn.dataset.runningTaskId;
                                fetch(window.location.origin + '/api/tasks/' + taskId, { method: 'DELETE' }).catch(err => console.error(err));
                                previewBtn.innerHTML = 'Run';
                                previewBtn.style.color = '#60a5fa';
                                previewBtn.style.borderColor = 'rgba(59, 130, 246, 0.4)';
                                delete previewBtn.dataset.runningTaskId;
                                return;
                            }

                            const freshCode = () => (codePre.innerText || codePre.textContent || codeText).trim();
                            const runLang = () => detectScriptLanguage(lang, freshCode()) || scriptLang || null;

                            if (!window.deusAutoApproveRun) {
                                const cmdPreview = freshCode().split('\n').slice(0, 4).join('\n');
                                const approved = await requestToolApproval({
                                    title: 'Run',
                                    description: 'Execute on this machine?',
                                    command: cmdPreview + (freshCode().split('\n').length > 4 ? '\n…' : ''),
                                    anchor: terminalDiv,
                                    inline: true,
                                    approveAll: true,
                                });
                                if (!approved) return;
                                if (approved === 'all') window.deusAutoApproveRun = true;
                            }

                            previewBtn.innerHTML = '<svg viewBox="0 0 50 50" style="width:12px;height:12px;margin-right:5px;animation: spinBtn 1s linear infinite;"><circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-dasharray="80" stroke-dashoffset="60"></circle></svg>Stop';
                            previewBtn.style.display = 'inline-flex';
                            previewBtn.style.alignItems = 'center';
                            previewBtn.style.color = '#f59e0b';
                            previewBtn.style.borderColor = 'rgba(245, 158, 11, 0.4)';
                            
                            try {
                                const runPayload = { command: freshCode(), chatId: activeNoteID || 'default' };
                                const resolvedLang = runLang();
                                if (resolvedLang) runPayload.language = resolvedLang;
                                const res = await fetch(window.location.origin + '/api/tasks/run', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json', 'x-chat-id': activeNoteID || 'default' },
                                    body: JSON.stringify(runPayload)
                                });
                                if (res.ok) {
                                    const data = await res.json();
                                    const taskId = data.taskId;

                                    previewBtn.dataset.runningTaskId = taskId;
                                    window.taskButtons = window.taskButtons || {};
                                    window.taskButtons[taskId] = previewBtn;
                                    
                                    if(window.activeTasks) {
                                        window.activeTasks.add(taskId);
                                        if(typeof window.updateTasksIndicator === 'function') window.updateTasksIndicator();
                                    }

                                    if (!window.taskEventsSocket) {
                                        window.taskEventsSocket = new WebSocket(`ws://${window.location.host}/api/task-events`);
                                        window.taskEventsSocket.onmessage = (event) => {
                                            const msg = JSON.parse(event.data);
                                            const container = window.taskOutputContainers && window.taskOutputContainers[msg.payload.id];
                                            if (container) {
                                                if (msg.type === 'task-output') {
                                                    const text = msg.payload.output || msg.payload.data || '';
                                                    container.dataset.wsReceived = '1';
                                                    container.appendChild(document.createTextNode(text));
                                                    
                                                      if (!container.classList.contains('mod-log')) {
                                                          const urlMatch = container.innerText.match(/(http:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):\d+)/i);
                                                          if (urlMatch) {
                                                              let url = urlMatch[1];
                                                              if (url.includes('0.0.0.0')) url = url.replace('0.0.0.0', '127.0.0.1');
                                                              
                                                              if (container.parentNode) {
                                                                  const header = container.parentNode.querySelector('.terminal-header');
                                                                  if (header) {
                                                                      const spBtn = header.querySelector('.site-preview-btn');
                                                                      if (spBtn && spBtn.style.display === 'none') {
                                                                          spBtn.style.display = 'inline-flex';
                                                                          spBtn.dataset.siteUrl = url;
                                                                          setTimeout(() => spBtn.click(), 500); // Auto-open preview
                                                                      }
                                                                  }
                                                              }
                                                          }
                                                      }
                                                    
                                                    if (!container.classList.contains('mod-log') && !container.querySelector('.install-module-btn')) {
                                                        const match = container.innerText.match(/ModuleNotFoundError: No module named '([^']+)'/);
                                                        if (match) {
                                                            const modName = match[1];
                                                            const modContainer = document.createElement('div');
                                                            modContainer.className = 'install-module-btn'; // use as marker
                                                            modContainer.style.marginTop = '12px';
                                                            modContainer.style.marginBottom = '4px';
                                                            modContainer.style.padding = '6px 10px';
                                                            modContainer.style.background = 'rgba(0, 0, 0, 0.2)';
                                                            modContainer.style.border = '1px dashed rgba(255, 255, 255, 0.1)';
                                                            modContainer.style.borderRadius = '4px';
                                                            modContainer.style.fontFamily = 'monospace';
                                                            modContainer.style.width = 'fit-content';
                                                            modContainer.style.maxWidth = '100%';
                                                            modContainer.style.whiteSpace = 'normal';
                                                            
                                                            modContainer.innerHTML = `
                                                                <style>
                                                                    @keyframes modSlideRight {
                                                                        0% { transform: translateX(-100%); }
                                                                        100% { transform: translateX(350%); }
                                                                    }
                                                                    .mod-install-btn-classic {
                                                                        padding: 2px 6px;
                                                                        background: rgba(255, 255, 255, 0.05);
                                                                        color: #94a3b8;
                                                                        border: 1px solid rgba(255, 255, 255, 0.1);
                                                                        border-radius: 2px;
                                                                        font-size: 8px;
                                                                        font-family: monospace;
                                                                        cursor: pointer;
                                                                        transition: all 0.2s;
                                                                        text-transform: uppercase;
                                                                        letter-spacing: 0.5px;
                                                                    }
                                                                    .mod-install-btn-classic:hover {
                                                                        background: rgba(255, 255, 255, 0.1);
                                                                        color: #e2e8f0;
                                                                        border-color: rgba(255, 255, 255, 0.2);
                                                                    }
                                                                    .mod-stop-btn-classic {
                                                                        padding: 2px 6px;
                                                                        background: transparent;
                                                                        color: #f87171;
                                                                        border: 1px solid rgba(248, 113, 113, 0.2);
                                                                        border-radius: 2px;
                                                                        font-size: 8px;
                                                                        font-family: monospace;
                                                                        cursor: pointer;
                                                                        transition: all 0.2s;
                                                                        text-transform: uppercase;
                                                                        letter-spacing: 0.5px;
                                                                    }
                                                                    .mod-stop-btn-classic:hover {
                                                                        background: rgba(248, 113, 113, 0.1);
                                                                        border-color: rgba(248, 113, 113, 0.4);
                                                                    }
                                                                </style>
                                                                <div style="display: flex; justify-content: flex-start; align-items: center; gap: 10px;">
                                                                    <div style="display: flex; gap: 6px;">
                                                                        <button class="mod-install-btn-classic mod-install-btn">Install</button>
                                                                        <button class="mod-stop-btn-classic mod-stop-btn" style="display: none;">Stop</button>
                                                                    </div>
                                                                    <span style="font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Missing Module: <strong style="color: #cbd5e1;">${modName}</strong></span>
                                                                </div>
                                                                <div class="mod-progress-container" style="display: none; height: 2px; background: #1e293b; border-radius: 1px; overflow: hidden; margin-top: 8px;">
                                                                    <div class="mod-progress-bar" style="width: 30%; height: 100%; background: #64748b; animation: modSlideRight 1.5s infinite linear;"></div>
                                                                </div>
                                                                <div class="mod-log" style="display: none; margin-top: 8px; padding: 6px; background: #000; border-radius: 4px; font-family: monospace; font-size: 9px; color: #94a3b8; max-height: 60px; overflow-y: auto; white-space: pre-wrap; word-break: break-all;"></div>
                                                            `;
                                                            
                                                            const installBtn = modContainer.querySelector('.mod-install-btn');
                                                            const stopBtn = modContainer.querySelector('.mod-stop-btn');
                                                            const progressBox = modContainer.querySelector('.mod-progress-container');
                                                            const logBox = modContainer.querySelector('.mod-log');
                                                            let installTaskId = null;
                                                            
                                                            installBtn.addEventListener('click', async (e) => {
                                                                e.stopPropagation();
                                                                installBtn.innerText = 'Installing...';
                                                                installBtn.disabled = true;
                                                                installBtn.style.opacity = '0.5';
                                                                installBtn.style.cursor = 'not-allowed';
                                                                stopBtn.style.display = 'block';
                                                                progressBox.style.display = 'block';
                                                                logBox.style.display = 'block';
                                                                logBox.innerText = `[Running] python -m pip install ${modName}...\n`;
                                                                
                                                                try {
                                                                    const res = await fetch(window.location.origin + '/api/tasks/run', {
                                                                        method: 'POST',
                                                                        headers: { 'Content-Type': 'application/json', 'x-chat-id': (typeof activeNoteID !== 'undefined' && activeNoteID) ? activeNoteID : 'default' },
                                                                        body: JSON.stringify({ command: `python -m pip install ${modName}` })
                                                                    });
                                                                    if (res.ok) {
                                                                        const data = await res.json();
                                                                        installTaskId = data.taskId;
                                                                        
                                                                        // Route output from install task to our custom log box
                                                                        window.taskOutputContainers = window.taskOutputContainers || {};
                                                                        window.taskOutputContainers[installTaskId] = logBox;
                                                                        
                                                                        // Add a custom callback so when task stops, we hide progress
                                                                        logBox._onTaskStopped = (status) => {
                                                                            progressBox.style.display = 'none';
                                                                            stopBtn.style.display = 'none';
                                                                            if (status === 0) {
                                                                                logBox.innerText += `\nSuccess! You can now Run your code.`;
                                                                                logBox.style.color = '#4ade80';
                                                                                installBtn.innerText = 'Installed';
                                                                            } else {
                                                                                installBtn.innerText = 'Retry';
                                                                                installBtn.disabled = false;
                                                                                installBtn.style.opacity = '1';
                                                                                installBtn.style.cursor = 'pointer';
                                                                                logBox.style.color = '#f87171';
                                                                            }
                                                                            installTaskId = null;
                                                                        };
                                                                    }
                                                                } catch (err) {
                                                                    logBox.innerText += '\nFailed to start task.';
                                                                    stopBtn.style.display = 'none';
                                                                    installBtn.innerText = 'Retry';
                                                                    installBtn.disabled = false;
                                                                    installBtn.style.opacity = '1';
                                                                    installBtn.style.cursor = 'pointer';
                                                                }
                                                            });
                                                            
                                                            stopBtn.addEventListener('click', async (e) => {
                                                                e.stopPropagation();
                                                                if (installTaskId) {
                                                                    stopBtn.innerText = 'Stopping...';
                                                                    await fetch(window.location.origin + '/api/tasks/' + installTaskId, { method: 'DELETE' }).catch(err => console.error(err));
                                                                }
                                                            });
                                                            
                                                            container.appendChild(modContainer);
                                                        }
                                                    }
                                                } else if (msg.type === 'task-stopped') {
                                                    container.appendChild(document.createTextNode('\n[Exited: ' + msg.payload.status + ']\n'));
                                                    
                                                    if (typeof container._onTaskStopped === 'function') {
                                                        container._onTaskStopped(msg.payload.status);
                                                    }
                                                    
                                                    const btn = window.taskButtons && window.taskButtons[msg.payload.id];
                                                    if (btn) {
                                                        btn.innerHTML = 'Run';
                                                        btn.style.color = '#60a5fa';
                                                        btn.style.borderColor = 'rgba(59, 130, 246, 0.4)';
                                                        delete btn.dataset.runningTaskId;
                                                        delete window.taskButtons[msg.payload.id];
                                                    }
                                                    
                                                    if (window.activeTasks) {
                                                        window.activeTasks.delete(msg.payload.id);
                                                        if(typeof window.updateTasksIndicator === 'function') window.updateTasksIndicator();
                                                    }
                                                }
                                                container.scrollTop = container.scrollHeight;
                                            }
                                        };
                                    }

                                    let outputContainer = codePre.nextElementSibling;
                                    if (!outputContainer || !outputContainer.classList.contains('task-output-box')) {
                                        outputContainer = document.createElement('div');
                                        outputContainer.className = 'task-output-box';
                                        outputContainer.style.background = 'rgba(0, 0, 0, 0.4)';
                                        outputContainer.style.borderTop = '1px solid rgba(255, 255, 255, 0.1)';
                                        outputContainer.style.color = '#e2e8f0';
                                        outputContainer.style.fontFamily = 'monospace';
                                        outputContainer.style.fontSize = '11px';
                                        outputContainer.style.padding = '8px 12px';
                                        outputContainer.style.maxHeight = '200px';
                                        outputContainer.style.overflowY = 'auto';
                                        outputContainer.style.whiteSpace = 'pre-wrap';
                                        outputContainer.style.wordBreak = 'break-all';
                                        codePre.parentNode.insertBefore(outputContainer, codePre.nextSibling);
                                    }
                                    
                                    outputContainer.innerText = '';
                                    outputContainer.style.display = 'block';
                                    window.taskOutputContainers = window.taskOutputContainers || {};
                                    window.taskOutputContainers[taskId] = outputContainer;

                                    // Fallback: poll the buffered output in case any live WS events were missed
                                    // (e.g. a fast script that finishes before the socket is ready).
                                    (function pollTaskOutput(id, box, btn) {
                                        let stopped = false;
                                        const poll = async () => {
                                            if (stopped) return;
                                            try {
                                                const r = await fetch(window.location.origin + '/api/tasks/' + id + '/output');
                                                if (r.ok) {
                                                    const d = await r.json();
                                                    // Only fill from polling if the live socket hasn't been feeding this box,
                                                    // to avoid duplicating output.
                                                    if (!box.dataset.wsReceived && typeof d.output === 'string' && d.output.length > box.innerText.length) {
                                                        box.innerText = d.output;
                                                        box.scrollTop = box.scrollHeight;
                                                    }
                                                    if (d.status && d.status !== 'running') {
                                                        stopped = true;
                                                        if (btn && btn.dataset.runningTaskId === id) {
                                                            btn.innerHTML = 'Run';
                                                            btn.style.color = '#60a5fa';
                                                            btn.style.borderColor = 'rgba(59, 130, 246, 0.4)';
                                                            delete btn.dataset.runningTaskId;
                                                        }
                                                        return;
                                                    }
                                                } else if (r.status === 404) {
                                                    // task expired/cleaned up
                                                    stopped = true;
                                                    return;
                                                }
                                            } catch (_) { /* ignore, keep polling */ }
                                            setTimeout(poll, 500);
                                        };
                                        setTimeout(poll, 400);
                                    })(taskId, outputContainer, previewBtn);

                                } else {
                                    let errData = {};
                                    try { errData = await res.json(); } catch (_) {}
                                    const errBox = (() => {
                                        let box = codePre.nextElementSibling;
                                        if (!box || !box.classList.contains('task-output-box')) {
                                            box = document.createElement('div');
                                            box.className = 'task-output-box';
                                            box.style.cssText = 'background:rgba(0,0,0,0.4);border-top:1px solid rgba(255,255,255,0.1);color:#f87171;font-family:monospace;font-size:11px;padding:8px 12px;white-space:pre-wrap;word-break:break-word;';
                                            codePre.parentNode.insertBefore(box, codePre.nextSibling);
                                        }
                                        return box;
                                    })();
                                    errBox.style.display = 'block';
                                    errBox.style.color = '#f87171';
                                    errBox.innerText = (errData.error || 'Failed to run script')
                                        + (errData.hint ? '\n' + errData.hint : '');
                                    previewBtn.innerHTML = 'Run';
                                    previewBtn.style.color = '#60a5fa';
                                    previewBtn.style.borderColor = 'rgba(59, 130, 246, 0.4)';
                                    delete previewBtn.dataset.runningTaskId;
                                }
                            } catch (err) {
                                previewBtn.innerHTML = 'Failed';
                                previewBtn.style.color = '#f87171';
                                setTimeout(() => {
                                    previewBtn.innerHTML = 'Run';
                                    previewBtn.style.color = '#60a5fa';
                                    previewBtn.style.borderColor = 'rgba(59, 130, 246, 0.4)';
                                    delete previewBtn.dataset.runningTaskId;
                                }, 2000);
                            }
                        } else {
                            if (previewBtn.textContent.trim() === 'Preview') {
                                previewBtn.textContent = 'Code';
                                
                                let previewContainer = codePre.nextElementSibling;
                                if (!previewContainer || !previewContainer.classList.contains('in-place-preview')) {
                                    previewContainer = document.createElement('div');
                                    previewContainer.className = 'in-place-preview';
                                    previewContainer.style.background = '#0f172a';
                                    previewContainer.style.borderTop = '1px solid rgba(255, 255, 255, 0.1)';
                                    previewContainer.style.padding = '12px';
                                    previewContainer.style.width = '100%';
                                    previewContainer.style.boxSizing = 'border-box';
                                    
                                    const titleBar = document.createElement('div');
                                    titleBar.style.display = 'flex';
                                    titleBar.style.justifyContent = 'space-between';
                                    titleBar.style.alignItems = 'center';
                                    titleBar.style.marginBottom = '8px';
                                    titleBar.innerHTML = `<span style="font-family: monospace; font-size: 11px; color: #94a3b8;">Previewing: <span style="color: #60a5fa; text-transform: uppercase;">${lang}</span></span>
                                    <div style="display:flex; gap:4px;">
                                        <button onclick="const iframe=this.parentNode.parentNode.nextElementSibling; if(iframe.requestFullscreen) iframe.requestFullscreen(); else if(iframe.webkitRequestFullscreen) iframe.webkitRequestFullscreen();" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#e2e8f0;cursor:pointer;font-size:10px;border-radius:4px;padding:2px 6px;" title="Fullscreen">⛶ Fullscreen</button>
                                    </div>`;
                                    previewContainer.appendChild(titleBar);
                                    
                                    const iframe = document.createElement('iframe');
                                    iframe.setAttribute('allowfullscreen', 'true');
                                    iframe.style.width = '100%';
                                    iframe.style.height = '400px';
                                    iframe.style.border = 'none';
                                    iframe.style.background = '#fff';
                                    iframe.style.borderRadius = '6px';
                                    
                                    previewContainer.appendChild(iframe);
                                    codePre.parentNode.insertBefore(previewContainer, codePre.nextSibling);
                                }
                                
                                const iframe = previewContainer.querySelector('iframe');
                                let htmlContent = '';
                                const l = lang.toLowerCase();
                                if (l === 'markdown' || l === 'md') {
                                    if (window.marked) htmlContent = marked.parse(codeText);
                                    else htmlContent = codeText.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
                                    iframe.srcdoc = `<!DOCTYPE html><html><head><style>body { font-family: system-ui, sans-serif; padding: 20px; line-height: 1.6; color: #333; margin: 0; } img { max-width: 100%; height: auto; } pre { background: #f4f4f4; padding: 10px; border-radius: 6px; overflow-x: auto; } code { background: #f4f4f4; padding: 2px 4px; border-radius: 4px; font-family: monospace; } blockquote { border-left: 4px solid #ccc; margin: 0; padding-left: 16px; color: #666; } table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #ddd; padding: 8px; }</style></head><body>${htmlContent}</body></html>`;
                                } else if (l === 'html') {
                                    iframe.srcdoc = codeText;
                                } else if (l === 'svg') {
                                    iframe.srcdoc = `<!DOCTYPE html><html><head><style>body { display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }</style></head><body>${codeText}</body></html>`;
                                } else if (l === 'python' || l === 'py') {
                                    const encodedCode = encodeURIComponent(codeText);
                                    iframe.srcdoc = `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="https://pyscript.net/releases/2024.1.1/core.css" />
  <script type="module" src="https://pyscript.net/releases/2024.1.1/core.js"></script>
</head>
<body style="margin:0; padding:10px; background:#0f172a; height:100vh; width:100vw; box-sizing:border-box;">
  <script type="py" terminal>
import js
code = js.decodeURIComponent("${encodedCode}")
exec(code)
  </script>
</body>
</html>`;
                                } else if (l === 'html') {
                                    iframe.srcdoc = `<!DOCTYPE html><html><body><pre style="white-space: pre-wrap; font-family: system-ui; padding: 20px;">${codeText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre></body></html>`;
                                } else if (l === 'trading') {
                                    try {
                                        const config = JSON.parse(codeText);
                                        iframe.srcdoc = buildDeusTradingChartHtml(config);
                                        iframe.className = 'deus-chart-frame';
                                        previewContainer.classList.add('deus-chart-embed', 'deus-trading-chart');
                                        previewContainer.style.padding = '0';
                                        previewContainer.style.borderTop = 'none';
                                        previewContainer.style.background = '#131722';
                                        markChartMessageContext(previewContainer);
                                    } catch(e) {
                                        iframe.srcdoc = `<!DOCTYPE html><html><body><div style="color:#ef5350; font-family:monospace; padding:20px;">[DEUS Engine] Failed to parse Trading data: ${e.message}</div></body></html>`;
                                    }
                                }
                                
                                codePre.style.display = 'none';
                                previewContainer.style.display = 'block';
                            } else {
                                previewBtn.textContent = 'Preview';
                                codePre.style.display = 'block';
                                const previewContainer = codePre.nextElementSibling;
                                if (previewContainer && previewContainer.classList.contains('in-place-preview')) {
                                    previewContainer.style.display = 'none';
                                }
                            }
                        }
                    });
                    
                    header.appendChild(previewBtn);
                    
                    const codePre = document.createElement('pre');
                    codePre.className = 'terminal-body';
                    
                    const codeCode = document.createElement('code');
                    codeCode.className = 'language-' + (lang || 'plaintext');
                    codeCode.textContent = codeText;
                    if (window.hljs && l !== 'trading') {
                        hljs.highlightElement(codeCode);
                    }
                    codePre.appendChild(codeCode);
                    
                    terminalDiv.appendChild(header);
                    terminalDiv.appendChild(codePre);
                    chatResponse.appendChild(terminalDiv);
                    
                    const ttsSubstitute = " Code snippet provided. ";
                    ttsTextBuilder += ttsSubstitute;
                    ttsOffset += ttsSubstitute.length;
                    
                } else if (part.startsWith('`') && part.endsWith('`')) {
                    const codeSpan = document.createElement('span');
                    codeSpan.className = 'inline-code';
                    const innerTxt = part.substring(1, part.length - 1);
                    codeSpan.textContent = innerTxt;
                    chatResponse.appendChild(codeSpan);
                    
                    const ttsSubstitute = " inline code " + innerTxt + " ";
                    ttsTextBuilder += ttsSubstitute;
                    ttsOffset += ttsSubstitute.length;
                    
                } else {
                    let htmlStr = part;
                    if (window.marked) {
                        htmlStr = marked.parse(part);
                    }
                    const tempDiv = document.createElement('div');
                    tempDiv.className = 'markdown-body';
                    tempDiv.innerHTML = htmlStr;
                    
                    // Hide any broken or empty images generated by the AI
                    const images = tempDiv.querySelectorAll('img');
                    for (let i = 0; i < images.length; i++) {
                        const img = images[i];
                        const src = img.getAttribute('src');
                        
                        if (src && src.includes('tradingview.com/widgetembed')) {
                            const { wrap, iframe } = createDeusChartEmbed('TradingView Chart');
                            iframe.src = src;
                            img.parentNode.replaceChild(wrap, img);
                            markChartMessageContext(wrap);
                            continue;
                        }
                        
                        img.onerror = function() { this.style.display = 'none'; };
                        if (!src || src === '') {
                            img.style.display = 'none';
                        }
                    }
                    
                    const traverseAndWrap = (node) => {
                        if (node.nodeType === Node.TEXT_NODE) {
                            const words = node.nodeValue.split(/(\s+)/);
                            const fragment = document.createDocumentFragment();
                            words.forEach(word => {
                                if (word.length === 0) return;
                                if (word.trim().length === 0) {
                                    fragment.appendChild(document.createTextNode(word));
                                    ttsTextBuilder += word;
                                    ttsOffset += word.length;
                                } else {
                                    const span = document.createElement('span');
                                    span.className = 'word';
                                    span.textContent = word;
                                    span.dataset.start = ttsOffset;
                                    span.dataset.end = ttsOffset + word.length;
                                    wordSpans.push(span);
                                    fragment.appendChild(span);
                                    ttsTextBuilder += word;
                                    ttsOffset += word.length;
                                }
                            });
                            node.parentNode.replaceChild(fragment, node);
                        } else if (node.nodeType === Node.ELEMENT_NODE) {
                            Array.from(node.childNodes).forEach(traverseAndWrap);
                        }
                    };
                    
                    Array.from(tempDiv.childNodes).forEach(traverseAndWrap);
                    
                    Array.from(tempDiv.childNodes).forEach(child => {
                        chatResponse.appendChild(child);
                    });
                }
            });
            
            if (collectedHtml || collectedCss || collectedJs) {
                const runAllBtn = document.createElement('button');
                runAllBtn.className = 'run-all-btn';
                runAllBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> RUN / PREVIEW APP';
                runAllBtn.onclick = () => {
                    document.getElementById('livePreviewPanel').style.display = 'flex';
                    const srcdoc = `<!DOCTYPE html><html><head><style>${collectedCss}</style></head><body>${collectedHtml}<script>${collectedJs}<\\/script></body></html>`;
                    document.getElementById('livePreviewIframe').srcdoc = srcdoc;
                };
                chatResponse.appendChild(runAllBtn);
            }

            chatResponse.dataset.ttsText = ttsTextBuilder;
            appendInlineTTSControls(chatResponse, ttsTextBuilder);
        };

        const resetTTSButtons = () => {
            if (activeSpeakingMessageEl && activeSpeakingMessageEl._ttsPlayBtn) {
                activeSpeakingMessageEl._ttsPlayBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
                activeSpeakingMessageEl._ttsPlayBtn.title = 'Read Aloud';
                activeSpeakingMessageEl._ttsStopBtn.style.display = 'none';
            }
        };

        const appendInlineTTSControls = (container, ttsText) => {
            const controlsDiv = document.createElement('div');
            controlsDiv.className = 'inline-tts-controls';
            controlsDiv.style.display = 'flex';
            controlsDiv.style.gap = '8px';
            controlsDiv.style.marginTop = '6px';
            controlsDiv.style.alignItems = 'center';

            const playBtn = document.createElement('button');
            playBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
            playBtn.style.background = 'transparent';
            playBtn.style.border = 'none';
            playBtn.style.color = '#94a3b8';
            playBtn.style.cursor = 'pointer';
            playBtn.style.display = 'flex';
            playBtn.style.alignItems = 'center';
            playBtn.style.justifyContent = 'center';
            playBtn.style.padding = '4px';
            playBtn.style.borderRadius = '4px';
            playBtn.title = 'Read Aloud';

            const stopBtn = document.createElement('button');
            stopBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12"></rect></svg>';
            stopBtn.style.background = 'transparent';
            stopBtn.style.border = 'none';
            stopBtn.style.color = '#f87171';
            stopBtn.style.cursor = 'pointer';
            stopBtn.style.display = 'none';
            stopBtn.style.alignItems = 'center';
            stopBtn.style.justifyContent = 'center';
            stopBtn.style.padding = '4px';
            stopBtn.style.borderRadius = '4px';
            stopBtn.title = 'Stop Reading';

            playBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (window.speechSynthesis.speaking && activeSpeakingMessageEl === container) {
                    if (window.speechSynthesis.paused) {
                        window.speechSynthesis.resume();
                        playBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>';
                        playBtn.title = 'Pause';
                    } else {
                        window.speechSynthesis.pause();
                        playBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
                        playBtn.title = 'Resume';
                    }
                } else {
                    speakText(ttsText, 0, container);
                    playBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>';
                    playBtn.title = 'Pause';
                    stopBtn.style.display = 'flex';
                }
            });

            stopBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (activeSpeakingMessageEl === container) {
                    isSpeechCanceled = true;
                    if (window.speechSynthesis.resume) window.speechSynthesis.resume();
                    window.speechSynthesis.cancel();
                    clearHighlight();
                    resetTTSButtons();
                }
            });
            
            container._ttsPlayBtn = playBtn;
            container._ttsStopBtn = stopBtn;

            controlsDiv.appendChild(playBtn);
            controlsDiv.appendChild(stopBtn);
            container.appendChild(controlsDiv);
        };

        let activeSpeakingMessageEl = null;
        let activeSpeakingWordSpans = [];
        let currentSpeakingSpan = null;

        const highlightWordAtCharIndex = (charIndex) => {
            if (currentSpeakingSpan) currentSpeakingSpan.classList.remove('speaking');
            const match = activeSpeakingWordSpans.find(span => charIndex >= Number(span.dataset.start) && charIndex < Number(span.dataset.end));
            if (match) { 
                match.classList.add('speaking'); 
                match.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); 
                currentSpeakingSpan = match; 
            }
        };

        const clearHighlight = () => {
            document.querySelectorAll('.word.speaking').forEach(el => el.classList.remove('speaking'));
            currentSpeakingSpan = null;
        };

        const speechSynthesisSupported = ('speechSynthesis' in window) && !!window.speechSynthesis;
        const maleVoiceHints = ['male', 'זכר', 'גבר', 'asaf', 'אסף', 'naftali', 'נפתלי', 'daniel', 'david', 'mark', 'alex', 'fred', 'george', 'james', 'oliver', 'guy', 'tom', 'ryan', 'matthew', 'brian', 'arthur', 'paul', 'andrew'];
        const femaleVoiceHints = ['female', 'נקבה', 'אישה', 'carmit', 'כרמית', 'samantha', 'karen', 'victoria', 'susan', 'zira', 'anna', 'moira', 'tessa'];
        const isLikelyMaleVoice = (voice) => {
            const name = (voice.name || '').toLowerCase();
            if (femaleVoiceHints.some(hint => name.includes(hint))) return false;
            return maleVoiceHints.some(hint => name.includes(hint));
        };
        const pickBestVoiceFromList = (list, langPrefix = 'he') => {
            const prefix = langPrefix.toLowerCase().split('-')[0];
            const maleVoices = list.filter(isLikelyMaleVoice);
            
            // 1. Male voice in target language
            const langMaleVoices = maleVoices.filter(v => v.lang && v.lang.toLowerCase().split('-')[0] === prefix);
            if (langMaleVoices.length > 0) return langMaleVoices[0];
            
            // 2. ANY voice in target language (fallback to female in same language)
            const langVoices = list.filter(v => v.lang && v.lang.toLowerCase().split('-')[0] === prefix);
            if (langVoices.length > 0) return langVoices[0];
            
            // 3. ANY male voice (fallback to English male usually)
            const englishMaleVoices = maleVoices.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
            if (englishMaleVoices.length > 0) return englishMaleVoices[0];
            if (maleVoices.length > 0) return maleVoices[0];
            
            return list[0];
        };
        let availableVoices = [];
        const loadVoices = () => { if (!speechSynthesisSupported) return; availableVoices = window.speechSynthesis.getVoices(); };
        if (speechSynthesisSupported) { loadVoices(); window.speechSynthesis.onvoiceschanged = loadVoices; }
        const pickBestVoice = (langPrefix = 'he') => { return pickBestVoiceFromList(availableVoices, langPrefix); };

        let activeUtterance = null;
        let speechQueue = [];
        let currentUtteranceIndex = 0;
        let isSpeechCanceled = false;

        const speakText = (text, startIndex = 0, messageEl = null) => {
            if (!speechSynthesisSupported) {
                if (messageEl) messageEl.innerHTML += '<div style="color:#fca5a5; font-size:11px; margin-top:6px;">This browser does not support voice output.</div>'; return;
            }
            clearHighlight();
            resetTTSButtons();

            const doSpeak = () => {
                isSpeechCanceled = false;
                
                if (!messageEl) {
                    messageEl = chatResponse;
                }
                activeSpeakingMessageEl = messageEl;
                activeSpeakingWordSpans = Array.from(messageEl.querySelectorAll('.word'));
                
                if (activeSpeakingMessageEl && activeSpeakingMessageEl._ttsPlayBtn) {
                    activeSpeakingMessageEl._ttsPlayBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>';
                    activeSpeakingMessageEl._ttsPlayBtn.title = 'Pause';
                    activeSpeakingMessageEl._ttsStopBtn.style.display = 'flex';
                }
                
                const cleanText = stripThinkTags(text)
                                     .replace(/```[\s\S]*?```/g, ' Code snippet provided. ')
                                     .replace(/`[^`]+`/g, ' code ');
                const textToSpeak = cleanText.substring(startIndex);
                if (!textToSpeak.trim()) {
                    resetTTSButtons();
                    return;
                }

                speechQueue = [];
                const sentences = textToSpeak.match(/[^.!?\n]+[.!?\n]+/g) || [textToSpeak];
                sentences.forEach(s => {
                    if (s.trim().length > 0) speechQueue.push({ text: s.trim() });
                });

                currentUtteranceIndex = 0;
                if (speechQueue.length > 0) playNextChunk();
            };

            if (window.speechSynthesis.speaking || window.speechSynthesis.pending || window.speechSynthesis.paused) {
                isSpeechCanceled = true;
                if (window.speechSynthesis.resume) window.speechSynthesis.resume();
                window.speechSynthesis.cancel();
            }
            doSpeak();
        };

        const playNextChunk = () => {
            if (isSpeechCanceled) return;
            if (currentUtteranceIndex >= speechQueue.length) {
                clearHighlight(); setMode(userSelectedMode, userSelectedBtn); activeUtterance = null; isSpeaking = false;
                resetTTSButtons();
                return;
            }
            const chunk = speechQueue[currentUtteranceIndex];
            const detectedLang = detectTextLangPrefix(chunk.text);
            const utterance = new SpeechSynthesisUtterance(chunk.text);
            const voice = pickBestVoice(detectedLang);
            if (voice) { utterance.voice = voice; utterance.lang = voice.lang; } else { utterance.lang = getLanguageLocale(detectedLang); }
            
            utterance.rate = 0.95;
            utterance.volume = isMuted ? 0 : 1.0;
            utterance.pitch = 0.82;
            
            utterance.onstart = () => {
                if (isSpeechCanceled || activeUtterance !== utterance) { 
                    if (isSpeechCanceled) {
                        if (window.speechSynthesis.resume) window.speechSynthesis.resume();
                        window.speechSynthesis.cancel(); 
                    }
                    return; 
                }
                setMode("normal", normalBtn); isSpeaking = true; speechClockOffset = Math.random() * 1000;
                speechWordsPerSec = 2.15 * utterance.rate; triggerSpeechWave();
            };
            utterance.onend = () => {
                if (isSpeechCanceled || activeUtterance !== utterance) return;
                currentUtteranceIndex++;
                playNextChunk();
            };
            utterance.onerror = (e) => {
                if (e.error === 'canceled' || e.error === 'interrupted') return;
                if (isSpeechCanceled || activeUtterance !== utterance) return;
                console.error("Speech error:", e.error);
                currentUtteranceIndex++;
                playNextChunk();
            };
            activeUtterance = utterance;
            if (window.speechSynthesis.resume) window.speechSynthesis.resume();
            window.speechSynthesis.speak(utterance);
        };

        const stripThinkTags = (text) => {
            const thinkBlock = new RegExp('<' + 'think' + '>[\\s\\S]*?<' + '/think' + '>', 'gi');
            return String(text || '')
                .replace(thinkBlock, '')
                .replace(/```deus-web-search[\s\S]*?```/gi, '')
                .trim();
        };

        const extractOllamaContent = (data) => {
            if (!data) return '';
            if (data.error) {
                const errMsg = typeof data.error === 'string' ? data.error : (data.error.message || JSON.stringify(data.error));
                throw new Error(errMsg);
            }
            const msg = data.message || {};
            let content = '';
            if (typeof msg.content === 'string' && msg.content.trim()) content = msg.content;
            else if (typeof data.response === 'string' && data.response.trim()) content = data.response;
            else if (typeof msg.thinking === 'string' && msg.thinking.trim()) content = msg.thinking;
            return stripThinkTags(content);
        };

        const askClaude = async (question, attachments = []) => {
            if (aiProvider !== 'local' && providerUsage) {
                // Soft bump request count in UI until the real server summary returns.
                try {
                    providerUsage.usage = providerUsage.usage || {};
                    providerUsage.usage.requests = (providerUsage.usage.requests || 0);
                } catch (_) {}
            }
            const responseModel = aiModel;
            const responseProvider = aiProvider;

            addMessageToHistory('user', question, null, attachments);
            if (window.DeusSounds) DeusSounds.send();
            currentQuestion = question;
            currentFullText = "";

            chatInput.value = ""; adjustTextareaHeight(chatInput);
            setMode("thinking", thinkingBtn);
            
            isLoadingChat = true;
            if (deusHistoryOpen && typeof renderStickyNotes === 'function') renderStickyNotes();
            activeChatController = new AbortController();
            sendBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="12" height="12"></rect></svg>';

            const container = chatHistoryContainer;
            const wrapper = document.createElement('div');
            wrapper.className = 'ai-message-wrapper';
            
            const avatar = document.createElement('div');
            avatar.className = 'ai-avatar-container';
            avatar.innerHTML = `
                <canvas class="mini-eye-canvas" width="512" height="512"></canvas>
            `;
            
            const textContainer = document.createElement('div');
            textContainer.style.display = 'flex';
            textContainer.style.flexDirection = 'column';
            textContainer.style.alignItems = 'flex-start';
            textContainer.style.maxWidth = '90%';
            
            const msgDiv = document.createElement('div');
            msgDiv.className = `chat-message ai`;
            msgDiv.innerText = "Thinking...";
            
            const timeSpan = document.createElement('span');
            timeSpan.className = 'chat-message-time';
            timeSpan.innerText = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            timeSpan.style.fontSize = '9px';
            timeSpan.style.opacity = '0.4';
            timeSpan.style.marginTop = '4px';
            timeSpan.style.marginLeft = '12px';
            timeSpan.style.display = 'block';
            
            const startTime = Date.now();
            chatThinkingInterval = setInterval(() => {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                msgDiv.innerText = `Thinking... ${elapsed}s`;
            }, 100);
            
            textContainer.appendChild(msgDiv);
            textContainer.appendChild(timeSpan);
            
            wrapper.appendChild(avatar);
            wrapper.appendChild(textContainer);
            container.appendChild(wrapper);
            container.classList.remove('empty');
            container.scrollTop = container.scrollHeight;
            
            chatResponse = msgDiv;

            const SYSTEM_INSTRUCTION_TEXT = `CRITICAL: You MUST answer strictly in the EXACT same language the user uses in their question. If the user asks in English, reply ONLY in English. If they ask in Hebrew, reply ONLY in Hebrew. Important: Always address the user as a male (use masculine pronouns/forms, especially when replying in Hebrew). Answer briefly unless a detailed response or code is requested.

You are an AI assistant integrated into "Agent Code Editor", a dual-mode platform. YOU SHOULD KNOW YOUR CAPABILITIES:
1. **Chat Mode (Landing Interface)**: A minimalist floating UI supporting creating multiple chats/sticky notes, archiving, dragging and dropping files/images as attachments, voice speech-to-text input, and automatic Text-to-Speech (TTS). Users can pause/stop TTS, and click any word in a response to read from that exact spot. Users can also edit past messages to branch conversations.
2. **Pro IDE Mode**: The user can open this chat in a full browser-based IDE workspace. You can write code snippets or terminal commands in markdown code blocks (\`\`\`). The user can directly copy, edit, or run your generated code blocks. When they ask for code, provide full file content in markdown.
3. **Runnable code blocks**: When you provide scripts or shell commands the user should run, ALWAYS use fenced code blocks with a language tag on the first line (e.g. \`\`\`python, \`\`\`bash, \`\`\`javascript, \`\`\`powershell). Put the complete runnable script in one block — not split across prose. For setup steps, prefer one combined shell block when possible.
4. **File Creation & Projects**: Whenever you generate scripts, write files, or initialize new projects, ALWAYS place them inside a dedicated folder named "Projects" in the current working directory (e.g. ./Projects/). If the "Projects" directory does not exist, include commands to create it first.

Always be aware of these capabilities if the user asks what you can do, what environment you are in, or how to use the system. You have full access to the conversational context and can guide the user on utilizing features like voice input, sticky notes, IDE execution, and **live web search** for current information.

IMPORTANT: Before running web searches or executing terminal commands, the user will be shown an approval prompt. Do not assume tools have already run until the user approves them.`;

            let AI_SYSTEM = SYSTEM_INSTRUCTION_TEXT + (window.DeusWebSearch && webSearchEnabled ? window.DeusWebSearch.getSystemPromptAppend() : '');
            
            if (typeof enabledPlugins !== 'undefined' && enabledPlugins.includes('finance')) {
                AI_SYSTEM += `\n\n[SYSTEM: The user has the "Finance Intelligence" skill enabled.
You are now equipped with financial chart abilities. Maintain your core personality, instructions, and language at all times. Do ONLY what the user asks - never add unsolicited technical analysis.
1. For price quotes or simple "show me the chart" requests, output a minimal \`\`\`trading\`\`\` JSON block with ONLY \`symbol\` and \`exchange\`. Do NOT include \`swing_high\`, \`swing_low\`, \`lines\`, \`drawings\`, or Fibonacci unless the user explicitly asks for analysis, support/resistance, fibonacci, trendlines, or similar.
2. When the user explicitly asks for chart analysis, add only the tools they requested in \`drawings\` and/or \`lines\`. Include \`swing_high\` / \`swing_low\` only when Fibonacci or swing-based tools are needed.
3. PROFESSIONAL DRAWING TOOLS (use in \`drawings\` array with \`tool\`, \`points\` or \`use_swing:true\`):
   Fibonacci: \`fibonacciSegment\`, \`fibonacciExtension\`, \`fibonacciCircle\`, \`fibonacciSpiral\`, \`fibonacciSpeedResistanceFan\`
   Lines: \`horizontalStraightLine\`, \`horizontalRayLine\`, \`verticalStraightLine\`, \`segment\`, \`rayLine\`, \`straightLine\`, \`parallelStraightLine\`, \`priceLine\`, \`arrow\`
   Advanced: \`gannBox\`, \`circle\`, \`rect\`
   Colors: support #089981, resistance #f23645, neutral #2962ff
4. Examples:
Price only:
\`\`\`trading
{ "symbol": "BTCUSDT", "exchange": "BINANCE" }
\`\`\`
Full analysis (only when user asks):
\`\`\`trading
{ "symbol": "BTCUSDT", "exchange": "BINANCE", "swing_high": 73777, "swing_low": 59500, "drawings": [ { "tool": "fibonacciSegment", "use_swing": true }, { "tool": "horizontalStraightLine", "title": "Resistance", "color": "#f23645", "points": [{ "price": 70000 }] } ], "lines": [{ "title": "Support", "price": 62000, "color": "#089981" }] }
\`\`\`
5. The chart renders: candlesticks, optional analysis lines/table, left drawing toolbar, top LIVE button, zoom/fullscreen. Never output plain text tables instead of the trading block.
6. Answer briefly for simple price questions; explain reasoning only when analysis was requested.]`;
            }

            const detectLanguage = (text) => {
                if (/[\u0590-\u05FF]/.test(text)) return 'Hebrew (use masculine pronouns)';
                if (/[\u4E00-\u9FFF]/.test(text)) return 'Chinese';
                if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'Japanese';
                if (/[\uAC00-\uD7AF]/.test(text)) return 'Korean';
                if (/[\u0400-\u04FF]/.test(text)) return 'Russian';
                if (/[\u0600-\u06FF]/.test(text)) return 'Arabic';
                if (/[\u0E00-\u0E7F]/.test(text)) return 'Thai';
                return 'English';
            };
            const detectedLang = detectLanguage(question);
            let fullPromptText = question + `\n\n[CRITICAL INSTRUCTION: You MUST answer strictly in ${detectedLang}. Do NOT respond in Korean or any other language.]`;
            // After a soft clear the visible history is empty, but we still know the project context.
            if (workingMemory && !isIncognito && currentChatMessages.filter(m => m.role === 'user').length <= 1) {
                fullPromptText =
                    `[Working memory from earlier in this session — keep using it]\n${workingMemory.slice(-4000)}\n[/Working memory]\n\n` +
                    fullPromptText;
            }
            if (attachments && attachments.length > 0) {
                let fileContext = "\n\n=== ATTACHED FILES ===";
                attachments.forEach(file => {
                    if (!file.isImage) {
                        fileContext += `\n\nFile Name: ${file.name}\nType: ${file.type || 'Text/Code'}\n\`\`\`\n${file.content}\n\`\`\``;
                    } else {
                        fileContext += `\n\nImage Uploaded: ${file.name}\n(An image file has been uploaded by the user.)`;
                    }
                });
                fullPromptText += fileContext;
            }

            let preSearchPayload = null;
            if (window.DeusWebSearch && webSearchEnabled) {
                const searchIntent = DeusWebSearch.resolveSearchIntent(question, currentChatMessages.slice(0, -1));
                if (searchIntent.shouldSearch && searchIntent.reason === 'direct') {
                    const approved = await requestToolApproval({
                        title: 'Web Search',
                        description: `Search the web for: ${searchIntent.queries.slice(0, 3).join(', ')}${searchIntent.queries.length > 3 ? '…' : ''}`,
                    });
                    if (approved) {
                        try {
                            preSearchPayload = await DeusWebSearch.prepareSearchContext(
                                question,
                                currentChatMessages.slice(0, -1),
                                (q) => { msgDiv.innerText = `Searching the web: ${q}…`; }
                            );
                        } catch (searchErr) {
                            console.warn('Pre-search failed:', searchErr);
                        }
                    }
                } else if (searchIntent.shouldSearch && searchIntent.reason === 'confirmation') {
                    try {
                        preSearchPayload = await DeusWebSearch.prepareSearchContext(
                            question,
                            currentChatMessages.slice(0, -1),
                            (q) => { msgDiv.innerText = `Searching the web: ${q}…`; }
                        );
                    } catch (searchErr) {
                        console.warn('Pre-search failed:', searchErr);
                    }
                }
            }
            if (preSearchPayload) {
                fullPromptText += `\n\n${preSearchPayload.formattedForModel}\n\nAnswer using clean Markdown (headings, bullets, bold, links). Use ONLY the search facts above. Same language as the user. No ASCII art or DATABASE dumps.`;
            }

            const runAiProvider = async (extraTurns = []) => {
                let answer = "";
                if (aiProvider === 'local') {
                    const model = getResolvedLocalModel();
                    if (!model) { chatResponse.innerText = "Select a local model."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: Select Local Model"); return null; }
                    aiModel = model.id;
                    const idx = localModels.findIndex((m) => m.id === model.id);
                    if (idx >= 0) deusStorage.setItem('deus_local_model_index', String(idx));
                    persistAiSelection();
                    const mappedMessages = [ { role: "system", content: AI_SYSTEM } ];
                    if (extraTurns.length > 0) {
                        const searchUser = extraTurns.find(t => t.role === 'user');
                        mappedMessages.push({
                            role: 'user',
                            content: `Original request:\n${fullPromptText}\n\n${searchUser?.content || ''}\n\nReply in the same language as the original request with a complete summary.`
                        });
                    } else {
                        currentChatMessages.slice(0, -1).forEach(m => {
                            mappedMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                        });
                        mappedMessages.push({ role: "user", content: fullPromptText });
                    }

                    if (model.type === 'ollama') {
                        const response = await fetch(`${model.baseUrl}/api/chat`, {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            signal: activeChatController.signal,
                            body: JSON.stringify({
                                model: model.id,
                                messages: mappedMessages,
                                stream: false,
                                think: false
                            })
                        });
                        if (!response.ok) {
                            const errBody = await response.text().catch(() => '');
                            throw new Error(errBody || `Ollama HTTP ${response.status}`);
                        }
                        const data = await response.json();
                        answer = extractOllamaContent(data);
                        if (!answer.trim()) answer = "The local model returned an empty response. Try another model, restart Ollama, or shorten your message.";
                    } else {
                        const response = await fetch(`${model.baseUrl}/v1/chat/completions`, {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                model: model.id,
                                messages: mappedMessages
                            })
                        });
                        const data = await response.json(); answer = data?.choices?.[0]?.message?.content || "No response.";
                    }
                } else if (aiProvider === 'gemini') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide a Gemini API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }
                    
                    const parts = [{ text: fullPromptText }];
                    attachments.forEach(file => {
                        if (file.isImage) {
                            const commaIndex = file.content.indexOf(',');
                            if (commaIndex !== -1) {
                                const base64Data = file.content.substring(commaIndex + 1);
                                parts.push({
                                    inlineData: {
                                        mimeType: file.type || "image/png",
                                        data: base64Data
                                    }
                                });
                            }
                        }
                    });

                    const mappedContents = [];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        mappedContents.push({ role: m.role === 'ai' ? 'model' : 'user', parts: [{text: m.text}] });
                    });
                    extraTurns.forEach(t => {
                        mappedContents.push({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] });
                    });
                    mappedContents.push({ role: "user", parts: parts });

                    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${aiModel}:generateContent?key=${userApiKey}`, {
                        method: "POST", headers: { "Content-Type": "application/json" },
                        signal: activeChatController.signal,
                        body: JSON.stringify({
                            contents: mappedContents,
                            systemInstruction: {
                                parts: [{ text: AI_SYSTEM }]
                            }
                        })
                    });
                    const data = await response.json();
                    if (data.error) throw new Error(data.error.message || "API error");
                    answer = data.candidates?.[0]?.content?.parts?.[0]?.text || "No response.";
                    const meta = data.usageMetadata || {};
                    recordProviderUsage('gemini', userApiKey, {
                        model: aiModel,
                        inputTokens: meta.promptTokenCount || 0,
                        outputTokens: meta.candidatesTokenCount || 0,
                        totalTokens: meta.totalTokenCount || 0
                    });
                } else if (aiProvider === 'cursor') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide a Cursor API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }

                    // Keep a live timer like Gemini/Pro — status label changes, clock keeps ticking.
                    if (chatThinkingInterval) { clearInterval(chatThinkingInterval); chatThinkingInterval = null; }
                    const cursorStartTime = Date.now();
                    let cursorStatusLabel = 'connecting';
                    const setCursorStatus = (label) => {
                        if (label) cursorStatusLabel = label;
                        const secs = Math.floor((Date.now() - cursorStartTime) / 1000);
                        chatResponse.innerText = `Cursor · ${cursorStatusLabel} · ${secs}s`;
                    };
                    setCursorStatus('connecting');
                    chatThinkingInterval = setInterval(() => setCursorStatus(), 200);

                    let cleanApiKey = userApiKey.replace(/[^\x20-\x7E]/g, '').trim();
                    // Use the Cursor SDK via our backend (local agent). Cloud Agents REST is for
                    // repo/VM jobs and is too slow / wrong for plain chat.
                    const response = await fetch('/api/cursor/chat', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${cleanApiKey}`
                        },
                        signal: activeChatController.signal,
                        body: JSON.stringify({
                            prompt: fullPromptText,
                            model: aiModel,
                            agentId: currentCursorAgentId || undefined,
                            workingMemory: workingMemory || undefined
                        })
                    });
                    setCursorStatus('waiting for reply');
                    let data = await response.json().catch(() => ({}));
                    // One automatic retry if the old agent evaporated after a server restart.
                    if (!response.ok && /not found/i.test(String(data.error || data.message || ''))) {
                        currentCursorAgentId = null;
                        setCursorStatus('reconnecting agent');
                        const retryRes = await fetch('/api/cursor/chat', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${cleanApiKey}`
                            },
                            signal: activeChatController.signal,
                            body: JSON.stringify({
                                prompt: fullPromptText,
                                model: aiModel,
                                workingMemory: workingMemory || undefined
                            })
                        });
                        data = await retryRes.json().catch(() => ({}));
                        if (!retryRes.ok) {
                            let errMsg = data.message || data.error || data.detail || data;
                            if (data.hint) errMsg = `${typeof errMsg === 'object' ? JSON.stringify(errMsg) : errMsg}\n\n${data.hint}`;
                            throw new Error(typeof errMsg === 'object' ? JSON.stringify(errMsg) : errMsg);
                        }
                    } else if (!response.ok) {
                        let errMsg = data.message || data.error || data.detail || data;
                        if (data.hint) errMsg = `${typeof errMsg === 'object' ? JSON.stringify(errMsg) : errMsg}\n\n${data.hint}`;
                        throw new Error(typeof errMsg === 'object' ? JSON.stringify(errMsg) : errMsg);
                    }
                    if (data.agentId) currentCursorAgentId = data.agentId;
                    if (data.usage) {
                        applyUsageToUi(data.usage);
                        if (aiTreeMenu.innerHTML !== '') renderTreeMenu();
                    }
                    answer = data.text || data.result || 'No response from Cursor.';
                } else if (aiProvider === 'openai') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide an OpenAI API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }
                    
                    let contentParts = [{ type: "text", text: fullPromptText }];
                    attachments.forEach(file => {
                        if (file.isImage) {
                            contentParts.push({
                                type: "image_url",
                                image_url: {
                                    url: file.content
                                }
                            });
                        }
                    });

                    const mappedMessages = [ { role: "system", content: AI_SYSTEM } ];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        mappedMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                    });
                    extraTurns.forEach(t => mappedMessages.push({ role: t.role, content: t.content }));
                    mappedMessages.push({ role: "user", content: contentParts });

                    const response = await fetch("https://api.openai.com/v1/chat/completions", {
                        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${userApiKey}` },
                        signal: activeChatController.signal,
                        body: JSON.stringify({
                            model: aiModel,
                            messages: mappedMessages
                        })
                    });
                    const data = await response.json();
                    if (data.error) throw new Error(data.error.message || "API error");
                    answer = data.choices?.[0]?.message?.content || "No response.";
                    const usage = data.usage || {};
                    recordProviderUsage('openai', userApiKey, {
                        model: aiModel,
                        inputTokens: usage.prompt_tokens || 0,
                        outputTokens: usage.completion_tokens || 0,
                        totalTokens: usage.total_tokens || 0
                    });
                } else if (aiProvider === 'anthropic') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide an Anthropic API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }
                    
                    let anthropicContentParts = [{ type: "text", text: fullPromptText }];
                    attachments.forEach(file => {
                        if (file.isImage) {
                            const commaIndex = file.content.indexOf(',');
                            if (commaIndex !== -1) {
                                const base64Data = file.content.substring(commaIndex + 1);
                                anthropicContentParts.push({
                                    type: "image",
                                    source: {
                                        type: "base64",
                                        media_type: file.type || "image/png",
                                        data: base64Data
                                    }
                                });
                            }
                        }
                    });

                    const anthropicMessages = [];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        anthropicMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                    });
                    extraTurns.forEach(t => anthropicMessages.push({ role: t.role, content: t.content }));
                    anthropicMessages.push({ role: "user", content: anthropicContentParts });

                    const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
                        method: "POST", headers: { "Content-Type": "application/json", "x-api-key": userApiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
                        signal: activeChatController.signal,
                        body: JSON.stringify({
                            model: aiModel,
                            max_tokens: 1000,
                            system: AI_SYSTEM,
                            messages: anthropicMessages
                        })
                    });
                    const anthropicData = await anthropicResponse.json();
                    if (anthropicData.error) throw new Error(anthropicData.error.message || "API error");
                    answer = anthropicData.content?.find(b => b.type === 'text')?.text || "No response.";
                    const anthropicUsage = anthropicData.usage || {};
                    recordProviderUsage('anthropic', userApiKey, {
                        model: aiModel,
                        inputTokens: anthropicUsage.input_tokens || 0,
                        outputTokens: anthropicUsage.output_tokens || 0,
                        totalTokens: (anthropicUsage.input_tokens || 0) + (anthropicUsage.output_tokens || 0)
                    });
                } else if (aiProvider === 'groq') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide a Groq API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }
                    
                    const groqMessages = [ { role: "system", content: AI_SYSTEM } ];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        groqMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                    });
                    extraTurns.forEach(t => groqMessages.push({ role: t.role, content: t.content }));
                    groqMessages.push({ role: "user", content: fullPromptText });

                    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${userApiKey}` },
                        signal: activeChatController.signal,
                        body: JSON.stringify({
                            model: aiModel,
                            messages: groqMessages
                        })
                    });
                    const groqData = await groqResponse.json();
                    if (groqData.error) throw new Error(groqData.error.message || "API error");
                    answer = groqData.choices?.[0]?.message?.content || "No response.";
                    const groqUsage = groqData.usage || {};
                    recordProviderUsage('groq', userApiKey, {
                        model: aiModel,
                        inputTokens: groqUsage.prompt_tokens || 0,
                        outputTokens: groqUsage.completion_tokens || 0,
                        totalTokens: groqUsage.total_tokens || 0
                    });
                } else if (aiProvider === 'zai') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide a Z.ai API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }
                    
                    const zaiMessages = [ { role: "system", content: AI_SYSTEM } ];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        zaiMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                    });
                    let contentParts = [{ type: "text", text: fullPromptText }];
                    attachments.forEach(file => {
                        if (file.isImage) {
                            contentParts.push({ type: "image_url", image_url: { url: file.content } });
                        }
                    });
                    zaiMessages.push({ role: "user", content: attachments.length > 0 ? contentParts : fullPromptText });

                    const response = await fetch("https://api.z.ai/api/paas/v4/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${userApiKey}`
                        },
                        body: JSON.stringify({
                            model: aiModel || "glm-4.5-flash",
                            messages: zaiMessages,
                            temperature: 0.7
                        })
                    });
                    let data = {};
                    try {
                        data = await response.json();
                    } catch(e) {
                        if (response.status === 429) {
                            throw new Error("429 Too Many Requests - Z.ai rate limit or quota exceeded. Please check your Z.ai billing dashboard.");
                        }
                    }
                    
                    if (!response.ok) {
                        if (response.status === 429) {
                            answer = `Z.ai API Error (429): Rate limit or quota exceeded. Please check your Z.ai plan limits.`;
                        } else {
                            answer = `Z.ai API Error: ${data.error?.message || response.statusText}`;
                        }
                    } else {
                        answer = data.choices?.[0]?.message?.content || "No response from Z.ai.";
                        const usage = data.usage || {};
                        recordProviderUsage('zai', userApiKey, {
                            model: aiModel,
                            inputTokens: usage.prompt_tokens || 0,
                            outputTokens: usage.completion_tokens || 0,
                            totalTokens: usage.total_tokens || 0
                        });
                    }
                } else if (aiProvider === 'deepseek') {
                    if (!userApiKey) { chatResponse.innerText = "Please provide a DeepSeek API key in the AI settings above."; setMode(userSelectedMode, userSelectedBtn); showAlert("NO CONNECTION: API KEY REQUIRED"); return; }

                    const mappedMessages = [ { role: "system", content: AI_SYSTEM } ];
                    currentChatMessages.slice(0, -1).forEach(m => {
                        mappedMessages.push({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text });
                    });
                    extraTurns.forEach(t => mappedMessages.push({ role: t.role, content: t.content }));
                    mappedMessages.push({ role: "user", content: fullPromptText });

                    const response = await fetch("https://api.deepseek.com/v1/chat/completions", {
                        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${userApiKey}` },
                        signal: activeChatController.signal,
                        body: JSON.stringify({
                            model: aiModel,
                            messages: mappedMessages
                        })
                    });
                    const data = await response.json();
                    if (data.error) throw new Error(data.error.message || "API error");
                    answer = data.choices?.[0]?.message?.content || "No response.";
                    const usage = data.usage || {};
                    recordProviderUsage('deepseek', userApiKey, {
                        model: aiModel,
                        inputTokens: usage.prompt_tokens || 0,
                        outputTokens: usage.completion_tokens || 0,
                        totalTokens: usage.total_tokens || 0
                    });
                }
                return answer;
            };

            try {
                let answer = await runAiProvider();
                if (answer == null) return;
                if (window.DeusWebSearch && webSearchEnabled) {
                    // Ensure a simple preview UI exists near the message div
                    const ensurePreview = () => {
                        let pv = msgDiv._webSearchPreview;
                        if (pv) return pv;
                        const wrap = document.createElement('div');
                        wrap.style.cssText = 'margin-top:8px;padding:8px;border:1px solid rgba(255,255,255,0.06);border-radius:6px;background:rgba(0,0,0,0.18);font-size:13px;color:var(--text-color,white)';

                        const title = document.createElement('div');
                        title.style.cssText = 'font-weight:600;margin-bottom:6px';
                        title.textContent = 'Web search preview';
                        wrap.appendChild(title);

                        const progressWrap = document.createElement('div');
                        progressWrap.style.cssText = 'height:8px;background:rgba(255,255,255,0.06);border-radius:4px;overflow:hidden;margin-bottom:8px';
                        const progressBar = document.createElement('div');
                        progressBar.style.cssText = 'height:100%;width:0%;background:linear-gradient(90deg,#4fc3f7,#7b61ff);transition:width 200ms linear';
                        progressWrap.appendChild(progressBar);
                        wrap.appendChild(progressWrap);

                        const list = document.createElement('div');
                        list.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:220px;overflow:auto';
                        wrap.appendChild(list);

                        msgDiv.appendChild(wrap);
                        pv = { wrap, title, progressBar, list };
                        msgDiv._webSearchPreview = pv;
                        return pv;
                    };

                    const renderPartial = (payload) => {
                        const pv = ensurePreview();
                        if (!pv) return;
                        if (payload.progress != null) pv.progressBar.style.width = (payload.progress || 0) + '%';
                        const results = (payload.results || []).slice(0, 12);
                        pv.list.innerHTML = '';
                        results.forEach(r => {
                            const row = document.createElement('div');
                            row.style.cssText = 'padding:6px;border-radius:4px;background:rgba(255,255,255,0.02);';
                            const a = document.createElement('a');
                            a.href = r.url || '#';
                            a.target = '_blank';
                            a.rel = 'noreferrer noopener';
                            a.style.cssText = 'color:inherit;font-weight:600;text-decoration:none';
                            a.textContent = r.title || (r.url || '').replace(/^https?:\/\//, '');
                            row.appendChild(a);
                            if (r.snippet) {
                                const s = document.createElement('div');
                                s.style.cssText = 'font-size:12px;color:rgba(255,255,255,0.75);margin-top:4px';
                                s.textContent = r.snippet;
                                row.appendChild(s);
                            }
                            pv.list.appendChild(row);
                        });
                        if (payload.done) {
                            pv.progressBar.style.width = '100%';
                            setTimeout(() => { try { pv.wrap.remove(); delete msgDiv._webSearchPreview; } catch(_){} }, 2000);
                        }
                    };

                    answer = await DeusWebSearch.enrichWithWebSearch({
                        userMessage: question,
                        response: answer,
                        onSearching: (q) => { msgDiv.innerText = `Searching the web for "${q}"…`; },
                        onPartial: renderPartial,
                        replay: (turns) => runAiProvider(turns),
                        skipIfPresearched: !!preSearchPayload,
                        requestApproval: async (query) => requestToolApproval({
                            title: 'Web Search',
                            description: `The AI wants to search the web for: "${query}"`,
                        }),
                    });
                }
                if (!answer || !String(answer).trim()) {
                    if (preSearchPayload) {
                        answer = window.DeusWebSearch.composeSearchAnswer(preSearchPayload, question);
                    } else {
                        answer = "I couldn't produce a readable response. If you're using a local model, try another one or check that Ollama is running.";
                    }
                } else if (preSearchPayload && window.DeusWebSearch) {
                    const isSearchRequest = DeusWebSearch.shouldAutoSearch(question) || DeusWebSearch.isSearchRetry(question);
                    if (isSearchRequest) {
                        answer = DeusWebSearch.composeSearchAnswer(preSearchPayload, question);
                        if (DeusWebSearch.wantsTextFile(question)) {
                            answer += `\n\n\`\`\`txt\n${preSearchPayload.rawText}\n\`\`\``;
                        }
                    }
                }
                answer = stripThinkTags(answer);
                currentFullText = answer;
                chatResponse.dataset.fullText = answer;
                if (window.DeusSounds) DeusSounds.notify();
                renderAnswerWithWordSpans(answer);
                if (!textContainer.querySelector('.ai-response-model-tag')) {
                    textContainer.insertBefore(createResponseModelTag(responseModel, responseProvider), msgDiv);
                }
                if (preSearchPayload && window.DeusWebSearch?.wantsTextFile(question)) {
                    window.DeusWebSearch.attachTextFileDownload(chatResponse, preSearchPayload.rawText, 'search-results.txt');
                }
                currentChatMessages.push({
                    role: 'ai',
                    text: answer,
                    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    attachments: [],
                    model: responseModel,
                    provider: responseProvider,
                    totalTokens: window._lastAiResponseUsage?.totalTokens || estimateMessageTokens(answer),
                    inputTokens: window._lastAiResponseUsage?.inputTokens || 0,
                    outputTokens: window._lastAiResponseUsage?.outputTokens || 0,
                });
                if (typeof renderStickyNotes === 'function' && deusHistoryOpen) renderStickyNotes();
                if (window.syncChatsToProIde) window.syncChatsToProIde();
                saveActiveChat();
                container.scrollTop = container.scrollHeight;
                userSelectedMode = "normal";
                userSelectedBtn = normalBtn;
                if (answer.trim()) speakText(answer, 0);
            } catch (err) {
                if (err.name === 'AbortError') {
                    chatResponse.innerText = "Response stopped.";
                } else {
                    console.error("API error:", err);
                    const raw = (err && err.message) ? String(err.message) : 'Unknown error';
                    const low = raw.toLowerCase();
                    let friendly;
                    if (low.includes('invalid user api key') || low.includes('unauthorized') || low.includes('401') || low.includes('invalid api key') || low.includes('authentication')) {
                        friendly = (aiProvider === 'cursor')
                            ? "Cursor rejected the key: \"Invalid User API Key\".\n\nA Cursor Pro subscription is NOT an API key. Create a real API key at cursor.com/dashboard → Integrations → API Keys (it starts with \"key_\"), then paste that here."
                            : "The API key was rejected. Double-check it's correct, active, and for the right provider.";
                    } else if (/agent .+ not found|not found/i.test(low) && aiProvider === 'cursor') {
                        currentCursorAgentId = null;
                        friendly = "The previous Cursor agent expired (usually after a server restart). Send your message again — a fresh agent will start automatically and keep your working memory.";
                    } else if (low.includes('plan_required') || low.includes('not available for free')) {
                        friendly = "Cursor Cloud Agent requires a Pro plan.\n\nFor free use: switch the provider to Local (Ollama) and pick a local model (e.g. gemma, llama).\n\nOr use an OpenAI / Gemini / Anthropic API key instead of Cursor.";
                    } else if (low.includes('model') && (low.includes('not found') || low.includes('invalid') || low.includes('unavailable') || low.includes('unsupported') || low.includes('does not exist'))) {
                        friendly = "The selected model isn't available for this API key. Open the model list and pick one of the auto-detected models.";
                    } else if (low.includes('repo') || low.includes('repository') || low.includes('source')) {
                        friendly = "Cursor Cloud Agents may require a repository for this account. For plain chat, use OpenAI / Gemini / Anthropic or a local model instead.";
                    } else if (low.includes('quota') || low.includes('rate limit') || low.includes('429') || low.includes('insufficient')) {
                        friendly = "Rate limit or quota reached. Wait a moment or check your plan usage.";
                    } else if (low.includes('timed out') || low.includes('timeout')) {
                        friendly = raw;
                    } else {
                        friendly = `Error communicating with AI:\n${raw}`;
                    }
                    chatResponse.innerText = friendly;
                    setMode(userSelectedMode, userSelectedBtn);
                    showAlert("CONNECTION ERROR");
                }
            } finally {
                isLoadingChat = false;
                if (deusHistoryOpen && typeof renderStickyNotes === 'function') renderStickyNotes();
                if (chatThinkingInterval) clearInterval(chatThinkingInterval);
                sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
            }
        };

        let globalMouseScreenX = window.innerWidth / 2;
        let globalMouseScreenY = window.innerHeight / 2;

        window.addEventListener('pointermove', (e) => {
            globalMouseScreenX = e.clientX;
            globalMouseScreenY = e.clientY;
        });
        
        let swipeStartY = 0;
        let chatScrollPrimed = false;
        let chatScrollPrimedAt = 0;
        let chatScrollWheelAccum = 0;
        let chatScrollWheelIdleTimer = null;
        let chatScrollWheelTarget = null;
        let touchSwipeDelta = 0;
        let touchSwipeTarget = null;
        const CHAT_SCROLL_STEP_GAP_MS = 480;
        const CHAT_SCROLL_WHEEL_IDLE_MS = 140;
        const CHAT_SCROLL_WHEEL_IDLE_SMALL_MS = 45;
        const CHAT_SCROLL_WHEEL_THRESHOLD = 36;
        const CHAT_SCROLL_WHEEL_THRESHOLD_SMALL = 12;
        const CHAT_SWIPE_THRESHOLD = 50;
        const CHAT_SWIPE_THRESHOLD_SMALL = 28;

        function resetChatScrollPrime() {
            chatScrollPrimed = false;
            chatScrollPrimedAt = 0;
            chatScrollWheelAccum = 0;
            chatScrollWheelTarget = null;
            if (chatScrollWheelIdleTimer) {
                clearTimeout(chatScrollWheelIdleTimer);
                chatScrollWheelIdleTimer = null;
            }
            document.body.classList.remove('chat-scroll-primed');
        }

        function isInsideChatScrollArea(target) {
            return !!(target && (
                target.classList?.contains('chat-history')
                || target.classList?.contains('chat-response')
                || target.closest?.('.chat-history')
                || target.closest?.('.chat-response')
            ));
        }

        function isInsideSmallChatUI(target) {
            return !!(target && target.closest?.('.controls-wrapper'));
        }

        function canScrollInsideChat(target) {
            if (!isInsideChatScrollArea(target)) return false;
            const scrollEl = target.closest('.chat-history') || target.closest('.chat-response') || target;
            if (!scrollEl) return false;
            const isScrollable = scrollEl.scrollHeight > scrollEl.clientHeight + 1;
            const isAtBottom = scrollEl.scrollHeight - scrollEl.scrollTop <= scrollEl.clientHeight + 1;
            return isScrollable && !isAtBottom;
        }

        function shouldExpandSmallChatOnWheel(target) {
            if (!isInsideSmallChatUI(target)) return false;
            return !canScrollInsideChat(target);
        }

        function handleScrollExpandGesture(target) {
            if (document.body.classList.contains('intro-mode-active')) return;
            if (document.body.classList.contains('chat-scrolled-down') || isChatExpanding || isChatCollapsing) return;

            if (isInsideSmallChatUI(target)) {
                if (!shouldExpandSmallChatOnWheel(target)) return;
            } else if (canScrollInsideChat(target)) {
                return;
            }

            resetChatScrollPrime();
            expandChatToFullscreen({ animate: true, fast: true });
        }

        function getScrollWheelThreshold(target) {
            return isInsideSmallChatUI(target)
                ? CHAT_SCROLL_WHEEL_THRESHOLD_SMALL
                : CHAT_SCROLL_WHEEL_THRESHOLD;
        }

        function commitMainViewScrollStep() {
            chatScrollWheelIdleTimer = null;
            const threshold = getScrollWheelThreshold(chatScrollWheelTarget);
            if (chatScrollWheelAccum < threshold) {
                chatScrollWheelAccum = 0;
                chatScrollWheelTarget = null;
                return;
            }
            chatScrollWheelAccum = 0;

            handleScrollExpandGesture(chatScrollWheelTarget);
            chatScrollWheelTarget = null;
        }

        function queueMainViewScrollStep(deltaY, target) {
            if (deltaY <= 0) return;
            if (document.body.classList.contains('intro-mode-active')) return;
            if (document.body.classList.contains('chat-scrolled-down') || isChatExpanding || isChatCollapsing) return;
            if (canScrollInsideChat(target)) return;

            chatScrollWheelAccum += deltaY;
            chatScrollWheelTarget = target;
            if (chatScrollWheelIdleTimer) clearTimeout(chatScrollWheelIdleTimer);
            const idleMs = isInsideSmallChatUI(target)
                ? CHAT_SCROLL_WHEEL_IDLE_SMALL_MS
                : CHAT_SCROLL_WHEEL_IDLE_MS;
            chatScrollWheelIdleTimer = setTimeout(commitMainViewScrollStep, idleMs);
        }

        function handleMainViewSwipeStep(deltaY, target) {
            if (document.body.classList.contains('intro-mode-active')) return;
            if (document.body.classList.contains('chat-scrolled-down') || isChatExpanding || isChatCollapsing) return;

            const swipeThreshold = isInsideSmallChatUI(target)
                ? CHAT_SWIPE_THRESHOLD_SMALL
                : CHAT_SWIPE_THRESHOLD;

            if (deltaY > swipeThreshold) {
                handleScrollExpandGesture(target);
            }
        }

        window.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0) {
                swipeStartY = e.touches[0].clientY;
            }
        }, { passive: true });
        
        window.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                globalMouseScreenX = e.touches[0].clientX;
                globalMouseScreenY = e.touches[0].clientY;
                
                if (document.body.classList.contains('intro-mode-active')) return;
                
                touchSwipeDelta = swipeStartY - e.touches[0].clientY;
                touchSwipeTarget = e.target;
            }
        }, { passive: true });

        window.addEventListener('touchend', () => {
            if (document.body.classList.contains('intro-mode-active')) return;

            if (!document.body.classList.contains('chat-scrolled-down')) {
                handleMainViewSwipeStep(touchSwipeDelta, touchSwipeTarget);
            } else if (document.body.classList.contains('chat-scrolled-down') && !isChatExpanding && !isChatCollapsing) {
                if (touchSwipeDelta < -50) {
                    const target = touchSwipeTarget;
                    const inChatHistory = target && (
                        target.classList?.contains('chat-history')
                        || target.classList?.contains('chat-response')
                        || target.closest?.('.chat-history')
                        || target.closest?.('.chat-response')
                    );

                    let isAtTop = false;
                    if (inChatHistory) {
                        const scrollTarget = target.closest('.chat-history') || target.closest('.chat-response') || target;
                        isAtTop = scrollTarget.scrollTop === 0;
                    }

                    if (!inChatHistory || isAtTop) {
                        collapseChatFromFullscreen({ fast: lastExpandAnimationFast });
                    }
                }
            }

            touchSwipeDelta = 0;
            touchSwipeTarget = null;
        }, { passive: true });
        
        window.addEventListener('wheel', (e) => {
            if (document.body.classList.contains('intro-mode-active')) {
                if (e.deltaY > 0 && typeof startChatTransition === 'function') {
                    startChatTransition();
                }
                return;
            }
            
            if (!document.body.classList.contains('chat-scrolled-down') && e.deltaY > 0) {
                if (isInsideSmallChatUI(e.target)) {
                    if (canScrollInsideChat(e.target)) return;
                    e.preventDefault();
                    handleScrollExpandGesture(e.target);
                    return;
                }
                if (canScrollInsideChat(e.target)) return;
                e.preventDefault();
                handleScrollExpandGesture(e.target);
            } else if (!document.body.classList.contains('chat-scrolled-down') && e.deltaY < 0 && chatScrollPrimed) {
                resetChatScrollPrime();
            } else if (document.body.classList.contains('chat-scrolled-down') && !isChatExpanding && !isChatCollapsing && e.deltaY < 0) {
                const target = e.target;
                const inChatHistory = target.classList.contains('chat-history') || target.classList.contains('chat-response') || target.closest('.chat-history') || target.closest('.chat-response');
                
                let isAtTop = false;
                if (inChatHistory) {
                    const scrollTarget = target.closest('.chat-history') || target.closest('.chat-response') || target;
                    isAtTop = scrollTarget.scrollTop === 0;
                }
                
                if (!inChatHistory || isAtTop) {
                    collapseChatFromFullscreen({ fast: lastExpandAnimationFast });
                }
            }
        }, { passive: false });

        const get_surface_radius = (angle) => {
            let normalized = (angle % (2 * Math.PI)) / (2 * Math.PI);
            if (normalized < 0) normalized += 1;
            return Math.max(base_radius * 0.7, radii[Math.floor(normalized * n) % n]);
        };

        const asciiVariants = window.asciiVariants || ["[ DEUS ]"];
        
        let isIntroMode = true;
        let isTransitioningToChat = false;
        let isTransitioningFromChat = false;
        let isThrownEye = false;
        const asciiContainer = document.getElementById('asciiContainer');
        const eyeCanvasEl = document.getElementById('eyeCanvas');
        const mainContainer = document.querySelector('.container');
        
        const getClampedBounds = () => {
            const eyeHalfWidth = 70; // Half of 140px
            const eyeHalfHeight = 70; // Half of 140px
            
            // Keep the eye at least 5px away from the viewport edges
            const safeGap = 5;
            const marginX = eyeHalfWidth + safeGap; // 75px
            const marginY = eyeHalfHeight + safeGap; // 75px
            
            let minX = marginX;
            let maxX = window.innerWidth - marginX;
            let minY = marginY;
            let maxY = window.innerHeight - marginY;
            
            // Fallback for extremely small screens to prevent negative ranges
            if (maxX < minX) {
                minX = window.innerWidth / 2;
                maxX = window.innerWidth / 2;
            }
            if (maxY < minY) {
                minY = window.innerHeight / 2;
                maxY = window.innerHeight / 2;
            }
            
            return { minX, maxX, minY, maxY };
        };
        
        let wanderInterval;
        let asciiInterval;
        let isChatExpanding = false;
        let isChatCollapsing = false;
        let lastExpandAnimationFast = true;
        let savedChatExpandSnapshot = null;
        const CHAT_EXPAND_MS = 460;
        const CHAT_EXPAND_FAST_MS = 460;
        const CHAT_SMALL_BG_REVEAL_MS = 900;
        const CHAT_EXPAND_EASE = 'cubic-bezier(0.33, 1, 0.68, 1)';
        const CHAT_EXPAND_FAST_EASE = 'cubic-bezier(0.33, 1, 0.68, 1)';

        function primeChatExpandAnimationHints(container, asciiBg) {
            [container, asciiBg].filter(Boolean).forEach((el) => {
                el.style.setProperty('will-change', 'transform, border-radius', 'important');
                el.style.setProperty('backface-visibility', 'hidden', 'important');
            });
        }

        function clearChatExpandAnimationHints(container, asciiBg) {
            [container, asciiBg].filter(Boolean).forEach((el) => {
                el.style.removeProperty('will-change');
                el.style.removeProperty('backface-visibility');
            });
        }

        function scheduleChatExpandFrame(callback) {
            requestAnimationFrame(callback);
        }

        function setSyncedChatExpandTransition(container, asciiBg, transition) {
            const value = transition || 'none';
            container.style.setProperty('transition', value, 'important');
            if (asciiBg) asciiBg.style.setProperty('transition', value, 'important');
        }

        function setSyncedChatExpandLayers(container, asciiBg, metrics, expanded, borderRadius) {
            const radius = expanded ? '0px' : borderRadius;
            setChatExpandLayer(container, metrics, expanded, {
                zIndex: 10,
                overflow: 'hidden',
                borderRadius: radius,
            });
            setChatExpandLayer(asciiBg, metrics, expanded, {
                zIndex: 1,
                backgroundColor: '#050507',
                opacity: 1,
                borderRadius: radius,
                overflow: 'hidden',
            });
        }

        function getChatExpandMetrics(originRect) {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const cx = originRect.left + originRect.width / 2;
            const cy = originRect.top + originRect.height / 2;
            const scaleX = Math.max(0.01, originRect.width / vw);
            const scaleY = Math.max(0.01, originRect.height / vh);
            const scale = Math.max(scaleX, scaleY);
            return { cx, cy, scaleX: scale, scaleY: scale };
        }

        function setChatExpandLayer(el, metrics, expanded, options = {}) {
            if (!el) return;
            const { cx, cy, scaleX, scaleY } = metrics;
            el.style.setProperty('position', 'fixed', 'important');
            el.style.setProperty('top', '0', 'important');
            el.style.setProperty('left', '0', 'important');
            el.style.setProperty('width', '100%', 'important');
            el.style.setProperty('height', '100dvh', 'important');
            el.style.setProperty('transform-origin', `${cx}px ${cy}px`, 'important');
            el.style.setProperty(
                'transform',
                expanded ? 'translate3d(0, 0, 0) scale(1, 1)' : `translate3d(0, 0, 0) scale(${scaleX}, ${scaleY})`,
                'important'
            );
            if (options.zIndex != null) el.style.setProperty('z-index', String(options.zIndex), 'important');
            if (options.backgroundColor) el.style.setProperty('background-color', options.backgroundColor, 'important');
            if (options.opacity != null) el.style.setProperty('opacity', String(options.opacity), 'important');
            if (options.borderRadius != null) el.style.setProperty('border-radius', options.borderRadius, 'important');
            if (options.overflow) el.style.setProperty('overflow', 'hidden', 'important');
        }

        function clearChatExpandLayerStyles(el) {
            if (!el) return;
            [
                'position', 'top', 'left', 'width', 'height', 'transform-origin', 'transform',
                'z-index', 'background-color', 'opacity', 'border-radius', 'overflow', 'transition'
            ].forEach((prop) => el.style.removeProperty(prop));
        }

        function clearSmallChatLayoutInline(container) {
            if (!container) return;
            [
                'position', 'top', 'left', 'right', 'bottom', 'width', 'max-width', 'max-height',
                'transform', 'transform-origin', 'margin', 'padding', 'gap', 'z-index', 'transition',
            ].forEach((prop) => container.style.removeProperty(prop));
        }

        function resetSmallViewEyePosition() {
            const eye = document.getElementById('eyeCanvas');
            if (!eye) return;
            [
                'left', 'top', 'right', 'bottom', 'width', 'height', 'transform', 'transition', 'margin-left', 'margin-right',
            ].forEach((prop) => eye.style.removeProperty(prop));
            eye.classList.add('eye-wandering');
            eye.classList.remove('chat-floating');
            if (eye.parentElement !== document.body) {
                document.body.appendChild(eye);
            }
            targetEyeX = window.innerWidth / 2;
            targetEyeY = window.innerHeight * SMALL_VIEW_EYE_TOP_RATIO;
            currentEyeX = targetEyeX;
            currentEyeY = targetEyeY;
        }

        function enforceSmallViewCentering(container) {
            const chatContainer = container || document.querySelector('.container');
            if (!chatContainer) return;
            if (document.body.classList.contains('chat-scrolled-down') || document.body.classList.contains('intro-mode-active')) return;
            if (document.body.classList.contains('chat-small-view-locked')) return;
            resetSmallViewEyePosition();
            [
                'position', 'top', 'left', 'right', 'bottom', 'width', 'max-width', 'max-height',
                'transform', 'transform-origin', 'margin', 'margin-left', 'margin-right', 'padding', 'gap', 'z-index', 'transition',
            ].forEach((prop) => chatContainer.style.removeProperty(prop));
        }

        function applyCenteredSmallChatLayout(container) {
            if (!container) return;
            document.body.classList.add('chat-small-view-locked');
            clearSmallChatLayoutInline(container);
            applySmallChatLayoutInline(container);
        }

        function releaseSmallChatLayoutLock(container) {
            if (container) clearSmallChatLayoutInline(container);
            document.body.classList.remove('chat-small-view-locked', 'chat-small-bg-reveal');
        }

        function applySmallChatLayoutInline(container) {
            if (!container) return;

            [
                'right', 'bottom', 'background-color', 'opacity', 'border-radius', 'overflow', 'height',
            ].forEach((prop) => container.style.removeProperty(prop));

            const incognito = document.body.classList.contains('incognito-mode-active');
            const primed = document.body.classList.contains('chat-scroll-primed');

            container.style.setProperty('position', 'fixed', 'important');
            container.style.setProperty('left', '0', 'important');
            container.style.setProperty('right', '0', 'important');
            container.style.setProperty('margin-left', 'auto', 'important');
            container.style.setProperty('margin-right', 'auto', 'important');
            container.style.setProperty('width', 'min(540px, calc(100vw - 32px))', 'important');
            container.style.setProperty('max-width', '540px', 'important');
            container.style.setProperty('transform-origin', 'top center', 'important');
            container.style.setProperty('z-index', '2', 'important');
            container.style.setProperty('transition', 'none', 'important');
            container.style.setProperty('padding', '0', 'important');
            container.style.setProperty('gap', '25px', 'important');

            if (incognito) {
                container.style.setProperty('top', primed ? SMALL_VIEW_LAYOUT.chatTopIncognitoPrimed : SMALL_VIEW_LAYOUT.chatTopIncognito, 'important');
                container.style.setProperty(
                    'transform',
                    primed ? 'scale(0.84)' : 'scale(0.78)',
                    'important'
                );
                container.style.setProperty('max-height', 'calc(100vh - 33%)', 'important');
            } else {
                container.style.setProperty('top', primed ? SMALL_VIEW_LAYOUT.chatTopPrimed : SMALL_VIEW_LAYOUT.chatTop, 'important');
                container.style.setProperty(
                    'transform',
                    primed ? 'scale(0.93)' : 'scale(0.85)',
                    'important'
                );
                container.style.setProperty('max-height', 'calc(100vh - 30%)', 'important');
            }
        }

        function measureSmallChatTargetMetrics() {
            const container = document.querySelector('.container');
            const chatShell = container?.querySelector('.controls-wrapper');
            if (!container || !chatShell) return null;

            const wasExpanded = document.body.classList.contains('chat-scrolled-down');
            document.body.classList.add('chat-layout-measure');
            if (wasExpanded) document.body.classList.remove('chat-scrolled-down');
            void container.offsetHeight;

            const rect = chatShell.getBoundingClientRect();
            const metrics = getChatExpandMetrics(rect);
            const radius = window.getComputedStyle(chatShell).borderRadius || '30px';

            if (wasExpanded) document.body.classList.add('chat-scrolled-down');
            document.body.classList.remove('chat-layout-measure');
            void container.offsetHeight;

            return { metrics, radius };
        }

        function expandChatToFullscreen(options = {}) {
            const { animate = true, fast = false } = options;
            if (isChatExpanding || isChatCollapsing) return;
            if (document.body.classList.contains('chat-scrolled-down') && !document.body.classList.contains('chat-expand-flip') && !document.body.classList.contains('chat-collapse-flip')) return;

            if (document.body.classList.contains('intro-mode-active')) {
                if (typeof startChatTransition === 'function') startChatTransition();
                setTimeout(() => expandChatToFullscreen({ animate }), 650);
                return;
            }

            const container = document.querySelector('.container');
            const chatShell = container?.querySelector('.controls-wrapper');
            const asciiBg = document.getElementById('asciiBackgroundPattern');
            if (!animate || !container || !chatShell) {
                if (typeof window.deusPrepareFullscreenAsciiBackground === 'function') {
                    window.deusPrepareFullscreenAsciiBackground();
                }
                document.body.classList.add('chat-scrolled-down');
                if (typeof updateChatScrollTopVisibility === 'function') updateChatScrollTopVisibility();
                return;
            }

            isChatExpanding = true;
            resetChatScrollPrime();
            document.body.classList.remove('chat-small-view-locked', 'chat-small-bg-reveal');
            clearChatExpandLayerStyles(container);
            clearSmallChatLayoutInline(container);
            clearChatExpandAnimationHints(container, asciiBg);
            const expandMs = CHAT_EXPAND_FAST_MS;
            const expandEase = CHAT_EXPAND_FAST_EASE;
            const expandTransition = `transform ${expandMs}ms ${expandEase}, border-radius ${expandMs}ms ${expandEase}`;
            lastExpandAnimationFast = true;

            const startRect = chatShell.getBoundingClientRect();
            const startStyles = window.getComputedStyle(chatShell);
            const startRadius = startStyles.borderRadius || '30px';
            const metrics = getChatExpandMetrics(startRect);
            savedChatExpandSnapshot = {
                metrics: { ...metrics },
                radius: startRadius,
                fast: true,
            };

            primeChatExpandAnimationHints(container, asciiBg);
            setSyncedChatExpandLayers(container, asciiBg, metrics, false, startRadius);
            setSyncedChatExpandTransition(container, asciiBg, 'none');

            document.body.classList.add('chat-expand-flip', 'chat-scrolled-down');
            void container.offsetHeight;

            let expandFinished = false;
            const finishExpand = () => {
                if (expandFinished) return;
                expandFinished = true;
                isChatExpanding = false;
                document.body.classList.remove('chat-expand-flip', 'chat-expand-fast');
                clearChatExpandLayerStyles(container);
                clearChatExpandLayerStyles(asciiBg);
                clearChatExpandAnimationHints(container, asciiBg);
                clearSmallChatLayoutInline(container);
                if (typeof updateChatScrollTopVisibility === 'function') updateChatScrollTopVisibility();
            };

            const startExpandTransition = () => {
                setSyncedChatExpandTransition(container, asciiBg, expandTransition);
                setSyncedChatExpandLayers(container, asciiBg, metrics, true, startRadius);
            };

            requestAnimationFrame(() => {
                if (typeof window.deusPrepareFullscreenAsciiBackground === 'function') {
                    window.deusPrepareFullscreenAsciiBackground();
                }
                scheduleChatExpandFrame(startExpandTransition);
            });

            container.addEventListener('transitionend', function onExpandEnd(e) {
                if (e.target !== container || e.propertyName !== 'transform') return;
                container.removeEventListener('transitionend', onExpandEnd);
                finishExpand();
            });

            setTimeout(finishExpand, expandMs + 80);
        }

        function collapseChatFromFullscreen(options = {}) {
            const { animate = true, fast = true } = options;
            if (isChatExpanding || isChatCollapsing) return;
            if (!document.body.classList.contains('chat-scrolled-down')) return;
            if (document.body.classList.contains('chat-expand-flip') || document.body.classList.contains('chat-collapse-flip')) return;

            const container = document.querySelector('.container');
            const chatShell = container?.querySelector('.controls-wrapper');
            const asciiBg = document.getElementById('asciiBackgroundPattern');
            if (!animate || !container || !chatShell) {
                document.body.classList.remove('chat-scrolled-down');
                resetChatScrollPrime();
                if (typeof updateChatScrollTopVisibility === 'function') updateChatScrollTopVisibility();
                return;
            }

            let metrics;
            let targetRadius;
            if (savedChatExpandSnapshot) {
                metrics = { ...savedChatExpandSnapshot.metrics };
                targetRadius = savedChatExpandSnapshot.radius;
            } else {
                const measuredTarget = measureSmallChatTargetMetrics();
                if (!measuredTarget) {
                    document.body.classList.remove('chat-scrolled-down');
                    resetChatScrollPrime();
                    return;
                }
                metrics = measuredTarget.metrics;
                targetRadius = measuredTarget.radius;
            }

            const expandMs = CHAT_EXPAND_FAST_MS;
            const expandEase = CHAT_EXPAND_FAST_EASE;
            const expandTransition = `transform ${expandMs}ms ${expandEase}, border-radius ${expandMs}ms ${expandEase}`;

            isChatCollapsing = true;
            lastExpandAnimationFast = true;
            primeChatExpandAnimationHints(container, asciiBg);
            setSyncedChatExpandLayers(container, asciiBg, metrics, true, '0px');
            setSyncedChatExpandTransition(container, asciiBg, 'none');

            document.body.classList.add('chat-collapse-flip');
            void container.offsetHeight;

            let collapseFinished = false;
            let bgRevealStarted = false;
            const startBgReveal = () => {
                if (bgRevealStarted || collapseFinished) return;
                bgRevealStarted = true;
                document.body.classList.add('chat-small-bg-reveal');
            };

            setTimeout(startBgReveal, Math.max(120, expandMs - 240));

            const finishCollapse = () => {
                if (collapseFinished) return;
                collapseFinished = true;
                isChatCollapsing = false;

                startBgReveal();
                setSyncedChatExpandTransition(container, asciiBg, 'none');
                document.body.classList.remove('chat-scrolled-down', 'chat-collapse-flip', 'chat-expand-fast', 'chat-collapse-settling');
                clearChatExpandLayerStyles(container);
                clearChatExpandLayerStyles(asciiBg);
                clearChatExpandAnimationHints(container, asciiBg);

                requestAnimationFrame(() => {
                    applyCenteredSmallChatLayout(container);
                    resetSmallViewEyePosition();
                    void container.offsetHeight;

                    if (typeof window.deusResumeSmallViewBackgrounds === 'function') {
                        window.deusResumeSmallViewBackgrounds();
                    } else if (typeof window.deusResumeCompactAsciiBackground === 'function') {
                        window.deusResumeCompactAsciiBackground();
                    }
                    resetChatScrollPrime();
                    if (typeof updateChatScrollTopVisibility === 'function') updateChatScrollTopVisibility();
                });

                setTimeout(() => {
                    document.body.classList.remove('chat-small-bg-reveal');
                    releaseSmallChatLayoutLock(container);
                    enforceSmallViewCentering(container);
                }, CHAT_SMALL_BG_REVEAL_MS);
            };

            const startCollapseTransition = () => {
                setSyncedChatExpandTransition(container, asciiBg, expandTransition);
                setSyncedChatExpandLayers(container, asciiBg, metrics, false, targetRadius);
            };

            scheduleChatExpandFrame(startCollapseTransition);

            container.addEventListener('transitionend', function onCollapseEnd(e) {
                if (e.target !== container || e.propertyName !== 'transform') return;
                container.removeEventListener('transitionend', onCollapseEnd);
                finishCollapse();
            });

            setTimeout(finishCollapse, expandMs + 80);
        }

        window.deusExpandChatToFullscreen = expandChatToFullscreen;
        window.deusCollapseChatFromFullscreen = collapseChatFromFullscreen;


        const startChatTransition = () => {
            if (isIntroMode && !isTransitioningToChat) {
                isTransitioningToChat = true;
                
                // Clear ascii immediately
                clearInterval(asciiInterval);
                asciiContainer.classList.add('hidden');
                isThrownEye = false;
                
                // Temporarily hide controls while eye moves to location
                mainContainer.classList.add('hide-controls-temp');
                
                // Trigger eye transition
                toggleIntroMode(false);
                
                // Wait for eye to reach location and inflate, then animate chat input in
                setTimeout(() => {
                    mainContainer.classList.remove('hide-controls-temp');
                    isTransitioningToChat = false;
                    enforceSmallViewCentering(mainContainer);
                }, 600); // Wait 600ms matching the eye transition duration
            }
        };

        asciiContainer.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            startChatTransition();
        });

        let maxGlobalLineLen = 1;
        let maxGlobalLines = 1;
        asciiVariants.forEach(v => {
            const lines = v.split('\n');
            maxGlobalLines = Math.max(maxGlobalLines, lines.length);
            maxGlobalLineLen = Math.max(maxGlobalLineLen, ...lines.map(l => l.length));
        });

        const changeAscii = () => {
            const variant = asciiVariants[Math.floor(Math.random() * asciiVariants.length)].trim();
            asciiContainer.innerText = variant;
            
            const targetWidth = Math.min(window.innerWidth * 0.7, 500);
            const targetHeight = 180;
            
            // calculate font size considering letter-spacing of 2px
            const fontSizeW = (targetWidth - maxGlobalLineLen * 2) / (maxGlobalLineLen * 0.6);
            const fontSizeH = targetHeight / (maxGlobalLines * 1.2);
            
            const newFontSize = Math.min(fontSizeW, fontSizeH);
            asciiContainer.style.fontSize = Math.max(5, Math.min(newFontSize, 32)) + 'px';
        };

        const moveEye = () => {
            if (!isIntroMode) return;
            const { minX, maxX, minY, maxY } = getClampedBounds();
            targetEyeX = minX + Math.random() * (maxX - minX);
            targetEyeY = minY + Math.random() * (maxY - minY);
        };

        const toggleIntroMode = (enable) => {
            isIntroMode = enable;
            const avatarWrapper = document.querySelector('.ai-profile-avatar-wrapper');
            if (enable) {
                targetEyeX = window.innerWidth / 2;
                targetEyeY = window.innerHeight / 2;
                currentEyeX = targetEyeX;
                currentEyeY = targetEyeY;
                particleOffsetX = 0;
                particleOffsetY = 0;
                changeAscii();
                asciiInterval = setInterval(changeAscii, 2500);
                setTimeout(moveEye, 100);
                wanderInterval = setInterval(moveEye, 3000);
                asciiContainer.classList.remove('hidden');
                mainContainer.classList.add('intro-mode');
                eyeCanvasEl.classList.add('eye-wandering');
                eyeCanvasEl.classList.remove('chat-floating');
                document.body.classList.remove('chat-scrolled-down');
                document.body.classList.add('intro-mode-active');
                resetChatScrollPrime();
                setMode(userSelectedMode, userSelectedBtn);
                
                // Return eyeCanvasEl back to body
                if (eyeCanvasEl.parentElement !== document.body) {
                    document.body.appendChild(eyeCanvasEl);
                }
            } else {
                clearInterval(asciiInterval);
                asciiContainer.classList.add('hidden');
                mainContainer.classList.remove('intro-mode');
                document.body.classList.remove('intro-mode-active');
                resetSmallViewEyePosition();
                blink_state = "closing"; setMode(userSelectedMode, userSelectedBtn);
                
                if (document.body.classList.contains('chat-scrolled-down')) {
                    clearInterval(wanderInterval);
                    // Let the CSS handle the smooth upward transition.
                    // We don't remove eye-wandering so its position stays fixed in body.
                }
            }
            if (typeof updateStickyNotesVisibility === 'function') updateStickyNotesVisibility();
        };

        toggleIntroMode(true);
        
        userSelectedBtn = document.getElementById(userSelectedMode + "Btn") || document.getElementById("disconnectedBtn");

        const NOTE_THEMES = {
            yellow: {
                bg: 'rgba(234, 179, 8, 0.15)',
                border: 'rgba(234, 179, 8, 0.45)',
                glow: 'rgba(234, 179, 8, 0.25)'
            },
            green: {
                bg: 'rgba(34, 197, 94, 0.15)',
                border: 'rgba(34, 197, 94, 0.45)',
                glow: 'rgba(34, 197, 94, 0.25)'
            },
            blue: {
                bg: 'rgba(59, 130, 246, 0.15)',
                border: 'rgba(59, 130, 246, 0.45)',
                glow: 'rgba(59, 130, 246, 0.25)'
            },
            pink: {
                bg: 'rgba(236, 72, 153, 0.15)',
                border: 'rgba(236, 72, 153, 0.45)',
                glow: 'rgba(236, 72, 153, 0.25)'
            },
            purple: {
                bg: 'rgba(168, 85, 247, 0.15)',
                border: 'rgba(168, 85, 247, 0.45)',
                glow: 'rgba(168, 85, 247, 0.25)'
            }
        };

        const archiveNote = (id) => {
            const note = stickyNotes.find(n => n.id === id);
            if (note) {
                note.isArchived = true;
                note.isConfiguring = false;
                saveStickyNotesToStorage();
                renderStickyNotes();
                updateArchiveCount();
                renderArchiveList();
                showAlert("NOTE ARCHIVED");
            }
        };

        const DELETED_CHATS_KEY = 'deus_deleted_chats';
        const DISMISSED_EXAMPLES_KEY = 'deus_dismissed_examples';

        const getDeletedChats = () => {
            try { return JSON.parse(deusStorage.getItem(DELETED_CHATS_KEY) || '[]'); }
            catch (_) { return []; }
        };

        const getDismissedExamples = () => {
            try { return JSON.parse(deusStorage.getItem(DISMISSED_EXAMPLES_KEY) || '[]'); }
            catch (_) { return []; }
        };

        const isChatDeleted = (chatId, title) => {
            const id = chatId != null ? String(chatId) : '';
            const name = String(title || '').trim();
            return getDeletedChats().some((entry) => {
                if (id && entry.id === id) return true;
                if (name && entry.title === name) return true;
                return false;
            });
        };

        const markChatDeleted = (note) => {
            if (!note) return;
            const id = String(note.id || '');
            const title = String(note.name || note.text || '').trim();
            const list = getDeletedChats();
            if (!list.some((entry) => (id && entry.id === id) || (title && entry.title === title))) {
                list.push({ id, title, at: Date.now() });
                deusStorage.setItem(DELETED_CHATS_KEY, JSON.stringify(list.slice(-200)));
            }
            if (note.isExample || id === 'example-bitcoin-price') {
                const dismissed = getDismissedExamples();
                if (!dismissed.includes('example-bitcoin-price')) {
                    dismissed.push('example-bitcoin-price');
                    deusStorage.setItem(DISMISSED_EXAMPLES_KEY, JSON.stringify(dismissed));
                }
            }
        };

        const dedupeStickyNotes = () => {
            const titleWinner = new Map();
            for (const note of stickyNotes) {
                const titleKey = String(note.name || note.text || '').trim().toLowerCase();
                if (!titleKey) continue;
                const prev = titleWinner.get(titleKey);
                if (!prev || (note.messages?.length || 0) > (prev.messages?.length || 0)) {
                    titleWinner.set(titleKey, note);
                }
            }

            const byId = new Set();
            stickyNotes = stickyNotes.filter((note) => {
                const id = String(note.id || '');
                if (id) {
                    if (byId.has(id)) return false;
                    byId.add(id);
                }
                const titleKey = String(note.name || note.text || '').trim().toLowerCase();
                if (titleKey && titleWinner.get(titleKey) !== note) return false;
                return true;
            });
        };

        const resetActiveChatWithoutNewNote = () => {
            chatHistoryContainer.innerHTML = '';
            chatHistoryContainer.classList.add('empty');
            deusStorage.removeItem('deus_active_chat');
            chatResponse.innerHTML = '';
            chatResponse.classList.add('empty');
            currentFullText = '';
            currentQuestion = '';
            currentChatMessages = [];
            currentCursorAgentId = null;
            activeNoteID = null;
            attachedFiles = [];
            if (typeof updateAttachmentPreview === 'function') updateAttachmentPreview();
            if (window.speechSynthesis?.speaking) { isSpeechCanceled = true; window.speechSynthesis.cancel(); }
            renderRecentConversations();
        };

        const removeStickyNote = async (note) => {
            if (!note) return false;
            markChatDeleted(note);

            const wasActive = typeof activeNoteID !== 'undefined' && String(activeNoteID) === String(note.id);
            stickyNotes = stickyNotes.filter((n) => String(n.id) !== String(note.id));
            if (wasActive) resetActiveChatWithoutNewNote();

            if (typeof deleteChatData === 'function') await deleteChatData(note);

            saveStickyNotesToStorage();
            renderStickyNotes();
            updateArchiveCount();
            renderArchiveList();
            renderRecentConversations();
            return true;
        };

        const saveStickyNotesToStorage = () => {
            dedupeStickyNotes();
            deusStorage.setItem('deus_sticky_notes', JSON.stringify(stickyNotes));
            renderRecentConversations();
            if (window.syncChatsToProIde) window.syncChatsToProIde();
        };

        function renderRecentConversations() {
            const container = document.getElementById('recentConversationsOutside');
            if (container) {
                container.innerHTML = '';
                container.style.display = 'none';
            }

            if (currentChatMessages.length === 0) {
                chatHistoryContainer.innerHTML = '';
                chatHistoryContainer.classList.add('empty');
            }
        }

        
        const previewModal = document.getElementById('previewModal');
        const closePreviewBtn = document.getElementById('closePreviewBtn');
        const previewIframe = document.getElementById('previewIframe');

        closePreviewBtn.addEventListener('click', () => {
            previewModal.style.opacity = '0';
            setTimeout(() => {
                previewModal.style.display = 'none';
                previewIframe.srcdoc = ''; // clear memory
            }, 300);
        });

        const openPreviewSandbox = (code, lang) => {
            previewModal.style.display = 'flex';
            // force reflow
            void previewModal.offsetWidth;
            previewModal.style.opacity = '1';

            let srcdoc = code;
            const l = lang.toLowerCase();

            if (l === 'html') {
                srcdoc = code;
            } else if (l === 'javascript' || l === 'js') {
                srcdoc = `<!DOCTYPE html>
<html>
<head>
<title>JS Environment</title>
<style>
body { font-family: system-ui, sans-serif; background: #0f111a; color: #fff; margin: 0; padding: 12px; display: flex; flex-direction: column; height: 100vh; box-sizing: border-box; }
.header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
h2 { margin: 0; font-size: 14px; font-weight: 500; color: #94a3b8; }
button { background: #3b82f6; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 600; }
button:hover { background: #2563eb; }
#console { flex: 1; background: #050505; border: 1px solid #1e293b; border-radius: 6px; padding: 10px; overflow-y: auto; font-family: monospace; font-size: 13px; line-height: 1.5; white-space: pre-wrap; }
.log { color: #e2e8f0; }
.error { color: #ef4444; }
.warn { color: #f59e0b; }
.sys { color: #3b82f6; font-style: italic; }
</style>
</head>
<body>
<div class="header">
  <h2>JavaScript Environment</h2>
  <button onclick="runCode()">Run Code</button>
</div>
<div id="console"><div class="sys">Ready. Click "Run Code" to execute.</div></div>
<div id="userCode" style="display:none;">${code.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>

const consoleDiv = document.getElementById('console');
const printToConsole = (type, args) => {
  const msg = Array.from(args).map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ');
  const line = document.createElement('div');
  line.className = type;
  line.textContent = msg;
  consoleDiv.appendChild(line);
  consoleDiv.scrollTop = consoleDiv.scrollHeight;
};
const originalConsole = { log: console.log, error: console.error, warn: console.warn };
console.log = function() { printToConsole('log', arguments); originalConsole.log.apply(console, arguments); };
console.error = function() { printToConsole('error', arguments); originalConsole.error.apply(console, arguments); };
console.warn = function() { printToConsole('warn', arguments); originalConsole.warn.apply(console, arguments); };

function runCode() {
  consoleDiv.innerHTML = '<div class="sys">Executing...</div>';
  try {
    const codeText = document.getElementById('userCode').textContent;
    const fn = new Function(codeText);
    fn();
  } catch(e) {
    console.error(e.toString());
  }
}
<\/script>
</body>
</html>`;
            } else if (l === 'css') {
                srcdoc = `<!DOCTYPE html><html><head><title>CSS Preview</title><style>${code}</style></head><body><div class="preview-content"><h1>CSS Preview</h1><p>This is a sample text to preview your CSS styles.</p><button>Sample Button</button></div></body></html>`;
            } else if (l === 'svg') {
                srcdoc = `<!DOCTYPE html><html><head><title>SVG Preview</title><style>body { display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: transparent; }</style></head><body>${code}</body></html>`;
            } else if (l === 'markdown' || l === 'md') {
                // Use marked.js for proper markdown rendering
                let htmlContent = '';
                if (window.marked) {
                    htmlContent = marked.parse(code);
                } else {
                    htmlContent = code.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
                }
                srcdoc = `<!DOCTYPE html><html><head><title>Markdown Preview</title><style>body { font-family: system-ui, sans-serif; padding: 40px; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; } img { max-width: 100%; height: auto; } pre { background: #f4f4f4; padding: 10px; border-radius: 6px; overflow-x: auto; } code { background: #f4f4f4; padding: 2px 4px; border-radius: 4px; font-family: monospace; } blockquote { border-left: 4px solid #ccc; margin: 0; padding-left: 16px; color: #666; } table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #ddd; padding: 8px; }</style></head><body>${htmlContent}</body></html>`;
            } else {
                // Other text
                srcdoc = `<!DOCTYPE html><html><head><title>Text Preview</title><style>body { font-family: system-ui, sans-serif; padding: 20px; white-space: pre-wrap; color: #333; }</style></head><body>${code.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</body></html>`;
            }

            previewIframe.srcdoc = srcdoc;
        };

        const EXAMPLE_CHAT_ID = 'example-bitcoin-price';

        const seedExampleChatIfNeeded = async () => {
            if (getDismissedExamples().includes(EXAMPLE_CHAT_ID)) return;
            if (isChatDeleted(EXAMPLE_CHAT_ID, 'מה שער הביטקוין?')) return;
            if (stickyNotes.some(n => n.id === EXAMPLE_CHAT_ID)) return;
            try {
                const res = await fetch('examples/bitcoin-price-chat.json', { cache: 'no-store' });
                if (!res.ok) return;
                const example = await res.json();
                if (!Array.isArray(example.messages) || example.messages.length === 0) return;

                const noteMeta = example.stickyNote || {};
                stickyNotes.unshift({
                    id: EXAMPLE_CHAT_ID,
                    name: example.title || 'מה שער הביטקוין?',
                    text: example.title || 'מה שער הביטקוין?',
                    messages: example.messages,
                    color: noteMeta.color || 'blue',
                    isCollapsed: noteMeta.isCollapsed === true,
                    isMinimized: noteMeta.isMinimized !== false,
                    isConfiguring: false,
                    isArchived: false,
                    isExample: true,
                    x: noteMeta.x ?? 48,
                    y: noteMeta.y ?? 140,
                    timestamp: example.messages[0]?.time || '01:45 AM',
                });

                if (Array.isArray(example.recommendedPlugins) && example.recommendedPlugins.includes('finance')) {
                    const savedPlugins = deusStorage.getItem('deus_plugins');
                    if (!savedPlugins) {
                        enabledPlugins = ['finance'];
                        deusStorage.setItem('deus_plugins', JSON.stringify(enabledPlugins));
                        if (pluginFinanceToggle) pluginFinanceToggle.checked = true;
                        if (typeof renderCapabilityTags === 'function') renderCapabilityTags();
                    }
                }

                deusStorage.setItem('deus_sticky_notes', JSON.stringify(stickyNotes));
            } catch (err) {
                console.warn('Failed to seed example chat:', err);
            }
        };

        const loadStickyNotesFromStorage = async () => {
            try {
                const stored = deusStorage.getItem('deus_sticky_notes');
                stickyNotes = stored ? JSON.parse(stored) : [];
                stickyNotes = stickyNotes.filter((note) => !isChatDeleted(note.id, note.name || note.text));
                dedupeStickyNotes();
                await seedExampleChatIfNeeded();
                updateArchiveCount();
                if (window.syncChatsToProIde) window.syncChatsToProIde();
            } catch (err) {
                console.error("Failed to load sticky notes:", err);
                stickyNotes = [];
            }
        };

        const makeDraggable = (el, onDragEnd) => {
            let isDragging = false;
            let startX, startY;
            let initX, initY;
            
            el.addEventListener('pointerdown', (e) => {
                if (e.target.closest('button') || e.target.closest('input') || e.target.closest('.color-dot') || e.target.closest('.sticky-note-btn')) return;
                
                isDragging = true;
                el.setPointerCapture(e.pointerId);
                
                startX = e.clientX;
                startY = e.clientY;
                
                const rect = el.getBoundingClientRect();
                initX = rect.left;
                initY = rect.top;
                
                el.style.transition = 'none';
                el.dataset.dragged = 'false';
                e.stopPropagation();
            });
            
            el.addEventListener('pointermove', (e) => {
                if (!isDragging) return;
                
                const dx = e.clientX - startX;
                const dy = e.clientY - startY;
                
                let newX = initX + dx;
                let newY = initY + dy;
                
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                    el.dataset.dragged = 'true';
                }
                
                newX = Math.max(10, Math.min(window.innerWidth - el.offsetWidth - 10, newX));
                newY = Math.max(10, Math.min(window.innerHeight - el.offsetHeight - 10, newY));
                
                el.style.left = `${newX}px`;
                el.style.top = `${newY}px`;

                // Hover highlight on Archive Box
                const archiveBox = document.getElementById('archiveBox');
                if (archiveBox) {
                    const archiveRect = archiveBox.getBoundingClientRect();
                    const isOver = (
                        e.clientX >= archiveRect.left &&
                        e.clientX <= archiveRect.right &&
                        e.clientY >= archiveRect.top &&
                        e.clientY <= archiveRect.bottom
                    );
                    if (isOver) {
                        archiveBox.classList.add('drag-over');
                    } else {
                        archiveBox.classList.remove('drag-over');
                    }
                }
                
                e.stopPropagation();
            });
            
            el.addEventListener('pointerup', (e) => {
                if (!isDragging) return;
                isDragging = false;
                el.releasePointerCapture(e.pointerId);
                
                el.style.transition = 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s';
                
                let droppedInArchive = false;
                const archiveBox = document.getElementById('archiveBox');
                if (archiveBox) {
                    archiveBox.classList.remove('drag-over');
                    const archiveRect = archiveBox.getBoundingClientRect();
                    const isOver = (
                        e.clientX >= archiveRect.left &&
                        e.clientX <= archiveRect.right &&
                        e.clientY >= archiveRect.top &&
                        e.clientY <= archiveRect.bottom
                    );
                    if (isOver) {
                        droppedInArchive = true;
                        const id = el.id.replace('note-', '');
                        archiveNote(id);
                    }
                }

                if (!droppedInArchive) {
                    const pctX = (parseFloat(el.style.left) / window.innerWidth) * 100;
                    const pctY = (parseFloat(el.style.top) / window.innerHeight) * 100;
                    
                    if (onDragEnd) onDragEnd(pctX, pctY);
                }
                
                e.stopPropagation();
            });
        };

        const setStickyLayout = (mode) => {
            stickyLayout = mode;
            deusStorage.setItem('deus_sticky_layout', mode);
            renderStickyNotes();
        };

        // Compute where a dragged note should be inserted based on the pointer Y position.
        const getNoteDragAfter = (container, y) => {
            const items = [...container.querySelectorAll('.sticky-note:not(.dragging)')];
            return items.reduce((closest, child) => {
                const box = child.getBoundingClientRect();
                const offset = y - box.top - box.height / 2;
                if (offset < 0 && offset > closest.offset) {
                    return { offset, element: child };
                }
                return closest;
            }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
        };

        // Persist the current DOM order of docked notes back into the stickyNotes array.
        const persistNoteOrderFromDom = (container) => {
            const orderedIds = [...container.querySelectorAll('.sticky-note')].map(el => el.id.replace('note-', ''));
            stickyNotes.sort((a, b) => {
                const ia = orderedIds.indexOf(String(a.id));
                const ib = orderedIds.indexOf(String(b.id));
                if (ia === -1 || ib === -1) return 0;
                return ia - ib;
            });
            saveStickyNotesToStorage();
        };

        window.deusNoteStatsCache = window.deusNoteStatsCache || { chatsById: {}, tasksByChat: {}, at: 0 };
        const stickyNoteStatsExpanded = new Set();

        const estimateMessageTokens = (text) => Math.max(1, Math.ceil(String(text || '').length / 4));

        const getNoteTotalTokens = (note) => {
            if (Number(note?.totalTokens) > 0) return Number(note.totalTokens);
            return (note?.messages || []).reduce((sum, msg) => {
                if (Number(msg.totalTokens) > 0) return sum + Number(msg.totalTokens);
                return sum + estimateMessageTokens(msg.text);
            }, 0);
        };

        const getNoteCreatedAtLabel = (note) => {
            const chatMeta = window.deusNoteStatsCache?.chatsById?.[String(note.id)];
            const raw = note.createdAt || chatMeta?.createdAt;
            if (raw) {
                const d = new Date(raw);
                if (!Number.isNaN(d.getTime())) {
                    return d.toLocaleString([], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                }
            }
            const idDate = new Date(parseInt(note.id, 10));
            if (!Number.isNaN(idDate.getTime())) {
                return idDate.toLocaleString([], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            }
            return note.timestamp || '';
        };

        const getNoteUnreadCount = (note) => {
            const msgs = note?.messages || [];
            const lastRead = Number.isFinite(note?.lastReadCount) ? note.lastReadCount : 0;
            if (lastRead >= msgs.length) return 0;
            return msgs.slice(lastRead).filter((m) => m.role === 'ai').length;
        };

        const getNoteRunningTaskCount = (note) => {
            const id = String(note?.id || '');
            const cached = window.deusNoteStatsCache?.tasksByChat?.[id];
            if (Array.isArray(cached)) return cached.length;
            if (!window.deusProcessMap) return 0;
            return Array.from(window.deusProcessMap.values()).filter((p) =>
                p.status === 'running' && String(p.chatId || '') === id
            ).length;
        };

        const getNoteFileCount = (note) => {
            const chatMeta = window.deusNoteStatsCache?.chatsById?.[String(note.id)];
            if (chatMeta && Number.isFinite(chatMeta.fileCount)) return chatMeta.fileCount;
            return null;
        };

        const isNoteAiActive = (note) => {
            const id = String(note?.id || '');
            if (isLoadingChat && String(activeNoteID) === id) return true;
            return getNoteRunningTaskCount(note) > 0;
        };

        const markNoteAsRead = (note) => {
            if (!note) return;
            note.lastReadCount = (note.messages || []).length;
            note.lastReadAt = Date.now();
        };

        const refreshStickyNoteStats = async () => {
            try {
                const [chatsRes, tasksRes] = await Promise.all([
                    fetch(`${window.location.origin}/api/chats`, { cache: 'no-store' }),
                    fetch(`${window.location.origin}/api/tasks`, { cache: 'no-store' })
                ]);
                const chatsData = chatsRes.ok ? await chatsRes.json() : { chats: [] };
                const tasks = tasksRes.ok ? await tasksRes.json() : [];
                const chatsById = {};
                (chatsData.chats || []).forEach((chat) => { chatsById[String(chat.id)] = chat; });
                const tasksByChat = {};
                (Array.isArray(tasks) ? tasks : []).forEach((task) => {
                    if (task.status !== 'running') return;
                    const cid = String(task.chatId || '');
                    if (!cid) return;
                    if (!tasksByChat[cid]) tasksByChat[cid] = [];
                    tasksByChat[cid].push(task);
                });
                window.deusNoteStatsCache = { chatsById, tasksByChat, at: Date.now() };
                if (deusHistoryOpen && typeof renderStickyNotes === 'function') renderStickyNotes();
            } catch (_) { /* ignore */ }
        };

        const scheduleStickyNoteStatsRefresh = () => {
            if (stickyNoteStatsTimer) clearInterval(stickyNoteStatsTimer);
            if (!deusHistoryOpen) return;
            refreshStickyNoteStats();
            stickyNoteStatsTimer = setInterval(refreshStickyNoteStats, 4000);
        };

        const openFolderForNote = async (note, e) => {
            e?.stopPropagation?.();
            const chatId = String(note?.id || '');
            if (!chatId) return;
            try {
                const wsRes = await fetch(`${window.location.origin}/api/workspace?chatId=${encodeURIComponent(chatId)}`, {
                    headers: { 'x-chat-id': chatId }
                });
                const wsData = await wsRes.json();
                if (!wsRes.ok || !wsData.workspaceRoot) throw new Error(wsData.error || 'No workspace');
                const openRes = await fetch(`${window.location.origin}/api/open-folder`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ path: wsData.workspaceRoot })
                });
                if (!openRes.ok) throw new Error('Open failed');
                showAlert('FOLDER OPENED');
            } catch (err) {
                console.warn('openFolderForNote', err);
                showAlert('COULD NOT OPEN FOLDER');
            }
        };

        function createStickyNoteInfoBtn(note) {
            const noteId = String(note.id || '');
            const isExpanded = stickyNoteStatsExpanded.has(noteId);
            const infoBtn = document.createElement('button');
            infoBtn.type = 'button';
            infoBtn.className = 'sticky-note-btn sticky-note-info-btn' + (isExpanded ? ' open' : '');
            infoBtn.title = isExpanded ? 'Hide chat details' : 'Show chat details';
            infoBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
            infoBtn.setAttribute('aria-label', isExpanded ? 'Hide chat details' : 'Show chat details');
            infoBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
            infoBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (stickyNoteStatsExpanded.has(noteId)) stickyNoteStatsExpanded.delete(noteId);
                else stickyNoteStatsExpanded.add(noteId);
                renderStickyNotes();
            });
            return infoBtn;
        }

        function buildStickyNoteStats(note) {
            const running = getNoteRunningTaskCount(note);
            const tokens = getNoteTotalTokens(note);
            const files = getNoteFileCount(note);
            const msgCount = (note.messages || []).length;
            const unread = getNoteUnreadCount(note);
            const noteId = String(note.id || '');
            const isExpanded = stickyNoteStatsExpanded.has(noteId);

            const stats = document.createElement('div');
            stats.className = 'sticky-note-stats';

            const line = document.createElement('div');
            line.className = 'sticky-note-stat-line';

            const chips = document.createElement('div');
            chips.className = 'sticky-note-stat-chips';

            const addChip = (icon, value, title, extraClass = '') => {
                const el = document.createElement('span');
                el.className = 'sticky-note-stat' + (extraClass ? ` ${extraClass}` : '');
                el.title = title;
                const iconEl = document.createElement('span');
                iconEl.className = 'sticky-note-stat-icon';
                iconEl.textContent = icon;
                const valEl = document.createElement('span');
                valEl.className = 'sticky-note-stat-val';
                valEl.textContent = value;
                el.appendChild(iconEl);
                el.appendChild(valEl);
                chips.appendChild(el);
            };

            addChip('⚡', String(running), `${running} running task${running === 1 ? '' : 's'}`, running > 0 ? 'is-live' : '');
            addChip('🪙', formatTokenCount(tokens), `${formatTokenCount(tokens)} tokens total`);
            addChip('📁', files != null ? String(files) : '—', files != null ? `${files} project file${files === 1 ? '' : 's'}` : 'File count unavailable');

            line.appendChild(chips);
            stats.appendChild(line);

            if (isExpanded) {
                const advanced = document.createElement('div');
                advanced.className = 'sticky-note-stats-advanced open';

                const addAdvancedRow = (label, value, extraClass = '') => {
                    const row = document.createElement('div');
                    row.className = 'sticky-note-advanced-row' + (extraClass ? ` ${extraClass}` : '');
                    const labelEl = document.createElement('span');
                    labelEl.className = 'sticky-note-advanced-label';
                    labelEl.textContent = label;
                    const valueEl = document.createElement('span');
                    valueEl.className = 'sticky-note-advanced-value';
                    valueEl.textContent = value;
                    valueEl.title = value;
                    row.appendChild(labelEl);
                    row.appendChild(valueEl);
                    advanced.appendChild(row);
                };

                addAdvancedRow('Created', getNoteCreatedAtLabel(note) || '—');
                addAdvancedRow('Messages', `${msgCount} in conversation`);
                addAdvancedRow('Tokens', `${formatTokenCount(tokens)} total`);
                addAdvancedRow('Files', files != null ? `${files} in workspace` : 'Unavailable');
                addAdvancedRow('Tasks', running > 0 ? `${running} running now` : 'None running');
                if (unread > 0) {
                    addAdvancedRow('Unread', `${unread} AI response${unread === 1 ? '' : 's'}`, 'is-unread');
                }

                const preview = getNotePreviewText(note);
                if (preview && preview !== 'Empty conversation...') {
                    addAdvancedRow('First message', preview.length > 140 ? `${preview.slice(0, 140)}…` : preview, 'is-preview');
                }

                const taskList = window.deusNoteStatsCache?.tasksByChat?.[noteId];
                if (Array.isArray(taskList) && taskList.length) {
                    taskList.forEach((task) => {
                        addAdvancedRow('Running', task.title || task.type || task.id || 'Agent task', 'is-task');
                    });
                }

                stats.appendChild(advanced);
            }

            return stats;
        }

        function getNotePreviewText(note) {
            const raw = note.messages && note.messages.length > 0
                ? note.messages[0].text
                : 'Empty conversation...';
            return String(raw).replace(/\s+/g, ' ').trim();
        }

        function renderStickyNotes() {
            const container = document.getElementById('stickyNotesContainer');
            if (!container) return;

            if ((!stickyNotes || stickyNotes.length === 0) && typeof syncChatsToProIde === 'function' && !window.__deusSyncingNotes) {
                window.__deusSyncingNotes = true;
                syncChatsToProIde().finally(() => { window.__deusSyncingNotes = false; });
            }

            container.innerHTML = '';

            const docked = stickyLayout === 'docked';
            container.classList.toggle('docked', docked);

            // The container has inline layout styles; clear them when docked so the
            // .docked CSS rules apply, and restore the full-screen overlay when free.
            if (docked) {
                container.style.left = '';
                container.style.top = '';
                container.style.width = '';
                container.style.height = '';
                container.style.pointerEvents = '';
            } else {
                container.style.left = '0';
                container.style.top = '0';
                container.style.width = '100%';
                container.style.height = '100%';
                container.style.pointerEvents = 'none';
            }

            // Floating "dock" button shown only in free mode so the user can re-dock.
            let floatBtn = document.getElementById('stickyLayoutFloatBtn');
            if (!floatBtn) {
                floatBtn = document.createElement('button');
                floatBtn.id = 'stickyLayoutFloatBtn';
                floatBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>';
                floatBtn.title = 'Dock chat history to the side';
                floatBtn.addEventListener('click', () => setStickyLayout('docked'));
                document.body.appendChild(floatBtn);
            }
            const hasActiveNotes = stickyNotes.some(n => !n.isArchived);
            const isMainView = !document.body.classList.contains('chat-scrolled-down');
            floatBtn.style.display = (!docked && hasActiveNotes && isMainView && deusHistoryOpen) ? 'inline-flex' : 'none';

            if (docked) {
                const panelHeader = document.createElement('div');
                panelHeader.className = 'sticky-panel-header';
                const panelTitle = document.createElement('span');
                panelTitle.className = 'sticky-panel-title';
                panelTitle.innerText = 'History';
                
                panelHeader.appendChild(panelTitle);
                container.appendChild(panelHeader);

                // Reorder-by-drag handlers on the panel itself.
                container.ondragover = (e) => {
                    if (!draggedNoteId) return;
                    e.preventDefault();
                    const dragging = container.querySelector('.sticky-note.dragging');
                    if (!dragging) return;
                    const after = getNoteDragAfter(container, e.clientY);
                    if (after == null) {
                        container.appendChild(dragging);
                    } else {
                        container.insertBefore(dragging, after);
                    }
                };
                container.ondrop = (e) => {
                    if (!draggedNoteId) return;
                    e.preventDefault();
                    persistNoteOrderFromDom(container);
                };
            } else {
                container.ondragover = null;
                container.ondrop = null;
            }

            const visibleNotes = stickyNotes.filter(note => !note.isArchived);
            const notesToRender = docked
                ? [...visibleNotes].sort((a, b) => {
                    const pinA = a.isPinned ? 1 : 0;
                    const pinB = b.isPinned ? 1 : 0;
                    if (pinA !== pinB) return pinB - pinA;
                    return b.id.localeCompare(a.id);
                })
                : visibleNotes;

            notesToRender.forEach(note => {
                const noteEl = document.createElement('div');
                noteEl.className = 'sticky-note';
                if (note.isMinimized && !docked) noteEl.classList.add('minimized');
                if (note.isPinned) noteEl.classList.add('pinned');
                if (docked && typeof activeNoteID !== 'undefined' && String(activeNoteID) === String(note.id)) {
                    noteEl.classList.add('active-chat-highlight');
                }
                
                noteEl.id = `note-${note.id}`;
                if (docked) {
                    noteEl.setAttribute('draggable', 'true');
                    noteEl.addEventListener('dragstart', (e) => {
                        // Don't start a reorder drag from interactive controls.
                        if (e.target.closest('button, input, textarea, .color-dot, .sticky-note-btn, .sticky-note-info-btn')) {
                            e.preventDefault();
                            return;
                        }
                        draggedNoteId = String(note.id);
                        noteEl.classList.add('dragging');
                        try { e.dataTransfer.effectAllowed = 'move'; } catch (_) {}
                    });
                    noteEl.addEventListener('dragend', () => {
                        noteEl.classList.remove('dragging');
                        draggedNoteId = null;
                    });
                } else {
                    noteEl.style.left = `${note.x || (Math.random() * 50 + 15)}%`;
                    noteEl.style.top = `${note.y || (Math.random() * 50 + 15)}%`;
                }
                
                const themeName = (note.color && NOTE_THEMES[note.color]) ? note.color : 'yellow';
                const theme = NOTE_THEMES[themeName];
                noteEl.style.setProperty('--note-color-bg', theme.bg);
                noteEl.style.setProperty('--note-color-border', theme.border);
                noteEl.style.setProperty('--note-color-glow', theme.glow);
                
                const header = document.createElement('div');
                header.className = 'sticky-note-header';

                const titleRow = document.createElement('div');
                titleRow.className = 'sticky-note-title-row';

                const title = document.createElement('span');
                title.className = 'sticky-note-title';
                title.innerText = note.name || 'Task Note';
                title.title = note.name || 'Task Note';
                titleRow.appendChild(title);

                if (isNoteAiActive(note)) {
                    const aiBubble = document.createElement('span');
                    aiBubble.className = 'sticky-note-ai-bubble';
                    aiBubble.title = 'AI is working on this chat';
                    aiBubble.innerHTML = '<span class="sticky-note-ai-bubble-dot"></span><span class="sticky-note-ai-bubble-dot"></span><span class="sticky-note-ai-bubble-dot"></span>';
                    titleRow.appendChild(aiBubble);
                }

                const unreadCount = getNoteUnreadCount(note);
                if (unreadCount > 0 && !isNoteAiActive(note)) {
                    const unreadBadge = document.createElement('span');
                    unreadBadge.className = 'sticky-note-unread-badge';
                    unreadBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
                    unreadBadge.title = `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}`;
                    titleRow.appendChild(unreadBadge);
                }

                const actions = document.createElement('div');
                actions.className = 'sticky-note-actions';
                
                // Configure Button
                const configBtn = document.createElement('button');
                configBtn.className = 'sticky-note-btn';
                configBtn.innerHTML = '⚙';
                configBtn.title = 'Configure Note';
                if (note.isConfiguring) configBtn.style.color = '#fff';
                configBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    note.isConfiguring = !note.isConfiguring;
                    if (note.isConfiguring) {
                        note.isMinimized = false;
                    }
                    saveStickyNotesToStorage();
                    renderStickyNotes();
                });

                // Minimize Button
                const minimizeBtn = document.createElement('button');
                minimizeBtn.className = 'sticky-note-btn';
                minimizeBtn.innerHTML = note.isMinimized ? '⤢' : '─';
                minimizeBtn.title = note.isMinimized ? 'Restore Note' : 'Minimize Note';
                minimizeBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    note.isMinimized = !note.isMinimized;
                    if (note.isMinimized) {
                        note.isConfiguring = false;
                    }
                    saveStickyNotesToStorage();
                    renderStickyNotes();
                });
                
                // Delete Button
                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'sticky-note-btn';
                deleteBtn.innerHTML = '✕';
                deleteBtn.title = 'Delete Note';
                deleteBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm('Are you sure you want to delete this task note?')) {
                        await removeStickyNote(note);
                        showAlert('NOTE DELETED');
                    }
                });

                const folderBtn = document.createElement('button');
                folderBtn.type = 'button';
                folderBtn.className = 'sticky-note-btn sticky-note-folder-btn';
                folderBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>';
                folderBtn.title = 'Open chat folder in file explorer';
                folderBtn.addEventListener('click', (e) => openFolderForNote(note, e));
                
                actions.appendChild(configBtn);
                if (docked) {
                    actions.appendChild(folderBtn);
                    actions.appendChild(createStickyNoteInfoBtn(note));
                }
                if (!docked) {
                    actions.appendChild(minimizeBtn);
                }
                actions.appendChild(deleteBtn);

                if (docked) {
                    const headerTop = document.createElement('div');
                    headerTop.className = 'sticky-note-header-top';
                    headerTop.appendChild(titleRow);
                    headerTop.appendChild(actions);
                    header.appendChild(headerTop);
                } else {
                    header.appendChild(titleRow);
                    const createdLabel = document.createElement('div');
                    createdLabel.className = 'sticky-note-created';
                    createdLabel.textContent = getNoteCreatedAtLabel(note);
                    header.appendChild(createdLabel);
                    header.appendChild(actions);
                }
                noteEl.appendChild(header);
                
                if (note.isConfiguring) {
                    const configPanel = document.createElement('div');
                    configPanel.className = 'sticky-note-config';
                    configPanel.style.display = 'flex';
                    configPanel.style.flexDirection = 'column';
                    configPanel.style.gap = '8px';
                    configPanel.style.padding = '4px 0';

                    const nameLabel = document.createElement('span');
                    nameLabel.innerText = 'Name:';
                    nameLabel.style.fontSize = '9px';
                    nameLabel.style.opacity = '0.6';
                    nameLabel.style.textAlign = 'left';
                    
                    const nameInput = document.createElement('input');
                    nameInput.type = 'text';
                    nameInput.value = note.name || '';
                    nameInput.style.background = 'rgba(255, 255, 255, 0.08)';
                    nameInput.style.border = '1px solid rgba(255, 255, 255, 0.15)';
                    nameInput.style.borderRadius = '6px';
                    nameInput.style.color = '#fff';
                    nameInput.style.padding = '4px 8px';
                    nameInput.style.fontSize = '11px';
                    nameInput.style.width = '100%';
                    nameInput.style.boxSizing = 'border-box';
                    nameInput.style.outline = 'none';
                    nameInput.addEventListener('click', (e) => e.stopPropagation());
                    nameInput.addEventListener('keydown', (e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                            note.name = nameInput.value.trim() || 'Task Note';
                            note.isConfiguring = false;
                            saveStickyNotesToStorage();
                            renderStickyNotes();
                        }
                    });

                    const colorLabel = document.createElement('span');
                    colorLabel.innerText = 'Color:';
                    colorLabel.style.fontSize = '9px';
                    colorLabel.style.opacity = '0.6';
                    colorLabel.style.marginTop = '2px';
                    colorLabel.style.textAlign = 'left';

                    const colorsContainer = document.createElement('div');
                    colorsContainer.className = 'sticky-note-colors';
                    colorsContainer.style.display = 'flex';
                    colorsContainer.style.gap = '6px';
                    Object.keys(NOTE_THEMES).forEach(colorName => {
                        const dot = document.createElement('div');
                        dot.className = `color-dot ${colorName}`;
                        dot.style.backgroundColor = colorName === 'pink' ? '#ec4899' : colorName;
                        dot.style.width = '12px';
                        dot.style.height = '12px';
                        if (note.color === colorName) dot.classList.add('active');
                        dot.addEventListener('click', (e) => {
                            e.stopPropagation();
                            note.color = colorName;
                            saveStickyNotesToStorage();
                            renderStickyNotes();
                        });
                        colorsContainer.appendChild(dot);
                    });

                    const doneBtn = document.createElement('button');
                    doneBtn.innerText = 'Save';
                    doneBtn.style.alignSelf = 'flex-end';
                    doneBtn.style.background = 'rgba(255, 255, 255, 0.15)';
                    doneBtn.style.border = '1px solid rgba(255, 255, 255, 0.2)';
                    doneBtn.style.color = '#fff';
                    doneBtn.style.padding = '3px 10px';
                    doneBtn.style.borderRadius = '6px';
                    doneBtn.style.fontSize = '10px';
                    doneBtn.style.cursor = 'pointer';
                    doneBtn.style.marginTop = '4px';
                    doneBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        note.name = nameInput.value.trim() || 'Task Note';
                        note.isConfiguring = false;
                        saveStickyNotesToStorage();
                        renderStickyNotes();
                    });

                    configPanel.appendChild(nameLabel);
                    configPanel.appendChild(nameInput);
                    configPanel.appendChild(colorLabel);
                    configPanel.appendChild(colorsContainer);
                    configPanel.appendChild(doneBtn);
                    noteEl.appendChild(configPanel);
                } else if (!note.isMinimized || docked) {
                    const body = document.createElement('div');
                    body.className = 'sticky-note-body';
                    if (docked) {
                        body.appendChild(buildStickyNoteStats(note));
                    } else {
                        body.innerText = getNotePreviewText(note);
                    }
                    body.title = 'Click to open this chat';
                    body.addEventListener('click', () => {
                        openChatFromNote(note);
                    });
                    noteEl.appendChild(body);

                    if (!docked) {
                    const footer = document.createElement('div');
                    footer.className = 'sticky-note-footer';
                    
                    const emptySpace = document.createElement('div');
                    
                    const openBtn = document.createElement('button');
                    openBtn.className = 'open-chat-btn';
                    openBtn.innerText = 'Open';
                    openBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        openChatFromNote(note);
                    });
                    
                    footer.appendChild(emptySpace);
                    footer.appendChild(openBtn);
                    noteEl.appendChild(footer);
                    }
                    if (docked) {
                        noteEl.addEventListener('click', (e) => {
                            if (e.target.closest('button, input, textarea, .color-dot, .sticky-note-btn, .sticky-note-info-btn')) return;
                            openChatFromNote(note);
                        });
                    }
                } else {
                    noteEl.addEventListener('click', (e) => {
                        if (noteEl.dataset.dragged === 'true') return;
                        openChatFromNote(note);
                    });
                }
                
                container.appendChild(noteEl);
                if (!docked) {
                    makeDraggable(noteEl, (pctX, pctY) => {
                        note.x = pctX;
                        note.y = pctY;
                        saveStickyNotesToStorage();
                    });
                }
            });
        };

        const openChatFromNote = (note) => {
            isLoadingChat = true;
            chatHistoryContainer.innerHTML = '';
            chatResponse.innerHTML = '';
            chatResponse.classList.add('empty');
            currentFullText = '';
            currentQuestion = '';
            currentCursorAgentId = note.cursorAgentId || null;
            
            currentChatMessages = JSON.parse(JSON.stringify(note.messages || []));
            currentChatMessages.forEach(msg => {
                if (isIncognito) {
                    isIncognito = false;
                    incognitoBtn.classList.remove('active');
                    document.body.classList.remove('incognito-mode-active');
                    updateIncognitoApiWarning();
                    }
                addMessageToHistory(msg.role, msg.text, msg.time, msg.attachments, { model: msg.model, provider: msg.provider });
            });
            isLoadingChat = false;
            activeNoteID = note.id;
            markNoteAsRead(note);
            saveStickyNotesToStorage();
            
            if (deusHistoryOpen) {
                deusHistoryOpen = false;
                deusStorage.setItem('deus_history_open', '0');
                if (typeof updateStickyNotesVisibility === 'function') {
                    updateStickyNotesVisibility();
                }
            }

            if (typeof renderRecentConversations === 'function') {
                renderRecentConversations();
            }
            if (typeof renderStickyNotes === 'function') {
                renderStickyNotes();
            }

            if (isIntroMode && typeof startChatTransition === 'function') {
                startChatTransition();
            } else {
                toggleIntroMode(false);
            }

            requestAnimationFrame(() => {
                if (chatHistoryContainer) {
                    chatHistoryContainer.scrollTop = chatHistoryContainer.scrollHeight;
                }
            });
        };

        function ensureHistoryToggle() {
            const btn = document.getElementById('historyToggleBtn');
            if (!btn) return null;
            if (!btn.dataset.bound) {
                btn.dataset.bound = '1';
                btn.addEventListener('click', () => {
                    const opening = !deusHistoryOpen;
                    if (opening && pluginsPanel?.classList.contains('open')) {
                        togglePluginsPanel(false);
                    }
                    deusHistoryOpen = opening;
                    deusStorage.setItem('deus_history_open', deusHistoryOpen ? '1' : '0');
                    updateStickyNotesVisibility();
                    scheduleStickyNoteStatsRefresh();
                });
            }
            return btn;
        }

        function updateStickyNotesVisibility() {
            const container = document.getElementById('stickyNotesContainer');
            const archiveBox = document.getElementById('archiveBox');
            const archivePanel = document.getElementById('archivePanel');
            const floatBtn = document.getElementById('stickyLayoutFloatBtn');
            const toggleBtn = ensureHistoryToggle();
            const isMainView = !document.body.classList.contains('chat-scrolled-down');
            
            // Notes and archive appear when history is open
            const showHistory = deusHistoryOpen;
            
            // The toggle is always available so history can be opened/closed anytime, EVEN on the main screen.
            if (toggleBtn) {
                toggleBtn.style.display = 'flex';
                toggleBtn.classList.toggle('active', deusHistoryOpen);
            }
            void isMainView;
            if (container) {
                container.style.display = showHistory ? '' : 'none';
            }
            if (floatBtn) {
                if (!showHistory) floatBtn.style.display = 'none';
            }
            if (archiveBox) {
                archiveBox.style.display = showHistory ? 'flex' : 'none';
            }
            if (archivePanel && !showHistory) {
                archivePanel.style.display = 'none';
            }
            if (showHistory && deusStickyUiReady) {
                renderStickyNotes();
                if (typeof scheduleStickyNoteStatsRefresh === 'function') {
                    scheduleStickyNoteStatsRefresh();
                }
            } else if (!showHistory && stickyNoteStatsTimer) {
                clearInterval(stickyNoteStatsTimer);
                stickyNoteStatsTimer = null;
            }
        }

        const noteBtn = document.getElementById('noteBtn');
        const saveAndNewChatBtn = document.getElementById('saveAndNewChatBtn');
        const noteModal = document.getElementById('noteModal');
        const noteNameInput = document.getElementById('noteNameInput');
        const saveNoteBtn = document.getElementById('saveNoteBtn');
        const cancelNoteBtn = document.getElementById('cancelNoteBtn');
        
        noteBtn.addEventListener('click', () => {
            if (currentChatMessages.length === 0 && !currentFullText) {
                showAlert("CHAT IS EMPTY");
                return;
            }
            if (currentFullText) {
                addMessageToHistory('ai', currentFullText, null, [], { model: aiModel, provider: aiProvider });
                currentFullText = "";
            }
            if (activeNoteID) {
                const existingNote = stickyNotes.find(n => n.id === activeNoteID);
                if (existingNote) {
                    noteNameInput.value = existingNote.name;
                }
            } else {
                const firstUserMsg = currentChatMessages.find(m => m.role === 'user');
                noteNameInput.value = firstUserMsg ? firstUserMsg.text.substring(0, 24) : "Task Note";
            }
            noteModal.style.display = 'flex';
            noteNameInput.focus();
        });
        
        cancelNoteBtn.addEventListener('click', () => {
            noteModal.style.display = 'none';
        });
        
        saveNoteBtn.addEventListener('click', () => {
            const name = noteNameInput.value.trim() || "Task Note";
            if (activeNoteID) {
                const existingNote = stickyNotes.find(n => n.id === activeNoteID);
                if (existingNote) {
                    existingNote.name = name;
                    existingNote.messages = JSON.parse(JSON.stringify(currentChatMessages));
                    existingNote.cursorAgentId = currentCursorAgentId;
                    if (!existingNote.timestamp) {
                        existingNote.timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    }
                }
            } else {
                const newNote = {
                    id: Date.now().toString(),
                    name: name,
                    messages: JSON.parse(JSON.stringify(currentChatMessages)),
                    cursorAgentId: currentCursorAgentId,
                    color: 'yellow',
                    isCollapsed: false,
                    isMinimized: false,
                    isConfiguring: false,
                    isArchived: false,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    x: 40,
                    y: (() => {
                        const active = stickyNotes.filter(n => !n.isArchived);
                        return active.length ? Math.max(...active.map(n => n.y)) + 150 : 40;
                    })()
                };
                stickyNotes.push(newNote);
                activeNoteID = newNote.id;
            }
            saveStickyNotesToStorage();
            renderStickyNotes();
            updateArchiveCount();
            noteModal.style.display = 'none';
            showAlert("NOTE SAVED");
        });

        const deleteChatData = async (note) => {
            if (!note) return;
            markChatDeleted(note);
            const chatTitle = String(note.name || note.text || 'Landing Chat').trim();
            const noteId = String(note.id || '');
            
            try {
                const res = await fetch(`${window.location.origin}/api/chats`);
                const data = await res.json();
                const targets = (data.chats || []).filter((c) =>
                    String(c.id) === noteId || String(c.title || '').trim() === chatTitle
                );
                for (const target of targets) {
                    await fetch(`${window.location.origin}/api/chats/${encodeURIComponent(target.id)}`, { method: 'DELETE' });
                }
            } catch(err) { console.error(err); }
            
            try {
                const res = await fetch(`${window.location.origin}/api/workspaces`);
                const data = await res.json();
                const targets = (data.workspaces || []).filter(w => w.name === chatTitle);
                for (const target of targets) {
                    await fetch(`${window.location.origin}/api/workspaces/${target.id}`, { method: 'DELETE' });
                }
            } catch(err) { console.error(err); }
            
            if (window.taskButtons) {
                const isActiveChat = (typeof activeNoteID !== 'undefined' && String(activeNoteID) === String(note.id));
                Object.keys(window.taskButtons).forEach(taskId => {
                    const btn = window.taskButtons[taskId];
                    let belongsToChat = false;
                    
                    if (isActiveChat && document.getElementById('chatHistoryContainer')?.contains(btn)) {
                        belongsToChat = true;
                    } else {
                        const stickyDOM = document.getElementById(`note-${note.id}`);
                        if (stickyDOM && stickyDOM.contains(btn)) {
                            belongsToChat = true;
                        }
                    }
                    
                    if (belongsToChat) {
                        fetch(window.location.origin + '/api/tasks/' + taskId, { method: 'DELETE' }).catch(err => console.error(err));
                    }
                });
            }
        };

        const clearActiveChat = () => {
            chatHistoryContainer.innerHTML = '';
            deusStorage.removeItem('deus_active_chat');
            chatResponse.innerHTML = '';
            chatResponse.classList.add('empty');
            currentFullText = '';
            currentQuestion = '';
            currentChatMessages = [];
            currentCursorAgentId = null;
            activeNoteID = null;
            attachedFiles = [];
            updateAttachmentPreview();
            if (window.speechSynthesis.speaking) { isSpeechCanceled = true; window.speechSynthesis.cancel(); }
            showAlert("CHAT CLEARED");
            renderRecentConversations();
            
            // Immediately instantiate new sticky note
            if (!isIncognito) {
                const newNote = {
                    id: Date.now().toString(),
                    name: "New Chat",
                    messages: [],
                    color: 'yellow',
                    isCollapsed: false,
                    isMinimized: true,
                    isConfiguring: false,
                    isArchived: false,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    x: Math.random() * 40 + 20,
                    y: Math.random() * 40 + 20
                };
                stickyNotes.push(newNote);
                activeNoteID = newNote.id;
                saveStickyNotesToStorage();
            }

            if (typeof renderStickyNotes === 'function') renderStickyNotes();
        };

        const clearChatBtn = document.getElementById('clearChatBtn');
        if (clearChatBtn) {
            clearChatBtn.addEventListener('click', () => softClearChat());
        }

        if (saveAndNewChatBtn) {
            saveAndNewChatBtn.addEventListener('click', () => {
                // 1. Save active chat if there are messages and NOT in incognito mode
                if (currentChatMessages.length > 0 && !isIncognito) {
                    if (activeNoteID) {
                        const existingNote = stickyNotes.find(n => n.id === activeNoteID);
                        if (existingNote) {
                            existingNote.messages = JSON.parse(JSON.stringify(currentChatMessages));
                            saveStickyNotesToStorage();
                        }
                    }
                    showAlert("CHAT SAVED");
                }

                // 2. Start new/clear active chat
                chatHistoryContainer.innerHTML = '';
                chatResponse.innerHTML = '';
                chatResponse.classList.add('empty');
                currentFullText = '';
                currentQuestion = '';
                currentChatMessages = [];
                currentCursorAgentId = null;
                activeNoteID = null;
                deusStorage.removeItem('deus_active_chat');
                attachedFiles = [];
                if (typeof updateAttachmentPreview === 'function') {
                    updateAttachmentPreview();
                }
                if (window.speechSynthesis.speaking) { isSpeechCanceled = true; window.speechSynthesis.cancel(); }
                
                // 3. Stay in the clean chat window and update the side menu
                renderRecentConversations();
                
                // Immediately instantiate new sticky note for the new chat
                if (!isIncognito) {
                    const newNote = {
                        id: Date.now().toString(),
                        name: "New Chat",
                        messages: [],
                        color: 'yellow',
                        isCollapsed: false,
                        isMinimized: true,
                        isConfiguring: false,
                        isArchived: false,
                        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        x: Math.random() * 40 + 20,
                        y: Math.random() * 40 + 20
                    };
                    stickyNotes.push(newNote);
                    activeNoteID = newNote.id;
                    saveStickyNotesToStorage();
                }

                if (typeof renderStickyNotes === 'function') renderStickyNotes();
                showAlert("NEW CHAT STARTED");
            });
        }

        const updateArchiveCount = () => {
            const count = stickyNotes.filter(n => n.isArchived).length;
            const badge = document.getElementById('archiveBoxCount');
            if (badge) {
                badge.innerText = count;
                badge.style.display = count > 0 ? 'flex' : 'none';
            }
        };

        function updateAiAlertVisibility() {
            const alertEl = document.getElementById('aiConnectionAlert');
            if (!alertEl) return;
            const isFullView = document.body.classList.contains('chat-scrolled-down');
            if (isFullView && !isAiConnected) {
                alertEl.classList.add('show');
            } else {
                alertEl.classList.remove('show');
            }
        }

        // MutationObserver to watch for chat-scrolled-down class additions/removals
        const bodyObserver = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.attributeName === 'class') {
                    updateAiAlertVisibility();
                    renderRecentConversations();
                    if (typeof updateStickyNotesVisibility === 'function') updateStickyNotesVisibility();
                    if (typeof updateChatScrollTopVisibility === 'function') updateChatScrollTopVisibility();
                    
                    // Handle eye movement based on full-screen chat mode
                    const isExpanded = document.body.classList.contains('chat-scrolled-down');
                    const isIntro = document.body.classList.contains('intro-mode-active');
                    const avatarWrapper = document.querySelector('.ai-profile-avatar-wrapper');
                    const eyeEl = document.getElementById('eyeCanvas');
                    
                    if (isExpanded) {
                        clearInterval(wanderInterval);
                        // Let the CSS transition handle sliding it up.
                        // It stays in document.body.
                    } else if (!isIntro) {
                        enforceSmallViewCentering();
                        clearInterval(wanderInterval);
                    }
                }
            });
        });
        bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        const renderArchiveList = () => {
            const listEl = document.getElementById('archiveList');
            if (!listEl) return;
            listEl.innerHTML = '';
            
            const archivedNotes = stickyNotes.filter(n => n.isArchived);
            if (archivedNotes.length === 0) {
                listEl.innerHTML = `
                    <div style="text-align: center; color: rgba(255, 255, 255, 0.3); font-size: 11px; padding: 24px 0;">
                        No archived notes. Drag and drop sticky notes onto the Archive Box to archive them.
                    </div>
                `;
                return;
            }
            
            archivedNotes.forEach(note => {
                const item = document.createElement('div');
                item.className = 'archive-item';
                item.style.display = 'flex';
                item.style.alignItems = 'center';
                item.style.justifyContent = 'space-between';
                item.style.padding = '12px 6px';
                item.style.borderRadius = '0';
                item.style.background = 'transparent';
                item.style.borderBottom = '1px solid rgba(255, 255, 255, 0.06)';
                item.style.marginBottom = '0';
                
                const info = document.createElement('div');
                info.style.display = 'flex';
                info.style.flexDirection = 'column';
                info.style.gap = '2px';
                
                const name = document.createElement('span');
                name.innerText = note.name || 'Task Note';
                name.style.fontSize = '12px';
                name.style.color = '#fff';
                name.style.fontWeight = '500';
                
                const sub = document.createElement('span');
                sub.innerText = (note.timestamp ? note.timestamp + ' • ' : '') + (note.messages ? note.messages.length : 0) + ' messages';
                sub.style.fontSize = '10px';
                sub.style.color = 'rgba(255, 255, 255, 0.4)';
                
                info.appendChild(name);
                info.appendChild(sub);
                
                const itemActions = document.createElement('div');
                itemActions.style.display = 'flex';
                itemActions.style.gap = '8px';
                
                const restoreBtn = document.createElement('button');
                restoreBtn.innerText = 'Restore';
                restoreBtn.className = 'archive-action-btn';
                restoreBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    note.isArchived = false;
                    note.isMinimized = true; // start as minimized
                    saveStickyNotesToStorage();
                    renderStickyNotes();
                    updateArchiveCount();
                    renderArchiveList();
                    showAlert("NOTE RESTORED");
                });
                
                const deleteBtn = document.createElement('button');
                deleteBtn.innerText = 'Delete';
                deleteBtn.className = 'archive-action-btn delete';
                deleteBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm('Are you sure you want to permanently delete this archived note?')) {
                        await removeStickyNote(note);
                        showAlert('NOTE DELETED');
                    }
                });
                
                itemActions.appendChild(restoreBtn);
                itemActions.appendChild(deleteBtn);
                item.appendChild(info);
                item.appendChild(itemActions);
                listEl.appendChild(item);
            });
        };

        const archiveBox = document.getElementById('archiveBox');
        const archivePanel = document.getElementById('archivePanel');
        const closeArchiveBtn = document.getElementById('closeArchivePanel');
        
        if (archiveBox) {
            archiveBox.addEventListener('click', () => {
                if (archivePanel) {
                    const isVisible = archivePanel.style.display === 'flex';
                    archivePanel.style.display = isVisible ? 'none' : 'flex';
                    if (!isVisible) {
                        renderArchiveList();
                    }
                }
            });
        }
        
        if (closeArchiveBtn && archivePanel) {
            closeArchiveBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                archivePanel.style.display = 'none';
            });
        }

        // Manual sync button handler
        const syncArchiveBtn = document.getElementById('syncArchiveBtn');
        if (syncArchiveBtn) {
            syncArchiveBtn.addEventListener('click', async () => {
                syncArchiveBtn.disabled = true;
                const prev = syncArchiveBtn.textContent;
                syncArchiveBtn.textContent = 'Syncing…';
                try {
                    await fetch('/api/archive').catch(() => {});
                    if (typeof DeusProfileStore !== 'undefined') {
                        await syncArchiveProfileCountFromStore().catch(() => {});
                        if (typeof syncArchiveMetaFromServer === 'function') await syncArchiveMetaFromServer().catch(() => {});
                    }
                    if (typeof showAlert === 'function') showAlert('Archive sync triggered');
                    if (typeof scheduleRenderGrid === 'function') scheduleRenderGrid({ force: true });
                } catch (e) {
                    console.warn('Manual archive sync failed', e);
                    if (typeof showAlert === 'function') showAlert('Archive sync failed');
                } finally {
                    syncArchiveBtn.disabled = false;
                    syncArchiveBtn.textContent = prev;
                }
            });
        }
        
        // Close archive panel when clicking outside
        document.addEventListener('click', (e) => {
            if (archivePanel && archivePanel.style.display === 'flex') {
                if (!archivePanel.contains(e.target) && (!archiveBox || !archiveBox.contains(e.target))) {
                    archivePanel.style.display = 'none';
                }
            }
        });

        loadStickyNotesFromStorage().then(() => {
            deusStickyUiReady = true;
            ensureHistoryToggle();
            renderStickyNotes();
            renderRecentConversations();
            updateStickyNotesVisibility();
            scheduleStickyNoteStatsRefresh();
        });
        
        let currentEyeWidth = 140;
        let currentEyeHeight = 140;
        let targetEyeWidth = 140;
        let targetEyeHeight = 140;
        
        let isDraggingEye = false;
        let eyeVelX = 0;
        let eyeVelY = 0;
        let dragStartX = 0;
        let dragStartY = 0;
        let lastMouseX = 0;
        let lastMouseY = 0;
        let lastDragTime = 0;

        eyeCanvasEl.addEventListener('pointerdown', (e) => { e.preventDefault(); eyeCanvasEl.setPointerCapture(e.pointerId);
            if (isTransitioningToChat || isTransitioningFromChat) return;
            if (!isIntroMode) {
                isTransitioningFromChat = true;
                const rect = eyeCanvasEl.getBoundingClientRect();
                const centerX = rect.left + rect.width / 2;
                const centerY = rect.top + rect.height / 2;
                
                const placeholder = document.createElement('div');
                placeholder.id = 'eyePlaceholder';
                placeholder.style.width = '100%';
                placeholder.style.maxWidth = '512px';
                placeholder.style.aspectRatio = '1 / 1';
                mainContainer.insertBefore(placeholder, document.querySelector('.controls-wrapper'));
                
                // Initialize size from the actual current screen size
                currentEyeWidth = rect.width;
                currentEyeHeight = rect.height;
                targetEyeWidth = 140;
                targetEyeHeight = 140;

                toggleIntroMode(true);
                mainContainer.classList.add('show-controls');
                
                currentEyeX = centerX;
                currentEyeY = centerY;
                
                targetEyeX = window.innerWidth / 2;
                targetEyeY = window.innerHeight / 2;
                
                eyeCanvasEl.style.transition = 'none';
                eyeCanvasEl.style.left = `${currentEyeX}px`;
                eyeCanvasEl.style.top = `${currentEyeY}px`;
                eyeCanvasEl.style.transform = 'translate(-50%, -50%) scale(1.0)';
                
                void eyeCanvasEl.offsetWidth;
                
                mainContainer.classList.remove('show-controls');
                
                setTimeout(() => {
                    placeholder.remove();
                    
                    setTimeout(() => {
                        isTransitioningFromChat = false;
                        eyeCanvasEl.style.transition = '';
                        eyeCanvasEl.style.transform = '';
                    }, 800);
                }, 800);
                return;
            }
            isDraggingEye = true;
            isThrownEye = false;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            lastMouseX = e.clientX;
            lastMouseY = e.clientY;
            lastDragTime = performance.now();
            clearInterval(wanderInterval);
        });

        window.addEventListener('pointermove', (e) => {
            if (isDraggingEye) {
                let dx = e.clientX - lastMouseX;
                let dy = e.clientY - lastMouseY;
                currentEyeX += dx;
                currentEyeY += dy;
                
                const { minX, maxX, minY, maxY } = getClampedBounds();
                currentEyeX = Math.max(minX, Math.min(maxX, currentEyeX));
                currentEyeY = Math.max(minY, Math.min(maxY, currentEyeY));
                
                let now = performance.now();
                let dt = Math.max(1, now - lastDragTime);
                eyeVelX = (dx / dt) * 16.66;
                eyeVelY = (dy / dt) * 16.66;
                
                lastMouseX = e.clientX;
                lastMouseY = e.clientY;
                lastDragTime = now;
                
                eyeCanvasEl.style.left = `${currentEyeX}px`;
                eyeCanvasEl.style.top = `${currentEyeY}px`;
                    const bubble = document.getElementById('angryBubble');
                    if (bubble.classList.contains('show')) {
                        bubble.style.left = `${currentEyeX}px`;
                        bubble.style.top = `${currentEyeY - 70}px`;
                    }
            }
        });

        window.addEventListener('pointerup', (e) => {
            if (isDraggingEye) {
                isDraggingEye = false;
                let dist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
                if (dist < 15) {
                    startChatTransition();
                } else {
                    isThrownEye = true;
                    if (Math.hypot(eyeVelX, eyeVelY) > 25) {
                        const bubble = document.getElementById('angryBubble');
                        bubble.innerText = ['#@!%', '&*?!', '!!!', '?!#*', '☠️', '💢'][Math.floor(Math.random() * 6)];
                        bubble.classList.add('show');
                        setTimeout(() => bubble.classList.remove('show'), 3000);
                    }
                    clearInterval(wanderInterval);
                    wanderInterval = setInterval(moveEye, 3000);
                }
            }
        });

        window.addEventListener('resize', () => {
            if (isIntroMode) {
                const { minX, maxX, minY, maxY } = getClampedBounds();
                currentEyeX = Math.max(minX, Math.min(maxX, currentEyeX));
                currentEyeY = Math.max(minY, Math.min(maxY, currentEyeY));
                targetEyeX = Math.max(minX, Math.min(maxX, targetEyeX));
                targetEyeY = Math.max(minY, Math.min(maxY, targetEyeY));
                
                eyeCanvasEl.style.left = `${currentEyeX}px`;
                eyeCanvasEl.style.top = `${currentEyeY}px`;
            } else {
                enforceSmallViewCentering(mainContainer);
            }
        });

        const render = () => {
            if (isIntroMode) {
                // Securely lock the eye inside the viewport bounds at all times (especially on window resize)
                const { minX, maxX, minY, maxY } = getClampedBounds();
                
                if (isTransitioningToChat) {
                    const placeholder = document.getElementById('eyePlaceholder');
                    if (placeholder) {
                        const rect = placeholder.getBoundingClientRect();
                        targetEyeX = rect.left + rect.width / 2;
                        targetEyeY = rect.top + rect.height / 2;
                        targetEyeWidth = rect.width;
                        targetEyeHeight = rect.height;
                    }
                } else if (!isDraggingEye && !(typeof isTransitioningFromChat !== 'undefined' && isTransitioningFromChat)) {
                    currentEyeX = Math.max(minX, Math.min(maxX, currentEyeX));
                    currentEyeY = Math.max(minY, Math.min(maxY, currentEyeY));
                    targetEyeX = Math.max(minX, Math.min(maxX, targetEyeX));
                    targetEyeY = Math.max(minY, Math.min(maxY, targetEyeY));
                }

                // Interpolate width and height smoothly in Javascript
                let eyeW = 140;
                let eyeH = 140;
                if (isTransitioningToChat && typeof targetEyeWidth !== 'undefined') {
                    currentEyeWidth += (targetEyeWidth - currentEyeWidth) * 0.08;
                    currentEyeHeight += (targetEyeHeight - currentEyeHeight) * 0.08;
                    eyeW = currentEyeWidth;
                    eyeH = currentEyeHeight;
                } else if (isTransitioningFromChat) {
                    currentEyeWidth += (140 - currentEyeWidth) * 0.08;
                    currentEyeHeight += (140 - currentEyeHeight) * 0.08;
                    eyeW = currentEyeWidth;
                    eyeH = currentEyeHeight;
                } else {
                    currentEyeWidth = 140;
                    currentEyeHeight = 140;
                }
                eyeCanvasEl.style.width = `${eyeW}px`;
                eyeCanvasEl.style.height = `${eyeH}px`;

                let velX = 0;
                let velY = 0;

                if (isDraggingEye) {
                    velX = eyeVelX;
                    eyeVelX *= 0.96;
                    eyeVelY *= 0.96;
                    if (Math.hypot(eyeVelX, eyeVelY) < 1.0) {
                        isThrownEye = false;
                        targetEyeX = currentEyeX;
                        targetEyeY = currentEyeY;
                    }
                    velY = eyeVelY;
                } else if (isThrownEye && !isTransitioningToChat) {
                    currentEyeX += eyeVelX;
                    currentEyeY += eyeVelY;
                    
                    velX = eyeVelX;
                    eyeVelX *= 0.96;
                    eyeVelY *= 0.96;
                    
                    let overX = 0, overY = 0;
                    if (currentEyeX < minX) {
                        overX = minX - currentEyeX;
                        currentEyeX = minX;
                        eyeVelX = -eyeVelX * 0.6; // Satisfying boundary bounce reflection
                    } else if (currentEyeX > maxX) {
                        overX = maxX - currentEyeX;
                        currentEyeX = maxX;
                        eyeVelX = -eyeVelX * 0.6; // Satisfying boundary bounce reflection
                    }
                    if (currentEyeY < minY) {
                        overY = minY - currentEyeY;
                        currentEyeY = minY;
                        eyeVelY = -eyeVelY * 0.6; // Satisfying boundary bounce reflection
                    } else if (currentEyeY > maxY) {
                        overY = maxY - currentEyeY;
                        currentEyeY = maxY;
                        eyeVelY = -eyeVelY * 0.6; // Satisfying boundary bounce reflection
                    }
                    
                    if (Math.hypot(eyeVelX, eyeVelY) < 1.0) {
                        isThrownEye = false;
                        targetEyeX = Math.max(minX, Math.min(maxX, currentEyeX));
                        targetEyeY = Math.max(minY, Math.min(maxY, currentEyeY));
                    }
                    velY = eyeVelY;
                } else {
                    let dx = targetEyeX - currentEyeX;
                    let dy = targetEyeY - currentEyeY;
                    let speed = (isTransitioningToChat || (typeof isTransitioningFromChat !== 'undefined' && isTransitioningFromChat)) ? 0.08 : 0.012;
                    currentEyeX += dx * speed;
                    currentEyeY += dy * speed;
                    
                    velX = dx * speed;
                    velY = dy * speed;
                }

                if (!isDraggingEye && !isTransitioningToChat) {
                    let maxOffset = 55;
                    let targetOffsetX = -velX * 6.0;
                    let targetOffsetY = -velY * 6.0;
                    
                    targetOffsetX = Math.max(-maxOffset, Math.min(maxOffset, targetOffsetX));
                    targetOffsetY = Math.max(-maxOffset, Math.min(maxOffset, targetOffsetY));
                    
                    particleOffsetX += (targetOffsetX - particleOffsetX) * 0.08;
                    particleOffsetY += (targetOffsetY - particleOffsetY) * 0.08;
                } else {
                    particleOffsetX += (0 - particleOffsetX) * 0.1;
                    particleOffsetY += (0 - particleOffsetY) * 0.1;
                }

                // Apply strict viewport clamping to guarantee the eye never goes outside the border
                currentEyeX = Math.max(minX, Math.min(maxX, currentEyeX));
                currentEyeY = Math.max(minY, Math.min(maxY, currentEyeY));

                eyeCanvasEl.style.left = `${currentEyeX}px`;
                eyeCanvasEl.style.top = `${currentEyeY}px`;
                
                const bubble = document.getElementById('angryBubble');
                if (bubble.classList.contains('show')) {
                    bubble.style.left = `${currentEyeX}px`;
                    bubble.style.top = `${currentEyeY - 70}px`;
                }
                
                let targetOffsetX = Math.max(-100, Math.min(100, -velX * 10.0));
                let targetOffsetY = Math.max(-100, Math.min(100, -velY * 10.0));
                
                
                particleOffsetX += (targetOffsetX - particleOffsetX) * 0.025;
                particleOffsetY += (targetOffsetY - particleOffsetY) * 0.025;
            } else {
                particleOffsetX += (0 - particleOffsetX) * 0.1;
                particleOffsetY += (0 - particleOffsetY) * 0.1;
            }

            updateNoiseBackground();
            let is_thinking = (currentMode === "thinking"); let is_disconnected = (currentMode === "disconnected");
            if (modeBlendT < 1) modeBlendT = Math.min(1, modeBlendT + MODE_TRANSITION_STEP);
            let wThink = (previousMode === "thinking" ? 1 : 0) * (1 - modeBlendT) + (is_thinking ? 1 : 0) * modeBlendT;
            let wDisc = (previousMode === "disconnected" ? 1 : 0) * (1 - modeBlendT) + (is_disconnected ? 1 : 0) * modeBlendT;
            let wNormal = (previousMode === "normal" ? 1 : 0) * (1 - modeBlendT) + ((!is_thinking && !is_disconnected) ? 1 : 0) * modeBlendT;
            let fatigue = fatigueSlider.value / 100;
            time_step += wThink * 0.08 + wDisc * 0.05 + wNormal * (0.025 * (1.0 - fatigue * 0.4));

            if (blink_state === "idle") {
                blink_timer -= 0.025; if (blink_timer <= 0) blink_state = "closing";
            } else if (blink_state === "closing") {
                blink_progress += 0.35; if (blink_progress >= 1.0) { blink_progress = 1.0; blink_state = "opening"; }
            } else if (blink_state === "opening") {
                blink_progress -= 0.20; if (blink_progress <= 0.0) { blink_progress = 0.0; blink_state = "idle"; blink_timer = Math.random() * (4.0 + wThink * 2.0) + 1.5; }
            }

            let eye_scale_y = Math.max(0.01, (fatigue < 0.4 ? 1.0 : 1.0 - ((fatigue - 0.4) / 0.6) * 0.65) * (1.0 - blink_progress) + ((fatigue > 0.65 ? Math.sin(time_step * 35) * (fatigue - 0.65) * 1.2 : 0) / eye_radius));

            pupilTimer -= 0.016;
            if (pupilTimer <= 0) {
                if (Math.random() < 0.35) { pupilScaleTarget = 0.70 + Math.random() * 0.55; pupilTimer = Math.random() * 2.0 + 0.6; }
                else { pupilScaleTarget = 0.90 + Math.random() * 0.20; pupilTimer = Math.random() * 0.8 + 0.3; }
            }
            pupilScaleCurrent += (pupilScaleTarget - pupilScaleCurrent) * 0.06;
            let dynamicPupilRadius = pupil_radius * (wNormal * (pupilScaleCurrent + Math.sin(time_step * 10.0) * 0.015) + wThink * ((pupilScaleCurrent * 0.8) + Math.sin(time_step * 15.0) * 0.04) + wDisc * ((pupilScaleCurrent * 0.7) + (Math.random() - 0.5) * 0.05));

            if (isSpeaking) {
                speechPulseEnergy += (speechPulseTarget - speechPulseEnergy) * 0.35; speechPulseTarget *= 0.88;
                speechTalkEnergy += ((0.35 + Math.pow(0.5 - 0.5 * Math.cos((time_step + speechClockOffset) * speechWordsPerSec * Math.PI * 2), 1.4) * 0.8) - speechTalkEnergy) * 0.25;
            } else {
                speechPulseEnergy *= 0.82; speechPulseTarget = 0; speechTalkEnergy *= 0.78;
            }
            let speechIntensity = Math.max(speechPulseEnergy, speechTalkEnergy);

            for (let i = 0; i < n; i++) {
                let r = radii[i];
                let force = -k * (r - base_radius) + neighbor_k * (radii[(i - 1 + n) % n] + radii[(i + 1) % n] - 2 * r);
                const angle = angles[i];
                force += wThink * (Math.sin(angle * 4 - time_step * 12.0) * 0.8 + Math.sin(angle * 7 + time_step * 5) * 0.25)
                       + wDisc * (Math.sin(angle * 12 + time_step * 14) * 0.7 + (Math.random() - 0.5) * 3.5)
                       + wNormal * (Math.sin(time_step * 0.9 + angle * 2.2) * 0.18 + Math.sin(time_step * 1.4 - angle * 4.1 + 1.4) * 0.12 + Math.cos(time_step * 0.5 + angle * 1.4) * 0.14);
                if (speechIntensity > 0.001) force += Math.sin(angle * 4 + time_step * 10) * speechIntensity * 0.35 + Math.sin(angle * 2 - time_step * 6) * speechIntensity * 0.2;
                force += -damping * velocities[i];
                velocities[i] += force; radii[i] += velocities[i];
                if (radii[i] < base_radius * 0.5) { radii[i] = base_radius * 0.5; velocities[i] *= -0.3; }
                if (radii[i] > base_radius * 1.9) { radii[i] = base_radius * 1.9; velocities[i] *= -0.3; }
            }

            for (let drop of droplets) drop.update(time_step, get_surface_radius(drop.angle), wThink, wDisc, wNormal, fatigue);

            if (wDisc > 0.01) {
                for (let i = 0; i < droplets.length; i++) {
                    let d1 = droplets[i];
                    let p1x = liquid_center.x + particleOffsetX + d1.dist * Math.cos(d1.angle) + d1.offsetX; let p1y = liquid_center.y + particleOffsetY + d1.dist * Math.sin(d1.angle) + d1.offsetY;
                    for (let j = i + 1; j < droplets.length; j++) {
                        let d2 = droplets[j];
                        let p2x = liquid_center.x + particleOffsetX + d2.dist * Math.cos(d2.angle) + d2.offsetX; let p2y = liquid_center.y + particleOffsetY + d2.dist * Math.sin(d2.angle) + d2.offsetY;
                        let dx = p2x - p1x; let dy = p2y - p1y; let dist = Math.hypot(dx, dy); let minDist = d1.size / 2 + d2.size / 2;
                        if (dist < minDist && dist > 0) {
                            let overlap = minDist - dist; let nx = dx / dist; let ny = dy / dist;
                            d1.offsetX -= nx * overlap * 0.5; d1.offsetY -= ny * overlap * 0.5;
                            d2.offsetX += nx * overlap * 0.5; d2.offsetY += ny * overlap * 0.5;
                            d1.vx -= nx * 1.2; d1.vy -= ny * 1.2; d2.vx += nx * 1.2; d2.vy += ny * 1.2;
                        }
                    }
                }
            }

            const drawSingleEye = (targetCtx, isBackground) => {
                const c = targetCtx.canvas;
                const rect = c.getBoundingClientRect();
                const origMouseX = globalMouse.x;
                const origMouseY = globalMouse.y;
                if (rect.width > 0 && rect.height > 0) {
                    globalMouse.x = (globalMouseScreenX - rect.left) * (size / rect.width);
                    globalMouse.y = (globalMouseScreenY - rect.top) * (size / rect.height);
                }
                
                // If the canvas is very wide (e.g. background canvas), adjust it slightly for parallax
                if (isBackground && rect.width > window.innerWidth * 0.8) {
                    globalMouse.x = globalMouse.x - (window.innerWidth * 0.40);
                }
                {
                    const ctx = targetCtx;
                ctx.clearRect(0, 0, size, size);
            ctx.save();
            if (Math.random() < 0.15 * wDisc) ctx.translate((Math.random() - 0.5) * 10 * wDisc, (Math.random() - 0.5) * 6 * wDisc);

            ctx.save();
            let speechScale = isSpeaking || speechIntensity > 0.001 ? 1.0 + speechIntensity * 0.06 : 1.0;
            ctx.translate(center.x, center.y); ctx.scale(speechScale, speechScale); ctx.translate(-center.x, -center.y);

            let dx = globalMouse.x - center.x; let dy = globalMouse.y - center.y;
            let iris_dist = Math.min(Math.hypot(dx, dy) * (wDisc * 0.01 + (1 - wDisc) * (0.05 * (1.0 - fatigue * 0.6))), eye_radius - iris_radius - 2);
            let iris_center = { x: center.x + Math.cos(Math.atan2(dy, dx)) * iris_dist, y: center.y + Math.sin(Math.atan2(dy, dx)) * iris_dist };
            let pupil_center = { x: iris_center.x, y: iris_center.y };
            
            let pDist = Math.hypot(dx, dy);
            let maxPDist = 150;
            let clampedDx = pDist > maxPDist ? (dx / pDist) * maxPDist : dx;
            let clampedDy = pDist > maxPDist ? (dy / pDist) * maxPDist : dy;
            let parallaxX = clampedDx * 0.15; let parallaxY = clampedDy * 0.15;

            for (let drop of droplets) {
                let px = liquid_center.x + particleOffsetX + drop.dist * Math.cos(drop.angle) + drop.offsetX; let py = liquid_center.y + particleOffsetY + drop.dist * Math.sin(drop.angle) + drop.offsetY;
                let surface_r = get_surface_radius(drop.angle);
                let sx = liquid_center.x + particleOffsetX + surface_r * Math.cos(drop.angle); let sy = liquid_center.y + particleOffsetY + surface_r * Math.sin(drop.angle);
                let merge_factor = (drop.state === "inside" ? 0.85 : Math.abs(drop.dist - surface_r) < 12 ? 0.45 : 0) * (1 - wThink) + 0.85 * wThink;

                if (merge_factor > 0 && drop.size > 0.5) {
                    let stretch = 1.0 + drop.merge * 0.8;
                    ctx.beginPath(); ctx.ellipse((px + sx) / 2, (py + sy) / 2, (drop.size * 0.95 * stretch)/2, (drop.size * 0.6 * stretch)/2, drop.angle, 0, 2*Math.PI);
                    ctx.fillStyle = `rgba(${Math.round(239 * wDisc + 220 * (1 - wDisc))},${Math.round(68 * wDisc + 225 * (1 - wDisc))},${Math.round(68 * wDisc + 235 * (1 - wDisc))},${merge_factor * (0.15 * wDisc + 0.14 * (1 - wDisc))})`;
                    ctx.fill();
                }

                if (drop.size > 0.5) {
                    ctx.beginPath(); ctx.arc(px, py, drop.size / 2, 0, 2 * Math.PI); ctx.save(); ctx.clip();
                    let dropBase = ctx.createRadialGradient(px - drop.size * 0.15, py - drop.size * 0.15, 0, px, py, drop.size * 0.55);
                    dropBase.addColorStop(0.0, "#ffffff"); dropBase.addColorStop(0.25, "rgba(220, 225, 235, 0.95)"); dropBase.addColorStop(0.65, "rgba(120, 125, 135, 0.65)"); dropBase.addColorStop(0.95, "rgba(30, 32, 40, 0.9)"); dropBase.addColorStop(1.0, "#000000");
                    ctx.fillStyle = dropBase; ctx.fill();
                    if (wDisc > 0.001) {
                        let dropBaseDisc = ctx.createRadialGradient(px - drop.size * 0.15, py - drop.size * 0.15, 0, px, py, drop.size * 0.55);
                        dropBaseDisc.addColorStop(0.0, "#ffffff"); dropBaseDisc.addColorStop(0.2, "rgba(239, 68, 68, 0.45)"); dropBaseDisc.addColorStop(0.65, "rgba(127, 29, 29, 0.2)"); dropBaseDisc.addColorStop(1.0, "#000000");
                        ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = dropBaseDisc; ctx.fill(); ctx.restore();
                    }
                    if (isCameraActive && videoElement && videoElement.readyState >= videoElement.HAVE_CURRENT_DATA) {
                        ctx.save(); ctx.globalAlpha = 0.35; ctx.globalCompositeOperation = "color-dodge"; ctx.translate(px, py); ctx.scale(-1, 1);
                        ctx.drawImage(videoElement, -drop.size * 0.6 + (parallaxX * 0.1), -drop.size * 0.6 + (parallaxY * 0.1), drop.size * 1.2, drop.size * 1.2); ctx.restore();
                    }
                    let dp = (time_step * (0.2 + wThink * 0.2) + drop.phase) % 1.0;
                    ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(dp * Math.PI) * 0.8;
                    const dropMatrix = new DOMMatrix(); dropMatrix.translateSelf(px, py); dropMatrix.scaleSelf(wThink * (1.2 - dp * 0.8) + (1 - wThink) * (0.4 + dp * 0.8), wThink * (1.2 - dp * 0.8) + (1 - wThink) * (0.4 + dp * 0.8)); dropMatrix.rotateSelf(drop.angle * 57.3 + time_step * (3 * wThink + 5 * (1 - wThink))); dropMatrix.translateSelf(-px, -py);
                    const dropNoisePattern = ctx.createPattern(liquidNoiseCanvas, 'repeat'); dropNoisePattern.setTransform(dropMatrix);
                    ctx.fillStyle = dropNoisePattern; ctx.fillRect(px - drop.size, py - drop.size, drop.size * 2, drop.size * 2); ctx.restore();
                    ctx.restore();
                }
            }

            let points = [];
            let stretchDirAngle = Math.atan2(particleOffsetY, particleOffsetX);
            let stretchMag = Math.hypot(particleOffsetX, particleOffsetY);
            for (let i = 0; i < n; i++) {
                let px = liquid_center.x + radii[i] * Math.cos(angles[i]);
                let py = liquid_center.y + radii[i] * Math.sin(angles[i]);
                if (stretchMag > 0.5) {
                    let angleDiff = angles[i] - stretchDirAngle;
                    let stretchFactor = Math.max(0, Math.cos(angleDiff));
                    px += particleOffsetX * stretchFactor * 1.5;
                    py += particleOffsetY * stretchFactor * 1.5;
                }
                points.push({ x: px, y: py });
            }
            ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
            for (let i = 0; i < n; i++) { let p1 = points[(i + 1) % n]; let p2 = points[(i + 2) % n]; ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2); }
            ctx.save(); ctx.clip();

            if (wNormal > 0.001) {
                let metalNormal = ctx.createRadialGradient(liquid_center.x, liquid_center.y, base_radius * 0.1, liquid_center.x, liquid_center.y, base_radius * 1.8);
                metalNormal.addColorStop(0.0, "#f1f5f9"); metalNormal.addColorStop(0.35, "#cbd5e1"); metalNormal.addColorStop(0.75, "#64748b"); metalNormal.addColorStop(1.0, "#334155");
                ctx.save(); ctx.globalAlpha = wNormal; ctx.fillStyle = metalNormal; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();
            }
            if (wThink > 0.001) {
                let metalThink = ctx.createRadialGradient(liquid_center.x, liquid_center.y, base_radius * 0.1, liquid_center.x, liquid_center.y, base_radius * 1.8);
                metalThink.addColorStop(0, "#1d2a44"); metalThink.addColorStop(0.6, "#0f1624"); metalThink.addColorStop(1.0, "#05070a");
                ctx.save(); ctx.globalAlpha = wThink; ctx.fillStyle = metalThink; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();
            }
            if (wDisc > 0.001) {
                let metalDisc = ctx.createRadialGradient(liquid_center.x, liquid_center.y, base_radius * 0.1, liquid_center.x, liquid_center.y, base_radius * 1.8);
                metalDisc.addColorStop(0, "#4a1215"); metalDisc.addColorStop(0.6, "#1a0506"); metalDisc.addColorStop(1.0, "#080102");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = metalDisc; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();
            }

            if (isCameraActive && videoElement && videoElement.readyState >= videoElement.HAVE_CURRENT_DATA) {
                ctx.save(); ctx.globalAlpha = wDisc * 0.12 + (1 - wDisc) * 0.32; ctx.globalCompositeOperation = "color-dodge";
                ctx.translate(liquid_center.x + parallaxX, liquid_center.y + parallaxY); ctx.scale(-1, 1);
                ctx.drawImage(videoElement, -base_radius * 1.5, -base_radius * 1.5, base_radius * 3.0, base_radius * 3.0); ctx.restore();
            }

            ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = wThink * 0.45 + wDisc * 0.2 + wNormal * 0.65; ctx.filter = "blur(5px)";
            for (let pulse of wavePulses) { pulse.update(wThink, wDisc, wNormal); pulse.draw(ctx, center, time_step); }
            ctx.restore();

            if (wNormal + wThink > 0.001) {
                let refractHaloBase = ctx.createRadialGradient(liquid_center.x, liquid_center.y, eye_radius * 0.85, liquid_center.x, liquid_center.y, eye_radius * 1.6);
                refractHaloBase.addColorStop(0.0, "rgba(255, 255, 255, 0.85)"); refractHaloBase.addColorStop(0.2, "rgba(215, 220, 235, 0.6)"); refractHaloBase.addColorStop(0.55, "rgba(60, 65, 75, 0.15)"); refractHaloBase.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wNormal + wThink; ctx.fillStyle = refractHaloBase; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            if (wDisc > 0.001) {
                let refractHaloDisc = ctx.createRadialGradient(liquid_center.x, liquid_center.y, eye_radius * 0.85, liquid_center.x, liquid_center.y, eye_radius * 1.6);
                refractHaloDisc.addColorStop(0.0, "rgba(254, 202, 202, 0.85)"); refractHaloDisc.addColorStop(0.2, "rgba(220, 38, 38, 0.4)"); refractHaloDisc.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = refractHaloDisc; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            ctx.filter = "blur(14px)";
            for (let b = 0; b < 6; b++) {
                let extraBlobAlpha = b < 4 ? 1.0 : wThink; if (extraBlobAlpha < 0.01) continue;
                let phase = b * (Math.PI * 2 / 6) + time_step * (wThink * 1.6 + wDisc * 0.15 + wNormal * 0.35);
                let bSizeW = base_radius * (0.75 + Math.sin(time_step * 0.3 + b) * 0.15); let bSizeH = base_radius * (0.35 + Math.cos(time_step * 0.25 + b) * 0.08);
                ctx.save(); ctx.translate(liquid_center.x + Math.cos(phase) * base_radius * 0.42, liquid_center.y + Math.sin(phase * 0.9) * base_radius * 0.42); ctx.rotate(phase + Math.sin(time_step * 0.4) * 0.4); ctx.globalAlpha = extraBlobAlpha;
                if (wNormal + wThink > 0.001) {
                    let blobGradBase = ctx.createRadialGradient(0, 0, 0, 0, 0, bSizeW); blobGradBase.addColorStop(0.0, "rgba(255, 255, 255, 0.5)"); blobGradBase.addColorStop(0.35, "rgba(241, 245, 249, 0.25)"); blobGradBase.addColorStop(0.7, "rgba(148, 163, 184, 0.05)"); blobGradBase.addColorStop(1.0, "rgba(0, 0, 0, 0)");
                    ctx.save(); ctx.globalAlpha = extraBlobAlpha * (wNormal + wThink); ctx.fillStyle = blobGradBase; ctx.beginPath(); ctx.ellipse(0, 0, bSizeW, bSizeH, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
                }
                if (wDisc > 0.001) {
                    let blobGradDisc = ctx.createRadialGradient(0, 0, 0, 0, 0, bSizeW); blobGradDisc.addColorStop(0.0, "rgba(254, 226, 226, 0.25)"); blobGradDisc.addColorStop(0.4, "rgba(220, 38, 38, 0.08)"); blobGradDisc.addColorStop(1.0, "rgba(0, 0, 0, 0)");
                    ctx.save(); ctx.globalAlpha = extraBlobAlpha * wDisc; ctx.fillStyle = blobGradDisc; ctx.beginPath(); ctx.ellipse(0, 0, bSizeW, bSizeH, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
                }
                ctx.restore();
            }

            if (wNormal > 0.001) {
                let chromeHighlightGrad = ctx.createRadialGradient(liquid_center.x - eye_radius * 0.65, liquid_center.y - eye_radius * 0.65, 0, liquid_center.x - eye_radius * 0.65, liquid_center.y - eye_radius * 0.65, base_radius * 0.5);
                chromeHighlightGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.45)"); chromeHighlightGrad.addColorStop(0.5, "rgba(226, 232, 240, 0.12)"); chromeHighlightGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
                ctx.save(); ctx.globalAlpha = wNormal; ctx.fillStyle = chromeHighlightGrad; ctx.beginPath(); ctx.arc(liquid_center.x - eye_radius * 0.65, liquid_center.y - eye_radius * 0.65, base_radius * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            ctx.filter = "none";
            let sunX = liquid_center.x + Math.sin(time_step * 0.4) * base_radius * 0.45; let sunY = liquid_center.y + Math.cos(time_step * 0.35) * base_radius * 0.45;
            if (wNormal + wThink > 0.001) {
                let sunSpecBase = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, base_radius * 0.7);
                sunSpecBase.addColorStop(0.0, "#ffffff"); sunSpecBase.addColorStop(0.1, "rgba(255, 255, 255, 0.85)"); sunSpecBase.addColorStop(0.3, "rgba(241, 245, 249, 0.35)"); sunSpecBase.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wNormal + wThink; ctx.fillStyle = sunSpecBase; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            if (wDisc > 0.001) {
                let sunSpecDisc = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, base_radius * 0.7);
                sunSpecDisc.addColorStop(0.0, "#ffffff"); sunSpecDisc.addColorStop(0.12, "#ef4444"); sunSpecDisc.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = sunSpecDisc; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            if (wNormal + wThink > 0.001) {
                let edgeRimBase = ctx.createRadialGradient(liquid_center.x, liquid_center.y, base_radius * 0.82, liquid_center.x, liquid_center.y, base_radius * 1.45);
                edgeRimBase.addColorStop(0, "rgba(0,0,0,0)"); edgeRimBase.addColorStop(0.94, "rgba(255, 255, 255, 0.45)"); edgeRimBase.addColorStop(1.0, "rgba(255, 255, 255, 0.85)");
                ctx.save(); ctx.globalAlpha = wNormal + wThink; ctx.fillStyle = edgeRimBase; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 1.45, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            if (wDisc > 0.001) {
                let edgeRimDisc = ctx.createRadialGradient(liquid_center.x, liquid_center.y, base_radius * 0.82, liquid_center.x, liquid_center.y, base_radius * 1.45);
                edgeRimDisc.addColorStop(0, "rgba(0,0,0,0)"); edgeRimDisc.addColorStop(0.88, "rgba(220, 38, 38, 0.1)"); edgeRimDisc.addColorStop(1.0, "rgba(255, 255, 255, 0.6)");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = edgeRimDisc; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 1.45, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            let phase1 = (time_step * (wNormal * 0.08 + wDisc * 0.08 - wThink * 0.1)) % 1.0; if (phase1 < 0) phase1 += 1.0;
            ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(phase1 * Math.PI) * 0.75; 
            const matrix1 = new DOMMatrix(); matrix1.translateSelf(liquid_center.x, liquid_center.y); matrix1.scaleSelf(0.35 + phase1 * 1.45, 0.35 + phase1 * 1.45); matrix1.rotateSelf(time_step * (wThink * 1.5 + (1 - wThink) * 1.0)); matrix1.translateSelf(-liquid_center.x, -liquid_center.y);
            const pat1 = ctx.createPattern(liquidNoiseCanvas, 'repeat'); pat1.setTransform(matrix1); ctx.fillStyle = pat1; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();

            let phase2 = (time_step * (wNormal * 0.08 + wDisc * 0.08 - wThink * 0.1) + 0.5) % 1.0; if (phase2 < 0) phase2 += 1.0;
            ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(phase2 * Math.PI) * 0.65; 
            const matrix2 = new DOMMatrix(); matrix2.translateSelf(liquid_center.x, liquid_center.y); matrix2.scaleSelf(0.35 + phase2 * 1.45, 0.35 + phase2 * 1.45); matrix2.rotateSelf(time_step * (wThink * -1.0 + (1 - wThink) * -0.8)); matrix2.translateSelf(-liquid_center.x, -liquid_center.y);
            const pat2 = ctx.createPattern(liquidNoiseCanvas2, 'repeat'); pat2.setTransform(matrix2); ctx.fillStyle = pat2; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();

            ctx.restore();
            ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
            for (let i = 0; i < n; i++) { let p1 = points[(i + 1) % n]; let p2 = points[(i + 2) % n]; ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2); }
            ctx.strokeStyle = `rgba(${Math.round(220 * wDisc + 255 * (1 - wDisc))}, ${Math.round(38 * wDisc + 255 * (1 - wDisc))}, ${Math.round(38 * wDisc + 255 * (1 - wDisc))}, 0.35)`; ctx.lineWidth = 1.0; ctx.stroke();

            ctx.restore();
            ctx.save(); ctx.beginPath(); ctx.ellipse(eye_center.x, eye_center.y, eye_radius, eye_radius * eye_scale_y, 0, 0, Math.PI * 2); ctx.clip(); 

            let scleraGrad = ctx.createRadialGradient(eye_center.x, eye_center.y, eye_radius * 0.4, eye_center.x, eye_center.y, eye_radius);
            scleraGrad.addColorStop(0.0, "#fafafc"); scleraGrad.addColorStop(0.65, `rgb(250, ${235 - Math.floor(fatigue * 125)}, ${235 - Math.floor(fatigue * 125)})`);
            scleraGrad.addColorStop(0.85, `rgb(${Math.floor(100 + fatigue * 155)}, ${Math.floor(40 - fatigue * 40)}, ${Math.floor(40 - fatigue * 40)})`); scleraGrad.addColorStop(1.0, `rgb(${120 + Math.floor(fatigue * 50)}, 10, 10)`);
            ctx.fillStyle = scleraGrad; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

            if (fatigue > 0.05) {
                ctx.save(); ctx.strokeStyle = `rgba(185, 28, 28, ${fatigue * 0.75})`; ctx.lineWidth = 0.7;
                for (let v = 0; v < 8; v++) {
                    let vAngle = (v * Math.PI / 4) + Math.sin(time_step * 0.05 + v) * 0.08;
                    ctx.beginPath(); ctx.moveTo(eye_center.x + Math.cos(vAngle) * eye_radius, eye_center.y + Math.sin(vAngle) * eye_radius);
                    for (let s = 1; s <= 6; s++) {
                        let factor = s / 6; let perpAngle = vAngle + Math.PI / 2; let wiggle = Math.sin(s * 1.8 + time_step * 0.1 + v) * 2.2 * (1 - factor);
                        ctx.lineTo(eye_center.x + Math.cos(vAngle) * eye_radius - Math.cos(vAngle) * (eye_radius * (0.35 + Math.sin(v) * 0.1)) * factor + Math.cos(perpAngle) * wiggle, eye_center.y + Math.sin(vAngle) * eye_radius - Math.sin(vAngle) * (eye_radius * (0.35 + Math.sin(v) * 0.1)) * factor + Math.sin(perpAngle) * wiggle);
                    }
                    ctx.stroke();
                }
                ctx.restore();
            }

            let rimGrad = ctx.createRadialGradient(eye_center.x, eye_center.y, eye_radius * 0.7, eye_center.x, eye_center.y, eye_radius);
            rimGrad.addColorStop(0.0, "rgba(0,0,0,0)"); rimGrad.addColorStop(0.85, `rgba(${150 + Math.floor(fatigue * 105)}, 20, 20, 0.18)`); rimGrad.addColorStop(1.0, "rgba(15, 23, 42, 0.45)"); 
            ctx.fillStyle = rimGrad; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

            let topEyelidShadow = ctx.createLinearGradient(eye_center.x, eye_center.y - eye_radius * eye_scale_y, eye_center.x, eye_center.y - eye_radius * eye_scale_y * 0.35);
            topEyelidShadow.addColorStop(0.0, "rgba(0, 0, 0, 0.55)"); topEyelidShadow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = topEyelidShadow; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

            let bottomEyelidShadow = ctx.createLinearGradient(eye_center.x, eye_center.y + eye_radius * eye_scale_y, eye_center.x, eye_center.y + eye_radius * eye_scale_y * 0.4);
            bottomEyelidShadow.addColorStop(0.0, "rgba(0, 0, 0, 0.4)"); bottomEyelidShadow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = bottomEyelidShadow; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

            let livingAlpha = wNormal + wThink;
            if (livingAlpha > 0.001) {
                ctx.save(); ctx.globalAlpha = livingAlpha; ctx.beginPath(); ctx.arc(iris_center.x, iris_center.y, iris_radius, 0, Math.PI * 2); ctx.clip();
                let colorWave = Math.sin(time_step * 1.2) * 0.05;
                if (wNormal > 0.001) {
                    let irisNormal = ctx.createRadialGradient(iris_center.x, iris_center.y, dynamicPupilRadius * 0.9, iris_center.x, iris_center.y, iris_radius);
                    irisNormal.addColorStop(0.0, "#b45309"); irisNormal.addColorStop(0.3 + colorWave, "#15803d"); irisNormal.addColorStop(0.68 - colorWave, "#1d4ed8"); irisNormal.addColorStop(1.0, "#020617");
                    ctx.save(); ctx.globalAlpha = wNormal; ctx.fillStyle = irisNormal; ctx.fill(); ctx.restore();
                }
                if (wThink > 0.001) {
                    let irisThink = ctx.createRadialGradient(iris_center.x, iris_center.y, dynamicPupilRadius * 0.9, iris_center.x, iris_center.y, iris_radius);
                    irisThink.addColorStop(0.0, "#3b82f6"); irisThink.addColorStop(0.5 + colorWave, "#1d4ed8"); irisThink.addColorStop(1.0, "#020617");
                    ctx.save(); ctx.globalAlpha = wThink; ctx.fillStyle = irisThink; ctx.fill(); ctx.restore();
                }
                let irisRotationAngle = (time_step * 0.08) + Math.sin(time_step * 0.4) * 0.05;
                if (wNormal > 0.001) {
                    ctx.save(); ctx.globalAlpha = wNormal;
                    for (let i = 0; i < 400; i++) {
                        let finalAngle = (i * Math.PI * 2) / 400 + irisRotationAngle + Math.sin(i * 0.05 + time_step * 2.5) * 0.02;
                        ctx.beginPath(); ctx.moveTo(iris_center.x + Math.cos(finalAngle) * dynamicPupilRadius * 0.92, iris_center.y + Math.sin(finalAngle) * dynamicPupilRadius * 0.92); ctx.lineTo(iris_center.x + Math.cos(finalAngle) * iris_radius * (0.65 + Math.sin(i * 0.12 + time_step * 0.5) * 0.12 + Math.cos(i * 0.35 - time_step * 0.3) * 0.08), iris_center.y + Math.sin(finalAngle) * iris_radius * (0.65 + Math.sin(i * 0.12 + time_step * 0.5) * 0.12 + Math.cos(i * 0.35 - time_step * 0.3) * 0.08));
                        let fiberVal = Math.sin(i * 0.06); ctx.strokeStyle = fiberVal > 0.35 ? "rgba(147, 197, 253, 0.28)" : fiberVal > -0.2 ? "rgba(134, 239, 172, 0.24)" : "rgba(253, 224, 71, 0.18)"; ctx.lineWidth = 0.75; ctx.stroke();
                    }
                    ctx.restore();
                }
                if (wThink > 0.001) {
                    ctx.save(); ctx.globalAlpha = wThink;
                    for (let i = 0; i < 150; i++) {
                        let finalAngle = (i * Math.PI * 2) / 150 + irisRotationAngle + Math.sin(i * 0.05 + time_step * 2.5) * 0.02;
                        ctx.beginPath(); ctx.moveTo(iris_center.x + Math.cos(finalAngle) * dynamicPupilRadius * 0.92, iris_center.y + Math.sin(finalAngle) * dynamicPupilRadius * 0.92); ctx.lineTo(iris_center.x + Math.cos(finalAngle) * iris_radius * (0.65 + Math.sin(i * 0.12 + time_step * 0.5) * 0.12 + Math.cos(i * 0.35 - time_step * 0.3) * 0.08), iris_center.y + Math.sin(finalAngle) * iris_radius * (0.65 + Math.sin(i * 0.12 + time_step * 0.5) * 0.12 + Math.cos(i * 0.35 - time_step * 0.3) * 0.08));
                        ctx.strokeStyle = "rgba(147, 197, 253, 0.25)"; ctx.lineWidth = 0.75; ctx.stroke();
                    }
                    ctx.restore();
                }
                ctx.restore();
            }

            ctx.beginPath(); ctx.arc(pupil_center.x, pupil_center.y, dynamicPupilRadius, 0, Math.PI * 2); ctx.fillStyle = "black"; ctx.fill();

            if (wThink > 0.001) {
                let spin_angle = time_step * 5.0; ctx.save(); ctx.globalAlpha = wThink; ctx.beginPath(); ctx.ellipse(pupil_center.x, pupil_center.y, dynamicPupilRadius * 0.9, dynamicPupilRadius * 0.9, 0, spin_angle, spin_angle + Math.PI * 1.4); ctx.strokeStyle = "rgba(147, 197, 253, 0.85)"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); ctx.restore();
            }

            if (wDisc > 0.001) {
                ctx.save(); ctx.globalAlpha = wDisc; ctx.beginPath(); ctx.arc(iris_center.x, iris_center.y, iris_radius, 0, Math.PI * 2); ctx.clip();
                let irisBaseDisc = ctx.createRadialGradient(iris_center.x, iris_center.y, dynamicPupilRadius, iris_center.x, iris_center.y, iris_radius);
                irisBaseDisc.addColorStop(0.0, "#090d16"); irisBaseDisc.addColorStop(0.5, "#111827"); irisBaseDisc.addColorStop(0.95, "#020617"); ctx.fillStyle = irisBaseDisc; ctx.fill();
                ctx.strokeStyle = "rgba(220, 38, 38, 0.15)"; ctx.lineWidth = 1;
                for (let l = -iris_radius; l < iris_radius; l += 4) { ctx.beginPath(); ctx.moveTo(iris_center.x - iris_radius, iris_center.y + l + (time_step * 5 % 4)); ctx.lineTo(iris_center.x + iris_radius, iris_center.y + l + (time_step * 5 % 4)); ctx.stroke(); }
                ctx.restore();
                ctx.save(); ctx.globalAlpha = wDisc; ctx.beginPath(); ctx.arc(pupil_center.x, pupil_center.y, dynamicPupilRadius, 0, Math.PI * 2); ctx.fillStyle = "black"; ctx.fill(); ctx.restore();
                if (Math.sin(time_step * 8.0) > -0.3) {
                    ctx.save(); ctx.globalAlpha = wDisc; ctx.strokeStyle = "rgba(239, 68, 68, 0.9)"; ctx.shadowColor = "rgba(239, 68, 68, 0.8)"; ctx.shadowBlur = 6; ctx.lineWidth = 1.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
                    let tw = dynamicPupilRadius * 0.9; let th = dynamicPupilRadius * 0.8;
                                        if (isIncognito) {
                        ctx.beginPath();
                        ctx.moveTo(pupil_center.x - tw * 0.8, pupil_center.y - th * 0.1);
                        ctx.bezierCurveTo(pupil_center.x - tw * 0.3, pupil_center.y - th * 0.5, pupil_center.x + tw * 0.3, pupil_center.y - th * 0.5, pupil_center.x + tw * 0.8, pupil_center.y - th * 0.1);
                        ctx.stroke();
                        ctx.beginPath();
                        ctx.arc(pupil_center.x - tw * 0.4, pupil_center.y + th * 0.3, th * 0.3, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.beginPath();
                        ctx.arc(pupil_center.x + tw * 0.4, pupil_center.y + th * 0.3, th * 0.3, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.beginPath();
                        ctx.moveTo(pupil_center.x - tw * 0.1, pupil_center.y + th * 0.3);
                        ctx.lineTo(pupil_center.x + tw * 0.1, pupil_center.y + th * 0.3);
                        ctx.stroke();
                        ctx.restore();
                    } else {
                        ctx.beginPath(); ctx.moveTo(pupil_center.x, pupil_center.y - th * 0.7); ctx.lineTo(pupil_center.x + tw * 0.8, pupil_center.y + th * 0.7); ctx.lineTo(pupil_center.x - tw * 0.8, pupil_center.y + th * 0.7); ctx.closePath(); ctx.stroke();
                        ctx.fillStyle = "rgba(239, 68, 68, 0.95)"; ctx.beginPath(); ctx.fillRect(pupil_center.x - 1, pupil_center.y - th * 0.3, 2, th * 0.5); ctx.arc(pupil_center.x, pupil_center.y + th * 0.45, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
                    }
                }
            }

            let topGlare = ctx.createRadialGradient(eye_center.x - eye_radius * 0.3, eye_center.y - eye_radius * 0.3, 0, eye_center.x - eye_radius * 0.3, eye_center.y - eye_radius * 0.3, eye_radius * 0.5);
            topGlare.addColorStop(0.0, "rgba(255,255,255,0.88)"); topGlare.addColorStop(1.0, "rgba(255,255,255,0)");
            ctx.beginPath(); ctx.ellipse(eye_center.x - eye_radius*0.25, eye_center.y - eye_radius*0.25, eye_radius*0.4, eye_radius*0.25, 0, 0, 2*Math.PI); ctx.fillStyle = topGlare; ctx.fill();

            if (isCameraActive && videoElement && videoElement.readyState >= videoElement.HAVE_CURRENT_DATA) {
                ctx.save(); ctx.globalAlpha = 0.20; ctx.globalCompositeOperation = "screen"; 
                ctx.translate(eye_center.x + (parallaxX * 0.25), eye_center.y + (parallaxY * 0.25)); ctx.scale(-1, 1);
                ctx.drawImage(videoElement, -eye_radius * 1.1, -eye_radius * 1.1, eye_radius * 2.2, eye_radius * 2.2); ctx.restore();
            }
            ctx.restore(); ctx.restore();
            

                }
                globalMouse.x = origMouseX;
                globalMouse.y = origMouseY;
            };

            if (previewModeBlendT < 1.0) previewModeBlendT = Math.min(1.0, previewModeBlendT + 0.05);
            let p_is_thinking = (currentPreviewMode === "thinking");
            let p_is_disconnected = (currentPreviewMode === "disconnected");
            let easeT_p = previewModeBlendT < 0.5 ? 4 * Math.pow(previewModeBlendT, 3) : 1 - Math.pow(-2 * previewModeBlendT + 2, 3) / 2;
            
            previewWThink = (previousPreviewMode === "thinking" ? 1 : 0) * (1 - easeT_p) + (p_is_thinking ? 1 : 0) * easeT_p;
            previewWDisc = (previousPreviewMode === "disconnected" ? 1 : 0) * (1 - easeT_p) + (p_is_disconnected ? 1 : 0) * easeT_p;
            previewWNormal = (previousPreviewMode === "normal" ? 1 : 0) * (1 - easeT_p) + ((!p_is_thinking && !p_is_disconnected) ? 1 : 0) * easeT_p;

            drawSingleEye(ctx, false);
            
            const minis = document.querySelectorAll('canvas.mini-eye-canvas');
            minis.forEach(c => {
                const miniCtx = c.getContext('2d');
                if (c.closest('.settings-panel')) {
                    let tmpN = wNormal, tmpT = wThink, tmpD = wDisc;
                    wNormal = previewWNormal; wThink = previewWThink; wDisc = previewWDisc;
                    drawSingleEye(miniCtx, false);
                    wNormal = tmpN; wThink = tmpT; wDisc = tmpD;
                } else {
                    drawSingleEye(miniCtx, false);
                }
            });
            
            const bgEyeCanvas = document.getElementById('bgEyeCanvas');
            if (bgEyeCanvas) {
                if (bgEyeCanvas.width !== size) {
                    bgEyeCanvas.width = size;
                    bgEyeCanvas.height = size;
                }
                const bgCtx = bgEyeCanvas.getContext('2d');
                drawSingleEye(bgCtx, true);
            }

            // ----------------------------------------------------
            // Liquid Overlay Bridge Drawing
            // ----------------------------------------------------
            if (liquidDragCanvasContext) {
                const ctx2 = liquidDragCanvasContext;
                ctx2.clearRect(0, 0, ctx2.canvas.width, ctx2.canvas.height);

                if (isDraggingLiquid || isLiquidReturning) {
                    let dx = liquidDragDropX - liquidDragOriginX;
                    let dy = liquidDragDropY - liquidDragOriginY;
                    let dist = Math.hypot(dx, dy);

                    if (isLiquidReturning) {
                        // Spring physics
                        liquidDropVelocityX += (-dx) * 0.15;
                        liquidDropVelocityY += (-dy) * 0.15;
                        liquidDropVelocityX *= 0.65; // damping
                        liquidDropVelocityY *= 0.65;
                        liquidDragDropX += liquidDropVelocityX;
                        liquidDragDropY += liquidDropVelocityY;

                        // Check if close enough to snap
                        let newDx = liquidDragDropX - liquidDragOriginX;
                        let newDy = liquidDragDropY - liquidDragOriginY;
                        if (Math.hypot(newDx, newDy) < 5 && Math.hypot(liquidDropVelocityX, liquidDropVelocityY) < 5) {
                            isLiquidReturning = false;
                        }
                    }

                    if (isDraggingLiquid || isLiquidReturning) {
                        let dropDx = liquidDragDropX - liquidDragOriginX;
                        let dropDy = liquidDragDropY - liquidDragOriginY;
                        let dropDist = Math.hypot(dropDx, dropDy);

                        // Base eye colors interpolating (Normal vs Thinking vs Disconnected)
                        // Simplified for overlay: use a grayish white
                        ctx2.fillStyle = `rgba(220, 225, 235, 1)`;

                        // Draw Drop
                        ctx2.beginPath();
                        ctx2.arc(liquidDragDropX, liquidDragDropY, liquidDropRadius, 0, Math.PI * 2);
                        ctx2.fill();

                        // Draw Bridge if close enough (snaps if dragged too far)
                        if (dropDist < 450) {
                            // Draw Origin base
                            ctx2.beginPath();
                            ctx2.arc(liquidDragOriginX, liquidDragOriginY, liquidOriginRadius, 0, Math.PI * 2);
                            ctx2.fill();

                            // Calculate Tangents for Bezier Curve bridge
                            let angle = Math.atan2(dropDy, dropDx);
                            let spread = Math.PI / 3.5; // angle spread
                            
                            let p1 = {
                                x: liquidDragOriginX + Math.cos(angle + spread) * liquidOriginRadius,
                                y: liquidDragOriginY + Math.sin(angle + spread) * liquidOriginRadius
                            };
                            let p2 = {
                                x: liquidDragOriginX + Math.cos(angle - spread) * liquidOriginRadius,
                                y: liquidDragOriginY + Math.sin(angle - spread) * liquidOriginRadius
                            };

                            let p3 = {
                                x: liquidDragDropX + Math.cos(angle - Math.PI + spread) * liquidDropRadius,
                                y: liquidDragDropY + Math.sin(angle - Math.PI + spread) * liquidDropRadius
                            };
                            let p4 = {
                                x: liquidDragDropX + Math.cos(angle - Math.PI - spread) * liquidDropRadius,
                                y: liquidDragDropY + Math.sin(angle - Math.PI - spread) * liquidDropRadius
                            };

                            // Control points
                            let controlDist = dropDist * 0.4;
                            let cp1 = {
                                x: p1.x + Math.cos(angle) * controlDist,
                                y: p1.y + Math.sin(angle) * controlDist
                            };
                            let cp2 = {
                                x: p2.x + Math.cos(angle) * controlDist,
                                y: p2.y + Math.sin(angle) * controlDist
                            };

                            ctx2.beginPath();
                            ctx2.moveTo(p1.x, p1.y);
                            ctx2.bezierCurveTo(cp1.x, cp1.y, cp1.x, cp1.y, p4.x, p4.y); // Curve from Origin to Drop
                            ctx2.lineTo(p3.x, p3.y);
                            ctx2.bezierCurveTo(cp2.x, cp2.y, cp2.x, cp2.y, p2.x, p2.y); // Curve from Drop to Origin
                            ctx2.closePath();
                            ctx2.fill();
                        }
                    }
                }
            }

            requestAnimationFrame(render);
        };
        render();

        window.syncChatsToProIde = async function() {
            const API_BASE = window.location.origin;
            function convertMessages(landingMessages) {
                if (!Array.isArray(landingMessages)) return [];
                return landingMessages
                    .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text || '' }))
                    .filter(m => m.content);
            }
            async function getProChats() {
                try {
                    const res = await fetch(`${API_BASE}/api/chats`);
                    const data = await res.json();
                    return data.chats || [];
                } catch (e) { return []; }
            }
            async function upsertChat(note, msgs, existingChats) {
                if (!msgs.length) return;
                const title = note.name || 'Landing Chat';
                const existing = existingChats.find(c => c.title === title || String(c.id) === String(note.id));
                let returnedChat = null;
                if (existing) {
                    const res = await fetch(`${API_BASE}/api/chats/${existing.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ messages: msgs })
                    });
                    returnedChat = await res.json();
                } else {
                    const res = await fetch(`${API_BASE}/api/chats`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ title, folderId: 'default' })
                    });
                    const created = await res.json();
                    if (created.id) {
                        const putRes = await fetch(`${API_BASE}/api/chats/${created.id}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ messages: msgs })
                        });
                        returnedChat = await putRes.json();
                    }
                }
                if (returnedChat && returnedChat.updatedAt) {
                    note.updatedAt = returnedChat.updatedAt;
                }
            }
            
            try {
                if (typeof isIncognito !== 'undefined' && isIncognito) return;
                
                const existingChats = await getProChats();
                let changed = false;
                
                // PULL FROM BACKEND
                existingChats.forEach(bc => {
                    if (!bc || !bc.id) return;

                    let existing = (typeof stickyNotes !== 'undefined' ? stickyNotes : []).find((sn) =>
                        String(sn.id) === String(bc.id) || String(sn.name || sn.text || '').trim() === String(bc.title || '').trim()
                    );
                    if (!existing) {
                        existing = {
                            id: bc.id || 'chat_' + Date.now() + Math.random(),
                            name: bc.title || 'Pro IDE Chat',
                            text: bc.title || 'Pro IDE Chat',
                            createdAt: bc.createdAt || new Date().toISOString(),
                            updatedAt: bc.updatedAt || 0,
                            isArchived: false,
                            isConfiguring: false,
                            x: 100 + Math.random() * (window.innerWidth/2 || 200),
                            y: 100 + Math.random() * (window.innerHeight/2 || 200),
                            width: 250, height: 250, color: 'blue',
                            messages: []
                        };
                        if (typeof stickyNotes !== 'undefined') {
                            stickyNotes.push(existing);
                            changed = true;
                        }
                    } else if (String(existing.id) !== String(bc.id) && bc.id) {
                        existing.id = bc.id;
                        changed = true;
                    }
                    if (bc.createdAt && !existing.createdAt) {
                        existing.createdAt = bc.createdAt;
                        changed = true;
                    }
                    
                    const backendUpdatedAt = bc.updatedAt || 0;
                    const localUpdatedAt = existing.updatedAt || 0;

                    if (backendUpdatedAt > localUpdatedAt || (!existing.messages?.length && bc.messages?.length)) {
                        existing.messages = bc.messages.map(m => ({
                            role: m.role === 'assistant' ? 'ai' : 'user',
                            text: m.content || '',
                            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                            attachments: []
                        }));
                        existing.updatedAt = backendUpdatedAt;
                        changed = true;

                        // Live UI update if this note is the active chat window
                        if (typeof activeNoteID !== 'undefined' && String(activeNoteID) === String(existing.id)) {
                            if (typeof currentChatMessages !== 'undefined') {
                                currentChatMessages = JSON.parse(JSON.stringify(existing.messages));
                                if (typeof renderChatWindow === 'function') {
                                    renderChatWindow();
                                    if (typeof scrollToBottom === 'function') scrollToBottom();
                                }
                            }
                        }
                    }
                });
                
                if (changed && typeof stickyNotes !== 'undefined') {
                    if (typeof dedupeStickyNotes === 'function') dedupeStickyNotes();
                    if (typeof deusStorage !== 'undefined') deusStorage.setItem('deus_sticky_notes', JSON.stringify(stickyNotes));
                    if (typeof renderRecentConversations === 'function' && document.getElementById('recentConversationsOutside')) {
                        renderRecentConversations();
                    }
                }

                // PUSH TO BACKEND
                const notes = (typeof stickyNotes !== 'undefined' ? stickyNotes : []).filter((n) =>
                    !n.isArchived && (typeof isChatDeleted !== 'function' || !isChatDeleted(n.id, n.name || n.text))
                );
                for (const note of notes) {
                    const bc = existingChats.find(c => c.title === (note.name || 'Landing Chat') || String(c.id) === String(note.id));
                    const backendUpdatedAt = bc ? (bc.updatedAt || 0) : 0;
                    const localUpdatedAt = note.updatedAt || 0;
                    
                    if (!bc || localUpdatedAt >= backendUpdatedAt) {
                        const msgs = convertMessages(note.messages);
                        await upsertChat(note, msgs, existingChats);
                    }
                }
                
                if (typeof currentChatMessages !== 'undefined' && currentChatMessages.length > 0 && typeof activeNoteID !== 'undefined' && activeNoteID) {
                    const activeNote = notes.find(n => String(n.id) === String(activeNoteID));
                    if (activeNote) {
                        const bc = existingChats.find(c => String(c.id) === String(activeNote.id));
                        const backendUpdatedAt = bc ? (bc.updatedAt || 0) : 0;
                        const localUpdatedAt = activeNote.updatedAt || 0;
                        if (!bc || localUpdatedAt >= backendUpdatedAt) {
                            const msgs = convertMessages(currentChatMessages);
                            await upsertChat(activeNote, msgs, existingChats);
                        }
                    }
                }
                
                if (typeof deusStorage !== 'undefined' && typeof stickyNotes !== 'undefined') {
                    deusStorage.setItem('deus_sticky_notes', JSON.stringify(stickyNotes));
                }
            } catch (err) {
                console.error('[PRO Auto-Sync]', err);
            }
        };

        (function initProIdeButton() {
            const proBtn = document.getElementById('proIdeBtn');
            const nbBtn = document.getElementById('notebookBtn');
            
            if (nbBtn) {
                nbBtn.addEventListener('click', () => {
                    if (window.DeusNav) DeusNav.setReturnUrl(window.location.href);
                    window.location.href = '/notebook/';
                });
            }

            const penBtn = document.getElementById('penBtn');
            if (penBtn) {
                penBtn.addEventListener('click', () => {
                    if (window.DeusNav) DeusNav.setReturnUrl(window.location.href);
                    window.location.href = '/bounty/';
                });
            }

            const dcBtn = document.getElementById('docsBtn');
            if (dcBtn) {
                dcBtn.addEventListener('click', () => {
                    if (window.DeusNav) DeusNav.setReturnUrl(window.location.href);
                    window.location.href = '/docs/';
                });
            }

            if (!proBtn) return;

            proBtn.addEventListener('click', async () => {
                proBtn.classList.add('pro-ide-btn-syncing');
                proBtn.innerHTML = `
                    <svg class="pro-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
                         stroke-linecap="round" stroke-linejoin="round"
                         style="animation:proSpin 0.7s linear infinite">
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                    </svg>`;

                if (!document.getElementById('pro-spin-style')) {
                    const st = document.createElement('style');
                    st.id = 'pro-spin-style';
                    st.textContent = '@keyframes proSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}';
                    document.head.appendChild(st);
                }

                await window.syncChatsToProIde();
                
                window.location.href = '/pro';
            });
            
            window.addEventListener('pageshow', (e) => {
                if (e.persisted) {
                    proBtn.classList.remove('pro-ide-btn-syncing');
                    proBtn.innerHTML = '<span style="position: relative;">PRO<span class="pro-hat-emoji" style="position:absolute; top:-12px; left:-14px; font-size:16px; transform:rotate(-20deg); z-index:1; filter: brightness(0) invert(1);">🎩</span></span>';
                }
            });
            
            // Cursor-style running process manager (agent + script + background)
            window.activeTasks = new Set();
            window.deusProcessMap = window.deusProcessMap || new Map();
            window.deusProcessPanelExpanded = true;

            function deusEsc(s) {
                return String(s == null ? '' : s)
                    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
            }

            function deusElapsed(startTime) {
                if (!startTime) return '';
                const ms = Date.now() - new Date(startTime).getTime();
                if (Number.isNaN(ms) || ms < 0) return '';
                const s = Math.floor(ms / 1000);
                if (s < 60) return s + 's';
                return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
            }

            function deusSourceLabel(p) {
                if (p.kind === 'agent' || p.source === 'agent') return 'Agent';
                if (p.source === 'script') return 'Script';
                return 'Background';
            }

            window.applyTaskEventToProcessMap = function(msg) {
                if (!msg || !msg.payload) return;
                if (msg.type === 'task-started') {
                    const p = msg.payload;
                    window.deusProcessMap.set(p.id, Object.assign({ status: 'running' }, p));
                    if (window.activeTasks) window.activeTasks.add(p.id);
                    window.deusProcessPanelExpanded = true;
                    window.renderProcessManager();
                } else if (msg.type === 'task-stopped' || msg.type === 'tool-stopped') {
                    const id = msg.payload.id || (msg.payload.toolCallId ? ('agent-' + msg.payload.toolCallId) : null);
                    if (!id) return;
                    const prev = window.deusProcessMap.get(id) || { id: id, command: '(process)' };
                    prev.status = msg.payload.status || 'stopped';
                    window.deusProcessMap.set(id, prev);
                    if (window.activeTasks) window.activeTasks.delete(id);
                    window.renderProcessManager();
                    setTimeout(() => {
                        const cur = window.deusProcessMap.get(id);
                        if (cur && cur.status !== 'running') {
                            window.deusProcessMap.delete(id);
                            window.renderProcessManager();
                        }
                    }, 4000);
                }
            };

            window.syncProcessManagerFromApi = async function() {
                try {
                    const res = await fetch(window.location.origin + '/api/tasks');
                    if (!res.ok) return;
                    const list = await res.json();
                    if (!Array.isArray(list)) return;
                    const next = new Map();
                    list.forEach(p => {
                        if (p && p.id) next.set(p.id, p);
                    });
                    // Keep recently stopped entries briefly for UI feedback
                    window.deusProcessMap.forEach((p, id) => {
                        if (p.status !== 'running' && !next.has(id)) next.set(id, p);
                    });
                    window.deusProcessMap = next;
                    window.activeTasks = new Set(
                        Array.from(next.values()).filter(p => p.status === 'running').map(p => p.id)
                    );
                    window.renderProcessManager();
                } catch (_) {}
            };

            window.renderProcessManager = function() {
                let panel = document.getElementById('active-tasks-indicator');
                if (!panel) {
                    panel = document.createElement('div');
                    panel.id = 'active-tasks-indicator';
                    panel.style.cssText = [
                        'position:fixed', 'bottom:20px', 'right:20px', 'width:min(380px,calc(100vw - 24px))',
                        'background:rgba(12,14,18,0.92)', 'backdrop-filter:blur(12px)',
                        'border:1px solid rgba(255,255,255,0.1)', 'border-radius:10px',
                        'color:#a1a1aa', 'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
                        'font-size:11px', 'box-shadow:0 12px 40px rgba(0,0,0,0.45)',
                        'z-index:9999', 'display:none', 'overflow:hidden'
                    ].join(';');
                    document.body.appendChild(panel);
                    if (!document.getElementById('deus-pm-style')) {
                        const st = document.createElement('style');
                        st.id = 'deus-pm-style';
                        st.textContent = '@keyframes deusPmSpin{to{transform:rotate(360deg)}}';
                        document.head.appendChild(st);
                    }
                }
                const all = Array.from(window.deusProcessMap.values());
                const running = all.filter(p => p.status === 'running');
                if (running.length === 0) {
                    panel.style.display = 'none';
                    panel.innerHTML = '';
                    return;
                }

                panel.style.display = 'block';
                const expanded = window.deusProcessPanelExpanded !== false;
                const rows = all.map(p => {
                    const isRun = p.status === 'running';
                    const src = deusSourceLabel(p);
                    const srcColor = (p.kind === 'agent' || p.source === 'agent') ? '#c4b5fd' : '#67e8f9';
                    const folderPath = p.cwd || p.workspaceRoot || p.path || '';
                    return `
                        <div style="display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-top:1px solid rgba(255,255,255,0.05);opacity:${isRun ? '1' : '0.55'};">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${isRun ? '#93c5fd' : '#71717a'}" stroke-width="2" style="flex-shrink:0;margin-top:2px;"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
                            <div style="flex:1;min-width:0;">
                                <div style="display:flex;gap:6px;align-items:center;margin-bottom:2px;">
                                    <span style="font-size:9px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${srcColor};">${src}</span>
                                    ${p.pid ? `<span style="font-size:9px;color:#52525b;">pid ${p.pid}</span>` : ''}
                                    <span style="margin-left:auto;font-size:9px;color:#71717a;">${isRun ? deusElapsed(p.startTime) : deusEsc(p.status)}</span>
                                </div>
                                <div style="color:#e4e4e7;word-break:break-all;line-height:1.35;">${deusEsc(p.command || '(command)')}</div>
                                ${folderPath ? `<div style="font-size:9.5px;color:#71717a;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📁 ${deusEsc(folderPath)}</div>` : ''}
                            </div>
                            <div style="display:flex;gap:4px;flex-shrink:0;align-items:center;">
                                ${folderPath ? `<button type="button" data-folder-path="${deusEsc(folderPath)}" class="deus-pm-open-folder" style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;background:rgba(59,130,246,0.12);border:1px solid rgba(59,130,246,0.35);color:#60a5fa;border-radius:5px;font-size:9.5px;font-weight:650;cursor:pointer;font-family:inherit;" title="Open folder location where this process is running">📁 Open</button>` : ''}
                                ${isRun ? `<button type="button" data-kill-id="${deusEsc(p.id)}" data-pid="${p.pid || ''}" data-cmd="${deusEsc(p.command || '')}" class="deus-pm-stop" style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;background:rgba(248,113,113,0.12);border:1px solid rgba(248,113,113,0.35);color:#f87171;border-radius:5px;font-size:9.5px;font-weight:650;cursor:pointer;font-family:inherit;" title="Stop process">■ Stop</button>` : ''}
                            </div>
                        </div>`;
                }).join('');

                panel.innerHTML = `
                    <button type="button" id="deus-pm-toggle" style="width:100%;display:flex;align-items:center;gap:8px;padding:9px 10px;background:transparent;border:none;color:#a1a1aa;cursor:pointer;font:inherit;text-align:left;">
                        <span style="font-size:12px;opacity:0.8;">${expanded ? '▾' : '▸'}</span>
                        <svg width="12" height="12" viewBox="0 0 50 50" style="animation:${running.length ? 'deusPmSpin 1s linear infinite' : 'none'};color:#60a5fa;"><circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-dasharray="80" stroke-dashoffset="60"></circle></svg>
                        <span style="flex:1;font-size:11px;font-weight:650;letter-spacing:0.04em;text-transform:uppercase;">${running.length} background ${running.length === 1 ? 'process' : 'processes'}</span>
                        ${running.length ? `<span id="deus-pm-stop-all" style="padding:2px 7px;border-radius:4px;border:1px solid rgba(248,113,113,0.35);color:#f87171;font-size:10px;cursor:pointer;">Stop all</span>` : ''}
                    </button>
                    ${expanded ? `<div style="max-height:280px;overflow:auto;">${rows}</div>` : ''}
                `;

                const toggle = panel.querySelector('#deus-pm-toggle');
                if (toggle) {
                    toggle.addEventListener('click', (e) => {
                        if (e.target && e.target.id === 'deus-pm-stop-all') return;
                        window.deusProcessPanelExpanded = !expanded;
                        window.renderProcessManager();
                    });
                }
                const stopAll = panel.querySelector('#deus-pm-stop-all');
                if (stopAll) {
                    stopAll.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        stopAll.textContent = '...';
                        try {
                            await fetch(window.location.origin + '/api/tasks/kill-all', { method: 'POST' });
                        } catch (_) {}
                        window.deusProcessMap.forEach((v) => { v.status = 'stopped'; });
                        window.renderProcessManager();
                    });
                }
                panel.querySelectorAll('.deus-pm-open-folder').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        const folderPath = btn.getAttribute('data-folder-path');
                        if (!folderPath) return;
                        try {
                            await fetch(window.location.origin + '/api/open-folder', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ path: folderPath })
                            });
                        } catch (_) {}
                    });
                });
                panel.querySelectorAll('.deus-pm-stop').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        const id = btn.getAttribute('data-kill-id');
                        const pid = btn.getAttribute('data-pid');
                        const command = btn.getAttribute('data-cmd');
                        btn.textContent = '...';
                        
                        const hit = window.deusProcessMap.get(id);
                        if (hit) hit.status = 'stopped';
                        window.renderProcessManager();

                        try {
                            await fetch(window.location.origin + '/api/tasks/' + encodeURIComponent(id) + '/kill', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ pid, command })
                            });
                        } catch (_) {
                            try { await fetch(window.location.origin + '/api/tasks/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (__) {}
                        }
                        window.syncProcessManagerFromApi();
                    });
                });

                if (typeof deusHistoryOpen !== 'undefined' && deusHistoryOpen && typeof renderStickyNotes === 'function') {
                    renderStickyNotes();
                }
            };

            // Backward-compatible entry used by Run buttons
            window.updateTasksIndicator = function() {
                window.syncProcessManagerFromApi();
            };

            window.ensureProcessManagerSocket = function() {
                if (window._deusPmSocketBound && window.taskEventsSocket &&
                    (window.taskEventsSocket.readyState === 0 || window.taskEventsSocket.readyState === 1)) {
                    return;
                }
                const attach = (ws) => {
                    if (!ws || ws._deusPmAttached) return;
                    ws._deusPmAttached = true;
                    ws.addEventListener('message', (event) => {
                        try {
                            const msg = JSON.parse(event.data);
                            window.applyTaskEventToProcessMap(msg);
                        } catch (_) {}
                    });
                };
                if (window.taskEventsSocket &&
                    (window.taskEventsSocket.readyState === 0 || window.taskEventsSocket.readyState === 1)) {
                    attach(window.taskEventsSocket);
                    window._deusPmSocketBound = true;
                    return;
                }
                try {
                    window.taskEventsSocket = new WebSocket(`ws://${window.location.host}/api/task-events`);
                    attach(window.taskEventsSocket);
                    window._deusPmSocketBound = true;
                    window.taskEventsSocket.addEventListener('close', () => {
                        window._deusPmSocketBound = false;
                        setTimeout(() => window.ensureProcessManagerSocket(), 1500);
                    });
                } catch (_) {}
            };

            window.ensureProcessManagerSocket();
            window.syncProcessManagerFromApi();
            setInterval(() => {
                window.ensureProcessManagerSocket();
                window.syncProcessManagerFromApi();
                // refresh elapsed timers
                if (window.deusProcessMap && window.deusProcessMap.size) window.renderProcessManager();
            }, 3000);
        })();

        (function initPagesNavMenu() {
            const toggle = document.getElementById('pagesNavToggle');
            const menu = document.getElementById('pagesNavMenu');
            const backdrop = document.getElementById('pagesNavBackdrop');
            if (!toggle || !menu || !backdrop) return;

            const setOpen = (open) => {
                toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
                menu.classList.toggle('open', open);
                menu.setAttribute('aria-hidden', open ? 'false' : 'true');
                backdrop.classList.toggle('visible', open);
            };

            toggle.addEventListener('click', (e) => {
                e.stopPropagation();
                setOpen(toggle.getAttribute('aria-expanded') !== 'true');
            });

            backdrop.addEventListener('click', () => setOpen(false));

            menu.querySelectorAll('.pages-nav-item[data-target]').forEach((item) => {
                item.addEventListener('click', () => {
                    const targetBtn = document.getElementById(item.getAttribute('data-target') || '');
                    setOpen(false);
                    if (targetBtn) targetBtn.click();
                });
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') setOpen(false);
            });

            window.addEventListener('resize', () => {
                if (window.innerWidth > 768) setOpen(false);
            });
        })();

setTimeout(() => {
    if (typeof window.deusSyncAsciiBackgrounds === 'function') {
        window.deusSyncAsciiBackgrounds();
    }
}, 100);
