const express = require('express');
const router = express.Router();

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function sanitizeQuery(query) {
    return String(query || '')
        .replace(/\b(site:|inurl:|intitle:|intext:|filetype:|cache:|related:)\S*/gi, '')
        .trim();
}

function decodeHtml(text) {
    return String(text || '')
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function cleanResult(r) {
    return {
        ...r,
        title: decodeHtml(r.title),
        snippet: decodeHtml(r.snippet)
    };
}

function isJunkResult(r) {
    if (!r || !r.title) return true;
    const url = String(r.url || '').toLowerCase();
    const title = String(r.title || '');
    const snippet = String(r.snippet || '');
    if (/^Search:/i.test(title)) return true;
    if (/duckduckgo\.com\/\?q=/i.test(url)) return true;
    if (/bing\.com\/search/i.test(url)) return true;
    if (/google\.com\/search/i.test(url)) return true;
    if (/No structured results returned/i.test(snippet)) return true;
    if (!url && snippet.length < 30) return true;
    return false;
}

function filterValidResults(results) {
    return results.filter(r => !isJunkResult(r)).map(cleanResult);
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

function flattenDdgTopics(topics, out, limit) {
    for (const t of topics || []) {
        if (out.length >= limit) return;
        if (t.Topics) flattenDdgTopics(t.Topics, out, limit);
        else if (t.Text && t.FirstURL) {
            out.push({
                title: t.Text.split(' - ')[0].slice(0, 160),
                url: t.FirstURL,
                snippet: t.Text.slice(0, 500)
            });
        }
    }
}

async function searchDuckDuckGoInstant(query) {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`DuckDuckGo HTTP ${res.status}`);
    const text = await res.text();
    if (!text.trim()) return [];
    const data = JSON.parse(text);
    const results = [];
    if (data.AbstractText) {
        results.push({
            title: data.Heading || query,
            url: data.AbstractURL || '',
            snippet: data.AbstractText
        });
    }
    flattenDdgTopics(data.RelatedTopics, results, 15);
    return results.filter(r => r.url || r.snippet);
}

function unwrapDdgUrl(href) {
    try {
        const full = href.startsWith('//') ? `https:${href}` : href;
        const u = new URL(full);
        const uddg = u.searchParams.get('uddg');
        if (uddg) return decodeURIComponent(uddg);
        return full;
    } catch (_) {
        return href;
    }
}

async function searchDuckDuckGoHtml(query) {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,he,ru' }
    });
    if (!res.ok) return [];
    const html = await res.text();
    if (!html.includes('result__a') && html.length < 5000) return [];

    const results = [];
    const linkRe = /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = linkRe.exec(html)) !== null && results.length < 12) {
        const title = m[2].replace(/<[^>]+>/g, '').trim();
        const url = unwrapDdgUrl(m[1]);
        if (title && url && !url.includes('duckduckgo.com/y.js')) {
            results.push({ title, url, snippet: '' });
        }
    }
    const snippetRe = /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/g;
    let si = 0;
    while ((m = snippetRe.exec(html)) !== null && si < results.length) {
        results[si].snippet = m[1].replace(/<[^>]+>/g, '').trim();
        si++;
    }
    return results;
}

