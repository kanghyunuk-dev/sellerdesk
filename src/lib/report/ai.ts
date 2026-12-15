import {
  DASH, formatChangeArrow, formatDays, formatDecimal1, formatInt, formatKrw,
  formatPercent, formatShortDate, formatUsd, formatWeek,
} from '@/lib/format';
import { addDays } from '@/lib/metrics/period';
import { compareText, reliesOnInbound, stockoutGapDays } from '@/lib/metrics/reorder';
import { changeRate } from '@/lib/metrics/sku';
import type { AiAction, AiInput, ReorderRow, SkuRow, TrendPoint, WeeklyReport } from '@/types';

const MAX_AI_MOVERS = 5;
const MAX_AI_ACTIONS = 3;
const MAX_TREND_WEEKS = 6;
const NUMBERED_LINE_PREFIX = /^\d+[.)] /;
const NO_PREVIOUS_DATA = '전주 데이터 없음';
const NO_LEAD_TIME = '리드타임 없음';

function percentChange(change: number | null | undefined, points = false): string {
  const formatted = formatChangeArrow(change, { points });
  if (formatted === null) return DASH;
  if (formatted.direction === null) return '변화 없음';

  const [increase, decrease] = points ? ['상승', '하락'] : ['증가', '감소'];
  return `${formatted.magnitude} ${formatted.direction === 'increase' ? increase : decrease}`;
}

function krwChange(changeKrw: number): string {
  const magnitude = formatKrw(Math.abs(changeKrw));
  if (magnitude === DASH) return DASH;
  if (magnitude === '0원') return '변화 없음';
  return `${magnitude} ${changeKrw > 0 ? '증가' : '감소'}`;
}

function channelProfitChange(currentKrw: number | null = 0, previousKrw: number | null = 0): string {
  return currentKrw === null || previousKrw === null ? DASH : krwChange(currentKrw - previousKrw);
}

function moneyKpi(
  label: AiInput['kpis'][number]['label'],
  currentKrw: number | null,
  previousKrw: number | null | undefined,
  change: number | null | undefined,
): AiInput['kpis'][number] {
  return {
    label,
    current: formatKrw(currentKrw),
    previous: previousKrw === undefined ? NO_PREVIOUS_DATA : formatKrw(previousKrw),
    change: percentChange(change),
  };
}

function kpiRows(report: WeeklyReport): AiInput['kpis'] {
  const { current, previous } = report;
  const change = previous === null ? null : report.change;
  return [
    moneyKpi('매출', current.revenue_krw, previous?.revenue_krw, change?.revenue_krw),
    moneyKpi('아마존 매출', current.amazon_revenue_krw, previous?.amazon_revenue_krw,
      changeRate(current.amazon_revenue_krw, previous?.amazon_revenue_krw ?? null)),
    moneyKpi('쿠팡 매출', current.coupang_revenue_krw, previous?.coupang_revenue_krw,
      changeRate(current.coupang_revenue_krw, previous?.coupang_revenue_krw ?? null)),
    moneyKpi('순이익', current.profit_krw, previous?.profit_krw, change?.profit_krw),
    {
      label: '마진율',
      current: formatPercent(current.margin),
      previous: previous === null ? NO_PREVIOUS_DATA : formatPercent(previous.margin),
      change: percentChange(change?.margin_pp, true),
    },
    moneyKpi('광고비', current.ad_spend_krw, previous?.ad_spend_krw, change?.ad_spend_krw),
  ];
}

