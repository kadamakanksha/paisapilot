import type { CategoryId } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

export function getDisplayCategoryLabel(key: string, copy: CopyDictionary): string {
  switch (key) {
    case 'small_daily':
      return copy.extraCategories.small_daily;
    case 'auto_travel':
      return copy.extraCategories.auto_travel;
    case 'snacks_chai':
      return copy.extraCategories.snacks_chai;
    case 'rent':
      return copy.extraCategories.rent;
    case 'friends_family':
      return copy.extraCategories.friends_family;
    default:
      if (key in copy.categories) {
        return copy.categories[key as CategoryId];
      }
      return copy.categories.other;
  }
}

export const TREND_STACK_COLORS: Record<string, string> = {
  housing: '#0f4c52',
  rent: '#0f4c52',
  groceries: '#1b6970',
  food_delivery: '#d97706',
  dining: '#ea580c',
  snacks_chai: '#ea580c',
  small_daily: '#2b9ca5',
  transport: '#0284c7',
  auto_travel: '#0284c7',
  bills: '#475569',
  shopping: '#4f46e5',
  subscriptions: '#e11d48',
  health: '#059669',
  cash: '#64748b',
  friends_family: '#0e7490',
  other: '#94a3b8',
};

const FALLBACK_STACK_COLORS = ['#1b6970', '#0284c7', '#d97706', '#059669', '#4f46e5', '#64748b'];

export function getTrendCategoryColor(key: string, index = 0): string {
  return TREND_STACK_COLORS[key] ?? FALLBACK_STACK_COLORS[index % FALLBACK_STACK_COLORS.length]!;
}
