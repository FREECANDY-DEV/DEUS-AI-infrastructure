import React, { useState, useEffect, useRef, useCallback } from 'react';
import DeusLiquidEyeCanvas from './Sidebar/DeusLiquidEyeCanvas';

const EYE_SIZE = 72;
const HEADER_HEIGHT = 48;
const PAD = EYE_SIZE / 2 + 8;

const clampToViewport = (x, y) => ({
  x: Math.min(Math.max(x, PAD), Math.max(window.innerWidth - PAD, PAD)),
  y: Math.min(Math.max(y, PAD + HEADER_HEIGHT), Math.max(window.innerHeight - PAD, PAD + HEADER_HEIGHT)),
});

const randomPosition = () => {
  const x = PAD + Math.random() * Math.max(window.innerWidth - PAD * 2, 0);
  const y = HEADER_HEIGHT + PAD + Math.random() * Math.max(window.innerHeight - HEADER_HEIGHT - PAD * 2, 0);
  return clampToViewport(x, y);
};

const FloatingEye = ({ onClick }) => {
  const posRef = useRef(randomPosition());
  const [renderPos, setRenderPos] = useState(posRef.current);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef({
    active: false,
    startMouseX: 0,
    startMouseY: 0,
    startPosX: 0,
    startPosY: 0,
    moved: false,
  });

  const autoMoveRef = useRef(null);

  const scheduleAutoMove = useCallback(() => {
    if (autoMoveRef.current) clearTimeout(autoMoveRef.current);
    autoMoveRef.current = setTimeout(() => {
      if (dragRef.current.active) {
        scheduleAutoMove();
        return;
      }
      const next = randomPosition();
      posRef.current = next;
      setRenderPos(next);
      scheduleAutoMove();
    }, 10000 + Math.random() * 8000);
  }, []);

  useEffect(() => {
    const init = setTimeout(scheduleAutoMove, 1500);

    const onPointerMove = (e) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startMouseX;
      const dy = e.clientY - dragRef.current.startMouseY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
      const { x, y } = clampToViewport(
        dragRef.current.startPosX + dx,
        dragRef.current.startPosY + dy
      );
      posRef.current = { x, y };
      setRenderPos({ x, y });
    };

    const onPointerUp = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setIsDragging(false);
      if (dragRef.current.moved) scheduleAutoMove();
    };

    const onResize = () => {
      const clamped = clampToViewport(posRef.current.x, posRef.current.y);
      if (clamped.x !== posRef.current.x || clamped.y !== posRef.current.y) {
        posRef.current = clamped;
        setRenderPos(clamped);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    return () => {
      clearTimeout(init);
      if (autoMoveRef.current) clearTimeout(autoMoveRef.current);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
  }, [scheduleAutoMove]);

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      active: true,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startPosX: posRef.current.x,
      startPosY: posRef.current.y,
      moved: false,
    };
    setIsDragging(true);
    if (autoMoveRef.current) clearTimeout(autoMoveRef.current);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e) => {
    const didMove = dragRef.current.moved;
    const wasActive = dragRef.current.active;
    if (didMove) {
      e.stopPropagation();
      dragRef.current.moved = false;
      return;
    }
    if (wasActive) {
      onClick(e);
    }
  };

  const handleClick = (e) => {
    if (dragRef.current.moved) {
      e.stopPropagation();
      dragRef.current.moved = false;
    }
  };

  return (
    <div
      className="deus-floating-eye"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onClick={handleClick}
      style={{
        position: 'fixed',
        left: renderPos.x,
        top: renderPos.y,
        width: `${EYE_SIZE}px`,
        height: `${EYE_SIZE}px`,
        transform: 'translate(-50%, -50%)',
        transition: isDragging ? 'none' : 'left 12s cubic-bezier(0.25, 0.1, 0.25, 1), top 12s cubic-bezier(0.25, 0.1, 0.25, 1)',
        cursor: isDragging ? 'grabbing' : 'grab',
        zIndex: 9999,
        userSelect: 'none',
        touchAction: 'none',
        background: 'none',
        border: 'none',
        boxShadow: 'none',
      }}
      title="Hold and drag to move, click to open sidebar"
    >
      <div style={{ pointerEvents: 'none', width: '100%', height: '100%', background: 'transparent' }}>
        <DeusLiquidEyeCanvas size={EYE_SIZE} />
      </div>
    </div>
  );
};

export default FloatingEye;
