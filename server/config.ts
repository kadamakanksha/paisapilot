import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Free-tier Gemini Flash models only. Paid-only models are intentionally disallowed.
 */
export const FREE_TIER_FLASH_MODEL = 'gemini-4-hydrogen' as const;
export const FREE_TIER_FLASH_LITE_MODEL = 'gemini-3.5-flash-lite' as const;
export const DEFAULT_SERVER_PORT = 3000;
export const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

const PLACEHOLDER_API_KEYS: ReadonlySet<string> = new Set([
  '',
  'MY_GEMINI_API_KEY',
  'PLACEHOLDER_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'YOUR_API_KEY',
  'INSERT_API_KEY',
  'TODO',
  'UNDEFINED',
  'NULL',
]);

export interface ServerConfig {
  port: number;
  host: string;
  modelName: typeof FREE_TIER_FLASH_LITE_MODEL;
  apiKey: string | null;
  hasApiKey: boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

function isValidApiKey(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (trimmed.length <= 8) return false;
  return !PLACEHOLDER_API_KEYS.has(trimmed) && !PLACEHOLDER_API_KEYS.has(trimmed.toUpperCase());
}

function parseDotEnvFile(filePath: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!fs.existsSync(filePath)) return result;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      result[key] = val;
    }
  } catch {
    // Ignore unreadable .env
  }
  return result;
}

export function resolveRuntimeApiKey(
  envSource: Record<string, string | undefined> = process.env
): string | null {
  const candidates = [envSource.GEMINI_API_KEY, process.env.GEMINI_API_KEY];
  for (const candidate of candidates) {
    if (isValidApiKey(candidate)) {
      return candidate.trim();
    }
  }
  return null;
}

export function loadServerConfig(): ServerConfig {
  const appEnv = parseDotEnvFile(path.join(APP_ROOT, '.env'));
  const merged: Record<string, string | undefined> = {
    ...appEnv,
    ...process.env,
  };

  const apiKey = resolveRuntimeApiKey(merged);
  const rawPort = Number(merged.PORT ?? DEFAULT_SERVER_PORT);
  const port = Number.isInteger(rawPort) && rawPort > 0 ? rawPort : DEFAULT_SERVER_PORT;
  const host = (merged.HOST ?? '0.0.0.0').trim() || '0.0.0.0';

  return {
    port,
    host,
    modelName: FREE_TIER_FLASH_LITE_MODEL,
    apiKey,
    hasApiKey: apiKey !== null,
  };
}
