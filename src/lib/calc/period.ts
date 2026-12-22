/** 보유기간 세기(초일 산입). 근거는 ltcg.ts 머리말 */

/** from 의 n년 뒤 같은 날. 그 달에 그 날이 없으면 null */
export function sameDayAfter(from: string, n: number): { date: string | null; monthEnd: string } {
  const [y, m, d] = from.split("-").map(Number);
  const last = new Date(Date.UTC(y + n, m, 0)).getUTCDate();
  const pre = `${y + n}-${String(m).padStart(2, "0")}-`;
  return { date: d <= last ? pre + String(d).padStart(2, "0") : null, monthEnd: pre + last };
}

/** 취득일을 첫날로 세어 n년이 꽉 차는 날(만료일). 민법 제160조: 해당일 전날, 해당일이 없으면 그 달 말일 */
export function holdFullDate(acq: string, n: number): string {
  const { date, monthEnd } = sameDayAfter(acq, n);
  if (!date) return monthEnd;
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

/** 보유기간의 꽉 찬 햇수(초일 산입). 양도일이 앞서면 0 */
export function holdYears(acq: string, sale: string): number {
  if (sale < acq) return 0;
  let n = Number(sale.slice(0, 4)) - Number(acq.slice(0, 4)) + 1;
  while (n > 0 && holdFullDate(acq, n) > sale) n--;
  return n;
}
