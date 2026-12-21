import { useState } from 'react';
import { AvatarDecorationFrame } from '@/components/doomsday/AvatarDecoration';
import { isSafeImageUrl } from '@/lib/security';

interface AvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
  designId?: string | null;
}

export function Avatar({ username, avatarUrl, size = 36, className = '', designId }: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const showImg = Boolean(avatarUrl && isSafeImageUrl(avatarUrl) && !imgError);

  const frameSize: 'sm' | 'md' | 'lg' = size >= 60 ? 'lg' : size <= 30 ? 'sm' : 'md';

  const core = showImg ? (
    <img
      src={avatarUrl!}
      alt={username}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover shrink-0 ${className}`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
    />
  ) : (
    (() => {
      const initial = username.charAt(0).toUpperCase();
      const hue = username.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360;
      return (
        <div
          style={{
            width: size,
            height: size,
            background: `hsl(${hue}, 55%, 45%)`,
            fontSize: size * 0.4,
          }}
          className={`rounded-full flex items-center justify-center font-semibold text-white shrink-0 ${className}`}
        >
          {initial}
        </div>
      );
    })()
  );

  if (!designId) return core;

  return (
    <AvatarDecorationFrame designId={designId} size={frameSize}>
      {core}
    </AvatarDecorationFrame>
  );
}
