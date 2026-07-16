import React, { useEffect } from 'react';

const SCRIPT_ID = 'deus-liquid-eye-script';

function ensureDeusLiquidEyeScript() {
  if (window.DeusLiquidEye) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      if (window.DeusLiquidEye) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', reject);
      return;
    }

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = `${import.meta.env.BASE_URL}shared/scripts/deus_liquid_eye.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

/**
 * Same liquid eye avatar as the main page (deus_liquid_eye.js on canvas.mini-eye-canvas).
 */
export default function DeusLiquidEyeCanvas({ size = 200, className = '', style = {} }) {
  useEffect(() => {
    ensureDeusLiquidEyeScript().catch((err) => {
      console.warn('Failed to load DeusLiquidEye script:', err);
    });

    const onThinking = (e) => {
      if (window.DeusLiquidEye) {
        window.DeusLiquidEye.setMode(e.detail ? 'thinking' : 'normal');
      }
    };

    window.addEventListener('ai-thinking', onThinking);
    return () => window.removeEventListener('ai-thinking', onThinking);
  }, []);

  return (
    <canvas
      className={`mini-eye-canvas deus-pro-eye ${className}`.trim()}
      width={512}
      height={512}
      style={{
        width: size,
        height: size,
        maxWidth: '100%',
        display: 'block',
        background: 'transparent',
        borderRadius: 0,
        boxShadow: 'none',
        border: 'none',
        pointerEvents: 'auto',
        ...style,
      }}
    />
  );
}
