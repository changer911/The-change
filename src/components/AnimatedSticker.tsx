import { useId, useMemo } from 'react';
import type { StickerId } from '@/lib/emojiStickerCatalog';
import { getStickerById } from '@/lib/emojiStickerCatalog';
import { createStickerCtx } from '@/components/stickers/stickerTypes';
import { renderGreetingsSticker } from '@/components/stickers/greetingsStickers';
import { renderReactionsSticker } from '@/components/stickers/reactionsStickers';
import { renderHypeSticker } from '@/components/stickers/hypeStickers';
import { renderVibesSticker } from '@/components/stickers/vibesStickers';

interface AnimatedStickerProps {
  stickerId: StickerId;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AnimatedStickerProps['size']>, string> = {
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
  xl: 'w-36 h-36',
};

export function AnimatedSticker({ stickerId, size = 'lg', className = '' }: AnimatedStickerProps) {
  const uid = useId();
  const ctx = useMemo(() => createStickerCtx(uid), [uid]);
  const meta = getStickerById(stickerId);

  const artwork =
    renderGreetingsSticker(stickerId, ctx) ??
    renderReactionsSticker(stickerId, ctx) ??
    renderHypeSticker(stickerId, ctx) ??
    renderVibesSticker(stickerId, ctx);

  return (
    <span
      className={`inline-flex items-center justify-center select-none sticker-diecut ${SIZE_CLASSES[size]} ${className}`}
      role="img"
      aria-label={meta ? `${meta.name} animated sticker` : 'Animated sticker'}
      data-sticker-id={stickerId}
    >
      <svg viewBox="-12 -12 124 124" className="w-full h-full overflow-visible" aria-hidden="true">
        {artwork}
      </svg>
    </span>
  );
}