async function searchBingHtml(query) {
    try {
        const res = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en`, {
            headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,he,ru' }
        });
        if (!res.ok) return [];
        const html = await res.text();
        const results = [];
        const itemRe = /<li class="b_algo"[\s\S]*?<h2><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>[\s\S]*?(?:<p>([\s\S]*?)<\/p>)?/g;
        let m;
        while ((m = itemRe.exec(html)) !== null && results.length < 12) {
            const title = m[2].replace(/<[^>]+>/g, '').trim();
            const url = m[1];
            const snippet = (m[3] || '').replace(/<[^>]+>/g, '').trim();
            if (title && url) results.push({ title, url, snippet });
        }
        return results;
    } catch (e) {
        console.warn('Bing search failed:', e.message);
        return [];
    }
}

function extractMetaFromHtml(html) {
    const pick = (patterns) => {
        for (const re of patterns) {
            const m = html.match(re);
            if (m && m[1]) return decodeHtml(m[1].trim());
        }
        return '';
    };
    return {
        pageTitle: pick([
            /<meta\s+property="og:title"\s+content="([^"]+)"/i,
            /<meta\s+name="twitter:title"\s+content="([^"]+)"/i,
            /<title[^>]*>([^<]+)<\/title>/i
        ]),
        pageDescription: pick([
            /<meta\s+property="og:description"\s+content="([^"]+)"/i,
            /<meta\s+name="description"\s+content="([^"]+)"/i,
            /<meta\s+name="twitter:description"\s+content="([^"]+)"/i
        ])
    };
}

async function enrichPageUrl(url) {
    if (!url || isJunkResult({ title: 'x', url, snippet: '' })) return null;
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        const res = await fetch(url, {
            headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,he,ru' },
            redirect: 'follow',
            signal: ctrl.signal
        });
        clearTimeout(timer);
        if (!res.ok) return null;
        const html = (await res.text()).slice(0, 150000);
        const meta = extractMetaFromHtml(html);
        if (!meta.pageTitle && !meta.pageDescription) return null;
        return meta;
    } catch (e) {
        return null;
    }
}

async function enrichResults(results, limit = 6) {
    const targets = filterValidResults(dedupeResults(results))
        .filter(r => r.url && /instagram|facebook|linkedin|academia|github|imdb|twitter|x\.com/i.test(r.url))
        .slice(0, limit);

    const enriched = await Promise.all(targets.map(async (r) => {
        const meta = await enrichPageUrl(r.url);
        if (!meta) return r;
        return {
            ...r,
            title: meta.pageTitle || r.title,
            snippet: meta.pageDescription || r.snippet,
            enriched: true,
            pageMeta: meta
        };
    }));

    const byUrl = new Map(enriched.map(r => [r.url, r]));
    return results.map(r => byUrl.get(r.url) || r);
}

async function searchWeb(query) {
    const raw = sanitizeQuery(query);
    if (!raw) return { query: raw, results: [], source: 'backend' };

    const variants = [raw];
    if (raw.includes(' ') && !/^".+"$/.test(raw)) variants.push(`"${raw}"`);

    let results = [];
    for (const q of variants) {
        try {
            const instant = await searchDuckDuckGoInstant(q);
            results = dedupeResults([...results, ...instant]);
        } catch (e) {
            console.warn('DDG instant failed:', e.message);
        }

        try {
            const html = await searchDuckDuckGoHtml(q);
            results = dedupeResults([...results, ...html]);
        } catch (e) {
            console.warn('DDG HTML failed:', e.message);
        }

        if (filterValidResults(results).length < 5) {
            try {
                const bing = await searchBingHtml(q);
                results = dedupeResults([...results, ...bing]);
            } catch (e) {
                console.warn('Bing failed:', e.message);
            }
        }

        if (filterValidResults(results).length >= 8) break;
    }

    results = filterValidResults(results).slice(0, 14);
    if (results.length) {
        results = await enrichResults(results, 6);
    }

    return { query: raw, results, source: 'backend' };
}

// Streamed search variant using Server-Sent Events (SSE).
// Calls `onUpdate` with partial results and progress markers during the search.
async function searchWebStream(query, onUpdate) {
    const raw = sanitizeQuery(query);
    if (!raw) {
        if (typeof onUpdate === 'function') onUpdate({ query: raw, results: [], progress: 100, done: true });
        return { query: raw, results: [], source: 'backend' };
    }

    const variants = [raw];
    if (raw.includes(' ') && !/^".+"$/.test(raw)) variants.push(`"${raw}"`);

    let results = [];
    let step = 0;
    const totalSteps = variants.length * 3 + 2; // instant, ddg html, bing per variant + enrich + final

    const report = () => {
        step++;
        const progress = Math.min(99, Math.round((step / totalSteps) * 100));
        if (typeof onUpdate === 'function') onUpdate({ query: raw, results: filterValidResults(dedupeResults(results)).slice(0, 50), progress, done: false });
    };

    for (const q of variants) {
        try {
            const instant = await searchDuckDuckGoInstant(q);
            results = dedupeResults([...results, ...instant]);
        } catch (e) {
            console.warn('DDG instant failed:', e.message);
        }
        report();

        try {
            const html = await searchDuckDuckGoHtml(q);
            results = dedupeResults([...results, ...html]);
        } catch (e) {
            console.warn('DDG HTML failed:', e.message);
        }
        report();

        if (filterValidResults(results).length < 5) {
            try {
                const bing = await searchBingHtml(q);
                results = dedupeResults([...results, ...bing]);
            } catch (e) {
                console.warn('Bing failed:', e.message);
            }
        }
        report();

        if (filterValidResults(results).length >= 8) break;
    }

    // Preliminary trimming and report before enrichment
    results = filterValidResults(results).slice(0, 50);
    if (typeof onUpdate === 'function') onUpdate({ query: raw, results, progress: 95, done: false });

    // Enrich some results; report after enrichment completes
    try {
        const enriched = await enrichResults(results, 6);
        results = dedupeResults([...enriched, ...results]).slice(0, 50);
    } catch (e) {
        console.warn('Enrich failed:', e.message);
    }
    if (typeof onUpdate === 'function') onUpdate({ query: raw, results: filterValidResults(results).slice(0, 50), progress: 100, done: true });

    return { query: raw, results: filterValidResults(results).slice(0, 14), source: 'backend' };
}

router.get('/', async (req, res) => {
    const q = (req.query.q || req.query.query || '').trim();
    if (!q) return res.status(400).json({ error: 'query required (q)' });
    try {
        res.json(await searchWeb(q));
    } catch (e) {
        console.error('Web search error:', e);
        res.status(500).json({ error: e.message || 'search failed' });
    }
});

// SSE streaming endpoint: /stream?q=term
router.get('/stream', async (req, res) => {
    const q = (req.query.q || req.query.query || '').trim();
    if (!q) return res.status(400).json({ error: 'query required (q)' });

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders && res.flushHeaders();

    const sendEvent = (name, data) => {
        try {
            res.write(`event: ${name}\n`);
            res.write(`data: ${JSON.stringify(data)}\n\n`);
        } catch (e) {
            // ignore write errors (client disconnected)
        }
    };

    // onUpdate callback used by searchWebStream
    const onUpdate = (payload) => sendEvent('results', payload);

    try {
        await searchWebStream(q, onUpdate);
        sendEvent('done', { ok: true });
    } catch (e) {
        sendEvent('error', { message: e.message || 'search failed' });
    }

    // Close connection
    try { res.end(); } catch (e) {}
});

router.post('/enrich', async (req, res) => {
    const items = Array.isArray(req.body?.results) ? req.body.results : [];
    try {
        const enriched = await enrichResults(items, 8);
        res.json({ results: enriched });
    } catch (e) {
        res.status(500).json({ error: e.message || 'enrich failed' });
    }
});

router.post('/', async (req, res) => {
    const q = (req.body?.query || req.body?.q || '').trim();
    if (!q) return res.status(400).json({ error: 'query required' });
    try {
        res.json(await searchWeb(q));
    } catch (e) {
        console.error('Web search error:', e);
        res.status(500).json({ error: e.message || 'search failed' });
    }
});

module.exports = router;
module.exports.searchWeb = searchWeb;
module.exports.enrichResults = enrichResults;
module.exports.isJunkResult = isJunkResult;
module.exports.filterValidResults = filterValidResults;
module.exports.searchWebStream = searchWebStream;
