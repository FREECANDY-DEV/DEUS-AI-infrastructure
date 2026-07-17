(function () {
    const IP_RE = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$|^[\da-fA-F:]+$/;
    const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

    const STORAGE_PREFIX = 'reconToolConfig_';

    const TOOL_META = {
        nmap: { label: 'Nmap', tabLabel: 'Nmap Scan', accent: 'blue', targetType: 'ip', needsVpn: true },
        shodan: { label: 'Shodan', tabLabel: 'Shodan', accent: 'red', targetType: 'any', needsVpn: false },
        maltego: { label: 'Maltego', tabLabel: 'Maltego', accent: 'orange', targetType: 'any', needsVpn: false },
        theharvester: { label: 'theHarvester', tabLabel: 'theHarvester', accent: 'green', targetType: 'domain', needsVpn: false },
        whois: { label: 'WHOIS', tabLabel: 'WHOIS', accent: 'slate', targetType: 'any', needsVpn: false },
        censys: { label: 'Censys', tabLabel: 'Censys', accent: 'purple', targetType: 'any', needsVpn: false },
        burp: { label: 'Burp Suite', tabLabel: 'Burp Passive', accent: 'amber', targetType: 'url', needsVpn: false },
    };

    const PRESETS = {
        shodan: {
            'host-lookup': { preset: 'host-lookup', mode: 'host', facets: 'ports,vulns,ssl', history: false },
            'domain-info': { preset: 'domain-info', mode: 'domain', facets: 'subdomains,dns', history: true },
            'search-exposed': { preset: 'search-exposed', mode: 'search', query: 'port:22,80,443', facets: 'basic', history: false },
        },
        maltego: {
            'domain-passive': { preset: 'domain-passive', entity: 'domain', transforms: 'dns,whois,email', depth: '1' },
            'ip-passive': { preset: 'ip-passive', entity: 'ip', transforms: 'reverse-dns,ports', depth: '1' },
            'person-osint': { preset: 'person-osint', entity: 'person', transforms: 'social,email', depth: '2' },
        },
        theharvester: {
            'quick': { preset: 'quick', sources: 'google,bing', limit: '100', dnsBrute: false, dnsLookup: true },
            'full': { preset: 'full', sources: 'google,bing,linkedin,dnsdumpster,duckduckgo', limit: '500', dnsBrute: true, dnsLookup: true },
            'email-hunt': { preset: 'email-hunt', sources: 'google,linkedin,hunter', limit: '250', dnsBrute: false, dnsLookup: true },
        },
        whois: {
            'domain': { preset: 'domain', mode: 'domain', followReferrals: true, showRaw: false },
            'ip': { preset: 'ip', mode: 'ip', followReferrals: false, showRaw: false },
            'asn': { preset: 'asn', mode: 'asn', followReferrals: false, showRaw: true },
        },
        censys: {
            'host': { preset: 'host', mode: 'host', fields: 'services,location', pages: '1' },
            'certificates': { preset: 'certificates', mode: 'certs', fields: 'names,issuer', pages: '1' },
            'search': { preset: 'search', mode: 'search', query: 'services.port:443', fields: 'basic', pages: '1' },
        },
        burp: {
            'scope-passive': { preset: 'scope-passive', mode: 'passive', includeSubdomains: true, crawl: false, audit: false },
            'spider-light': { preset: 'spider-light', mode: 'spider', includeSubdomains: true, crawl: true, audit: false },
            'passive-audit': { preset: 'passive-audit', mode: 'audit-passive', includeSubdomains: true, crawl: false, audit: true },
        },
    };

    function defaultConfig(toolId) {
        const map = {
            shodan: { ...PRESETS.shodan['host-lookup'], customQuery: '' },
            maltego: { ...PRESETS.maltego['domain-passive'], customEntity: '' },
            theharvester: { ...PRESETS.theharvester['quick'] },
            whois: { ...PRESETS.whois['domain'] },
            censys: { ...PRESETS.censys['host'], customQuery: '' },
            burp: { ...PRESETS.burp['scope-passive'], scopeUrl: '', proxyPort: '8080' },
        };
        return map[toolId] ? { ...map[toolId] } : {};
    }

    function loadConfig(toolId) {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + toolId) || '{}');
            return { ...defaultConfig(toolId), ...saved };
        } catch (_) {
            return defaultConfig(toolId);
        }
    }

    function saveConfig(toolId, config) {
        localStorage.setItem(STORAGE_PREFIX + toolId, JSON.stringify(config));
    }

    function resolveTarget(toolId, targetIp, targetName, config) {
        const custom = String(config?.targetOverride || '').trim();
        if (custom) return custom;
        const name = String(targetName || '').trim();
        const ip = String(targetIp || '').trim();
        const meta = TOOL_META[toolId];
        if (meta?.targetType === 'ip') return ip;
        if (meta?.targetType === 'domain' && DOMAIN_RE.test(name)) return name.toLowerCase();
        if (meta?.targetType === 'url') {
            if (/^https?:\/\//i.test(name)) return name;
            if (DOMAIN_RE.test(name)) return `https://${name.toLowerCase()}`;
            if (IP_RE.test(ip)) return `http://${ip}`;
        }
        if (DOMAIN_RE.test(name)) return name.toLowerCase();
        return ip || name;
    }

    function validate(toolId, config, targetIp, targetName) {
        const errors = [];
        const warnings = [];
        const target = resolveTarget(toolId, targetIp, targetName, config);

        if (!target) errors.push('Set a target IP or domain on the workspace.');

        if (toolId === 'shodan') {
            if (config.mode === 'host' && target && !IP_RE.test(target)) errors.push('Host lookup requires an IP address.');
            if (config.mode === 'domain' && target && !DOMAIN_RE.test(target)) errors.push('Domain mode requires a valid domain.');
            if (config.mode === 'search' && !String(config.query || config.customQuery || '').trim()) {
                errors.push('Search mode requires a Shodan query.');
            }
            warnings.push('Requires Shodan CLI (`pip install shodan`) and `shodan init <API_KEY>`.');
        }

        if (toolId === 'theharvester') {
            if (target && !DOMAIN_RE.test(target)) errors.push('theHarvester requires a domain (set target name or override).');
            if (!String(config.sources || '').trim()) errors.push('Select at least one source.');
            warnings.push('Passive OSINT only — avoid aggressive rate limits on search engines.');
        }

        if (toolId === 'whois') {
            if (!target) errors.push('Enter a domain, IP, or ASN target.');
            if (config.mode === 'domain' && target && !DOMAIN_RE.test(target)) errors.push('Domain WHOIS requires a valid domain.');
            if (config.mode === 'ip' && target && !IP_RE.test(target)) errors.push('IP WHOIS requires a valid IP.');
            if (config.mode === 'asn' && target && !/^AS?\d+$/i.test(target)) warnings.push('ASN mode expects format like AS15169 or 15169.');
        }

        if (toolId === 'censys') {
            if (config.mode === 'host' && target && !IP_RE.test(target)) errors.push('Censys host lookup requires an IP.');
            if (config.mode === 'search' && !String(config.query || config.customQuery || '').trim()) {
                errors.push('Search mode requires a Censys query.');
            }
            warnings.push('Requires Censys CLI or API credentials in environment (CENSYS_API_ID / CENSYS_API_SECRET).');
        }

        if (toolId === 'maltego') {
            if (!target) errors.push('Set a target entity value.');
            warnings.push('Maltego is GUI-based — command exports a passive transform workflow for manual use.');
        }

        if (toolId === 'burp') {
            const scope = String(config.scopeUrl || target || '').trim();
            if (!scope) errors.push('Set a scope URL or target.');
            warnings.push('Passive mode only — no active crawling unless Spider preset is selected.');
            warnings.push('Launch Burp Suite Pro and import scope; CLI launches project shell if installed.');
        }

        return { valid: errors.length === 0, errors, warnings, target, config };
    }

    function buildCommand(toolId, config, targetIp, targetName) {
        const result = validate(toolId, config, targetIp, targetName);
        const target = result.target;
        const c = result.config;

        switch (toolId) {
            case 'shodan': {
                if (c.mode === 'host') return `shodan host ${target}`;
                if (c.mode === 'domain') {
                    const flags = c.history ? '--history' : '';
                    return `shodan domain ${flags} ${target}`.replace(/\s+/g, ' ').trim();
                }
                const q = String(c.customQuery || c.query || '').trim();
                return `shodan search --fields ip_str,port,hostnames,org ${q.includes(' ') ? `"${q}"` : q}`;
            }
            case 'theharvester': {
                const parts = ['theHarvester', '-d', target, '-b', c.sources, '-l', String(c.limit || 100)];
                if (c.dnsLookup) parts.push('-n');
                if (c.dnsBrute) parts.push('-c');
                return parts.join(' ');
            }
            case 'whois': {
                const cmd = ['whois'];
                if (c.showRaw) cmd.push('-a');
                if (c.followReferrals && c.mode === 'domain') cmd.push('-H');
                if (c.mode === 'asn' && !/^AS/i.test(target)) cmd.push('-h AS' + target.replace(/\D/g, ''));
                else cmd.push(target);
                return cmd.join(' ');
            }
            case 'censys': {
                if (c.mode === 'host') return `censys search "ip:${target}" --fields ${c.fields || 'services'} --pages ${c.pages || 1}`;
                if (c.mode === 'certs') {
                    const q = DOMAIN_RE.test(target) ? `names:${target}` : `parsed.subject.common_name:${target}`;
                    return `censys search "${q}" --index certificates --pages ${c.pages || 1}`;
                }
                const q = String(c.customQuery || c.query || '').trim();
                return `censys search "${q}" --pages ${c.pages || 1}`;
            }
            case 'maltego': {
                const entity = c.entity || 'domain';
                const transforms = String(c.transforms || '').split(',').filter(Boolean).join(', ');
                return [
                    `# Maltego passive recon workflow`,
                    `# Entity: ${entity.toUpperCase()} = ${target}`,
                    `# Transforms (passive): ${transforms}`,
                    `# Depth: ${c.depth || 1} hop(s) — disable active scans in Transform Rules`,
                    `echo "Open Maltego > New Graph > Add ${entity} '${target}' > Run: ${transforms}"`,
                ].join('\r');
            }
            case 'burp': {
                const scope = String(c.scopeUrl || target || '').trim();
                const sub = c.includeSubdomains ? ' (include subdomains)' : '';
                if (c.mode === 'passive') {
                    return [
                        `# Burp Suite — passive recon scope${sub}`,
                        `# Target: ${scope}`,
                        `# 1. Proxy > Options > match scope URL`,
                        `# 2. Target > Scope > add ${scope}`,
                        `# 3. Disable Spider/Scanner — browse via browser proxy :${c.proxyPort || 8080}`,
                        `echo "Burp passive scope: ${scope} | Proxy 127.0.0.1:${c.proxyPort || 8080} | Passive only"`,
                    ].join('\r');
                }
                if (c.mode === 'spider') {
                    return [
                        `# Burp — light spider (use carefully)`,
                        `echo "Burp scope: ${scope}${sub} — enable Spider with conservative settings only"`,
                    ].join('\r');
                }
                return [
                    `# Burp — passive audit (no crawl)`,
                    `echo "Burp passive audit scope: ${scope} — Audit selected items, disable active scan phases"`,
                ].join('\r');
            }
            default:
                return '';
        }
    }

    function getPanelSchema(toolId) {
        const schemas = {
            shodan: {
                title: 'Shodan OSINT Builder',
                sections: [
                    { id: 'profile', title: 'Scan Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['host-lookup', 'Host Lookup · ports, vulns, SSL'],
                            ['domain-info', 'Domain Info · subdomains, DNS history'],
                            ['search-exposed', 'Search · exposed services query'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'mode', title: 'Query Mode', hint: 'CLI target', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['host', 'Host lookup (IP)'],
                            ['domain', 'Domain info'],
                            ['search', 'Shodan search'],
                        ]},
                        { type: 'text', key: 'query', label: 'Search query', placeholder: 'port:443 org:"Example Corp"' },
                        { type: 'text', key: 'customQuery', label: 'Custom query override', placeholder: 'Optional full query' },
                        { type: 'checkbox', key: 'history', label: 'Include DNS history (-history)' },
                    ]},
                    { id: 'target', title: 'Target Override', hint: 'Optional', fields: [
                        { type: 'text', key: 'targetOverride', label: 'Override target', placeholder: 'Leave blank to use workspace target' },
                    ]},
                ],
            },
            maltego: {
                title: 'Maltego Transform Builder',
                sections: [
                    { id: 'profile', title: 'Transform Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['domain-passive', 'Domain · DNS, WHOIS, email'],
                            ['ip-passive', 'IP · reverse DNS, ports'],
                            ['person-osint', 'Person · social, email'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'entity', title: 'Entity & Transforms', hint: 'Passive only', fields: [
                        { type: 'select', key: 'entity', label: 'Entity type', options: [
                            ['domain', 'Domain'],
                            ['ip', 'IPv4 Address'],
                            ['person', 'Person'],
                            ['email', 'Email'],
                            ['company', 'Company'],
                        ]},
                        { type: 'text', key: 'transforms', label: 'Transform chain', placeholder: 'dns,whois,email' },
                        { type: 'select', key: 'depth', label: 'Depth (hops)', options: [['1', '1 hop'], ['2', '2 hops'], ['3', '3 hops (slow)']] },
                        { type: 'text', key: 'targetOverride', label: 'Entity value override', placeholder: 'Domain, IP, or email' },
                    ]},
                ],
            },
            theharvester: {
                title: 'theHarvester Builder',
                sections: [
                    { id: 'profile', title: 'Harvest Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['quick', 'Quick · Google, Bing · 100'],
                            ['full', 'Full · multi-source · 500'],
                            ['email-hunt', 'Email hunt · LinkedIn, Hunter'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'sources', title: 'Sources & Limits', hint: 'Passive', fields: [
                        { type: 'text', key: 'sources', label: 'Sources (-b)', placeholder: 'google,bing,linkedin' },
                        { type: 'text', key: 'limit', label: 'Result limit (-l)', placeholder: '100' },
                        { type: 'checkbox', key: 'dnsLookup', label: 'DNS lookup (-n)' },
                        { type: 'checkbox', key: 'dnsBrute', label: 'DNS brute (-c)' },
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'example.com' },
                    ]},
                ],
            },
            whois: {
                title: 'WHOIS Lookup Builder',
                sections: [
                    { id: 'profile', title: 'Lookup Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['domain', 'Domain registration'],
                            ['ip', 'IP allocation (RIPE/ARIN)'],
                            ['asn', 'ASN registration'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Query Options', hint: 'Flags', fields: [
                        { type: 'select', key: 'mode', label: 'Lookup type', options: [
                            ['domain', 'Domain'],
                            ['ip', 'IP address'],
                            ['asn', 'ASN'],
                        ]},
                        { type: 'checkbox', key: 'followReferrals', label: 'Follow WHOIS referrals (-H)' },
                        { type: 'checkbox', key: 'showRaw', label: 'Verbose raw output (-a)' },
                        { type: 'text', key: 'targetOverride', label: 'Target override', placeholder: 'domain, IP, or AS15169' },
                    ]},
                ],
            },
            censys: {
                title: 'Censys Search Builder',
                sections: [
                    { id: 'profile', title: 'Search Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['host', 'Host · services on IP'],
                            ['certificates', 'Certificates · domain certs'],
                            ['search', 'Custom search query'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'query', title: 'Query & Pagination', hint: 'CLI', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['host', 'Host (IP)'],
                            ['certs', 'Certificates'],
                            ['search', 'Search query'],
                        ]},
                        { type: 'text', key: 'query', label: 'Search query', placeholder: 'services.port:443 and location.country:US' },
                        { type: 'text', key: 'customQuery', label: 'Custom query', placeholder: 'Full Censys query' },
                        { type: 'text', key: 'fields', label: 'Fields (--fields)', placeholder: 'services,location' },
                        { type: 'text', key: 'pages', label: 'Pages', placeholder: '1' },
                        { type: 'text', key: 'targetOverride', label: 'Target override', placeholder: 'IP or domain' },
                    ]},
                ],
            },
            burp: {
                title: 'Burp Suite Passive Builder',
                sections: [
                    { id: 'profile', title: 'Passive Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['scope-passive', 'Passive proxy · scope only'],
                            ['spider-light', 'Light spider · conservative'],
                            ['passive-audit', 'Passive audit · no crawl'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'scope', title: 'Scope & Proxy', hint: 'Passive', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['passive', 'Passive proxy capture'],
                            ['spider', 'Light spider'],
                            ['audit-passive', 'Passive audit'],
                        ]},
                        { type: 'text', key: 'scopeUrl', label: 'Scope URL', placeholder: 'https://target.example.com' },
                        { type: 'text', key: 'proxyPort', label: 'Proxy port', placeholder: '8080' },
                        { type: 'checkbox', key: 'includeSubdomains', label: 'Include subdomains in scope' },
                        { type: 'text', key: 'targetOverride', label: 'Target override', placeholder: 'Optional URL' },
                    ]},
                ],
            },
        };
        return schemas[toolId] || null;
    }

    function applyPreset(toolId, preset, current) {
        const presets = PRESETS[toolId];
        if (presets && presets[preset]) {
            return { ...presets[preset], preset };
        }
        return { ...current, preset: preset || 'custom' };
    }

    window.ReconTools = {
        TOOL_META,
        TOOL_IDS: Object.keys(TOOL_META),
        PRESETS,
        loadConfig,
        saveConfig,
        defaultConfig,
        resolveTarget,
        validate,
        buildCommand,
        getPanelSchema,
        applyPreset,
        IP_RE,
        DOMAIN_RE,
    };
})();