function moversOf(report: WeeklyReport, previousBySku: ReadonlyMap<string, SkuRow>): AiInput['movers'] {
  if (report.previous === null) return [];

  const currentBySku = new Map(report.sku_rows.map((row) => [row.sku, row]));
  const skus = new Set([...currentBySku.keys(), ...previousBySku.keys()]);
  const movers = [];
  for (const sku of skus) {
    const current = currentBySku.get(sku);
    const previous = previousBySku.get(sku);
    const profitKrw = current === undefined ? 0 : current.profit_krw;
    const previousProfitKrw = previous === undefined ? 0 : previous.profit_krw;
    if (profitKrw === null || previousProfitKrw === null || profitKrw === previousProfitKrw) continue;

    movers.push({ sku, current, previous, profitKrw, previousProfitKrw, profitChangeKrw: profitKrw - previousProfitKrw });
  }

  return movers
    .sort((a, b) => Math.abs(b.profitChangeKrw) - Math.abs(a.profitChangeKrw) || compareText(a.sku, b.sku))
    .slice(0, MAX_AI_MOVERS)
    .map(({ sku, current, previous, profitKrw, previousProfitKrw, profitChangeKrw }) => {
      const revenueKrw = current?.revenue_krw ?? 0;
      const previousRevenueKrw = previous?.revenue_krw ?? 0;

      return {
        sku,
        profit_change: krwChange(profitChangeKrw),
        revenue: formatKrw(revenueKrw),
        prev_revenue: formatKrw(previousRevenueKrw),
        revenue_change: percentChange(changeRate(revenueKrw, previousRevenueKrw)),
        profit: formatKrw(profitKrw),
        prev_profit: formatKrw(previousProfitKrw),
        margin: formatPercent(current?.margin),
        prev_margin: formatPercent(previous?.margin),
        amazon_revenue: formatKrw(current?.amazon_revenue_krw ?? 0),
        coupang_revenue: formatKrw(current === undefined ? 0 : current.coupang_revenue_krw),
        ad_spend: formatUsd(current?.ad_spend_usd ?? 0),
        prev_ad_spend: formatUsd(previous?.ad_spend_usd ?? 0),
        acos: formatPercent(current?.acos),
        break_even_acos: formatPercent(current?.break_even_acos),
        amazon_profit_change: channelProfitChange(current?.amazon_profit_krw, previous?.amazon_profit_krw),
        coupang_profit_change: channelProfitChange(current?.coupang_profit_krw, previous?.coupang_profit_krw),
      };
    });
}

function stockoutOutlook(row: ReorderRow): string {
  if (row.lead_time_days === null) return NO_LEAD_TIME;
  const gapDays = stockoutGapDays(row);
  if (gapDays === null) return DASH;
  if (row.status === 'stockout' && row.lead_time_days === 0) return '지금 품절';

  const needsInbound = reliesOnInbound(row);
  if (gapDays > 0) {
    const premise = needsInbound ? '입고 예정 재고가 제때 들어오고 바로 발주해도' : '바로 발주해도';
    return `${premise} 약 ${formatInt(gapDays)}일간 품절`;
  }
  return needsInbound
    ? '입고 예정 재고가 제때 오면 품절 전 입고'
    : '바로 발주하면 품절 전 입고';
}

function adLossKrw({ ad_spend_krw: spendKrw, acos, break_even_acos: breakEvenAcos }: SkuRow): number | null {
  if (acos === null) return spendKrw;
  if (breakEvenAcos === null || acos === 0) return null;
  return spendKrw * (1 - breakEvenAcos / acos);
}

function actionsOf(report: WeeklyReport, previousBySku: ReadonlyMap<string, SkuRow>): AiAction[] {
  const reorder = report.reorder.slice(0, MAX_AI_ACTIONS);
  const adLoss = report.ad_loss.slice(0, MAX_AI_ACTIONS - reorder.length);
  const overdue = report.overdue.slice(0, MAX_AI_ACTIONS - reorder.length - adLoss.length);

  return [
    ...reorder.map<AiAction>((row) => ({
      kind: '발주',
      sku: row.sku,
      status: row.status === 'stockout' ? '품절' : '품절 위험',
      available: formatInt(row.available),
      inbound: formatInt(row.inbound),
      daily_demand: formatDecimal1(row.daily_demand),
      days_of_cover: formatDays(row.days_of_cover),
      lead_time: row.lead_time_days === null ? NO_LEAD_TIME : formatDays(row.lead_time_days),
      suggested_qty: formatInt(row.suggested_qty),
      stockout_outlook: stockoutOutlook(row),
    })),
    ...adLoss.map<AiAction>((row) => {
      const previous = previousBySku.get(row.sku);
      return {
        kind: '광고 축소',
        sku: row.sku,
        acos: formatPercent(row.acos),
        break_even_acos: formatPercent(row.break_even_acos),
        ad_spend: formatUsd(row.ad_spend_usd),
        prev_ad_spend: report.previous === null ? NO_PREVIOUS_DATA : formatUsd(previous?.ad_spend_usd ?? 0),
        ad_loss: formatKrw(adLossKrw(row)),
        revenue_change: percentChange(changeRate(row.revenue_krw, previous?.revenue_krw ?? 0)),
        margin: formatPercent(row.margin),
      };
    }),
    ...overdue.map<AiAction>((row) => ({
      kind: '쿠팡 미납',
      sku: row.sku,
      expected_date: formatShortDate(row.expected_date),
      confirmed_qty: formatInt(row.confirmed_qty),
      received_qty: formatInt(row.received_qty),
      shortfall_qty: formatInt(row.shortfall_qty),
      days_overdue: formatDays(row.days_overdue),
    })),
  ];
}

