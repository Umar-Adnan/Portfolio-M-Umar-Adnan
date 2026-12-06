import React, { useEffect, useRef, useState, useCallback } from 'react';
import PrismGem from './PrismGem';
import PrismChatDrawer from './PrismChatDrawer';

const GEM_SIZE = 68;
const EDGE_MARGIN = 18;
const TOP_SAFE = 76;
const DRAG_THRESHOLD = 5;

function clampPosition(x, y) {
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - GEM_SIZE - EDGE_MARGIN);
  const maxY = Math.max(TOP_SAFE, window.innerHeight - GEM_SIZE - EDGE_MARGIN);
  return {
    x: Math.max(EDGE_MARGIN, Math.min(maxX, x)),
    y: Math.max(TOP_SAFE, Math.min(maxY, y))
  };
}

function pickMarginWaypoint() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const leftX = EDGE_MARGIN + Math.random() * Math.min(28, Math.max(8, w * 0.04));
  const rightX = Math.max(
    EDGE_MARGIN,
    w - GEM_SIZE - EDGE_MARGIN - Math.random() * Math.min(28, Math.max(8, w * 0.04))
  );
  const targetX = Math.random() < 0.5 ? leftX : rightX;
  const targetY = TOP_SAFE + Math.random() * Math.max(40, h - GEM_SIZE - TOP_SAFE - EDGE_MARGIN);
  return clampPosition(targetX, targetY);
}

