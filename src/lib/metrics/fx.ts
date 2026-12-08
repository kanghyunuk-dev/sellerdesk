export function toKrw(usd: number, fxKrwPerUsd: number): number {
  const amountKrw = Number((usd * fxKrwPerUsd).toFixed(6));
  const roundedKrw = Math.sign(amountKrw) * Math.round(Math.abs(amountKrw));
  return roundedKrw === 0 ? 0 : roundedKrw;
}
