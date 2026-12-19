import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant =
  | 'default'
  | 'hero'
  | 'muted'
  | 'warning'
  | 'positive'
  | 'interactive';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default:
    'bg-[#FFFFFF] border border-[#DCE7E7] shadow-[var(--shadow-card)]',
  hero:
    'bg-[#FFFFFF] border border-[#DCE7E7] shadow-[var(--shadow-hero)]',
  muted:
    'bg-[#EEF6F6] border border-[#DCE7E7]',
  warning:
    'bg-[#FFEDE5] border border-[#F2C7B3]',
  positive:
    'bg-[#E7F6EE] border border-[#BCE2CD]',
  interactive:
    'bg-[#FFFFFF] border border-[#DCE7E7] shadow-[var(--shadow-card)] transition-all duration-200 hover:border-[#B8CECF] hover:shadow-[var(--shadow-card-hover)]',
};

const PADDING_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function Card({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-[20px] ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
