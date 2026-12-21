import { useState } from 'react';

interface AvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}

export function Avatar({ username, avatarUrl, size = 36, className = '' }: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const showImg = avatarUrl && !imgError;

  if (showImg) {
    return (
      <img
        src={avatarUrl!}
        alt={username}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 ${className}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
      />
    );
  }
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
}
