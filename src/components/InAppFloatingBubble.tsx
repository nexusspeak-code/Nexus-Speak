import React, { useState, useRef } from 'react';
import { Mic, Copy, Check, X, Sparkles, Languages } from 'lucide-react';
import { ProcessingMode } from '../types';

interface InAppFloatingBubbleProps {
  sourceLang: string;
  targetLang: string;
  onQuickProcess: (text: string, mode: ProcessingMode) => Promise<void> | void;
  onStartVoice: () => void;
}

export const InAppFloatingBubble: React.FC<InAppFloatingBubbleProps> = ({
  sourceLang,
  targetLang,
  onQuickProcess,
  onStartVoice,
}) => {
  const [visible, setVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<ProcessingMode>('translate');
  const [inputText, setInputText] = useState('');
  const [copied, setCopied] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>({
    x: typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 72) : 280,
    y: typeof window !== 'undefined' ? Math.max(90, window.innerHeight - 180) : 420,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [overCloseZone, setOverCloseZone] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number; moved: boolean } | null>(null);

  if (!visible) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStartRef.current.moved = true;
    }
    const maxX = Math.max(16, window.innerWidth - 64);
    const maxY = Math.max(16, window.innerHeight - 64);
    const nextX = Math.min(maxX, Math.max(12, dragStartRef.current.origX + dx));
    const nextY = Math.min(maxY, Math.max(56, dragStartRef.current.origY + dy));
    setPos({ x: nextX, y: nextY });

    const centerX = window.innerWidth / 2;
    const nearBottom = nextY > window.innerHeight - 125;
    const nearCenter = Math.abs(nextX + 26 - centerX) < 58;
    setOverCloseZone(nearBottom && nearCenter);
  };

  const handlePointerUp = () => {
    const wasMoved = dragStartRef.current?.moved;
    dragStartRef.current = null;
    setIsDragging(false);

    if (overCloseZone) {
      setOverCloseZone(false);
      setExpanded(false);
      setVisible(false);
      return;
    }
    setOverCloseZone(false);
    if (!wasMoved) {
      setExpanded((prev) => !prev);
    }
  };

  const handleRun = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    await onQuickProcess(trimmed, mode);
    setExpanded(false);
  };

  const handleCopy = () => {
    if (!inputText.trim()) return;
    navigator.clipboard?.writeText(inputText.trim()).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <>
      {/* Outside-tap backdrop when popup is open */}
      {expanded && (
        <div
          onClick={() => setExpanded(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 68,
            background: 'rgba(2, 6, 23, 0.25)',
          }}
        />
      )}

      {/* Bottom ✕ Drag-to-Remove target (Facebook Messenger style) */}
      {isDragging && (
        <div
          style={{
            position: 'fixed',
            bottom: '28px',
            left: '50%',
            transform: `translateX(-50%) scale(${overCloseZone ? 1.18 : 1})`,
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: overCloseZone ? '#f43f5e' : 'rgba(15, 23, 42, 0.85)',
            border: '2px solid rgba(255,255,255,0.35)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 69,
            transition: 'transform 140ms ease, background 140ms ease',
            pointerEvents: 'none',
          }}
        >
          <X size={20} />
        </div>
      )}

      {/* Compact Messenger-style Popup */}
      {expanded && (
        <div
          className="nexus-card"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: '92px',
            transform: 'translateX(-50%)',
            width: 'min(330px, calc(100vw - 28px))',
            padding: '12px',
            zIndex: 71,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              {(['transcribe', 'translate', 'rewrite'] as ProcessingMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  style={{
                    padding: '5px 9px',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'capitalize',
                    background: mode === m ? 'var(--grad-primary)' : 'var(--bg-muted)',
                    color: mode === m ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              style={{
                padding: '4px',
                borderRadius: '50%',
                background: 'var(--bg-muted)',
                color: 'var(--text-muted)',
              }}
            >
              <X size={13} />
            </button>
          </div>

          <textarea
            rows={2}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`${sourceLang.split('-')[0].toUpperCase()} → ${targetLang.split('-')[0].toUpperCase()} quick text...`}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-muted)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '12.5px',
              resize: 'none',
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onStartVoice();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 12px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--grad-primary)',
                color: '#ffffff',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              <Mic size={13} />
              <span>Speak</span>
            </button>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '7px 10px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--bg-muted)',
                  color: 'var(--text-primary)',
                  fontSize: '11.5px',
                  fontWeight: 600,
                }}
              >
                {copied ? <Check size={12} style={{ color: 'var(--accent-emerald)' }} /> : <Copy size={12} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRun()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '7px 12px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--accent-emerald)',
                  color: '#ffffff',
                  fontSize: '11.5px',
                  fontWeight: 700,
                }}
              >
                {mode === 'translate' ? <Languages size={12} /> : <Sparkles size={12} />}
                <span>Go</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Draggable Floating Bubble */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        title="Nexus Speak Quick Bubble"
        style={{
          position: 'fixed',
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: '52px',
          height: '52px',
          borderRadius: '50%',
          padding: 0,
          overflow: 'hidden',
          border: '2px solid rgba(129, 140, 248, 0.7)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          zIndex: 70,
          touchAction: 'none',
          cursor: isDragging ? 'grabbing' : 'grab',
          background: '#0f172a',
        }}
      >
        <img
          src="./logo.png"
          alt="Nexus Speak"
          style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
        />
      </button>
    </>
  );
};
