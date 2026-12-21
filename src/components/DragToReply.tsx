import { useRef, useState, ReactNode, PointerEvent } from 'react';
import { Reply } from 'lucide-react';

interface DragToReplyProps {
  onReply: () => void;
  children: ReactNode;
  disabled?: boolean;
}

const REPLY_THRESHOLD = 60;
const MAX_DRAG = 90;
const AXIS_LOCK_DISTANCE = 8;

export function DragToReply({ onReply, children, disabled }: DragToReplyProps) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ startX: number; startY: number; axis: 'x' | 'y' | null } | null>(null);
  const pull = useRef(0);

  const reset = () => {
    gesture.current = null;
    pull.current = 0;
    setDragging(false);
    setDragX(0);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    gesture.current = { startX: e.clientX, startY: e.clientY, axis: null };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.axis === null) {
      if (Math.abs(dx) < AXIS_LOCK_DISTANCE && Math.abs(dy) < AXIS_LOCK_DISTANCE) return;
      g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (g.axis === 'x') {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }
    }
    if (g.axis !== 'x') return;
    pull.current = Math.min(MAX_DRAG, Math.max(0, -dx));
    setDragX(pull.current);
  };

  const handlePointerEnd = () => {
    const g = gesture.current;
    if (g?.axis === 'x' && pull.current >= REPLY_THRESHOLD) onReply();
    reset();
  };

  return (
    <div
      className="relative overflow-visible"
      style={{ touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      <div
        className="absolute top-1/2 -translate-y-1/2 right-2 pointer-events-none transition-opacity duration-150"
        style={{ opacity: Math.min(1, dragX / REPLY_THRESHOLD) }}
      >
        <div className="w-9 h-9 rounded-full bg-[#309C48]/25 border border-[#9CFC33]/40 flex items-center justify-center">
          <Reply className="w-5 h-5 text-[#9CFC33]" />
        </div>
      </div>
      <div
        style={{
          transform: `translateX(${-dragX}px)`,
          transition: dragging ? 'none' : 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)',
          userSelect: dragging ? 'none' : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
