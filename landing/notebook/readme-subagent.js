/**
 * README Import Sub-Agent — builds a notebook from README.md (exact markdown, no AI rewrite).
 */
(function (global) {
    const TRIGGER_RE = /\b(readme\.md|github\s+readme|repo\s+readme|import\s+readme|readme\s+notebook|mirror\s+(?:the\s+)?readme|from\s+(?:my\s+)?readme|exact\s+readme|create\s+(?:a\s+)?(?:new\s+)?notebook\s+(?:from|with|using)\s+(?:my\s+)?readme|add\s+(?:me\s+)?(?:this\s+)?readme)\b/i;

    const README_API_URLS = [
        '/api/notebook/github-readme',
        `${global.location?.origin || ''}/api/notebook/github-readme`,
        'http://localhost:3001/api/notebook/github-readme',
        'http://127.0.0.1:3001/api/notebook/github-readme',
        'http://localhost:3002/api/notebook/github-readme',
        'http://127.0.0.1:3002/api/notebook/github-readme'
    ].filter((url, i, arr) => url && arr.indexOf(url) === i);

    const SECTION_TITLES = {
        'what-is-deus': '👁️ What is DEUS?',
        'feature-drop': '✨ Feature Drop',
        'landing-ux': '🖥 Landing UX',
        'plugins': '🧩 Plugins',
        'surface-map': '🗺 Surface Map',
        'boot-sequence': '🚀 Boot Sequence',
        'plug-in-your-brain-api-keys': '🔌 API Keys',
        'api-surface': '🔌 API Surface',
        'testing': '🧪 Testing',
        'security': '🔐 Security',
        'repo-layout': '🧱 Repo Layout',
        'stack-pills': '🧱 Stack Pills'
    };

    const SECTION_GROUPS = {
        'what-is-deus': 'Introduction',
        'feature-drop': 'Features & UX',
        'landing-ux': 'Features & UX',
        'plugins': 'Features & UX',
        'surface-map': 'Reference',
        'boot-sequence': 'Development',
        'plug-in-your-brain-api-keys': 'Development',
        'api-surface': 'Reference',
        'testing': 'Development',
        'security': 'Development',
        'repo-layout': 'Reference',
        'stack-pills': 'Reference'
    };

    const isReadmeNotebookRequest = (q) => TRIGGER_RE.test(String(q || '').trim());

    const rewriteReadmeAssetPaths = (markdown) => {
        if (!markdown) return '';
        return markdown
            .replace(/src="readme-assets\//g, 'src="/readme-assets/')
            .replace(/src='readme-assets\//g, "src='/readme-assets/");
    };

    const parseReadmeSections = (raw) => {
        const text = String(raw || '').replace(/\r\n/g, '\n');
        const anchorRe = /<a name="([^"]+)"><\/a>/g;
        const hits = [];
        let m;
        while ((m = anchorRe.exec(text)) !== null) {
            hits.push({ id: m[1], index: m.index });
        }

        const sections = [];
        if (hits.length && hits[0].index > 0) {
            const intro = text.slice(0, hits[0].index).trim();
            if (intro.length > 40) {
                sections.push({
                    id: 'readme-intro',
                    title: '🏠 README Home',
                    group: 'Introduction',
                    content: rewriteReadmeAssetPaths(intro),
                    exact: true
                });
            }
        }

        hits.forEach((hit, i) => {
            const start = hit.index;
            const end = i + 1 < hits.length ? hits[i + 1].index : text.length;
            const slice = text.slice(start, end).trim();
            sections.push({
                id: hit.id,
                title: SECTION_TITLES[hit.id] || hit.id.replace(/-/g, ' '),
                group: SECTION_GROUPS[hit.id] || 'Reference',
                content: rewriteReadmeAssetPaths(slice),
                exact: true
            });
        });

        if (!sections.length) {
            sections.push({
                id: 'readme-full',
                title: 'README.md',
                group: null,
                content: rewriteReadmeAssetPaths(text),
                exact: true
            });
        }

        return sections;
    };

    const deriveBookName = (filename) => {
        const base = String(filename || 'README.md').replace(/\.md$/i, '').trim() || 'README';
        if (/^readme$/i.test(base)) return 'README Notebook';
        return `${base} · Notebook`;
    };

    const parseReadmeFromText = (raw, { source = 'README.md', bookName } = {}) => {
        const fullContent = rewriteReadmeAssetPaths(String(raw || ''));
        const sections = parseReadmeSections(fullContent);
        return {
            ok: true,
            bookName: bookName || deriveBookName(source),
            source,
            assetBase: '/readme-assets',
            fullContent,
            sections,
            groups: [...new Set(sections.map(s => s.group).filter(Boolean))],
            pageCount: sections.length + 1
        };
    };

    const findAttachedReadme = (attachments) => {
        if (!Array.isArray(attachments) || !attachments.length) return null;
        const textFiles = attachments.filter(f => !f.isImage && typeof f.content === 'string');
        if (!textFiles.length) return null;
        const named = textFiles.find(f => /^readme\.md$/i.test(f.name));
        if (named) return named;
        const mdFiles = textFiles.filter(f => /\.md$/i.test(f.name));
        if (mdFiles.length === 1) return mdFiles[0];
        if (textFiles.length === 1) return textFiles[0];
        return null;
    };

    const fetchGithubReadme = async () => {
        let lastErr = null;
        for (const url of README_API_URLS) {
            try {
                const res = await fetch(url);
                const contentType = res.headers.get('content-type') || '';
                if (!contentType.includes('application/json')) {
                    const preview = (await res.text()).slice(0, 40);
                    lastErr = new Error(
                        preview.startsWith('<!DOCTYPE') || preview.startsWith('<html')
                            ? `Backend returned HTML instead of JSON (${url})`
                            : `Unexpected response from ${url}`
                    );
                    continue;
                }
                const data = await res.json();
                if (!res.ok || !data.ok) {
                    throw new Error(data.error || `HTTP ${res.status}`);
                }
                return data;
            } catch (err) {
                lastErr = err;
            }
        }
        throw lastErr || new Error('Could not reach README API');
    };

    const resolveReadmeSource = async (attachments) => {
        const attached = findAttachedReadme(attachments);
        if (attached?.content) {
            return parseReadmeFromText(attached.content, {
                source: attached.name || 'README.md',
                bookName: deriveBookName(attached.name)
            });
        }
        return fetchGithubReadme();
    };

    const buildOutlineFromReadme = (data) => {
        const groupNames = [...new Set((data.sections || []).map(s => s.group).filter(Boolean))];
        if (!groupNames.includes('Reference')) groupNames.push('Reference');

        const groups = groupNames.map(name => ({ name, pages: [] }));

        (data.sections || []).forEach(section => {
            const group = groups.find(g => g.name === section.group) || groups.find(g => g.name === 'Reference');
            group.pages.push({
                title: section.title,
                summary: `Exact slice from ${data.source || 'README.md'} (${section.id})`,
                exactContent: section.content,
                readmeSectionId: section.id
            });
        });

        const refGroup = groups.find(g => g.name === 'Reference');
        if (refGroup) {
            refGroup.pages.push({
                title: '📄 README.md (complete)',
                summary: `Full ${data.source || 'README.md'} — exact file copy`,
                exactContent: data.fullContent,
                readmeSectionId: 'readme-full'
            });
        }

        return {
            book: {
                name: data.bookName || 'README Notebook',
                collection: 'Documentation',
                coverColor: '#1e293b',
                coverPattern: 'classic',
                description: `Exact mirror of ${data.source || 'README.md'}`
            },
            groups: groups.filter(g => g.pages.length),
            readmeImportMode: true,
            readmeSource: data.source || 'README.md'
        };
    };

    global.NbReadmeSubAgent = {
        isReadmeNotebookRequest,
        findAttachedReadme,
        parseReadmeFromText,
        fetchGithubReadme,
        resolveReadmeSource,
        buildOutlineFromReadme
    };
})(typeof window !== 'undefined' ? window : global);
