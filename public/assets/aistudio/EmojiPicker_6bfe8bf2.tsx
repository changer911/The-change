import { useState, useRef, useEffect } from 'react';
import { Smile } from 'lucide-react';

const CATEGORIES: { name: string; emojis: string[] }[] = [
  {
    name: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃',
      '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙',
      '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔',
      '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '😮',
      '😯', '😪', '😴', '🤤', '😷', '🤒', '🤕', '🤢', '🤮', '🥵',
    ],
  },
  {
    name: 'Gestures',
    emojis: [
      '👋', '🤚', '🖐', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞',
      '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '👍',
      '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝',
      '🙏', '💪', '🦾', '🦿', '🦵', '🦶', '👂', '🦻', '👃', '🧠',
    ],
  },
  {
    name: 'Hearts',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔',
      '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '♥️',
    ],
  },
  {
    name: 'Animals',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯',
      '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🦆',
      '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋',
      '🐌', '🐞', '🐜', '🦗', '🕷', '🦂', '🐢', '🐍', '🦎', '🦖',
    ],
  },
  {
    name: 'Food',
    emojis: [
      '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐',
      '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑',
      '🥦', '🥬', '🥒', '🌶', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠',
      '🥐', '🥯', '🍞', '🥖', '🧀', '🥚', '🍳', '🧇', '🥞', '🍔',
    ],
  },
  {
    name: 'Activities',
    emojis: [
      '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱',
      '🏓', '🏸', '🥅', '🏒', '🏑', '🥍', '🏏', '⛳', '🏹', '🎣',
      '🥊', '🥋', '🎽', '⛸', '🥌', '🛷', '🎿', '⛷', '🏂', '🏋️',
      '🎮', '🕹', '🎲', '🎰', '🎳', '🎯', '🎨', '🎭', '🎤', '🎧',
    ],
  },
  {
    name: 'Travel',
    emojis: [
      '🚗', '🚕', '🚙', '🚌', '🚎', '🏎', '🚓', '🚑', '🚒', '🚐',
      '🚚', '🚛', '🚜', '🛵', '🏍', '🚲', '🛴', '✈️', '🛩', '🚀',
      '🛸', '🚁', '⛵', '🚤', '🛳', '⛴', '🚢', '🗺', '🗽', '🏰',
      '🏙', '🌃', '🌅', '🌄', '🏜', '🏖', '🏝', '🏔', '🌋', '🏕',
    ],
  },
  {
    name: 'Objects',
    emojis: [
      '⌚', '📱', '💻', '⌨️', '🖥', '🖨', '🖱', '💽', '💾', '💿',
      '📷', '📸', '📹', '🎥', '🎞', '📽', '📺', '📻', '🎙', '🎚',
      '💡', '🔦', '🕯', '📔', '📕', '📖', '📚', '✏️', '🖊', '🖋',
      '🖌', '🖍', '📌', '📍', '✂️', '🔗', '📎', '🔒', '🔓', '🔑',
    ],
  },
  {
    name: 'misculanious',
    emojis: [
      '✅', '❌', '❎', '✔️', '✖️', '➕', '➖', '➗', '♾', '‼️',
      '⁉️', '❓', '🇺🇸', '❕', '❗', '〰️', '💢', '💭', '💤', '💥',
      '💫', '💦', '💨', '🕳', '💣', '✨', '🌟', '⭐', '⚡', '🔥',
      '🎉', '🎊', '🎈', '🎁', '🏆', '🥇', '🥈', '🥉', '🏅', '🎖',
    ],
  },
];

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
}

export function EmojiPicker({ onSelect }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleSelect = (emoji: string) => {
    onSelect(emoji);
  };

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
          open
            ? 'bg-sky-500/20 text-sky-400'
            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
        }`}
        aria-label="Emoji picker"
        aria-expanded={open}
      >
        <Smile className="w-5 h-5" />
      </button>

      {open && (
        <div className="absolute bottom-full mb-2 left-0 z-50 w-72 bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
          <div className="flex border-b border-slate-700 overflow-x-auto scrollbar-thin">
            {CATEGORIES.map((cat, i) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => setActiveCategory(i)}
                className={`px-3 py-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activeCategory === i
                    ? 'text-sky-400 border-b-2 border-sky-400 bg-slate-700/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/30'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
          <div className="p-2 max-h-56 overflow-y-auto">
            <div className="grid grid-cols-8 gap-0.5">
              {CATEGORIES[activeCategory].emojis.map((emoji, i) => (
                <button
                  key={`${emoji}-${i}`}
                  type="button"
                  onClick={() => handleSelect(emoji)}
                  className="w-8 h-8 flex items-center justify-center text-lg rounded-lg hover:bg-slate-700 active:scale-90 transition-all"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
