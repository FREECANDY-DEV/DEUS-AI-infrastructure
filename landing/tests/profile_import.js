const fs = require('fs');

const PROFILE_WORKING_SET_MAX = 12000;
let dossiers = [];
let profileWorkingSet = new Map();
let importState = { recordsCreated: 0, recordsMerged: 0, recordsFound: 0 };
let profileStoreMode = false;
let archiveProfileCount = 0;
let profileStorePending = [];

const cacheProfileWorking = (doc) => {
    if (!doc?.id) return;
    profileWorkingSet.set(doc.id, doc);
    if (profileWorkingSet.size > PROFILE_WORKING_SET_MAX) {
        const first = profileWorkingSet.keys().next().value;
        profileWorkingSet.delete(first);
    }
};

const processImportRecords = (records, matchIndex) => {
    records.forEach(record => {
        if (!record || !record.name) return;
        importState.recordsFound++;
        
        // Simulating findMatchingDossier logic -> assumed not found for this test
        const created = { id: 'dossier_' + Date.now(), name: record.name, tags: ['Imported'] };
        
        if (profileStoreMode) {
            cacheProfileWorking(created);
            profileStorePending.push(created);
            archiveProfileCount++;
        } else {
            dossiers.push(created);
        }
        importState.recordsCreated++;
    });
};

const processDelimitedTextLines = (lines) => {
    const records = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line || !line.trim()) continue;
        const vals = line.split('-');
        if (vals.length >= 3) {
            records.push({ name: vals[2].trim(), contact: vals[0].trim() });
        }
    }
    processImportRecords(records, {});
};

const processTextBatchHeuristic = (text) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length) {
        processDelimitedTextLines(lines);
    }
};

const runProfile = () => {
    const fd = fs.openSync('C:\\Users\\emilt\\Downloads\\FBDBIL.txt', 'r');
    const CHUNK_SIZE = 512 * 1024;
    let buffer = Buffer.alloc(CHUNK_SIZE);
    let bytesRead = 0;
    let leftover = '';
    
    let iterations = 0;

    while ((bytesRead = fs.readSync(fd, buffer, 0, CHUNK_SIZE, null)) > 0) {
        let chunk = leftover + buffer.toString('utf8', 0, bytesRead);
        let lastNewline = chunk.lastIndexOf('\n');
        
        if (lastNewline !== -1) {
            leftover = chunk.slice(lastNewline + 1);
            chunk = chunk.slice(0, lastNewline);
        } else {
            leftover = '';
        }
        
        processTextBatchHeuristic(chunk);
        
        iterations++;
        if (iterations % 100 === 0) {
            const used = process.memoryUsage().heapUsed / 1024 / 1024;
            console.log(`Processed ${importState.recordsCreated} records, Heap: ${Math.round(used)} MB`);
        }
    }
    if (leftover) {
        processTextBatchHeuristic(leftover);
    }
    
    fs.closeSync(fd);
    console.log(`Final records: ${importState.recordsCreated}, Heap: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)} MB`);
    console.log(`dossiers length: ${dossiers.length}`);
    console.log(`profileWorkingSet size: ${profileWorkingSet.size}`);
    console.log(`profileStorePending length: ${profileStorePending.length}`);
};

runProfile();
