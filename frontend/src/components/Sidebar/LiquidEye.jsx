import React, { useEffect, useRef } from 'react';
import { safeStorage } from '../../utils/storage';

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

        

export default function LiquidEye({ size = 320, liquidScale = 0.24, style, className, animatedNoise = false, transparentBackground = false }) {
    const canvasRef = useRef(null);
    const animationFrameRef = useRef(null);
    const fatigueIntervalRef = useRef(null);
    const eyeModeChannelRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        // Generate Noise Canvases
        const liquidNoiseCanvas = document.createElement('canvas');
        liquidNoiseCanvas.width = 512;
        liquidNoiseCanvas.height = 512;
        const lnCtx = liquidNoiseCanvas.getContext('2d');
        lnCtx.fillStyle = '#808080';
        lnCtx.fillRect(0, 0, 512, 512);

        const whiteNoiseTiles = [];
        const tileSize = 128;
        for (let t = 0; t < 8; t++) {
            const tile = document.createElement('canvas');
            tile.width = tileSize;
            tile.height = tileSize;
            const tileCtx = tile.getContext('2d');
            const imgData = tileCtx.createImageData(tileSize, tileSize);
            for (let j = 0; j < imgData.data.length; j += 4) {
                const isNoise = Math.random() < 0.4;
                const val = isNoise ? Math.random() * 90 + 165 : Math.random() * 30 + 200;
                imgData.data[j] = val;
                imgData.data[j + 1] = val;
                imgData.data[j + 2] = val;
                imgData.data[j + 3] = 255;
            }
            tileCtx.putImageData(imgData, 0, 0);
            whiteNoiseTiles.push(tile);
        }
        let noiseFrame = 0;
        let noiseTick = 0;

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

        

        const n = 90;
        const base_radius = size * liquidScale;
        const angles = Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n);
        const radii = Array(n).fill(base_radius);
        const velocities = Array(n).fill(0.0);

        const center = { x: size / 2, y: size / 2 };
        let eye_center = { x: size / 2, y: size / 2 };

        const droplets = Array.from({ length: 11 }, () => new Droplet(base_radius));
        const wavePulses = Array.from({ length: 10 }, () => new LocalizedWavePulse(base_radius));

        let time_step = 0.0;
        const k = 0.018;
        const neighbor_k = 0.08;
        const damping = 0.22;

        const eye_radius = Math.max(4, size * 0.11);
        const iris_radius = Math.max(3, eye_radius * 0.55);
        const pupil_radius = Math.max(1.5, iris_radius * 0.40);

        let globalMouse = { x: size / 2, y: size / 2 };
        let blink_timer = Math.random() * 3 + 2;
        let blink_progress = 0.0;
        let blink_state = "idle";
        
        let currentMode = "normal";
        let previousMode = "normal";
        let modeBlendT = 1.0;
        const MODE_TRANSITION_STEP = 0.05;
        
        let pupilScaleTarget = 1.0;
        let pupilScaleCurrent = 1.0;
        let pupilTimer = 0;
        let speechPulseEnergy = 0;
        let speechPulseTarget = 0;
        let speechTalkEnergy = 0;
        let speechClockOffset = 0;
        let speechWordsPerSec = 2;
        let isSpeaking = false;
        
        const calculateFatigue = () => {
            const currentHour = new Date().getHours();
            if (currentHour >= 6 && currentHour <= 10) return 0;
            if (currentHour > 10 && currentHour <= 18) return (currentHour - 10) * (0.3 / 8);
            if (currentHour > 18 && currentHour <= 22) return 0.3 + (currentHour - 18) * (0.5 / 4);
            if (currentHour > 22) return 0.8 + (currentHour - 22) * (0.2 / 2);
            if (currentHour < 6) return 1.0 - (currentHour * 0.1);
            return 0;
        };
        let fatigueValue = calculateFatigue();
        fatigueIntervalRef.current = setInterval(() => { fatigueValue = calculateFatigue(); }, 60000);
        let particleOffsetX = 0;
        let particleOffsetY = 0;

        const handleAiThinking = (e) => {
            previousMode = currentMode;
            modeBlendT = 0;
            currentMode = e.detail ? "thinking" : "normal";
            if (eyeModeChannelRef.current) {
                eyeModeChannelRef.current.postMessage({ mode: currentMode });
            }
        };
        window.addEventListener('ai-thinking', handleAiThinking);
        
        const eyeModeChannel = new BroadcastChannel('eye_mode_sync');
        eyeModeChannelRef.current = eyeModeChannel;
        eyeModeChannel.onmessage = (event) => {
            const { mode } = event.data;
            if (currentMode !== mode) {
                previousMode = currentMode;
                modeBlendT = 0;
                currentMode = mode;
            }
        };

        // Also check localStorage on mount for initial state
        const savedMode = safeStorage.getItem('deus_eye_mode');
        if (savedMode === 'thinking' || savedMode === 'disconnected') {
            currentMode = savedMode;
        }
        
        const handleMouseMove = (e) => {
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            globalMouse.x = e.clientX - rect.left;
            globalMouse.y = e.clientY - rect.top;
        };
        window.addEventListener('mousemove', handleMouseMove);

        const get_surface_radius = (angle) => {
            let normalized = (angle % (2 * Math.PI)) / (2 * Math.PI);
            if (normalized < 0) normalized += 1;
            const idx = Math.floor(normalized * n) % n;
            return Math.max(base_radius * 0.7, radii[idx]);
        };

        const render = () => {
            
            let is_thinking = (currentMode === "thinking"); let is_disconnected = (currentMode === "disconnected");
            if (modeBlendT < 1) modeBlendT = Math.min(1, modeBlendT + MODE_TRANSITION_STEP);
            const wThink = (previousMode === "thinking" ? 1 : 0) * (1 - modeBlendT) + (is_thinking ? 1 : 0) * modeBlendT;
            const wDisc = (previousMode === "disconnected" ? 1 : 0) * (1 - modeBlendT) + (is_disconnected ? 1 : 0) * modeBlendT;
            const wNormal = (previousMode === "normal" ? 1 : 0) * (1 - modeBlendT) + ((!is_thinking && !is_disconnected) ? 1 : 0) * modeBlendT;
            let fatigue = fatigueValue;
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
                    let p1x = center.x + particleOffsetX + d1.dist * Math.cos(d1.angle) + d1.offsetX; let p1y = center.y + particleOffsetY + d1.dist * Math.sin(d1.angle) + d1.offsetY;
                    for (let j = i + 1; j < droplets.length; j++) {
                        let d2 = droplets[j];
                        let p2x = center.x + particleOffsetX + d2.dist * Math.cos(d2.angle) + d2.offsetX; let p2y = center.y + particleOffsetY + d2.dist * Math.sin(d2.angle) + d2.offsetY;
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
                let px = center.x + particleOffsetX + drop.dist * Math.cos(drop.angle) + drop.offsetX; let py = center.y + particleOffsetY + drop.dist * Math.sin(drop.angle) + drop.offsetY;
                let surface_r = get_surface_radius(drop.angle);
                let sx = center.x + particleOffsetX + surface_r * Math.cos(drop.angle); let sy = center.y + particleOffsetY + surface_r * Math.sin(drop.angle);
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
                    if (false) {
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
            for (let i = 0; i < n; i++) points.push({ x: center.x + radii[i] * Math.cos(angles[i]), y: center.y + radii[i] * Math.sin(angles[i]) });
            ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
            for (let i = 0; i < n; i++) { let p1 = points[(i + 1) % n]; let p2 = points[(i + 2) % n]; ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2); }
            ctx.save(); ctx.clip();

            if (wNormal > 0.001 && !transparentBackground) {
                let metalNormal = ctx.createRadialGradient(center.x, center.y, base_radius * 0.1, center.x, center.y, base_radius * 1.8);
                metalNormal.addColorStop(0.0, "#f1f5f9"); metalNormal.addColorStop(0.35, "#cbd5e1"); metalNormal.addColorStop(0.75, "#64748b"); metalNormal.addColorStop(1.0, "#334155");
                ctx.save(); ctx.globalAlpha = wNormal; ctx.fillStyle = metalNormal; ctx.fillRect(center.x - base_radius * 2.5, center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();
            }
            if (wThink > 0.001) {
                let metalThink = ctx.createRadialGradient(center.x, center.y, base_radius * 0.1, center.x, center.y, base_radius * 1.8);
                metalThink.addColorStop(0, "#1d2a44"); metalThink.addColorStop(0.6, "#0f1624"); metalThink.addColorStop(1.0, "#05070a");
                ctx.save(); ctx.globalAlpha = wThink; ctx.fillStyle = metalThink; ctx.fillRect(center.x - base_radius * 2.5, center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();
            }
            if (wDisc > 0.001) {
                let metalDisc = ctx.createRadialGradient(center.x, center.y, base_radius * 0.1, center.x, center.y, base_radius * 1.8);
                metalDisc.addColorStop(0, "#4a1215"); metalDisc.addColorStop(0.6, "#1a0506"); metalDisc.addColorStop(1.0, "#080102");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = metalDisc; ctx.fillRect(center.x - base_radius * 2.5, center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();
            }

            if (false) {
                ctx.save(); ctx.globalAlpha = wDisc * 0.12 + (1 - wDisc) * 0.32; ctx.globalCompositeOperation = "color-dodge";
                ctx.translate(center.x + parallaxX, center.y + parallaxY); ctx.scale(-1, 1);
                ctx.drawImage(videoElement, -base_radius * 1.5, -base_radius * 1.5, base_radius * 3.0, base_radius * 3.0); ctx.restore();
            }

            ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = wThink * 0.45 + wDisc * 0.2 + wNormal * 0.65; ctx.filter = "blur(5px)";
            for (let pulse of wavePulses) { pulse.update(wThink, wDisc, wNormal); pulse.draw(ctx, center, time_step); }
            ctx.restore();

            if (wNormal + wThink > 0.001 && !transparentBackground) {
                let refractHaloBase = ctx.createRadialGradient(center.x, center.y, eye_radius * 0.85, center.x, center.y, eye_radius * 1.6);
                refractHaloBase.addColorStop(0.0, "rgba(255, 255, 255, 0.85)"); refractHaloBase.addColorStop(0.2, "rgba(215, 220, 235, 0.6)"); refractHaloBase.addColorStop(0.55, "rgba(60, 65, 75, 0.15)"); refractHaloBase.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wNormal + wThink; ctx.fillStyle = refractHaloBase; ctx.beginPath(); ctx.arc(center.x, center.y, base_radius * 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            if (wDisc > 0.001) {
                let refractHaloDisc = ctx.createRadialGradient(center.x, center.y, eye_radius * 0.85, center.x, center.y, eye_radius * 1.6);
                refractHaloDisc.addColorStop(0.0, "rgba(254, 202, 202, 0.85)"); refractHaloDisc.addColorStop(0.2, "rgba(220, 38, 38, 0.4)"); refractHaloDisc.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = refractHaloDisc; ctx.beginPath(); ctx.arc(center.x, center.y, base_radius * 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            ctx.filter = "blur(14px)";
            for (let b = 0; b < 6; b++) {
                let extraBlobAlpha = b < 4 ? 1.0 : wThink; if (extraBlobAlpha < 0.01) continue;
                let phase = b * (Math.PI * 2 / 6) + time_step * (wThink * 1.6 + wDisc * 0.15 + wNormal * 0.35);
                let bSizeW = base_radius * (0.75 + Math.sin(time_step * 0.3 + b) * 0.15); let bSizeH = base_radius * (0.35 + Math.cos(time_step * 0.25 + b) * 0.08);
                ctx.save(); ctx.translate(center.x + Math.cos(phase) * base_radius * 0.42, center.y + Math.sin(phase * 0.9) * base_radius * 0.42); ctx.rotate(phase + Math.sin(time_step * 0.4) * 0.4); ctx.globalAlpha = extraBlobAlpha;
                if (wNormal + wThink > 0.001 && !transparentBackground) {
                    let blobGradBase = ctx.createRadialGradient(0, 0, 0, 0, 0, bSizeW); blobGradBase.addColorStop(0.0, "rgba(255, 255, 255, 0.5)"); blobGradBase.addColorStop(0.35, "rgba(241, 245, 249, 0.25)"); blobGradBase.addColorStop(0.7, "rgba(148, 163, 184, 0.05)"); blobGradBase.addColorStop(1.0, "rgba(0, 0, 0, 0)");
                    ctx.save(); ctx.globalAlpha = extraBlobAlpha * (wNormal + wThink); ctx.fillStyle = blobGradBase; ctx.beginPath(); ctx.ellipse(0, 0, bSizeW, bSizeH, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
                }
                if (wDisc > 0.001) {
                    let blobGradDisc = ctx.createRadialGradient(0, 0, 0, 0, 0, bSizeW); blobGradDisc.addColorStop(0.0, "rgba(254, 226, 226, 0.25)"); blobGradDisc.addColorStop(0.4, "rgba(220, 38, 38, 0.08)"); blobGradDisc.addColorStop(1.0, "rgba(0, 0, 0, 0)");
                    ctx.save(); ctx.globalAlpha = extraBlobAlpha * wDisc; ctx.fillStyle = blobGradDisc; ctx.beginPath(); ctx.ellipse(0, 0, bSizeW, bSizeH, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
                }
                ctx.restore();
            }

            if (wNormal > 0.001 && !transparentBackground) {
                let chromeHighlightGrad = ctx.createRadialGradient(center.x - eye_radius * 0.65, center.y - eye_radius * 0.65, 0, center.x - eye_radius * 0.65, center.y - eye_radius * 0.65, base_radius * 0.5);
                chromeHighlightGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.45)"); chromeHighlightGrad.addColorStop(0.5, "rgba(226, 232, 240, 0.12)"); chromeHighlightGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
                ctx.save(); ctx.globalAlpha = wNormal; ctx.fillStyle = chromeHighlightGrad; ctx.beginPath(); ctx.arc(center.x - eye_radius * 0.65, center.y - eye_radius * 0.65, base_radius * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            ctx.filter = "none";
            let sunX = center.x + Math.sin(time_step * 0.4) * base_radius * 0.45; let sunY = center.y + Math.cos(time_step * 0.35) * base_radius * 0.45;
            if (wNormal + wThink > 0.001 && !transparentBackground) {
                let sunSpecBase = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, base_radius * 0.7);
                sunSpecBase.addColorStop(0.0, "#ffffff"); sunSpecBase.addColorStop(0.1, "rgba(255, 255, 255, 0.85)"); sunSpecBase.addColorStop(0.3, "rgba(241, 245, 249, 0.35)"); sunSpecBase.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wNormal + wThink; ctx.fillStyle = sunSpecBase; ctx.beginPath(); ctx.arc(center.x, center.y, base_radius * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            if (wDisc > 0.001) {
                let sunSpecDisc = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, base_radius * 0.7);
                sunSpecDisc.addColorStop(0.0, "#ffffff"); sunSpecDisc.addColorStop(0.12, "#ef4444"); sunSpecDisc.addColorStop(1.0, "rgba(0,0,0,0)");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = sunSpecDisc; ctx.beginPath(); ctx.arc(center.x, center.y, base_radius * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            if (wNormal + wThink > 0.001 && !transparentBackground) {
                let edgeRimBase = ctx.createRadialGradient(center.x, center.y, base_radius * 0.82, center.x, center.y, base_radius * 1.45);
                edgeRimBase.addColorStop(0, "rgba(0,0,0,0)"); edgeRimBase.addColorStop(0.94, "rgba(255, 255, 255, 0.45)"); edgeRimBase.addColorStop(1.0, "rgba(255, 255, 255, 0.85)");
                ctx.save(); ctx.globalAlpha = wNormal + wThink; ctx.fillStyle = edgeRimBase; ctx.beginPath(); ctx.arc(center.x, center.y, base_radius * 1.45, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            if (wDisc > 0.001) {
                let edgeRimDisc = ctx.createRadialGradient(center.x, center.y, base_radius * 0.82, center.x, center.y, base_radius * 1.45);
                edgeRimDisc.addColorStop(0, "rgba(0,0,0,0)"); edgeRimDisc.addColorStop(0.88, "rgba(220, 38, 38, 0.1)"); edgeRimDisc.addColorStop(1.0, "rgba(255, 255, 255, 0.6)");
                ctx.save(); ctx.globalAlpha = wDisc; ctx.fillStyle = edgeRimDisc; ctx.beginPath(); ctx.arc(center.x, center.y, base_radius * 1.45, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }

            let phase1 = (time_step * (wNormal * 0.08 + wDisc * 0.08 - wThink * 0.1)) % 1.0; if (phase1 < 0) phase1 += 1.0;
            ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(phase1 * Math.PI) * 0.75; 
            const matrix1 = new DOMMatrix(); matrix1.translateSelf(center.x, center.y); matrix1.scaleSelf(0.35 + phase1 * 1.45, 0.35 + phase1 * 1.45); matrix1.rotateSelf(time_step * (wThink * 1.5 + (1 - wThink) * 1.0)); matrix1.translateSelf(-center.x, -center.y);
            const pat1 = ctx.createPattern(liquidNoiseCanvas, 'repeat'); pat1.setTransform(matrix1); ctx.fillStyle = pat1; ctx.fillRect(center.x - base_radius * 2.5, center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();

            let phase2 = (time_step * (wNormal * 0.08 + wDisc * 0.08 - wThink * 0.1) + 0.5) % 1.0; if (phase2 < 0) phase2 += 1.0;
            ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(phase2 * Math.PI) * 0.65; 
            const matrix2 = new DOMMatrix(); matrix2.translateSelf(center.x, center.y); matrix2.scaleSelf(0.35 + phase2 * 1.45, 0.35 + phase2 * 1.45); matrix2.rotateSelf(time_step * (wThink * -1.0 + (1 - wThink) * -0.8)); matrix2.translateSelf(-center.x, -center.y);
            const pat2 = ctx.createPattern(liquidNoiseCanvas2, 'repeat'); pat2.setTransform(matrix2); ctx.fillStyle = pat2; ctx.fillRect(center.x - base_radius * 2.5, center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();

            ctx.restore();
            ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
            for (let i = 0; i < n; i++) { let p1 = points[(i + 1) % n]; let p2 = points[(i + 2) % n]; ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2); }
            ctx.strokeStyle = `rgba(${Math.round(220 * wDisc + 255 * (1 - wDisc))}, ${Math.round(38 * wDisc + 255 * (1 - wDisc))}, ${Math.round(38 * wDisc + 255 * (1 - wDisc))}, 0.35)`; ctx.lineWidth = 1.0; ctx.stroke();

            ctx.restore();
            ctx.save(); ctx.beginPath(); ctx.ellipse(eye_center.x, eye_center.y, eye_radius, eye_radius * eye_scale_y, 0, 0, Math.PI * 2); ctx.clip(); 

            let scleraGrad = ctx.createRadialGradient(eye_center.x, eye_center.y, eye_radius * 0.4, eye_center.x, eye_center.y, eye_radius);
            if (transparentBackground) {
                scleraGrad.addColorStop(0.0, "rgba(45, 50, 60, 0.55)"); scleraGrad.addColorStop(0.65, `rgba(35, ${40 - Math.floor(fatigue * 20)}, ${45 - Math.floor(fatigue * 25)}, 0.45)`);
            } else {
                scleraGrad.addColorStop(0.0, "#fafafc"); scleraGrad.addColorStop(0.65, `rgb(250, ${235 - Math.floor(fatigue * 125)}, ${235 - Math.floor(fatigue * 125)})`);
            }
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
                                        if (typeof isIncognito !== 'undefined' && isIncognito && typeof isAiConnected !== 'undefined' && isAiConnected) {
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

            if (false) {
                ctx.save(); ctx.globalAlpha = 0.20; ctx.globalCompositeOperation = "screen"; 
                ctx.translate(eye_center.x + (parallaxX * 0.25), eye_center.y + (parallaxY * 0.25)); ctx.scale(-1, 1);
                ctx.drawImage(videoElement, -eye_radius * 1.1, -eye_radius * 1.1, eye_radius * 2.2, eye_radius * 2.2); ctx.restore();
            }
            ctx.restore(); ctx.restore();

            if (animatedNoise && whiteNoiseTiles.length > 0) {
                noiseTick++;
                if (noiseTick % 2 === 0) {
                    noiseFrame = (noiseFrame + 1) % whiteNoiseTiles.length;
                }
                ctx.save();
                ctx.beginPath();
                ctx.arc(center.x, center.y, base_radius * 1.5, 0, Math.PI * 2);
                ctx.clip();
                ctx.globalCompositeOperation = 'overlay';
                ctx.globalAlpha = 0.28 + Math.sin(time_step * 2.5) * 0.06;
                const noisePat = ctx.createPattern(whiteNoiseTiles[noiseFrame], 'repeat');
                if (noisePat) {
                    const matrix = new DOMMatrix();
                    matrix.translateSelf((noiseTick * 0.4) % tileSize, (noiseTick * 0.3) % tileSize);
                    noisePat.setTransform(matrix);
                    ctx.fillStyle = noisePat;
                    ctx.fillRect(0, 0, size, size);
                }
                ctx.restore();
            }

            animationFrameRef.current = requestAnimationFrame(render);
        };
        render();

        return () => {
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
            if (fatigueIntervalRef.current) clearInterval(fatigueIntervalRef.current);
            if (eyeModeChannelRef.current) eyeModeChannelRef.current.close();
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('ai-thinking', handleAiThinking);
        };
    }, [size, liquidScale, animatedNoise, transparentBackground]);

    return (
        <canvas
            ref={canvasRef}
            width={size}
            height={size}
            style={{ width: '100%', height: 'auto', display: 'block', ...style }}
            className={className}
        />
    );
}