export default function PrismCompanion() {
  const [isOpen, setIsOpen] = useState(false);
  const [isHappyFlash, setIsHappyFlash] = useState(false);
  const [isDocked, setIsDocked] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isOffTopic, setIsOffTopic] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [anchorPos, setAnchorPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(18, window.innerWidth - GEM_SIZE - 24) : 1100,
    y: typeof window !== 'undefined' ? Math.max(76, window.innerHeight - GEM_SIZE - 28) : 650
  }));

  const shellRef = useRef(null);
  const floatRef = useRef(null);
  const eyeGroupRef = useRef(null);
  const offTopicTimerRef = useRef(null);
  const happyTimerRef = useRef(null);

  const stateRef = useRef({
    pos: { ...anchorPos },
    vel: { x: 0, y: 0 },
    target: { ...anchorPos },
    anchor: { ...anchorPos },
    eye: { x: 0, y: 0 },
    mouse: {
      x: typeof window !== 'undefined' ? window.innerWidth / 2 : 640,
      y: typeof window !== 'undefined' ? window.innerHeight / 2 : 400
    },
    isOpen: false,
    isDocked: false,
    isDragging: false,
    dragMoved: false,
    dragStart: { px: 0, py: 0, gx: 0, gy: 0 },
    nextRoamAt: 0,
    phase: Math.random() * Math.PI * 2
  });

  stateRef.current.isOpen = isOpen;
  stateRef.current.isDocked = isDocked;

  // Periodic natural blink when eyes are in idle pill state
  useEffect(() => {
    let blinkTimeout;
    const interval = setInterval(() => {
      setIsBlinking(true);
      blinkTimeout = setTimeout(() => setIsBlinking(false), 130);
    }, 4200);
    return () => {
      clearInterval(interval);
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, []);

  // Cleanup timers
  useEffect(() => {
    return () => {
      if (offTopicTimerRef.current) clearTimeout(offTopicTimerRef.current);
      if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    };
  }, []);

  // Global mousemove tracking + resize clamping + 60fps RAF physics loop
  useEffect(() => {
    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLowEnd = document.documentElement.classList.contains('low-end');

    const initial = clampPosition(window.innerWidth - GEM_SIZE - 24, window.innerHeight - GEM_SIZE - 28);
    stateRef.current.pos = initial;
    stateRef.current.target = initial;
    stateRef.current.nextRoamAt = performance.now() + 2600;
    setAnchorPos(initial);

    const handleMouseMove = (e) => {
      stateRef.current.mouse.x = e.clientX;
      stateRef.current.mouse.y = e.clientY;
    };

    const handleResize = () => {
      const clamped = clampPosition(stateRef.current.pos.x, stateRef.current.pos.y);
      stateRef.current.pos = clamped;
      stateRef.current.target = clampPosition(stateRef.current.target.x, stateRef.current.target.y);
      setAnchorPos(clamped);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    let rafId = null;
    const startTime = performance.now();

    const tick = (now) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const s = stateRef.current;
      const t = (now - startTime) / 1000;

      // 1. Organic, non-linear curved roaming (never straight lines)
      if (!s.isDragging && !s.isDocked && !prefersReducedMotion && !isLowEnd) {
        if (s.isOpen) {
          // Gentle random curved hover near its open anchor
          const hoverX = s.anchor.x + Math.sin(t * 0.85 + s.phase) * 9 + Math.cos(t * 0.41) * 5;
          const hoverY = s.anchor.y + Math.cos(t * 0.72 + s.phase) * 8 + Math.sin(t * 0.49) * 5;
          const clampedHover = clampPosition(hoverX, hoverY);
          s.pos.x += (clampedHover.x - s.pos.x) * 0.04;
          s.pos.y += (clampedHover.y - s.pos.y) * 0.04;
        } else {
          if (now >= s.nextRoamAt) {
            s.target = pickMarginWaypoint();
            s.nextRoamAt = now + 4800 + Math.random() * 3400;
          }

          // Curved steering force + multi-frequency perpendicular wave drift
          const toTargetX = (s.target.x - s.pos.x) * 0.0022;
          const toTargetY = (s.target.y - s.pos.y) * 0.0022;
          const swirlX = Math.sin(t * 0.77 + s.phase) * 0.14 + Math.cos(t * 0.43) * 0.09;
          const swirlY = Math.cos(t * 0.63 + s.phase) * 0.14 + Math.sin(t * 0.51) * 0.09;

          s.vel.x = (s.vel.x + toTargetX + swirlX) * 0.94;
          s.vel.y = (s.vel.y + toTargetY + swirlY) * 0.94;

          const next = clampPosition(s.pos.x + s.vel.x, s.pos.y + s.vel.y);
          // Bounce softly off viewport bounds if hit
          if (next.x === EDGE_MARGIN || next.x >= window.innerWidth - GEM_SIZE - EDGE_MARGIN) {
            s.vel.x *= -0.6;
          }
          if (next.y === TOP_SAFE || next.y >= window.innerHeight - GEM_SIZE - EDGE_MARGIN) {
            s.vel.y *= -0.6;
          }
          s.pos = next;
        }
      }

      if (shellRef.current) {
        shellRef.current.style.transform = `translate3d(${s.pos.x.toFixed(2)}px, ${s.pos.y.toFixed(2)}px, 0)`;
      }

      // 2. Gentle idle floating bob (±5px) & slow tilt (±4deg)
      if (floatRef.current) {
        if (prefersReducedMotion || isLowEnd || s.isDragging) {
          floatRef.current.style.transform = 'translateY(0px) rotate(0deg)';
        } else {
          const t = (now - startTime) / 1000;
          const bobY = Math.sin(t * 1.6) * 5;
          const tiltDeg = Math.cos(t * 0.95) * 4;
          floatRef.current.style.transform = `translateY(${bobY.toFixed(2)}px) rotate(${tiltDeg.toFixed(2)}deg)`;
        }
      }

      // 3. Smooth damped lerp cursor eye tracking clamped to ±5px
      if (eyeGroupRef.current) {
        const cx = s.pos.x + GEM_SIZE / 2;
        const cy = s.pos.y + GEM_SIZE / 2;
        const dx = s.mouse.x - cx;
        const dy = s.mouse.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const maxOffset = 5;
        const scale = Math.min(1, dist / 260);
        const targetEyeX = (dx / dist) * maxOffset * scale;
        const targetEyeY = (dy / dist) * maxOffset * scale;

        s.eye.x += (targetEyeX - s.eye.x) * 0.15;
        s.eye.y += (targetEyeY - s.eye.y) * 0.15;

        eyeGroupRef.current.style.transform = `translate3d(${s.eye.x.toFixed(2)}px, ${s.eye.y.toFixed(2)}px, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Pointer Down -> 5px Click vs Drag Threshold
  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const s = stateRef.current;
    s.isDragging = true;
    s.dragMoved = false;
    s.dragStart = {
      px: e.clientX,
      py: e.clientY,
      gx: s.pos.x,
      gy: s.pos.y
    };
  };

  const handlePointerMove = (e) => {
    const s = stateRef.current;
    if (!s.isDragging) return;
    const dx = e.clientX - s.dragStart.px;
    const dy = e.clientY - s.dragStart.py;
    if (Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
      s.dragMoved = true;
    }
    if (s.dragMoved) {
      const next = clampPosition(s.dragStart.gx + dx, s.dragStart.gy + dy);
      s.pos = next;
      s.target = next;
    }
  };

  const handlePointerUp = (e) => {
    const s = stateRef.current;
    if (!s.isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasDrag = s.dragMoved;
    s.isDragging = false;
    s.dragMoved = false;

    if (wasDrag) {
      s.vel = { x: 0, y: 0 };
      s.anchor = { ...s.pos };
      s.nextRoamAt = performance.now() + 4500;
      setAnchorPos({ ...s.pos });
    } else {
      s.vel = { x: 0, y: 0 };
      s.anchor = { ...s.pos };
      setAnchorPos({ ...s.pos });
      setIsOpen((prev) => {
        const nextOpen = !prev;
        if (nextOpen) {
          setIsHappyFlash(true);
          if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
          happyTimerRef.current = setTimeout(() => setIsHappyFlash(false), 550);
        } else {
          setIsHappyFlash(false);
        }
        return nextOpen;
      });
    }
  };

  const handleToggleDock = useCallback(() => {
    setIsDocked((prev) => {
      const next = !prev;
      if (next) {
        const corner = clampPosition(window.innerWidth - GEM_SIZE - 24, window.innerHeight - GEM_SIZE - 24);
        stateRef.current.pos = corner;
        stateRef.current.target = corner;
        stateRef.current.anchor = corner;
        stateRef.current.vel = { x: 0, y: 0 };
        setAnchorPos(corner);
      } else {
        stateRef.current.nextRoamAt = performance.now() + 2000;
      }
      return next;
    });
  }, []);

  const handleOffTopic = useCallback(() => {
    setIsOffTopic(true);
    if (offTopicTimerRef.current) clearTimeout(offTopicTimerRef.current);
    offTopicTimerRef.current = setTimeout(() => {
      setIsOffTopic(false);
    }, 3200);
  }, []);

  const eyeState = isOffTopic
    ? 'off_topic'
    : isStreaming
      ? 'thinking'
      : isHappyFlash
        ? 'active'
        : 'idle';

  return (
    <>
      <div
        ref={shellRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setAnchorPos({ ...stateRef.current.pos });
            setIsOpen((prev) => !prev);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={isOpen ? "Close Umar's AI Twin chat" : "Open Umar's AI Twin chat"}
        aria-expanded={isOpen}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: GEM_SIZE,
          height: GEM_SIZE,
          zIndex: 9999,
          touchAction: 'none'
        }}
        className="prism-gem-shell select-none focus:outline-none"
      >
        <div ref={floatRef} className="w-full h-full flex items-center justify-center">
          <PrismGem size={GEM_SIZE} eyeState={eyeState} isBlinking={isBlinking} eyeGroupRef={eyeGroupRef} />
        </div>
      </div>

      <PrismChatDrawer
        isOpen={isOpen}
        anchorPos={anchorPos}
        eyeState={eyeState}
        isDocked={isDocked}
        onToggleDock={handleToggleDock}
        onClose={() => setIsOpen(false)}
        onStreamStateChange={setIsStreaming}
        onOffTopic={handleOffTopic}
      />
    </>
  );
}
