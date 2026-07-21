import React, { useState, useEffect } from 'react';
import FileTree from './FileTree';
import ModelManager from './ModelManager';
import ChatHistory from './ChatHistory';
import CommandHistory from './CommandHistory';
import DeusLiquidEyeCanvas from './DeusLiquidEyeCanvas';
import AsciiBackground from './AsciiBackground';
import NoiseBackground from './NoiseBackground';
import { FolderGit2, Cpu, Clock, FolderOpen, Brain, PanelLeftClose, MessageSquare, FolderSync, Terminal } from 'lucide-react';

const Sidebar = ({ onOpenFile, workspacePath, onChangeWorkspace, onSelectChat, currentChatId, onOpenSettings, onCloseSidebar }) => {
  const [activeTab, setActiveTab] = useState('explorer');
  const [chatTitle, setChatTitle] = useState('');
  const [scrollY, setScrollY] = useState(0);

  // Open the current working folder in the OS file explorer.
  const openWorkspaceInExplorer = async () => {
    if (!workspacePath) {
      alert('No workspace selected yet. Start or pick a chat first.');
      return;
    }
    try {
      const res = await fetch('http://localhost:3001/api/open-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-chat-id': currentChatId || '' },
        body: JSON.stringify({ path: workspacePath }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Could not open the folder.');
      }
    } catch (e) {
      alert('Could not open the folder: ' + e.message);
    }
  };

  useEffect(() => {
      if (currentChatId) {
          fetch('http://localhost:3001/api/chats')
             .then(res => res.json())
             .then(data => {
                 const chat = data.chats?.find(c => c.id === currentChatId);
                 if (chat) setChatTitle(chat.title);
             })
             .catch(console.error);
      } else {
          setChatTitle('');
      }
  }, [currentChatId]);

  const eyeSize = Math.max(44, 200 - scrollY * 0.85);
  const headerHeight = Math.max(44, 150 - scrollY * 0.95);
  const headerPadding = Math.max(4, 16 - scrollY * 0.08);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        className="sidebar-header-visuals"
        style={{
          width: '100%',
          borderBottom: 'none',
          display: 'flex',
          justifyContent: 'center',
          backgroundColor: '#000000',
          padding: `${headerPadding}px 0`,
          position: 'relative',
          overflow: 'hidden',
          minHeight: `${headerHeight}px`,
          flexShrink: 0,
          transition: 'min-height 0.15s ease-out, padding 0.15s ease-out',
        }}
      >
          <NoiseBackground />
          <AsciiBackground />
          <div
            className="mobile-hide deus-eye-preview"
            style={{
              zIndex: 2,
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              height: '100%',
              background: 'transparent',
              transition: 'all 0.15s ease-out',
            }}
          >
              <DeusLiquidEyeCanvas size={eyeSize} />
          </div>
          <button 
              onClick={onCloseSidebar} 
              style={{ position: 'absolute', top: '16px', left: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)', background: 'var(--bg-tertiary)', padding: '8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', boxShadow: '0 4px 12px rgba(0,0,0,0.6)', zIndex: 100, cursor: 'pointer', transition: 'all 0.2s ease' }}
              title="Close Sidebar"
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--accent-glow)'; e.currentTarget.style.color = 'var(--accent-primary)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-tertiary)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
          >
              <PanelLeftClose size={16} />
          </button>
          <button  
              onClick={onOpenSettings} 
              style={{ position: 'absolute', top: '16px', right: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)', background: 'var(--bg-tertiary)', padding: '8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', boxShadow: '0 4px 12px rgba(0,0,0,0.6)', zIndex: 100, cursor: 'pointer', transition: 'all 0.2s ease' }}
              title="AI Configuration"
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--accent-glow)'; e.currentTarget.style.color = 'var(--accent-primary)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-tertiary)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
          >
              <Brain size={16} />
          </button>
      </div>
      
      <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '12px', flexShrink: 0 }}>
         <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
             <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px' }}>Workspace</span>
             <div style={{ display: 'flex', gap: '6px' }}>
                 <button onClick={openWorkspaceInExplorer} style={{ color: 'var(--text-secondary)', padding: '4px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }} title="Open working folder in file explorer">
                     <FolderOpen size={14} />
                 </button>
                 <button onClick={onChangeWorkspace} style={{ color: 'var(--text-secondary)', padding: '4px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }} title="Change / set project folder">
                     <FolderSync size={14} />
                 </button>
             </div>
         </div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', wordBreak: 'break-all', fontWeight: 450, fontFamily: 'monospace', opacity: 0.85, lineHeight: 1.3 }} className="animate-fade-in">
              {workspacePath || 'No Workspace Selected'}
          </div>

         {currentChatId && (
            <>
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                   <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px' }}>Current Chat</span>
               </div>
               <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--accent-primary)', wordBreak: 'break-all', fontWeight: 500 }} className="animate-fade-in">
                   <MessageSquare size={14} />
                   {chatTitle || 'Loading...'}
               </div>
            </>
         )}
      </div>

      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        {[
          { id: 'explorer', icon: FolderGit2, label: 'Files' },
          { id: 'chats', icon: Clock, label: 'History' },
          { id: 'commands', icon: Terminal, label: 'Cmds' },
          { id: 'models', icon: Cpu, label: 'Models' }
        ].map(tab => (
           <button 
             key={tab.id}
             onClick={() => setActiveTab(tab.id)}
             style={{ 
               flex: 1, padding: '12px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px',
               borderBottom: activeTab === tab.id ? '2px solid var(--accent-primary)' : '2px solid transparent',
               color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)'
             }}
           >
             <tab.icon size={16} />
             <span style={{ fontSize: '10px', fontWeight: 500, textTransform: 'uppercase' }}>{tab.label}</span>
           </button>
        ))}
      </div>
      
      <div 
        style={{ flex: 1, overflowY: 'auto', padding: '12px' }}
        onScroll={(e) => setScrollY(e.target.scrollTop)}
      >
        {activeTab === 'explorer' && <FileTree onOpenFile={onOpenFile} currentChatId={currentChatId} />}
        {activeTab === 'chats' && <ChatHistory onSelectChat={onSelectChat} currentChatId={currentChatId} />}
        {activeTab === 'commands' && <CommandHistory currentChatId={currentChatId} />}
        {activeTab === 'models' && <ModelManager />}
      </div>
    </div>
  );
};

export default Sidebar;
