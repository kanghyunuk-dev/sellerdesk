'use client';

import { useId, useState, type JSX } from 'react';
import { useData } from '@/components/DataProvider';
import { formatInt } from '@/lib/format';
import { DEFAULT_SETTINGS, SETTING_LIMITS } from '@/lib/metrics/settings';
import type { Settings } from '@/types';

const fields = [
  { name: 'fx_krw_per_usd', label: '환율($1당)', unit: '원' },
  { name: 'safety_days', label: '안전재고', unit: '일' },
  { name: 'target_days', label: '목표 보유일', unit: '일' },
] as const satisfies ReadonlyArray<{ name: keyof Settings; label: string; unit: string }>;

type Draft = { savedValue: number; text: string; error: string | null };

function SettingsField({ field, value, onCommit }: {
  field: (typeof fields)[number];
  value: number;
  onCommit: (value: number) => string | null;
}): JSX.Element {
  const inputId = useId();
  const helpId = `${inputId}-help`;
  const [draft, setDraft] = useState<Draft>({ savedValue: value, text: String(value), error: null });
  if (draft.savedValue !== value) {
    setDraft({ savedValue: value, text: String(value), error: null });
  }

  const { name, label, unit } = field;
  const { min, max } = SETTING_LIMITS[name];
  const help = `기본값 ${formatInt(DEFAULT_SETTINGS[name])} · 범위 ${formatInt(min)}~${formatInt(max)}`;
  const { error } = draft;

  function commit(text: string) {
    const stripped = text.replaceAll(',', '').trim();
    const parsed = stripped === '' ? NaN : Number(stripped);
    const error = parsed === value ? null : onCommit(parsed);
    setDraft({ savedValue: value, text, error });
  }

  return (
    <div className="space-y-1">
      <label htmlFor={inputId} className="text-sm text-neutral-700">{label}</label>
      <div className="flex items-center gap-2">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
          value={draft.text}
          aria-describedby={helpId}
          aria-invalid={error === null ? undefined : true}
          onChange={(event) => setDraft({ ...draft, text: event.currentTarget.value })}
          onBlur={(event) => commit(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              commit(event.currentTarget.value);
            }
          }}
        />
        <span className="shrink-0 text-sm text-neutral-500">{unit}</span>
      </div>
      {error === null ? (
        <p id={helpId} className="text-xs text-neutral-500">{help}</p>
      ) : (
        <p id={helpId} className="text-xs text-red-700" role="alert">{error}</p>
      )}
    </div>
  );
}

export function SettingsForm(): JSX.Element {
  const { settings, updateSettings, mode } = useData();

  return (
    <div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {fields.map((field) => (
          <SettingsField
            key={`${mode}-${field.name}`}
            field={field}
            value={settings[field.name]}
            onCommit={(value) => updateSettings({ ...settings, [field.name]: value })}
          />
        ))}
      </div>
      {mode === 'sample' && (
        <p className="mt-3 text-sm text-neutral-500">샘플 데이터에서는 설정을 저장하지 않습니다.</p>
      )}
    </div>
  );
}
