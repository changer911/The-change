import { useRef, MouseEvent, useCallback } from 'react';

type GlassVariant = 'default' | 'primary' | 'danger' | 'accent' | 'ghost';

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GlassVariant;
  ripple?: boolean;
  vibrate?: boolean;
}

const variantClass: Record<GlassVariant, string> = {
  default: 'glass-btn',
  primary: 'glass-btn-primary',
  danger: 'glass-btn-danger',
  accent: 'glass-btn-accent',
  ghost: 'glass-btn-ghost',
};

export function GlassButton({
  variant = 'default',
  ripple = true,
  vibrate = true,
  className = '',
  onClick,
  children,
  ...rest
}: GlassButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const handleClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (ripple && btnRef.current) {
        const btn = btnRef.current;
        const rect = btn.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const span = document.createElement('span');
        span.className = 'ripple-span';
        span.style.width = `${size}px`;
        span.style.height = `${size}px`;
        span.style.left = `${e.clientX - rect.left - size / 2}px`;
        span.style.top = `${e.clientY - rect.top - size / 2}px`;
        btn.appendChild(span);
        setTimeout(() => span.remove(), 600);
      }
      if (vibrate && btnRef.current) {
        btnRef.current.classList.remove('animate-vibrate');
        void btnRef.current.offsetWidth;
        btnRef.current.classList.add('animate-vibrate');
        setTimeout(() => btnRef.current?.classList.remove('animate-vibrate'), 250);
      }
      onClick?.(e);
    },
    [ripple, vibrate, onClick],
  );

  return (
    <button
      ref={btnRef}
      className={`${variantClass[variant]} ${className}`}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
}
