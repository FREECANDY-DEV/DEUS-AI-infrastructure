import React, { useState, useEffect } from 'react';
import { Cpu, HardDrive, Monitor } from 'lucide-react';

const SystemStats = () => {
    const [stats, setStats] = useState(null);

    const [isExpanded, setIsExpanded] = useState(false);
    const [isSmallScreen, setIsSmallScreen] = useState(window.innerWidth <= 900);

    useEffect(() => {
        const handleResize = () => setIsSmallScreen(window.innerWidth <= 900);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const res = await fetch('http://localhost:3001/api/system/stats');
                const data = await res.json();
                if (!data.error) setStats(data);
            } catch (e) {}
        };

        fetchStats();
        const interval = setInterval(fetchStats, 2000);
        return () => clearInterval(interval);
    }, []);

    if (!stats) return null;

    const formatBytes = (bytes) => {
        if (bytes === 0) return '0 GB';
        return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
    };

    const StatsContent = () => (
        <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title={`CPU Usage: ${Math.round(stats.cpu)}%`}>
                <Cpu size={12} color="var(--text-secondary)" />
                <span className="stat-text" style={{ whiteSpace: 'nowrap' }}>CPU: {Math.round(stats.cpu)}%</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title={`RAM Usage: ${formatBytes(stats.ramUsed)} / ${formatBytes(stats.ramTotal)}`}>
                <HardDrive size={12} color="var(--text-secondary)" />
                <span className="stat-text" style={{ whiteSpace: 'nowrap' }}>RAM: {formatBytes(stats.ramUsed)} / {formatBytes(stats.ramTotal)}</span>
            </div>
            {(stats.gpu > 0 || stats.vramTotal > 0) && (
                <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title={`GPU Usage: ${Math.round(stats.gpu)}%`}>
                        <Monitor size={12} color="var(--text-secondary)" />
                        <span className="stat-text" style={{ whiteSpace: 'nowrap' }}>GPU: {Math.round(stats.gpu)}%</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title={`VRAM Usage: ${formatBytes(stats.vramUsed)} / ${formatBytes(stats.vramTotal)}`}>
                        <HardDrive size={12} color="var(--text-secondary)" />
                        <span className="stat-text" style={{ whiteSpace: 'nowrap' }}>VRAM: {formatBytes(stats.ramUsed)} / {formatBytes(stats.ramTotal)}</span>
                    </div>
                </>
            )}
        </>
    );

    if (isSmallScreen) {
        return (
            <div style={{ position: 'relative', fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }} onMouseLeave={() => setIsExpanded(false)}>
                <button 
                    onClick={() => setIsExpanded(!isExpanded)}
                    onMouseEnter={() => setIsExpanded(true)}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'transparent', border: '1px solid var(--border-color)', padding: '4px 8px', borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                    <Cpu size={14} />
                    <span>Hardware</span>
                </button>
                {isExpanded && (
                    <div style={{ position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', marginTop: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)', zIndex: 100 }}>
                        <StatsContent />
                    </div>
                )}
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', gap: '16px', fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', alignItems: 'center', flexWrap: 'nowrap' }}>
            <StatsContent />
        </div>
    );
};

export default SystemStats;
