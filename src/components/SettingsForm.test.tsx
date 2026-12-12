// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { useData, type DataContextValue } from '@/components/DataProvider';
import { DEFAULT_SETTINGS } from '@/lib/metrics/settings';
import { SettingsForm } from './SettingsForm';

vi.mock('@/components/DataProvider');

const updateSettings = vi.fn<DataContextValue['updateSettings']>();
const userData: DataContextValue = {
  ready: true,
  mode: 'user',
  dataset: null,
  settings: DEFAULT_SETTINGS,
  model: null,
  upload: async () => [],
  updateSettings,
  reset: async () => {},
  storageError: false,
  loadError: false,
  aiComment: null,
  setAiComment: () => {},
};

const exchangeHelp = '기본값 1,400 · 범위 500~3,000';
const safetyHelp = '기본값 14 · 범위 0~90';
const targetHelp = '기본값 60 · 범위 7~180';
const exchangeError = '500~3,000 사이의 숫자를 입력해 주세요';
const sampleNotice = '샘플 데이터에서는 설정을 저장하지 않습니다.';

beforeEach(() => {
  updateSettings.mockReset().mockReturnValue(null);
  vi.mocked(useData).mockReturnValue(userData);
});

it('설정 칸 3개에 라벨, 기본값과 도움말을 표시한다', () => {
  render(<SettingsForm />);

  for (const [label, value, help] of [
    ['환율($1당)', '1400', exchangeHelp],
    ['안전재고', '14', safetyHelp],
    ['목표 보유일', '60', targetHelp],
  ]) {
    const input = screen.getByRole('textbox', { name: label });
    expect(input).toHaveValue(value);
    expect(input).toHaveAccessibleDescription(help);
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByText(help)).toBeVisible();
  }
  expect(screen.queryByText(sampleNotice)).not.toBeInTheDocument();
});

it('좁은 화면에서 설정 칸을 1열로 배치한다', () => {
  render(<SettingsForm />);

  const grid = screen.getByRole('textbox', { name: '환율($1당)' }).closest('.grid');
  expect(grid).toHaveClass('grid-cols-1', 'md:grid-cols-3');
});

it('입력 중에는 반영하지 않고 Enter에서 환율을 한 번 반영한다', async () => {
  const user = userEvent.setup();
  render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '환율($1당)' });

  await user.clear(input);
  await user.type(input, '2000');
  expect(updateSettings).not.toHaveBeenCalled();

  await user.keyboard('{Enter}');
  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ ...DEFAULT_SETTINGS, fx_krw_per_usd: 2000 });
});

it('칸 밖을 누르면 공백과 쉼표를 지우고 소수 환율을 반영한다', async () => {
  const user = userEvent.setup();
  render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '환율($1당)' });

  await user.clear(input);
  await user.type(input, ' 2,000.5 ');
  await user.click(screen.getByRole('textbox', { name: '안전재고' }));

  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ ...DEFAULT_SETTINGS, fx_krw_per_usd: 2000.5 });
});

it('수정한 칸에만 제공받은 사유를 표시하고 입력 글자를 유지한다', async () => {
  const user = userEvent.setup();
  updateSettings.mockReturnValue(exchangeError);
  render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '환율($1당)' });

  await user.clear(input);
  await user.type(input, '100{Enter}');

  expect(screen.getByRole('alert')).toHaveTextContent(exchangeError);
  expect(screen.getByRole('alert')).toHaveClass('text-xs', 'text-red-700');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription(exchangeError);
  expect(input).toHaveValue('100');
  expect(screen.queryByText(exchangeHelp)).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '안전재고' })).toHaveAccessibleDescription(safetyHelp);
  expect(screen.getByRole('textbox', { name: '목표 보유일' })).toHaveAccessibleDescription(targetHelp);

  updateSettings.mockReturnValue(null);
  await user.clear(input);
  await user.type(input, '2000{Enter}');

  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(input).not.toHaveAttribute('aria-invalid');
  expect(input).toHaveAccessibleDescription(exchangeHelp);
});

it.each(['', ' , , '])('안전재고의 편집값 %j에 숫자가 없으면 NaN을 전달한다', async (text) => {
  const user = userEvent.setup();
  render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '안전재고' });

  await user.clear(input);
  await user.type(input, `${text}{Enter}`);

  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ ...DEFAULT_SETTINGS, safety_days: NaN });
});

it('쉼표를 포함해도 기존 값과 같으면 설정 호출 없이 오류만 지운다', async () => {
  const user = userEvent.setup();
  updateSettings.mockReturnValueOnce(exchangeError);
  render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '환율($1당)' });

  await user.clear(input);
  await user.type(input, '100{Enter}');
  expect(screen.getByRole('alert')).toBeInTheDocument();
  updateSettings.mockClear();

  await user.clear(input);
  await user.type(input, '1,400{Enter}');

  expect(updateSettings).not.toHaveBeenCalled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(input).toHaveValue('1,400');
  expect(input).toHaveAccessibleDescription(exchangeHelp);
});

it('샘플 모드에서 설정 저장 안내를 표시한다', () => {
  vi.mocked(useData).mockReturnValue({ ...userData, mode: 'sample' });
  render(<SettingsForm />);

  expect(screen.getByText(sampleNotice)).toBeVisible();
});

it('외부의 새 설정 값으로 칸을 갱신하고 오류를 지운다', async () => {
  const user = userEvent.setup();
  updateSettings.mockReturnValue(exchangeError);
  const { rerender } = render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '환율($1당)' });
  await user.clear(input);
  await user.type(input, '100{Enter}');
  expect(screen.getByRole('alert')).toBeInTheDocument();

  vi.mocked(useData).mockReturnValue({
    ...userData,
    settings: { fx_krw_per_usd: 2000, safety_days: 30, target_days: 45 },
  });
  rerender(<SettingsForm />);

  expect(screen.getByRole('textbox', { name: '환율($1당)' })).toHaveValue('2000');
  expect(screen.getByRole('textbox', { name: '안전재고' })).toHaveValue('30');
  expect(screen.getByRole('textbox', { name: '목표 보유일' })).toHaveValue('45');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('같은 기본값으로 샘플 모드에 돌아와도 입력 글자와 오류를 초기화한다', async () => {
  const user = userEvent.setup();
  updateSettings.mockReturnValue(exchangeError);
  const { rerender } = render(<SettingsForm />);
  const input = screen.getByRole('textbox', { name: '환율($1당)' });
  await user.clear(input);
  await user.type(input, '100{Enter}');
  expect(screen.getByRole('alert')).toBeInTheDocument();

  vi.mocked(useData).mockReturnValue({ ...userData, mode: 'sample' });
  rerender(<SettingsForm />);

  expect(screen.getByRole('textbox', { name: '환율($1당)' })).toHaveValue('1400');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
