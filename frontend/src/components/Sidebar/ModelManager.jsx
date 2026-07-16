import React, { useState, useEffect } from 'react';
import { Download, Trash2, Cpu, Info } from 'lucide-react';

const richModels = [
  { id: 'llama3', name: 'Llama 3 (8B)', size: '4.7GB', desc: 'Meta\'s fast and capable general model.' },
  { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder', size: '4.3GB', desc: 'State-of-the-art coding model by Alibaba.' },
  { id: 'deepseek-coder', name: 'DeepSeek Coder', size: '3.8GB', desc: 'Excellent at generating and fixing code.' },
  { id: 'phi3', name: 'Phi-3 Mini', size: '2.4GB', desc: 'Microsoft\'s lightweight, highly capable model.' },
  { id: 'mistral', name: 'Mistral 7B', size: '4.1GB', desc: 'Solid all-rounder with fast inference.' }
];

const ModelManager = () => {
  const [models, setModels] = useState([]);
  const [pulling, setPulling] = useState(false);
  const [customModel, setCustomModel] = useState('');

    const fetchModels = async () => {
      try {
        const res = await fetch('http://localhost:3001/api/ollama/models');
        const data = await res.json();
        if (Array.isArray(data)) {
            setModels(data);
        } else {
            setModels([]);
        }
      } catch(e) { console.error(e); }
    };

  useEffect(() => { fetchModels(); }, []);

  const pullModel = async (modelName) => {
    setPulling(true);
    try {
      await fetch('http://localhost:3001/api/ollama/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelName })
      });
      await fetchModels();
    } catch (e) { console.error(e); }
    setPulling(false);
  };

  const deleteModel = async (modelName) => {
    if (!window.confirm(`Delete model ${modelName}?`)) return;
    try {
      await fetch('http://localhost:3001/api/ollama/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelName })
      });
      await fetchModels();
    } catch(e) { console.error(e); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <h3 style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px', letterSpacing: '0.5px' }}>Installed Models</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {models.map(m => (
            <div key={m.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', padding: '10px 12px', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                 <span style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}><Cpu size={14} color="var(--accent-primary)" /> {m.name}</span>
                 <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '10px', background: 'var(--bg-primary)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                        {m.size ? (m.size / 1024 / 1024 / 1024).toFixed(1) + ' GB' : 'Unknown'}
                    </span>
                    {m.details && m.details.parameter_size && (
                        <span style={{ fontSize: '10px', background: 'var(--bg-primary)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                            {m.details.parameter_size}
                        </span>
                    )}
                    {m.details && m.details.quantization_level && (
                        <span style={{ fontSize: '10px', background: 'var(--bg-primary)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                            {m.details.quantization_level}
                        </span>
                    )}
                    {m.details && m.details.family && (
                        <span style={{ fontSize: '10px', background: 'var(--bg-primary)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                            {m.details.family}
                        </span>
                    )}
                 </div>
              </div>
              <button onClick={() => deleteModel(m.name)} style={{ color: 'var(--danger)', padding: '6px', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '4px', border: 'none', cursor: 'pointer' }}><Trash2 size={14} /></button>
            </div>
          ))}
          {models.length === 0 && <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No models installed.</div>}
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px', letterSpacing: '0.5px' }}>Recommended</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {richModels.map(rm => {
            const isInstalled = models.some(m => m.name.startsWith(rm.id));
            return (
              <div key={rm.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px', border: '1px solid var(--border-color)', padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-tertiary)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600 }}>{rm.name}</span>
                        <span style={{ fontSize: '10px', background: 'var(--bg-secondary)', padding: '2px 6px', borderRadius: '10px', color: 'var(--text-secondary)' }}>{rm.size}</span>
                    </div>
                    {!isInstalled ? (
                       <button onClick={() => pullModel(rm.id)} disabled={pulling} style={{ background: 'var(--accent-primary)', color: 'black', padding: '4px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: 600 }}>
                         {pulling ? 'Pulling...' : 'Install'}
                       </button>
                    ) : (
                       <span style={{ fontSize: '11px', color: 'var(--success)', fontWeight: 500 }}>Installed</span>
                    )}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.4' }}>{rm.desc}</div>
              </div>
            )
          })}
        </div>
      </div>
      
      <div>
        <h3 style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px', letterSpacing: '0.5px' }}>Custom Model</h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input 
            value={customModel} 
            onChange={e => setCustomModel(e.target.value)} 
            placeholder="e.g. deepseek-coder"
            style={{ flex: 1, padding: '8px 12px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', color: 'white', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
          />
          <button 
            onClick={() => pullModel(customModel)}
            disabled={pulling || !customModel}
            style={{ background: 'var(--accent-primary)', padding: '0 16px', borderRadius: 'var(--radius-sm)', color: 'black', fontWeight: 500, fontSize: '13px' }}
          >
            Pull
          </button>
        </div>
      </div>
    </div>
  );
};

export default ModelManager;
