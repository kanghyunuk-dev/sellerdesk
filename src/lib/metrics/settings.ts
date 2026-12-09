import type { Settings } from '@/types';
import { formatInt } from '@/lib/format';

export const DEFAULT_SETTINGS: Settings = {
  fx_krw_per_usd: 1_400,
  safety_days: 14,
  target_days: 60,
};

export const SETTING_LIMITS: Readonly<Record<keyof Settings, { min: number; max: number; integer: boolean }>> = {
  fx_krw_per_usd: { min: 500, max: 3_000, integer: false },
  safety_days: { min: 0, max: 90, integer: true },
  target_days: { min: 7, max: 180, integer: true },
};

export function validateSettings(settings: Settings): string | null {
  for (const key of Object.keys(SETTING_LIMITS) as (keyof Settings)[]) {
    const { min, max, integer } = SETTING_LIMITS[key];
    const value = settings[key];

    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max
      || (integer && !Number.isInteger(value))) {
      return `${formatInt(min)}~${formatInt(max)} 사이의 ${integer ? '정수' : '숫자'}를 입력해 주세요`;
    }
  }

  return null;
}
