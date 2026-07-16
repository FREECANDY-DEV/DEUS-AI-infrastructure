import React, { useEffect, useState, useRef } from 'react';

export default function AsciiBackground() {
    const [variant, setVariant] = useState('[ DEUS ]');
    const containerRef = useRef(null);
    const [fontSize, setFontSize] = useState('16px');

    useEffect(() => {
        const variants = window.asciiVariants || ["[ DEUS ]"];
        let maxGlobalLineLen = 1;
        let maxGlobalLines = 1;
        variants.forEach(v => {
            const lines = v.split('\n');
            maxGlobalLines = Math.max(maxGlobalLines, lines.length);
            maxGlobalLineLen = Math.max(maxGlobalLineLen, ...lines.map(l => l.length));
        });
        
        const changeAscii = () => {
            const v = variants[Math.floor(Math.random() * variants.length)].trim();
            setVariant(v);
            
            // Sidebar width is ~250px and height ~180px
            const targetWidth = 220; 
            const targetHeight = 160;
            
            const fontSizeW = (targetWidth - maxGlobalLineLen * 2) / (maxGlobalLineLen * 0.6);
            const fontSizeH = targetHeight / (maxGlobalLines * 1.2);
            
            const newFontSize = Math.min(fontSizeW, fontSizeH);
            setFontSize(Math.max(4, Math.min(newFontSize, 24)) + 'px');
        };

        changeAscii();
        const interval = setInterval(changeAscii, 2500);
        
        return () => clearInterval(interval);
    }, []);

    return (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', zIndex: 1, pointerEvents: 'none' }}>
            <div 
                ref={containerRef}
                style={{ 
                    whiteSpace: 'pre', 
                    fontFamily: 'monospace, "Courier New", Courier', 
                    color: 'rgba(255, 255, 255, 0.15)',
                    fontSize: fontSize,
                    textAlign: 'center',
                    lineHeight: '1.2',
                    transition: 'opacity 0.5s ease',
                    letterSpacing: '1px'
                }}
            >
                {variant}
            </div>
        </div>
    );
}
