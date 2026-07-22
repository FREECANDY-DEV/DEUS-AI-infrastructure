import React, { useState, useEffect } from 'react';
import { X, Save, Plus, Trash2, Edit3, Check, Cpu, HardDrive, Monitor, Server, Zap, Key, Cloud, Settings, Users } from 'lucide-react';
import { safeStorage } from '../utils/storage';

const defaultRoles = [
    { name: 'Planner', prompt: 'You are an expert Software Architect Planner. Analyze the user request, explore the files if needed, and output a detailed step-by-step plan. Do not write the final files, just plan.' },
    { name: 'Coder', prompt: 'You are an expert AI Coder. Your job is to implement code. You have tools to read and write files directly. Write the files as requested. Always double check file paths.' },
    { name: 'Reviewer', prompt: 'You are a senior Code Reviewer. Review the code, find bugs, and suggest improvements.' }
];

const providerInfo = {
    ollama: { label: 'Ollama (Local)', icon: '🖥️', desc: 'Run models locally on your machine via Ollama', models: [] },
    cursor: { label: 'Cursor', icon: '⚡', desc: 'Cursor models via your User API Key (composer, etc.)', models: ['composer-2.5', 'composer-2', 'claude-4.5-sonnet-thinking', 'gpt-5.2'] },
    openai: { label: 'OpenAI', icon: '🤖', desc: 'GPT-4o, GPT-4 Turbo, o1, and more', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo', 'o1-preview', 'o1-mini'] },
    anthropic: { label: 'Claude (Anthropic)', icon: '🧠', desc: 'Claude 3.5 Sonnet, Opus, Haiku', models: ['claude-3-5-sonnet-20241022', 'claude-3-5-sonnet-20240620', 'claude-3-opus-20240229', 'claude-3-haiku-20240307'] },
    gemini: { label: 'Google Gemini', icon: '✨', desc: 'Gemini 1.5 Pro, Flash, and more', models: ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-1.5-flash-8b', 'gemini-2.0-flash'] },
    deepseek: { label: 'DeepSeek', icon: '🔍', desc: 'DeepSeek Coder, DeepSeek Chat', models: ['deepseek-coder', 'deepseek-chat', 'deepseek-reasoner'] },
    groq: { label: 'Groq', icon: '🚀', desc: 'Fast inference via Groq', models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] },
    zai: { label: 'Z.AI (GLM)', icon: '🇿', desc: 'Zhipu GLM chat & vision models — GLM-4.5-Flash (default, free) → GLM-5.x, 4.7, 4.6, Air, X, Vision', models: ['glm-4.5-flash', 'glm-4.7-flash', 'glm-5.2', 'glm-5.1', 'glm-5', 'glm-5-turbo', 'glm-4.7', 'glm-4.7-flashx', 'glm-4.6', 'glm-4.5', 'glm-4.5-x', 'glm-4.5-air', 'glm-4.5-airx', 'glm-4-32b-0414-128k', 'glm-5v-turbo', 'glm-4.6v', 'glm-4.6v-flashx', 'glm-4.5v', 'glm-4.6v-flash'] }
};

const SettingsModal = ({ onClose, onSave, initialSection }) => {
    const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
    const [defaultModel, setDefaultModel] = useState('llama3');
    const [provider, setProvider] = useState('ollama');
    const [apiKeys, setApiKeys] = useState({ openai: '', anthropic: '', gemini: '', deepseek: '', cursor: '', groq: '', zai: '' });
    const [roles, setRoles] = useState(defaultRoles);
    const [newRoleName, setNewRoleName] = useState('');
    const [newRolePrompt, setNewRolePrompt] = useState('');
    const [editingIdx, setEditingIdx] = useState(null);
    const [editName, setEditName] = useState('');
    const [editPrompt, setEditPrompt] = useState('');
    const [availableModels, setAvailableModels] = useState([]);
    const [hardware, setHardware] = useState(null);
    const [activeTab, setActiveTab] = useState(initialSection === 'provider' ? 'provider' : 'provider');
    const [customModelInput, setCustomModelInput] = useState('');
    
    useEffect(() => {
        fetch('http://localhost:3001/api/config')
            .then(res => res.json())
            .then(data => {
                setOllamaUrl(data.ollamaUrl || 'http://localhost:11434');
                setDefaultModel(safeStorage.getItem('deus_ai_model') || data.defaultModel || 'llama3');
                if (safeStorage.getItem('deus_ai_provider')) setProvider(safeStorage.getItem('deus_ai_provider'));
                else if (data.provider) setProvider(data.provider);
                
                const localApiKeys = { openai: '', anthropic: '', gemini: '', deepseek: '', cursor: '', groq: '', zai: '', ...data.apiKeys };
                if (safeStorage.getItem('deus_api_key_openai')) localApiKeys.openai = safeStorage.getItem('deus_api_key_openai');
                if (safeStorage.getItem('deus_api_key_anthropic')) localApiKeys.anthropic = safeStorage.getItem('deus_api_key_anthropic');
                if (safeStorage.getItem('deus_api_key_gemini')) localApiKeys.gemini = safeStorage.getItem('deus_api_key_gemini');
                if (safeStorage.getItem('deus_api_key_deepseek')) localApiKeys.deepseek = safeStorage.getItem('deus_api_key_deepseek');
                if (safeStorage.getItem('deus_api_key_cursor')) localApiKeys.cursor = safeStorage.getItem('deus_api_key_cursor');
                if (safeStorage.getItem('deus_api_key_groq')) localApiKeys.groq = safeStorage.getItem('deus_api_key_groq');
                if (safeStorage.getItem('deus_api_key_zai')) localApiKeys.zai = safeStorage.getItem('deus_api_key_zai');
                setApiKeys(localApiKeys);

                if (data.roles && Array.isArray(data.roles) && data.roles.length > 0) {
                    setRoles(data.roles);
                }
            })
            .catch(console.error);
            
        fetch('http://localhost:3001/api/ollama/models')
            .then(res => res.json())
            .then(data => {
                if (Array.isArray(data)) setAvailableModels(data);
                else if (data.models) setAvailableModels(data.models);
            })
            .catch(console.error);
            
        fetch('http://localhost:3001/api/system/hardware')
            .then(res => res.json())
            .then(data => {
                if (!data.error) setHardware(data);
            })
            .catch(console.error);
    }, []);

    const handleSave = async () => {
        try {
            await fetch('http://localhost:3001/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ollamaUrl, defaultModel, provider, apiKeys, roles })
            });
            
            safeStorage.setItem('deus_ai_provider', provider);
            safeStorage.setItem('deus_ai_model', defaultModel);
            if (apiKeys.openai) safeStorage.setItem('deus_api_key_openai', apiKeys.openai);
            if (apiKeys.anthropic) safeStorage.setItem('deus_api_key_anthropic', apiKeys.anthropic);
            if (apiKeys.gemini) safeStorage.setItem('deus_api_key_gemini', apiKeys.gemini);
            if (apiKeys.deepseek) safeStorage.setItem('deus_api_key_deepseek', apiKeys.deepseek);
            if (apiKeys.cursor) safeStorage.setItem('deus_api_key_cursor', apiKeys.cursor);
            if (apiKeys.groq) safeStorage.setItem('deus_api_key_groq', apiKeys.groq);
            if (apiKeys.zai) safeStorage.setItem('deus_api_key_zai', apiKeys.zai);

            if (onSave) onSave({ ollamaUrl, defaultModel, provider, apiKeys, roles });
            onClose();
        } catch(e) { console.error(e); }
    };

    const addRole = () => {
        if (!newRoleName.trim()) return;
        setRoles([...roles, { name: newRoleName.trim(), prompt: newRolePrompt.trim() || 'You are a helpful AI assistant.' }]);
        setNewRoleName('');
        setNewRolePrompt('');
    };

    const deleteRole = (idx) => {
        setRoles(roles.filter((_, i) => i !== idx));
    };

    const startEdit = (idx) => {
        setEditingIdx(idx);
        setEditName(roles[idx].name);
        setEditPrompt(roles[idx].prompt);
    };

    const saveEdit = () => {
        const updated = [...roles];
        updated[editingIdx] = { name: editName, prompt: editPrompt };
        setRoles(updated);
        setEditingIdx(null);
    };

    const labelStyle = { fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.5px' };
    const inputStyle = { padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: '13px', width: '100%', outline: 'none', transition: 'border-color 0.2s' };

    const tabs = [
        { id: 'provider', icon: Cloud, label: 'Provider & Models' },
        { id: 'roles', icon: Users, label: 'Agent Roles' },
        { id: 'hardware', icon: Cpu, label: 'Hardware' }
    ];

    const getProviderModels = () => {
        if (provider === 'ollama') return availableModels.map(m => m.name || m);
        return providerInfo[provider]?.models || [];
    };

    const renderProviderTab = () => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Provider Selection Cards */}
            <div>
                <div style={{ ...labelStyle, marginBottom: '10px', fontSize: '12px', color: 'var(--text-secondary)' }}>Select AI Provider</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {Object.entries(providerInfo).map(([key, info]) => (
                        <button
                            key={key}
                            onClick={() => setProvider(key)}
                            style={{
                                display: 'flex', flexDirection: 'column', gap: '6px',
                                padding: '14px', borderRadius: 'var(--radius-md)',
                                background: provider === key ? 'var(--accent-glow)' : 'var(--bg-primary)',
                                border: `1px solid ${provider === key ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                                color: 'var(--text-primary)', cursor: 'pointer',
                                transition: 'all 0.2s ease', textAlign: 'left',
                                boxShadow: provider === key ? '0 0 20px rgba(16, 185, 129, 0.15)' : 'none'
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '18px' }}>{info.icon}</span>
                                <span style={{ fontSize: '13px', fontWeight: 600 }}>{info.label}</span>
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.4' }}>{info.desc}</span>
                            {provider === key && (
                                <div style={{ position: 'absolute', top: '8px', right: '8px' }}>
                                    <Check size={14} color="var(--accent-primary)" />
                                </div>
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {/* API Key / Endpoint Configuration */}
            <div style={{ background: 'var(--bg-primary)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                    <Key size={16} color="var(--accent-primary)" />
                    <div style={{ ...labelStyle, fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {provider === 'ollama' ? 'Connection Settings' : 'API Authentication'}
                    </div>
                </div>

                {provider === 'ollama' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={labelStyle}>Ollama Endpoint URL</label>
                        <input 
                            value={ollamaUrl} 
                            onChange={(e) => setOllamaUrl(e.target.value)} 
                            placeholder="http://localhost:11434" 
                            style={inputStyle}
                            onFocus={e => e.target.style.borderColor = 'var(--accent-primary)'}
                            onBlur={e => e.target.style.borderColor = 'var(--border-color)'}
                        />
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                            Make sure Ollama is running locally. Install from <span style={{ color: 'var(--accent-primary)' }}>ollama.ai</span>
                        </span>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={labelStyle}>{providerInfo[provider]?.label} API Key</label>
                        <input 
                            type="password" 
                            value={apiKeys[provider] || ''} 
                            onChange={(e) => setApiKeys({...apiKeys, [provider]: e.target.value})} 
                            placeholder={`Enter your ${providerInfo[provider]?.label} API key...`} 
                            style={inputStyle}
                            onFocus={e => e.target.style.borderColor = 'var(--accent-primary)'}
                            onBlur={e => e.target.style.borderColor = 'var(--border-color)'}
                        />
                        <div style={{ 
                            display: 'flex', alignItems: 'center', gap: '6px', 
                            padding: '8px 10px', background: apiKeys[provider] ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)', 
                            borderRadius: '6px', marginTop: '4px',
                            border: `1px solid ${apiKeys[provider] ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`
                        }}>
                            <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: apiKeys[provider] ? 'var(--success)' : 'var(--danger)' }} />
                            <span style={{ fontSize: '11px', color: apiKeys[provider] ? 'var(--success)' : 'var(--danger)' }}>
                                {apiKeys[provider] ? 'API key configured' : 'API key required to use this provider'}
                            </span>
                        </div>
                    </div>
                )}
            </div>

            {/* Model Selection */}
            <div style={{ background: 'var(--bg-primary)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                    <Cpu size={16} color="var(--accent-primary)" />
                    <div style={{ ...labelStyle, fontSize: '12px', color: 'var(--text-secondary)' }}>Select Model</div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {getProviderModels().map(modelName => (
                        <button
                            key={modelName}
                            onClick={() => setDefaultModel(modelName)}
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '10px 12px', borderRadius: 'var(--radius-sm)',
                                background: defaultModel === modelName ? 'var(--accent-glow)' : 'var(--bg-secondary)',
                                border: `1px solid ${defaultModel === modelName ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                                color: defaultModel === modelName ? 'var(--accent-primary)' : 'var(--text-primary)',
                                cursor: 'pointer', transition: 'all 0.15s ease', textAlign: 'left',
                                fontSize: '13px', fontWeight: defaultModel === modelName ? 600 : 400
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Cpu size={14} style={{ opacity: 0.6 }} />
                                {modelName}
                            </div>
                            {defaultModel === modelName && <Check size={14} color="var(--accent-primary)" />}
                        </button>
                    ))}
                    {getProviderModels().length === 0 && (
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '12px', textAlign: 'center', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                            {provider === 'ollama' 
                                ? 'No models installed. Use the Models tab in the sidebar to install models.'
                                : 'No models available for this provider.'}
                        </div>
                    )}
                </div>

                {/* Custom model input */}
                <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-color)' }}>
                    <label style={{ ...labelStyle, marginBottom: '6px', display: 'block' }}>Custom Model Name</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                            value={customModelInput}
                            onChange={e => setCustomModelInput(e.target.value)}
                            placeholder={`e.g. ${provider === 'openai' ? 'gpt-4o' : provider === 'anthropic' ? 'claude-3-5-sonnet-20241022' : provider === 'deepseek' ? 'deepseek-coder' : provider === 'gemini' ? 'gemini-2.0-flash' : 'llama3'}`}
                            style={{ ...inputStyle, flex: 1 }}
                            onKeyDown={e => {
                                if (e.key === 'Enter' && customModelInput.trim()) {
                                    setDefaultModel(customModelInput.trim());
                                    setCustomModelInput('');
                                }
                            }}
                            onFocus={e => e.target.style.borderColor = 'var(--accent-primary)'}
                            onBlur={e => e.target.style.borderColor = 'var(--border-color)'}
                        />
                        <button
                            onClick={() => { if (customModelInput.trim()) { setDefaultModel(customModelInput.trim()); setCustomModelInput(''); } }}
                            disabled={!customModelInput.trim()}
                            style={{
                                padding: '0 16px', borderRadius: 'var(--radius-sm)',
                                background: customModelInput.trim() ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                                color: customModelInput.trim() ? 'black' : 'var(--text-muted)',
                                fontWeight: 600, fontSize: '12px', whiteSpace: 'nowrap',
                                transition: 'all 0.2s', cursor: customModelInput.trim() ? 'pointer' : 'default'
                            }}
                        >
                            Set Model
                        </button>
                    </div>
                </div>

                {/* Current model indicator */}
                <div style={{ marginTop: '12px', padding: '10px 12px', background: 'rgba(16, 185, 129, 0.06)', border: '1px solid rgba(16, 185, 129, 0.15)', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Zap size={14} color="var(--accent-primary)" />
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        Active model: <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{defaultModel}</span>
                    </span>
                </div>
            </div>
        </div>
    );

    const renderRolesTab = () => (
        <div style={{ background: 'var(--bg-primary)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ ...labelStyle, fontSize: '12px', color: 'var(--text-secondary)' }}>Agent Roles</div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{roles.length} Active Roles</span>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {roles.map((r, idx) => (
                    <div key={idx} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', padding: '12px', transition: 'all 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
                        {editingIdx === idx ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                <input value={editName} onChange={e => setEditName(e.target.value)} style={inputStyle} placeholder="Role name" />
                                <textarea value={editPrompt} onChange={e => setEditPrompt(e.target.value)} style={{ ...inputStyle, height: '80px', resize: 'vertical', fontFamily: 'monospace', fontSize: '12px' }} placeholder="System prompt..." />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                    <button onClick={() => setEditingIdx(null)} style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '6px 12px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>Cancel</button>
                                    <button onClick={saveEdit} style={{ fontSize: '12px', color: 'black', background: 'var(--accent-primary)', padding: '6px 12px', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}><Check size={14} /> Save</button>
                                </div>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1, minWidth: 0, paddingRight: '12px' }}>
                                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent-primary)' }} />
                                        {r.name}
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5', fontFamily: 'monospace', padding: '8px', background: 'rgba(0,0,0,0.15)', borderRadius: '4px' }}>{r.prompt}</div>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 }}>
                                    <button onClick={() => startEdit(idx)} style={{ padding: '6px', color: 'var(--text-secondary)', background: 'var(--bg-tertiary)', borderRadius: '4px' }} title="Edit"><Edit3 size={14} /></button>
                                    <button onClick={() => deleteRole(idx)} style={{ padding: '6px', color: 'var(--danger)', background: 'var(--bg-tertiary)', borderRadius: '4px' }} title="Delete"><Trash2 size={14} /></button>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {/* Add new role */}
            <div style={{ marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Create New Role</div>
                <input value={newRoleName} onChange={e => setNewRoleName(e.target.value)} placeholder="Role name (e.g. Debugger)" style={inputStyle} />
                <textarea value={newRolePrompt} onChange={e => setNewRolePrompt(e.target.value)} placeholder="System prompt instructions..." style={{ ...inputStyle, height: '60px', resize: 'vertical' }} />
                <button onClick={addRole} disabled={!newRoleName.trim()} style={{ alignSelf: 'flex-start', padding: '8px 16px', background: newRoleName.trim() ? 'var(--text-primary)' : 'var(--bg-tertiary)', color: newRoleName.trim() ? 'black' : 'var(--text-muted)', borderRadius: 'var(--radius-sm)', fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', transition: 'all 0.2s' }}>
                    <Plus size={14} /> Add Role
                </button>
            </div>
        </div>
    );

    const renderHardwareTab = () => (
        <div>
            {hardware ? (
                <div style={{ background: 'var(--bg-primary)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                        <Cpu size={16} color="var(--accent-primary)" />
                        <div style={{ ...labelStyle, fontSize: '12px', color: 'var(--text-secondary)' }}>Detected Hardware Profile</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ background: 'var(--bg-primary)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)', flexShrink: 0 }}>
                                <Monitor size={16} color="var(--text-secondary)" />
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>Operating System</div>
                                <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={hardware.os}>{hardware.os}</div>
                            </div>
                        </div>
                        
                        <div style={{ background: 'var(--bg-primary)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)', flexShrink: 0 }}>
                                <Cpu size={16} color="var(--text-secondary)" />
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>Processor</div>
                                <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={`${hardware.cpu} (${hardware.cores} Cores)`}>{hardware.cpu} <span style={{ color: 'var(--text-muted)' }}>({hardware.cores} Cores)</span></div>
                            </div>
                        </div>

                        <div style={{ background: 'var(--bg-primary)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)', flexShrink: 0 }}>
                                <Server size={16} color="var(--text-secondary)" />
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>System Memory</div>
                                <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={hardware.memory}>{hardware.memory}</div>
                            </div>
                        </div>

                        {hardware.gpus && hardware.gpus.length > 0 && (
                            <div style={{ background: 'var(--bg-primary)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)', flexShrink: 0 }}>
                                    <Zap size={16} color="var(--text-secondary)" />
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>Graphics Processor</div>
                                    <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={hardware.gpus.join(', ')}>{hardware.gpus.join(', ')}</div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                    Loading hardware information...
                </div>
            )}
        </div>
    );

    return (
        <div 
            style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'fadeIn 0.2s ease' }}
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <style>{`
                @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
            `}</style>
            <div style={{ background: 'var(--bg-secondary)', width: '600px', maxHeight: '85vh', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', overflow: 'hidden', display: 'flex', flexDirection: 'column', animation: 'slideUp 0.3s ease', boxShadow: '0 25px 60px rgba(0,0,0,0.5)' }}>
                {/* Header */}
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-tertiary)', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Settings size={18} color="var(--accent-primary)" />
                        <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>AI Configuration</h3>
                    </div>
                    <button onClick={onClose} style={{ color: 'var(--text-muted)', padding: '4px', borderRadius: '4px', transition: 'all 0.15s' }}><X size={18} /></button>
                </div>

                {/* Tab Navigation */}
                <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-tertiary)', flexShrink: 0 }}>
                    {tabs.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            style={{
                                flex: 1, padding: '12px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                borderBottom: activeTab === tab.id ? '2px solid var(--accent-primary)' : '2px solid transparent',
                                color: activeTab === tab.id ? 'var(--accent-primary)' : 'var(--text-muted)',
                                fontSize: '12px', fontWeight: 500, transition: 'all 0.2s ease',
                                background: 'transparent', cursor: 'pointer'
                            }}
                        >
                            <tab.icon size={14} />
                            {tab.label}
                        </button>
                    ))}
                </div>
                
                {/* Scrollable body */}
                <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
                    {activeTab === 'provider' && renderProviderTab()}
                    {activeTab === 'roles' && renderRolesTab()}
                    {activeTab === 'hardware' && renderHardwareTab()}
                </div>
                
                {/* Footer */}
                <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '12px', background: 'var(--bg-tertiary)', flexShrink: 0 }}>
                    <button onClick={onClose} style={{ padding: '8px 16px', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 500, borderRadius: 'var(--radius-sm)', transition: 'all 0.15s' }}>Cancel</button>
                    <button onClick={handleSave} style={{ padding: '8px 20px', background: 'var(--accent-primary)', color: 'black', borderRadius: 'var(--radius-sm)', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', transition: 'all 0.15s', boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)' }}>
                        <Save size={14} /> Save Settings
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;
