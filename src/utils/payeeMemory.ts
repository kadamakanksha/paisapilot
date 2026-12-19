import {
  CASH_EXPENSE_CATEGORIES,
  normalizePayeeKey,
  type PayeeRuleMap,
  type ReviewCategoryKey,
} from '@shared/smart-categories';

export const PAYEE_MEMORY_STORAGE_KEY = 'paisapilot_payee_rules_v1';

const VALID_CATEGORIES: ReadonlySet<string> = new Set(CASH_EXPENSE_CATEGORIES);
const MAX_STORED_RULES = 500;

interface StoredPayloadV1 {
  version: 1;
  rules: PayeeRuleMap;
  updatedAt?: string;
}

function sanitizeRules(raw: unknown): PayeeRuleMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {};
  }
  const obj = raw as Record<string, unknown>;
  const source =
    typeof obj.rules === 'object' && obj.rules !== null && !Array.isArray(obj.rules)
      ? (obj.rules as Record<string, unknown>)
      : obj;

  const clean: PayeeRuleMap = {};
  let count = 0;
  for (const [k, v] of Object.entries(source)) {
    if (count >= MAX_STORED_RULES) break;
    const normalized = normalizePayeeKey(k);
    if (!normalized) continue;
    if (typeof v === 'string' && VALID_CATEGORIES.has(v)) {
      clean[normalized] = v as ReviewCategoryKey;
      count += 1;
    }
  }
  return clean;
}

/**
 * Loads user-confirmed payee/VPA -> category mappings from localStorage.
 * Safe in SSR, tests, and restricted private browsing environments.
 */
export function loadStoredPayeeRules(): PayeeRuleMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(PAYEE_MEMORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeRules(parsed);
  } catch {
    return {};
  }
}

/**
 * Persists user-confirmed payee/VPA -> category mappings to localStorage
 * under `paisapilot_payee_rules_v1`.
 */
export function saveStoredPayeeRules(rules: PayeeRuleMap): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = sanitizeRules(rules);
    const payload: StoredPayloadV1 = {
      version: 1,
      rules: clean,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(PAYEE_MEMORY_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private mode errors gracefully.
  }
}

/**
 * Removes saved merchant memory mappings from localStorage.
 */
export function clearStoredPayeeRules(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(PAYEE_MEMORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}
