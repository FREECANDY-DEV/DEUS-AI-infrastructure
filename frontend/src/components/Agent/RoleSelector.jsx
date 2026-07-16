import React from 'react';
import { Brain, Code, Bug } from 'lucide-react';

const roles = [
  { id: 'Planner', icon: Brain, desc: 'Architects solutions' },
  { id: 'Coder', icon: Code, desc: 'Writes and edits files' },
  { id: 'Reviewer', icon: Bug, desc: 'Finds bugs and fixes' }
];

const RoleSelector = ({ selectedRole, onSelectRole }) => {
  return (
    <div style={{ display: 'flex', gap: '4px', padding: '12px', borderBottom: '1px solid var(--border-color)' }}>
      {roles.map(role => {
        const Icon = role.icon;
        const isSelected = selectedRole === role.id;
        return (
          <button
            key={role.id}
            onClick={() => onSelectRole(role.id)}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
              padding: '8px 4px',
              borderRadius: 'var(--radius-sm)',
              background: isSelected ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
              border: isSelected ? '1px solid var(--accent-primary)' : '1px solid transparent',
              color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            title={role.desc}
          >
            <Icon size={18} />
            <span style={{ fontSize: '11px', fontWeight: 500 }}>{role.id}</span>
          </button>
        )
      })}
    </div>
  );
};

export default RoleSelector;
