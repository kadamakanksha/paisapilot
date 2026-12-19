export type UserMode = 'single_salaried' | 'couple' | 'family' | 'freelancer' | 'business';

export const USER_MODES: readonly UserMode[] = [
  'single_salaried',
  'couple',
  'family',
  'freelancer',
  'business',
] as const;

export const DEFAULT_USER_MODE: UserMode = 'single_salaried';

const USER_MODE_SET: ReadonlySet<string> = new Set(USER_MODES);

export function isValidUserMode(val: unknown): val is UserMode {
  return typeof val === 'string' && USER_MODE_SET.has(val);
}
