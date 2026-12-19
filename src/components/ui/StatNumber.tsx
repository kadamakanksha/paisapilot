import { useEffect, useRef, useState } from 'react';
import { formatINR, formatSignedINR } from '@shared/format';

export interface StatNumberProps {
  value: number;
  /** Render as INR currency (default) or plain formatted integer/percent. */
  format?: 'inr' | 'percent' | 'number';
  signed?: boolean;
  decimals?: number;
  /** Animate count-up once on mount, respecting prefers-reduced-motion. */
  animate?: boolean;
  durationMs?: number;
  className?: string;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  return reduced;
}

export function StatNumber({
  value,
  format = 'inr',
  signed = false,
  decimals = 0,
  animate = false,
  durationMs = 650,
  className = '',
}: StatNumberProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(
    animate && !reducedMotion ? 0 : value,
  );
  const animatedOnceRef = useRef(false);

  useEffect(() => {
    if (!animate || reducedMotion || animatedOnceRef.current) {
      setDisplayValue(value);
      return;
    }

    animatedOnceRef.current = true;
    const start = performance.now();
    const from = 0;
    const to = value;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(from + (to - from) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(to);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animate, durationMs, reducedMotion, value]);

  const formatted = (() => {
    if (format === 'inr') {
      const rounded = Math.round(displayValue);
      return signed ? formatSignedINR(rounded, 'whole') : formatINR(rounded, 'whole');
    }
    if (format === 'percent') {
      return `${displayValue.toFixed(decimals)}%`;
    }
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: decimals,
      minimumFractionDigits: decimals,
    }).format(displayValue);
  })();

  return <span className={`tabular-nums ${className}`}>{formatted}</span>;
}
