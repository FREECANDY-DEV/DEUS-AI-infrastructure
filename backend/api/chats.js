const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

const dataDir = path.join(__dirname, '../data');
const projectsDir = path.join(dataDir, 'projects');
const examplesDir = path.join(dataDir, 'examples');
const foldersFile = path.join(dataDir, 'folders.json');

const getFoldersData = async () => {
    try {
        const data = await fs.readFile(foldersFile, 'utf8');
        return JSON.parse(data);
    } catch(e) {
        return [{ id: 'default', name: 'General' }];
    }
};

const saveFoldersData = async (folders) => {
    await fs.writeFile(foldersFile, JSON.stringify(folders, null, 2));
};

const rootProjectsDir = path.join(__dirname, '../../data/projects');

const getChatsData = async () => {
    const folders = await getFoldersData();
    const allChats = [];

    const scanDir = async (dir) => {
        try {
            const dirents = await fs.readdir(dir, { withFileTypes: true });
            for (let d of dirents) {
                if (d.isDirectory()) {
                    const chatPath = path.join(dir, d.name, 'chat.json');
                    try {
                        const chatData = JSON.parse(await fs.readFile(chatPath, 'utf8'));
                        if (chatData && chatData.id) {
                            allChats.push({ ...chatData, _dirPath: path.join(dir, d.name) });
                        }
                    } catch(e) {}
                }
            }
        } catch(e) {}
    };

    await scanDir(projectsDir);
    await scanDir(rootProjectsDir);

    // Group chats by normalized title to deduplicate duplicate empty/identical chats
    const chatsByTitle = new Map();
    const uniqueChatsMap = new Map();

    for (const chat of allChats) {
        if (uniqueChatsMap.has(chat.id)) continue;
        uniqueChatsMap.set(chat.id, chat);

        const normTitle = (chat.title || 'Untitled').trim().toLowerCase();
        if (!chatsByTitle.has(normTitle)) {
            chatsByTitle.set(normTitle, []);
        }
        chatsByTitle.get(normTitle).push(chat);
    }

    const chats = [];
    // For each title group, keep the chat with most messages (or newest), and delete empty duplicate folders from disk
    for (const [normTitle, group] of chatsByTitle.entries()) {
        if (group.length === 1) {
            chats.push(group[0]);
            continue;
        }

        group.sort((a, b) => {
            const aCount = (a.messages || []).length;
            const bCount = (b.messages || []).length;
            if (bCount !== aCount) return bCount - aCount;
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

        const winner = group[0];
        chats.push(winner);

        // Delete empty duplicate chat folders from disk asynchronously
        for (let i = 1; i < group.length; i++) {
            const dup = group[i];
            const dupCount = (dup.messages || []).length;
            if (dupCount === 0 && dup._dirPath && dup._dirPath !== winner._dirPath) {
                fs.rm(dup._dirPath, { recursive: true, force: true }).catch(() => {});
            }
        }
    }

    // Clean internal metadata property before output
    chats.forEach(c => delete c._dirPath);

    chats.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    return { folders, chats };
};

const saveChat = async (chat) => {
    const chatDir = path.join(projectsDir, chat.id);
    await fs.mkdir(chatDir, { recursive: true });
    await fs.mkdir(path.join(chatDir, 'code'), { recursive: true });
    await fs.writeFile(path.join(chatDir, 'chat.json'), JSON.stringify(chat, null, 2));
};

const seedExampleChats = async () => {
    try {
        const dirents = await fs.readdir(examplesDir, { withFileTypes: true });
        for (const dirent of dirents) {
            if (!dirent.isDirectory()) continue;
            const chatPath = path.join(examplesDir, dirent.name, 'chat.json');
            try {
                const chat = JSON.parse(await fs.readFile(chatPath, 'utf8'));
                if (!chat?.id) continue;
                const targetPath = path.join(projectsDir, chat.id, 'chat.json');
                try {
                    await fs.access(targetPath);
                } catch {
                    await saveChat(chat);
                }
            } catch (e) { /* skip invalid example */ }
        }
    } catch (e) { /* no examples directory yet */ }
};

const init = async () => {
    try { await fs.mkdir(projectsDir, { recursive: true }); } catch(e){}
    await seedExampleChats();
};
init();

router.get('/', async (req, res) => {
    const data = await getChatsData();
    for (let chat of data.chats) {
        let count = 0;
        const codeRoot = path.join(projectsDir, chat.id, 'code');
        try {
            const countFiles = async (dir) => {
                const dirents = await fs.readdir(dir, { withFileTypes: true });
                for (let d of dirents) {
                    if (d.name.startsWith('.')) continue; // ignore hidden
                    if (d.name === 'node_modules') continue; // ignore node_modules
                    if (d.isDirectory()) {
                        await countFiles(path.join(dir, d.name));
                    } else {
                        count++;
                    }
                }
            };
            await fs.access(codeRoot);
            await countFiles(codeRoot);
        } catch(e) {}
        chat.fileCount = count;
    }
    res.json(data);
});

router.get('/:id/commands', async (req, res) => {
    const { id } = req.params;
    const safeId = path.basename(id);
    const chatPath = path.join(projectsDir, safeId, 'chat.json');
    try {
        const chat = JSON.parse(await fs.readFile(chatPath, 'utf8'));
        const commands = [];
        for (const msg of chat.messages || []) {
            if (msg.role === 'assistant' && msg.tool_calls) {
                for (const tool of msg.tool_calls) {
                    if (tool.function && tool.function.name === 'run_command') {
                        let args = {};
                        try { args = JSON.parse(tool.function.arguments); } catch(e){}
                        if (args.CommandLine || args.command) {
                            commands.push({
                                command: args.CommandLine || args.command,
                                time: msg.timestamp || msg.createdAt || chat.createdAt || null
                            });
                        }
                    }
                }
            }
        }
        res.json({ commands });
    } catch(e) {
        res.json({ commands: [] });
    }
});


router.post('/', async (req, res) => {
    const { title, folderId, parentChatId } = req.body;
    const reqTitle = (title || 'New Chat').trim();
    
    // Check existing chats to prevent duplicate creation if an empty chat with the same title exists
    try {
        const { chats: existingChats } = await getChatsData();
        const existingEmpty = existingChats.find(c => 
            (c.title || '').trim().toLowerCase() === reqTitle.toLowerCase() && 
            (!c.messages || c.messages.length === 0)
        );
        if (existingEmpty) {
            return res.json(existingEmpty);
        }
    } catch(e) {}

    const timestampId = new Date().toISOString().replace(/[:.]/g, '-');
    const newChat = {
        id: timestampId,
        title: reqTitle,
        folderId: folderId || 'default',
        parentChatId: parentChatId || null,
        createdAt: new Date().toISOString(),
        updatedAt: Date.now(),
        messages: []
    };
    await saveChat(newChat);
    res.json(newChat);
});

router.put('/:id', async (req, res) => {
    const { id } = req.params;
    const { messages, title, folderId, parentChatId } = req.body;
    
    let chat = null;
    const chatPath = path.join(projectsDir, id, 'chat.json');
    try {
        chat = JSON.parse(await fs.readFile(chatPath, 'utf8'));
    } catch(e) {}
    
    if (chat) {
        if (messages) chat.messages = messages;
        if (title) chat.title = title;
        if (folderId !== undefined) chat.folderId = folderId;
        if (parentChatId !== undefined) chat.parentChatId = parentChatId;
        chat.updatedAt = Date.now();
        await saveChat(chat);
        res.json(chat);
    } else {
        const newChat = { id, messages: messages || [], title: title || 'New Chat', folderId: folderId || 'default', parentChatId: parentChatId || null, createdAt: new Date().toISOString(), updatedAt: Date.now() };
        await saveChat(newChat);
        res.json(newChat);
    }
});

router.delete('/:id', async (req, res) => {
    const { id } = req.params;
    const safeId = path.basename(id);
    const chatRoot = path.join(projectsDir, safeId);
    const rootDataProjectsDir = path.join(__dirname, '../../data/projects', safeId);
    
    try {
        await fs.rm(chatRoot, { recursive: true, force: true });
    } catch(e) {}
    
    try {
        await fs.rm(rootDataProjectsDir, { recursive: true, force: true });
    } catch(e) {}
    
    res.json({ success: true });
});

router.post('/folders', async (req, res) => {
    const { name } = req.body;
    const folders = await getFoldersData();
    const newFolder = { id: 'folder_' + Date.now(), name };
    folders.push(newFolder);
    await saveFoldersData(folders);
    res.json(newFolder);
});

router.put('/folders/:id', async (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    const folders = await getFoldersData();
    const folder = folders.find(f => f.id === id);
    if (folder) {
        folder.name = name;
        await saveFoldersData(folders);
        res.json(folder);
    } else {
        res.status(404).json({ error: 'Folder not found' });
    }
});

router.delete('/folders/:id', async (req, res) => {
    const { id } = req.params;
    if (id === 'default') return res.status(400).json({ error: 'Cannot delete default folder' });
    
    let folders = await getFoldersData();
    folders = folders.filter(f => f.id !== id);
    await saveFoldersData(folders);
    
    // Move chats in this folder to default
    const data = await getChatsData();
    for (let chat of data.chats) {
        if (chat.folderId === id) {
            chat.folderId = 'default';
            await saveChat(chat);
        }
    }
    
    res.json({ success: true });
});

module.exports = router;
