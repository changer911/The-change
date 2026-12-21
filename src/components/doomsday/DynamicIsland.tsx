import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  BellOff,
  Crown,
  Maximize2,
  Monitor,
  MonitorOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Shield,
  Sparkles,
  Video,
  VideoOff,
  X,
  Zap,
} from 'lucide-react';
import type { CallInfo, CallState } from '@/hooks/useCall';
import {
  INCOMING_MESSAGE_DISPLAY_MS,
  formatIslandTimer,
  getCalendarClockSummary,
  resolveDynamicIslandMode,
  type BatteryTelemetry,
  type DynamicIslandMode,
  type IncomingIslandMessage,
} from '@/lib/dynamicIsland';
import { formatAbuseCountdown, type AdminAbuseStatus } from '@/lib/adminAbuse';
import { getRoleBadge } from '@/lib/roles';
import type { Profile } from '@/lib/types';
import { isSafeImageUrl } from '@/lib/security';

export interface DynamicIslandShellProps {
  themeId?: string | null;
  width: number;
  minHeight: number;
  borderRadius: number;
  expanded?: boolean;
  compactPreview?: boolean;
  onClick?: () => void;
  role?: string;
  tabIndex?: number;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  testId?: string;
  children: React.ReactNode;
}

/**
 * Shared Dynamic Island hardware shell + Doomsday green Apple Liquid Glass surface + 6 store skins.
 * Used both live above the desktop workspace and inside Dopes Store previews.
 */
