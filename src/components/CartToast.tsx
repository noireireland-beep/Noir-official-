import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { ARCHIVE_SPECS, COLORWAYS } from '../utils/archive-data';
import { CartColorway } from '../utils/cartSelection';

export interface CartToastData {
  id: number;
  colorway: CartColorway;
  size: string;
  itemQuantity: number;
  totalCount: number;
  maxReached: boolean;
}

interface CartToastProps {
  toast: CartToastData | null;
  onDismiss: () => void;
  onOpenBag: () => void;
  durationMs?: number;
}

export const CartToast: React.FC<CartToastProps> = ({
  toast,
  onDismiss,
  onOpenBag,
  durationMs = 4200,
}) => {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!toast || isPaused) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, isPaused, durationMs, onDismiss]);

  useEffect(() => {
    setIsPaused(false);
  }, [toast?.id]);

  if (!toast || typeof document === 'undefined') return null;

  const isBlue = toast.colorway === 'blue-charcoal';
  const theme = COLORWAYS[toast.colorway];
  const formattedTotal = String(toast.totalCount).padStart(2, '0');

  return createPortal(
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-4 right-3 left-3 sm:left-auto sm:bottom-6 sm:right-6 z-[1050] pointer-events-none flex justify-center sm:justify-end"
    >
      <div
        key={toast.id}
        role="status"
        data-testid="cart-toast"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        className="pointer-events-auto relative w-full sm:w-[372px] border shadow-[0_18px_48px_rgba(0,0,0,0.68)] overflow-hidden animate-fadeIn backdrop-blur-md"
        style={{
          backgroundColor: isBlue ? 'rgba(20, 30, 40, 0.96)' : 'rgba(21, 21, 20, 0.96)',
          borderColor: isBlue ? 'rgba(143, 169, 196, 0.45)' : 'rgba(214, 204, 186, 0.32)',
          color: isBlue ? '#F0F2F4' : '#F5EFEB',
        }}
      >
        <div className="px-3.5 py-3 space-y-2">
          {/* Header status strip */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[10px] font-mono-archive uppercase tracking-[0.2em]">
              <span
                className="w-4 h-4 flex items-center justify-center rounded-full shrink-0"
                style={{
                  backgroundColor: isBlue ? 'rgba(143, 169, 196, 0.2)' : 'rgba(16, 185, 129, 0.16)',
                  color: isBlue ? '#8FA9C4' : '#34d399',
                }}
              >
                <Check className="w-2.5 h-2.5" strokeWidth={2.75} aria-hidden="true" />
              </span>
              <span
                className="font-semibold"
                style={{ color: isBlue ? '#A8C2DC' : '#D6CCBA' }}
              >
                {toast.maxReached ? 'ALLOCATION CAP REACHED' : 'ADDED TO SELECTION'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className="text-[10px] font-mono-archive tabular-nums font-bold px-1.5 py-0.5 border"
                style={{
                  borderColor: isBlue ? 'rgba(143, 169, 196, 0.3)' : 'rgba(214, 204, 186, 0.22)',
                  color: isBlue ? '#F0F2F4' : '#D6CCBA',
                }}
              >
                [ {formattedTotal} ]
              </span>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss cart notification"
                className="w-6 h-6 flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer transition-opacity"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Item details */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-3.5 h-3.5 border shrink-0"
                style={{
                  backgroundColor: isBlue ? '#3A4E63' : '#232120',
                  borderColor: isBlue ? '#8FA9C4' : 'rgba(214, 204, 186, 0.5)',
                }}
              />
              <div className="min-w-0">
                <p className="font-serif-editorial text-sm sm:text-[15px] leading-tight truncate text-white">
                  {theme.name} — Size {toast.size}
                </p>
                <p
                  className="text-[10px] font-mono-archive uppercase tracking-[0.14em] mt-0.5 tabular-nums"
                  style={{ color: isBlue ? '#BBC6D0' : 'rgba(214, 204, 186, 0.75)' }}
                >
                  {toast.maxReached
                    ? `Max 5 sets per variant · Qty ${toast.itemQuantity}`
                    : `Qty ${toast.itemQuantity} in selection · €${ARCHIVE_SPECS.priceEur}`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onDismiss();
                onOpenBag();
              }}
              className="shrink-0 px-3 py-1.5 text-[10px] font-mono-archive uppercase tracking-[0.18em] font-bold border cursor-pointer transition-all hover:brightness-110 whitespace-nowrap"
              style={{
                backgroundColor: isBlue ? '#8FA9C4' : '#F5EFEB',
                borderColor: isBlue ? '#8FA9C4' : '#F5EFEB',
                color: isBlue ? '#111820' : '#161616',
              }}
            >
              View Bag →
            </button>
          </div>
        </div>

        {/* Auto-dismiss progress hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-white/10 overflow-hidden"
        >
          <div
            className="h-full w-full origin-left"
            style={{
              backgroundColor: isBlue ? '#8FA9C4' : '#D6CCBA',
              animation: `toastShrink ${durationMs}ms linear forwards`,
              animationPlayState: isPaused ? 'paused' : 'running',
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};
