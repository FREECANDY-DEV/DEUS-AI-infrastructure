/*
 * DeusLiquidEye - standalone renderer for the main page's liquid eye avatar.
 * Ported from index.html's drawSingleEye (normal + thinking modes) so other
 * pages can show the exact same living avatar on any <canvas class="mini-eye-canvas">.
 *
 * Usage:
 *   <canvas class="mini-eye-canvas" width="512" height="512"></canvas>
 *   <script src="deus_liquid_eye.js"></script>
 *   DeusLiquidEye.setMode('thinking' | 'normal')  // optional state control
 */
(function () {
    const size = 512;
    const liquidScale = 0.24;
    const n = 90;
    const base_radius = size * liquidScale;
    const angles = Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n);
    const radii = Array(n).fill(base_radius);
    const velocities = Array(n).fill(0.0);
    const center = { x: size / 2, y: size / 2 };

    const k = 0.018;
    const neighbor_k = 0.08;
    const damping = 0.22;

    const eye_radius = Math.max(40, size * 0.10);
    const iris_radius = Math.max(24, eye_radius * 0.55);
    const pupil_radius = Math.max(10, iris_radius * 0.40);

    let time_step = 0.0;
    let blink_timer = Math.random() * 3 + 2;
    let blink_progress = 0.0;
    let blink_state = "idle";
    let pupilScaleTarget = 1.0, pupilScaleCurrent = 1.0, pupilTimer = 0.5;

    let currentMode = "normal";
    let previousMode = "normal";
    let modeBlendT = 1.0;

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    window.addEventListener('pointermove', (e) => { mouseX = e.clientX; mouseY = e.clientY; });

    // --- Liquid noise texture (same generation as main page) ---
    const makeNoiseCanvas = () => {
        const cv = document.createElement('canvas');
        cv.width = 512; cv.height = 512;
        const c = cv.getContext('2d');
        c.fillStyle = '#808080';
        c.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 1200; i++) {
            let x = Math.random() * 512, y = Math.random() * 512;
            let length = 40 + Math.random() * 80;
            let width = 3 + Math.random() * 12;
            let alpha = 0.05 + Math.random() * 0.12;
            let colorVal = Math.random() > 0.45 ? 255 : 0;
            c.strokeStyle = `rgba(${colorVal}, ${colorVal}, ${colorVal}, ${alpha})`;
            c.lineWidth = width; c.lineCap = 'round';
            let cp1x = x + length * 0.33, cp1y = y + Math.sin(i * 0.1) * 16;
            let cp2x = x + length * 0.66, cp2y = y - Math.sin(i * 0.1) * 16;
            let destX = x + length, destY = y + Math.cos(i * 0.1) * 6;
            c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, destX, destY); c.stroke();
            c.beginPath(); c.moveTo(x - 512, y); c.bezierCurveTo(cp1x - 512, cp1y, cp2x - 512, cp2y, destX - 512, destY); c.stroke();
            c.beginPath(); c.moveTo(x, y - 512); c.bezierCurveTo(cp1x, cp1y - 512, cp2x, cp2y - 512, destX, destY - 512); c.stroke();
        }
        const blur = document.createElement('canvas');
        blur.width = 512; blur.height = 512;
        const bc = blur.getContext('2d');
        bc.filter = 'blur(6px)';
        bc.drawImage(cv, 0, 0);
        c.clearRect(0, 0, 512, 512);
        c.drawImage(blur, 0, 0);
        return cv;
    };
    const liquidNoiseCanvas = makeNoiseCanvas();
    const liquidNoiseCanvas2 = makeNoiseCanvas();

    const get_surface_radius = (angle) => {
        let normalized = (angle % (2 * Math.PI)) / (2 * Math.PI);
        if (normalized < 0) normalized += 1;
        return Math.max(base_radius * 0.7, radii[Math.floor(normalized * n) % n]);
    };

    const update = (wNormal, wThink) => {
        time_step += wThink * 0.08 + wNormal * 0.025;

        if (blink_state === "idle") {
            blink_timer -= 0.025; if (blink_timer <= 0) blink_state = "closing";
        } else if (blink_state === "closing") {
            blink_progress += 0.35; if (blink_progress >= 1.0) { blink_progress = 1.0; blink_state = "opening"; }
        } else if (blink_state === "opening") {
            blink_progress -= 0.20; if (blink_progress <= 0.0) { blink_progress = 0.0; blink_state = "idle"; blink_timer = Math.random() * (4.0 + wThink * 2.0) + 1.5; }
        }

        pupilTimer -= 0.016;
        if (pupilTimer <= 0) {
            if (Math.random() < 0.35) { pupilScaleTarget = 0.70 + Math.random() * 0.55; pupilTimer = Math.random() * 2.0 + 0.6; }
            else { pupilScaleTarget = 0.90 + Math.random() * 0.20; pupilTimer = Math.random() * 0.8 + 0.3; }
        }
        pupilScaleCurrent += (pupilScaleTarget - pupilScaleCurrent) * 0.06;

        for (let i = 0; i < n; i++) {
            let r = radii[i];
            let force = -k * (r - base_radius) + neighbor_k * (radii[(i - 1 + n) % n] + radii[(i + 1) % n] - 2 * r);
            const angle = angles[i];
            force += wThink * (Math.sin(angle * 4 - time_step * 12.0) * 0.8 + Math.sin(angle * 7 + time_step * 5) * 0.25)
                   + wNormal * (Math.sin(time_step * 0.9 + angle * 2.2) * 0.18 + Math.sin(time_step * 1.4 - angle * 4.1 + 1.4) * 0.12 + Math.cos(time_step * 0.5 + angle * 1.4) * 0.14);
            force += -damping * velocities[i];
            velocities[i] += force; radii[i] += velocities[i];
            if (radii[i] < base_radius * 0.5) { radii[i] = base_radius * 0.5; velocities[i] *= -0.3; }
            if (radii[i] > base_radius * 1.9) { radii[i] = base_radius * 1.9; velocities[i] *= -0.3; }
        }
    };

    const drawEye = (ctx, canvasEl, wNormal, wThink) => {
        const rect = canvasEl.getBoundingClientRect();
        let mx = size / 2, my = size / 2;
        if (rect.width > 0 && rect.height > 0) {
            mx = (mouseX - rect.left) * (size / rect.width);
            my = (mouseY - rect.top) * (size / rect.height);
        }

        const eye_center = center;
        const liquid_center = center;
        const eye_scale_y = Math.max(0.01, 1.0 - blink_progress);
        const dynamicPupilRadius = pupil_radius * (wNormal * (pupilScaleCurrent + Math.sin(time_step * 10.0) * 0.015) + wThink * ((pupilScaleCurrent * 0.8) + Math.sin(time_step * 15.0) * 0.04));

        ctx.clearRect(0, 0, size, size);
        ctx.save();

        let dx = mx - center.x, dy = my - center.y;
        let iris_dist = Math.min(Math.hypot(dx, dy) * 0.05, eye_radius - iris_radius - 2);
        let iris_center = { x: center.x + Math.cos(Math.atan2(dy, dx)) * iris_dist, y: center.y + Math.sin(Math.atan2(dy, dx)) * iris_dist };
        let pupil_center = { x: iris_center.x, y: iris_center.y };

        // --- Liquid blob ---
        let points = [];
        for (let i = 0; i < n; i++) {
            points.push({ x: liquid_center.x + radii[i] * Math.cos(angles[i]), y: liquid_center.y + radii[i] * Math.sin(angles[i]) });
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

        let refractHaloBase = ctx.createRadialGradient(liquid_center.x, liquid_center.y, eye_radius * 0.85, liquid_center.x, liquid_center.y, eye_radius * 1.6);
        refractHaloBase.addColorStop(0.0, "rgba(255, 255, 255, 0.85)"); refractHaloBase.addColorStop(0.2, "rgba(215, 220, 235, 0.6)"); refractHaloBase.addColorStop(0.55, "rgba(60, 65, 75, 0.15)"); refractHaloBase.addColorStop(1.0, "rgba(0,0,0,0)");
        ctx.save(); ctx.fillStyle = refractHaloBase; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();

        if (wNormal > 0.001) {
            ctx.save(); ctx.filter = "blur(14px)";
            let chromeHighlightGrad = ctx.createRadialGradient(liquid_center.x - eye_radius * 0.65, liquid_center.y - eye_radius * 0.65, 0, liquid_center.x - eye_radius * 0.65, liquid_center.y - eye_radius * 0.65, base_radius * 0.5);
            chromeHighlightGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.45)"); chromeHighlightGrad.addColorStop(0.5, "rgba(226, 232, 240, 0.12)"); chromeHighlightGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
            ctx.globalAlpha = wNormal; ctx.fillStyle = chromeHighlightGrad; ctx.beginPath(); ctx.arc(liquid_center.x - eye_radius * 0.65, liquid_center.y - eye_radius * 0.65, base_radius * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }

        let sunX = liquid_center.x + Math.sin(time_step * 0.4) * base_radius * 0.45;
        let sunY = liquid_center.y + Math.cos(time_step * 0.35) * base_radius * 0.45;
        let sunSpecBase = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, base_radius * 0.7);
        sunSpecBase.addColorStop(0.0, "#ffffff"); sunSpecBase.addColorStop(0.1, "rgba(255, 255, 255, 0.85)"); sunSpecBase.addColorStop(0.3, "rgba(241, 245, 249, 0.35)"); sunSpecBase.addColorStop(1.0, "rgba(0,0,0,0)");
        ctx.save(); ctx.fillStyle = sunSpecBase; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();

        let edgeRimBase = ctx.createRadialGradient(liquid_center.x, liquid_center.y, base_radius * 0.82, liquid_center.x, liquid_center.y, base_radius * 1.45);
        edgeRimBase.addColorStop(0, "rgba(0,0,0,0)"); edgeRimBase.addColorStop(0.94, "rgba(255, 255, 255, 0.45)"); edgeRimBase.addColorStop(1.0, "rgba(255, 255, 255, 0.85)");
        ctx.save(); ctx.fillStyle = edgeRimBase; ctx.beginPath(); ctx.arc(liquid_center.x, liquid_center.y, base_radius * 1.45, 0, Math.PI * 2); ctx.fill(); ctx.restore();

        // Flowing liquid noise overlays
        let phase1 = (time_step * (wNormal * 0.08 - wThink * 0.1)) % 1.0; if (phase1 < 0) phase1 += 1.0;
        ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(phase1 * Math.PI) * 0.75;
        const matrix1 = new DOMMatrix(); matrix1.translateSelf(liquid_center.x, liquid_center.y); matrix1.scaleSelf(0.35 + phase1 * 1.45, 0.35 + phase1 * 1.45); matrix1.rotateSelf(time_step * (wThink * 1.5 + (1 - wThink) * 1.0)); matrix1.translateSelf(-liquid_center.x, -liquid_center.y);
        const pat1 = ctx.createPattern(liquidNoiseCanvas, 'repeat'); pat1.setTransform(matrix1); ctx.fillStyle = pat1; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();

        let phase2 = (time_step * (wNormal * 0.08 - wThink * 0.1) + 0.5) % 1.0; if (phase2 < 0) phase2 += 1.0;
        ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.sin(phase2 * Math.PI) * 0.65;
        const matrix2 = new DOMMatrix(); matrix2.translateSelf(liquid_center.x, liquid_center.y); matrix2.scaleSelf(0.35 + phase2 * 1.45, 0.35 + phase2 * 1.45); matrix2.rotateSelf(time_step * (wThink * -1.0 + (1 - wThink) * -0.8)); matrix2.translateSelf(-liquid_center.x, -liquid_center.y);
        const pat2 = ctx.createPattern(liquidNoiseCanvas2, 'repeat'); pat2.setTransform(matrix2); ctx.fillStyle = pat2; ctx.fillRect(liquid_center.x - base_radius * 2.5, liquid_center.y - base_radius * 2.5, base_radius * 5, base_radius * 5); ctx.restore();

        ctx.restore(); // un-clip blob

        // Blob outline
        ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
        for (let i = 0; i < n; i++) { let p1 = points[(i + 1) % n]; let p2 = points[(i + 2) % n]; ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2); }
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)"; ctx.lineWidth = 1.0; ctx.stroke();

        // --- Eyeball ---
        ctx.save(); ctx.beginPath(); ctx.ellipse(eye_center.x, eye_center.y, eye_radius, eye_radius * eye_scale_y, 0, 0, Math.PI * 2); ctx.clip();

        let scleraGrad = ctx.createRadialGradient(eye_center.x, eye_center.y, eye_radius * 0.4, eye_center.x, eye_center.y, eye_radius);
        scleraGrad.addColorStop(0.0, "#fafafc"); scleraGrad.addColorStop(0.65, "rgb(250, 235, 235)");
        scleraGrad.addColorStop(0.85, "rgb(100, 40, 40)"); scleraGrad.addColorStop(1.0, "rgb(120, 10, 10)");
        ctx.fillStyle = scleraGrad; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

        let rimGrad = ctx.createRadialGradient(eye_center.x, eye_center.y, eye_radius * 0.7, eye_center.x, eye_center.y, eye_radius);
        rimGrad.addColorStop(0.0, "rgba(0,0,0,0)"); rimGrad.addColorStop(0.85, "rgba(150, 20, 20, 0.18)"); rimGrad.addColorStop(1.0, "rgba(15, 23, 42, 0.45)");
        ctx.fillStyle = rimGrad; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

        let topEyelidShadow = ctx.createLinearGradient(eye_center.x, eye_center.y - eye_radius * eye_scale_y, eye_center.x, eye_center.y - eye_radius * eye_scale_y * 0.35);
        topEyelidShadow.addColorStop(0.0, "rgba(0, 0, 0, 0.55)"); topEyelidShadow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = topEyelidShadow; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

        let bottomEyelidShadow = ctx.createLinearGradient(eye_center.x, eye_center.y + eye_radius * eye_scale_y, eye_center.x, eye_center.y + eye_radius * eye_scale_y * 0.4);
        bottomEyelidShadow.addColorStop(0.0, "rgba(0, 0, 0, 0.4)"); bottomEyelidShadow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = bottomEyelidShadow; ctx.beginPath(); ctx.arc(eye_center.x, eye_center.y, eye_radius, 0, Math.PI * 2); ctx.fill();

        // --- Iris ---
        ctx.save(); ctx.beginPath(); ctx.arc(iris_center.x, iris_center.y, iris_radius, 0, Math.PI * 2); ctx.clip();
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
        ctx.restore(); // un-clip iris

        // Pupil
        ctx.beginPath(); ctx.arc(pupil_center.x, pupil_center.y, dynamicPupilRadius, 0, Math.PI * 2); ctx.fillStyle = "black"; ctx.fill();

        // Thinking spinner
        if (wThink > 0.001) {
            let spin_angle = time_step * 5.0;
            ctx.save(); ctx.globalAlpha = wThink; ctx.beginPath(); ctx.ellipse(pupil_center.x, pupil_center.y, dynamicPupilRadius * 0.9, dynamicPupilRadius * 0.9, 0, spin_angle, spin_angle + Math.PI * 1.4); ctx.strokeStyle = "rgba(147, 197, 253, 0.85)"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); ctx.restore();
        }

        // Top glare
        let topGlare = ctx.createRadialGradient(eye_center.x - eye_radius * 0.3, eye_center.y - eye_radius * 0.3, 0, eye_center.x - eye_radius * 0.3, eye_center.y - eye_radius * 0.3, eye_radius * 0.5);
        topGlare.addColorStop(0.0, "rgba(255,255,255,0.88)"); topGlare.addColorStop(1.0, "rgba(255,255,255,0)");
        ctx.beginPath(); ctx.ellipse(eye_center.x - eye_radius * 0.25, eye_center.y - eye_radius * 0.25, eye_radius * 0.4, eye_radius * 0.25, 0, 0, 2 * Math.PI); ctx.fillStyle = topGlare; ctx.fill();

        ctx.restore(); // un-clip eyeball
        ctx.restore();
    };

    const loop = () => {
        const canvases = document.querySelectorAll('canvas.mini-eye-canvas');
        if (canvases.length > 0) {
            if (modeBlendT < 1.0) modeBlendT = Math.min(1.0, modeBlendT + 0.05);
            let easeT = modeBlendT < 0.5 ? 4 * Math.pow(modeBlendT, 3) : 1 - Math.pow(-2 * modeBlendT + 2, 3) / 2;
            const is_thinking = currentMode === "thinking";
            const wThink = (previousMode === "thinking" ? 1 : 0) * (1 - easeT) + (is_thinking ? 1 : 0) * easeT;
            const wNormal = 1 - wThink;

            update(wNormal, wThink);
            canvases.forEach(c => {
                if (c.width !== size) { c.width = size; c.height = size; }
                drawEye(c.getContext('2d'), c, wNormal, wThink);
            });
        }
        requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    window.DeusLiquidEye = {
        setMode(mode) {
            if (mode !== currentMode) {
                previousMode = currentMode;
                currentMode = mode === 'thinking' ? 'thinking' : 'normal';
                modeBlendT = 0.0;
            }
        }
    };
})();