export function DynamicIslandShell({
  themeId,
  width,
  minHeight,
  borderRadius,
  expanded = false,
  compactPreview = false,
  onClick,
  role,
  tabIndex,
  ariaLabel,
  ariaExpanded,
  onKeyDown,
  testId,
  children,
}: DynamicIslandShellProps) {
  const activeTheme = themeId || 'default';
  // Apple iPhone fluid liquid-spring morphing curve
  const transitionStyle =
    'width 440ms cubic-bezier(0.34, 1.42, 0.64, 1), min-height 440ms cubic-bezier(0.34, 1.42, 0.64, 1), border-radius 440ms cubic-bezier(0.34, 1.42, 0.64, 1), box-shadow 340ms ease, transform 360ms cubic-bezier(0.34, 1.56, 0.64, 1)';

  let outerStyle: React.CSSProperties = {
    width,
    minHeight,
    borderRadius,
    transition: transitionStyle,
    backdropFilter: expanded ? 'blur(36px) saturate(205%)' : 'blur(26px) saturate(195%)',
    WebkitBackdropFilter: expanded ? 'blur(36px) saturate(205%)' : 'blur(26px) saturate(195%)',
    background: expanded
      ? 'linear-gradient(165deg, rgba(4, 14, 8, 0.90) 0%, rgba(9, 32, 18, 0.84) 58%, rgba(20, 68, 38, 0.72) 100%)'
      : 'linear-gradient(160deg, rgba(6, 18, 11, 0.78) 0%, rgba(12, 42, 24, 0.66) 56%, rgba(26, 86, 48, 0.44) 100%)',
    border: '1px solid rgba(187, 247, 208, 0.22)',
    boxShadow:
      'inset 0 1px 0 rgba(255, 255, 255, 0.30), inset 0 -1px 0 rgba(187, 247, 208, 0.18), 0 16px 38px rgba(0, 0, 0, 0.68), 0 0 24px rgba(48, 176, 82, 0.20)',
  };

  let innerStyle: React.CSSProperties = {
    borderRadius: Math.max(8, borderRadius - 2),
  };

  if (activeTheme === 'island-ink-companions') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: expanded ? 'blur(34px) saturate(200%)' : 'blur(26px) saturate(190%)',
      WebkitBackdropFilter: expanded ? 'blur(34px) saturate(200%)' : 'blur(26px) saturate(190%)',
      background:
        'linear-gradient(176deg, rgba(4, 6, 5, 0.97) 0%, rgba(7, 11, 9, 0.95) 68%, rgba(12, 22, 16, 0.92) 100%)',
      border: '1.5px solid rgba(167, 243, 208, 0.42)',
      boxShadow:
        '0 12px 30px rgba(0, 0, 0, 0.85), 0 0 18px rgba(134, 239, 172, 0.22), inset 0 1px 1px rgba(255, 255, 255, 0.24)',
    };
  } else if (activeTheme === 'island-prism-rainbow') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      padding: compactPreview ? '3px' : '3.5px',
      background:
        'linear-gradient(95deg, #f8fafc 0%, #4ade80 24%, #fde047 58%, #e879f9 92%, #f8fafc 100%)',
      boxShadow:
        '0 0 0 1px rgba(255,255,255,0.82), 0 12px 30px rgba(0, 0, 0, 0.65), 0 0 22px rgba(74, 222, 128, 0.32)',
    };
    innerStyle = {
      borderRadius: Math.max(8, borderRadius - 3),
      backdropFilter: 'blur(24px) saturate(200%)',
      WebkitBackdropFilter: 'blur(24px) saturate(200%)',
      background:
        'linear-gradient(176deg, rgba(5, 12, 8, 0.94) 0%, rgba(11, 34, 20, 0.86) 100%)',
    };
  } else if (activeTheme === 'island-starry-rose') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: 'blur(28px) saturate(200%)',
      WebkitBackdropFilter: 'blur(28px) saturate(200%)',
      background:
        'linear-gradient(176deg, rgba(9, 8, 12, 0.92) 0%, rgba(16, 32, 24, 0.84) 68%, rgba(44, 20, 38, 0.72) 100%)',
      border: '2.5px solid #f43f8e',
      boxShadow:
        '0 0 18px rgba(244, 63, 142, 0.65), 0 10px 28px rgba(0, 0, 0, 0.72), inset 0 1.5px 1px rgba(255, 255, 255, 0.28), inset 0 0 16px rgba(244, 63, 142, 0.16)',
    };
  } else if (activeTheme === 'island-tropical-lagoon') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: 'blur(28px) saturate(205%)',
      WebkitBackdropFilter: 'blur(28px) saturate(205%)',
      background:
        'linear-gradient(176deg, rgba(5, 14, 12, 0.92) 0%, rgba(10, 42, 34, 0.84) 64%, rgba(20, 92, 68, 0.66) 100%)',
      border: '2px solid #5eead4',
      boxShadow:
        '0 4px 0 rgba(56, 189, 248, 0.72), 0 10px 26px rgba(0, 0, 0, 0.65), 0 0 18px rgba(45, 212, 191, 0.42), inset 0 1.5px 1px rgba(255,255,255,0.30)',
    };
  } else if (activeTheme === 'island-dark-knight') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: expanded ? 'blur(34px) saturate(200%)' : 'blur(26px) saturate(190%)',
      WebkitBackdropFilter: expanded ? 'blur(34px) saturate(200%)' : 'blur(26px) saturate(190%)',
      background:
        'linear-gradient(176deg, rgba(4, 6, 5, 0.97) 0%, rgba(7, 11, 9, 0.95) 68%, rgba(12, 24, 17, 0.92) 100%)',
      border: '1.5px solid rgba(167, 243, 208, 0.40)',
      boxShadow:
        '0 12px 30px rgba(0, 0, 0, 0.86), 0 0 18px rgba(134, 239, 172, 0.22), inset 0 1px 1px rgba(255, 255, 255, 0.22)',
    };
  } else if (activeTheme === 'island-shadow-drops') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: expanded ? 'blur(34px) saturate(200%)' : 'blur(26px) saturate(190%)',
      WebkitBackdropFilter: expanded ? 'blur(34px) saturate(200%)' : 'blur(26px) saturate(190%)',
      background:
        'linear-gradient(176deg, rgba(4, 6, 7, 0.97) 0%, rgba(8, 12, 14, 0.95) 68%, rgba(14, 24, 26, 0.92) 100%)',
      border: '1.5px solid rgba(203, 213, 225, 0.42)',
      boxShadow:
        '0 12px 30px rgba(0, 0, 0, 0.85), 0 0 16px rgba(148, 163, 184, 0.24), inset 0 1px 1px rgba(255, 255, 255, 0.24)',
    };
  } else if (activeTheme === 'island-cyberpunk') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      padding: compactPreview ? '2.5px' : '3px',
      background: 'linear-gradient(95deg, #22d3ee 0%, #6366f1 50%, #ec4899 100%)',
      boxShadow:
        '0 12px 30px rgba(0, 0, 0, 0.82), 0 0 22px rgba(34, 211, 238, 0.48), 0 0 22px rgba(236, 72, 153, 0.48)',
    };
    innerStyle = {
      borderRadius: Math.max(8, borderRadius - 3),
      backdropFilter: 'blur(26px) saturate(200%)',
      WebkitBackdropFilter: 'blur(26px) saturate(200%)',
      background: 'linear-gradient(160deg, rgba(8, 12, 24, 0.94) 0%, rgba(18, 14, 38, 0.92) 100%)',
    };
  } else if (activeTheme === 'island-cherry-blossom') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: 'blur(28px) saturate(200%)',
      WebkitBackdropFilter: 'blur(28px) saturate(200%)',
      background:
        'linear-gradient(165deg, rgba(24, 14, 22, 0.93) 0%, rgba(44, 18, 34, 0.86) 65%, rgba(64, 24, 46, 0.80) 100%)',
      border: '2px solid #fda4af',
      boxShadow:
        '0 0 20px rgba(251, 113, 133, 0.55), 0 10px 26px rgba(0, 0, 0, 0.72), inset 0 1.5px 1px rgba(255, 255, 255, 0.30)',
    };
  } else if (activeTheme === 'island-deep-forest') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      padding: compactPreview ? '2.5px' : '3px',
      background: 'linear-gradient(95deg, #4ade80 0%, #84cc16 55%, #ca8a04 100%)',
      boxShadow:
        '0 12px 28px rgba(0, 0, 0, 0.78), 0 0 20px rgba(74, 222, 128, 0.38)',
    };
    innerStyle = {
      borderRadius: Math.max(8, borderRadius - 3),
      backdropFilter: 'blur(26px) saturate(195%)',
      WebkitBackdropFilter: 'blur(26px) saturate(195%)',
      background: 'linear-gradient(170deg, rgba(8, 22, 14, 0.95) 0%, rgba(16, 36, 20, 0.92) 100%)',
    };
  } else if (activeTheme === 'island-midnight-voyager') {
    outerStyle = {
      width,
      minHeight,
      borderRadius,
      transition: transitionStyle,
      backdropFilter: 'blur(30px) saturate(200%)',
      WebkitBackdropFilter: 'blur(30px) saturate(200%)',
      background:
        'radial-gradient(circle at 50% 45%, rgba(14, 8, 26, 0.98) 0%, rgba(24, 10, 42, 0.95) 75%, rgba(44, 18, 72, 0.92) 100%)',
      border: '2px solid #e9d5ff',
      boxShadow:
        '0 0 22px rgba(192, 132, 252, 0.75), 0 6px 24px rgba(56, 189, 248, 0.35), 0 12px 30px rgba(0, 0, 0, 0.85), inset 0 0 16px rgba(192, 132, 252, 0.24)',
    };
  }

  return (
    <div
      data-testid={testId}
      data-island-theme={activeTheme}
      role={role}
      tabIndex={tabIndex}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={`relative select-none flex items-stretch justify-center ${
        onClick ? 'cursor-pointer hover:scale-[1.022] active:scale-[0.95] hover:brightness-105' : ''
      }`}
      style={{
        ...outerStyle,
        maxWidth: 'calc(100vw - 2rem)',
      }}
    >
      {/* Tropical Palm Island Scenery Overlay */}
      {activeTheme === 'island-tropical-lagoon' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-4 -inset-y-2.5 overflow-visible"
        >
          {/* Left Palm Tree */}
          <svg
            viewBox="0 0 42 42"
            className="absolute -left-1.5 -top-2 w-8 h-8 drop-shadow"
          >
            <path d="M18 39 Q16 24 21 15" stroke="#5c3a1e" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M21 15 Q11 10 4 17 Q13 15 21 15 Z" fill="#22c55e" />
            <path d="M21 15 Q16 4 10 5 Q18 9 21 15 Z" fill="#4ade80" />
            <path d="M21 15 Q29 6 36 10 Q27 12 21 15 Z" fill="#22c55e" />
            <path d="M21 15 Q32 14 37 21 Q27 18 21 15 Z" fill="#16a34a" />
            <ellipse cx="18" cy="39" rx="11" ry="3.2" fill="#eab308" opacity="0.92" />
            <ellipse cx="18" cy="40.5" rx="14" ry="2" fill="#38bdf8" opacity="0.85" />
          </svg>
          {/* Right Palm Tree */}
          <svg
            viewBox="0 0 42 42"
            className="absolute -right-1.5 -top-2 w-8 h-8 drop-shadow"
          >
            <path d="M24 39 Q26 24 21 15" stroke="#5c3a1e" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M21 15 Q31 10 38 17 Q29 15 21 15 Z" fill="#22c55e" />
            <path d="M21 15 Q26 4 32 5 Q24 9 21 15 Z" fill="#4ade80" />
            <path d="M21 15 Q13 6 6 10 Q15 12 21 15 Z" fill="#22c55e" />
            <path d="M21 15 Q10 14 5 21 Q15 18 21 15 Z" fill="#16a34a" />
            <ellipse cx="24" cy="39" rx="11" ry="3.2" fill="#eab308" opacity="0.92" />
            <ellipse cx="24" cy="40.5" rx="14" ry="2" fill="#38bdf8" opacity="0.85" />
          </svg>
        </div>
      )}

      {/* Ink Drip Owl & Pup Silhouette Overlay */}
      {activeTheme === 'island-ink-companions' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {/* Left Branch + Owl with white circular eyes */}
          <svg
            viewBox="0 0 46 44"
            className="absolute -left-[32px] top-1/2 -translate-y-[58%] w-9 h-9 drop-shadow-[0_0_6px_rgba(167,243,208,0.35)]"
          >
            {/* Branch twig extending from island left rim */}
            <path
              d="M46 27 L10 27 M17 27 L9 22 M19 27 L12 32"
              stroke="#040705"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M46 27 L10 27 M17 27 L9 22 M19 27 L12 32"
              stroke="rgba(167,243,208,0.45)"
              strokeWidth="0.7"
              strokeLinecap="round"
            />
            {/* Owl body & ear tufts */}
            <path
              d="M21 7 L24 10 L30 10 L33 7 L34 15 Q35 22 31 27 L23 27 Q19 22 20 15 Z"
              fill="#040705"
              stroke="rgba(167,243,208,0.5)"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            {/* Owl tail */}
            <path d="M25 27 L24 31 L27 30 L29 31 L29 27 Z" fill="#040705" />
            {/* Big white eyes + dark pupils */}
            <circle cx="24.5" cy="14.5" r="2.7" fill="#f8fafc" />
            <circle cx="29.8" cy="14.5" r="2.7" fill="#f8fafc" />
            <circle cx="24.8" cy="14.6" r="1.2" fill="#040705" />
            <circle cx="29.5" cy="14.6" r="1.2" fill="#040705" />
            <polygon points="27.1,16.4 26.2,18 28.0,18" fill="#cbd5e1" />
          </svg>

          {/* Silhouetted Pup standing on top of the capsule */}
          <svg
            viewBox="0 0 48 26"
            className="absolute left-[18%] -top-[16px] w-10 h-[18px] drop-shadow-[0_0_6px_rgba(167,243,208,0.35)]"
          >
            <path
              d="M11 16 Q7 14 5 11 Q8 12.5 13 13.5 L27 12.5 Q31 9 33 5.5 L35 3.5 L37.5 4.2 Q41 5.5 43 7 L41 9 Q39 9.5 37 10.5 L34.5 16.5 L35.5 25 L33 25 L32 18.5 L28.5 18.5 L27.5 25 L25.2 25 L25.5 18 L18.5 18 L17.5 25 L15.2 25 L15.5 18.5 L12.5 25 L10.4 25 Z"
              fill="#040705"
              stroke="rgba(167,243,208,0.5)"
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
          </svg>

          {/* 4 Black Ink Drips hanging beneath the island */}
          <svg
            viewBox="0 0 180 34"
            preserveAspectRatio="none"
            className="absolute inset-x-3 -bottom-[22px] w-[calc(100%-1.5rem)] h-[23px] drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]"
          >
            <path
              d="M 4 0 Q 12 0 14 8 L 14 27 A 2.6 2.6 0 0 0 19.2 27 L 19.2 7 Q 21 0 31 0 L 56 0 Q 62 0 63.5 6 L 63.5 19 A 2.5 2.5 0 0 0 68.5 19 L 68.5 6 Q 70 0 78 0 L 100 0 Q 107 0 108.5 7 L 108.5 22 A 2.8 2.8 0 0 0 114.1 22 L 114.1 7 Q 116 0 124 0 L 144 0 Q 150 0 151.5 5 L 151.5 15 A 2.5 2.5 0 0 0 156.5 15 L 156.5 5 Q 158 0 166 0 Z"
              fill="#040705"
              stroke="rgba(167,243,208,0.40)"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {/* Dark Knight Bat Full Bat-Wing Silhouette */}
      {activeTheme === 'island-dark-knight' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {/* Pointed Batman Ears on Top Center */}
          <svg
            viewBox="0 0 44 14"
            className="absolute left-1/2 -translate-x-1/2 -top-[9px] w-10 h-3 drop-shadow-[0_0_6px_rgba(167,243,208,0.3)]"
          >
            <path
              d="M2 14 L11 13 L14 1 L19 9 L25 9 L30 1 L33 13 L42 14 Z"
              fill="#040705"
              stroke="rgba(167, 243, 208, 0.48)"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
          </svg>
          {/* Full Scalloped Bat-Wing Lower Silhouette */}
          <svg
            viewBox="0 0 200 26"
            preserveAspectRatio="none"
            className="absolute inset-x-1 -bottom-[14px] w-[calc(100%-0.5rem)] h-[15px] drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
          >
            <path
              d="M 0 0 L 200 0 L 195 10 Q 191 20 187 23 Q 173 10 155 18 Q 150 12 144 15 Q 122 8 108 17 L 100 25 L 92 17 Q 78 8 56 15 Q 50 12 45 18 Q 27 10 13 23 Q 9 20 5 10 Z"
              fill="#040705"
              stroke="rgba(167, 243, 208, 0.45)"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {/* Shadow Crest & 7 Hanging Teardrops Silhouette */}
      {activeTheme === 'island-shadow-drops' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <svg
            viewBox="0 0 180 38"
            preserveAspectRatio="none"
            className="absolute inset-x-2 -bottom-[24px] w-[calc(100%-1rem)] h-[25px] drop-shadow-[0_3px_8px_rgba(0,0,0,0.72)]"
          >
            {/* Feathered jagged dark crest */}
            <path
              d="M 10 0 Q 28 10 46 7 L 42 11 L 64 9 L 60 13 L 81 11 L 90 17 L 99 11 L 120 13 L 116 9 L 138 11 L 134 7 Q 152 10 170 0 Z"
              fill="#040705"
              stroke="rgba(203, 213, 225, 0.48)"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            {/* 7 delicate hanging threads + teardrops at alternating lengths */}
            {[
              { x: 34, topY: 6, dropY: 24 },
              { x: 52, topY: 9, dropY: 31 },
              { x: 70, topY: 11, dropY: 23 },
              { x: 90, topY: 15, dropY: 33 },
              { x: 110, topY: 11, dropY: 24 },
              { x: 128, topY: 9, dropY: 30 },
              { x: 146, topY: 6, dropY: 23 },
            ].map((d, idx) => (
              <g key={idx}>
                <line
                  x1={d.x}
                  y1={d.topY}
                  x2={d.x}
                  y2={d.dropY - 5}
                  stroke="rgba(203, 213, 225, 0.65)"
                  strokeWidth="0.9"
                />
                <path
                  d={`M ${d.x} ${d.dropY - 5.5} Q ${d.x + 3.4} ${d.dropY - 1} ${d.x + 2.4} ${d.dropY + 1.4} A 2.4 2.4 0 1 1 ${d.x - 2.4} ${d.dropY + 1.4} Q ${d.x - 3.4} ${d.dropY - 1} ${d.x} ${d.dropY - 5.5} Z`}
                  fill="#040705"
                  stroke="rgba(226, 232, 240, 0.62)"
                  strokeWidth="0.75"
                />
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Cyberpunk Satellite Dish + Circuit Traces */}
      {activeTheme === 'island-cyberpunk' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {/* Left Satellite Dish */}
          <svg
            viewBox="0 0 36 32"
            className="absolute left-3 -top-[18px] w-7 h-6 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]"
          >
            <path d="M12 29 L16 21 M20 29 L16 21" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M7 11 A 11 11 0 0 0 21 21 Z" fill="rgba(14,165,233,0.28)" stroke="#22d3ee" strokeWidth="1.6" />
            <line x1="15" y1="15" x2="21" y2="9" stroke="#e879f9" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="21" cy="9" r="1.4" fill="#f0abfc" />
            <path d="M23 5 A 5 5 0 0 1 27 10" stroke="#e879f9" strokeWidth="1.2" fill="none" strokeLinecap="round" />
            <path d="M25 2 A 8 8 0 0 1 31 10" stroke="#22d3ee" strokeWidth="1.1" fill="none" strokeLinecap="round" />
          </svg>
          {/* Top-Right HUD Chip & Circuit Trace */}
          <svg
            viewBox="0 0 70 22"
            className="absolute -right-2 -top-[11px] w-14 h-4 drop-shadow-[0_0_6px_rgba(236,72,153,0.7)]"
          >
            <polyline points="2,18 16,18 22,12 40,12" stroke="#38bdf8" strokeWidth="1.3" fill="none" />
            <rect x="40" y="6" width="18" height="8" rx="1.5" fill="rgba(15,23,42,0.9)" stroke="#22d3ee" strokeWidth="1.2" />
            <circle cx="2" cy="18" r="1.8" fill="#22d3ee" />
          </svg>
          {/* Bottom-Right Circuit Nodes */}
          <svg
            viewBox="0 0 80 18"
            className="absolute right-4 -bottom-[10px] w-16 h-3.5 drop-shadow-[0_0_6px_rgba(236,72,153,0.75)]"
          >
            <polyline points="4,4 28,4 36,12 68,12" stroke="#ec4899" strokeWidth="1.4" fill="none" />
            <circle cx="4" cy="4" r="2" fill="#38bdf8" />
            <circle cx="68" cy="12" r="2" fill="#ec4899" />
          </svg>
        </div>
      )}

      {/* Cherry Blossom Branch & Wind Swirl */}
      {activeTheme === 'island-cherry-blossom' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {/* Top-Left Flowering Sakura Branch */}
          <svg
            viewBox="0 0 110 38"
            className="absolute -left-2 -top-[15px] w-24 h-8 drop-shadow-[0_2px_6px_rgba(244,114,182,0.45)]"
          >
            <path d="M2 24 Q28 16 58 18 Q74 19 88 12" stroke="#5b342e" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M30 18 Q36 9 46 6" stroke="#5b342e" strokeWidth="2" fill="none" strokeLinecap="round" />
            <circle cx="24" cy="17" r="5" fill="#fbcfe8" />
            <circle cx="24" cy="17" r="1.6" fill="#be185d" />
            <circle cx="44" cy="10" r="4.5" fill="#f9a8d4" />
            <circle cx="44" cy="10" r="1.4" fill="#be185d" />
            <circle cx="60" cy="19" r="5.2" fill="#fbcfe8" />
            <circle cx="60" cy="19" r="1.6" fill="#be185d" />
            <circle cx="77" cy="12" r="4" fill="#f472b6" />
            <ellipse cx="96" cy="9" rx="2.5" ry="1.4" transform="rotate(-25 96 9)" fill="#fbcfe8" />
          </svg>
          {/* Top-Right Blossom Cluster & Wind Swirl */}
          <svg
            viewBox="0 0 56 36"
            className="absolute -right-2 -top-[9px] w-12 h-8 drop-shadow-[0_2px_6px_rgba(244,114,182,0.45)]"
          >
            <circle cx="34" cy="12" r="5" fill="#fbcfe8" />
            <circle cx="34" cy="12" r="1.5" fill="#be185d" />
            <circle cx="44" cy="19" r="4.2" fill="#f9a8d4" />
            <circle cx="44" cy="19" r="1.3" fill="#be185d" />
          </svg>
          <svg
            viewBox="0 0 70 24"
            className="absolute right-2 -bottom-[11px] w-16 h-5 opacity-80"
          >
            <path d="M4 8 Q28 4 46 12 Q56 16 64 10" stroke="#f9a8d4" strokeWidth="1.2" fill="none" strokeLinecap="round" />
            <ellipse cx="52" cy="17" rx="2.8" ry="1.6" transform="rotate(20 52 17)" fill="#fbcfe8" />
          </svg>
        </div>
      )}

      {/* Deep Forest Pines, Moon & Hanging Moss */}
      {activeTheme === 'island-deep-forest' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {/* Top Pine Silhouettes & Crescent Moon */}
          <svg
            viewBox="0 0 180 28"
            className="absolute inset-x-3 -top-[16px] w-[calc(100%-1.5rem)] h-5 drop-shadow-[0_2px_6px_rgba(20,83,45,0.7)]"
          >
            <polygon points="16,28 22,12 28,28" fill="#166534" />
            <polygon points="28,28 36,6 44,28" fill="#22c55e" opacity="0.88" />
            <polygon points="42,28 48,13 54,28" fill="#15803d" />
            <path d="M68 8 A 6 6 0 1 0 74 17 A 4.8 4.8 0 1 1 68 8 Z" fill="#fef08a" />
            <path d="M55 7 Q58 5 61 7" stroke="#bbf7d0" strokeWidth="1" fill="none" />
            <polygon points="148,28 154,11 160,28" fill="#166534" />
            <polygon points="159,28 164,15 169,28" fill="#15803d" />
          </svg>
          {/* Bottom Mushrooms & Grass Tufts */}
          <svg
            viewBox="0 0 180 18"
            className="absolute inset-x-3 -bottom-[9px] w-[calc(100%-1.5rem)] h-3.5"
          >
            <path d="M8 6 Q18 14 32 10" stroke="#4ade80" strokeWidth="1.5" fill="none" />
            <rect x="35" y="9" width="2.2" height="5" fill="#d6d3d1" />
            <path d="M32 10 Q36 4 40 10 Z" fill="#a3e635" />
            <rect x="148" y="8" width="2.5" height="6" fill="#d6d3d1" />
            <path d="M144 9 Q149 2 154 9 Z" fill="#84cc16" />
          </svg>
        </div>
      )}

      {/* Midnight Voyager Purple Glow + Sailboat Top + Cyan Waves Bottom */}
      {activeTheme === 'island-midnight-voyager' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {/* Silhouetted Sailboat resting on Top Center Rim */}
          <svg
            viewBox="0 0 84 40"
            className="absolute left-1/2 -translate-x-1/2 -top-[21px] w-16 h-8 drop-shadow-[0_0_8px_rgba(192,132,252,0.75)]"
          >
            {/* Mast & Dark Sail */}
            <line x1="44" y1="3" x2="44" y2="27" stroke="#e9d5ff" strokeWidth="1.4" />
            <path d="M43 5 L29 22 L43 22 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="0.9" />
            <line x1="44" y1="6" x2="54" y2="24" stroke="#94a3b8" strokeWidth="0.9" />
            {/* Tiny Sailor Figure */}
            <circle cx="24" cy="18" r="1.6" fill="#0f172a" stroke="#c084fc" strokeWidth="0.6" />
            <line x1="24" y1="19.6" x2="24" y2="25" stroke="#0f172a" strokeWidth="1.8" />
            {/* Boat Hull */}
            <path
              d="M14 25 Q42 26 68 22 Q64 31 54 32 L24 32 Q16 30 14 25 Z"
              fill="#020617"
              stroke="#e9d5ff"
              strokeWidth="1.1"
            />
            <path d="M22 29 Q40 30 56 27" stroke="#f8fafc" strokeWidth="1.2" fill="none" strokeLinecap="round" />
            {/* Ocean Ripple Beneath Hull */}
            <path d="M20 35 Q30 32 39 35 T58 35" stroke="#38bdf8" strokeWidth="1.3" fill="none" />
          </svg>
          {/* Glowing Cyan-Blue Ocean Waves Along Bottom Edge */}
          <svg
            viewBox="0 0 200 22"
            preserveAspectRatio="none"
            className="absolute inset-x-1 -bottom-[9px] w-[calc(100%-0.5rem)] h-3.5 drop-shadow-[0_0_8px_rgba(56,189,248,0.85)]"
          >
            <path
              d="M 4 12 Q 20 3 36 12 T 68 12 T 100 12 T 132 12 T 164 12 T 196 12"
              stroke="#38bdf8"
              strokeWidth="4.2"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M 8 15 Q 24 7 40 15 T 72 15 T 104 15 T 136 15 T 168 15 T 192 15"
              stroke="#7dd3fc"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="164" cy="5" r="1.4" fill="#bae6fd" />
            <circle cx="170" cy="4" r="1.2" fill="#e0f2fe" />
          </svg>
        </div>
      )}

      {/* Inner liquid glass capsule body */}
      <div
        className="relative flex-1 flex items-center justify-between overflow-hidden"
        style={innerStyle}
      >
        {/* Apple Liquid Glass perimeter-only specular bevel & edge flares (no interior bubble highlight) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{
            padding: '1.25px',
            background:
              'linear-gradient(135deg, rgba(255, 255, 255, 0.82) 0%, rgba(187, 247, 208, 0.26) 24%, rgba(255, 255, 255, 0.05) 50%, rgba(134, 239, 172, 0.24) 76%, rgba(255, 255, 255, 0.76) 100%)',
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{
            padding: '1.5px',
            background:
              'radial-gradient(46% 5px at 26% 0%, rgba(255, 255, 255, 0.92), transparent 72%), radial-gradient(42% 5px at 76% 100%, rgba(220, 252, 231, 0.78), transparent 72%)',
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
          }}
        />

        {/* Starry Rose Twinkling Starfield */}
        {activeTheme === 'island-starry-rose' && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {[
              { left: '12%', top: '24%', size: 2.5, color: '#fde68a', delay: '0s' },
              { left: '24%', top: '72%', size: 2, color: '#ffffff', delay: '0.4s' },
              { left: '38%', top: '20%', size: 1.8, color: '#fbcfe8', delay: '0.9s' },
              { left: '54%', top: '76%', size: 2.5, color: '#fde68a', delay: '0.2s' },
              { left: '68%', top: '26%', size: 2, color: '#ffffff', delay: '1.1s' },
              { left: '84%', top: '68%', size: 2.5, color: '#fde68a', delay: '0.6s' },
              { left: '91%', top: '30%', size: 1.8, color: '#ffffff', delay: '1.4s' },
            ].map((s, idx) => (
              <span
                key={idx}
                className="animate-island-star absolute rounded-full"
                style={{
                  left: s.left,
                  top: s.top,
                  width: s.size,
                  height: s.size,
                  backgroundColor: s.color,
                  animationDelay: s.delay,
                }}
              />
            ))}
          </div>
        )}

        <div className="relative z-10 w-full flex items-center justify-between">{children}</div>
      </div>
    </div>
  );
}

