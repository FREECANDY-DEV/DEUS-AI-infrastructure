
        // Configure Marked.js for GitHub Flavored Markdown and Syntax Highlighting
        marked.setOptions({
            gfm: true,
            breaks: true,
            highlight: function(code, lang) {
                if (lang && hljs.getLanguage(lang)) {
                    try {
                        return hljs.highlight(code, { language: lang }).value;
                    } catch (err) {}
                }
                return hljs.highlightAuto(code).value;
            }
        });

        const NOTE_LINK_HOST = 'https://deus.local/note/';

        const slugifyHeading = (text) => (text || '')
            .toLowerCase()
            .replace(/`/g, '')
            .replace(/[^\w\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-');

        const normalizeNoteMarkdown = (content) => {
            if (!content || typeof content !== 'string') return content || '';
            let md = content;

            md = md.replace(/\\n/g, '\n');
            md = md.replace(/(?<=\w)nn(?=[A-Z#])/g, '\n\n');
            md = md.replace(/n(?=- )/g, '\n');
            md = md.replace(/n(?=##)/g, '\n');

            md = md.replace(/\[([^\]]*)\]\(link:([^)]+)\)/gi, (_, label, title) => {
                const t = title.trim();
                return `[${label || t}](note:${t})`;
            });
            md = md.replace(/(^|[^\]])\(link:([^)]+)\)/gi, (_, prefix, title) => {
                const t = title.trim();
                return `${prefix}[${t}](note:${t})`;
            });

            md = md.replace(/\]\((#[^)]+)\)/g, (_, anchor) => {
                let cleaned = anchor.replace(/^#+/, '').replace(/`/g, '').replace(/#+\)?$/g, '').trim();
                cleaned = cleaned.replace(/\(([^)]*)\)/g, ' $1 ');
                return `](#${slugifyHeading(cleaned)})`;
            });
            md = md.replace(/(\]\(#[^)]+\))#+\)/g, '$1');

            return md;
        };

        const escapeHtmlAttr = (str) => String(str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        const preprocessNoteLinks = (md) => md.replace(
            /\[([^\]]+)\]\(note:([^)]+)\)/gi,
            (_, label, title) => `[${label}](${NOTE_LINK_HOST}${encodeURIComponent(title.trim())})`
        );

        const addHeadingAnchors = (html) => {
            const div = document.createElement('div');
            div.innerHTML = html;
            div.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(h => {
                if (!h.id) h.id = slugifyHeading(h.textContent);
            });
            return div.innerHTML;
        };

        const decorateCallouts = (html) => {
            const div = document.createElement('div');
            div.innerHTML = html;
            div.querySelectorAll('blockquote').forEach(bq => {
                const text = bq.textContent || '';
                if (/\b(💡\s*)?tip:/i.test(text)) bq.classList.add('callout', 'callout-tip');
                else if (/\b(⚠️\s*|⚠\s*)?warning:/i.test(text)) bq.classList.add('callout', 'callout-warning');
                else if (/\b(ℹ️\s*|ℹ\s*)?info:/i.test(text)) bq.classList.add('callout', 'callout-info');
                else if (/\b(🚨\s*)?danger:/i.test(text)) bq.classList.add('callout', 'callout-danger');
                else if (/\b(📝\s*)?note:/i.test(text)) bq.classList.add('callout', 'callout-note');
            });
            return div.innerHTML;
        };

        const decorateToc = (html) => {
            const div = document.createElement('div');
            div.innerHTML = html;
            div.querySelectorAll('h2, h3').forEach(heading => {
                if (!/table of contents|📑|contents/i.test(heading.textContent || '')) return;
                let next = heading.nextElementSibling;
                if (!next || (next.tagName !== 'UL' && next.tagName !== 'OL')) return;
                const nav = document.createElement('nav');
                nav.className = 'note-toc';
                nav.setAttribute('aria-label', 'Table of contents');
                next.parentNode.insertBefore(nav, next);
                nav.appendChild(next);
            });
            return div.innerHTML;
        };

        const decorateExternalLinks = (html) => {
            const div = document.createElement('div');
            div.innerHTML = html;
            div.querySelectorAll('a[href^="http"]').forEach(a => {
                if (a.href.startsWith(NOTE_LINK_HOST)) return;
                a.setAttribute('target', '_blank');
                a.setAttribute('rel', 'noopener noreferrer');
                a.classList.add('external-link');
            });
            return div.innerHTML;
        };

        const restoreNoteLinks = (html) => html.replace(
            new RegExp(`<a href="${NOTE_LINK_HOST.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^"]*)"([^>]*)>([\\s\\S]*?)<\\/a>`, 'gi'),
            (_, encoded, attrs, label) => {
                const title = decodeURIComponent(encoded);
                return `<a href="#" class="note-link" data-note-title="${escapeHtmlAttr(title)}"${attrs}>${label}</a>`;
            }
        );

        const bindNoteLinks = (container) => {
            container.querySelectorAll('a.note-link[data-note-title]').forEach(a => {
                a.addEventListener('click', (e) => {
                    e.preventDefault();
                    const title = a.getAttribute('data-note-title');
                    if (!title || !activeBookId) return;
                    const note = notebookData.notes.find(
                        n => n.bookId === activeBookId && n.title.toLowerCase() === title.toLowerCase()
                    ) || notebookData.notes.find(
                        n => n.bookId === activeBookId && n.title.toLowerCase().includes(title.toLowerCase())
                    );
                    if (note) openNote(note.id);
                });
            });
        };

        const enrichMarkdownHtml = (rawHtml) => {
            let html = DOMPurify.sanitize(rawHtml, {
                ADD_ATTR: ['target', 'rel', 'data-note-title', 'aria-label', 'id', 'class'],
                ADD_TAGS: ['nav']
            });
            html = restoreNoteLinks(html);
            html = addHeadingAnchors(html);
            html = decorateCallouts(html);
            html = decorateToc(html);
            html = decorateExternalLinks(html);
            return html;
        };

        // Data Structure
        // {
        //   bookCollections: [ { id, name, createdAt } ],
        //   books: [ { id, collectionId, name, coverImage, createdAt, updatedAt } ],
        //   groups: [ { id, bookId, name, createdAt } ],
        //   notes: [ { id, bookId, groupId, title, content, createdAt, updatedAt } ]
        // }
        let notebookData = { bookCollections: [], books: [], groups: [], notes: [] };
        let activeBookId = null;
        let activeNoteId = null;
        let searchQuery = '';

        // Elements
        const homeView = document.getElementById('homeView');
        const bookView = document.getElementById('bookView');
        const homeContentArea = document.getElementById('homeContentArea');
        const searchResultsPane = document.getElementById('searchResultsPane');
        const notesResultsContainer = document.getElementById('notesResultsContainer');
        const globalSearchInput = document.getElementById('globalSearchInput');

        let currentSortMode = 'newest';
        window.setSortMode = (mode) => {
            currentSortMode = mode;
            document.querySelectorAll('.sort-controls-box .icon-btn').forEach(btn => {
                if(btn.dataset.sort === mode) btn.classList.add('active');
                else btn.classList.remove('active');
            });
            renderHomeView();
        };

        const activeBookTitle = document.getElementById('activeBookTitle');
        const newBookModal = document.getElementById('newBookModal');
        const bookModalTitle = document.getElementById('bookModalTitle');
        const editBookId = document.getElementById('editBookId');
        const newBookCollectionSelect = document.getElementById('newBookCollectionSelect');
        const newBookName = document.getElementById('newBookName');
        const newBookImageUrl = document.getElementById('newBookImageUrl');
        const newBookImageFile = document.getElementById('newBookImageFile');
        const bookModalSubmitBtn = document.getElementById('bookModalSubmitBtn');
        const bookModalDeleteBtn = document.getElementById('bookModalDeleteBtn');

        const explorerTree = document.getElementById('explorerTree');
        const noNoteSelected = document.getElementById('noNoteSelected');
        const activeNoteArea = document.getElementById('activeNoteArea');
        const noteTitleInput = document.getElementById('noteTitleInput');
        const markdownInput = document.getElementById('markdownInput');
        const markdownPreview = document.getElementById('markdownPreview');
        const workspaceContainer = document.getElementById('workspaceContainer');

        // Initialization
        const init = () => {
            const saved = localStorage.getItem('deus_notebooks');
            if (saved) {
                try {
                    notebookData = JSON.parse(saved);
                } catch(e) { console.error('Failed to parse notebook data', e); }
            }
            
            // Ensure data structure migrations
            if (!notebookData.books) notebookData.books = [];
            if (!notebookData.bookCollections) notebookData.bookCollections = [];
            
            // Create default 'BLUE PRINT' book if none exist
            if (notebookData.books.length === 0) {
                notebookData.books.push({ id: 'b_default', name: 'BLUE PRINT', collectionId: null, createdAt: Date.now() });
            }

            
            // Migrate old notes without bookId to the default book
            const defaultBookId = notebookData.books[0].id;
            notebookData.groups.forEach(g => { if(!g.bookId) g.bookId = defaultBookId; });
            notebookData.notes.forEach(n => { if(!n.bookId) n.bookId = defaultBookId; });

            migrateTimestamps();

            setHomeScrollMode(true);
            updateNbAgentContext();
            document.getElementById('nbAgentFab').style.display = 'flex';
            renderHomeView();
            setupEventListeners();
        };

        const parseIdTimestamp = (id) => {
            if (!id) return 0;
            const parts = String(id).split('_');
            if (parts.length >= 2 && parts[0] === 'id') {
                const t = parseInt(parts[1], 10);
                if (!isNaN(t) && t > 0) return t;
            }
            return 0;
        };

        const getCreatedAt = (item) => item.createdAt || parseIdTimestamp(item.id) || 0;

        const formatTimestamp = (ts) => {
            if (!ts) return '';
            return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        };

        const formatTimestampFull = (ts) => {
            if (!ts) return '';
            return new Date(ts).toLocaleString(undefined, {
                year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            });
        };

        const getBookPageCount = (bookId) => notebookData.notes.filter(n => n.bookId === bookId).length;

        const isStackTouchLayout = () => window.matchMedia('(hover: none), (max-width: 720px)').matches;

        const closeAllInfoPanels = (exceptHost) => {
            document.querySelectorAll('.stack-wrapper.info-open, .stack-wrapper.book-info-open').forEach(el => {
                if (exceptHost && el === exceptHost) return;
                el.classList.remove('info-open', 'book-info-open');
                el.querySelectorAll('.stack-info-btn').forEach(btn => btn.classList.remove('active'));
            });
            document.querySelectorAll('.single-book-item.info-open').forEach(el => {
                if (exceptHost && el === exceptHost) return;
                el.classList.remove('info-open');
                el.querySelector('.stack-info-btn')?.classList.remove('active');
            });
        };

        const collapseAllStacks = (exceptStack) => {
            document.querySelectorAll('.stack-wrapper.expanded').forEach(el => {
                if (exceptStack && el === exceptStack) return;
                el.classList.remove('expanded', 'book-info-open');
                el.querySelectorAll('.stack-info-btn--book').forEach(btn => btn.classList.remove('active'));
                // Sync the expand/collapse button text
                const btn = el.querySelector('.stack-collapse-btn');
                if (btn) btn.textContent = 'Expand';
            });
        };

        const closeAllStackPanels = (exceptHost) => {
            closeAllInfoPanels(exceptHost);
            const exceptStack = exceptHost?.classList?.contains('stack-wrapper')
                ? exceptHost
                : exceptHost?.closest?.('.stack-wrapper') || null;
            collapseAllStacks(exceptStack);
        };

        const escStackHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

        const wireBookInfoButton = (infoBtn, infoPanel, book, hostEl, hostOpenClass) => {
            infoBtn.className = 'stack-info-btn stack-info-btn--book';
            infoBtn.title = book.name;
            infoBtn.setAttribute('aria-label', `Notebook info: ${book.name}`);
            infoBtn.textContent = 'i';
            infoPanel.className = 'stack-info-panel stack-book-info-panel';
            infoPanel.onclick = (e) => e.stopPropagation();
            infoBtn.onclick = (e) => {
                e.stopPropagation();
                const opening = !(hostEl.classList.contains(hostOpenClass) && infoBtn.classList.contains('active'));
                closeAllInfoPanels(null);
                collapseAllStacks(hostEl.classList.contains('stack-wrapper') ? hostEl : null);
                document.querySelectorAll('.stack-info-btn--book').forEach(btn => btn.classList.remove('active'));
                if (opening) {
                    if (hostEl.classList.contains('stack-wrapper')) {
                        hostEl.classList.remove('info-open');
                        hostEl.querySelectorAll('.stack-label > .stack-info-btn:not(.stack-info-btn--book)').forEach(b => b.classList.remove('active'));
                        hostEl.classList.add('expanded');
                    }
                    hostEl.classList.add(hostOpenClass);
                    infoBtn.classList.add('active');
                    infoPanel.innerHTML = buildBookInfoHtml(book);
                } else {
                    hostEl.classList.remove(hostOpenClass);
                    infoBtn.classList.remove('active');
                }
            };
        };

        const buildBookInfoHtml = (book) => {
            const pages = getBookPageCount(book.id);
            const groups = notebookData.groups.filter(g => g.bookId === book.id).length;
            const created = getCreatedAt(book);
            const updated = book.updatedAt && book.updatedAt !== created ? book.updatedAt : null;
            return `
                <div class="stack-info-title">${escStackHtml(book.name)}</div>
                <div class="stack-info-row"><span>Created</span><span>${formatTimestamp(created)}</span></div>
                ${updated ? `<div class="stack-info-row"><span>Edited</span><span>${formatTimestamp(updated)}</span></div>` : ''}
                <div class="stack-info-row"><span>Pages</span><span>${pages}</span></div>
                <div class="stack-info-row"><span>Groups</span><span>${groups}</span></div>
            `;
        };

        const buildStackInfoHtml = (col, books) => {
            const totalPages = books.reduce((sum, b) => sum + getBookPageCount(b.id), 0);
            const bookRows = books.map(b => {
                const pages = getBookPageCount(b.id);
                return `<div class="stack-info-row"><span class="stack-info-book">${escStackHtml(b.name)}</span><span class="stack-info-meta">${pages} pg</span></div>`;
            }).join('');
            return `
                <div class="stack-info-title">${escStackHtml(col.name)}</div>
                <div class="stack-info-row"><span>Created</span><span>${formatTimestamp(getCreatedAt(col))}</span></div>
                <div class="stack-info-row"><span>Books</span><span>${books.length}</span></div>
                <div class="stack-info-row"><span>Pages</span><span>${totalPages}</span></div>
                ${books.length ? `<div class="stack-info-books">${bookRows}</div>` : ''}
            `;
        };

        const toggleStackExpanded = (stackWrapper, force) => {
            if (!stackWrapper) return;
            const next = force !== undefined ? force : !stackWrapper.classList.contains('expanded');
            if (next) {
                closeAllInfoPanels(stackWrapper);
                collapseAllStacks(stackWrapper);
                stackWrapper.classList.add('expanded');
            } else {
                stackWrapper.classList.remove('expanded');
            }
            // Sync the expand/collapse button text
            const btn = stackWrapper.querySelector('.stack-collapse-btn');
            if (btn) btn.textContent = stackWrapper.classList.contains('expanded') ? 'Collapse' : 'Expand';
        };

        const formatNoteMeta = (note) => {
            const created = getCreatedAt(note);
            const updated = note.updatedAt || created;
            const parts = [];
            if (updated && updated !== created) {
                parts.push(`Created ${formatTimestamp(created)} · edited ${formatTimestamp(updated)}`);
            } else {
                parts.push(`Created ${formatTimestamp(created)}`);
            }
            const ai = note.lastAiEdit || note.createdByAi;
            if (ai && ai.model) {
                parts.push(getAiModelShortName(ai.provider, ai.model));
            }
            return parts.join(' · ');
        };

        const refreshNoteMetaUI = (note) => {
            const noteMeta = document.getElementById('noteMeta');
            const noteMetaModel = document.getElementById('noteMetaModel');
            if (!note) {
                if (noteMeta) noteMeta.textContent = '';
                if (noteMetaModel) noteMetaModel.innerHTML = '';
                return;
            }
            const created = getCreatedAt(note);
            const updated = note.updatedAt || created;
            if (noteMeta) {
                noteMeta.textContent = (updated && updated !== created)
                    ? `Created ${formatTimestamp(created)} · edited ${formatTimestamp(updated)}`
                    : `Created ${formatTimestamp(created)}`;
            }
            if (noteMetaModel) {
                noteMetaModel.innerHTML = '';
                const ai = note.lastAiEdit || note.createdByAi;
                if (ai) {
                    const tag = createAiModelTagEl(getStoredAiLabel(ai));
                    if (tag) noteMetaModel.appendChild(tag);
                }
            }
        };

        const migrateTimestamps = () => {
            const fallback = Date.now();
            let changed = false;
            notebookData.bookCollections.forEach(c => {
                if (!c.createdAt) { c.createdAt = parseIdTimestamp(c.id) || fallback; changed = true; }
            });
            notebookData.books.forEach(b => {
                if (!b.createdAt) { b.createdAt = parseIdTimestamp(b.id) || fallback; changed = true; }
            });
            notebookData.groups.forEach(g => {
                if (!g.createdAt) { g.createdAt = parseIdTimestamp(g.id) || fallback; changed = true; }
            });
            notebookData.notes.forEach(n => {
                if (!n.createdAt) { n.createdAt = parseIdTimestamp(n.id) || n.updatedAt || fallback; changed = true; }
                if (!n.updatedAt) { n.updatedAt = n.createdAt; changed = true; }
            });
            if (changed) saveData();
        };

        const saveData = () => {
            localStorage.setItem('deus_notebooks', JSON.stringify(notebookData));
        };

        const generateId = () => 'id_' + Date.now() + '_' + Math.floor(Math.random()*1000);

        const setHomeScrollMode = (enabled) => {
            document.body.classList.toggle('notebook-home-scroll', enabled);
            document.body.classList.toggle('notebook-book-view', !enabled);
            if (enabled) window.scrollTo(0, 0);
        };

        const getCurrentAiModelLabel = () => `${nbAiProvider || 'ai'}/${nbAiModel || 'model'}`;

        const getAiModelShortName = (provider, model) => {
            if (!model) return '';
            return String(model).replace(/^.*\//, '');
        };

        const getStoredAiLabel = (aiMeta) => {
            if (!aiMeta) return '';
            if (typeof aiMeta === 'string') return aiMeta;
            return `${aiMeta.provider || 'ai'}/${aiMeta.model || 'model'}`;
        };

        const createAiModelTagEl = (label, variant = '') => {
            if (!label) return null;
            const tag = document.createElement('span');
            tag.className = `ai-model-tag${variant ? ' ' + variant : ''}`;
            tag.title = label;
            tag.textContent = getAiModelShortName(null, label.split('/').pop() || label);
            return tag;
        };

        const stampAiCreation = (obj) => {
            const meta = { provider: nbAiProvider, model: nbAiModel, at: Date.now() };
            obj.createdByAi = meta;
            obj.lastAiEdit = { ...meta };
        };

        const stampAiEdit = (obj) => {
            obj.lastAiEdit = { provider: nbAiProvider, model: nbAiModel, at: Date.now() };
        };

        const getContextAiMeta = () => {
            if (activeNoteId) {
                const note = notebookData.notes.find(n => n.id === activeNoteId);
                return note ? (note.lastAiEdit || note.createdByAi) : null;
            }
            if (activeBookId) {
                const book = notebookData.books.find(b => b.id === activeBookId);
                return book ? (book.lastAiEdit || book.createdByAi) : null;
            }
            return null;
        };

        // View Toggles
        const goHome = () => {
            // Save chat history for the book we're leaving
            if (activeBookId) saveBookChatHistory(activeBookId);
            activeBookId = null;
            closeNote();
            closeMobileSidebar();
            homeView.style.display = 'flex';
            bookView.style.display = 'none';
            document.getElementById('nbAgentFab').style.display = 'flex';
            setHomeScrollMode(true);
            updateNbAgentContext();
            renderHomeView();
        };

        const handleNotebookBack = () => {
            if (window.notebookReturnUrl) {
                window.location.href = window.notebookReturnUrl;
                return;
            }
            if (bookView && bookView.style.display !== 'none') {
                goHome();
                return;
            }
            if (window.DeusNav) DeusNav.goBack('/');
            else window.location.href = '/';
        };
        window.handleNotebookBack = handleNotebookBack;

        const toggleMobileSidebar = () => {
            const sidebar = document.querySelector('#bookView .sidebar');
            const backdrop = document.getElementById('sidebarBackdrop');
            if (!sidebar || !backdrop) return;
            const open = sidebar.classList.toggle('mobile-open');
            backdrop.classList.toggle('visible', open);
        };

        const closeMobileSidebar = () => {
            const sidebar = document.querySelector('#bookView .sidebar');
            const backdrop = document.getElementById('sidebarBackdrop');
            if (sidebar) sidebar.classList.remove('mobile-open');
            if (backdrop) backdrop.classList.remove('visible');
        };

        const renderSidebarBookPreview = () => {
            const container = document.getElementById('sidebarBookPreview');
            if (!container) return;
            container.innerHTML = '';
            const book = notebookData.books.find(b => b.id === activeBookId);
            if (!book) return;
            const previewCard = createBookCardElement(book, false);
            previewCard.draggable = false;
            previewCard.onclick = null;
            previewCard.ondragstart = null;
            previewCard.ondragend = null;
            previewCard.ondragover = null;
            previewCard.ondragleave = null;
            previewCard.ondrop = null;
            container.appendChild(previewCard);
        };

        const openBookWorkspace = (id) => {
            const book = notebookData.books.find(b => b.id === id);
            if(!book) return;
            // Save chat history for the previous book (if switching between books)
            if (activeBookId && activeBookId !== id) saveBookChatHistory(activeBookId);
            activeBookId = id;
            activeBookTitle.textContent = book.name;
            homeView.style.display = 'none';
            bookView.style.display = 'flex';
            closeMobileSidebar();
            setHomeScrollMode(false);
            document.getElementById('nbAgentFab').style.display = 'flex';
            // Load this book's own chat history
            loadBookChatHistory(id);
            nbLastProposedActions = null;
            updateNbAgentContext();
            renderSidebarBookPreview();
            renderTree();
        };

        // Book Collections Management
        const createCollection = () => {
            const name = prompt('Collection Name:', 'New Collection');
            if (!name) return;
            notebookData.bookCollections.push({ id: generateId(), name, createdAt: Date.now() });
            saveData();
            renderHomeView();
        };

        const deleteCollection = (id) => {
            if(!confirm('Delete this collection? Books inside will be moved to Uncategorized.')) return;
            notebookData.bookCollections = notebookData.bookCollections.filter(c => c.id !== id);
            notebookData.books.forEach(b => { if(b.collectionId === id) b.collectionId = null; });
            saveData();
            renderHomeView();
        };

        const renameCollection = (id) => {
            const col = notebookData.bookCollections.find(c => c.id === id);
            if(!col) return;
            const newName = prompt('Rename stack to:', col.name);
            if(!newName) return;
            col.name = newName;
            saveData();
            renderHomeView();
        };

        const togglePinCollection = (id) => {
            const col = notebookData.bookCollections.find(c => c.id === id);
            if(!col) return;
            col.isPinned = !col.isPinned;
            saveData();
            renderHomeView();
        };

        // Book Management
        const openNewBookModal = (collectionId = null, bookToEdit = null) => {
            // Populate Collection Select
            newBookCollectionSelect.innerHTML = '<option value="">No Collection</option>';
            notebookData.bookCollections.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.id; opt.textContent = c.name;
                newBookCollectionSelect.appendChild(opt);
            });

            if (bookToEdit) {
                bookModalTitle.textContent = 'Edit Book';
                bookModalSubmitBtn.textContent = 'Save Changes';
                bookModalDeleteBtn.style.display = 'block';
                editBookId.value = bookToEdit.id;
                newBookName.value = bookToEdit.name;
                newBookImageUrl.value = bookToEdit.coverImage || '';
                newBookCollectionSelect.value = bookToEdit.collectionId || '';
                document.getElementById('newBookCoverColor').value = bookToEdit.coverColor || '#DAD5DC';
                document.getElementById('newBookCoverPattern').value = bookToEdit.coverPattern || '';
                document.getElementById('newBookShowTitle').checked = bookToEdit.showTitleOnCover !== false;
                setTitlePos(bookToEdit.titlePosition || 'middle-center');
                const metaEl = document.getElementById('bookModalMeta');
                metaEl.style.display = 'block';
                const created = formatTimestampFull(getCreatedAt(bookToEdit));
                const updated = bookToEdit.updatedAt && bookToEdit.updatedAt !== getCreatedAt(bookToEdit)
                    ? ` · edited ${formatTimestampFull(bookToEdit.updatedAt)}` : '';
                metaEl.textContent = `Created ${created}${updated}`;
            } else {
                bookModalTitle.textContent = 'Create New Book';
                bookModalSubmitBtn.textContent = 'Create Book';
                bookModalDeleteBtn.style.display = 'none';
                document.getElementById('bookModalMeta').style.display = 'none';
                editBookId.value = '';
                newBookName.value = '';
                newBookImageUrl.value = '';
                newBookCollectionSelect.value = collectionId || '';
                document.getElementById('newBookCoverColor').value = '#DAD5DC';
                document.getElementById('newBookCoverPattern').value = '';
                document.getElementById('newBookShowTitle').checked = true;
                setTitlePos('middle-center');
            }
            updateTitlePosAvailability();
            newBookImageFile.value = '';
            newBookModal.classList.add('open');
            setTimeout(() => newBookName.focus(), 100);
        };

        const closeNewBookModal = () => {
            newBookModal.classList.remove('open');
        };

        // Cover title position picker
        let nbSelectedTitlePos = 'middle-center';
        const TITLE_POS_LABELS = {
            'top-left': 'Top left', 'top-center': 'Top center', 'top-right': 'Top right',
            'middle-left': 'Middle left', 'middle-center': 'Center', 'middle-right': 'Middle right',
            'bottom-left': 'Bottom left', 'bottom-center': 'Bottom center', 'bottom-right': 'Bottom right'
        };
        const setTitlePos = (pos) => {
            nbSelectedTitlePos = pos;
            document.querySelectorAll('#titlePosGrid button').forEach(b => b.classList.toggle('selected', b.dataset.pos === pos));
            document.getElementById('titlePosLabel').textContent = TITLE_POS_LABELS[pos] || pos;
        };
        document.querySelectorAll('#titlePosGrid button').forEach(btn => {
            btn.addEventListener('click', () => setTitlePos(btn.dataset.pos));
        });
        const updateTitlePosAvailability = () => {
            const wrap = document.getElementById('titlePosWrap');
            const enabled = document.getElementById('newBookShowTitle').checked;
            wrap.style.opacity = enabled ? '1' : '0.35';
            wrap.style.pointerEvents = enabled ? 'auto' : 'none';
        };
        document.getElementById('newBookShowTitle').addEventListener('change', updateTitlePosAvailability);

        const compressImage = (file, callback) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;
                    const max_dim = 400;
                    if (width > height && width > max_dim) {
                        height *= max_dim / width; width = max_dim;
                    } else if (height > max_dim) {
                        width *= max_dim / height; height = max_dim;
                    }
                    canvas.width = width; canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    callback(canvas.toDataURL('image/jpeg', 0.8));
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        };

        const submitNewBook = () => {
            const name = newBookName.value.trim() || 'Untitled Book';
            const file = newBookImageFile.files[0];
            const url = newBookImageUrl.value.trim();
            const collectionId = newBookCollectionSelect.value || null;
            const editingId = editBookId.value;
            const color = document.getElementById('newBookCoverColor').value;
            const pattern = document.getElementById('newBookCoverPattern').value;
            const showTitle = document.getElementById('newBookShowTitle').checked;
            const titlePosition = nbSelectedTitlePos;

            const finishCreation = (coverImage) => {
                if (editingId) {
                    const book = notebookData.books.find(b => b.id === editingId);
                    if(book) {
                        book.name = name;
                        book.collectionId = collectionId;
                        if(coverImage !== undefined) book.coverImage = coverImage;
                        book.coverColor = color;
                        book.coverPattern = pattern;
                        book.showTitleOnCover = showTitle;
                        book.titlePosition = titlePosition;
                        book.updatedAt = Date.now();
                    }
                } else {
                    const newBook = {
                        id: generateId(), collectionId, name, coverImage, coverColor: color, coverPattern: pattern,
                        showTitleOnCover: showTitle, titlePosition, createdAt: Date.now(), updatedAt: Date.now()
                    };
                    notebookData.books.push(newBook);
                }
                saveData();
                closeNewBookModal();
                renderHomeView();
                if (editingId && editingId === activeBookId && bookView.style.display !== 'none') {
                    activeBookTitle.textContent = name;
                    renderSidebarBookPreview();
                }
            };

            if (file) {
                compressImage(file, finishCreation);
            } else {
                // If editing and no new URL/file provided, keep existing cover by passing undefined
                finishCreation(editingId && !url && !file ? undefined : (url || null));
            }
        };

        const deleteBook = (e, id) => {
            if (e) e.stopPropagation();
            if (notebookData.books.length <= 1) {
                alert('You must have at least one book.');
                return;
            }
            if(!confirm('Delete this entire book and all its notes?')) return;
            notebookData.books = notebookData.books.filter(b => b.id !== id);
            notebookData.groups = notebookData.groups.filter(g => g.bookId !== id);
            notebookData.notes = notebookData.notes.filter(n => n.bookId !== id);
            
            saveData();
            if (activeBookId === id) {
                goHome();
            } else {
                renderHomeView();
            }
        };

        const openActiveBookSettings = () => {
            const book = notebookData.books.find(b => b.id === activeBookId);
            if(book) openNewBookModal(null, book);
        };

        const deleteActiveBookFromModal = () => {
            const id = document.getElementById('editBookId').value;
            if(id) {
                closeNewBookModal();
                deleteBook(null, id);
            }
        };

        let draggedBookId = null;

        const createBookCardElement = (book, inStack = false) => {
            const card = document.createElement('div');
            card.className = 'book-card';
            if (inStack) card.classList.add('in-stack');
            card.title = `Created ${formatTimestampFull(getCreatedAt(book))}`;
            
            card.draggable = true;
            card.ondragstart = (e) => {
                draggedBookId = book.id;
                e.dataTransfer.setData('text/plain', book.id);
                setTimeout(() => card.style.opacity = '0.5', 0);
            };
            card.ondragend = (e) => {
                card.style.opacity = '1';
                draggedBookId = null;
            };
            card.ondragover = (e) => {
                e.preventDefault();
                if (draggedBookId && draggedBookId !== book.id) {
                    card.classList.add('drag-target');
                }
            };
            card.ondragleave = (e) => {
                card.classList.remove('drag-target');
            };
            card.ondrop = (e) => {
                e.preventDefault();
                card.classList.remove('drag-target');
                if (draggedBookId && draggedBookId !== book.id) {
                    const sourceBook = notebookData.books.find(b => b.id === draggedBookId);
                    const targetBook = notebookData.books.find(b => b.id === book.id);
                    if (sourceBook && targetBook) {
                        if (targetBook.collectionId) {
                            sourceBook.collectionId = targetBook.collectionId;
                        } else {
                            const newColId = 'col_' + Date.now();
                            notebookData.bookCollections.push({ id: newColId, name: 'New Stack', createdAt: Date.now() });
                            targetBook.collectionId = newColId;
                            sourceBook.collectionId = newColId;
                        }
                        saveData();
                        renderHomeView();
                    }
                }
                draggedBookId = null;
            };

            card.onclick = (e) => {
                if (e.target.closest('.book-actions') || e.target.closest('.stack-info-btn')) return;
                if (inStack) {
                    const wrapper = card.closest('.stack-wrapper');
                    if (wrapper && !wrapper.classList.contains('expanded')) {
                        e.stopPropagation();
                        toggleStackExpanded(wrapper, true);
                        return;
                    }
                }
                openBookWorkspace(book.id);
            };
            
            let coverBg = '';
            let spineBg = '';
            let bodyBg = '';

            if (book.coverImage) {
                coverBg = `background-image: url('${book.coverImage.replace(/'/g, "\\'")}'); background-size: cover; background-position: center;`;
                spineBg = `background-color: #DAD5DC;`;
                bodyBg = `background: linear-gradient(45deg, #DAD5DC 0%, #f2ebf4 100%);`;
            } else {
                const cColor = book.coverColor || '#DAD5DC';
                const cPattern = book.coverPattern || '';
                
                spineBg = `background-color: ${cColor}; filter: brightness(0.9);`;
                bodyBg = `background-color: ${cColor}; filter: brightness(0.95);`;
                
                if (cPattern === 'blueprint') {
                    coverBg = `background: linear-gradient(rgba(255,255,255,0.2) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,0.2) 2px, transparent 2px); background-size: 30px 30px; background-color: ${cColor};`;
                } else if (cPattern === 'dots') {
                    coverBg = `background-image: radial-gradient(rgba(255,255,255,0.3) 2px, transparent 2px); background-size: 20px 20px; background-color: ${cColor};`;
                } else if (cPattern === 'lines') {
                    coverBg = `background: repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(255,255,255,0.1) 10px, rgba(255,255,255,0.1) 20px); background-color: ${cColor};`;
                } else if (cPattern === 'none') {
                    coverBg = `background-color: ${cColor};`;
                } else {
                    // Default gradient
                    coverBg = `background: linear-gradient(45deg, ${cColor} 0%, rgba(255,255,255,0.2) 100%); background-color: ${cColor};`;
                }
            }

            card.innerHTML = `
                <div class="book-3d-wrapper">
                    <div class="book-3d" style="${bodyBg}">
                        <div class="front">
                            <div class="cover" style="${coverBg}">
                                ${book.showTitleOnCover !== false ? (() => {
                                    const [tv, th] = (book.titlePosition || 'middle-center').split('-');
                                    return `<h3 class="front-title tp-${tv} tp-${th}">${book.name}</h3>`;
                                })() : ''}
                                ${book.coverImage ? '' : `
                                <p class="num-up">84</p>	
                                <svg id="eye-left" xmlns="http://www.w3.org/2000/svg" width="75" height="100" version="1.0">
                                    <path d="m 72.520861,60.915859 v 0 C 69.385207,53.011396 61.908243,46.570093 55.74346,42.387465 49.578631,38.204905 40.408101,36.818968 33.679899,37.051071 c -1.597953,0.05517 -2.931531,0.451253 -4.000736,1.188245 -0.738155,0.570053 -1.097854,1.127016 -1.079089,1.670881 0.02949,0.854739 0.93486,2.69053 2.716108,5.507379 0.805175,1.372521 1.234574,2.83577 1.288193,4.389751 0.131362,3.807345 -0.983571,6.879734 -3.344801,9.217182 -2.361227,2.337476 -5.686459,3.580206 -9.975699,3.728183 C 15.162859,62.894893 11.580282,61.559887 8.5361375,58.747669 5.4920363,55.935482 3.8975877,52.431474 3.7527937,48.235627 c -0.1769131,-5.1282 2.0835359,-9.776522 6.7813483,-13.944986 4.697855,-4.168379 11.041643,-6.390426 19.031387,-6.666142 8.662566,-0.298838 16.811229,2.201105 24.446015,7.499833 7.634738,5.298806 13.804506,13.895976 18.509317,25.791527 z" fill="#000" fill-opacity="1" stroke="none" stroke-width=".72233355px" stroke-linecap="butt" stroke-linejoin="miter" stroke-opacity="1"/>
                                </svg>
                                <svg id="eye-right" xmlns="http://www.w3.org/2000/svg" width="75" height="100" version="1.0">
                                    <path d="m 72.520861,60.915859 v 0 C 69.385207,53.011396 61.908243,46.570093 55.74346,42.387465 49.578631,38.204905 40.408101,36.818968 33.679899,37.051071 c -1.597953,0.05517 -2.931531,0.451253 -4.000736,1.188245 -0.738155,0.570053 -1.097854,1.127016 -1.079089,1.670881 0.02949,0.854739 0.93486,2.69053 2.716108,5.507379 0.805175,1.372521 1.234574,2.83577 1.288193,4.389751 0.131362,3.807345 -0.983571,6.879734 -3.344801,9.217182 -2.361227,2.337476 -5.686459,3.580206 -9.975699,3.728183 C 15.162859,62.894893 11.580282,61.559887 8.5361375,58.747669 5.4920363,55.935482 3.8975877,52.431474 3.7527937,48.235627 c -0.1769131,-5.1282 2.0835359,-9.776522 6.7813483,-13.944986 4.697855,-4.168379 11.041643,-6.390426 19.031387,-6.666142 8.662566,-0.298838 16.811229,2.201105 24.446015,7.499833 7.634738,5.298806 13.804506,13.895976 18.509317,25.791527 z" fill="#000" fill-opacity="1" stroke="none" stroke-width=".72233355px" stroke-linecap="butt" stroke-linejoin="miter" stroke-opacity="1"/>
                                </svg>
                                <p class="num-down">1</p>
                                `}
                            </div>
                        </div>
                        <div class="left-side" style="${spineBg}">
                            <h2>
                                <span title="${book.name.replace(/"/g, '&quot;')}">${book.name.length > 25 ? book.name.substring(0, 22) + '...' : book.name}</span>
                            </h2>
                        </div>
                    </div>
                </div>
            `;
            
            return card;
        };

        const createSingleBookWrap = (book) => {
            const wrap = document.createElement('div');
            wrap.className = 'single-book-item';

            const card = createBookCardElement(book, false);
            wrap.appendChild(card);

            const meta = document.createElement('div');
            meta.className = 'single-book-meta';

            const infoBtn = document.createElement('button');
            infoBtn.type = 'button';
            const infoPanel = document.createElement('div');
            wireBookInfoButton(infoBtn, infoPanel, book, wrap, 'info-open');

            meta.appendChild(infoBtn);
            wrap.appendChild(meta);
            wrap.appendChild(infoPanel);

            return wrap;
        };

        const renderHomeView = () => {
            homeContentArea.innerHTML = '';
            notesResultsContainer.innerHTML = '';
            
            const q = searchQuery.toLowerCase();
            
            let visibleBooks = [...notebookData.books];
            if (q) {
                visibleBooks = visibleBooks.filter(b => b.name.toLowerCase().includes(q));
            }
            
            const sortMode = currentSortMode;
            visibleBooks.sort((a, b) => {
                if (sortMode === 'az') return a.name.localeCompare(b.name);
                if (sortMode === 'za') return b.name.localeCompare(a.name);
                
                const getTime = (book) => getCreatedAt(book);
                const timeA = getTime(a);
                const timeB = getTime(b);
                
                if (sortMode === 'oldest') return timeA - timeB;
                return timeB - timeA; 
            });

            const grouped = {};
            const uncategorized = [];
            visibleBooks.forEach(b => {
                const coll = b.collectionId ? notebookData.bookCollections.find(c => c.id === b.collectionId) : null;
                if (coll) {
                    if (!grouped[b.collectionId]) grouped[b.collectionId] = [];
                    grouped[b.collectionId].push(b);
                } else {
                    uncategorized.push(b);
                }
            });

            const activeCollections = notebookData.bookCollections.filter(c => grouped[c.id] && grouped[c.id].length > 0);
            activeCollections.sort((a, b) => {
                if (a.isPinned && !b.isPinned) return -1;
                if (!a.isPinned && b.isPinned) return 1;
                return a.name.localeCompare(b.name);
            });

            const setupUngroupDropZone = (grid) => {
                grid.ondragover = (e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                };
                grid.ondrop = (e) => {
                    e.preventDefault();
                    if (draggedBookId) {
                        if (!e.target.closest('.book-card') && !e.target.closest('.book-stack-container')) {
                            const sourceBook = notebookData.books.find(b => b.id === draggedBookId);
                            if (sourceBook && sourceBook.collectionId) {
                                sourceBook.collectionId = null;
                                saveData();
                                renderHomeView();
                            }
                        }
                    }
                };
            };

            const renderStack = (col, booksInStack) => {
                const stackWrapper = document.createElement('div');
                stackWrapper.className = 'stack-wrapper';
                if (booksInStack.length === 1) stackWrapper.classList.add('is-single');

                const stackContainer = document.createElement('div');
                stackContainer.className = 'book-stack-container';
                stackContainer.dataset.count = String(booksInStack.length);

                const stackBookInfoPanel = document.createElement('div');
                stackBookInfoPanel.className = 'stack-info-panel stack-book-info-panel';
                stackBookInfoPanel.onclick = (e) => e.stopPropagation();

                booksInStack.forEach((book, index) => {
                    const unit = document.createElement('div');
                    unit.className = 'stack-book-unit';
                    unit.style.setProperty('--stack-index', index);
                    unit.style.setProperty('--inverted-index', booksInStack.length - 1 - index);
                    unit.style.zIndex = 100 - index;

                    const card = createBookCardElement(book, true);
                    unit.appendChild(card);

                    const bookInfoBtn = document.createElement('button');
                    bookInfoBtn.type = 'button';
                    wireBookInfoButton(bookInfoBtn, stackBookInfoPanel, book, stackWrapper, 'book-info-open');
                    unit.appendChild(bookInfoBtn);

                    stackContainer.appendChild(unit);
                });

                stackWrapper.appendChild(stackContainer);

                const label = document.createElement('div');
                label.className = 'stack-label';

                const infoPanel = document.createElement('div');
                infoPanel.className = 'stack-info-panel stack-collection-info-panel';
                infoPanel.onclick = (e) => e.stopPropagation();

                const infoBtn = document.createElement('button');
                infoBtn.type = 'button';
                infoBtn.className = 'stack-info-btn';
                infoBtn.title = 'Collection info';
                infoBtn.setAttribute('aria-label', 'Collection info');
                infoBtn.textContent = 'i';
                infoBtn.onclick = (e) => {
                    e.stopPropagation();
                    const opening = !stackWrapper.classList.contains('info-open');
                    closeAllInfoPanels(null);
                    collapseAllStacks(opening ? stackWrapper : null);
                    stackWrapper.classList.remove('book-info-open');
                    stackWrapper.querySelectorAll('.stack-info-btn').forEach(btn => btn.classList.remove('active'));
                    if (opening) {
                        stackWrapper.classList.add('info-open');
                        infoBtn.classList.add('active');
                        infoPanel.innerHTML = buildStackInfoHtml(col, booksInStack);
                        if (isStackTouchLayout()) stackWrapper.classList.add('expanded');
                    }
                };

                const expandHint = document.createElement('span');
                expandHint.className = 'stack-expand-hint';
                expandHint.textContent = 'Tap to expand';

                const timeSpan = document.createElement('span');
                timeSpan.className = 'stack-timestamp';
                timeSpan.textContent = formatTimestamp(getCreatedAt(col));

                const metaBlock = document.createElement('div');
                metaBlock.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0;';
                metaBlock.appendChild(timeSpan);

                const countSpan = document.createElement('span');
                countSpan.className = 'count';
                countSpan.textContent = booksInStack.length;

                const collapseBtn = document.createElement('button');
                collapseBtn.type = 'button';
                collapseBtn.className = 'stack-collapse-btn';
                collapseBtn.textContent = 'Expand';
                const updateCollapseBtnText = () => {
                    collapseBtn.textContent = stackWrapper.classList.contains('expanded') ? 'Collapse' : 'Expand';
                };
                collapseBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (stackWrapper.classList.contains('expanded')) {
                        stackWrapper.classList.remove('expanded', 'info-open', 'book-info-open');
                        stackWrapper.querySelectorAll('.stack-info-btn').forEach(btn => btn.classList.remove('active'));
                    } else {
                        toggleStackExpanded(stackWrapper, true);
                    }
                    updateCollapseBtnText();
                };

                const editBtn = document.createElement('button');
                editBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>';
                editBtn.title = 'Rename Stack';
                editBtn.onclick = (e) => { e.stopPropagation(); renameCollection(col.id); };

                const pinBtn = document.createElement('button');
                if (col.isPinned) pinBtn.classList.add('pinned');
                pinBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
                pinBtn.title = col.isPinned ? 'Unpin Stack' : 'Pin Stack';
                pinBtn.onclick = (e) => { e.stopPropagation(); togglePinCollection(col.id); };

                label.appendChild(infoBtn);
                label.appendChild(expandHint);
                label.appendChild(metaBlock);
                label.appendChild(countSpan);
                label.appendChild(editBtn);
                label.appendChild(pinBtn);
                label.appendChild(collapseBtn);

                stackContainer.addEventListener('click', (e) => {
                    if (!isStackTouchLayout()) return;
                    if (e.target.closest('.book-card') || e.target.closest('.stack-info-btn')) return;
                    e.stopPropagation();
                    toggleStackExpanded(stackWrapper);
                });

                stackWrapper.appendChild(label);
                stackWrapper.appendChild(infoPanel);
                stackWrapper.appendChild(stackBookInfoPanel);

                return stackWrapper;
            };

            // Section 1: standalone books (no collection)
            const notebooksSection = document.createElement('div');
            notebooksSection.className = 'notebooks-section';

            const singlesHeader = document.createElement('div');
            singlesHeader.className = 'collection-header notebooks-section-header';
            const count = uncategorized.length;
            singlesHeader.innerHTML = `<span>Notebooks</span><span class="section-count">${count} book${count !== 1 ? 's' : ''}</span>`;
            notebooksSection.appendChild(singlesHeader);

            const singlesGrid = document.createElement('div');
            singlesGrid.className = 'books-grid';
            setupUngroupDropZone(singlesGrid);

            uncategorized.forEach(book => {
                singlesGrid.appendChild(createSingleBookWrap(book));
            });

            notebooksSection.appendChild(singlesGrid);
            homeContentArea.appendChild(notebooksSection);

            // Section 2: Collections / Stacks
            const collsWrapper = document.createElement('div');
            collsWrapper.className = 'collections-wrapper';
            collsWrapper.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; padding: 0 24px; align-items: start;';
            homeContentArea.appendChild(collsWrapper);

            const updateCollsLayout = () => {
                const hasExpanded = collsWrapper.querySelector('.stack-wrapper.expanded');
                if (hasExpanded) {
                    collsWrapper.style.display = 'flex';
                    collsWrapper.style.flexDirection = 'column';
                } else {
                    collsWrapper.style.display = 'grid';
                }
            };

            activeCollections.forEach(col => {
                const booksInCol = grouped[col.id];
                if (!booksInCol || booksInCol.length === 0) return;

                const collSection = document.createElement('div');
                collSection.className = 'collection-section';
                // Override margin so it fits the grid
                collSection.style.margin = '0';

                const inner = document.createElement('div');
                inner.className = 'collection-with-spine';

                const spine = document.createElement('div');
                spine.className = 'collection-spine-label';
                spine.textContent = col.name;
                spine.title = col.name;

                const booksArea = document.createElement('div');
                booksArea.className = 'collection-books-area';
                
                const stackEl = renderStack(col, booksInCol);
                
                // Watch for expanded class changes
                const observer = new MutationObserver(() => updateCollsLayout());
                observer.observe(stackEl, { attributes: true, attributeFilter: ['class'] });

                booksArea.appendChild(stackEl);

                inner.appendChild(spine);
                inner.appendChild(booksArea);
                collSection.appendChild(inner);
                
                // Allow dropping a notebook onto the entire collection section
                collSection.ondragover = (e) => {
                    e.preventDefault();
                    if (draggedBookId) collSection.classList.add('drag-over');
                };
                collSection.ondragleave = (e) => {
                    collSection.classList.remove('drag-over');
                };
                collSection.ondrop = (e) => {
                    e.preventDefault();
                    collSection.classList.remove('drag-over');
                    if (draggedBookId) {
                        const sourceBook = notebookData.books.find(b => b.id === draggedBookId);
                        if (sourceBook && sourceBook.collectionId !== col.id) {
                            sourceBook.collectionId = col.id;
                            saveData();
                            renderHomeView();
                        }
                        draggedBookId = null;
                    }
                };

                collsWrapper.appendChild(collSection);
            });
            updateCollsLayout();


            // 2. Deep Search Notes
            if (q) {
                const matchedNotes = notebookData.notes.filter(n => 
                    (n.title && n.title.toLowerCase().includes(q)) || 
                    (n.content && n.content.toLowerCase().includes(q))
                );

                if (matchedNotes.length > 0) {
                    searchResultsPane.style.display = 'block';
                    matchedNotes.forEach(note => {
                        const book = notebookData.books.find(b => b.id === note.bookId);
                        const bookName = book ? book.name : 'Unknown Book';
                        
                        const el = document.createElement('div');
                        el.className = 'search-note-match';
                        el.onclick = () => {
                            openBookWorkspace(note.bookId);
                            openNote(note.id);
                        };
                        
                        // Create a tiny preview of the content where it matched
                        let preview = note.content.replace(/\n/g, ' ');
                        const matchIdx = preview.toLowerCase().indexOf(q);
                        if (matchIdx > -1) {
                            preview = preview.substring(Math.max(0, matchIdx - 30), matchIdx + 60);
                            preview = '...' + preview + '...';
                        } else {
                            preview = preview.substring(0, 90) + '...';
                        }

                        el.innerHTML = `
                            <div class="sn-title">${note.title} <span style="opacity:0.5; font-size:11px; margin-left:8px;">in ${bookName}</span></div>
                            <div class="sn-preview">${preview}</div>
                        `;
                        notesResultsContainer.appendChild(el);
                    });
                } else {
                    searchResultsPane.style.display = 'none';
                }
            } else {
                searchResultsPane.style.display = 'none';
            }
        };

        const createGroup = () => {
            const name = prompt('Group Name:', 'New Group');
            if (!name) return;
            notebookData.groups.push({ id: generateId(), bookId: activeBookId, name, createdAt: Date.now() });
            saveData();
            renderTree();
        };

        const createNote = (groupId = null) => {
            const now = Date.now();
            const newNote = {
                id: generateId(),
                bookId: activeBookId,
                groupId: groupId,
                title: 'Untitled Note',
                content: '',
                createdAt: now,
                updatedAt: now
            };
            notebookData.notes.push(newNote);
            saveData();
            renderTree();
            openNote(newNote.id);
        };

        const deleteNote = (id) => {
            if(!confirm('Delete this note?')) return;
            notebookData.notes = notebookData.notes.filter(n => n.id !== id);
            if (activeNoteId === id) closeNote();
            saveData();
            renderTree();
        };

        const deleteGroup = (id) => {
            if(!confirm('Delete this group? Notes inside will be moved to root.')) return;
            notebookData.groups = notebookData.groups.filter(g => g.id !== id);
            notebookData.notes.forEach(n => { if(n.groupId === id) n.groupId = null; });
            saveData();
            renderTree();
        };

        const renameGroup = (id) => {
            const group = notebookData.groups.find(g => g.id === id);
            if(!group) return;
            const newName = prompt('Rename group to:', group.name);
            if(!newName) return;
            group.name = newName;
            saveData();
            renderTree();
        };

        const renameNote = (id) => {
            const note = notebookData.notes.find(n => n.id === id);
            if (!note) return;
            const newName = prompt('Rename note to:', note.title);
            if (!newName) return;
            note.title = newName;
            saveData();
            renderTree();
            if (activeNoteId === id) {
                noteTitleInput.value = newName;
                updateNbAgentContext();
            }
        };

        const moveNoteToGroup = (noteId, groupId) => {
            const note = notebookData.notes.find(n => n.id === noteId);
            if (!note) return;
            note.groupId = groupId;
            saveData();
            renderTree();
        };

        const openNote = (id) => {
            const note = notebookData.notes.find(n => n.id === id);
            if (!note) return;
            if (pendingDiff && pendingDiff.noteId !== id) closeAiDiffReview();
            activeNoteId = id;
            
            noNoteSelected.style.display = 'none';
            activeNoteArea.style.display = 'flex';
            
            noteTitleInput.value = note.title;
            markdownInput.value = note.content;
            
            const enhanceBtn = document.getElementById('enhanceScanBtn');
            if (enhanceBtn) {
                const isScanNote = note.title && (note.title.includes('Scan') || note.title.includes('Nmap'));
                enhanceBtn.style.display = isScanNote ? 'flex' : 'none';
            }
            
            refreshNoteMetaUI(note);
            updateNbAgentContext();
            renderPreview();
            renderTree();
            closeMobileSidebar();
        };

        const closeNote = () => {
            if (pendingDiff) closeAiDiffReview();
            activeNoteId = null;
            noNoteSelected.style.display = 'flex';
            activeNoteArea.style.display = 'none';
            updateNbAgentContext();
            renderTree();
        };

        const updateActiveNote = () => {
            if (!activeNoteId) return;
            const note = notebookData.notes.find(n => n.id === activeNoteId);
            if (note) {
                note.title = noteTitleInput.value.trim() || 'Untitled Note';
                note.content = markdownInput.value;
                note.updatedAt = Date.now();
                saveData();
                refreshNoteMetaUI(note);
                updateNbAgentContext();
                renderTree();
            }
        };

        const renderPreview = () => {
            const normalized = normalizeNoteMarkdown(markdownInput.value);
            const rawHtml = marked.parse(preprocessNoteLinks(normalized));
            markdownPreview.innerHTML = enrichMarkdownHtml(rawHtml);
            markdownPreview.querySelectorAll('pre code').forEach(block => {
                if (!block.classList.contains('hljs')) hljs.highlightElement(block);
            });
            bindNoteLinks(markdownPreview);
        };

        // Render Sidebar
        const renderTree = () => {
            explorerTree.innerHTML = '';
            
            // Root drop zone for moving notes out of groups
            explorerTree.ondragover = (e) => {
                e.preventDefault();
                if (e.target === explorerTree) explorerTree.classList.add('drag-over');
            };
            explorerTree.ondragleave = (e) => {
                if (e.target === explorerTree) explorerTree.classList.remove('drag-over');
            };
            explorerTree.ondrop = (e) => {
                e.preventDefault();
                explorerTree.classList.remove('drag-over');
                const noteId = e.dataTransfer.getData('text/plain');
                if (noteId && e.target === explorerTree) {
                    moveNoteToGroup(noteId, null);
                }
            };

            // 1. Render Groups
            const activeGroups = notebookData.groups.filter(g => g.bookId === activeBookId);
            activeGroups.forEach(group => {
                const groupEl = document.createElement('div');
                groupEl.className = 'group-container';
                if (group.isCollapsed) groupEl.classList.add('collapsed');
                
                // Group Header
                const header = document.createElement('div');
                header.className = 'group-header';
                header.style.cursor = 'pointer';
                
                header.ondragover = (e) => {
                    e.preventDefault();
                    header.classList.add('drag-over');
                };
                header.ondragleave = (e) => {
                    header.classList.remove('drag-over');
                };
                header.ondrop = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    header.classList.remove('drag-over');
                    const noteId = e.dataTransfer.getData('text/plain');
                    if (noteId) moveNoteToGroup(noteId, group.id);
                };

                header.onclick = (e) => {
                    if(e.target.closest('.icon-btn')) return;
                    group.isCollapsed = !group.isCollapsed;
                    saveData();
                    renderTree();
                };
                
                const titleBlock = document.createElement('div');
                titleBlock.className = 'group-title';
                const rotation = group.isCollapsed ? 'transform: rotate(-90deg);' : '';
                titleBlock.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition: transform 0.2s; ${rotation}"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg> ${group.name}`;
                
                const actions = document.createElement('div');
                actions.className = 'group-actions';
                actions.innerHTML = `
                    <button class="icon-btn" title="Add Note" onclick="event.stopPropagation(); createNote('${group.id}')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
                    <button class="icon-btn" title="Rename" onclick="event.stopPropagation(); renameGroup('${group.id}')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="16 3 21 8 8 21 3 21 3 16 16 3"/></svg></button>
                    <button class="icon-btn delete" title="Delete Group" onclick="event.stopPropagation(); deleteGroup('${group.id}')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                `;
                
                header.appendChild(titleBlock);
                header.appendChild(actions);
                groupEl.appendChild(header);

                // Group Content (Notes)
                if (!group.isCollapsed) {
                    const content = document.createElement('div');
                    content.className = 'group-content';
                    const groupNotes = notebookData.notes.filter(n => n.groupId === group.id);
                    groupNotes.forEach(note => {
                        content.appendChild(createNoteElement(note));
                    });
                    groupEl.appendChild(content);
                }
                
                explorerTree.appendChild(groupEl);
            });

            // 2. Render Root Notes for this Book
            const rootNotes = notebookData.notes.filter(n => n.bookId === activeBookId && !n.groupId);
            rootNotes.forEach(note => {
                explorerTree.appendChild(createNoteElement(note));
            });
        };

        const createNoteElement = (note) => {
            const el = document.createElement('div');
            el.className = `note-item ${note.id === activeNoteId ? 'active' : ''}`;
            el.draggable = true;
            el.ondragstart = (e) => {
                e.dataTransfer.setData('text/plain', note.id);
                el.classList.add('dragging');
            };
            el.ondragend = (e) => {
                el.classList.remove('dragging');
            };
            el.onclick = () => openNote(note.id);
            
            const titleBlock = document.createElement('div');
            titleBlock.className = 'note-item-main';
            titleBlock.innerHTML = `
                <div class="note-title"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:6px; opacity:0.7"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>${note.title}</div>
                <div class="item-timestamp">${formatNoteMeta(note)}</div>`;
            titleBlock.title = formatNoteMeta(note);
            
            const actions = document.createElement('div');
            actions.className = 'note-actions';
            actions.innerHTML = `
                <button class="icon-btn" title="Rename Note" onclick="event.stopPropagation(); renameNote('${note.id}')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="16 3 21 8 8 21 3 21 3 16 16 3"/></svg></button>
                <button class="icon-btn delete" title="Delete Note" onclick="event.stopPropagation(); deleteNote('${note.id}')"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
            `;
            
            el.appendChild(titleBlock);
            el.appendChild(actions);
            return el;
        };

        // Event Listeners
        const setupEventListeners = () => {
            document.getElementById('newFolderBtn').addEventListener('click', createGroup);
            document.getElementById('newNoteBtn').addEventListener('click', () => createNote(null));

            globalSearchInput.addEventListener('input', (e) => {
                searchQuery = e.target.value;
                renderHomeView();
            });

            noteTitleInput.addEventListener('input', () => {
                updateActiveNote();
            });

            markdownInput.addEventListener('input', () => {
                updateActiveNote();
                renderPreview();
            });

            // View Toggles
            document.querySelectorAll('.toggle-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    const view = btn.dataset.view;
                    workspaceContainer.className = `workspace mode-${view}`;
                });
            });
        };

        // ===================== Website Knowledge for the AI Agent =====================
        // Gives the agent a full picture of the Deus platform (pages, features, tech)
        // plus live user data from other pages, so it can write detailed notebooks about the site.
        const buildWebsiteContext = () => {
            let ctx = `WEBSITE KNOWLEDGE - You are embedded in "DEUS", the user's personal AI platform website. You know its full structure:

== OVERVIEW ==
DEUS is a dark, monochrome (black/white/grey) glassmorphism web platform built with pure HTML/CSS/JavaScript (no frameworks). All data persists in the browser via localStorage. It consists of three main pages:

== PAGE 1: MAIN PAGE (index.html) - "Deus" AI Chat ==
- Centerpiece: an animated "liquid eye" AI avatar rendered on canvas with physics (wobble, blinking, iris tracking, pupil dilation). It has modes: normal, thinking (spinning ring), and disconnected.
- Full AI chat interface with multi-provider support: Google Gemini, OpenAI, Anthropic Claude, Groq, and local models via Ollama (scanned from http://localhost:11434). Models are chosen from a hierarchical tree menu; API keys are stored per provider in localStorage.
- Features: markdown-rendered responses (marked.js + DOMPurify + highlight.js code blocks), text-to-speech voice replies, speech-to-text input, chat history, incognito mode, API usage counter, a "Pro IDE" mode with code editor layout, and draggable sticky notes.
- Elegant synthesized UI sound effects (Web Audio API, deus_sounds.js) with a global mute toggle that silences the whole site.

== PAGE 2: DOCS PAGE (docs.html) - Dossier Archive ==
- A cyber-noir "dossier" system: cards for people/subjects with photo, codename, occupation, and detailed fields.
- Has search, A-Z / newest sorting, a grid view, detail view, and an editor form. Data stored in localStorage under 'deus_docs_data'.

== PAGE 3: NOTEBOOK PAGE (notebook.html) - where you live ==
- A personal knowledge library: Collections (shelves) contain Books, books contain Groups (folders) and Notes (markdown pages).
- Books have customizable covers (image, color, pattern). Home view shows the library with search and sorting; book view shows a sidebar tree plus a split markdown editor/preview.
- You, the Notebook AI Agent, can propose creating/editing/organizing books, groups and notes; the user approves each action, and edits are shown as a green/red line diff before applying.

== SHARED DESIGN & TECH ==
- Theme: pure monochrome - black backgrounds, frosted-glass panels, thin grey borders, white text, subtle grain/noise textures. Font stack includes monospace/terminal styling.
- Shared scripts: deus_liquid_eye.js (canvas avatar), deus_sounds.js (soft synthesized sounds).
- Everything is local-first: no server database, all user content lives in localStorage.`;

            // Live data from other pages
            try {
                const docsRaw = localStorage.getItem('deus_docs_data');
                if (docsRaw) {
                    const dossiers = JSON.parse(docsRaw);
                    if (Array.isArray(dossiers) && dossiers.length) {
                        ctx += `\n\n== LIVE DATA: USER'S DOSSIERS (docs page) ==\n` +
                            dossiers.map(d => `- "${d.name || d.codename || 'Unnamed'}"${d.occupation ? ` (${d.occupation})` : ''}`).join('\n');
                    }
                }
            } catch (e) {}
            try {
                const notesRaw = localStorage.getItem('deus_sticky_notes');
                if (notesRaw) {
                    const sticky = JSON.parse(notesRaw);
                    if (Array.isArray(sticky) && sticky.length) {
                        ctx += `\n\n== LIVE DATA: STICKY NOTES (main page) ==\n` +
                            sticky.map(s => `- ${(s.title || s.text || s.content || '').toString().slice(0, 80) || '(empty note)'}`).join('\n');
                    }
                }
            } catch (e) {}
            try {
                const chatRaw = localStorage.getItem('deus_active_chat');
                if (chatRaw) {
                    const chat = JSON.parse(chatRaw);
                    const msgs = chat && (chat.messages || chat.history);
                    if (Array.isArray(msgs) && msgs.length) {
                        ctx += `\n\n== LIVE DATA: ACTIVE CHAT (main page) ==\nThe user's current chat with Deus has ${msgs.length} messages.`;
                    }
                }
            } catch (e) {}

            return ctx;
        };

        const buildRichMarkdownRules = () => `RICH MARKDOWN FORMAT — required for EVERY create_note "content" field:
- Open with an emoji-decorated H1 title (e.g. # 🔍 Nmap Network Scanner).
- Include a ## 📑 Table of Contents section near the top with anchor links to each major section (e.g. - [Installation](#installation)).
- In JSON "content" strings, encode line breaks as \\\\n (standard JSON escaping). NEVER output literal "nn" or a lone "n" as line breaks.
- TOC anchor links must slugify headings without backticks — e.g. [Phase 1](#phase-1-reconnaissance-discovery) for ## Phase 1: Reconnaissance (Discovery).
- Use fenced code blocks with language tags (\`\`\`bash, \`\`\`python, \`\`\`json, etc.) — never bare triple-backtick blocks without a language.
- Add blockquote callouts for tips and warnings: > **💡 Tip:** … | > **⚠️ Warning:** … | > **ℹ️ Info:** … | > **🚨 Danger:** …
- Include markdown tables for comparisons, flag references, and quick-lookup data.
- Link to official docs and resources with [descriptive text](https://…) external links.
- Embed illustrative images where helpful: ![descriptive alt text](https://image-url) (use real public URLs when known).
- Cross-link sibling notes in the same book: [📚 Contents & Index](note:📚 Contents & Index) — use note: with the exact note title. NEVER use link: protocol.
- Each note must be substantive (multiple sections, examples, tables or lists) — never stubs or one-line placeholders.
- When building a whole book, ALWAYS create a "📚 Contents & Index" note (ungrouped or in an Overview group) listing every note with [title](note:Title) links and a one-line description each.`;

        const buildGuideBookTemplate = (topic) => `GUIDE BOOK TEMPLATE — apply for tool tutorials, CLI guides, and how-tos${topic ? ` about "${topic}"` : ''}:
Architecture (propose ALL in one deus-actions batch after create_book):
1. Groups: "📖 Introduction", "🚀 Getting Started", "⚙️ Core Commands", "🔬 Advanced Techniques", "📋 Reference & Cheat Sheet"
2. Required notes (each with full rich markdown per RICH MARKDOWN FORMAT rules):
   - "📚 Contents & Index" — master index linking every note via [title](note:Title) links plus brief descriptions
   - Introduction group: "🎯 What is ${topic || 'X'}?" (overview, use cases, prerequisites table), "📦 Prerequisites & Setup" (requirements, install paths)
   - Getting Started group: "🏁 First Run" (basic commands with \`\`\`bash examples), "🧭 Basic Workflow" (step-by-step with tips/warnings)
   - Core Commands group: 2–3 substantive notes covering main commands/features with syntax tables, examples, and callouts
   - Advanced group: "🔧 Real-World Scenarios", "⚡ Automation & Scripting" (advanced patterns, pipelines)
   - Reference group: "📋 Command Cheat Sheet" (comprehensive flag/option table), "🔗 Resources & Further Reading" (external links)
3. Every note: emoji headers, TOC, code blocks, at least one table OR callout, cross-links to related notes.
4. Adapt group/note titles to the topic but keep the same depth — minimum 10 substantive notes total.`;

        const isGuideBookRequest = (q) => /\b(guide|tutorial|handbook|cheat\s*sheet|how\s+to\s+use|learn\s+about|reference\s+(?:for|on)|notebook\s+(?:on|about|for)|create\s+(?:a\s+)?(?:book|notebook)\s+(?:on|about|for))\b/i.test(q)
            || /\b(nmap|docker|git|kubernetes|python|bash|linux|wireshark|metasploit|terraform|ansible|vim|regex|sql|node\.?js|rust|go\s+lang)\b/i.test(q);

        // ===================== Chat Image Attachment (for book covers) =====================
        let nbAgentAttachedImage = null;   // pending image attached in the input area
        let nbAgentImageForActions = null; // image available to proposed actions ("attached")
        let nbAgentHistory = [{ role: 'assistant', content: 'Hello! I am your Notebook Assistant. How can I help you with your notes today?' }];           // { role: 'user'|'assistant', content } for multi-turn chat

        const CHAT_HISTORY_KEY = (bookId) => `deus_nb_chat_${bookId}`;

        const saveBookChatHistory = (bookId) => {
            if (!bookId) return;
            // Strip runtime-only fields (isEditing) before saving, keep the rest
            const toSave = nbAgentHistory.map(m => {
                const { isEditing, ...rest } = m;
                return rest;
            });
            localStorage.setItem(CHAT_HISTORY_KEY(bookId), JSON.stringify(toSave));
        };

        const loadBookChatHistory = (bookId) => {
            if (!bookId) {
                nbAgentHistory = [{ role: 'assistant', content: 'Hello! I am your Notebook Assistant. How can I help you with your notes today?' }];
                return;
            }
            try {
                const raw = localStorage.getItem(CHAT_HISTORY_KEY(bookId));
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed) && parsed.length) {
                        nbAgentHistory = parsed;
                        return;
                    }
                }
            } catch(e) { console.warn('Failed to load chat history for book', bookId, e); }
            // No saved history — start fresh with welcome message
            nbAgentHistory = [{ role: 'assistant', content: 'Hello! I am your Notebook Assistant. How can I help you with your notes today?' }];
        };
        let nbLastProposedActions = null;  // last parsed action list (for confirmation replay)

        // ===================== Notebook Agent Progress =====================
        let nbAgentProgress = null;
        let nbProgressPulseTimer = null;

        const renderNbAgentProgressUI = () => {
            const el = document.getElementById('nbAgentProgress');
            if (!el) return;
            if (!nbAgentProgress?.visible) {
                el.style.display = 'none';
                el.classList.remove('is-active', 'is-complete');
                return;
            }
            el.style.display = 'block';
            const pct = Math.min(100, Math.max(0, nbAgentProgress.percent ?? 0));
            const labelEl = el.querySelector('.nb-agent-progress-label');
            const metaEl = el.querySelector('.nb-agent-progress-meta');
            const fillEl = el.querySelector('.nb-agent-progress-fill');
            if (labelEl) labelEl.textContent = nbAgentProgress.label || '';
            if (fillEl) fillEl.style.width = `${pct}%`;
            if (metaEl) {
                if (nbAgentProgress.total && nbAgentProgress.current != null) {
                    metaEl.textContent = `${nbAgentProgress.current}/${nbAgentProgress.total}`;
                } else {
                    metaEl.textContent = `${Math.round(pct)}%`;
                }
            }
            el.classList.toggle('is-active', nbAgentProgress.phase !== 'complete');
            el.classList.toggle('is-complete', nbAgentProgress.phase === 'complete');
        };

        const setNbAgentProgress = (update) => {
            nbAgentProgress = { visible: true, phase: 'thinking', current: null, total: null, label: '', percent: 0, ...nbAgentProgress, ...update, visible: true };
            renderNbAgentProgressUI();
        };

        const clearNbAgentProgress = () => {
            stopNbProgressPulse();
            nbAgentProgress = null;
            renderNbAgentProgressUI();
        };

        const stopNbProgressPulse = () => {
            if (nbProgressPulseTimer) {
                clearInterval(nbProgressPulseTimer);
                nbProgressPulseTimer = null;
            }
        };

        const startNbProgressPulse = (from, to, label, stepMs = 350) => {
            stopNbProgressPulse();
            let pct = from;
            setNbAgentProgress({ phase: 'thinking', label, percent: pct, current: null, total: null });
            nbProgressPulseTimer = setInterval(() => {
                if (pct < to) {
                    pct += 1;
                    setNbAgentProgress({ percent: pct });
                } else {
                    stopNbProgressPulse();
                }
            }, stepMs);
        };

        const actionExecLabel = (action, index, total, allActions) => {
            const noteActions = (allActions || []).filter(a => a.type === 'create_note');
            if (action.type === 'create_note' && noteActions.length > 1) {
                const noteIdx = (allActions || []).slice(0, index + 1).filter(a => a.type === 'create_note').length;
                return `Adding notes (${noteIdx}/${noteActions.length})…`;
            }
            switch (action.type) {
                case 'create_book': return `Creating book "${action.name}"…`;
                case 'create_group': return `Creating group "${action.name}"…`;
                case 'create_note': return `Adding note "${action.title}"…`;
                case 'edit_book': return 'Updating book…';
                case 'edit_note': return 'Updating note…';
                case 'delete_note': return 'Deleting note…';
                case 'delete_group': return 'Deleting group…';
                default: return 'Applying change…';
            }
        };

        const settleActionResult = (msg, actionIdx, result, settle) => {
            if (!msg.actionStates) msg.actionStates = [];
            if (!msg.actionResults) msg.actionResults = [];
            if (result.ok) {
                msg.actionStates[actionIdx] = 'approved';
                msg.actionResults[actionIdx] = result.pending ? '⏳ ' + result.msg : '✓ ' + result.msg;
                settle(msg.actionResults[actionIdx], result.pending ? '#facc15' : '#4ade80');
            } else {
                msg.actionStates[actionIdx] = 'rejected';
                msg.actionResults[actionIdx] = '✗ ' + result.msg;
                settle(msg.actionResults[actionIdx], '#f87171');
            }
        };

        const runSingleAgentApproval = async (action, msg, actionIdx, settle) => {
            setNbAgentProgress({
                phase: 'executing',
                current: 1,
                total: 1,
                label: actionExecLabel(action, 0, 1, [action]),
                percent: 40
            });
            await new Promise(r => setTimeout(r, 30));
            const result = executeAgentAction(action);
            settleActionResult(msg, actionIdx, result, settle);
            setNbAgentProgress({ phase: 'complete', label: 'Done', percent: 100, current: 1, total: 1 });
            setTimeout(clearNbAgentProgress, 900);
        };

        const runBatchAgentApproval = async (items, msg) => {
            const total = items.length;
            if (!total) return;
            setNbAgentProgress({
                phase: 'executing',
                current: 0,
                total,
                label: actionExecLabel(items[0].action, 0, total, items.map(i => i.action)),
                percent: 0
            });
            for (let i = 0; i < total; i++) {
                const { action, actionIdx, settle } = items[i];
                setNbAgentProgress({
                    phase: 'executing',
                    current: i,
                    total,
                    label: actionExecLabel(action, i, total, items.map(it => it.action)),
                    percent: Math.round((i / total) * 100)
                });
                await new Promise(r => setTimeout(r, 40));
                const result = executeAgentAction(action);
                settleActionResult(msg, actionIdx, result, settle);
                setNbAgentProgress({
                    current: i + 1,
                    percent: Math.round(((i + 1) / total) * 100),
                    label: i + 1 < total
                        ? actionExecLabel(items[i + 1].action, i + 1, total, items.map(it => it.action))
                        : 'All actions applied'
                });
            }
            setNbAgentProgress({ phase: 'complete', label: 'Complete', percent: 100, current: total, total });
            setTimeout(clearNbAgentProgress, 1400);
        };

        const extractBalancedJson = (text, startIdx) => {
            let depth = 0;
            let inString = false;
            let escape = false;
            for (let i = startIdx; i < text.length; i++) {
                const c = text[i];
                if (inString) {
                    if (escape) escape = false;
                    else if (c === '\\') escape = true;
                    else if (c === '"') inString = false;
                    continue;
                }
                if (c === '"') { inString = true; continue; }
                if (c === '{') depth++;
                if (c === '}') {
                    depth--;
                    if (depth === 0) return text.slice(startIdx, i + 1);
                }
            }
            return null;
        };

        const escapeRawNewlinesInJson = (str) => {
            let inString = false;
            let escape = false;
            let out = "";
            for (let i = 0; i < str.length; i++) {
                const c = str[i];
                if (inString) {
                    if (escape) {
                        out += c;
                        escape = false;
                    } else if (c === '\\') {
                        out += c;
                        escape = true;
                    } else if (c === '"') {
                        out += c;
                        inString = false;
                    } else if (c === '\n') {
                        out += '\\n';
                    } else if (c === '\r') {
                        // ignore
                    } else {
                        out += c;
                    }
                } else {
                    out += c;
                    if (c === '"') {
                        inString = true;
                    }
                }
            }
            return out;
        };

        const ACTION_TYPES = 'create_book|edit_book|create_group|create_note|edit_note|delete_note|delete_group';

        const fixHexEmojiLiterals = (str) => {
            if (!str || typeof str !== 'string') return str;
            return str.replace(/<0x([0-9A-Fa-f]{2})>/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        };

        const dedupeActions = (actions) => {
            const seen = new Set();
            const out = [];
            for (const a of actions) {
                const key = `${a.type}|${a.name || ''}|${a.title || ''}|${a.group || ''}|${a.book || ''}|${a.target || ''}`;
                if (seen.has(key)) continue;
                seen.add(key);
                out.push(a);
            }
            return out;
        };

        const sortActionsForDisplay = (actions) => {
            const order = { create_book: 0, create_group: 1, create_note: 2, edit_book: 3, edit_note: 4, delete_note: 5, delete_group: 6 };
            return [...actions].sort((a, b) => {
                const oa = order[a.type] ?? 9;
                const ob = order[b.type] ?? 9;
                if (oa !== ob) return oa - ob;
                const ga = (a.group || a.name || a.title || '').toLowerCase();
                const gb = (b.group || b.name || b.title || '').toLowerCase();
                return ga.localeCompare(gb);
            });
        };

        const countRawActionObjects = (text) => {
            if (!text) return 0;
            const re = new RegExp(`\\{\\s*"type"\\s*:\\s*"(${ACTION_TYPES})"`, 'g');
            return (text.match(re) || []).length;
        };

        const cleanNotebookDisplayText = (text) => {
            if (!text) return '';
            let out = text;

            out = out.replace(/```(?:deus-actions|json)?\s*[\s\S]*?```/gi, '');

            let safety = 0;
            while (safety++ < 20) {
                const actionsIdx = out.search(/\{\s*"actions"\s*:/);
                if (actionsIdx < 0) break;
                const jsonStr = extractBalancedJson(out, actionsIdx);
                if (jsonStr) {
                    out = out.slice(0, actionsIdx) + out.slice(actionsIdx + jsonStr.length);
                } else {
                    out = out.slice(0, actionsIdx);
                    break;
                }
            }

            const typeRe = new RegExp(`\\{\\s*"type"\\s*:\\s*"(${ACTION_TYPES})"`, 'g');
            const removals = [];
            let m;
            while ((m = typeRe.exec(out)) !== null) {
                const jsonStr = extractBalancedJson(out, m.index);
                if (jsonStr) removals.push({ start: m.index, end: m.index + jsonStr.length });
            }
            for (let i = removals.length - 1; i >= 0; i--) {
                const { start, end } = removals[i];
                out = out.slice(0, start) + out.slice(end);
            }

            out = out.replace(/\]\s*\}\s*/g, ' ').trim();
            out = out.replace(/\{\s*"actions"\s*:\s*\[/g, '').trim();
            out = fixHexEmojiLiterals(out);
            out = out.replace(/\n{3,}/g, '\n\n').trim();
            return out;
        };

        const buildActionSummaryIntro = (actions, fallbackText) => {
            if (!actions?.length) return fallbackText || '';

            const books = actions.filter(a => a.type === 'create_book');
            const groups = actions.filter(a => a.type === 'create_group');
            const notes = actions.filter(a => a.type === 'create_note');
            const edits = actions.filter(a => a.type === 'edit_note' || a.type === 'edit_book');
            const deletes = actions.filter(a => a.type === 'delete_note' || a.type === 'delete_group');
            const bookName = books[0]?.name || groups[0]?.book || notes[0]?.book || null;

            const lines = [];
            const cleanedFallback = cleanNotebookDisplayText(fallbackText || '');
            const shortFallback = cleanedFallback
                .split('\n')
                .filter(l => l.trim())
                .filter(l => !/^(?:#+\s*)?(?:book|group \d|i propose|here is my proposal)/i.test(l.trim()))
                .filter(l => !/\{\s*"type"/.test(l))
                .filter(l => !/```/.test(l))
                .slice(0, 3)
                .join('\n')
                .trim();

            if (shortFallback && shortFallback.length < 350 && !/\{\s*"type"/.test(shortFallback)) {
                lines.push(shortFallback);
                lines.push('');
            }

            if (bookName && (books.length || groups.length || notes.length)) {
                const stats = [];
                if (groups.length) stats.push(`${groups.length} group${groups.length !== 1 ? 's' : ''}`);
                if (notes.length) stats.push(`${notes.length} note${notes.length !== 1 ? 's' : ''}`);
                lines.push(`### ${bookName}${stats.length ? ` · ${stats.join(' · ')}` : ''}`);
                lines.push('');
            }

            if (groups.length) {
                groups.forEach(g => {
                    const groupNotes = notes.filter(n => n.group === g.name).map(n => n.title);
                    lines.push(`- <span style="color:#4ade80;">+ 📁 **${g.name}**</span> — ${groupNotes.length ? groupNotes.map(t => `<span style="color:#4ade80;">${t}</span>`).join(', ') : '(empty)'}`);
                });
                const ungrouped = notes.filter(n => !n.group || !groups.some(g => g.name === n.group));
                if (ungrouped.length) {
                    lines.push(`- **Other notes** — ${ungrouped.map(n => `<span style="color:#4ade80;">+ ${n.title}</span>`).join(', ')}`);
                }
                lines.push('');
            } else if (notes.length) {
                notes.forEach(n => lines.push(`- <span style="color:#4ade80;">+ ${n.title}</span>`));
                lines.push('');
            }

            if (edits.length) lines.push(`_✏️ ${edits.length} edit${edits.length !== 1 ? 's' : ''} proposed_`);
            if (deletes.length) lines.push(`<span style="color:#f87171;">_🗑️ ${deletes.length} deletion${deletes.length !== 1 ? 's' : ''} proposed_</span>`);

            if (!lines.length) lines.push('I propose the following notebook changes:');
            lines.push('**Review and approve each action below.**');
            return lines.join('\n').trim();
        };

        const needsActionRepair = (responseText, parsedActions) => {
            if (!responseText) return false;
            const rawCount = countRawActionObjects(responseText);
            const parsedCount = parsedActions?.length || 0;
            if (/\{\s*"actions"\s*:/.test(responseText) && parsedCount === 0) return true;
            if (rawCount > parsedCount) return true;
            const display = cleanNotebookDisplayText(responseText);
            if (/\{\s*"type"\s*:/.test(display) || /"content"\s*:\s*"/.test(display)) return true;
            return false;
        };

        const tryParseSingleAction = (objStr) => {
            if (!objStr) return null;
            let cleaned = objStr.trim();
            if (!cleaned.startsWith('{')) cleaned = '{' + cleaned;
            if (!cleaned.endsWith('}')) {
                const last = cleaned.lastIndexOf('}');
                if (last > 0) cleaned = cleaned.slice(0, last + 1);
            }
            cleaned = escapeRawNewlinesInJson(cleaned);
            try {
                const parsed = JSON.parse(cleaned);
                if (parsed && parsed.type) {
                    if (parsed.content) parsed.content = fixHexEmojiLiterals(parsed.content);
                    return parsed;
                }
            } catch (e) { /* fall through to field extraction */ }

            const typeMatch = cleaned.match(/"type"\s*:\s*"([^"]+)"/);
            if (!typeMatch) return null;
            const action = { type: typeMatch[1] };

            const simpleFields = ['name', 'title', 'group', 'book', 'collection', 'target', 'coverColor', 'coverPattern', 'coverImage'];
            for (const field of simpleFields) {
                const re = new RegExp(`"${field}"\\s*:\\s*(null|"(?:[^"\\\\]|\\\\.)*")`);
                const m = cleaned.match(re);
                if (m) action[field] = m[1] === 'null' ? null : m[1].slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
            }

            const contentKeyMatch = cleaned.match(/"content(?:__)?"\s*:\s*"/);
            if (contentKeyMatch) {
                const start = contentKeyMatch.index + contentKeyMatch[0].length;
                let content = '';
                let i = start;
                while (i < cleaned.length) {
                    const c = cleaned[i];
                    if (c === '\\' && i + 1 < cleaned.length) {
                        content += cleaned[i + 1];
                        i += 2;
                        continue;
                    }
                    if (c === '"') {
                        const rest = cleaned.slice(i + 1).trimStart();
                        if (!rest.length || rest.startsWith('}') || /^,\s*"(?:book|group|title|target|name|type|collection|cover)/.test(rest)) {
                            break;
                        }
                        content += '"';
                        i++;
                        continue;
                    }
                    content += c;
                    i++;
                }
                action.content = content.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
                action.content = fixHexEmojiLiterals(action.content);
            }

            if (action.content) action.content = fixHexEmojiLiterals(action.content);
            return action.type ? action : null;
        };

        const extractActionsLenient = (text) => {
            if (!text) return null;
            const typeRe = new RegExp(`\\{\\s*"type"\\s*:\\s*"(${ACTION_TYPES})"`, 'g');
            const actions = [];
            let m;
            while ((m = typeRe.exec(text)) !== null) {
                const jsonStr = extractBalancedJson(text, m.index);
                if (!jsonStr) continue;
                const action = tryParseSingleAction(jsonStr);
                if (action?.type) actions.push(action);
            }
            const deduped = dedupeActions(actions);
            return deduped.length ? sortActionsForDisplay(deduped) : null;
        };

        const stripActionsJsonFromText = (text) => cleanNotebookDisplayText(text);

        const tryParseActionsJson = (jsonStr) => {
            if (!jsonStr) return null;
            
            let cleaned = jsonStr.trim();
            
            // Rename content__ key to content
            cleaned = cleaned.replace(/"content__":/g, '"content":');
            
            // Fix double double-quotes typo: "content":""#... -> "content":"#... or "content__":""#... -> "content":"#...
            cleaned = cleaned.replace(/"content"\s*:\s*""(#|[^,\s"\}])/g, '"content":"$1');
            cleaned = cleaned.replace(/"content__"\s*:\s*""(#|[^,\s"\}])/g, '"content":"$1');
            
            // Escape raw newlines inside JSON string literals
            cleaned = escapeRawNewlinesInJson(cleaned);
            
            const attempts = [
                cleaned,
                cleaned.replace(/,\s*([}\]])/g, '$1'), // trailing commas
            ];
            for (const attempt of attempts) {
                try {
                    const parsed = JSON.parse(attempt);
                    if (parsed && Array.isArray(parsed.actions) && parsed.actions.length) {
                        return parsed.actions;
                    }
                } catch (e) { /* try next */ }
            }

            const lenient = extractActionsLenient(cleaned);
            if (lenient) return lenient;

            const lenientFull = extractActionsLenient(jsonStr);
            if (lenientFull) return lenientFull;

            const innerMatch = cleaned.match(/"actions"\s*:\s*\[([\s\S]*)\]\s*\}?/);
            if (innerMatch) {
                const lenientInner = extractActionsLenient('[' + innerMatch[1] + ']');
                if (lenientInner) return lenientInner;
            }

            return null;
        };

        const extractProposedActions = (responseText) => {
            let proposedActions = [];

            const deusMatch = responseText.match(/```deus-actions\s*([\s\S]*?)```/i);
            if (deusMatch) {
                proposedActions = normalizeProposedActions(tryParseActionsJson(deusMatch[1]) || []);
                if (proposedActions.length) {
                    return { proposedActions, displayText: cleanNotebookDisplayText(responseText) };
                }
            }

            const fenceRegex = /```(?:json|deus-actions)?\s*([\s\S]*?)```/gi;
            let fenceMatch;
            while ((fenceMatch = fenceRegex.exec(responseText)) !== null) {
                if (!fenceMatch[1].includes('"actions"') && !fenceMatch[1].includes('"type"')) continue;
                const block = fenceMatch[1].trim();
                const jsonStart = block.indexOf('{"actions"');
                const jsonStr = jsonStart >= 0 ? extractBalancedJson(block, jsonStart) : block;
                proposedActions = normalizeProposedActions(tryParseActionsJson(jsonStr) || extractActionsLenient(block) || []);
                if (proposedActions.length) {
                    return { proposedActions, displayText: cleanNotebookDisplayText(responseText) };
                }
            }

            const rawIdx = responseText.search(/\{\s*"actions"\s*:/);
            if (rawIdx >= 0) {
                const jsonStr = extractBalancedJson(responseText, rawIdx) || responseText.slice(rawIdx);
                proposedActions = normalizeProposedActions(tryParseActionsJson(jsonStr) || []);
                if (proposedActions.length) {
                    return { proposedActions, displayText: cleanNotebookDisplayText(responseText) };
                }
            }

            const lenientOnly = extractActionsLenient(responseText);
            if (lenientOnly?.length) {
                return { proposedActions: normalizeProposedActions(lenientOnly), displayText: cleanNotebookDisplayText(responseText) };
            }

            return { proposedActions: [], displayText: cleanNotebookDisplayText(responseText) };
        };

        const normalizeProposedActions = (actions) => {
            const normalized = (actions || []).map(a => {
                if ((a.type === 'create_note' || a.type === 'edit_note') && a.content) {
                    return { ...a, content: normalizeNoteMarkdown(a.content) };
                }
                return a;
            });
            return sortActionsForDisplay(dedupeActions(normalized));
        };

        const stripActionsForHistory = (text) => {
            const { displayText } = extractProposedActions(text);
            return displayText || '[Proposed notebook changes — use Approve buttons in chat]';
        };

        const isNbAgentConfirmation = (text) => {
            const t = text.trim().toLowerCase();
            return /^(yes|yep|yeah|yup|sure|ok(?:ay)?|sounds good|approve(?:\s+all)?|go ahead|do it|proceed|confirm(?:ed)?|looks good|perfect|great|please do|let'?s do it|do that|create it|make it|build it|go for it)[\s!.?]*$/.test(t);
        };

        const renderNbAgentActionReply = (body, displayText, proposedActions, userQuery) => {
            const aiCont = document.createElement('div');
            aiCont.className = 'ai-message-wrapper';
            aiCont.innerHTML = `<canvas class="mini-eye-canvas" width="512" height="512"></canvas>`;
            const aiMsg = document.createElement('div');
            aiMsg.className = 'chat-message ai';
            const intro = proposedActions.length
                ? buildActionSummaryIntro(proposedActions, displayText)
                : (displayText || (proposedActions.length ? 'I propose the following changes — review and approve each action below:' : ''));
            aiMsg.innerHTML = intro ? marked.parse(intro) : '';
            if (proposedActions.length > 0) {
                aiMsg.classList.add('has-actions');
                aiMsg.appendChild(renderActionCards(proposedActions));
                nbLastProposedActions = proposedActions;
            }
            addAiMsgTools(aiMsg, intro || displayText, userQuery);
            aiCont.appendChild(aiMsg);
            body.appendChild(aiCont);
            body.scrollTop = body.scrollHeight;
        };

        const handleNbAgentImage = (file) => {
            compressImage(file, (dataUrl) => {
                nbAgentAttachedImage = dataUrl;
                document.getElementById('nbAgentAttachThumb').src = dataUrl;
                document.getElementById('nbAgentAttachPreview').style.display = 'flex';
                if (window.DeusSounds) DeusSounds.notify();
            });
        };

        const clearNbAgentImage = () => {
            nbAgentAttachedImage = null;
            document.getElementById('nbAgentAttachPreview').style.display = 'none';
        };

        // Notebook Agent API Logic
        const getNbAgentLocation = () => {
            if (!activeBookId) {
                return [{ label: 'Library', active: true }];
            }
            const crumbs = [{ label: 'Library', active: false }];
            const book = notebookData.books.find(b => b.id === activeBookId);
            if (!book) return [{ label: 'Library', active: true }];

            if (book.collectionId) {
                const col = notebookData.bookCollections.find(c => c.id === book.collectionId);
                crumbs.push({ label: col ? col.name : 'Uncategorized', active: false });
            }

            if (!activeNoteId) {
                crumbs.push({ label: book.name, active: true });
                return crumbs;
            }

            crumbs.push({ label: book.name, active: false });
            const note = notebookData.notes.find(n => n.id === activeNoteId);
            if (note) {
                if (note.groupId) {
                    const group = notebookData.groups.find(g => g.id === note.groupId);
                    if (group) crumbs.push({ label: group.name, active: false });
                }
                crumbs.push({ label: note.title || 'Untitled Note', active: true });
            } else {
                crumbs.push({ label: 'No page open', active: true });
            }
            return crumbs;
        };

        const updateNbAgentContext = () => {
            const el = document.getElementById('nbAgentLocation');
            if (!el) return;
            const crumbs = getNbAgentLocation();
            const aiMeta = getContextAiMeta();
            const aiLabel = getStoredAiLabel(aiMeta);
            const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
            const crumbsHtml = crumbs.map((c, i) => {
                const sep = i > 0 ? '<span class="nb-loc-sep">›</span>' : '';
                return `${sep}<span class="nb-loc-crumb${c.active ? ' active' : ''}" title="${esc(c.label)}">${esc(c.label)}</span>`;
            }).join('');
            const modelHtml = aiLabel ? `<span class="nb-loc-model">${createAiModelTagEl(aiLabel).outerHTML}</span>` : '';
            el.innerHTML = `<span class="nb-loc-label">Working location</span>${crumbsHtml}${modelHtml}`;
            const activeCrumb = crumbs.find(c => c.active) || crumbs[crumbs.length - 1];
            const fab = document.getElementById('nbAgentFab');
            if (fab && activeCrumb) fab.title = `Notebook AI — ${activeCrumb.label}`;
        };

        const toggleNbAgentCollapse = () => {
            const wrap = document.getElementById('nbAgentPanelWrap');
            const tab = document.getElementById('nbAgentCollapseTab');
            if (!wrap) return;
            wrap.classList.toggle('collapsed');
            const collapsed = wrap.classList.contains('collapsed');
            if (tab) {
                tab.title = collapsed ? 'Expand panel' : 'Collapse panel';
                tab.setAttribute('aria-label', collapsed ? 'Expand AI panel' : 'Collapse AI panel');
            }
        };

        const toggleNbAgent = () => {
            const wrap = document.getElementById('nbAgentPanelWrap');
            if (!wrap) return;
            wrap.classList.toggle('panel-open');
            if (wrap.classList.contains('panel-open')) {
                wrap.classList.remove('collapsed');
                const tab = document.getElementById('nbAgentCollapseTab');
                if (tab) {
                    tab.title = 'Collapse panel';
                    tab.setAttribute('aria-label', 'Collapse AI panel');
                }
                if (window.matchMedia('(max-width: 720px)').matches) closeMobileSidebar();
                updateNbAgentContext();
                renderNbChatMessages();
                document.getElementById('nbAgentInput').focus();
            }
        };

        // Close the AI chat when clicking anywhere outside it (except the FAB and the diff review)
        document.addEventListener('click', (e) => {
            const wrap = document.getElementById('nbAgentPanelWrap');
            if (!wrap || !wrap.classList.contains('panel-open')) return;
            if (e.target.closest('#nbAgentPanelWrap') || e.target.closest('#nbAgentFab') || e.target.closest('#aiDiffReview')) return;
            wrap.classList.remove('panel-open');
        });

        // Collapse expanded book stacks when tapping outside
        document.addEventListener('click', (e) => {
            if (e.target.closest('.stack-wrapper') || e.target.closest('.single-book-item') || e.target.closest('.book-card.in-stack')) return;
            closeAllStackPanels();
        });

        const toggleNbSettings = () => {
            const panel = document.getElementById('nbAgentSettings');
            panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
        };

        // ===================== Message Controls (copy, speak, rewind, edit, stop) =====================
        const NB_MSG_ICONS = {
            copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
            speak: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>',
            rewind: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>',
            edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
            stop: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="1"></rect></svg>'
        };

        const nbMsgIconBtn = (icon, title, onClick) => {
            const btn = document.createElement('button');
            btn.innerHTML = NB_MSG_ICONS[icon];
            btn.title = title;
            btn.onclick = onClick;
            return btn;
        };

        const nbCopyText = (text, btn) => {
            navigator.clipboard.writeText(text).then(() => {
                btn.classList.add('active');
                setTimeout(() => btn.classList.remove('active'), 1200);
            });
        };

        const nbToggleSpeak = (text, btn) => {
            // Respect the site-wide mute toggle
            if (window.DeusSounds && DeusSounds.isMuted && DeusSounds.isMuted()) return;
            if (window.speechSynthesis.speaking) {
                speechSynthesis.cancel();
                document.querySelectorAll('.msg-actions-bar button.active').forEach(b => b.classList.remove('active'));
                return;
            }
            // Strip markdown to plain text for natural speech
            const tmp = document.createElement('div');
            tmp.innerHTML = marked.parse(text);
            const u = new SpeechSynthesisUtterance(tmp.textContent);
            u.onend = () => btn.classList.remove('active');
            u.onerror = () => btn.classList.remove('active');
            btn.classList.add('active');
            speechSynthesis.speak(u);
        };

        const addUserMsgTools = (uMsg, q) => {
            const tools = document.createElement('div');
            tools.className = 'msg-actions-bar';
            tools.appendChild(nbMsgIconBtn('edit', 'Edit and resend', () => {
                const input = document.getElementById('nbAgentInput');
                input.value = q;
                input.focus();
            }));
            tools.appendChild(nbMsgIconBtn('copy', 'Copy', (e) => nbCopyText(q, e.currentTarget)));
            uMsg.appendChild(tools);
        };

        const addAiMsgTools = (aiMsg, text, q) => {
            const tools = document.createElement('div');
            tools.className = 'msg-actions-bar';
            tools.appendChild(nbMsgIconBtn('copy', 'Copy response', (e) => nbCopyText(text, e.currentTarget)));
            tools.appendChild(nbMsgIconBtn('speak', 'Read aloud', (e) => nbToggleSpeak(text, e.currentTarget)));
            tools.appendChild(nbMsgIconBtn('rewind', 'Regenerate response', () => sendNotebookAgentQuery(q)));
            aiMsg.appendChild(tools);
        };

        let nbAgentAbortCtrl = null;

        const renderNbChatMessages = () => {
            const body = document.getElementById('nbAgentBody');
            body.innerHTML = '';

            nbAgentHistory.forEach((msg, idx) => {
                const isUser = msg.role === 'user';
                const container = document.createElement('div');
                container.className = isUser ? 'user-message-wrapper' : 'ai-message-wrapper';

                if (!isUser) {
                    container.innerHTML = `<canvas class="mini-eye-canvas" width="512" height="512"></canvas>`;
                }

                const bubble = document.createElement('div');
                bubble.className = `chat-message ${isUser ? 'user' : 'ai'}`;

                if (isUser) {
                    if (msg.isEditing) {
                        bubble.style.width = '100%';
                        bubble.style.maxWidth = '100%';
                        
                        const textarea = document.createElement('textarea');
                        textarea.className = 'nb-agent-edit-textarea';
                        textarea.value = msg.content;
                        textarea.style.cssText = 'width:100%; min-height:80px; background:rgba(0,0,0,0.4); border:1px solid var(--border-color); color:#fff; padding:8px; border-radius:6px; outline:none; resize:vertical; font-size:13px; font-family:inherit;';
                        
                        const btnGroup = document.createElement('div');
                        btnGroup.style.cssText = 'display:flex; gap:8px; margin-top:8px; justify-content:flex-end;';

                        const saveBtn = document.createElement('button');
                        saveBtn.className = 'nb-action-btn';
                        saveBtn.innerText = 'Save';
                        saveBtn.onclick = () => {
                            const newText = textarea.value.trim();
                            if (!newText) return;
                            
                            // Restore state from snapshot
                            if (msg.dbSnapshot) {
                                try {
                                    notebookData = JSON.parse(msg.dbSnapshot);
                                    saveData();
                                    if (homeView.style.display !== 'none') renderHomeView();
                                    if (activeBookId) {
                                        renderTree();
                                        renderSidebarBookPreview();
                                    }
                                } catch(e) { console.error('Failed to restore snapshot:', e); }
                            }
                            
                            // Slice history to discard everything from this point
                            nbAgentHistory = nbAgentHistory.slice(0, idx);
                            renderNbChatMessages();
                            sendNotebookAgentQuery(newText);
                        };

                        const cancelBtn = document.createElement('button');
                        cancelBtn.className = 'nb-action-btn';
                        cancelBtn.innerText = 'Cancel';
                        cancelBtn.onclick = () => {
                            msg.isEditing = false;
                            renderNbChatMessages();
                        };

                        btnGroup.appendChild(saveBtn);
                        btnGroup.appendChild(cancelBtn);
                        bubble.appendChild(textarea);
                        bubble.appendChild(btnGroup);
                    } else {
                        bubble.innerText = msg.content;
                        if (msg.image) {
                            const img = document.createElement('img');
                            img.src = msg.image;
                            img.style.cssText = 'display:block; max-width:120px; max-height:90px; border-radius:4px; margin-top:6px; border:1px solid rgba(255,255,255,0.2);';
                            bubble.appendChild(img);
                        }

                        const tools = document.createElement('div');
                        tools.className = 'msg-actions-bar';
                        tools.appendChild(nbMsgIconBtn('edit', 'Edit in-place', () => {
                            msg.isEditing = true;
                            renderNbChatMessages();
                        }));
                        tools.appendChild(nbMsgIconBtn('copy', 'Copy', (e) => nbCopyText(msg.content, e.currentTarget)));
                        bubble.appendChild(tools);
                    }
                } else {
                    let { proposedActions, displayText } = extractProposedActions(msg.content);
                    if ((!proposedActions || !proposedActions.length) && Array.isArray(msg.proposedActions) && msg.proposedActions.length) {
                        proposedActions = msg.proposedActions;
                        displayText = stripActionsJsonFromText(msg.content);
                    }
                    if (proposedActions.length) nbLastProposedActions = proposedActions;

                    let intro = displayText;
                    if (!proposedActions.length && /\{\s*"actions"\s*:/.test(msg.content)) {
                        intro = 'I tried to propose notebook changes, but the action JSON was malformed.\n\n**Please ask me to try again** — I will return properly formatted actions you can approve.';
                    } else if (proposedActions.length) {
                        intro = buildActionSummaryIntro(proposedActions, displayText);
                    } else if (!intro) {
                        intro = msg.content;
                    }
                    
                    bubble.innerHTML = marked.parse(intro);

                    if (proposedActions.length > 0) {
                        bubble.classList.add('has-actions');
                        const actionsWrap = document.createElement('div');
                        actionsWrap.className = 'nb-agent-actions-wrap';

                        proposedActions.forEach((action, actionIdx) => {
                            const card = document.createElement('div');
                            card.className = 'nb-agent-action-card';
                            const desc = describeAction(action);

                            const info = document.createElement('div');
                            info.className = 'nb-agent-action-info';
                            info.style.cssText = 'flex: 1; min-width: 0;';
                            info.innerHTML = `<span class="nb-agent-action-icon">${desc.icon}</span><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${desc.label}</span>`;

                            const btns = document.createElement('div');
                            btns.className = 'nb-agent-action-btns';

                            const statusSpan = document.createElement('span');
                            statusSpan.className = 'nb-agent-action-status';

                            const settle = (text, color) => {
                                btns.innerHTML = '';
                                statusSpan.textContent = text;
                                statusSpan.style.color = color;
                                btns.appendChild(statusSpan);
                            };

                            const approvedState = msg.actionStates ? msg.actionStates[actionIdx] : null;
                            const approvedResult = msg.actionResults ? msg.actionResults[actionIdx] : '';

                            if (approvedState === 'approved') {
                                settle(approvedResult || '✓ Approved', '#4ade80');
                            } else if (approvedState === 'rejected') {
                                settle('✗ Rejected', '#f87171');
                            } else {
                                const rejectBtn = document.createElement('button');
                                rejectBtn.className = 'nb-agent-btn reject';
                                rejectBtn.innerText = 'Reject';
                                rejectBtn.onclick = () => {
                                    if (!msg.actionStates) msg.actionStates = [];
                                    if (!msg.actionResults) msg.actionResults = [];
                                    msg.actionStates[actionIdx] = 'rejected';
                                    msg.actionResults[actionIdx] = '✗ Rejected';
                                    settle('✗ Rejected', '#f87171');
                                };

                                const approveBtn = document.createElement('button');
                                approveBtn.className = 'nb-agent-btn approve';
                                approveBtn.innerText = 'Approve';
                                approveBtn.onclick = async () => {
                                    approveBtn.disabled = true;
                                    rejectBtn.disabled = true;
                                    await runSingleAgentApproval(action, msg, actionIdx, settle);
                                };

                                btns.appendChild(approveBtn);
                                btns.appendChild(rejectBtn);
                            }

                            card.appendChild(info);
                            card.appendChild(btns);

                            if (action.type === 'edit_book' && (action.coverImage !== undefined || action.coverColor !== undefined || action.coverPattern !== undefined)) {
                                const book = resolveBookTarget(action.target);
                                if (book) {
                                    const preview = document.createElement('div');
                                    preview.className = 'nb-agent-cover-preview';
                                    const before = { coverImage: book.coverImage, coverColor: book.coverColor, coverPattern: book.coverPattern };
                                    const after = {
                                        coverImage: action.coverImage !== undefined ? resolveActionImage(action.coverImage) : book.coverImage,
                                        coverColor: action.coverColor !== undefined ? action.coverColor : book.coverColor,
                                        coverPattern: action.coverPattern !== undefined ? action.coverPattern : book.coverPattern
                                    };
                                    preview.appendChild(makeCoverThumb(before));
                                    const arrow = document.createElement('span');
                                    arrow.textContent = '→';
                                    preview.appendChild(arrow);
                                    preview.appendChild(makeCoverThumb(after));
                                    const lbl = document.createElement('span');
                                    lbl.textContent = 'cover: current → proposed';
                                    preview.appendChild(lbl);
                                    card.appendChild(preview);
                                }
                            }

                            actionsWrap.appendChild(card);
                        });

                        const pendingIndices = proposedActions.map((_, i) => i).filter(i => !msg.actionStates || !msg.actionStates[i]);
                        if (proposedActions.length > 1 && pendingIndices.length > 0) {
                            const allBar = document.createElement('div');
                            allBar.className = 'nb-agent-action-card';
                            allBar.style.justifyContent = 'flex-end';
                            const approveAll = document.createElement('button');
                            approveAll.className = 'nb-agent-btn approve';
                            approveAll.innerText = `Approve All (${pendingIndices.length})`;
                            approveAll.onclick = async () => {
                                approveAll.disabled = true;
                                const batchItems = pendingIndices.map(actionIdx => {
                                    const card = actionsWrap.children[actionIdx];
                                    return {
                                        action: proposedActions[actionIdx],
                                        actionIdx,
                                        settle: (text, color) => {
                                            const cardBtns = card?.querySelector('.nb-agent-action-btns');
                                            if (cardBtns) {
                                                cardBtns.innerHTML = '';
                                                const statusSpan = document.createElement('span');
                                                statusSpan.className = 'nb-agent-action-status';
                                                statusSpan.textContent = text;
                                                statusSpan.style.color = color;
                                                cardBtns.appendChild(statusSpan);
                                            }
                                        }
                                    };
                                });
                                await runBatchAgentApproval(batchItems, msg);
                                allBar.remove();
                            };
                            allBar.appendChild(approveAll);
                            actionsWrap.appendChild(allBar);
                        }

                        bubble.appendChild(actionsWrap);
                    } else if (activeNoteId && displayText) {
                        const actions = document.createElement('div'); actions.className = 'nb-msg-actions';
                        const appendBtn = document.createElement('button'); appendBtn.className = 'nb-action-btn'; appendBtn.innerText = 'Append to Note';
                        appendBtn.onclick = () => {
                            const note = notebookData.notes.find(n => n.id === activeNoteId);
                            if(note) {
                                note.content += (note.content ? '\n\n' : '') + msg.content;
                                document.getElementById('markdownInput').value = note.content;
                                updateActiveNote();
                                renderPreview();
                            }
                        };
                        actions.appendChild(appendBtn);
                        bubble.appendChild(actions);
                    }

                    const tools = document.createElement('div');
                    tools.className = 'msg-actions-bar';
                    tools.appendChild(nbMsgIconBtn('copy', 'Copy response', (e) => nbCopyText(displayText || msg.content, e.currentTarget)));
                    tools.appendChild(nbMsgIconBtn('speak', 'Read aloud', (e) => nbToggleSpeak(displayText || msg.content, e.currentTarget)));
                    
                    tools.appendChild(nbMsgIconBtn('rewind', 'Rewind to here', () => {
                        if (!confirm('Rewind conversation to this message? All messages after this will be removed and changes reverted.')) return;
                        
                        const userIdx = idx - 1;
                        if (userIdx >= 0 && nbAgentHistory[userIdx] && nbAgentHistory[userIdx].dbSnapshot) {
                            try {
                                notebookData = JSON.parse(nbAgentHistory[userIdx].dbSnapshot);
                                saveData();
                                if (homeView.style.display !== 'none') renderHomeView();
                                if (activeBookId) {
                                    renderTree();
                                    renderSidebarBookPreview();
                                }
                            } catch(e) { console.error('Failed to restore snapshot:', e); }
                            
                            const queryText = nbAgentHistory[userIdx].content;
                            nbAgentHistory = nbAgentHistory.slice(0, userIdx);
                            renderNbChatMessages();
                            sendNotebookAgentQuery(queryText);
                        }
                    }));
                    bubble.appendChild(tools);
                }

                container.appendChild(bubble);
                body.appendChild(container);
            });

            const lastAiMsg = body.querySelector('.ai-message-wrapper:last-child');
            if (lastAiMsg && window.DeusLiquidEye) {
                const canvas = lastAiMsg.querySelector('canvas.mini-eye-canvas');
                if (canvas) {
                    DeusLiquidEye.initMiniEye(canvas);
                }
            }

            body.scrollTop = body.scrollHeight;
        };

        const sendNotebookAgentQuery = async (regenQuery = null) => {
            const input = document.getElementById('nbAgentInput');
            let q = regenQuery !== null ? regenQuery : input.value.trim();
            if (!q) return;
            if (regenQuery === null) {
                input.value = '';
            }

            // Consume a pending image attachment
            let sentImage = null;
            if (regenQuery === null) {
                sentImage = nbAgentAttachedImage;
                if (sentImage) {
                    nbAgentImageForActions = sentImage;
                    clearNbAgentImage();
                }
            }

            // Check if this query is already the last message in history
            const lastMsg = nbAgentHistory[nbAgentHistory.length - 1];
            if (!lastMsg || lastMsg.role !== 'user' || lastMsg.content !== q) {
                nbAgentHistory.push({
                    role: 'user',
                    content: q,
                    image: sentImage,
                    dbSnapshot: JSON.stringify(notebookData)
                });
            }

            renderNbChatMessages();

            // Check for confirmation — replay last proposed actions
            if (isNbAgentConfirmation(q)) {
                if (!nbLastProposedActions || !nbLastProposedActions.length) {
                    for (let i = nbAgentHistory.length - 1; i >= 0; i--) {
                        if (nbAgentHistory[i].role !== 'assistant') continue;
                        const recovered = (nbAgentHistory[i].proposedActions && nbAgentHistory[i].proposedActions.length)
                            ? nbAgentHistory[i].proposedActions
                            : extractProposedActions(nbAgentHistory[i].content).proposedActions;
                        if (recovered && recovered.length) {
                            nbLastProposedActions = recovered;
                            break;
                        }
                    }
                }
                if (nbLastProposedActions && nbLastProposedActions.length) {
                    nbAgentHistory.push({
                        role: 'assistant',
                        content: 'Great — here are the proposed changes. Approve each action below (or use **Approve All**):',
                        proposedActions: [...nbLastProposedActions],
                        actionStates: new Array(nbLastProposedActions.length).fill(null),
                        actionResults: new Array(nbLastProposedActions.length).fill('')
                    });
                    renderNbChatMessages();
                    return;
                }
            }

            const body = document.getElementById('nbAgentBody');
            
            // Context: current book (notebook) ONLY
            const activeBook = notebookData.books.find(b => b.id === activeBookId);
            let structureContext = "";
            if (activeBook) {
                const col = notebookData.bookCollections.find(c => c.id === activeBook.collectionId);
                const coverDesc = activeBook.coverImage ? 'custom image' : `color ${activeBook.coverColor || '#DAD5DC'}, pattern "${activeBook.coverPattern || 'classic'}"`;
                structureContext += `CURRENT NOTEBOOK/BOOK CONTEXT:\n`;
                structureContext += `You are inside and restricted to the book "${activeBook.name}"${col ? ` [collection: "${col.name}"]` : ''} (cover: ${coverDesc}).\n`;
                structureContext += `You MUST ONLY propose changes (creating notes, creating groups, editing notes, deleting notes, deleting groups) inside this specific book "${activeBook.name}". You are NOT allowed to create or modify other books.\n\n`;
                structureContext += `STRUCTURE OF THIS BOOK (with note content):\n`;
                const bGroups = notebookData.groups.filter(g => g.bookId === activeBook.id);
                const bNotes = notebookData.notes.filter(n => n.bookId === activeBook.id);
                if (!bGroups.length && !bNotes.length) {
                    structureContext += `  (empty book)\n`;
                } else {
                    bGroups.forEach(g => {
                        const gNotes = bNotes.filter(n => n.groupId === g.id);
                        structureContext += `  Group "${g.name}":\n`;
                        if (gNotes.length) {
                            gNotes.forEach(n => {
                                const contentPreview = (n.content || '').slice(0, 1500);
                                structureContext += `    Note "${n.title}":\n<<<NOTE\n${contentPreview}${n.content && n.content.length > 1500 ? '\n...(truncated)' : ''}\nNOTE>>>\n`;
                            });
                        } else {
                            structureContext += `    (no notes)\n`;
                        }
                    });
                    const loose = bNotes.filter(n => !n.groupId);
                    if (loose.length) {
                        structureContext += `  Ungrouped notes:\n`;
                        loose.forEach(n => {
                            const contentPreview = (n.content || '').slice(0, 1500);
                            structureContext += `    Note "${n.title}":\n<<<NOTE\n${contentPreview}${n.content && n.content.length > 1500 ? '\n...(truncated)' : ''}\nNOTE>>>\n`;
                        });
                    }
                }
            } else {
                structureContext += `FULL NOTEBOOK LIBRARY:\n`;
                structureContext += `Collections: ${notebookData.bookCollections.length ? notebookData.bookCollections.map(c => `"${c.name}"`).join(', ') : '(none)'}\n`;
                if (notebookData.books.length) {
                    notebookData.books.forEach(b => {
                        const col = notebookData.bookCollections.find(c => c.id === b.collectionId);
                        const coverDesc = b.coverImage ? 'custom image' : `color ${b.coverColor || '#DAD5DC'}, pattern "${b.coverPattern || 'classic'}"`;
                        structureContext += `Book "${b.name}"${col ? ` [collection: "${col.name}"]` : ''} (cover: ${coverDesc}):\n`;
                        const bGroups = notebookData.groups.filter(g => g.bookId === b.id);
                        const bNotes = notebookData.notes.filter(n => n.bookId === b.id);
                        if (!bGroups.length && !bNotes.length) { structureContext += `  (empty)\n`; return; }
                        bGroups.forEach(g => {
                            const gNotes = bNotes.filter(n => n.groupId === g.id);
                            structureContext += `  Group "${g.name}":\n`;
                            if (gNotes.length) {
                                gNotes.forEach(n => {
                                    const contentPreview = (n.content || '').slice(0, 800);
                                    structureContext += `    Note "${n.title}":\n<<<NOTE\n${contentPreview}${n.content && n.content.length > 800 ? '\n...(truncated)' : ''}\nNOTE>>>\n`;
                                });
                            } else {
                                structureContext += `    (no notes)\n`;
                            }
                        });
                        const loose = bNotes.filter(n => !n.groupId);
                        if (loose.length) {
                            structureContext += `  Ungrouped notes:\n`;
                            loose.forEach(n => {
                                const contentPreview = (n.content || '').slice(0, 800);
                                structureContext += `    Note "${n.title}":\n<<<NOTE\n${contentPreview}${n.content && n.content.length > 800 ? '\n...(truncated)' : ''}\nNOTE>>>\n`;
                            });
                        }
                    });
                } else {
                    structureContext += `(no books yet)\n`;
                }
            }

            let noteContext = "No note is currently open.";
            if (activeNoteId) {
                const note = notebookData.notes.find(n => n.id === activeNoteId);
                if (note) {
                    noteContext = `The currently open note is "${note.title}". Its full content:\n<<<NOTE_CONTENT\n${note.content}\nNOTE_CONTENT>>>`;
                }
            }

            const sysPrompt = `You are the Notebook AI Agent, a professional assistant integrated into the user's notebook. You can chat normally AND you can create/edit/organize content in the notebook through actions that the user must confirm.

${buildWebsiteContext()}

${structureContext}

${noteContext}

CAPABILITIES - When the user asks you to create, write, edit, fix, reorganize or delete anything in the notebook, you MUST append at the very END of your reply exactly one fenced code block labeled deus-actions containing JSON in this schema:

\`\`\`deus-actions
{"actions":[
  {"type":"create_book","name":"Book Name","collection":"optional collection name or null","coverColor":"#hex (optional)","coverPattern":"''|blueprint|dots|lines|none (optional)","coverImage":"URL, 'attached', or null (optional)"},
  {"type":"edit_book","target":"exact book name, or 'current' for the open book","name":"new name (optional)","collection":"collection name, or null to remove (optional)","coverColor":"#hex color (optional)","coverPattern":"one of: '' (classic), 'blueprint', 'dots', 'lines', 'none' (solid) (optional)","coverImage":"image URL, or 'attached' to use the image the user attached in this chat, or null to remove the image (optional)"},
  {"type":"create_group","name":"Group Name","book":"book name (optional, defaults to the open book)"},
  {"type":"create_note","title":"Note Title","group":"Group Name or null","book":"book name (optional)","content":"full markdown content of the new note"},
  {"type":"edit_note","target":"exact note title, or 'current' for the open note","book":"book name (optional)","content":"the FULL new markdown content of the note after your changes"},
  {"type":"delete_note","target":"exact note title","book":"book name (optional)"},
  {"type":"delete_group","target":"exact group name","book":"book name (optional)"}
]}
\`\`\`

CRITICAL FORMAT RULES:
- ALWAYS wrap the JSON in a \`\`\`deus-actions code fence. NEVER output raw {"actions":...} in the message body.
- The deus-actions block must be valid JSON (escape newlines in strings as \\n, escape quotes inside strings).
- NEVER output literal "nn" or single "n" as line breaks in note content — always use \\n inside JSON strings.
- TOC anchor hrefs must be slugified heading text without backticks (e.g. #phase-1-reconnaissance-discovery).
- Cross-note links use [label](note:Exact Note Title) — NEVER [label](link:Title).
- Put a SHORT human-readable summary (1-3 sentences max) BEFORE the deus-actions block — never inside it.
- NEVER paste note content, code samples, or markdown bodies in the conversational text. All note content belongs ONLY inside create_note "content" fields in the JSON block.
- NEVER list the book architecture in prose (no "Group 1:", "I propose the following architecture", etc.) — the action cards show structure; your text should only briefly state what you are creating.

STRICT RULES:
1. Actions are proposals - the user confirms each one in the UI, so never say you already created something. Say what you propose.
2. NEVER ask the user to confirm your plan or architecture before proposing actions. When asked to create a book/notebook, immediately output the full deus-actions block with create_book, create_group, and create_note actions — do not wait for a "yes" first.
3. For edit_note ALWAYS return the complete resulting note content, not just the changed part. Unchanged lines must be preserved exactly.
4. Use existing book/group/note titles exactly as listed above when targeting them.
5. You may propose multiple actions at once. To build a whole book, propose create_book first, then create_group and create_note actions with the "book" field set to that new book's name — list them in dependency order.
6. If the user is just chatting or asking questions, reply normally WITHOUT a deus-actions block.
7. Keep the text part of your reply brief and professional.
12. For casual greetings or small talk, reply in 1-2 friendly sentences. Do not list capabilities unless the user asks what you can do.
${activeBook ? `8. A book is currently open ("${activeBook.name}"). Scope create_group, create_note, edit_note, and delete actions to this book only (set "book" to "${activeBook.name}"). Do NOT create or modify other books while inside this book.` : `8. No book is open (library/home view). You MAY create new books with create_book, then immediately propose create_group and create_note actions targeting that new book by name. Build the full architecture: book → logical groups → notes with complete markdown content in every create_note.`}
9. Every create_note MUST include full, substantive markdown in "content" — headings, sections, lists, and detail. Never create empty notes or placeholder stubs. If you create a group, also create its notes with complete content in the same action batch.
10. When building a notebook from scratch, use a clear architecture (e.g. Overview, Getting Started, Core Features, Architecture, Reference — adapt to the topic). Propose all groups and notes in one batch after create_book. Always include a "📚 Contents & Index" note linking every other note.
11. When asked to create a notebook/book about DEUS or this website, use WEBSITE KNOWLEDGE to produce a professional multi-group book with rich, thorough markdown notes in each section.

${buildRichMarkdownRules()}

${isGuideBookRequest(q) ? buildGuideBookTemplate(q.replace(/["']/g, '').slice(0, 80)) : ''}

BOOK COVERS & IMAGES:
- With edit_book you can rename a book, move it to a collection, and restyle its cover (color, pattern, image). Only include the fields you want to change.
- You CANNOT generate images yourself. If the user wants an image cover: use an image URL they provided, or the image they attached in this chat (set "coverImage":"attached"). If they gave neither, do NOT propose the action yet - ask them to paste an image URL or attach an image using the image button next to the chat input.
${nbAgentImageForActions ? '- The user HAS attached an image in this chat. To use it as a book cover, set "coverImage":"attached".' : '- No image is currently attached in this chat.'}`;

            const nbAiSystem = sysPrompt + (window.DeusWebSearch ? window.DeusWebSearch.getSystemPromptAppend() : '');
            
            const aiCont = document.createElement('div'); aiCont.className = 'ai-message-wrapper';
            aiCont.innerHTML = `<canvas class="mini-eye-canvas" width="512" height="512"></canvas>`;
            const aiMsg = document.createElement('div'); aiMsg.className = 'chat-message ai'; aiMsg.innerText = 'Thinking...';
            // Stop button while generating
            nbAgentAbortCtrl = new AbortController();
            const thinkingTools = document.createElement('div');
            thinkingTools.className = 'msg-actions-bar';
            const stopBtn = nbMsgIconBtn('stop', 'Stop response', () => nbAgentAbortCtrl.abort());
            stopBtn.classList.add('stop-btn');
            thinkingTools.appendChild(stopBtn);
            aiMsg.appendChild(thinkingTools);
            aiCont.appendChild(aiMsg);
            body.appendChild(aiCont);
            body.scrollTop = body.scrollHeight;
            if (window.DeusLiquidEye) DeusLiquidEye.setMode('thinking');
            startNbProgressPulse(0, 28, 'Planning notebook structure…');

            const aiProvider = nbAiProvider;
            const aiModel = nbAiModel;
            const apiKey = localStorage.getItem(`deus_api_key_${aiProvider}`) || '';
            
            let responseText = "Failed to connect to AI. Please check your API settings in Deus.";
            const historyForApi = nbAgentHistory.map(m => ({
                role: m.role,
                content: m.role === 'assistant' ? stripActionsForHistory(m.content) : m.content
            })).slice(-16);

            let nbPreSearch = null;
            let nbQueryForAi = q;
            const isExplicitSearchRequest = /\b(search the web|search online|search for|look up|google|find info on|find information on|find details about)\b/i.test(q);
            if (window.DeusWebSearch && isExplicitSearchRequest) {
                try {
                    nbPreSearch = await DeusWebSearch.prepareSearchContext(q, nbAgentHistory, (queries) => {
                        aiMsg.innerText = `Searching the web: ${queries}…`;
                        setNbAgentProgress({ phase: 'thinking', label: `Searching the web: ${queries}…`, percent: 20, current: null, total: null });
                    });
                    if (nbPreSearch) {
                        nbQueryForAi = `${q}\n\n${nbPreSearch.formattedForModel}\n\nUse ONLY these results. Do not ask to confirm searching.`;
                    }
                } catch (e) {
                    console.warn('Notebook pre-search failed:', e);
                }
            }

            const runNbAgentAi = async (extraTurns = []) => {
                let text = "Failed to connect to AI. Please check your API settings in Deus.";
                const userContent = extraTurns.length > 0
                    ? `Original request:\n${nbQueryForAi}\n\n${extraTurns.find(t => t.role === 'user')?.content || ''}\n\nReply in the same language as the original request.`
                    : nbQueryForAi;
                if (aiProvider === 'local') {
                    const localMessages = extraTurns.length > 0
                        ? [{ role: 'system', content: nbAiSystem }, { role: 'user', content: userContent }]
                        : [{ role: 'system', content: nbAiSystem }, ...historyForApi, { role: 'user', content: userContent }];
                    const res = await fetch('http://localhost:11434/api/chat', {
                        method: 'POST',
                        signal: nbAgentAbortCtrl.signal,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            model: aiModel || 'llama3',
                            messages: localMessages,
                            stream: false,
                            think: false
                        })
                    });
                    const data = await res.json();
                    if (data.message) text = data.message.content || '';
                    if (!text.trim() && nbPreSearch?.rawText) text = nbPreSearch.rawText;
                } else if (aiProvider === 'gemini') {
                    const geminiContents = [
                        ...historyForApi.map(m => ({
                            role: m.role === 'assistant' ? 'model' : 'user',
                            parts: [{ text: m.content }]
                        })),
                        ...extraTurns.map(t => ({
                            role: t.role === 'assistant' ? 'model' : 'user',
                            parts: [{ text: t.content }]
                        })),
                        { role: 'user', parts: [{ text: userContent }] }
                    ];
                    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${aiModel}:generateContent?key=${apiKey}`, {
                        method: 'POST',
                        signal: nbAgentAbortCtrl.signal,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            systemInstruction: { parts: [{ text: nbAiSystem }] },
                            contents: geminiContents
                        })
                    });
                    const data = await res.json();
                    if (data.candidates) text = data.candidates[0].content.parts[0].text;
                } else if (aiProvider === 'openai' || aiProvider === 'groq' || aiProvider === 'anthropic') {
                    const baseUrls = {
                        'openai': 'https://api.openai.com/v1/chat/completions',
                        'groq': 'https://api.groq.com/openai/v1/chat/completions',
                        'anthropic': 'https://api.anthropic.com/v1/messages'
                    };
                    const res = await fetch(baseUrls[aiProvider] || baseUrls['openai'], {
                        method: 'POST',
                        signal: nbAgentAbortCtrl.signal,
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
                        body: JSON.stringify({
                            model: aiModel,
                            messages: [
                                { role: 'system', content: nbAiSystem },
                                ...historyForApi,
                                ...extraTurns,
                                { role: 'user', content: userContent }
                            ]
                        })
                    });
                    const data = await res.json();
                    if (data.choices) text = data.choices[0].message.content;
                }
                return text;
            };

            try {
                responseText = await runNbAgentAi();
                if (window.DeusWebSearch) {
                    responseText = await DeusWebSearch.enrichWithWebSearch({
                        userMessage: q,
                        response: responseText,
                        onSearching: (query) => {
                            aiMsg.innerText = `Searching the web for "${query}"…`;
                            setNbAgentProgress({ phase: 'thinking', label: `Searching the web for "${query}"…`, percent: 22, current: null, total: null });
                        },
                        replay: (turns) => runNbAgentAi(turns),
                        skipIfPresearched: !!nbPreSearch
                    });
                }
                if (!responseText.trim() && nbPreSearch?.rawText) {
                    responseText = nbPreSearch.rawText;
                }
            } catch (err) {
                stopNbProgressPulse();
                if (err.name === 'AbortError') {
                    responseText = "*Response stopped.*";
                    clearNbAgentProgress();
                } else {
                    console.error(err);
                    responseText = "Connection error. Is your local model running or API key valid?";
                    clearNbAgentProgress();
                }
            }

            stopNbProgressPulse();

            if (window.DeusLiquidEye) DeusLiquidEye.setMode('normal');
            if (window.DeusSounds) DeusSounds.notify();

            if (nbAgentProgress) {
                setNbAgentProgress({ phase: 'parsing', label: 'Preparing actions…', percent: 32, current: null, total: null });
            }

            const { proposedActions, displayText } = extractProposedActions(responseText);
            let finalActions = proposedActions;
            let finalContent = responseText;

            if (nbAgentProgress && finalActions.length) {
                setNbAgentProgress({
                    phase: 'parsing',
                    label: `Preparing ${finalActions.length} action${finalActions.length !== 1 ? 's' : ''}…`,
                    percent: 48,
                    current: null,
                    total: null
                });
            }

            if (needsActionRepair(responseText, finalActions)) {
                aiMsg.innerText = 'Formatting notebook actions…';
                setNbAgentProgress({ phase: 'repair', label: 'Formatting notebook actions…', percent: 42, current: null, total: null });
                try {
                    const rawCount = countRawActionObjects(responseText);
                    const brokenJson = responseText.slice(
                        Math.max(0, responseText.search(/\{\s*"actions"\s*:/)),
                        responseText.length
                    ).slice(0, 16000);
                    const fixText = await runNbAgentAi([{
                        role: 'user',
                        content: `Your previous reply included notebook action JSON that failed to parse completely (found ${rawCount} action objects, only ${finalActions.length} parsed).

Rewrite your reply:
1. Start with 1-3 short sentences summarizing what you will create. NO architecture lists, NO note body text, NO code samples in the prose.
2. Append ONE \`\`\`deus-actions fenced block with valid JSON: {"actions":[...]}
3. Include ALL ${rawCount || 'missing'} actions: create_book first, then create_group entries, then every create_note with full rich markdown in "content" (emoji headers, TOC, code blocks with lang tags, callouts, tables, links, images, cross-note links).
4. Escape every double-quote inside string values as \\", every newline as \\n. No raw line breaks inside JSON strings. No markdown code fences inside JSON strings.
5. Do NOT ask for confirmation — output the actions directly.

Broken JSON to fix:
\`\`\`
${brokenJson || responseText.slice(0, 12000)}
\`\`\``
                    }]);
                    const retry = extractProposedActions(fixText);
                    if (retry.proposedActions.length >= finalActions.length) {
                        finalActions = retry.proposedActions;
                        finalContent = fixText;
                    }
                } catch (e) {
                    console.warn('Notebook action format repair failed:', e);
                }
            }

            if (finalActions.length) {
                setNbAgentProgress({
                    phase: 'ready',
                    label: `${finalActions.length} action${finalActions.length !== 1 ? 's' : ''} ready for review`,
                    percent: 100,
                    current: finalActions.length,
                    total: finalActions.length
                });
            } else {
                clearNbAgentProgress();
            }

            if (finalActions.length) nbLastProposedActions = finalActions;

            nbAgentHistory.push({
                role: 'assistant',
                content: finalContent,
                proposedActions: finalActions,
                actionStates: new Array(finalActions.length).fill(null),
                actionResults: new Array(finalActions.length).fill('')
            });

            renderNbChatMessages();
            // Persist this book's chat history
            saveBookChatHistory(activeBookId);
            if (finalActions.length) {
                setTimeout(clearNbAgentProgress, 1800);
            }
        };


        // ===================== AI Agent Actions & Confirmation =====================

        const describeAction = (action) => {
            const inBook = action.book ? ` in book <b>"${action.book}"</b>` : '';
            switch (action.type) {
                case 'create_book': return { icon: '📚', label: `<span style="color:#4ade80;">Create book <b>"${action.name}"</b></span>${action.collection ? ` in collection <b>"${action.collection}"</b>` : ''}${action.coverImage ? ' with cover image' : ''}` };
                case 'edit_book': {
                    const book = resolveBookTarget(action.target);
                    const changes = [];
                    if (action.name !== undefined) changes.push(`rename to "${action.name}"`);
                    if (action.collection !== undefined) changes.push(action.collection ? `move to collection "${action.collection}"` : 'remove from collection');
                    if (action.coverImage !== undefined) changes.push(action.coverImage ? (action.coverImage === 'attached' ? 'use attached image as cover' : 'set cover image') : 'remove cover image');
                    if (action.coverColor !== undefined) changes.push(`cover color ${action.coverColor}`);
                    if (action.coverPattern !== undefined) changes.push(`cover pattern "${action.coverPattern || 'classic'}"`);
                    return { icon: '📖', label: `Edit book <b>"${book ? book.name : action.target}"</b>: ${changes.join(', ') || 'no changes'}` };
                }
                case 'create_group': return { icon: '📁', label: `<span style="color:#4ade80;">Create group <b>"${action.name}"</b>${inBook}</span>` };
                case 'create_note': return { icon: '📄', label: `<span style="color:#4ade80;">Create note <b>"${action.title}"</b>${action.group ? ` in group <b>"${action.group}"</b>` : ''}${inBook}</span>` };
                case 'edit_note': {
                    const note = resolveNoteTarget(action);
                    let stats = '';
                    if (note) {
                        const diff = computeLineDiff((note.content || '').split('\n'), (action.content || '').split('\n'));
                        const added = diff.filter(d => d.type === 'add').length;
                        const removed = diff.filter(d => d.type === 'del').length;
                        stats = ` <span style="color:#4ade80;">+${added}</span> <span style="color:#f87171;">-${removed}</span>`;
                    }
                    return { icon: '✏️', label: `Edit note <b>"${note ? note.title : action.target}"</b>${stats}` };
                }
                case 'delete_note': return { icon: '🗑️', label: `<span style="color:#f87171;">Delete note <b>"${action.target}"</b>${inBook}</span>` };
                case 'delete_group': return { icon: '🗑️', label: `<span style="color:#f87171;">Delete group <b>"${action.target}"</b>${inBook}</span>` };
                default: return { icon: '❔', label: `Unknown action: ${action.type}` };
            }
        };

        // Resolve a book by name (or 'current' for the open book)
        const resolveBookTarget = (target) => {
            if (!target || target === 'current') return notebookData.books.find(b => b.id === activeBookId) || null;
            return notebookData.books.find(b => b.name.toLowerCase() === String(target).toLowerCase()) || null;
        };

        // Resolves the actual image an action refers to ('attached' = image uploaded in chat)
        const resolveActionImage = (val) => {
            if (val === 'attached') return nbAgentImageForActions;
            return val;
        };

        // Small visual cover thumbnail for edit_book previews
        const makeCoverThumb = (cover) => {
            const el = document.createElement('div');
            el.className = 'nb-agent-cover-thumb';
            const color = cover.coverColor || '#DAD5DC';
            if (cover.coverImage) {
                el.style.backgroundImage = `url('${cover.coverImage.replace(/'/g, "\\'")}')`;
            } else if (cover.coverPattern === 'blueprint') {
                el.style.background = `linear-gradient(rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.25) 1px, transparent 1px) ${color}`;
                el.style.backgroundSize = '7px 7px';
                el.style.backgroundColor = color;
            } else if (cover.coverPattern === 'dots') {
                el.style.background = `radial-gradient(rgba(0,0,0,0.3) 1px, transparent 1px) ${color}`;
                el.style.backgroundSize = '6px 6px';
                el.style.backgroundColor = color;
            } else if (cover.coverPattern === 'lines') {
                el.style.background = `repeating-linear-gradient(45deg, rgba(0,0,0,0.15) 0 2px, transparent 2px 6px) ${color}`;
                el.style.backgroundColor = color;
            } else {
                el.style.backgroundColor = color;
            }
            return el;
        };

        // Resolve which book an action targets: explicit "book" name, otherwise the open book.
        const resolveActionBook = (action) => {
            if (action && action.book) {
                return notebookData.books.find(b => b.name.toLowerCase() === String(action.book).toLowerCase()) || null;
            }
            return notebookData.books.find(b => b.id === activeBookId) || null;
        };

        const findOrCreateBook = (name, collectionName, coverOpts = {}) => {
            let book = notebookData.books.find(b => b.name.toLowerCase() === String(name).toLowerCase());
            if (!book) {
                let collectionId = null;
                if (collectionName) {
                    let col = notebookData.bookCollections.find(c => c.name.toLowerCase() === String(collectionName).toLowerCase());
                    if (!col) {
                        col = { id: generateId(), name: collectionName, createdAt: Date.now() };
                        notebookData.bookCollections.push(col);
                    }
                    collectionId = col.id;
                }
                book = { id: generateId(), name: name || 'Untitled Book', collectionId, createdAt: Date.now(), updatedAt: Date.now() };
                notebookData.books.push(book);
            }
            if (coverOpts.coverColor !== undefined) book.coverColor = coverOpts.coverColor;
            if (coverOpts.coverPattern !== undefined) book.coverPattern = coverOpts.coverPattern;
            if (coverOpts.coverImage !== undefined) {
                const img = resolveActionImage(coverOpts.coverImage);
                if (coverOpts.coverImage === 'attached' && !img) return book;
                book.coverImage = img || null;
            }
            return book;
        };

        const resolveNoteTarget = (action) => {
            const target = action.target;
            if (!target) return null;
            if (target === 'current') return notebookData.notes.find(n => n.id === activeNoteId) || null;
            const book = resolveActionBook(action);
            if (book) {
                const found = notebookData.notes.find(n => n.bookId === book.id && n.title.toLowerCase() === String(target).toLowerCase());
                if (found) return found;
            }
            // Fallback: search the whole library
            return notebookData.notes.find(n => n.title.toLowerCase() === String(target).toLowerCase()) || null;
        };

        const findOrCreateGroup = (name, bookId) => {
            if (!name) return null;
            let group = notebookData.groups.find(g => g.bookId === bookId && g.name.toLowerCase() === String(name).toLowerCase());
            if (!group) {
                group = { id: generateId(), bookId, name, createdAt: Date.now() };
                notebookData.groups.push(group);
            }
            return group;
        };

        // Refresh whichever view is visible after an agent action
        const refreshAfterAgentAction = (affectedBookId) => {
            saveData();
            if (homeView.style.display !== 'none') renderHomeView();
            if (activeBookId && (!affectedBookId || affectedBookId === activeBookId)) {
                renderTree();
                renderSidebarBookPreview();
            }
        };

        const executeAgentAction = (action) => {
            switch (action.type) {
                case 'create_book': {
                    const coverOpts = {};
                    if (action.coverColor !== undefined) coverOpts.coverColor = action.coverColor;
                    if (action.coverPattern !== undefined) coverOpts.coverPattern = action.coverPattern;
                    if (action.coverImage !== undefined) {
                        if (action.coverImage === 'attached' && !nbAgentImageForActions) {
                            return { ok: false, msg: 'No image attached in chat' };
                        }
                        coverOpts.coverImage = action.coverImage;
                    }
                    const book = findOrCreateBook(action.name, action.collection, coverOpts);
                    if (!book.createdByAi) stampAiCreation(book);
                    else stampAiEdit(book);
                    refreshAfterAgentAction(null);
                    return { ok: true, msg: 'Book created' };
                }
                case 'edit_book': {
                    const book = resolveBookTarget(action.target);
                    if (!book) return { ok: false, msg: 'Book not found' };
                    if (action.name !== undefined && action.name) book.name = action.name;
                    if (action.collection !== undefined) {
                        if (action.collection) {
                            let col = notebookData.bookCollections.find(c => c.name.toLowerCase() === String(action.collection).toLowerCase());
                            if (!col) {
                                col = { id: generateId(), name: action.collection, createdAt: Date.now() };
                                notebookData.bookCollections.push(col);
                            }
                            book.collectionId = col.id;
                        } else {
                            book.collectionId = null;
                        }
                    }
                    if (action.coverColor !== undefined) book.coverColor = action.coverColor;
                    if (action.coverPattern !== undefined) book.coverPattern = action.coverPattern;
                    if (action.coverImage !== undefined) {
                        const img = resolveActionImage(action.coverImage);
                        if (action.coverImage === 'attached' && !img) return { ok: false, msg: 'No image attached in chat' };
                        book.coverImage = img || null;
                    }
                    book.updatedAt = Date.now();
                    stampAiEdit(book);
                    refreshAfterAgentAction(book.id);
                    if (book.id === activeBookId) activeBookTitle.textContent = book.name;
                    return { ok: true, msg: 'Book updated' };
                }
                case 'create_group': {
                    const book = action.book ? findOrCreateBook(action.book) : resolveActionBook(action);
                    if (!book) return { ok: false, msg: 'No book specified or open' };
                    findOrCreateGroup(action.name, book.id);
                    refreshAfterAgentAction(book.id);
                    return { ok: true, msg: 'Group created' };
                }
                case 'create_note': {
                    const book = action.book ? findOrCreateBook(action.book) : resolveActionBook(action);
                    if (!book) return { ok: false, msg: 'No book specified or open' };
                    const group = action.group ? findOrCreateGroup(action.group, book.id) : null;
                    const now = Date.now();
                    const newNote = {
                        id: generateId(),
                        bookId: book.id,
                        groupId: group ? group.id : null,
                        title: action.title || 'Untitled Note',
                        content: normalizeNoteMarkdown(action.content || ''),
                        createdAt: now,
                        updatedAt: now
                    };
                    notebookData.notes.push(newNote);
                    stampAiCreation(newNote);
                    refreshAfterAgentAction(book.id);
                    if (book.id === activeBookId) openNote(newNote.id);
                    return { ok: true, msg: 'Note created' };
                }
                case 'edit_note': {
                    const note = resolveNoteTarget(action);
                    if (!note) return { ok: false, msg: 'Note not found' };
                    if (note.bookId !== activeBookId) openBookWorkspace(note.bookId);
                    openNote(note.id);
                    showAiDiffReview(note, normalizeNoteMarkdown(action.content || ''), nbAiProvider, nbAiModel);
                    return { ok: true, msg: 'Review changes in the editor', pending: true };
                }
                case 'delete_note': {
                    const note = resolveNoteTarget(action);
                    if (!note) return { ok: false, msg: 'Note not found' };
                    notebookData.notes = notebookData.notes.filter(n => n.id !== note.id);
                    if (activeNoteId === note.id) closeNote();
                    refreshAfterAgentAction(note.bookId);
                    return { ok: true, msg: 'Note deleted' };
                }
                case 'delete_group': {
                    const book = resolveActionBook(action);
                    if (!book) return { ok: false, msg: 'No book specified or open' };
                    const group = notebookData.groups.find(g => g.bookId === book.id && g.name.toLowerCase() === String(action.target).toLowerCase());
                    if (!group) return { ok: false, msg: 'Group not found' };
                    notebookData.groups = notebookData.groups.filter(g => g.id !== group.id);
                    notebookData.notes.forEach(n => { if (n.groupId === group.id) n.groupId = null; });
                    refreshAfterAgentAction(book.id);
                    return { ok: true, msg: 'Group deleted' };
                }
                default: return { ok: false, msg: 'Unknown action type' };
            }
        };

        const renderActionCards = (actions, msg = null) => {
            const wrap = document.createElement('div');
            wrap.className = 'nb-agent-actions-wrap';

            actions.forEach((action, actionIdx) => {
                const card = document.createElement('div');
                card.className = 'nb-agent-action-card';
                const desc = describeAction(action);

                const info = document.createElement('div');
                info.className = 'nb-agent-action-info';
                info.innerHTML = `<span class="nb-agent-action-icon">${desc.icon}</span><span>${desc.label}</span>`;

                const btns = document.createElement('div');
                btns.className = 'nb-agent-action-btns';

                const status = document.createElement('span');
                status.className = 'nb-agent-action-status';

                const settle = (text, color) => {
                    btns.innerHTML = '';
                    status.textContent = text;
                    status.style.color = color;
                    btns.appendChild(status);
                };

                const rejectBtn = document.createElement('button');
                rejectBtn.className = 'nb-agent-btn reject';
                rejectBtn.innerText = 'Reject';
                rejectBtn.onclick = () => settle('✗ Rejected', '#f87171');

                const approveBtn = document.createElement('button');
                approveBtn.className = 'nb-agent-btn approve';
                approveBtn.innerText = 'Approve';
                approveBtn.onclick = async () => {
                    approveBtn.disabled = true;
                    rejectBtn.disabled = true;
                    if (msg) {
                        await runSingleAgentApproval(action, msg, actionIdx, settle);
                    } else {
                        setNbAgentProgress({
                            phase: 'executing',
                            current: 1,
                            total: 1,
                            label: actionExecLabel(action, 0, 1, [action]),
                            percent: 40
                        });
                        await new Promise(r => setTimeout(r, 30));
                        const result = executeAgentAction(action);
                        if (result.ok) settle(result.pending ? '⏳ ' + result.msg : '✓ ' + result.msg, result.pending ? '#facc15' : '#4ade80');
                        else settle('✗ ' + result.msg, '#f87171');
                        setNbAgentProgress({ phase: 'complete', label: 'Done', percent: 100 });
                        setTimeout(clearNbAgentProgress, 900);
                    }
                };

                btns.appendChild(approveBtn);
                btns.appendChild(rejectBtn);
                card.appendChild(info);
                card.appendChild(btns);

                // Visual before/after cover preview for book edits
                if (action.type === 'edit_book' && (action.coverImage !== undefined || action.coverColor !== undefined || action.coverPattern !== undefined)) {
                    const book = resolveBookTarget(action.target);
                    if (book) {
                        const preview = document.createElement('div');
                        preview.className = 'nb-agent-cover-preview';
                        const before = { coverImage: book.coverImage, coverColor: book.coverColor, coverPattern: book.coverPattern };
                        const after = {
                            coverImage: action.coverImage !== undefined ? resolveActionImage(action.coverImage) : book.coverImage,
                            coverColor: action.coverColor !== undefined ? action.coverColor : book.coverColor,
                            coverPattern: action.coverPattern !== undefined ? action.coverPattern : book.coverPattern
                        };
                        preview.appendChild(makeCoverThumb(before));
                        const arrow = document.createElement('span');
                        arrow.textContent = '→';
                        preview.appendChild(arrow);
                        preview.appendChild(makeCoverThumb(after));
                        const lbl = document.createElement('span');
                        lbl.textContent = 'cover: current → proposed';
                        preview.appendChild(lbl);
                        card.appendChild(preview);
                    }
                }
                wrap.appendChild(card);
            });

            if (actions.length > 1) {
                const allBar = document.createElement('div');
                allBar.className = 'nb-agent-action-card';
                allBar.style.justifyContent = 'flex-end';
                const approveAll = document.createElement('button');
                approveAll.className = 'nb-agent-btn approve';
                approveAll.innerText = `Approve All (${actions.length})`;
                approveAll.onclick = async () => {
                    approveAll.disabled = true;
                    const cards = wrap.querySelectorAll('.nb-agent-action-card:not(:last-child)');
                    const batchItems = actions.map((action, actionIdx) => ({
                        action,
                        actionIdx,
                        settle: (text, color) => {
                            const cardBtns = cards[actionIdx]?.querySelector('.nb-agent-action-btns');
                            if (cardBtns) {
                                cardBtns.innerHTML = '';
                                const statusSpan = document.createElement('span');
                                statusSpan.className = 'nb-agent-action-status';
                                statusSpan.textContent = text;
                                statusSpan.style.color = color;
                                cardBtns.appendChild(statusSpan);
                            }
                        }
                    }));
                    const batchMsg = msg || { actionStates: [], actionResults: [] };
                    await runBatchAgentApproval(batchItems, batchMsg);
                    allBar.remove();
                };
                allBar.appendChild(approveAll);
                wrap.appendChild(allBar);
            }

            return wrap;
        };

        // ===================== Diff Review (green/red lines) =====================

        const computeLineDiff = (oldLines, newLines) => {
            const m = oldLines.length, n = newLines.length;
            // LCS dynamic programming table
            const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
            for (let i = m - 1; i >= 0; i--) {
                for (let j = n - 1; j >= 0; j--) {
                    dp[i][j] = oldLines[i] === newLines[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
                }
            }
            const ops = [];
            let i = 0, j = 0;
            while (i < m && j < n) {
                if (oldLines[i] === newLines[j]) { ops.push({ type: 'same', text: oldLines[i] }); i++; j++; }
                else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: oldLines[i] }); i++; }
                else { ops.push({ type: 'add', text: newLines[j] }); j++; }
            }
            while (i < m) { ops.push({ type: 'del', text: oldLines[i] }); i++; }
            while (j < n) { ops.push({ type: 'add', text: newLines[j] }); j++; }
            return ops;
        };

        const buildLineAttribution = (oldContent, newContent, oldAttr) => {
            const oldLines = (oldContent || '').split('\n');
            const newLines = (newContent || '').split('\n');
            const oldA = oldAttr || [];
            const ops = computeLineDiff(oldLines, newLines);
            const result = [];
            let oi = 0;
            ops.forEach(op => {
                if (op.type === 'same') {
                    result.push(oldA[oi] || '');
                    oi++;
                } else if (op.type === 'del') {
                    oi++;
                } else if (op.type === 'add') {
                    result.push(getCurrentAiModelLabel());
                }
            });
            return result;
        };

        let pendingDiff = null; // { noteId, newContent, aiProvider, aiModel }

        const showAiDiffReview = (note, newContent, aiProvider, aiModel) => {
            pendingDiff = { noteId: note.id, newContent, aiProvider: aiProvider || nbAiProvider, aiModel: aiModel || nbAiModel };
            const diffReview = document.getElementById('aiDiffReview');
            const diffBody = document.getElementById('diffBody');
            document.getElementById('diffNoteTitle').textContent = note.title;

            const ops = computeLineDiff((note.content || '').split('\n'), newContent.split('\n'));
            const added = ops.filter(o => o.type === 'add').length;
            const removed = ops.filter(o => o.type === 'del').length;
            document.getElementById('diffStats').innerHTML = `<span style="color:#4ade80;">+${added} added</span> &nbsp; <span style="color:#f87171;">-${removed} removed</span>`;

            const diffModelInfo = document.getElementById('diffModelInfo');
            if (diffModelInfo) {
                diffModelInfo.innerHTML = '';
                const proposedLabel = `${pendingDiff.aiProvider}/${pendingDiff.aiModel}`;
                diffModelInfo.appendChild(createAiModelTagEl(proposedLabel, 'proposed'));
                const prevMeta = note.lastAiEdit || note.createdByAi;
                const prevLabel = getStoredAiLabel(prevMeta);
                if (prevLabel && prevLabel !== proposedLabel) {
                    const prevTag = createAiModelTagEl(prevLabel, 'previous');
                    prevTag.title = `Previous AI edit: ${prevLabel}`;
                    diffModelInfo.appendChild(document.createTextNode(' '));
                    diffModelInfo.appendChild(prevTag);
                }
            }

            const currentLabel = `${pendingDiff.aiProvider}/${pendingDiff.aiModel}`;
            diffBody.innerHTML = '';
            let oi = 0;
            ops.forEach(op => {
                const line = document.createElement('div');
                line.className = `diff-line ${op.type}`;
                const textEl = document.createElement('span');
                textEl.className = 'diff-line-text';
                const prefix = op.type === 'add' ? '+' : op.type === 'del' ? '-' : ' ';
                textEl.textContent = `${prefix} ${op.text}`;
                line.appendChild(textEl);
                if (op.type === 'add') {
                    line.appendChild(createAiModelTagEl(currentLabel, 'proposed'));
                } else if (op.type === 'del') {
                    const prevLineModel = (note.aiLineModels || [])[oi];
                    if (prevLineModel) line.appendChild(createAiModelTagEl(prevLineModel, 'previous'));
                    oi++;
                } else {
                    oi++;
                }
                diffBody.appendChild(line);
            });

            workspaceContainer.style.display = 'none';
            diffReview.style.display = 'flex';
        };

        const closeAiDiffReview = () => {
            pendingDiff = null;
            document.getElementById('aiDiffReview').style.display = 'none';
            workspaceContainer.style.display = '';
        };

        window.acceptAiDiff = () => {
            if (!pendingDiff) return;
            const note = notebookData.notes.find(n => n.id === pendingDiff.noteId);
            if (note) {
                note.aiLineModels = buildLineAttribution(note.content, pendingDiff.newContent, note.aiLineModels);
                note.content = pendingDiff.newContent;
                note.updatedAt = Date.now();
                note.lastAiEdit = {
                    provider: pendingDiff.aiProvider || nbAiProvider,
                    model: pendingDiff.aiModel || nbAiModel,
                    at: Date.now()
                };
                if (!note.createdByAi) {
                    note.createdByAi = { ...note.lastAiEdit };
                }
                saveData();
                if (activeNoteId === note.id) {
                    markdownInput.value = note.content;
                    renderPreview();
                    refreshNoteMetaUI(note);
                }
                renderTree();
            }
            if (window.DeusSounds) DeusSounds.toggle();
            closeAiDiffReview();
            updateNbAgentContext();
        };

        window.rejectAiDiff = () => {
            closeAiDiffReview();
        };

        // AI model selection - same tree menu and providers as the main page
        const NB_AI_PROVIDERS = [
            { id: 'gemini', name: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro'] },
            { id: 'openai', name: 'OpenAI', models: ['gpt-4o', 'gpt-4o-mini', 'o1-mini', 'o3-mini'] },
            { id: 'anthropic', name: 'Anthropic Claude', models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'] },
            { id: 'groq', name: 'Groq', models: ['llama3-8b-8192', 'mixtral-8x7b-32768'] }
        ];
        let nbAiProvider = localStorage.getItem('deus_ai_provider') || 'gemini';
        let nbAiModel = localStorage.getItem('deus_ai_model') || 'gemini-2.5-flash';
        let nbLocalModels = [];
        const nbAiTreeMenu = document.getElementById('nbAiTreeMenu');

        const nbTreeExpandedStates = {
            api: nbAiProvider !== 'local',
            local: nbAiProvider === 'local',
            gemini: nbAiProvider === 'gemini',
            openai: nbAiProvider === 'openai',
            anthropic: nbAiProvider === 'anthropic',
            groq: nbAiProvider === 'groq'
        };

        const scanNbLocalModels = async () => {
            try {
                const res = await fetch('http://localhost:11434/api/tags');
                const data = await res.json();
                nbLocalModels = (data.models || []).map(m => ({ id: m.name, label: m.name + ' (Ollama)' }));
            } catch (e) {
                nbLocalModels = [];
            }
            renderNbTreeMenu();
        };

        const CHEVRON_SVG = '<span class="chevron-icon"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>';
        const CHECK_SVG = '<span class="selected-check-indicator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>';

        const updateNbCurrentModelLabel = () => {
            const lbl = document.getElementById('nbCurrentModelLabel');
            if (lbl) lbl.textContent = `${nbAiModel}${nbAiProvider === 'local' ? ' (local)' : ''}`;
        };

        const toggleNbModelTree = () => {
            const wrap = document.getElementById('nbModelTreeWrap');
            const card = document.getElementById('nbAiProfileCard');
            const open = wrap.style.display === 'none';
            wrap.style.display = open ? 'flex' : 'none';
            if (card) card.classList.toggle('open', open);
        };

        const selectNbModel = (provider, model) => {
            nbAiProvider = provider;
            nbAiModel = model;
            localStorage.setItem('deus_ai_provider', provider);
            localStorage.setItem('deus_ai_model', model);
            renderNbTreeMenu();
            updateNbCurrentModelLabel();
            // Collapse the tree after picking a model
            const wrap = document.getElementById('nbModelTreeWrap');
            if (wrap && wrap.style.display !== 'none') toggleNbModelTree();
        };

        const renderNbTreeMenu = () => {
            if (!nbAiTreeMenu) return;
            nbAiTreeMenu.innerHTML = '';

            // --- Level 1 Category: API AI Models ---
            const apiCategoryNode = document.createElement('div');
            apiCategoryNode.className = 'tree-node';
            const apiCategoryHeader = document.createElement('div');
            apiCategoryHeader.className = 'tree-category-header';
            if (nbTreeExpandedStates.api) apiCategoryHeader.classList.add('open');
            apiCategoryHeader.innerHTML = `<span style="display: flex; align-items: center; gap: 6px;">🌐 API AI Models</span>${CHEVRON_SVG}`;
            apiCategoryHeader.addEventListener('click', (e) => {
                e.stopPropagation();
                nbTreeExpandedStates.api = !nbTreeExpandedStates.api;
                renderNbTreeMenu();
            });
            const apiCategoryChildren = document.createElement('div');
            apiCategoryChildren.className = 'tree-children-container';
            if (nbTreeExpandedStates.api) apiCategoryChildren.classList.add('open');

            NB_AI_PROVIDERS.forEach(provider => {
                const providerNode = document.createElement('div');
                providerNode.className = 'tree-node';
                const providerHeader = document.createElement('div');
                providerHeader.className = 'tree-provider-header';
                if (nbTreeExpandedStates[provider.id]) providerHeader.classList.add('open');
                providerHeader.innerHTML = `<span>${provider.name}</span>${CHEVRON_SVG}`;
                providerHeader.addEventListener('click', (e) => {
                    e.stopPropagation();
                    nbTreeExpandedStates[provider.id] = !nbTreeExpandedStates[provider.id];
                    renderNbTreeMenu();
                });
                const providerChildren = document.createElement('div');
                providerChildren.className = 'tree-children-container';
                if (nbTreeExpandedStates[provider.id]) providerChildren.classList.add('open');

                provider.models.forEach(model => {
                    const modelItem = document.createElement('div');
                    modelItem.className = 'tree-leaf-item';
                    const isSelected = (nbAiModel === model && nbAiProvider === provider.id);
                    if (isSelected) {
                        modelItem.classList.add('selected');
                        modelItem.innerHTML = `<span>${model}</span>${CHECK_SVG}`;
                    } else {
                        modelItem.innerText = model;
                    }
                    modelItem.addEventListener('click', (e) => {
                        e.stopPropagation();
                        nbTreeExpandedStates[provider.id] = true;
                        nbTreeExpandedStates.api = true;
                        selectNbModel(provider.id, model);
                    });
                    providerChildren.appendChild(modelItem);
                });

                // --- API Key input for this provider ---
                const apiKeyRow = document.createElement('div');
                apiKeyRow.className = 'tree-api-key-row';
                apiKeyRow.style.cssText = 'padding: 6px 8px 8px 18px; display: flex; flex-direction: column; gap: 4px;';
                apiKeyRow.addEventListener('click', (e) => e.stopPropagation());

                const apiKeyLabel = document.createElement('label');
                apiKeyLabel.style.cssText = 'font-size: 9px; color: rgba(255,255,255,0.45); letter-spacing: 0.3px; text-transform: uppercase; font-weight: 600;';
                apiKeyLabel.textContent = `${provider.name} API Key`;

                const apiKeyInputWrap = document.createElement('div');
                apiKeyInputWrap.style.cssText = 'display: flex; gap: 4px; align-items: center;';

                const apiKeyInput = document.createElement('input');
                apiKeyInput.type = 'password';
                apiKeyInput.placeholder = 'Enter API key…';
                apiKeyInput.value = localStorage.getItem(`deus_api_key_${provider.id}`) || '';
                apiKeyInput.style.cssText = 'flex: 1; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 4px; padding: 4px 8px; font-size: 11px; color: rgba(255,255,255,0.85); outline: none; font-family: inherit; min-width: 0;';
                apiKeyInput.addEventListener('focus', () => { apiKeyInput.style.borderColor = 'rgba(255,255,255,0.3)'; });
                apiKeyInput.addEventListener('blur', () => { apiKeyInput.style.borderColor = 'rgba(255,255,255,0.12)'; });

                const apiKeySaveBtn = document.createElement('button');
                apiKeySaveBtn.type = 'button';
                apiKeySaveBtn.textContent = 'Save';
                apiKeySaveBtn.style.cssText = 'background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 4px; padding: 4px 10px; font-size: 10px; color: rgba(255,255,255,0.7); cursor: pointer; font-family: inherit; white-space: nowrap; transition: all 0.15s;';
                apiKeySaveBtn.addEventListener('mouseenter', () => { apiKeySaveBtn.style.background = 'rgba(255,255,255,0.15)'; apiKeySaveBtn.style.color = '#fff'; });
                apiKeySaveBtn.addEventListener('mouseleave', () => { apiKeySaveBtn.style.background = 'rgba(255,255,255,0.08)'; apiKeySaveBtn.style.color = 'rgba(255,255,255,0.7)'; });
                apiKeySaveBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const val = apiKeyInput.value.trim();
                    if (val) {
                        localStorage.setItem(`deus_api_key_${provider.id}`, val);
                    } else {
                        localStorage.removeItem(`deus_api_key_${provider.id}`);
                    }
                    apiKeySaveBtn.textContent = '✓ Saved';
                    apiKeySaveBtn.style.color = '#4ade80';
                    apiKeySaveBtn.style.borderColor = 'rgba(74,222,128,0.4)';
                    setTimeout(() => {
                        apiKeySaveBtn.textContent = 'Save';
                        apiKeySaveBtn.style.color = 'rgba(255,255,255,0.7)';
                        apiKeySaveBtn.style.borderColor = 'rgba(255,255,255,0.15)';
                    }, 1500);
                });

                // Also save on Enter key
                apiKeyInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); apiKeySaveBtn.click(); }
                });

                apiKeyInputWrap.appendChild(apiKeyInput);
                apiKeyInputWrap.appendChild(apiKeySaveBtn);
                apiKeyRow.appendChild(apiKeyLabel);
                apiKeyRow.appendChild(apiKeyInputWrap);
                providerChildren.appendChild(apiKeyRow);

                providerNode.appendChild(providerHeader);
                providerNode.appendChild(providerChildren);
                apiCategoryChildren.appendChild(providerNode);
            });

            apiCategoryNode.appendChild(apiCategoryHeader);
            apiCategoryNode.appendChild(apiCategoryChildren);
            nbAiTreeMenu.appendChild(apiCategoryNode);

            // --- Level 1 Category: Local AI Models ---
            const localCategoryNode = document.createElement('div');
            localCategoryNode.className = 'tree-node';
            const localCategoryHeader = document.createElement('div');
            localCategoryHeader.className = 'tree-category-header';
            if (nbTreeExpandedStates.local) localCategoryHeader.classList.add('open');
            localCategoryHeader.innerHTML = `<span style="display: flex; align-items: center; gap: 6px;">🖥️ Local AI Models</span>${CHEVRON_SVG}`;
            localCategoryHeader.addEventListener('click', (e) => {
                e.stopPropagation();
                nbTreeExpandedStates.local = !nbTreeExpandedStates.local;
                if (nbTreeExpandedStates.local && nbLocalModels.length === 0) {
                    scanNbLocalModels();
                }
                renderNbTreeMenu();
            });
            const localCategoryChildren = document.createElement('div');
            localCategoryChildren.className = 'tree-children-container';
            if (nbTreeExpandedStates.local) localCategoryChildren.classList.add('open');

            if (nbLocalModels.length === 0) {
                const infoItem = document.createElement('div');
                infoItem.className = 'tree-local-leaf-item';
                infoItem.style.fontStyle = 'italic';
                infoItem.style.opacity = '0.7';
                infoItem.innerText = 'No local models scanned. Expand to rescan.';
                localCategoryChildren.appendChild(infoItem);
            } else {
                nbLocalModels.forEach(model => {
                    const localItem = document.createElement('div');
                    localItem.className = 'tree-local-leaf-item';
                    const isSelected = (nbAiProvider === 'local' && nbAiModel === model.id);
                    if (isSelected) {
                        localItem.classList.add('selected');
                        localItem.innerHTML = `<span>${model.label}</span>${CHECK_SVG}`;
                    } else {
                        localItem.innerText = model.label;
                    }
                    localItem.addEventListener('click', (e) => {
                        e.stopPropagation();
                        nbTreeExpandedStates.local = true;
                        selectNbModel('local', model.id);
                    });
                    localCategoryChildren.appendChild(localItem);
                });
            }

            localCategoryNode.appendChild(localCategoryHeader);
            localCategoryNode.appendChild(localCategoryChildren);
            nbAiTreeMenu.appendChild(localCategoryNode);
        };
        renderNbTreeMenu();
        updateNbCurrentModelLabel();
        if (nbAiProvider === 'local') scanNbLocalModels();

        // Keep in sync with model changes made on the main page
        window.addEventListener('storage', (e) => {
            if (e.key === 'deus_ai_provider' || e.key === 'deus_ai_model') {
                nbAiProvider = localStorage.getItem('deus_ai_provider') || 'gemini';
                nbAiModel = localStorage.getItem('deus_ai_model') || 'gemini-2.5-flash';
                renderNbTreeMenu();
                updateNbCurrentModelLabel();
            }
        });

        // Boot
        init();

        // Listen for execution commands from the chat
        window.addEventListener('message', function(event) {
            if (event.data.action === 'execute') {
                const notebookWindow = document.getElementById('runWindow');
                if (notebookWindow && !notebookWindow.classList.contains('hidden')) {
                    executeCode(event.data.code, event.data.language);
                }
            }
        });

        // Initialize Background ASCII Text
        let maxGlobalLines = 0;
        let maxGlobalLineLen = 0;
        if (typeof asciiVariants !== 'undefined') {
            asciiVariants.forEach(v => {
                const lines = v.split('\n');
                maxGlobalLines = Math.max(maxGlobalLines, lines.length);
                maxGlobalLineLen = Math.max(maxGlobalLineLen, ...lines.map(l => l.length));
            });
        }
        
        const asciiContainer = document.getElementById('asciiContainer');
        const changeAscii = () => {
            if (typeof asciiVariants !== 'undefined' && asciiVariants.length > 0) {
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

        const titleEl = document.querySelector('.home-title');
        const titleText = "Notebooks";
        let titleIdx = 0;
        let isTitleDeleting = false;
        const typeWriter = () => {
            if (!isTitleDeleting && titleIdx < titleText.length) {
                titleEl.innerHTML = titleText.substring(0, titleIdx + 1) + "<span class='cursor'>_</span>";
                titleIdx++;
                setTimeout(typeWriter, 150 + Math.random() * 100);
            } else if (isTitleDeleting && titleIdx > 0) {
                titleEl.innerHTML = titleText.substring(0, titleIdx - 1) + "<span class='cursor'>_</span>";
                titleIdx--;
                setTimeout(typeWriter, 60);
            } else {
                isTitleDeleting = !isTitleDeleting;
                setTimeout(typeWriter, isTitleDeleting ? 3000 : 800);
            }
        };
        setTimeout(typeWriter, 1000);

        // Performant TV Static Noise Canvas (like main page)
        const noiseCanvas = document.getElementById('noiseCanvas');
        const noiseCtx = noiseCanvas.getContext('2d');
        const resizeNoise = () => { noiseCanvas.width = window.innerWidth; noiseCanvas.height = window.innerHeight; };
        window.addEventListener('resize', resizeNoise);
        resizeNoise();

        const noiseTiles = [];
        const tileSize = 256;
        for (let i = 0; i < 8; i++) {
            const tile = document.createElement('canvas');
            tile.width = tileSize; tile.height = tileSize;
            const tileCtx = tile.getContext('2d');
            const imgData = tileCtx.createImageData(tileSize, tileSize);
            for (let j = 0; j < imgData.data.length; j += 4) {
                const isNoise = Math.random() < 0.35;
                const val = isNoise ? Math.random() * 85 + 35 : Math.random() * 15;
                imgData.data[j] = val; imgData.data[j+1] = val; imgData.data[j+2] = val; imgData.data[j+3] = 255;
            }
            tileCtx.putImageData(imgData, 0, 0);
            noiseTiles.push(tile);
        }

        let noiseFrame = 0;
        setInterval(() => {
            noiseFrame = (noiseFrame + 1) % noiseTiles.length;
            noiseCtx.fillStyle = noiseCtx.createPattern(noiseTiles[noiseFrame], 'repeat');
            noiseCtx.fillRect(0, 0, noiseCanvas.width, noiseCanvas.height);
        }, 50);

        // --- Workspace Notebook feature ---
        window.createWorkspaceNotebook = function() {
            const wsName = prompt("Enter a name for the new Workspace Notebook:");
            if (!wsName) return;
            
            const wsBookId = 'ws_' + Date.now();
            const wsBook = { id: wsBookId, name: `Workspace: ${wsName}`, createdAt: Date.now() };
            notebookData.books.push(wsBook);
            
            // Create default groups for a typical workspace
            notebookData.groups.push({ id: 'g_' + Date.now() + 1, bookId: wsBookId, name: 'Reconnaissance', parentId: null });
            notebookData.groups.push({ id: 'g_' + Date.now() + 2, bookId: wsBookId, name: 'Scans', parentId: null });
            notebookData.groups.push({ id: 'g_' + Date.now() + 3, bookId: wsBookId, name: 'Exploitation', parentId: null });
            notebookData.groups.push({ id: 'g_' + Date.now() + 4, bookId: wsBookId, name: 'General Notes', parentId: null });
            
            saveData();
            renderHomeView();
            openBookWorkspace(wsBookId);
        };
        
        // --- AI Enhance Scan logic ---
        window.enhanceCurrentScan = async function() {
            if (!activeNoteId) return;
            const note = notebookData.notes.find(n => n.id === activeNoteId);
            if (!note) return;
            
            const btn = document.getElementById('enhanceScanBtn');
            const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="spinner" style="width:12px;height:12px;border:2px solid transparent;border-top-color:currentColor;border-radius:50%;animation:spin 1s linear infinite;display:inline-block;margin-right:4px;"></span> Enhancing...';
            btn.disabled = true;
            
            // Simulate AI enrichment
            setTimeout(() => {
                note.content += `\n\n## 🤖 AI Scan Enhancement\n\n> **Insight:** Based on the scan parameters, ensure you check for common misconfigurations on the discovered ports.\n> **Recommendation:** Follow up with targeted enumeration tools for any HTTP or SSH services found.\n\n*Enhanced on ${new Date().toLocaleString()}*`;
                saveData();
                openNote(note.id); // refresh
                
                btn.innerHTML = originalText;
                btn.disabled = false;
            }, 1500);
        };
        
        // --- Data Recovery ---
        window.recoverLegacyBooks = async function() {
            try {
                let recovered = 0;
                
                // Recover from deus_docs_data
                const docsRaw = localStorage.getItem('deus_docs_data');
                if (docsRaw) {
                    const docs = JSON.parse(docsRaw);
                    if (Array.isArray(docs)) {
                        docs.forEach(doc => {
                            // Check if a book with this title already exists
                            const title = doc.name || doc.codename || 'Recovered Doc';
                            if (!notebookData.books.find(b => b.name === title)) {
                                const newBookId = 'b_rec_' + Date.now() + Math.random().toString(36).substr(2,5);
                                notebookData.books.push({ id: newBookId, name: title, collectionId: null, createdAt: Date.now() });
                                
                                // Create a single note containing the doc details
                                let content = `# ${title}\n\n`;
                                if (doc.occupation) content += `**Occupation:** ${doc.occupation}\n`;
                                if (doc.summary) content += `\n## Summary\n${doc.summary}\n`;
                                if (doc.intel) content += `\n## Intel\n${doc.intel}\n`;
                                
                                notebookData.notes.push({
                                    id: 'n_rec_' + Date.now() + Math.random().toString(36).substr(2,5),
                                    bookId: newBookId,
                                    groupId: null,
                                    title: title + ' Overview',
                                    content: content,
                                    createdAt: Date.now(),
                                    updatedAt: Date.now()
                                });
                                recovered++;
                            }
                        });
                    }
                }
                
                // Recover from deus_sticky_notes
                const notesRaw = localStorage.getItem('deus_sticky_notes');
                if (notesRaw) {
                    const sticky = JSON.parse(notesRaw);
                    if (Array.isArray(sticky) && sticky.length > 0) {
                        const stickyBookId = 'b_rec_sticky_' + Date.now();
                        if (!notebookData.books.find(b => b.id === stickyBookId || b.name === 'Recovered Sticky Notes')) {
                            notebookData.books.push({ id: stickyBookId, name: 'Recovered Sticky Notes', collectionId: null, createdAt: Date.now() });
                            
                            sticky.forEach((s, idx) => {
                                notebookData.notes.push({
                                    id: 'n_rec_s_' + Date.now() + idx,
                                    bookId: stickyBookId,
                                    groupId: null,
                                    title: (s.title || `Note ${idx + 1}`),
                                    content: (s.content || s.text || ''),
                                    createdAt: Date.now(),
                                    updatedAt: Date.now()
                                });
                            });
                            recovered++;
                        }
                    }
                }
                
                // Recover from PRO API Backend state
                try {
                    const res = await fetch('/api/notebook/state');
                    if (res.ok) {
                        const proState = await res.json();
                        
                        if (proState.bookCollections && Array.isArray(proState.bookCollections)) {
                            proState.bookCollections.forEach(col => {
                                if (!notebookData.bookCollections.find(c => c.id === col.id)) {
                                    notebookData.bookCollections.push(col);
                                }
                            });
                        }
                        if (proState.books && Array.isArray(proState.books)) {
                            proState.books.forEach(b => {
                                if (!notebookData.books.find(existing => existing.id === b.id || existing.name === b.name)) {
                                    notebookData.books.push(b);
                                    recovered++;
                                }
                            });
                        }
                        if (proState.groups && Array.isArray(proState.groups)) {
                            proState.groups.forEach(g => {
                                if (!notebookData.groups.find(existing => existing.id === g.id)) {
                                    notebookData.groups.push(g);
                                }
                            });
                        }
                        if (proState.notes && Array.isArray(proState.notes)) {
                            proState.notes.forEach(n => {
                                if (!notebookData.notes.find(existing => existing.id === n.id)) {
                                    notebookData.notes.push(n);
                                }
                            });
                        }
                    }
                } catch(e) {
                    console.error("Failed to fetch PRO backend state", e);
                }
                
                if (recovered > 0) {
                    saveData();
                    renderHomeView();
                    alert(`Successfully recovered ${recovered} books/collections from legacy data & PRO backend!`);
                } else {
                    alert("No new legacy data found to recover.");
                }
                
            } catch(e) {
                console.error("Failed to recover data", e);
                alert("Error recovering data.");
            }
        };

        // --- URL Parameter Initialization ---
        window.notebookReturnUrl = null;
        const initUrlParams = () => {
            const params = new URLSearchParams(window.location.search);
            const rUrl = params.get('returnUrl');
            if (rUrl) window.notebookReturnUrl = rUrl;
            
            const bId = params.get('bookId');
            if (bId) {
                // Ensure the book exists before attempting to open it
                const bookExists = notebookData.books.find(b => b.id === bId);
                if (bookExists) {
                    setTimeout(() => openBookWorkspace(bId), 50);
                }
            }
        };
        initUrlParams();