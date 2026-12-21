import type React from 'react';
import { useRef, useCallback, type MouseEvent } from 'react';

type GlassVariant = 'default' | 'primary' | 'danger' | 'accent' | 'ghost';

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GlassVariant;
  ripple?: boolean;
  vibrate?: boolean;
}

const variantClass: Record<GlassVariant, string> = {
  default: 'liquid-glass-btn glass-btn',
  primary: 'liquid-glass-btn glass-btn-primary',
  danger: 'liquid-glass-btn glass-btn-danger',
  accent: 'liquid-glass-btn glass-btn-accent',
  ghost: 'liquid-glass-btn glass-btn-ghost',
};

export function GlassButton({
  variant = 'default',
  ripple: _ripple = true,
  vibrate = false,
  className = '',
  onClick,
  children,
  ...rest
}: GlassButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const handleClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (vibrate && btnRef.current) {
        btnRef.current.classList.remove('animate-vibrate');
        void btnRef.current.offsetWidth;
        btnRef.current.classList.add('animate-vibrate');
        setTimeout(() => btnRef.current?.classList.remove('animate-vibrate'), 250);
      }
      onClick?.(e);
    },
    [vibrate, onClick],
  );

  return (
    <button
      ref={btnRef}
      className={`${variantClass[variant]} ${className}`}
      onClick={handleClick}
      {...rest}
    >
      <span className="glass-refract-layer" aria-hidden="true" />
      {children}
    </button>
  );
}