interface DynamicIslandProps {
  islandThemeId?: string | null;
  profile?: Profile | null;
  adminAbuseStatus?: AdminAbuseStatus;
  isDnd: boolean;
  onToggleDnd: () => void;
  incomingMessage: IncomingIslandMessage | null;
  onOpenIncomingRoom: (roomId: string, subRoomId?: string | null) => void;
  onDismissIncomingMessage: () => void;
  voiceRecording: { recording: boolean; duration: number };
  callState: CallState;
  callInfo: CallInfo | null;
  callDuration: number;
  callMuted: boolean;
  callCameraEnabled?: boolean;
  screenSharing: boolean;
  onAcceptCall: () => void;
  onRejectCall: () => void;
  onEndCall: () => void;
  onToggleCallMute: () => void;
  onToggleCallCamera?: () => void;
  onToggleScreenShare: () => void;
  onExpandCall?: () => void;
  voiceChannelConnected?: boolean;
  voiceChannelName?: string;
  voiceChannelParticipants?: number;
  voiceChannelDuration?: number;
  onLeaveVoiceChannel?: () => void;
  onOpenVoiceChannel?: () => void;
  now: Date;
  battery: BatteryTelemetry;
  chargingNoticeActive: boolean;
}

const WAVE_HEIGHTS = [10, 18, 22, 14, 20, 12, 16];

