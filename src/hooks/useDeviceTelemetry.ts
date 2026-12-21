import { useState, useEffect, useRef } from 'react';
import type { BatteryTelemetry } from '@/lib/dynamicIsland';

interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  level: number;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export function useDeviceTelemetry() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [battery, setBattery] = useState<BatteryTelemetry>({
    level: 100,
    charging: false,
    supported: false,
  });
  const [chargingNoticeActive, setChargingNoticeActive] = useState(false);

  const prevChargingRef = useRef<boolean | null>(null);
  const chargingTimerRef = useRef<number | null>(null);

  // Live clock tick
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Battery Status API listener (graceful fallback if unavailable)
  useEffect(() => {
    let active = true;
    let manager: BatteryManagerLike | null = null;

    const triggerChargingNotice = () => {
      setChargingNoticeActive(true);
      if (chargingTimerRef.current) window.clearTimeout(chargingTimerRef.current);
      chargingTimerRef.current = window.setTimeout(() => {
        setChargingNoticeActive(false);
      }, 3600);
    };

    const syncBattery = (bm: BatteryManagerLike) => {
      if (!active) return;
      const pct = Math.max(0, Math.min(100, Math.round((bm.level ?? 1) * 100)));
      const nextCharging = Boolean(bm.charging);
      if (prevChargingRef.current === false && nextCharging) {
        triggerChargingNotice();
      }
      prevChargingRef.current = nextCharging;
      setBattery({ level: pct, charging: nextCharging, supported: true });
    };

    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };

    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((bm) => {
          if (!active || !bm) return;
          manager = bm;
          prevChargingRef.current = Boolean(bm.charging);
          syncBattery(bm);
          const onUpdate = () => syncBattery(bm);
          bm.addEventListener('levelchange', onUpdate);
          bm.addEventListener('chargingchange', onUpdate);
          (bm as unknown as { __cleanup?: () => void }).__cleanup = () => {
            bm.removeEventListener('levelchange', onUpdate);
            bm.removeEventListener('chargingchange', onUpdate);
          };
        })
        .catch(() => {
          // Safe fallback if browser blocks Battery API
        });
    }

    return () => {
      active = false;
      if (chargingTimerRef.current) window.clearTimeout(chargingTimerRef.current);
      const cleanup = (manager as unknown as { __cleanup?: () => void } | null)?.__cleanup;
      if (cleanup) cleanup();
    };
  }, []);

  return {
    now,
    battery,
    chargingNoticeActive,
  };
}
