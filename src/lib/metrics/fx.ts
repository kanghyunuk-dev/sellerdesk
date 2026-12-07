export function toKrw(usd: number, fxKrwPerUsd: number): number {
  const roundedKrw = Math.round(usd * fxKrwPerUsd);
  return roundedKrw === 0 ? 0 : roundedKrw;
}
