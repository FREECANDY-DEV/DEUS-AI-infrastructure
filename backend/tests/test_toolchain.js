const { Ollama } = require('ollama');
const path = require('path');
const fs = require('fs');

process.env.PORT = 3002;

let step = 0;
Ollama.prototype.chat = async function(options) {
    console.log('[Mock AI] Received messages:', options.messages.length);
    
    if (step === 0) {
        step++;
        return {
            message: {
                role: 'assistant',
                content: 'I will create a folder.',
                tool_calls: [
                    {
                        function: {
                            name: 'create_folder',
                            arguments: { path: 'test_folder_123' }
                        },
                        id: 'call_1'
                    }
                ]
            }
        };
    } else if (step === 1) {
        step++;
        const lastMsg = options.messages[options.messages.length - 1];
        console.log('[Mock AI] Tool result received:', lastMsg.content);
        return {
            message: {
                role: 'assistant',
                content: 'I will now write a file inside the folder.',
                tool_calls: [
                    {
                        function: {
                            name: 'write_file',
                            arguments: { path: 'test_folder_123/hello.txt', content: 'Hello World' }
                        },
                        id: 'call_2'
                    }
                ]
            }
        };
    } else {
        return {
            message: {
                role: 'assistant',
                content: 'All tasks completed successfully.',
                tool_calls: []
            }
        };
    }
};

require('../server.js');

setTimeout(async () => {
    try {
        console.log('\n--- Starting E2E Test ---');
        
        const chatRes = await fetch('http://localhost:3002/api/chats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Test Chat' })
        });
        const chat = await chatRes.json();
        console.log('Created chat session:', chat.id);

        const testRoot = path.join(__dirname, '../../data/workspaces', chat.id);
        fs.mkdirSync(testRoot, { recursive: true });
        
        const wsRes = await fetch('http://localhost:3002/api/workspace', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: testRoot })
        });
        if (!wsRes.ok) throw new Error('Failed to set workspace');

        console.log('Triggering AI toolchain with autoApprove=true...');
        const res1 = await fetch('http://localhost:3002/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chatId: chat.id,
                messages: [{ role: 'user', content: 'Create a folder and a file.' }],
                model: 'llama3',
                role: 'Coder',
                enableTools: true,
                permissions: 'system',
                autoApprove: true
            })
        });
        const result1 = await res1.json();
        
        const folderExists = fs.existsSync(path.join(testRoot, 'test_folder_123'));
        const fileExists = fs.existsSync(path.join(testRoot, 'test_folder_123/hello.txt'));
        let content = '';
        if (fileExists) {
            content = fs.readFileSync(path.join(testRoot, 'test_folder_123/hello.txt'), 'utf8');
        }

        console.log('\n--- Verification ---');
        console.log('Folder test_folder_123 exists:', folderExists);
        console.log('File hello.txt exists:', fileExists);
        console.log('File content matches:', content === 'Hello World');

        if (folderExists && fileExists && content === 'Hello World') {
            console.log('\n✅ TEST PASSED: Multi-step AI toolchain completed successfully.');
            process.exit(0);
        } else {
            console.error('\n❌ TEST FAILED: File system verification failed.');
            process.exit(1);
        }

    } catch (e) {
        console.error('\n❌ TEST ERROR:', e);
        process.exit(1);
    }
}, 1500);
