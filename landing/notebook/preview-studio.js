/**
 * Preview Design Studio — free draw, text, shapes, images on note preview.
 */
(function () {
    const uid = () => 'pd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

    let opts = {};
    let scrollEl, contentEl, canvasEl, objectsEl, toolbarEl;
    let ctx;
    let noteId = null;
    let tool = 'select';
    let color = '#58a6ff';
    let size = 3;
    let layerVisible = true;
    let strokes = [];
    let objects = [];
    let history = [];
    let historyIdx = -1;
    let drawing = false;
    let currentStroke = null;
    let shapeDraft = null;
    let selectedId = null;
    let designModeOpen = false;
    let toggleBtn = null;
    let studioEl = null;

    const cloneDesign = () => ({
        version: 1,
        strokes: JSON.parse(JSON.stringify(strokes)),
        objects: JSON.parse(JSON.stringify(objects))
    });

    const pushHistory = () => {
        history = history.slice(0, historyIdx + 1);
        history.push(cloneDesign());
        if (history.length > 40) history.shift();
        historyIdx = history.length - 1;
    };

    const applyDesign = (design) => {
        strokes = design?.strokes ? JSON.parse(JSON.stringify(design.strokes)) : [];
        objects = design?.objects ? JSON.parse(JSON.stringify(design.objects)) : [];
        selectedId = null;
        redrawCanvas();
        renderObjects();
        syncLayout();
    };

    const notifyChange = () => {
        if (typeof opts.onChange === 'function') opts.onChange(exportDesign());
    };

    const commitChange = () => {
        pushHistory();
        notifyChange();
    };

    const exportDesign = () => ({ version: 1, strokes, objects });

    const setDesignModeOpen = (open) => {
        designModeOpen = !!open;
        studioEl?.classList.toggle('preview-studio--design', designModeOpen);
        studioEl?.classList.toggle('preview-studio--browse', !designModeOpen);
        toolbarEl?.classList.toggle('is-collapsed', !designModeOpen);
        toggleBtn?.classList.toggle('active', designModeOpen);
        toggleBtn?.setAttribute('aria-expanded', designModeOpen ? 'true' : 'false');
        if (toggleBtn) {
            const labelEl = toggleBtn.querySelector('.preview-design-toggle-label');
            if (labelEl) labelEl.textContent = designModeOpen ? 'Done' : 'Edit';
        }

        if (!designModeOpen) {
            drawing = false;
            currentStroke = null;
            shapeDraft = null;
            dragState = null;
            selectedId = null;
            canvasEl?.classList.remove('is-drawing');
            objectsEl?.classList.remove('is-placing');
            contentEl?.classList.remove('tool-select');
            if (canvasEl) canvasEl.style.pointerEvents = 'none';
            if (objectsEl) objectsEl.style.pointerEvents = 'none';
        } else {
            setTool(tool || 'select');
        }
    };

    const toggleDesignMode = () => setDesignModeOpen(!designModeOpen);

    const setTool = (next) => {
        if (!designModeOpen) {
            tool = 'select';
            toolbarEl?.querySelectorAll('[data-tool]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tool === 'select');
            });
            canvasEl?.classList.remove('is-drawing');
            objectsEl?.classList.remove('is-placing');
            contentEl?.classList.remove('tool-select');
            if (canvasEl) canvasEl.style.pointerEvents = 'none';
            if (objectsEl) objectsEl.style.pointerEvents = 'none';
            return;
        }
        tool = next;
        toolbarEl?.querySelectorAll('[data-tool]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tool === tool);
        });
        canvasEl?.classList.toggle('is-drawing', ['pen', 'highlighter', 'eraser', 'rect', 'ellipse', 'arrow', 'line'].includes(tool));
        objectsEl?.classList.toggle('is-placing', ['text', 'sticky', 'image'].includes(tool));
        contentEl?.classList.toggle('tool-select', tool === 'select');
    };

    const getCanvasPoint = (e) => {
        const rect = canvasEl.getBoundingClientRect();
        const scaleX = canvasEl.width / rect.width;
        const scaleY = canvasEl.height / rect.height;
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY
        };
    };

    const drawStroke = (stroke) => {
        if (!ctx || !stroke?.points?.length) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = stroke.width || 3;
        if (stroke.tool === 'highlighter') {
            ctx.globalAlpha = 0.35;
            ctx.strokeStyle = stroke.color || '#facc15';
            ctx.lineWidth = Math.max(stroke.width || 3, 10);
        } else if (stroke.tool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = stroke.color || '#58a6ff';
        }
        ctx.beginPath();
        stroke.points.forEach((p, i) => {
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
        });
        ctx.stroke();
        ctx.restore();
    };

    const redrawCanvas = () => {
        if (!ctx || !canvasEl) return;
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        strokes.forEach(drawStroke);
        if (currentStroke) drawStroke(currentStroke);
    };

    const eraseAt = (x, y) => {
        const radius = Math.max(size * 3, 12);
        strokes = strokes.filter(stroke => {
            return !stroke.points.some(p => Math.hypot(p[0] - x, p[1] - y) < radius);
        });
    };

    const syncLayout = () => {
        if (!contentEl || !canvasEl || !objectsEl) return;
        const h = Math.max(contentEl.scrollHeight, scrollEl?.clientHeight || 0, 480);
        const w = contentEl.clientWidth || scrollEl?.clientWidth || 800;
        contentEl.style.minHeight = h + 'px';
        canvasEl.width = w;
        canvasEl.height = h;
        canvasEl.style.width = w + 'px';
        canvasEl.style.height = h + 'px';
        objectsEl.style.width = w + 'px';
        objectsEl.style.height = h + 'px';
        redrawCanvas();
    };

    const removeObjectEl = (id) => {
        objectsEl?.querySelector(`[data-id="${id}"]`)?.remove();
    };

    const renderObject = (obj) => {
        removeObjectEl(obj.id);
        const el = document.createElement('div');
        el.className = 'preview-object';
        el.dataset.id = obj.id;
        el.style.left = obj.x + 'px';
        el.style.top = obj.y + 'px';
        if (obj.w) el.style.width = obj.w + 'px';
        if (obj.h) el.style.height = obj.h + 'px';
        if (obj.rotation) el.style.transform = `rotate(${obj.rotation}deg)`;
        el.classList.toggle('selected', obj.id === selectedId);

        if (obj.type === 'text') {
            el.classList.add('preview-object-text');
            el.contentEditable = tool === 'select' ? 'true' : 'false';
            el.spellcheck = false;
            el.textContent = obj.text || 'Text';
            el.style.color = obj.color || '#fff';
            el.style.fontSize = (obj.fontSize || 18) + 'px';
            el.style.fontWeight = obj.bold ? '700' : '500';
            el.addEventListener('input', () => {
                obj.text = el.textContent;
                notifyChange();
            });
        } else if (obj.type === 'sticky') {
            el.classList.add('preview-object-sticky');
            el.style.background = obj.color || 'rgba(250, 204, 21, 0.92)';
            el.innerHTML = `<div class="preview-sticky-body" contenteditable="${tool === 'select'}" spellcheck="false">${obj.text || 'Note'}</div>`;
            const body = el.querySelector('.preview-sticky-body');
            body.addEventListener('input', () => {
                obj.text = body.textContent;
                notifyChange();
            });
        } else if (obj.type === 'image') {
            el.classList.add('preview-object-image');
            const img = document.createElement('img');
            img.src = obj.src;
            img.alt = obj.alt || 'Preview image';
            img.draggable = false;
            el.appendChild(img);
        } else if (obj.type === 'shape') {
            el.classList.add('preview-object-shape');
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('width', '100%');
            svg.setAttribute('height', '100%');
            svg.setAttribute('viewBox', `0 0 ${obj.w || 100} ${obj.h || 100}`);
            const stroke = obj.color || '#58a6ff';
            const sw = obj.width || 2;
            if (obj.shape === 'rect') {
                const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                r.setAttribute('x', sw); r.setAttribute('y', sw);
                r.setAttribute('width', (obj.w || 100) - sw * 2);
                r.setAttribute('height', (obj.h || 100) - sw * 2);
                r.setAttribute('fill', obj.fill || 'none');
                r.setAttribute('stroke', stroke);
                r.setAttribute('stroke-width', sw);
                r.setAttribute('rx', '6');
                svg.appendChild(r);
            } else if (obj.shape === 'ellipse') {
                const e = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
                e.setAttribute('cx', (obj.w || 100) / 2);
                e.setAttribute('cy', (obj.h || 100) / 2);
                e.setAttribute('rx', (obj.w || 100) / 2 - sw);
                e.setAttribute('ry', (obj.h || 100) / 2 - sw);
                e.setAttribute('fill', obj.fill || 'none');
                e.setAttribute('stroke', stroke);
                e.setAttribute('stroke-width', sw);
                svg.appendChild(e);
            } else if (obj.shape === 'line' || obj.shape === 'arrow') {
                const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                l.setAttribute('x1', 0); l.setAttribute('y1', obj.h || 100);
                l.setAttribute('x2', obj.w || 100); l.setAttribute('y2', 0);
                l.setAttribute('stroke', stroke);
                l.setAttribute('stroke-width', sw);
                l.setAttribute('stroke-linecap', 'round');
                svg.appendChild(l);
                if (obj.shape === 'arrow') {
                    const head = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                    const w = obj.w || 100, h = obj.h || 100;
                    head.setAttribute('points', `${w},0 ${w - 12},8 ${w - 8},0`);
                    head.setAttribute('fill', stroke);
                    svg.appendChild(head);
                }
            }
            el.appendChild(svg);
        }

        if (tool === 'select') {
            el.addEventListener('pointerdown', (e) => {
                if (e.target.closest('.preview-object-delete')) return;
                e.stopPropagation();
                selectedId = obj.id;
                renderObjects();
                dragState = {
                    id: obj.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: obj.x,
                    origY: obj.y
                };
                el.setPointerCapture(e.pointerId);
            });
            el.addEventListener('pointermove', (e) => {
                if (!dragState || dragState.id !== obj.id) return;
                obj.x = dragState.origX + (e.clientX - dragState.startX);
                obj.y = dragState.origY + (e.clientY - dragState.startY);
                el.style.left = obj.x + 'px';
                el.style.top = obj.y + 'px';
            });
            el.addEventListener('pointerup', () => {
                if (dragState?.id === obj.id) {
                    dragState = null;
                    commitChange();
                }
            });

            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'preview-object-delete';
            del.title = 'Remove';
            del.textContent = '×';
            del.onclick = (e) => {
                e.stopPropagation();
                objects = objects.filter(o => o.id !== obj.id);
                if (selectedId === obj.id) selectedId = null;
                commitChange();
                renderObjects();
            };
            el.appendChild(del);
        }

        objectsEl.appendChild(el);
    };

    const renderObjects = () => {
        if (!objectsEl) return;
        objectsEl.innerHTML = '';
        objects.forEach(renderObject);
    };

    const addTextObject = (x, y, text = 'New text') => {
        const obj = {
            id: uid(), type: 'text', x: x - 40, y: y - 12,
            text, color, fontSize: Math.max(14, size * 5), w: 180
        };
        objects.push(obj);
        commitChange();
        renderObjects();
        setTool('select');
    };

    const addStickyObject = (x, y, text = 'Sticky note') => {
        objects.push({
            id: uid(), type: 'sticky', x: x - 70, y: y - 40,
            text, color: 'rgba(250, 204, 21, 0.92)', w: 140, h: 110
        });
        commitChange();
        renderObjects();
        setTool('select');
    };

    const addImageObject = (src, x, y, w = 200, h = 150) => {
        objects.push({ id: uid(), type: 'image', x, y, w, h, src, alt: 'Uploaded' });
        commitChange();
        renderObjects();
        setTool('select');
    };

    const addShapeObject = (shape, x, y, x2, y2) => {
        const left = Math.min(x, x2);
        const top = Math.min(y, y2);
        const w = Math.max(Math.abs(x2 - x), 20);
        const h = Math.max(Math.abs(y2 - y), 20);
        objects.push({
            id: uid(), type: 'shape', shape,
            x: left, y: top, w, h, color, width: size
        });
        commitChange();
        renderObjects();
    };

    const handleCanvasPointerDown = (e) => {
        if (!designModeOpen || !layerVisible) return;
        const p = getCanvasPoint(e);
        if (tool === 'pen' || tool === 'highlighter') {
            drawing = true;
            currentStroke = { tool, color, width: size, points: [[p.x, p.y]] };
            redrawCanvas();
            canvasEl.setPointerCapture(e.pointerId);
        } else if (tool === 'eraser') {
            drawing = true;
            eraseAt(p.x, p.y);
            redrawCanvas();
            canvasEl.setPointerCapture(e.pointerId);
        } else if (['rect', 'ellipse', 'arrow', 'line'].includes(tool)) {
            shapeDraft = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
            canvasEl.setPointerCapture(e.pointerId);
        } else if (tool === 'text') {
            addTextObject(p.x, p.y);
        } else if (tool === 'sticky') {
            addStickyObject(p.x, p.y);
        }
    };

    const handleCanvasPointerMove = (e) => {
        const p = getCanvasPoint(e);
        if (drawing && currentStroke) {
            currentStroke.points.push([p.x, p.y]);
            redrawCanvas();
        } else if (drawing && tool === 'eraser') {
            eraseAt(p.x, p.y);
            redrawCanvas();
        } else if (shapeDraft) {
            shapeDraft.x2 = p.x;
            shapeDraft.y2 = p.y;
            redrawCanvas();
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = size;
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(
                Math.min(shapeDraft.x1, shapeDraft.x2),
                Math.min(shapeDraft.y1, shapeDraft.y2),
                Math.abs(shapeDraft.x2 - shapeDraft.x1),
                Math.abs(shapeDraft.y2 - shapeDraft.y1)
            );
            ctx.restore();
        }
    };

    const handleCanvasPointerUp = () => {
        if (drawing && currentStroke) {
            strokes.push(currentStroke);
            currentStroke = null;
            drawing = false;
            commitChange();
            redrawCanvas();
        } else if (drawing && tool === 'eraser') {
            drawing = false;
            commitChange();
        } else if (shapeDraft) {
            addShapeObject(tool, shapeDraft.x1, shapeDraft.y1, shapeDraft.x2, shapeDraft.y2);
            shapeDraft = null;
            setTool('select');
        }
    };

    const pasteFromClipboard = async () => {
        if (!layerVisible || !noteId) return;
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                if (item.types.includes('image/png') || item.types.includes('image/jpeg')) {
                    const blob = await item.getType(item.types.find(t => t.startsWith('image/')));
                    const reader = new FileReader();
                    reader.onload = () => {
                        const rect = contentEl.getBoundingClientRect();
                        addImageObject(reader.result, rect.width / 2 - 100, 80, 200, 150);
                    };
                    reader.readAsDataURL(blob);
                    return;
                }
            }
        } catch (_) { /* fall through to text */ }
        try {
            const text = await navigator.clipboard.readText();
            if (text?.trim()) {
                const rect = contentEl.getBoundingClientRect();
                addTextObject(rect.width / 2, 120, text.trim().slice(0, 500));
            }
        } catch (_) {
            alert('Could not paste — allow clipboard access or use the text tool.');
        }
    };

    const loadImageFile = (file) => {
        if (!file || !file.type.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = () => {
            const rect = contentEl.getBoundingClientRect();
            addImageObject(reader.result, rect.width / 2 - 100, 80, 220, Math.min(280, 220));
        };
        reader.readAsDataURL(file);
    };

    const undo = () => {
        if (historyIdx <= 0) return;
        historyIdx--;
        applyDesign(history[historyIdx]);
        notifyChange();
    };

    const redo = () => {
        if (historyIdx >= history.length - 1) return;
        historyIdx++;
        applyDesign(history[historyIdx]);
        notifyChange();
    };

    const clearDesign = () => {
        if (!confirm('Clear all drawings and design objects on this page preview?')) return;
        strokes = [];
        objects = [];
        selectedId = null;
        commitChange();
        redrawCanvas();
        renderObjects();
    };

    const toggleLayer = () => {
        layerVisible = !layerVisible;
        document.getElementById('previewLayerToggle')?.classList.toggle('active', layerVisible);
        canvasEl.style.opacity = layerVisible ? '1' : '0';
        objectsEl.style.opacity = layerVisible ? '1' : '0';
        canvasEl.style.pointerEvents = layerVisible ? '' : 'none';
        objectsEl.style.pointerEvents = layerVisible ? '' : 'none';
    };

    const loadNote = (note) => {
        noteId = note?.id || null;
        history = [];
        historyIdx = -1;
        applyDesign(note?.previewDesign || { strokes: [], objects: [] });
        pushHistory();
    };

    const init = (options = {}) => {
        opts = options;
        scrollEl = document.getElementById('previewStudioScroll');
        contentEl = document.getElementById('previewStudioContent');
        canvasEl = document.getElementById('previewDrawCanvas');
        objectsEl = document.getElementById('previewObjectsLayer');
        toolbarEl = document.getElementById('previewStudioToolbar');
        studioEl = document.getElementById('previewStudio');
        toggleBtn = document.getElementById('previewDesignToggle');
        if (!canvasEl) return;
        ctx = canvasEl.getContext('2d');

        toggleBtn?.addEventListener('click', toggleDesignMode);
        setDesignModeOpen(false);

        toolbarEl?.querySelectorAll('[data-tool]').forEach(btn => {
            btn.addEventListener('click', () => setTool(btn.dataset.tool));
        });

        document.getElementById('previewDrawColor')?.addEventListener('input', (e) => { color = e.target.value; });
        document.getElementById('previewDrawSize')?.addEventListener('input', (e) => { size = parseInt(e.target.value, 10) || 3; });

        canvasEl.addEventListener('pointerdown', handleCanvasPointerDown);
        canvasEl.addEventListener('pointermove', handleCanvasPointerMove);
        canvasEl.addEventListener('pointerup', handleCanvasPointerUp);
        canvasEl.addEventListener('pointerleave', handleCanvasPointerUp);

        document.getElementById('previewUndoBtn')?.addEventListener('click', undo);
        document.getElementById('previewRedoBtn')?.addEventListener('click', redo);
        document.getElementById('previewClearBtn')?.addEventListener('click', clearDesign);
        document.getElementById('previewLayerToggle')?.addEventListener('click', toggleLayer);
        document.getElementById('previewPasteBtn')?.addEventListener('click', pasteFromClipboard);

        const imageInput = document.getElementById('previewImageInput');
        document.getElementById('previewImageBtn')?.addEventListener('click', () => imageInput?.click());
        imageInput?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (file) loadImageFile(file);
            e.target.value = '';
        });

        scrollEl?.addEventListener('paste', (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    e.preventDefault();
                    const file = item.getAsFile();
                    if (file) loadImageFile(file);
                    return;
                }
                if (item.type === 'text/plain') {
                    e.preventDefault();
                    item.getAsString((text) => {
                        if (text.trim()) {
                            const rect = contentEl.getBoundingClientRect();
                            addTextObject(rect.width / 2, scrollEl.scrollTop + 100, text.trim().slice(0, 800));
                        }
                    });
                    return;
                }
            }
        });

        if (typeof ResizeObserver !== 'undefined') {
            new ResizeObserver(() => syncLayout()).observe(contentEl);
        }
        window.addEventListener('resize', syncLayout);
    };

    window.PreviewStudio = {
        init,
        loadNote,
        exportDesign,
        syncLayout,
        redraw: redrawCanvas,
        toggleDesignMode,
        setDesignModeOpen,
        isDesignModeOpen: () => designModeOpen
    };
})();
