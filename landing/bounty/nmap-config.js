(function () {
    const TIMING_LEVELS = ['T0', 'T1', 'T2', 'T3', 'T4', 'T5'];
    const SAFE_EXTRA_FLAGS = new Set([
        '--open', '--reason', '--packet-trace', '--iflist', '-vv', '-vvv', '-v', '-n', '-6', '--badsum',
        '--version-light', '--version-all', '-sn', '-O', '-sC', '-sV', '-sS', '-Pn',
    ]);
    const IP_RE = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$|^[\da-fA-F:]+$/;
    const PORT_RANGE_RE = /^(\d{1,5}(-\d{1,5})?)(,\s*\d{1,5}(-\d{1,5})?)*$/;
    const SCRIPT_TOKEN_RE = /^[\w.*-]+$/;

    const NMAP_SCRIPT_CATALOG = [
        { category: 'Safe / Default', scripts: [
            { id: 'default', label: 'Default safe scripts (-sC)', builtin: true },
            { id: 'banner', label: 'Grabs service banners', desc: 'banner' },
            { id: 'http-title', label: 'HTTP page titles', desc: 'http-title' },
            { id: 'ssl-cert', label: 'SSL certificate info', desc: 'ssl-cert' },
            { id: 'ssh-hostkey', label: 'SSH host keys', desc: 'ssh-hostkey' },
            { id: 'smb-os-discovery', label: 'SMB OS discovery', desc: 'smb-os-discovery' },
            { id: 'dns-brute', label: 'DNS subdomain brute', desc: 'dns-brute' },
        ]},
        { category: 'Discovery', scripts: [
            { id: 'discovery', label: 'Discovery category bundle', wildcard: true },
            { id: 'http-*', label: 'All HTTP scripts', wildcard: true },
            { id: 'ssl-*', label: 'All SSL/TLS scripts', wildcard: true },
            { id: 'smb-*', label: 'All SMB scripts', wildcard: true },
            { id: 'ftp-*', label: 'All FTP scripts', wildcard: true },
            { id: 'ssh-*', label: 'All SSH scripts', wildcard: true },
            { id: 'dns-*', label: 'All DNS scripts', wildcard: true },
        ]},
        { category: 'Vulnerability', scripts: [
            { id: 'vuln', label: 'Vuln category bundle', desc: 'vuln' },
            { id: 'vulners', label: 'Vulners CVE lookup', desc: 'vulners' },
            { id: 'http-vuln-*', label: 'HTTP vuln scripts', wildcard: true },
            { id: 'ssl-heartbleed', label: 'Heartbleed check', desc: 'ssl-heartbleed' },
            { id: 'smb-vuln-*', label: 'SMB vuln scripts', wildcard: true },
        ]},
        { category: 'Exploit / Auth', scripts: [
            { id: 'exploit', label: 'Exploit category bundle', desc: 'exploit' },
            { id: 'auth', label: 'Auth category bundle', desc: 'auth' },
            { id: 'ftp-anon', label: 'Anonymous FTP check', desc: 'ftp-anon' },
            { id: 'http-methods', label: 'HTTP methods', desc: 'http-methods' },
            { id: 'mysql-info', label: 'MySQL info', desc: 'mysql-info' },
        ]},
    ];

    const NMAP_PRESETS = {
        'basic': {
            preset: 'basic', skipPing: false, version: false, aggressive: false,
            synScan: false, connectScan: false, scriptMode: 'none', customScripts: [],
            timing: '', topPorts: '', portRange: '', extraArgs: '',
        },
        'lab-default': {
            preset: 'lab-default', skipPing: true, version: true, aggressive: false,
            synScan: false, connectScan: false, scriptMode: 'default', customScripts: [],
            timing: 'T4', topPorts: '1000', portRange: '', extraArgs: '',
        },
        'quick': {
            preset: 'quick', skipPing: true, version: false, aggressive: false,
            synScan: false, connectScan: true, scriptMode: 'none', customScripts: [],
            timing: 'T4', topPorts: '100', portRange: '', extraArgs: '',
        },
        'full': {
            preset: 'full', skipPing: true, version: true, aggressive: true,
            synScan: false, connectScan: false, scriptMode: 'default', customScripts: [],
            timing: 'T4', topPorts: '', portRange: '1-65535', extraArgs: '--open',
        },
        'stealth': {
            preset: 'stealth', skipPing: true, version: false, aggressive: false,
            synScan: true, connectScan: false, scriptMode: 'none', customScripts: [],
            timing: 'T2', topPorts: '1000', portRange: '', extraArgs: '',
        },
        'vuln-audit': {
            preset: 'vuln-audit', skipPing: true, version: true, aggressive: false,
            synScan: false, connectScan: false, scriptMode: 'custom', customScripts: ['vuln'],
            timing: 'T3', topPorts: '1000', portRange: '', extraArgs: '',
        },
        // From PT notes: host discovery + full SYN service/OS sweep
        'host-discovery': {
            preset: 'host-discovery', skipPing: false, version: false, aggressive: false,
            synScan: false, connectScan: false, scriptMode: 'none', customScripts: [],
            timing: 'T4', topPorts: '', portRange: '', extraArgs: '-sn',
        },
        'full-syn': {
            preset: 'full-syn', skipPing: true, version: true, aggressive: false,
            synScan: true, connectScan: false, scriptMode: 'default', customScripts: [],
            timing: 'T4', topPorts: '', portRange: '1-65535', extraArgs: '-O',
        },
    };

    function defaultConfig() {
        return { ...NMAP_PRESETS['basic'], customScripts: [] };
    }

    function loadNmapConfig() {
        try {
            const saved = JSON.parse(localStorage.getItem('nmapScanConfig') || '{}');
            if (saved.scripts === true && !saved.scriptMode) saved.scriptMode = 'default';
            else if (saved.scripts === false && !saved.scriptMode) saved.scriptMode = 'none';
            if ('scripts' in saved) delete saved.scripts;
            if (!Array.isArray(saved.customScripts)) saved.customScripts = [];
            return normalizeNmapConfig({ ...defaultConfig(), ...saved });
        } catch (_) {
            return defaultConfig();
        }
    }

    function saveNmapConfig(config) {
        localStorage.setItem('nmapScanConfig', JSON.stringify(normalizeNmapConfig(config)));
    }

    function normalizeNmapConfig(config) {
        const c = { ...defaultConfig(), ...config, customScripts: [...(config.customScripts || [])] };

        if (c.aggressive) {
            c.version = true;
            c.scriptMode = c.scriptMode === 'custom' && c.customScripts.length ? 'custom' : 'default';
            c.synScan = false;
            c.connectScan = false;
        }

        if (c.synScan) c.connectScan = false;
        if (c.connectScan) c.synScan = false;

        if (c.scriptMode === 'default') {
            c.customScripts = [];
        } else if (c.scriptMode === 'none') {
            c.customScripts = [];
        } else if (c.scriptMode === 'custom') {
            c.customScripts = [...new Set(c.customScripts.filter(Boolean))];
        }

        if (String(c.portRange || '').trim()) c.topPorts = '';
        else if (String(c.topPorts || '').trim()) c.portRange = '';

        if (!TIMING_LEVELS.includes(c.timing)) c.timing = 'T4';

        return c;
    }

    function validateTopPorts(value) {
        const v = String(value || '').trim();
        if (!v) return null;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 65535) return 'Top ports must be a whole number between 1 and 65535';
        return null;
    }

    function validatePortValue(value, label) {
        const v = String(value || '').trim();
        if (!v) return null;
        if (!PORT_RANGE_RE.test(v)) return `${label} must use ports like 22,80,443 or 1-1000`;
        const parts = v.split(',');
        for (const part of parts) {
            const p = part.trim();
            if (p.includes('-')) {
                const [a, b] = p.split('-').map(Number);
                if (a < 1 || b > 65535 || a > b) return `${label} contains an invalid range`;
            } else {
                const n = Number(p);
                if (n < 1 || n > 65535) return `${label} must be between 1 and 65535`;
            }
        }
        return null;
    }

    function validateScriptToken(token) {
        const t = String(token || '').trim();
        if (!t) return false;
        return SCRIPT_TOKEN_RE.test(t);
    }

    function validateExtraArgs(extraArgs) {
        const warnings = [];
        const tokens = String(extraArgs || '').trim().split(/\s+/).filter(Boolean);
        for (const token of tokens) {
            const flag = token.split('=')[0];
            if (!SAFE_EXTRA_FLAGS.has(flag) && !flag.startsWith('--script-args')) {
                warnings.push(`Flag "${flag}" is not in the safe list and may produce an invalid command.`);
            }
        }
        return warnings;
    }

    function validateNmapConfig(config, targetIp) {
        const c = normalizeNmapConfig(config);
        const errors = [];
        const warnings = [];

        if (!targetIp || !IP_RE.test(targetIp)) {
            errors.push('Target must be a valid IPv4 or IPv6 address.');
        }

        if (c.synScan && c.connectScan) {
            errors.push('Choose only one scan type: -sS or -sT.');
        }

        if (c.portRange && c.topPorts) {
            errors.push('Use either a port range (-p) or top ports, not both.');
        }

        const topErr = validateTopPorts(c.topPorts);
        if (topErr) errors.push(topErr);
        const rangeErr = validatePortValue(c.portRange, 'Port range');
        if (rangeErr) errors.push(rangeErr);

        if (c.scriptMode === 'custom') {
            if (!c.customScripts.length) {
                errors.push('Select at least one NSE script or wildcard.');
            }
            c.customScripts.forEach(s => {
                if (!validateScriptToken(s)) errors.push(`Invalid script name: "${s}"`);
            });
        }

        if (c.aggressive && c.scriptMode === 'custom') {
            warnings.push('-A already runs default scripts; custom scripts will be added separately.');
        }

        warnings.push(...validateExtraArgs(c.extraArgs));

        return { valid: errors.length === 0, errors, warnings, config: c };
    }

    function formatScriptArg(scripts) {
        const joined = scripts.join(',');
        return joined.includes('*') ? `--script="${joined}"` : `--script=${joined}`;
    }

    function buildNmapCommand(ip, config, binaryPath = 'nmap') {
        const { config: c } = validateNmapConfig(config, ip);
        const bin = String(binaryPath || 'nmap').trim() || 'nmap';
        const parts = [/\s/.test(bin) ? `"${bin}"` : bin];

        if (c.skipPing) parts.push('-Pn');
        if (c.aggressive) parts.push('-A');
        else {
            if (c.synScan) parts.push('-sS');
            else if (c.connectScan) parts.push('-sT');
            if (c.version) parts.push('-sV');
            if (c.scriptMode === 'default') parts.push('-sC');
            else if (c.scriptMode === 'custom' && c.customScripts.length) {
                parts.push(formatScriptArg(c.customScripts));
            }
        }

        if (c.timing) parts.push(`-${c.timing}`);

        if (c.portRange) parts.push('-p', c.portRange.replace(/\s+/g, ''));
        else if (c.topPorts) parts.push('--top-ports', String(c.topPorts).trim());

        if (c.extraArgs) {
            const extra = String(c.extraArgs).trim();
            if (extra) parts.push(extra);
        }

        parts.push(ip);

        // Add automated webhook save for DEUS notebook
        // This writes output to a temporary file, then curls it to the backend auto-save endpoint
        const targetIpClean = String(ip).replace(/[^a-zA-Z0-9.-]/g, '_');
        const tmpFile = `/tmp/nmap_${targetIpClean}_${Date.now()}.txt`;
        
        let cmd = parts.join(' ');
        
        // Append the webhook hook chain
        const workspaceId = typeof currentTarget !== 'undefined' && currentTarget ? currentTarget.id : 'unknown';
        const webhookCmd = `; curl -s -X POST -H "Content-Type: text/plain" --data-binary @${tmpFile} "http://localhost:3001/api/notebook/auto-save?ws=${workspaceId}&tool=nmap" > /dev/null &`;
        
        // Return the modified command
        return `${cmd} -oN ${tmpFile}${webhookCmd}`;
    }

    function getScriptCatalogFlat() {
        return NMAP_SCRIPT_CATALOG.flatMap(cat =>
            cat.scripts.map(s => ({ ...s, category: cat.category }))
        );
    }

    function searchScripts(query) {
        const q = String(query || '').trim().toLowerCase();
        const flat = getScriptCatalogFlat().filter(s => s.id !== 'default');
        if (!q) return flat;
        return flat.filter(s =>
            s.id.toLowerCase().includes(q) ||
            (s.label || '').toLowerCase().includes(q) ||
            (s.category || '').toLowerCase().includes(q)
        );
    }

    window.NmapConfig = {
        NMAP_PRESETS,
        NMAP_SCRIPT_CATALOG,
        loadNmapConfig,
        saveNmapConfig,
        normalizeNmapConfig,
        validateNmapConfig,
        buildNmapCommand,
        searchScripts,
        validateScriptToken,
        defaultConfig,
    };
})();
