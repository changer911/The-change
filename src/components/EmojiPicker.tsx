import { useState, useRef, useEffect, useMemo } from 'react';
import { Smile, Sticker, Search, X, Clock } from 'lucide-react';
import {
  EMOJI_CATEGORIES,
  STICKER_CATEGORIES,
  RECENT_EMOJIS_STORAGE_KEY,
  pushRecentEmoji,
  searchEmojis,
  searchStickers,
  type EmojiCategoryId,
  type EmojiEntry,
  type StickerCategory,
  type StickerId,
} from '@/lib/emojiStickerCatalog';
import { AnimatedSticker } from '@/components/AnimatedSticker';

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onSelectSticker?: (stickerId: StickerId) => void;
}

type PickerTab = 'emojis' | 'stickers';

function readRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function EmojiPicker({ onSelect, onSelectSticker }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PickerTab>('emojis');
  const [activeCategory, setActiveCategory] = useState<EmojiCategoryId>('smileys');
  const [stickerCategory, setStickerCategory] = useState<StickerCategory>('all');
  const [query, setQuery] = useState('');
  const [hoveredEmoji, setHoveredEmoji] = useState<EmojiEntry | null>(null);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => readRecentEmojis());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const togglePicker = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setQuery('');
        if (!onSelectSticker && tab === 'stickers') {
          setTab('emojis');
        }
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
      return next;
    });
  };

  const trimmedQuery = query.trim();

  const filteredEmojis = useMemo(() => {
    if (trimmedQuery) return searchEmojis(trimmedQuery, 'all');
    return searchEmojis('', activeCategory);
  }, [trimmedQuery, activeCategory]);

  const filteredStickers = useMemo(() => {
    return searchStickers(trimmedQuery, trimmedQuery ? 'all' : stickerCategory);
  }, [trimmedQuery, stickerCategory]);

  const handleSelectEmoji = (emoji: string) => {
    onSelect(emoji);
    setRecentEmojis((prev) => {
      const next = pushRecentEmoji(prev, emoji);
      try {
        localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSelectSticker = (stickerId: StickerId) => {
    if (!onSelectSticker) return;
    onSelectSticker(stickerId);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative flex items-center shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={togglePicker}
        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors ${
          open
            ? tab === 'stickers'
              ? 'bg-purple-500/30 text-purple-200'
              : 'bg-[#309C48]/30 text-[#9CFC33]'
            : 'text-[#b9c7b5] hover:text-white hover:bg-[#163322]/80'
        }`}
        aria-label={onSelectSticker ? 'Emojis and stickers' : 'Emoji picker'}
        aria-expanded={open}
        title={onSelectSticker ? 'Emojis & Stickers' : 'Emojis'}
      >
        <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
      </button>

      {open && (
        <div
          data-testid="emoji-sticker-picker"
          className="absolute bottom-full mb-2.5 left-0 z-50 w-[336px] max-w-[calc(100vw-24px)] rounded-2xl border border-[#86efac]/25 shadow-2xl overflow-hidden flex flex-col"
          style={{
            background:
              'linear-gradient(165deg, rgba(8, 22, 15, 0.99) 0%, rgba(12, 28, 21, 0.99) 60%, rgba(28, 16, 44, 0.99) 100%)',
            boxShadow: '0 22px 54px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
          }}
        >
          {/* Top segmented tab switcher */}
          <div className="relative z-20 bg-[#081710] flex items-center gap-1 p-2 pb-1.5 border-b border-white/10">
            <div className="flex flex-1 items-center gap-1 p-0.5 rounded-xl bg-black/45">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'emojis'}
                onClick={() => { setTab('emojis'); setQuery(''); requestAnimationFrame(() => searchInputRef.current?.focus()); }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  tab === 'emojis'
                    ? 'bg-[#309C48]/35 text-[#d8ff99] shadow-sm'
                    : 'text-[#9ab49b] hover:text-white'
                }`}
              >
                <Smile className="w-3.5 h-3.5" />
                Emojis
              </button>
              {onSelectSticker && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'stickers'}
                  onClick={() => { setTab('stickers'); setQuery(''); requestAnimationFrame(() => searchInputRef.current?.focus()); }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    tab === 'stickers'
                      ? 'bg-purple-500/35 text-purple-100 shadow-sm'
                      : 'text-[#9ab49b] hover:text-white'
                  }`}
                >
                  <Sticker className="w-3.5 h-3.5" />
                  Stickers
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-[#9ab49b] hover:text-white hover:bg-white/10 transition-colors shrink-0"
              aria-label="Close picker"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search input */}
          <div className="relative z-20 bg-[#091811] px-2.5 pt-2 pb-1.5">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#8fb889] absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'emojis' ? 'Search emojis (e.g. wave, fire, pizza)...' : 'Search stickers (e.g. hi, wave, gg)...'}
                aria-label={tab === 'emojis' ? 'Search emojis' : 'Search stickers'}
                className="w-full pl-8 pr-7 py-1.5 bg-[#050d09] border border-white/15 rounded-xl text-xs text-[#eef5ec] placeholder-[#738e75] focus:outline-none focus:ring-1 focus:ring-[#9CFC33]/60 focus:border-[#9CFC33]/50"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); searchInputRef.current?.focus(); }}
                  aria-label="Clear search"
                  className="absolute right-2 text-[#8fb889] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {tab === 'emojis' ? (
            <>
              {/* Category bar */}
              {!trimmedQuery && (
                <div className="relative z-20 bg-[#091811] flex items-center gap-0.5 px-2 pb-1.5 border-b border-white/8 overflow-x-auto">
                  {EMOJI_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      title={cat.label}
                      aria-label={cat.label}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 transition-all ${
                        activeCategory === cat.id
                          ? 'bg-[#309C48]/30 ring-1 ring-[#9CFC33]/45'
                          : 'opacity-70 hover:opacity-100 hover:bg-white/8'
                      }`}
                    >
                      {cat.icon}
                    </button>
                  ))}
                </div>
              )}

              {/* Scrollable emoji grid */}
              <div className="relative z-0 p-2 h-60 overflow-y-auto overflow-x-hidden space-y-2.5 [contain:paint]">
                {!trimmedQuery && recentEmojis.length > 0 && activeCategory === 'smileys' && (
                  <div>
                    <div className="flex items-center gap-1.5 px-1 mb-1 text-[11px] font-medium text-[#8fb889]">
                      <Clock className="w-3 h-3" />
                      <span>Recently Used</span>
                    </div>
                    <div className="grid grid-cols-8 gap-0.5">
                      {recentEmojis.slice(0, 8).map((emoji) => (
                        <button
                          key={`recent-${emoji}`}
                          type="button"
                          onClick={() => handleSelectEmoji(emoji)}
                          className="w-9 h-9 flex items-center justify-center text-xl rounded-lg hover:bg-white/12 active:scale-90 transition-all"
                          aria-label={`Insert recent emoji ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between px-1 mb-1 text-[11px] font-medium text-[#8fb889]">
                    <span>
                      {trimmedQuery
                        ? `Search results · ${filteredEmojis.length}`
                        : EMOJI_CATEGORIES.find((c) => c.id === activeCategory)?.label}
                    </span>
                    {!trimmedQuery && <span className="tabular-nums text-[#6d8a6f]">{filteredEmojis.length}</span>}
                  </div>
                  {filteredEmojis.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#8fb889]">
                      No emojis match “{trimmedQuery}”.
                    </div>
                  ) : (
                    <div className="grid grid-cols-8 gap-0.5">
                      {filteredEmojis.map((entry) => (
                        <button
                          key={`${entry.category}-${entry.emoji}`}
                          type="button"
                          onClick={() => handleSelectEmoji(entry.emoji)}
                          onMouseEnter={() => setHoveredEmoji(entry)}
                          onFocus={() => setHoveredEmoji(entry)}
                          aria-label={entry.name}
                          title={entry.name}
                          className="w-9 h-9 flex items-center justify-center text-xl rounded-lg hover:bg-white/12 active:scale-90 transition-all"
                        >
                          {entry.emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Hover preview bar (Discord-style) */}
              <div className="relative z-20 flex items-center gap-2.5 px-3 py-2 border-t border-white/10 bg-[#07140d] min-h-[42px]">
                {hoveredEmoji ? (
                  <>
                    <span className="text-2xl leading-none">{hoveredEmoji.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#eef5ec] truncate capitalize">{hoveredEmoji.name}</p>
                      <p className="text-[11px] text-[#8fb889] truncate capitalize">{hoveredEmoji.category}</p>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-[#8fb889]">Hover an emoji to preview · Click to insert</p>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Sticker category strip */}
              {!trimmedQuery && (
                <div className="relative z-20 bg-[#091811] flex items-center gap-1 px-2.5 pb-1.5 border-b border-white/8 overflow-x-auto">
                  {STICKER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setStickerCategory(cat.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                        stickerCategory === cat.id
                          ? 'bg-purple-500/30 text-purple-100'
                          : 'text-[#9ab49b] hover:text-white hover:bg-white/8'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Animated Stickers grid */}
              <div className="relative z-0 p-2.5 h-72 overflow-y-auto overflow-x-hidden [contain:paint]">
                <div className="flex items-center justify-between px-1 mb-1.5 text-[11px] font-medium text-[#8fb889]">
                  <span>
                    {trimmedQuery
                      ? `Search results · ${filteredStickers.length}`
                      : STICKER_CATEGORIES.find((c) => c.id === stickerCategory)?.label ?? 'All'}
                  </span>
                  {!trimmedQuery && (
                    <span className="tabular-nums text-[#6d8a6f]">{filteredStickers.length}</span>
                  )}
                </div>
                {filteredStickers.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#8fb889]">
                    No stickers match “{trimmedQuery}”.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {filteredStickers.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => handleSelectSticker(stk.id)}
                        aria-label={`Send ${stk.name} sticker`}
                        className="group overflow-hidden flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.11] border border-white/8 hover:border-purple-400/45 hover:-translate-y-0.5 transition-all duration-150 active:scale-95"
                      >
                        <AnimatedSticker
                          stickerId={stk.id}
                          size="md"
                          className="group-hover:scale-110 transition-transform duration-150"
                        />
                        <span className="text-[11px] font-semibold text-[#eef5ec] truncate max-w-full">
                          {stk.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative z-20 px-3 py-2 border-t border-white/10 bg-[#07140d]">
                <p className="text-[11px] text-[#8fb889]">Click any animated sticker to send it instantly</p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
