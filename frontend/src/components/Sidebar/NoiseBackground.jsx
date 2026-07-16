import React, { useEffect, useRef } from 'react';

export default function NoiseBackground() {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const tileSize = 128;
    const tiles = [];

    for (let i = 0; i < 8; i++) {
      const tile = document.createElement('canvas');
      tile.width = tileSize;
      tile.height = tileSize;
      const tileCtx = tile.getContext('2d');
      const imgData = tileCtx.createImageData(tileSize, tileSize);
      for (let j = 0; j < imgData.data.length; j += 4) {
        const isNoise = Math.random() < 0.35;
        const val = isNoise ? Math.random() * 85 + 35 : Math.random() * 15;
        imgData.data[j] = val;
        imgData.data[j + 1] = val;
        imgData.data[j + 2] = val;
        imgData.data[j + 3] = 255;
      }
      tileCtx.putImageData(imgData, 0, 0);
      tiles.push(tile);
    }

    let frame = 0;
    let tick = 0;

    const draw = () => {
      const parent = canvas.parentElement;
      if (parent) {
        const w = parent.clientWidth;
        const h = parent.clientHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      }

      tick++;
      if (tick % 3 === 0) {
        frame = (frame + 1) % tiles.length;
        const pattern = ctx.createPattern(tiles[frame], 'repeat');
        if (pattern) {
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }

      animRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
        opacity: 0.18,
      }}
    />
  );
}
