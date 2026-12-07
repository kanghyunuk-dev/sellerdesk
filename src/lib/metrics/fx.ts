export function toKrw(usd: number, fxKrwPerUsd: number): number {
  return Math.round(usd * fxKrwPerUsd);
}
