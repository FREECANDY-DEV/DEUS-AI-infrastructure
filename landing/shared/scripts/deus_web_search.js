/**
 * Shared web search for Deus AI chat — works with all providers including local/Ollama.
 */
(function (global) {
    const BACKEND_URLS = [
        '/api/web-search',
        'http://localhost:3002/api/web-search',
        'http://localhost:3001/api/web-search',
        'http://127.0.0.1:3002/api/web-search',
        'http://127.0.0.1:3001/api/web-search'
    ];
    const BACKEND_URL = BACKEND_URLS[0];
    const WEB_SEARCH_FENCE = /```deus-web-search\s*\n([\s\S]*?)\n```/i;
    const DORK_PATTERN = /\b(site:|inurl:|intitle:|intext:|filetype:|cache:|related:|allinurl:|allintitle:|allintext:)\S*/gi;

    function getSystemPromptAppend() {
        return `

WEB SEARCH — The app can fetch and cross-reference results after you approve a search.
- When [WEB SEARCH RESULTS] is present, answer ONLY from those results. Do NOT invent names, facts, or URLs.
- Present findings as a narrative dossier with extracted facts (bios, roles, stats) — NOT as a bare link list.
- Cross-reference matching profiles across platforms when the data supports it; note when profiles may be different people with the same name.
- Format your answer in clean **Markdown** (headings, bullet lists, bold, links) — never ASCII box art or DATABASE dumps.
- The user must approve web searches and commands before they run.
- Never use search operators (site:, inurl:, etc.) or mention "dorking".
- If no relevant results exist, say so honestly in one short paragraph.
- If the user asked for a TEXT file, include a \`\`\`txt block with the full markdown export.`;
    }

    function isValidSearchResult(r) {
        if (!r || !r.title) return false;
        const url = String(r.url || '').toLowerCase();
        const title = String(r.title || '');
        const snippet = String(r.snippet || '');
        if (/^Search:/i.test(title)) return false;
        if (/duckduckgo\.com\/\?q=/i.test(url)) return false;
        if (/bing\.com\/search/i.test(url)) return false;
        if (/google\.com\/search/i.test(url)) return false;
        if (/No structured results returned/i.test(snippet)) return false;
        return !!(url || snippet.length >= 20);
    }

    function sanitizeQuery(q) {
        return String(q || '')
            .replace(DORK_PATTERN, '')
            .replace(/["“”]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function extractWebSearchRequest(text) {
        if (!text) return null;
        const m = String(text).match(WEB_SEARCH_FENCE);
        if (!m) return null;
        try {
            const json = JSON.parse(m[1].trim());
            if (json && json.query) return { query: sanitizeQuery(json.query) };
        } catch (_) { /* plain */ }
        const plain = sanitizeQuery(m[1].trim());
        return plain ? { query: plain } : null;
    }

    function stripWebSearchBlock(text) {
        if (!text) return text;
        return String(text).replace(WEB_SEARCH_FENCE, '').trim();
    }

    function isSearchConfirmation(msg) {
        const t = String(msg || '').trim();
        return /^(כן|yes|yeah|yep|sure|ok|okay|בטח|אשר|מאשר|go ahead|please|do it|המשך|תחפש|חפש|search|i confirm|confirm it|confirmed)$/iu.test(t);
    }

    function isBareRetry(msg) {
        const t = String(msg || '').trim();
        return /^(try again|try|retry|again|תנסה שוב|נסה שוב|עוד פעם)$/iu.test(t);
    }

    function isSearchRetry(msg) {
        const t = String(msg || '').trim();
        if (isBareRetry(t)) return false;
        if (/^(תנסה|נסה|try again|try|search for|חפש(?:י)?)\s+.+/iu.test(t)) return true;
        if (/^[\u0590-\u05FFa-zA-Z\u0400-\u04FF][\u0590-\u05FFa-zA-Z\u0400-\u04FF\s.\-]{2,50}$/u.test(t) && !isSearchConfirmation(t)) return true;
        return false;
    }

    function shouldAutoSearch(msg) {
        const trimmed = String(msg || '').trim();
        if (isSearchRetry(trimmed)) return true;
        if (isSearchConfirmation(trimmed)) return false;
        if (/^(can you|could you|please|would you)?\s*(search the web|search online|browse the web|do a web search)\s*(for me)?\s*\??$/i.test(trimmed)) {
            return false;
        }
        return /\b(search the web for|search online for|search for|look up|google|find (?:me )?(?:info|information) (?:on|about)|latest news|current news)\b/i.test(msg)
            || /(תחפש|חפש(?:י|ו)?|חיפוש|באינטרנט|גוגל|מידע על|עבור כל מידע)/i.test(msg);
    }

    function wantsTextFile(msg) {
        return /(קובץ\s*text|text\s*file|\.txt|כקובץ|קובץ טקסט)/i.test(String(msg || ''));
    }

    function extractLatinPersonNames(text) {
        const names = new Set();
        const raw = String(text || '');
        raw.split(/\n+/).forEach(line => {
            const trimmed = line.trim();
            if (/^[a-zA-Z][a-zA-Z\u00C0-\u024F\s\-'.]{2,}$/.test(trimmed) && trimmed.split(/\s+/).length >= 2) {
                names.add(sanitizeQuery(trimmed));
            }
        });
        const inline = raw.match(/\b([a-zA-Z]{2,}(?:[\s\-'][a-zA-Z]{2,}){1,4})\b/g) || [];
        inline.forEach(n => {
            const parts = n.trim().split(/\s+/);
            if (parts.length >= 2 && parts.every(p => p.length >= 2)) names.add(sanitizeQuery(n.trim()));
        });
        return [...names];
    }

    function extractCyrillicPersonNames(text) {
        const m = String(text || '').match(/([\u0400-\u04FF]{2,}(?:[\s\-][\u0400-\u04FF]{2,}){1,4})/g) || [];
        return [...new Set(m.map(s => sanitizeQuery(s.trim())).filter(s => s.split(/\s+/).length >= 2))];
    }

    function extractHebrewPersonParts(text) {
        let q = String(text || '');
        q = q.replace(/^.*?(?:תחפש|חפש)\s*(?:לי\s*)?(?:באינטרנט\s*)?(?:עבור\s*)?(?:כל\s*)?(?:מידע\s*)?(?:ש(?:ת)?מצ(?:א|יא)\s*)?(?:רק\s*)?(?:על\s*|את\s*)?/iu, '');
        q = q.replace(/^(?:search(?:\s+the\s+web)?\s+(?:for\s+)?|find(?:\s+info(?:rmation)?\s+on)?\s+)/i, '');
        q = q.replace(/^(?:מי\s+זה\s+|מה\s+זה\s+|who\s+is\s+|what\s+is\s+)/iu, '');
        q = q.replace(/^(?:הבן\s+אדם\s+)?/iu, '');
        q = q.replace(/\s*(?:תנסה|ותכין|try(?:\s+the\s+names)?|search(?:\s+in)?)[\s\S]*$/iu, '');
        q = q.replace(/\s*(?:בעברית|ברוסית|באנגלית|hebrew|russian|english)[\s\S]*$/iu, '');
        q = sanitizeQuery(q.trim());

        const firstNames = [];
        let surname = '';
        if (/\s+או\s+/u.test(q)) {
            const orParts = q.split(/\s+או\s+/u).map(s => s.trim()).filter(Boolean);
            orParts.forEach((part, i) => {
                const words = part.match(/[\u0590-\u05FF'']+/gu) || [];
                if (!words.length) return;
                if (i === orParts.length - 1 && words.length >= 2) {
                    firstNames.push(words[0]);
                    surname = words.slice(1).join(' ');
                } else if (words.length === 1) {
                    firstNames.push(words[0]);
                } else {
                    firstNames.push(words[0]);
                    if (!surname) surname = words.slice(1).join(' ');
                }
            });
        } else {
            const words = q.match(/[\u0590-\u05FF'']+/gu) || [];
            if (words.length >= 2) {
                surname = words[words.length - 1];
                words.slice(0, -1).forEach(w => firstNames.push(w));
            } else if (words.length === 1) {
                firstNames.push(words[0]);
            }
        }
        return {
            firstNames: [...new Set(firstNames.filter(Boolean))],
            surname: surname.replace(/[''׳]/g, '')
        };
    }

    const HEBREW_NAME_LATIN = {
        'אלכס': ['Alex', 'Alexei', 'Alexey'],
        'אלכסיי': ['Alexei', 'Alexey', 'Aleksei'],
        'אמיל': ['Emil'],
        'אלכסי': ['Alexei', 'Alexey'],
        'קוצרוב': ['Kucherov'],
        'קוצ׳רוב': ['Kucherov'],
        'טילקין': ['Tilkin', 'Tylkin'],
        'טילקנ': ['Tilkun']
    };

    function capitalizeWord(w) {
        return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
    }

    function expandLatinNameVariants(fullName) {
        const parts = sanitizeQuery(fullName).split(/\s+/).filter(Boolean);
        if (parts.length < 2) return [fullName];
        const last = parts.slice(1).join(' ');
        const lastCap = last.split(/\s+/).map(capitalizeWord).join(' ');
        const firstLower = parts[0].toLowerCase();
        const firstVariants = new Set([capitalizeWord(parts[0])]);
        const queries = [];

        if (/^alex(ei|ey|)?$/i.test(firstLower) || firstLower === 'alex') {
            ['Alexei', 'Alexey', 'Aleksei', 'Alex'].forEach(v => firstVariants.add(v));
        }
        if (/^aleksei$/i.test(firstLower)) {
            ['Aleksei', 'Alexei', 'Alexey'].forEach(v => firstVariants.add(v));
        }
        if (/^emil$/i.test(firstLower)) firstVariants.add('Emil');

        firstVariants.forEach(fn => {
            queries.push(`${fn} ${lastCap}`);
            queries.push(`"${fn} ${lastCap}"`);
        });

        if (/tilkin|tylkin|tilkun/i.test(last)) {
            ['Tilkin', 'Tylkin', 'Tilkun'].forEach(v => {
                firstVariants.forEach(fn => queries.push(`${fn} ${v}`));
            });
        }

        const handle = `${parts[0].toLowerCase()}_${last.split(/\s+/)[0].toLowerCase()}`;
        queries.push(`${handle} instagram`);
        const primaryFirst = [...firstVariants][0];
        queries.push(`${primaryFirst} ${lastCap} facebook`);
        queries.push(`${primaryFirst} ${lastCap} linkedin`);
        return queries;
    }

    function hebrewPartsToLatinQueries(parts) {
        const queries = [];
        const { firstNames, surname } = parts;
        if (!firstNames.length && !surname) return queries;

        const snVariants = new Set();
        if (surname) {
            (HEBREW_NAME_LATIN[surname] || []).forEach(v => snVariants.add(v));
            if (!snVariants.size) snVariants.add(surname);
        }

        const fnVariants = new Set();
        firstNames.forEach(fn => {
            (HEBREW_NAME_LATIN[fn] || []).forEach(v => fnVariants.add(v));
            if (!HEBREW_NAME_LATIN[fn]) fnVariants.add(fn);
        });

        if (fnVariants.size && snVariants.size) {
            fnVariants.forEach(f => snVariants.forEach(s => {
                queries.push(`${f} ${s}`);
                queries.push(`"${f} ${s}"`);
            }));
        }

        if (surname && /קוצ/i.test(surname)) {
            ['Alexei Kucherov', 'Alexey Kucherov', 'Aleksei Kucherov', 'Алексей Кучеров',
                'alexei_kucherov', 'aleksei_kucherov'].forEach(q => queries.push(q));
        }
        if (surname && /טילק/i.test(surname)) {
            ['Emil Tilkin', 'Emil Tylkin', 'Emil Tilkun', 'אמיל טילקין', 'Эмиль Тилкин'].forEach(q => queries.push(q));
        }

        firstNames.forEach(fn => {
            if (surname) queries.push(`${fn} ${surname}`);
        });

        return queries;
    }

    function extractSearchTopic(msg) {
        const raw = String(msg || '').trim();
        if (isBareRetry(raw)) return '';
        const tryMatch = raw.match(/^(?:תנסה|נסה|try(?:\s+again)?|search(?:\s+for)?|חפש(?:י)?)\s+(?:with\s+)?(.+)$/iu);
        if (tryMatch) return sanitizeQuery(tryMatch[1]);

        const latin = extractLatinPersonNames(raw);
        if (latin.length) return latin[0];

        const parts = extractHebrewPersonParts(raw);
        if (parts.firstNames.length && parts.surname) {
            return `${parts.firstNames[0]} ${parts.surname}`;
        }
        if (parts.firstNames.length) return parts.firstNames.join(' ');

        return sanitizeQuery(raw);
    }

    function expandNameVariants(nameOrMsg) {
        const raw = String(nameOrMsg || '');
        const queries = [];

        extractLatinPersonNames(raw).forEach(name => {
            expandLatinNameVariants(name).forEach(q => queries.push(q));
        });

        extractCyrillicPersonNames(raw).forEach(name => {
            queries.push(name);
            if (name.split(/\s+/).length >= 2) queries.push(`"${name}"`);
        });

        hebrewPartsToLatinQueries(extractHebrewPersonParts(raw)).forEach(q => queries.push(q));

        const topic = extractSearchTopic(raw);
        if (topic && topic.length > 1) {
            queries.push(topic);
            if (topic.split(/\s+/).length >= 2 && !/^[\u0590-\u05FF]/.test(topic)) {
                expandLatinNameVariants(topic).forEach(q => queries.push(q));
            } else if (topic.split(/\s+/).length >= 2) {
                queries.push(`"${topic}"`);
            }
        }

        return [...new Set(queries.map(sanitizeQuery).filter(q => q && q.length > 1))].slice(0, 14);
    }

    function prioritizeQueries(queries) {
        const primary = queries.filter(q => !/\b(instagram|facebook|linkedin)\b/i.test(q));
        const secondary = queries.filter(q => /\b(instagram|facebook|linkedin)\b/i.test(q));
        return [...primary, ...secondary];
    }

    function planSearchQueries(msg) {
        return prioritizeQueries(expandNameVariants(msg));
    }

    function findPendingSearchFromHistory(history) {
        if (!Array.isArray(history) || !history.length) return null;
        for (let i = history.length - 1; i >= 0; i--) {
            const text = history[i].text || history[i].content || '';
            if (history[i].role === 'user' && (shouldAutoSearch(text) || isSearchRetry(text))) {
                return planSearchQueries(text);
            }
        }
        return null;
    }

    function findLastSearchTopicFromHistory(history) {
        if (!Array.isArray(history) || !history.length) return null;
        for (let i = history.length - 1; i >= 0; i--) {
            const m = history[i];
            if (m.role !== 'user') continue;
            const text = m.text || m.content || '';
            if (isSearchConfirmation(text) || isBareRetry(text)) continue;
            if (shouldAutoSearch(text) || /מי זה|who is|what is|look up|about/i.test(text)) {
                const queries = planSearchQueries(text);
                if (queries.length && !/^(try|again)$/i.test(queries[0] || '')) return queries;
            }
        }
        return findPendingSearchFromHistory(history);
    }

    function resolveSearchIntent(userMessage, chatHistory) {
        const history = (chatHistory || []).map(m => ({
            role: m.role === 'assistant' ? 'ai' : m.role,
            text: m.text || m.content || ''
        }));

        if (isBareRetry(userMessage)) {
            const queries = findLastSearchTopicFromHistory(history);
            if (queries?.length) return { shouldSearch: true, queries, reason: 'retry' };
            return { shouldSearch: false, queries: [] };
        }

        if (isSearchConfirmation(userMessage)) {
            const queries = findLastSearchTopicFromHistory(history) || findPendingSearchFromHistory(history);
            if (queries?.length) return { shouldSearch: true, queries, reason: 'confirmation' };
            return { shouldSearch: false, queries: [] };
        }

        if (shouldAutoSearch(userMessage)) {
            return { shouldSearch: true, queries: planSearchQueries(userMessage), reason: 'direct' };
        }

        return { shouldSearch: false, queries: [] };
    }

    function tokenizeForRelevance(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[^\w\u0590-\u05FF\u0400-\u04FF\s]/g, ' ')
            .split(/\s+/)
            .filter(t => t.length >= 3);
    }

    function buildMustGroups(queries) {
        const qLower = queries.join(' ').toLowerCase();
        const groups = [];

        const surnamePatterns = [
            { test: /kucherov|kucherov|кучеров|קוצ/i, tokens: ['kucherov', 'kucherov', 'кучеров', 'kucherov'] },
            { test: /tilkin|tylkin|tilkun|tilk|טילק|тилк/i, tokens: ['tilkin', 'tylkin', 'tilkun', 'tilk', 'טילק', 'тилк'] },
        ];
        const firstPatterns = [
            { test: /alex(ei|ey|)|aleksei|алекс|אלכס/i, tokens: ['alex', 'alexei', 'alexey', 'aleksei', 'alexey', 'алексей', 'אלכס'] },
            { test: /emil|אמיל|эмиль/i, tokens: ['emil', 'אמיל', 'эмиль'] },
        ];

        surnamePatterns.forEach(p => {
            if (p.test.test(qLower)) groups.push(p.tokens);
        });
        firstPatterns.forEach(p => {
            if (p.test.test(qLower)) groups.push(p.tokens);
        });

        return groups;
    }

    function scoreResult(result, queryTokens, mustGroups) {
        const hay = `${result.title || ''} ${result.snippet || ''} ${result.url || ''}`.toLowerCase();
        let score = 0;

        for (const t of queryTokens) {
            if (t.length >= 3 && hay.includes(t)) score += 2;
        }

        if (mustGroups.length) {
            for (const group of mustGroups) {
                if (group.some(t => hay.includes(t))) score += 6;
                else score -= 8;
            }
        }

        if (result.url && /wikipedia\.org/i.test(result.url) && score < 5) score -= 6;
        if (/duckduckgo\.com\/\?q=/i.test(result.url || '') && !result.snippet) score -= 4;
        if (/instagram\.com|facebook\.com|linkedin\.com/i.test(result.url || '')) score += 3;

        return score;
    }

    function filterAndRankResults(results, queries) {
        const allTokens = new Set();
        queries.forEach(q => {
            tokenizeForRelevance(q.replace(/"/g, '')).forEach(t => allTokens.add(t));
        });

        const mustGroups = buildMustGroups(queries);
        const tokensArr = [...allTokens];

        let scored = results.map(r => ({ ...r, _score: scoreResult(r, tokensArr, mustGroups) }));
        scored.sort((a, b) => b._score - a._score);

        const relevant = scored.filter(r => r._score >= 2);
        if (relevant.length) return relevant.slice(0, 18);

        const weak = scored.filter(r => r._score > -6);
        if (weak.length) return weak.slice(0, 10);

        return [{
            title: `No relevant results for: ${queries.slice(0, 3).join(' | ')}`,
            url: '',
            snippet: 'No publicly indexed pages matched this search. Ensure the backend is running (cd backend && npm start) and try alternate spellings or include the name in English.',
            searchQuery: queries[0] || '',
            _score: 0
        }];
    }

    function decodeHtmlEntities(text) {
        return String(text || '')
            .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'");
    }

    function cleanText(text) {
        return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim();
    }

    function detectPlatform(url) {
        const u = String(url || '').toLowerCase();
        if (/instagram\.com/.test(u)) return 'Instagram';
        if (/facebook\.com/.test(u)) return 'Facebook';
        if (/linkedin\.com/.test(u)) return 'LinkedIn';
        if (/twitter\.com|x\.com/.test(u)) return 'X/Twitter';
        if (/youtube\.com/.test(u)) return 'YouTube';
        if (/academia\.edu/.test(u)) return 'Academia';
        if (/imdb\.com/.test(u)) return 'IMDb';
        if (/wikipedia\.org/.test(u)) return 'Wikipedia';
        if (/github\.com/.test(u)) return 'GitHub';
        return 'Web';
    }

    function extractHandle(url, platform) {
        try {
            const u = new URL(url.startsWith('http') ? url : `https://${url}`);
            const parts = u.pathname.split('/').filter(Boolean);
            if (platform === 'Instagram' && parts[0]) return '@' + parts[0].replace(/^@/, '');
            if (platform === 'Facebook' && parts[0] && parts[0] !== 'public') return parts[0];
            if (platform === 'LinkedIn' && parts[0] === 'in' && parts[1]) return parts[1];
            if (platform === 'GitHub' && parts[0]) return parts[0];
            return parts[parts.length - 1] || '';
        } catch (_) {
            return '';
        }
    }

    function extractNameFromTitle(title) {
        const t = cleanText(title);
        const m = t.match(/^(.+?)\s*[-–—|•]|^(.+?)\s+on\s+(Facebook|LinkedIn|Instagram)/i);
        if (m) return cleanText(m[1] || m[2] || t);
        return t.replace(/^\(@?[^)]+\)\s*•?\s*/i, '').replace(/\s*•.*$/,'').trim();
    }

    function parseSocialStats(snippet) {
        const s = cleanText(snippet);
        const facts = [];
        const followers = s.match(/(\d[\d,.]*)\s+followers?/i);
        const following = s.match(/(\d[\d,.]*)\s+following/i);
        const posts = s.match(/(\d[\d,.]*)\s+posts?/i);
        if (followers) facts.push({ key: 'followers', value: followers[1] });
        if (following) facts.push({ key: 'following', value: following[1] });
        if (posts) facts.push({ key: 'posts', value: posts[1] });
        return facts;
    }

    function normalizeNameKey(name) {
        return cleanText(name).toLowerCase()
            .replace(/[^\w\u0590-\u05FF\u0400-\u04FF\s]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function nameSimilarity(a, b) {
        const na = normalizeNameKey(a);
        const nb = normalizeNameKey(b);
        if (!na || !nb) return 0;
        if (na === nb) return 1;
        const ta = new Set(na.split(/\s+/));
        const tb = new Set(nb.split(/\s+/));
        let shared = 0;
        ta.forEach(t => { if (tb.has(t)) shared++; });
        const surnameA = na.split(/\s+/).pop();
        const surnameB = nb.split(/\s+/).pop();
        if (surnameA && surnameB && surnameA === surnameB) shared += 2;
        return shared / Math.max(ta.size, tb.size, 1);
    }

    function enrichResult(result, subjectHint) {
        const title = cleanText(result.title);
        const snippet = cleanText(result.pageMeta?.pageDescription || result.snippet);
        const pageTitle = cleanText(result.pageMeta?.pageTitle || '');
        const platform = detectPlatform(result.url);
        const handle = extractHandle(result.url, platform);
        let displayName = extractNameFromTitle(pageTitle || title);
        if (/^Search:/i.test(displayName) || displayName.length < 3) {
            displayName = subjectHint || displayName;
        }
        const stats = parseSocialStats(snippet);
        const facts = [];

        if (displayName && !/^Search:/i.test(displayName)) facts.push({ label: 'name', value: displayName });
        if (handle) facts.push({ label: 'handle', value: handle });
        if (platform !== 'Web') facts.push({ label: 'platform', value: platform });
        stats.forEach(s => facts.push({ label: s.key, value: s.value }));

        const desc = snippet && snippet.length > 15 && !/^see photos/i.test(snippet) ? snippet : '';
        if (desc) facts.push({ label: 'description', value: desc });

        const roleMatch = (snippet + ' ' + title).match(/([A-Z][^|•]{6,80}(?:Leader|Manager|Engineer|Director|Researcher|Developer|Designer|Professor|Visual Effects)[^|•]{0,50})/);
        if (roleMatch) facts.push({ label: 'role', value: cleanText(roleMatch[1]) });

        if (result.enriched) facts.push({ label: 'enriched', value: 'page metadata extracted' });

        return {
            ...result,
            title: pageTitle || title,
            snippet,
            platform,
            handle,
            displayName,
            facts,
            nameKey: normalizeNameKey(displayName)
        };
    }

    function crossReferenceResults(results, queries) {
        const subjectHint = (queries.find(q => /[a-zA-Z]{3,}/.test(q) && q.split(/\s+/).length >= 2) || queries[0] || '')
            .replace(/^["']|["']$/g, '');

        const enriched = results
            .filter(r => isValidSearchResult(r))
            .filter(r => !(r._score === 0 && /no relevant/i.test(r.title || '')))
            .map(r => enrichResult(r, subjectHint));
        const subjectSurnames = subjectHint.toLowerCase().split(/\s+/).filter(t => t.length >= 4);

        const clusters = [];
        enriched.forEach(item => {
            let bestCluster = null;
            let bestScore = 0;
            clusters.forEach(cluster => {
                const sim = nameSimilarity(item.displayName, cluster.representativeName);
                const surnameMatch = item.nameKey && cluster.nameKey &&
                    item.nameKey.split(/\s+/).pop() === cluster.nameKey.split(/\s+/).pop();
                const handleMatch = cluster.items.some(c =>
                    c.handle && item.handle && c.handle.replace(/@/g,'').toLowerCase() === item.handle.replace(/@/g,'').toLowerCase()
                );
                const subjectSurnameInHandle = subjectSurnames.some(s =>
                    (item.handle || '').toLowerCase().includes(s) ||
                    (item.url || '').toLowerCase().includes(s)
                );
                let score = sim + (surnameMatch ? 0.4 : 0) + (handleMatch ? 0.5 : 0) + (subjectSurnameInHandle ? 0.35 : 0);
                if (item.platform === cluster.primaryPlatform) score += 0.1;
                if (score > bestScore) { bestScore = score; bestCluster = cluster; }
            });

            if (bestCluster && bestScore >= 0.35) {
                bestCluster.items.push(item);
                bestCluster.platforms.add(item.platform);
            } else {
                clusters.push({
                    representativeName: item.displayName || subjectHint,
                    nameKey: item.nameKey || normalizeNameKey(subjectHint),
                    primaryPlatform: item.platform,
                    platforms: new Set([item.platform]),
                    items: [item],
                    confidence: item._score || 0
                });
            }
        });

        clusters.forEach(c => {
            c.platforms = [...c.platforms];
            c.confidence = c.items.reduce((s, i) => s + (i._score || 0), 0) / c.items.length;
            c.crossRefs = [];
            const handles = [...new Set(c.items.map(i => i.handle).filter(Boolean))];
            const names = [...new Set(c.items.map(i => i.displayName).filter(Boolean))];
            if (c.items.length > 1) {
                c.crossRefs.push({
                    type: 'multi_source',
                    text: `נמצא ב-${c.platforms.join(', ')} — ככל הנראה אותו אדם (${names.slice(0, 3).join(' / ')})`,
                    textEn: `Found across ${c.platforms.join(', ')} — likely the same person (${names.slice(0, 3).join(' / ')})`
                });
            }
            if (handles.length > 1) {
                c.crossRefs.push({
                    type: 'handles',
                    text: `מזהים: ${handles.join(', ')}`,
                    textEn: `Handles: ${handles.join(', ')}`
                });
            }
            const roles = c.items.map(i => i.facts.find(f => f.label === 'role')?.value).filter(Boolean);
            if (roles.length) {
                c.crossRefs.push({
                    type: 'roles',
                    text: `תפקידים/תחומים: ${[...new Set(roles)].join('; ')}`,
                    textEn: `Roles mentioned: ${[...new Set(roles)].join('; ')}`
                });
            }
        });

        clusters.sort((a, b) => {
            if (b.items.length !== a.items.length) return b.items.length - a.items.length;
            return b.confidence - a.confidence;
        });

        return {
            subject: subjectHint,
            recordId: generateRecordId(),
            clusters,
            allItems: enriched,
            queries
        };
    }

    function generateRecordId() {
        const d = new Date();
        const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        return `DB-${ymd}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    }

    function padRow(label, value, labelW = 22) {
        const v = String(value || '—');
        return `${String(label).padEnd(labelW)} ${v}`;
    }

    function buildMarkdownSearchReport(dossier, isHebrew) {
        const { subject, recordId, clusters, allItems, queries } = dossier;
        const enrichedCount = allItems.filter(i => i.enriched).length;
        const matchLevel = clusters[0]?.items?.length >= 3 ? (isHebrew ? 'גבוהה' : 'High') :
            clusters[0]?.items?.length >= 2 ? (isHebrew ? 'בינונית' : 'Medium') :
            (isHebrew ? 'נמוכה' : 'Low');
        const rid = recordId || generateRecordId();

        if (!allItems.length) {
            return isHebrew ? [
                '## תוצאות חיפוש באינטרנט',
                '',
                'לא נמצאו תוצאות מאומתות.',
                '',
                `**שאילתות:** ${(queries || []).join(' · ') || '—'}`,
                '',
                '> ודא שה-backend פעיל: `cd backend && npm start`',
            ].join('\n') : [
                '## Web Search Results',
                '',
                'No verified results were found.',
                '',
                `**Queries:** ${(queries || []).join(' · ') || '—'}`,
                '',
                '> Ensure the backend is running: `cd backend && npm start`',
            ].join('\n');
        }

        const lines = [];
        lines.push(isHebrew ? '## תוצאות חיפוש באינטרנט' : '## Web Search Results');
        lines.push('');
        lines.push(isHebrew ? `**נושא:** ${subject}` : `**Subject:** ${subject}`);
        lines.push(isHebrew
            ? `**מקורות:** ${allItems.length} מאומתים · ${enrichedCount} מועשרים`
            : `**Sources:** ${allItems.length} verified · ${enrichedCount} enriched`);
        lines.push(isHebrew ? `**רמת התאמה:** ${matchLevel}` : `**Match confidence:** ${matchLevel}`);
        lines.push('');

        const topCluster = clusters[0];
        if (topCluster?.crossRefs?.length) {
            lines.push(isHebrew ? '### סיכום' : '### Summary');
            topCluster.crossRefs.slice(0, 4).forEach(ref => {
                lines.push(`- ${isHebrew ? ref.text : (ref.textEn || ref.text)}`);
            });
            lines.push('');
        }

        lines.push(isHebrew ? '### ממצאים עיקריים' : '### Key findings');
        allItems.slice(0, 8).forEach((item, idx) => {
            const title = (item.displayName || item.title || `Result ${idx + 1}`).replace(/\*\*/g, '');
            const url = item.url || '';
            const info = item.facts.find(f => f.label === 'description')?.value
                || item.facts.find(f => f.label === 'role')?.value
                || item.snippet
                || '';
            const handle = item.facts.find(f => f.label === 'handle')?.value;
            const platform = item.platform || 'Web';
            if (url) lines.push(`${idx + 1}. **[${title}](${url})** · *${platform}*`);
            else lines.push(`${idx + 1}. **${title}** · *${platform}*`);
            if (info) lines.push(`   ${String(info).replace(/\s+/g, ' ').trim().slice(0, 220)}${info.length > 220 ? '…' : ''}`);
            if (handle) lines.push(`   \`@${String(handle).replace(/^@/, '')}\``);
            lines.push('');
        });

        if (clusters.length > 1) {
            lines.push(isHebrew ? '### הצלבות נוספות' : '### Cross-references');
            clusters.slice(1, 4).forEach(cluster => {
                (cluster.crossRefs || []).forEach(ref => {
                    lines.push(`- ${isHebrew ? ref.text : (ref.textEn || ref.text)}`);
                });
            });
            lines.push('');
        }

        lines.push(isHebrew ? '### מקורות' : '### Sources');
        lines.push('');
        lines.push('| # | Platform | Title | Link |');
        lines.push('|---|----------|-------|------|');
        allItems.slice(0, 12).forEach((item, idx) => {
            const title = String(item.displayName || item.title || '—').replace(/\|/g, '\\|').slice(0, 52);
            const url = item.url || '';
            const link = url ? `[Open](${url})` : '—';
            lines.push(`| ${idx + 1} | ${item.platform || 'Web'} | ${title} | ${link} |`);
        });

        lines.push('');
        lines.push(`> ${isHebrew ? 'נתונים מחיפוש אינטרנט · DEUS' : 'Web search data · DEUS'} · \`${rid}\``);
        return lines.join('\n');
    }

    function buildDatabaseRecord(dossier, isHebrew) {
        const { subject, recordId, clusters, allItems, queries } = dossier;
        const lines = [];
        const sep = '═'.repeat(78);
        const thin = '─'.repeat(78);
        const now = new Date().toLocaleString();
        const enrichedCount = allItems.filter(i => i.enriched).length;
        const matchLevel = clusters[0]?.items?.length >= 3 ? (isHebrew ? 'גבוהה' : 'HIGH') :
            clusters[0]?.items?.length >= 2 ? (isHebrew ? 'בינונית' : 'MEDIUM') :
            (isHebrew ? 'נמוכה' : 'LOW');

        lines.push(sep);
        lines.push(isHebrew ? ' DEUS INTELLIGENCE DATABASE — ייצוא רשומת אדם' : ' DEUS INTELLIGENCE DATABASE — PERSON RECORD EXPORT');
        lines.push(sep);
        lines.push(padRow(isHebrew ? 'מזהה רשומה' : 'RECORD ID', recordId));
        lines.push(padRow(isHebrew ? 'נושא' : 'SUBJECT', subject));
        lines.push(padRow(isHebrew ? 'תאריך' : 'GENERATED', now));
        lines.push(padRow(isHebrew ? 'מקורות' : 'DATA SOURCES', `${allItems.length} verified | ${enrichedCount} page-enriched`));
        lines.push(padRow(isHebrew ? 'רמת התאמה' : 'MATCH LEVEL', matchLevel));
        lines.push(sep, '');

        if (!allItems.length) {
            lines.push(isHebrew ? 'לא נמצא מידע. ודא שה-backend פעיל: cd backend && npm start' : 'No data found. Ensure backend is running.');
            lines.push(sep);
            return lines.join('\n');
        }

        const nameVariants = [...new Set(allItems.map(i => i.displayName).filter(n => n && !/^Search:/i.test(n)))];
        const platforms = [...new Set(allItems.map(i => i.platform).filter(p => p && p !== 'Web'))];

        lines.push(isHebrew ? '─── אינדקס שדות ───' : '─── MASTER FIELD INDEX ───');
        lines.push(thin);
        lines.push(padRow('F001', isHebrew ? `שם ראשי: ${subject}` : `PRIMARY_NAME: ${subject}`));
        if (nameVariants.length) lines.push(padRow('F002', isHebrew ? `וריאנטים: ${nameVariants.join(' · ')}` : `NAME_VARIANTS: ${nameVariants.join(' · ')}`));
        if (platforms.length) lines.push(padRow('F003', isHebrew ? `פלטפורמות: ${platforms.join(', ')}` : `PLATFORMS: ${platforms.join(', ')}`));
        lines.push(padRow('F004', isHebrew ? `שאילתות: ${queries.slice(0, 4).join(' | ')}` : `QUERIES: ${queries.slice(0, 4).join(' | ')}`));
        lines.push('');

        clusters.forEach((cluster, ci) => {
            if (cluster.crossRefs.length) {
                lines.push(isHebrew ? `─── הצלבות #${ci + 1} ───` : `─── CROSS-REFERENCE #${ci + 1} ───`);
                lines.push(thin);
                cluster.crossRefs.forEach(ref => lines.push(`  ▸ ${isHebrew ? ref.text : (ref.textEn || ref.text)}`));
                lines.push('');
            }
        });

        lines.push(isHebrew ? '─── רשומות מקור ───' : '─── SOURCE RECORDS ───');
        lines.push(thin);

        allItems.forEach((item, idx) => {
            const srcId = `SRC-${String(idx + 1).padStart(3, '0')}`;
            lines.push('');
            lines.push(`[${srcId}] ${item.platform.toUpperCase()}${item.enriched ? ' ★ ENRICHED' : ''}`);
            item.facts.forEach(f => {
                if (f.label === 'name' || f.label === 'platform') return;
                const labels = {
                    handle: isHebrew ? 'מזהה' : 'HANDLE',
                    followers: isHebrew ? 'עוקבים' : 'FOLLOWERS',
                    following: isHebrew ? 'עוקב' : 'FOLLOWING',
                    posts: isHebrew ? 'פוסטים' : 'POSTS',
                    role: isHebrew ? 'תפקיד' : 'ROLE',
                    description: isHebrew ? 'מידע' : 'INFO',
                    enriched: isHebrew ? 'העשרה' : 'ENRICHMENT'
                };
                lines.push(`  ├─ ${(labels[f.label] || f.label).padEnd(12)} ${f.value}`);
            });
            if (item.url) lines.push(`  └─ ${isHebrew ? 'REF' : 'REF'}          ${item.url}`);
        });

        lines.push('', sep);
        lines.push(isHebrew ? ' סוף רשומה — DEUS DB v1.0' : ' END OF RECORD — DEUS DB v1.0');
        lines.push(sep);
        return lines.join('\n');
    }

    function buildPersonDossierText(dossier, isHebrew) {
        return buildMarkdownSearchReport(dossier, isHebrew);
    }

    function buildPersonDossierPlainText(dossier) {
        return buildMarkdownSearchReport(dossier, false);
    }

    function buildDossierFromPayload(queries, results) {
        return crossReferenceResults(results, queries);
    }

    function dedupeResults(results) {
        const seen = new Set();
        return results.filter(r => {
            const key = (r.url || r.title || '').toLowerCase();
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    function fetchWithTimeout(url, ms) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), ms);
        return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
    }

    async function fetchBackendSearch(query) {
        for (const base of BACKEND_URLS) {
            try {
                const res = await fetchWithTimeout(`${base}?q=${encodeURIComponent(query)}`, 22000);
                if (!res.ok) continue;
                const text = await res.text();
                if (!text.trim().startsWith('{')) continue;
                const data = JSON.parse(text);
                const valid = (data.results || []).filter(isValidSearchResult);
                if (valid.length) return { ...data, results: valid, query, source: data.source || 'backend' };
            } catch (_) { /* try next */ }
        }
        return null;
    }

    // Streaming search client using SSE. Calls onUpdate repeatedly with {query, results, progress, done}
    function searchWebStream(query, onUpdate) {
        return new Promise((resolve, reject) => {
            if (!query) return resolve(null);
            const tryBases = Array.isArray(BACKEND_URLS) ? BACKEND_URLS : [BACKEND_URL];
            let es = null;
            let finished = false;

            const tryNext = (idx) => {
                if (finished) return;
                if (idx >= tryBases.length) return reject(new Error('no backend available'));
                try {
                    const base = tryBases[idx].replace(/\/$/, '');
                    const url = `${base}/stream?q=${encodeURIComponent(query)}`;
                    try {
                        es = new EventSource(url);
                    } catch (e) {
                        return tryNext(idx + 1);
                    }

                    es.addEventListener('results', (ev) => {
                        try {
                            const data = JSON.parse(ev.data || '{}');
                            if (typeof onUpdate === 'function') onUpdate(data);
                        } catch (e) { /* ignore parse */ }
                    });

                    es.addEventListener('open', () => {
                        try { console.debug('Web search SSE open', url); } catch (_) {}
                    });

                    es.addEventListener('done', (ev) => {
                        finished = true;
                        try { es.close(); } catch (_) {}
                        if (typeof onUpdate === 'function') {
                            try { onUpdate({ done: true }); } catch (_) {}
                        }
                        resolve(true);
                    });

                    es.addEventListener('error', (ev) => {
                        try { console.warn('Web search SSE error', ev); } catch (_) {}
                        try { es.close(); } catch (_) {}
                        // try next backend if possible
                        if (!finished) tryNext(idx + 1);
                    });
                } catch (e) {
                    tryNext(idx + 1);
                }
            };

            tryNext(0);
        });
    }

    async function enrichViaBackend(results) {
        if (!results.length) return results;
        for (const base of BACKEND_URLS) {
            try {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 65000);
                const res = await fetch(`${base}/enrich`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ results }),
                    signal: ctrl.signal
                });
                clearTimeout(timer);
                if (!res.ok) continue;
                const text = await res.text();
                if (!text.trim().startsWith('{')) continue;
                const data = JSON.parse(text);
                const valid = (data.results || []).filter(isValidSearchResult);
                if (valid.length) return valid;
            } catch (_) { /* try next */ }
        }
        return results;
    }

    async function searchWeb(query) {
        const q = sanitizeQuery(query.replace(/^["']|["']$/g, ''));
        if (!q) return { query: q, results: [], source: 'none' };

        const variants = [];
        const bare = q.replace(/^["']|["']$/g, '');
        variants.push(bare);
        if (bare.includes(' ') && !/^".+"$/.test(bare)) variants.push(`"${bare}"`);

        for (const variant of variants) {
            const data = await fetchBackendSearch(variant);
            if (data?.results?.length) return data;
        }

        return { query: q, results: [], source: 'none' };
    }

    async function executeSearchPlan(intent) {
        const allQueries = (intent.queries || []).map(q => sanitizeQuery(q)).filter(Boolean);
        const primary = allQueries.filter(q => !/\b(instagram|facebook|linkedin)\b/i.test(q)).slice(0, 5);
        const secondary = allQueries.filter(q => /\b(instagram|facebook|linkedin)\b/i.test(q)).slice(0, 3);
        const queryOrder = [...primary, ...secondary];

        let merged = [];
        for (const q of queryOrder) {
            try {
                const data = await searchWeb(q);
                const batch = (data.results || [])
                    .filter(isValidSearchResult)
                    .map(r => ({ ...r, searchQuery: q }));
                merged = dedupeResults([...merged, ...batch]);
                if (merged.length >= 12) break;
            } catch (e) {
                console.warn('Search failed for', q, e);
            }
        }

        if (merged.length) {
            merged = await enrichViaBackend(merged);
        }

        let results = filterAndRankResults(dedupeResults(merged.filter(isValidSearchResult)), allQueries);
        const dossier = buildDossierFromPayload(allQueries, results);

        return {
            queries: allQueries,
            results,
            dossier,
            formattedForModel: formatMultiSearchForModel(allQueries, results, dossier),
            rawText: formatResultsAsPlainText(allQueries, results, dossier)
        };
    }

    function formatMultiSearchForModel(queries, results, dossier) {
        const d = dossier || buildDossierFromPayload(queries, results);
        const header = `[WEB SEARCH RESULTS — use ONLY these extracted facts; do NOT invent people or details]\n`;
        if (!d.allItems?.length) {
            return `${header}\nNo verified results found. Tell the user honestly. Backend must be running on port 3001/3002.`;
        }
        const body = buildMarkdownSearchReport(d, false);
        return `${header}\n${body}\n\nPresent a clear, professional **Markdown** answer (headings, bullets, links). Same language as the user. No ASCII boxes or DATABASE dumps.`;
    }

    function formatResultsAsPlainText(queries, results, dossier) {
        const d = dossier || buildDossierFromPayload(queries, results);
        return buildMarkdownSearchReport(d, /[\u0590-\u05FF]/.test((queries || []).join(' ')));
    }

    function composeSearchAnswer(payload, userMessage) {
        const isHebrew = /[\u0590-\u05FF]/.test(userMessage || '');
        const results = payload?.results || [];
        const dossier = payload?.dossier || buildDossierFromPayload(payload?.queries || [], results);
        return buildMarkdownSearchReport(dossier, isHebrew);
    }

    function formatResultsForModel(data) {
        const results = (data.results || []).map(r => ({ ...r, searchQuery: data.query }));
        const dossier = buildDossierFromPayload([data.query], results);
        return formatMultiSearchForModel([data.query], results, dossier);
    }

    function downloadTextFile(content, filename) {
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename || 'web-search-results.txt';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 500);
    }

    function attachTextFileDownload(containerEl, rawText, filename) {
        if (!containerEl || !rawText) return;
        const wrap = document.createElement('div');
        wrap.style.cssText = 'margin-top:10px;';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '⬇ Download results.txt';
        btn.style.cssText = 'font-size:10px;letter-spacing:0.05em;text-transform:uppercase;padding:4px 10px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:transparent;color:rgba(255,255,255,0.75);cursor:pointer;';
        btn.addEventListener('click', () => downloadTextFile(rawText, filename));
        wrap.appendChild(btn);
        containerEl.appendChild(wrap);
    }

    async function prepareSearchContext(userMessage, chatHistory, onSearching) {
        const intent = resolveSearchIntent(userMessage, chatHistory);
        if (!intent.shouldSearch || !intent.queries.length) return null;
        if (onSearching) onSearching(intent.queries.slice(0, 4).join(' · ') + (intent.queries.length > 4 ? '…' : ''));
        return executeSearchPlan(intent);
    }

    async function enrichWithWebSearch(opts) {
        const { response, replay, onSearching, maxRounds = 1, skipIfPresearched = false, requestApproval } = opts;
        if (skipIfPresearched) return stripWebSearchBlock(response) || response || '';

        let answer = response;
        let firstResponse = response;

        for (let round = 0; round < maxRounds; round++) {
            const req = extractWebSearchRequest(answer);
            if (!req?.query) break;
            if (requestApproval) {
                const approved = await requestApproval(req.query);
                if (!approved) {
                    answer = stripWebSearchBlock(answer) || answer || '';
                    break;
                }
            }
            if (onSearching) onSearching(req.query);
            // If caller provided `onPartial` we stream partial results into that callback
            if (opts.onPartial) {
                const partialHandler = (payload) => {
                    try { opts.onPartial(payload); } catch (_) {}
                };
                // start streaming and wait until done
                await searchWebStream(req.query, partialHandler).catch(() => {});
                // After stream completes, fetch final snapshot and continue
                const data = await searchWeb(req.query).catch(() => ({ query: req.query, results: [] }));
                answer = await replay([
                    { role: 'assistant', content: stripWebSearchBlock(firstResponse) || 'Searching…' },
                    { role: 'user', content: `${formatResultsForModel(data)}\n\nSummarize using ONLY these results.` }
                ]);
            } else {
                const data = await searchWeb(req.query);
                answer = await replay([
                    { role: 'assistant', content: stripWebSearchBlock(firstResponse) || 'Searching…' },
                    { role: 'user', content: `${formatResultsForModel(data)}\n\nSummarize using ONLY these results.` }
                ]);
            }
            firstResponse = answer;
        }

        return stripWebSearchBlock(answer) || answer || '';
    }

    global.DeusWebSearch = {
        BACKEND_URL,
        BACKEND_URLS,
        getSystemPromptAppend,
        extractWebSearchRequest,
        stripWebSearchBlock,
        sanitizeQuery,
        shouldAutoSearch,
        isSearchRetry,
        isSearchConfirmation,
        resolveSearchIntent,
        planSearchQueries,
        searchWeb,
        executeSearchPlan,
        prepareSearchContext,
        buildDossierFromPayload,
        crossReferenceResults,
        buildDatabaseRecord,
        buildPersonDossierText,
        composeSearchAnswer,
        formatResultsForModel,
        formatResultsAsPlainText,
        wantsTextFile,
        downloadTextFile,
        attachTextFileDownload,
        enrichWithWebSearch
        ,searchWebStream
    };
})(typeof window !== 'undefined' ? window : globalThis);