export function toAiInput(report: WeeklyReport, trend: TrendPoint[]): AiInput {
  const previousRows = report.previous === null ? [] : report.prev_sku_rows;
  const previousBySku = new Map(previousRows.map((row) => [row.sku, row]));
  const recentWeeks = trend.slice(-MAX_TREND_WEEKS);
  const weeksWithCoupangRevenue = recentWeeks.filter((week) => week.coupang_revenue_krw > 0).length;

  return {
    week: formatWeek(report.week),
    prev_week: formatWeek(report.prev_week),
    kpis: kpiRows(report),
    trend: recentWeeks.map((point) => ({
      week: formatWeek({ start: point.week_start, end: addDays(point.week_start, 6) }),
      revenue: formatKrw(point.revenue_krw),
      amazon_revenue: formatKrw(point.amazon_revenue_krw),
      coupang_revenue: formatKrw(point.coupang_revenue_krw),
      profit: formatKrw(point.profit_krw),
    })),
    movers: moversOf(report, previousBySku),
    actions: actionsOf(report, previousBySku),
    coupang_weeks: `최근 ${recentWeeks.length}주 중 ${weeksWithCoupangRevenue}주`,
  };
}

function cleanCommentLine(line: string): string {
  let cleaned = line.trim();
  let previous: string;
  // 인라인 기호를 지운 뒤 드러난 줄 시작의 제목과 글머리도 정리한다.
  do {
    previous = cleaned;
    cleaned = cleaned
      .replace(/^#+\s*/, '')
      .replace(/^[*•] /, '- ')
      .replace(/\*\*|__|`/g, '')
      .trim();
  } while (cleaned !== previous);
  return cleaned;
}

export function cleanComment(text: string): string {
  return text
    .split(/\r\n|[\r\n\u0085\u2028\u2029\v\f]/)
    .map(cleanCommentLine)
    .flatMap((line) => NUMBERED_LINE_PREFIX.test(line) ? [line] : line.split(/(?<=다\.)\s+/))
    .map(cleanCommentLine)
    .filter((line) => line !== '')
    .join('\n');
}

function findSkuMatches(comment: string, skus: Iterable<string>): { sku: string; start: number; end: number }[] {
  const matches: { sku: string; start: number; end: number }[] = [];
  for (const sku of [...skus].sort((a, b) => b.length - a.length)) {
    if (sku === '') continue;
    const startsWithDigit = /^\d/.test(sku);
    const isNumericSku = /^\d+$/.test(sku);

    for (let start = comment.indexOf(sku); start !== -1; start = comment.indexOf(sku, start + 1)) {
      const end = start + sku.length;
      const before = comment.charAt(start - 1);
      const after = comment.charAt(end);
      if (/[A-Za-z0-9_$-]/.test(before) || /[A-Za-z0-9_(-]/.test(after)) continue;
      if (startsWithDigit && (before === ',' || before === '.')) continue;

      // 천 단위 숫자, 소수, 슬래시로 표시한 날짜와 단위가 붙은 수치는 그대로 둔다.
      if (isNumericSku) {
        const numberOrDateContinues = /^(?:,\d{3}|[./]\d)/.test(comment.slice(end));
        const followsDateSlash = before === '/' && /\d/.test(comment.charAt(start - 2));
        const hasUnit = /[원%일개주배건회명년월]/.test(after);
        if (numberOrDateContinues || followsDateSlash || hasUnit) continue;
      }

      if (matches.some((match) => start < match.end && match.start < end)) continue;
      matches.push({ sku, start, end });
    }
  }
  return matches.sort((a, b) => a.start - b.start);
}

export function findUnknownNumbers(comment: string, input: AiInput): string[] {
  const numberPattern = /\d+(?:,\d{3})*(?:\.\d+)?/g;
  const skus = new Set<string>();
  const allowed = new Set<string>();

  function collect(value: unknown): void {
    if (typeof value === 'string') {
      for (const number of value.match(numberPattern) ?? []) allowed.add(number);
    } else if (value !== null && typeof value === 'object') {
      for (const [key, field] of Object.entries(value)) {
        if (key === 'sku' && typeof field === 'string') skus.add(field);
        else collect(field);
      }
    }
  }

  collect(input);
  let text = '';
  let offset = 0;
  for (const { start, end } of findSkuMatches(comment, skus)) {
    text += `${comment.slice(offset, start)} `;
    offset = end;
  }
  text += comment.slice(offset);
  const numbers = text.replace(/^\d+[.)] /gm, '').match(numberPattern) ?? [];
  return [...new Set(numbers.filter((number) => !allowed.has(number)))];
}

export function actionLinesMatch(comment: string, input: AiInput): boolean {
  const skus = new Set([...input.movers, ...input.actions].map(({ sku }) => sku));
  let actionIndex = 0;
  for (const line of comment.split('\n')) {
    const prefix = NUMBERED_LINE_PREFIX.exec(line);
    if (prefix === null) {
      if (actionIndex > 0) return false;
      continue;
    }

    const action = input.actions[actionIndex];
    if (action === undefined) return false;
    const body = line.slice(prefix[0].length);
    if (actionReason(body, action.sku, actionTitle(action)).trim() === '') return false;
    const matches = findSkuMatches(body, skus);
    if (matches.some(({ sku }) => sku !== action.sku)) return false;
    actionIndex += 1;
  }
  return actionIndex === input.actions.length;
}

function actionTitle(action: AiAction): string {
  switch (action.kind) {
    case '발주': {
      const quantity = action.suggested_qty === DASH ? '' : `${action.suggested_qty}개 `;
      return `${quantity}발주`;
    }
    case '광고 축소':
      return '광고 축소';
    case '쿠팡 미납':
      return '쿠팡 입고 일정 확인';
  }
}

function withoutLeadingSku(reason: string, sku: string): string {
  if (sku === '' || !reason.startsWith(sku)) return reason;

  const afterSku = reason.slice(sku.length);
  const separator = /^(?:\s*[—–:-](?=\s|$)|(?:\s+상품)?[은는이가을를의도에와과:,]?(?=\s|$))\s*/.exec(afterSku);
  return separator === null ? reason : afterSku.slice(separator[0].length);
}

function actionReason(body: string, sku: string, title: string): string {
  const reason = withoutLeadingSku(body, sku);
  if (!reason.startsWith(title)) return reason;

  const afterTitle = reason.slice(title.length);
  if (/^[\s.—–:-]*$/.test(afterTitle)) return '';

  const separator = /^\s*[—–:-]\s*/.exec(afterTitle);
  return separator === null ? reason : afterTitle.slice(separator[0].length);
}

export function withActionHeads(comment: string, actions: AiAction[]): string {
  let actionIndex = 0;
  return comment.split('\n').map((line) => {
    const prefix = NUMBERED_LINE_PREFIX.exec(line);
    const action = actions[actionIndex];
    if (prefix === null || action === undefined) return line;

    actionIndex += 1;
    const title = actionTitle(action);
    const reason = actionReason(line.slice(prefix[0].length), action.sku, title);
    return `${actionIndex}. ${action.sku} ${title} — ${reason}`;
  }).join('\n');
}

export function productNames(report: WeeklyReport): Map<string, string> {
  const names = new Map<string, string>();
  for (const rows of [report.sku_rows, report.prev_sku_rows, report.reorder, report.ad_loss, report.overdue]) {
    for (const { sku, name } of rows) {
      if (name === null || names.has(sku)) continue;
      const singleLine = name
        .replace(/[\s\u0085]+/g, (whitespace) => /[\r\n\u0085\u2028\u2029\v\f]/.test(whitespace) ? ' ' : whitespace)
        .trim();
      if (singleLine !== '') names.set(sku, singleLine);
    }
  }
  return names;
}

export function withProductNames(comment: string, names: Map<string, string>): string {
  const remainingNames = new Map(names);
  let result = '';
  let offset = 0;
  for (const { sku, end } of findSkuMatches(comment, names.keys())) {
    const name = remainingNames.get(sku);
    if (name === undefined) continue;
    result += `${comment.slice(offset, end)}(${name})`;
    offset = end;
    remainingNames.delete(sku);
  }
  return result + comment.slice(offset);
}