export function DynamicIsland({
  islandThemeId,
  profile = null,
  adminAbuseStatus,
  isDnd,
  onToggleDnd,
  incomingMessage,
  onOpenIncomingRoom,
  onDismissIncomingMessage,
  voiceRecording,
  callState,
  callInfo,
  callDuration,
  callMuted,
  callCameraEnabled = false,
  screenSharing,
  onAcceptCall,
  onRejectCall,
  onEndCall,
  onToggleCallMute,
  onToggleCallCamera,
  onToggleScreenShare,
  onExpandCall,
  voiceChannelConnected = false,
  voiceChannelName = 'Voice Channel',
  voiceChannelParticipants = 0,
  voiceChannelDuration = 0,
  onLeaveVoiceChannel,
  onOpenVoiceChannel,
  now,
  battery,
  chargingNoticeActive,
}: DynamicIslandProps) {
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const abusePhase = adminAbuseStatus?.phase ?? 'idle';
  const roleBadge = useMemo(
    () => getRoleBadge(profile, now.getTime()),
    [profile, now],
  );

  const mode: DynamicIslandMode = resolveDynamicIslandMode({
    callState,
    hasCallInfo: Boolean(callInfo),
    voiceRecording: voiceRecording.recording,
    voiceChannelConnected,
    expanded,
    hasIncomingMessage: Boolean(incomingMessage),
    chargingNoticeActive,
    isDnd,
    adminAbusePhase: abusePhase,
  });

  // Collapse expanded drawer on outside click or Escape key
  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const calendar = useMemo(() => getCalendarClockSummary(now), [now]);

  const dimensions = useMemo(() => {
    switch (mode) {
      case 'expanded':
        return { width: 460, minHeight: 124, borderRadius: 30 };
      case 'incoming_call':
        return { width: 364, minHeight: 58, borderRadius: 29 };
      case 'active_call':
        return { width: 472, minHeight: 78, borderRadius: 30 };
      case 'voice_channel':
        return { width: 472, minHeight: 78, borderRadius: 30 };
      case 'calling':
        return { width: 356, minHeight: 62, borderRadius: 28 };
      case 'incoming_message':
        return { width: 420, minHeight: 72, borderRadius: 28 };
      case 'admin_abuse_active':
        return { width: 322, minHeight: 50, borderRadius: 26 };
      case 'admin_abuse_scheduled':
        return { width: 258, minHeight: 38, borderRadius: 9999 };
      case 'voice_recording':
        return { width: 244, minHeight: 38, borderRadius: 9999 };
      case 'charging_notice':
        return { width: 254, minHeight: 38, borderRadius: 9999 };
      case 'call_ended':
        return { width: 236, minHeight: 38, borderRadius: 9999 };
      case 'dnd':
        return { width: 224, minHeight: 38, borderRadius: 9999 };
      case 'idle':
      default:
        return { width: 162, minHeight: 34, borderRadius: 9999 };
    }
  }, [mode]);

  const canClickExpandCompact =
    mode === 'idle' ||
    mode === 'dnd' ||
    mode === 'charging_notice' ||
    mode === 'admin_abuse_active' ||
    mode === 'admin_abuse_scheduled';

  const handleShellClick = () => {
    if (canClickExpandCompact) {
      setExpanded(true);
    }
  };

  const handleShellKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleShellClick();
    }
  };

  const batteryLabel = battery.supported
    ? battery.charging
      ? 'Charging'
      : 'Battery'
    : 'Power';

  const needsTopClearance =
    islandThemeId === 'island-ink-companions' ||
    islandThemeId === 'island-dark-knight' ||
    islandThemeId === 'island-cyberpunk' ||
    islandThemeId === 'island-cherry-blossom' ||
    islandThemeId === 'island-deep-forest' ||
    islandThemeId === 'island-midnight-voyager';

  const scheduledStartLabel = useMemo(() => {
    if (!adminAbuseStatus?.nextScheduledEvent) return '';
    const d = new Date(adminAbuseStatus.nextScheduledEvent.starts_at);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, [adminAbuseStatus?.nextScheduledEvent]);

  const isLargeCallCapsule =
    mode === 'active_call' || mode === 'voice_channel' || mode === 'incoming_message';

  return (
    <div
      ref={containerRef}
      data-testid="desktop-dynamic-island-wrap"
      className={`hidden md:flex justify-center items-start w-full shrink-0 relative z-50 overflow-visible transition-all duration-300 ${
        isLargeCallCapsule
          ? needsTopClearance
            ? 'h-[100px] pt-3'
            : 'h-[92px] pt-1.5'
          : needsTopClearance
            ? 'h-[60px] pt-3'
            : 'h-[48px] pt-1'
      }`}
    >
      <DynamicIslandShell
        testId="desktop-dynamic-island"
        themeId={islandThemeId}
        width={dimensions.width}
        minHeight={dimensions.minHeight}
        borderRadius={dimensions.borderRadius}
        expanded={mode === 'expanded'}
        role={canClickExpandCompact ? 'button' : 'region'}
        tabIndex={canClickExpandCompact ? 0 : undefined}
        ariaLabel={
          canClickExpandCompact ? 'Expand Dynamic Island controls' : 'Dynamic Island status'
        }
        ariaExpanded={mode === 'expanded'}
        onClick={canClickExpandCompact ? handleShellClick : undefined}
        onKeyDown={canClickExpandCompact ? handleShellKeyDown : undefined}
      >
        {/* IDLE */}
        {mode === 'idle' && (
          <div className="w-full px-3.5 py-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-[#dcfce7]/85 tabular-nums">
              {calendar.time24}
            </span>
            <span
              aria-hidden="true"
              className="w-3 h-3 rounded-full ring-1 ring-[#86efac]/25 shadow-inner"
              style={{
                background: 'radial-gradient(circle at 38% 35%, #22c55e 0%, #07190e 68%)',
              }}
            />
          </div>
        )}

        {/* ADMIN ABUSE LIVE (Bigger capsule!) */}
        {mode === 'admin_abuse_active' && adminAbuseStatus?.activeEvent && (
          <div
            data-testid="island-mode-admin-abuse-active"
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-base leading-none animate-bounce shrink-0" aria-hidden="true">
                🪩
              </span>
              <div className="min-w-0 text-left">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#fde047] leading-none">
                  Admin Abuse Live
                </div>
                <div className="text-xs font-bold text-white truncate leading-tight mt-0.5">
                  {adminAbuseStatus.activeEvent.title}
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/35 border border-fuchsia-300/45 text-[11px] font-extrabold text-[#fde047] tabular-nums shrink-0">
              {formatAbuseCountdown(adminAbuseStatus.remainingMs)}
            </span>
          </div>
        )}

        {/* ADMIN ABUSE SCHEDULED */}
        {mode === 'admin_abuse_scheduled' && adminAbuseStatus?.nextScheduledEvent && (
          <div
            data-testid="island-mode-admin-abuse-scheduled"
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2"
          >
            <span className="text-xs font-bold text-purple-200 flex items-center gap-1.5 truncate">
              <span aria-hidden="true">🪩</span>
              <span className="truncate">Abuse @ {scheduledStartLabel}</span>
            </span>
            <span className="text-[11px] font-extrabold text-[#fde047] tabular-nums shrink-0">
              in {formatAbuseCountdown(adminAbuseStatus.startsInMs)}
            </span>
          </div>
        )}

        {/* DND / SILENT */}
        {mode === 'dnd' && (
          <div data-testid="island-mode-dnd" className="w-full px-1.5 py-1 flex items-center justify-between gap-2">
            <div className="h-[26px] px-3.5 rounded-full bg-gradient-to-b from-[#f87171] to-[#dc2626] flex items-center justify-center shadow-md border border-white/30">
              <BellOff className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
            </div>
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-[#091c11] ring-1 ring-[#86efac]/25"
            />
            <span className="pr-2.5 text-xs font-semibold text-[#fca5a5] tracking-wide">
              Silent
            </span>
          </div>
        )}

        {/* CHARGING BRIEF NOTICE */}
        {mode === 'charging_notice' && (
          <div data-testid="island-mode-charging" className="w-full px-3.5 py-1.5 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#eef5ec]">Charging</span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#9CFC33] tabular-nums">
                {battery.level}%
              </span>
              <div className="w-7 h-3.5 rounded-[4px] bg-[#0d331c] border border-[#4ade80]/55 p-0.5 flex items-center">
                <div
                  className="h-full rounded-[2px] bg-gradient-to-r from-[#4ade80] to-[#9CFC33]"
                  style={{ width: `${Math.max(12, battery.level)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* VOICE MESSAGE RECORDING WAVEFORM */}
        {mode === 'voice_recording' && (
          <div data-testid="island-mode-voice-recording" className="w-full px-3 py-1.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-[2.5px] h-5" aria-label="Recording waveform">
              {WAVE_HEIGHTS.map((h, i) => (
                <span
                  key={i}
                  className="w-[2.5px] rounded-full bg-[#ef4444] animate-island-wave"
                  style={{
                    height: `${h}px`,
                    animationDelay: `${i * 0.09}s`,
                  }}
                />
              ))}
            </div>
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-[#091c11] ring-1 ring-[#86efac]/25"
            />
            <span className="text-xs font-bold text-[#fca5a5] tabular-nums tracking-wider">
              {formatIslandTimer(voiceRecording.duration)}
            </span>
          </div>
        )}

        {/* INCOMING MESSAGE ARRIVAL */}
        {mode === 'incoming_message' && incomingMessage && (
          <div
            data-testid="island-mode-incoming-message"
            className="w-full px-3.5 pt-2.5 pb-2.5 flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onOpenIncomingRoom(incomingMessage.roomId, incomingMessage.subRoomId);
                  onDismissIncomingMessage();
                }}
                aria-label={`Open message from ${incomingMessage.senderName}`}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer hover:opacity-95 transition-opacity"
              >
                <div className="relative shrink-0">
                  {incomingMessage.isDM ? (
                    incomingMessage.senderAvatar && isSafeImageUrl(incomingMessage.senderAvatar) ? (
                      <img
                        src={incomingMessage.senderAvatar}
                        alt={incomingMessage.senderName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover ring-1 ring-[#9CFC33]/45"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#309C48] to-[#15803d] flex items-center justify-center text-sm font-bold text-white ring-1 ring-[#9CFC33]/45">
                        {incomingMessage.senderName.slice(0, 1).toUpperCase()}
                      </div>
                    )
                  ) : incomingMessage.roomIconUrl && isSafeImageUrl(incomingMessage.roomIconUrl) ? (
                    <img
                      src={incomingMessage.roomIconUrl}
                      alt={incomingMessage.roomName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#86efac]/40"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#309C48] to-[#166534] flex items-center justify-center text-sm font-bold text-white ring-1 ring-[#9CFC33]/40">
                      {incomingMessage.roomName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#9CFC33] ring-2 ring-[#07180f]"
                  />
                </div>

                <div className="min-w-0 text-left flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-white truncate">
                      {incomingMessage.isDM
                        ? incomingMessage.senderName
                        : incomingMessage.channelName
                          ? `#${incomingMessage.channelName}`
                          : `#${incomingMessage.roomName}`}
                    </span>
                    <span className="text-[10px] font-medium text-[#9CFC33]/90 truncate shrink-0">
                      {incomingMessage.isDM ? 'DM' : `· ${incomingMessage.senderName}`}
                    </span>
                    <span className="text-[10px] text-[#86efac]/60 ml-auto shrink-0">now</span>
                  </div>
                  <p className="text-xs text-[#dcfce7]/90 line-clamp-2 leading-snug mt-0.5 break-words">
                    {incomingMessage.previewText}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onDismissIncomingMessage()}
                aria-label="Dismiss message alert"
                className="ios-liquid-pill w-6 h-6 rounded-full text-[#dcfce7] hover:text-white flex items-center justify-center shrink-0 self-start mt-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="w-full h-[2px] rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
              <div
                key={incomingMessage.id}
                className="h-full w-full rounded-full bg-gradient-to-r from-[#34d399] via-[#9CFC33] to-[#bef264] animate-island-msg-progress"
                style={{ animationDuration: `${INCOMING_MESSAGE_DISPLAY_MS}ms` }}
              />
            </div>
          </div>
        )}

        {/* INCOMING DM CALL */}
        {mode === 'incoming_call' && callInfo && (
          <div data-testid="island-mode-incoming-call" className="w-full px-3 py-2 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {callInfo.peerAvatar && isSafeImageUrl(callInfo.peerAvatar) ? (
                <img
                  src={callInfo.peerAvatar}
                  alt={callInfo.peerName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-[#86efac]/40"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#309C48] to-[#15803d] flex items-center justify-center text-xs font-bold text-white shrink-0 ring-1 ring-[#9CFC33]/40">
                  {callInfo.peerName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 text-left">
                <div className="text-[10px] font-medium text-[#86efac]/85 leading-tight">
                  {callInfo.video ? 'DM Video Call' : 'DM Call'}
                </div>
                <div className="text-xs font-bold text-white truncate leading-snug">
                  {callInfo.peerName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRejectCall();
                }}
                aria-label="Decline call"
                className="iphone-glass-btn iphone-glass-btn-danger w-9 h-9 rounded-full text-white flex items-center justify-center shadow-md"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAcceptCall();
                }}
                aria-label="Accept call"
                className="iphone-glass-btn iphone-glass-btn-primary w-9 h-9 rounded-full text-white flex items-center justify-center shadow-md"
              >
                <Phone className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* OUTGOING RINGING DM CALL */}
        {mode === 'calling' && callInfo && (
          <div data-testid="island-mode-calling" className="w-full px-3 py-1.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {callInfo.peerAvatar && isSafeImageUrl(callInfo.peerAvatar) ? (
                <img
                  src={callInfo.peerAvatar}
                  alt={callInfo.peerName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-[#86efac]/40"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#309C48] to-[#15803d] flex items-center justify-center text-xs font-bold text-white shrink-0 ring-1 ring-[#9CFC33]/40">
                  {callInfo.peerName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 text-left">
                <div className="text-xs font-bold text-white truncate">{callInfo.peerName}</div>
                <div className="text-[10px] text-[#9CFC33] animate-pulse">Calling...</div>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEndCall();
              }}
              aria-label="Cancel call"
              className="iphone-glass-btn iphone-glass-btn-danger w-8 h-8 rounded-full text-white flex items-center justify-center shrink-0"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* CONNECTED DM CALL (BIGGER LIVE CALL CAPSULE) */}
        {mode === 'active_call' && callInfo && (
          <div data-testid="island-mode-active-call" className="w-full px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                {callInfo.peerAvatar && isSafeImageUrl(callInfo.peerAvatar) ? (
                  <img
                    src={callInfo.peerAvatar}
                    alt={callInfo.peerName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover ring-2 ring-[#9CFC33]/75 shadow-md"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#309C48] to-[#7c4ba8] flex items-center justify-center text-sm font-bold text-white ring-2 ring-[#9CFC33]/55 shadow-md">
                    {callInfo.peerName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#22c55e] ring-2 ring-[#07150d] animate-pulse" />
              </div>
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#9CFC33]">
                    {screenSharing ? 'Presenting Screen' : callCameraEnabled ? 'In Video Call' : 'In Voice Call'}
                  </span>
                </div>
                <div className="text-sm font-bold text-white truncate max-w-[155px] leading-tight mt-0.5">
                  {callInfo.peerName}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#bbf7d0]/85 tabular-nums mt-0.5">
                  <div className="flex items-end gap-[2px] h-3" aria-hidden="true">
                    {[6, 11, 8, 12, 7].map((h, i) => (
                      <span
                        key={i}
                        className={`w-[2.5px] rounded-full bg-[#9CFC33] ${callMuted ? 'opacity-30' : 'animate-pulse'}`}
                        style={{ height: `${callMuted ? 4 : h}px`, animationDelay: `${i * 90}ms` }}
                      />
                    ))}
                  </div>
                  <span>{formatIslandTimer(callDuration)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCallMute();
                }}
                aria-label={callMuted ? 'Unmute call' : 'Mute call'}
                className={`iphone-glass-btn w-9 h-9 rounded-full flex items-center justify-center ${
                  callMuted
                    ? 'iphone-glass-btn-danger text-[#fca5a5]'
                    : 'iphone-glass-btn-subtle text-white'
                }`}
              >
                {callMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              {onToggleCallCamera && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCallCamera();
                  }}
                  aria-label={callCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                  className={`iphone-glass-btn w-9 h-9 rounded-full flex items-center justify-center ${
                    callCameraEnabled
                      ? 'iphone-glass-btn-active text-[#9CFC33]'
                      : 'iphone-glass-btn-subtle text-white'
                  }`}
                >
                  {callCameraEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleScreenShare();
                }}
                aria-label={screenSharing ? 'Stop screen share' : 'Share screen'}
                className={`iphone-glass-btn w-9 h-9 rounded-full flex items-center justify-center ${
                  screenSharing
                    ? 'iphone-glass-btn-active text-sky-300'
                    : 'iphone-glass-btn-subtle text-white'
                }`}
              >
                {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
              </button>
              {onExpandCall && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExpandCall();
                  }}
                  aria-label="Open call stage"
                  className="iphone-glass-btn iphone-glass-btn-subtle w-9 h-9 rounded-full text-white flex items-center justify-center"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEndCall();
                }}
                aria-label="End call"
                className="iphone-glass-btn iphone-glass-btn-danger w-9 h-9 rounded-full text-white flex items-center justify-center"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* CONNECTED VOICE CHANNEL (BIGGER LIVE CALL CAPSULE) */}
        {mode === 'voice_channel' && (
          <div data-testid="island-mode-voice-channel" className="w-full px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#309C48] to-[#7c4ba8] flex items-center justify-center shrink-0 ring-2 ring-[#9CFC33]/70 shadow-lg">
                {callCameraEnabled ? (
                  <Video className="w-5 h-5 text-white" />
                ) : screenSharing ? (
                  <Monitor className="w-5 h-5 text-sky-200" />
                ) : (
                  <Phone className="w-5 h-5 text-white" />
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#22c55e] ring-2 ring-[#07150d] animate-pulse" />
              </div>
              <div className="min-w-0 text-left">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9CFC33]">
                  {screenSharing ? 'Presenting Screen' : callCameraEnabled ? 'In Video Call' : 'In Voice Call'}
                </div>
                <div className="text-sm font-bold text-white truncate max-w-[155px] leading-tight mt-0.5">
                  {voiceChannelName}
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#bbf7d0]/85 tabular-nums mt-0.5">
                  <div className="flex items-end gap-[2px] h-3" aria-hidden="true">
                    {[6, 11, 8, 12, 7].map((h, i) => (
                      <span
                        key={i}
                        className={`w-[2.5px] rounded-full bg-[#9CFC33] ${callMuted ? 'opacity-30' : 'animate-pulse'}`}
                        style={{ height: `${callMuted ? 4 : h}px`, animationDelay: `${i * 90}ms` }}
                      />
                    ))}
                  </div>
                  <span>{formatIslandTimer(voiceChannelDuration)}</span>
                  <span className="text-white/40">·</span>
                  <span>
                    {voiceChannelParticipants} {voiceChannelParticipants === 1 ? 'person' : 'people'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCallMute();
                }}
                aria-label={callMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`iphone-glass-btn w-9 h-9 rounded-full flex items-center justify-center ${
                  callMuted
                    ? 'iphone-glass-btn-danger text-[#fca5a5]'
                    : 'iphone-glass-btn-subtle text-white'
                }`}
              >
                {callMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              {onToggleCallCamera && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCallCamera();
                  }}
                  aria-label={callCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                  className={`iphone-glass-btn w-9 h-9 rounded-full flex items-center justify-center ${
                    callCameraEnabled
                      ? 'iphone-glass-btn-active text-[#9CFC33]'
                      : 'iphone-glass-btn-subtle text-white'
                  }`}
                >
                  {callCameraEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleScreenShare();
                }}
                aria-label={screenSharing ? 'Stop screen share' : 'Share screen'}
                className={`iphone-glass-btn w-9 h-9 rounded-full flex items-center justify-center ${
                  screenSharing
                    ? 'iphone-glass-btn-active text-sky-300'
                    : 'iphone-glass-btn-subtle text-white'
                }`}
              >
                {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
              </button>
              {onOpenVoiceChannel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenVoiceChannel();
                  }}
                  aria-label="Open voice channel"
                  className="iphone-glass-btn iphone-glass-btn-subtle w-9 h-9 rounded-full text-white flex items-center justify-center"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}
              {onLeaveVoiceChannel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLeaveVoiceChannel();
                  }}
                  aria-label="Leave voice channel"
                  className="iphone-glass-btn iphone-glass-btn-danger w-9 h-9 rounded-full text-white flex items-center justify-center"
                >
                  <PhoneOff className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* CALL ENDED BRIEF NOTICE */}
        {mode === 'call_ended' && (
          <div data-testid="island-mode-call-ended" className="w-full px-3.5 py-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#dcfce7]/85">Call Ended</span>
            <PhoneOff className="w-3.5 h-3.5 text-[#f87171]" />
          </div>
        )}

        {/* CLICKED / EXPANDED LIQUID GLASS UTILITY PANEL (Charging + Role Badge + Calendar/Date + Time) */}
        {mode === 'expanded' && (
          <div
            data-testid="island-mode-expanded"
            onClick={(e) => e.stopPropagation()}
            className="w-full px-5 py-3 flex items-center justify-between gap-4 cursor-default"
          >
            {/* Left: Charging / Power + Role Status Badge + Liquid Glass DND Pill */}
            <div className="flex flex-col justify-between gap-1.5 min-w-[162px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {battery.charging ? (
                    <BatteryCharging className="w-4 h-4 text-[#9CFC33] shrink-0" />
                  ) : (
                    <Zap className="w-4 h-4 text-[#4ade80] shrink-0" />
                  )}
                  <span className="text-xs font-semibold text-[#eef5ec]">{batteryLabel}</span>
                  <span className="text-xs font-bold text-[#9CFC33] tabular-nums">
                    {battery.level}%
                  </span>
                </div>
                {(roleBadge.kind === 'primary-owner' ||
                  roleBadge.kind === 'permanent-owner' ||
                  roleBadge.kind === 'timed-mod' ||
                  roleBadge.kind === 'legacy-mod') && (
                  <span
                    data-testid="island-role-status-badge"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border whitespace-nowrap ${
                      roleBadge.kind === 'primary-owner' || roleBadge.kind === 'permanent-owner'
                        ? 'bg-amber-500/25 border-amber-300/60 text-[#fde047]'
                        : 'bg-purple-500/25 border-purple-300/60 text-purple-200'
                    }`}
                  >
                    {roleBadge.kind === 'primary-owner' || roleBadge.kind === 'permanent-owner' ? (
                      <Crown className="w-3 h-3" />
                    ) : (
                      <Shield className="w-3 h-3" />
                    )}
                    <span>{roleBadge.label}</span>
                  </span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-black/35 border border-[#86efac]/25 overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4ade80] via-[#22c55e] to-[#9CFC33] transition-all duration-300"
                  style={{ width: `${Math.max(8, battery.level)}%` }}
                />
              </div>
              {adminAbuseStatus && adminAbuseStatus.phase !== 'idle' && (
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#fde047]">
                  <Sparkles className="w-3 h-3 text-fuchsia-300 shrink-0" />
                  <span className="truncate">
                    {adminAbuseStatus.phase === 'active'
                      ? `Admin Abuse · ${formatAbuseCountdown(adminAbuseStatus.remainingMs)} left`
                      : `Abuse @ ${scheduledStartLabel} (in ${formatAbuseCountdown(adminAbuseStatus.startsInMs)})`}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1.5 mt-0.5">
                <button
                  type="button"
                  onClick={onToggleDnd}
                  className={`iphone-glass-btn flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full w-fit ${
                    isDnd
                      ? 'iphone-glass-btn-danger text-[#fecaca]'
                      : 'iphone-glass-btn-subtle text-[#dcfce7]'
                  }`}
                >
                  <BellOff className="w-3 h-3" />
                  <span>{isDnd ? 'Silent On' : 'Do Not Disturb'}</span>
                </button>
              </div>
            </div>

            <div className="h-16 w-px bg-[#86efac]/25 shrink-0" />

            {/* Right: Month + M-S Week Calendar Strip + Live 24h Clock + Liquid Glass Close Pill */}
            <div className="flex items-center gap-3.5 shrink-0">
              <div className="text-left">
                <div className="text-lg font-extrabold text-[#eef5ec] leading-none">
                  {calendar.monthShort}
                </div>
                <div className="text-[10px] font-medium text-[#bbf7d0]/75 mt-1 tabular-nums">
                  {calendar.fullDateLabel}
                </div>
              </div>

              <div className="flex flex-col items-center">
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {calendar.weekDays.map((cell, idx) => (
                    <div key={idx} className="flex flex-col items-center leading-tight">
                      <span
                        className={`text-[8px] font-bold tracking-tight ${
                          cell.isToday
                            ? 'text-[#9CFC33]'
                            : cell.isWeekend
                              ? 'text-[#f87171]'
                              : 'text-[#bbf7d0]/55'
                        }`}
                      >
                        {cell.isToday ? cell.short3 : cell.letter}
                      </span>
                      <span
                        className={`text-[11px] font-bold tabular-nums mt-0.5 ${
                          cell.isToday
                            ? 'text-[#9CFC33]'
                            : cell.isWeekend
                              ? 'text-[#f87171]'
                              : 'text-[#eef5ec]/90'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-1 text-base font-extrabold text-[#eef5ec] tracking-wide tabular-nums leading-none">
                  {calendar.time24}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse Dynamic Island"
                className="ios-liquid-pill w-7 h-7 rounded-full text-[#dcfce7] hover:text-white flex items-center justify-center shrink-0 self-start"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </DynamicIslandShell>
    </div>
  );
}
