import type { ReactNode } from 'react';
import { Compass, ShieldCheck } from 'lucide-react';

export interface ChatBubbleProps {
  role: 'user' | 'assistant';
  children: ReactNode;
  badgeLabel?: string;
  isVirtualCA?: boolean;
  timestamp?: string;
  className?: string;
}

export function ChatBubble({
  role,
  children,
  badgeLabel,
  isVirtualCA = false,
  timestamp,
  className = '',
}: ChatBubbleProps) {
  const isUser = role === 'user';

  if (isUser) {
    return (
      <div className={`flex justify-end ${className}`}>
        <div className="max-w-[85%] sm:max-w-[75%]">
          <div className="rounded-[20px] rounded-br-md bg-[#1B6970] px-4 py-3 text-sm leading-relaxed text-white shadow-xs">
            {children}
          </div>
          {timestamp && (
            <p className="mt-1 text-right text-[11px] text-[#526061]">{timestamp}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-start gap-2.5 ${className}`}>
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
          isVirtualCA
            ? 'bg-[#E7F6EE] text-[#176B45]'
            : 'bg-[#E8F3F4] text-[#1B6970]'
        }`}
        aria-hidden="true"
      >
        {isVirtualCA ? (
          <ShieldCheck className="h-4 w-4" />
        ) : (
          <Compass className="h-4 w-4" />
        )}
      </div>
      <div className="min-w-0 max-w-[88%] flex-1 sm:max-w-[82%]">
        {badgeLabel && (
          <span
            className={`mb-1 inline-block text-[11px] font-semibold uppercase tracking-wide ${
              isVirtualCA ? 'text-[#176B45]' : 'text-[#1B6970]'
            }`}
          >
            {badgeLabel}
          </span>
        )}
        <div
          className={`rounded-[20px] rounded-tl-md border px-4 py-3 text-sm leading-relaxed text-[#1E2A2B] ${
            isVirtualCA
              ? 'border-[#BCE2CD] bg-[#E7F6EE]/55'
              : 'border-[#DCE7E7] bg-[#EEF6F6]'
          }`}
        >
          {children}
        </div>
        {timestamp && (
          <p className="mt-1 text-[11px] text-[#526061]">{timestamp}</p>
        )}
      </div>
    </div>
  );
}

export function TypingDots({ label = 'Co-pilot is thinking' }: { label?: string }) {
  return (
    <div
      className="flex items-center gap-1.5 py-1"
      role="status"
      aria-label={label}
    >
      <span className="pp-typing-dot h-2 w-2 rounded-full bg-[#1B6970]" />
      <span className="pp-typing-dot h-2 w-2 rounded-full bg-[#1B6970]" />
      <span className="pp-typing-dot h-2 w-2 rounded-full bg-[#1B6970]" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
