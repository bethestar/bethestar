// 연도별 세법 개정(/tax/changes)의 날짜 판정 점검: 견주는 창의 첫날, 조문 칩 날짜 고르기, 시행 전·후 가르기.
// 실행: npm run lawchg:check
import { pickChipDate, shiftDay, windowStart } from "../src/lib/lawChangeTargets.ts";

let fail = 0;
let n = 0;
function eq(name: string, got: unknown, want: unknown) {
  n++;
  if (got !== want) {
    fail++;
    console.log(`✗ ${name}: ${String(got)} ≠ ${String(want)}`);
  }
}

// 창 첫날: 2026년에는 내일, 2026-12-31부터는 2027-01-01로 고정(시행된 개정이 빠지지 않고 저장 키가 그대로)
eq("창 12/22", windowStart("20261222"), "20261223");
eq("창 12/30", windowStart("20261230"), "20261231");
eq("창 12/31", windowStart("20261231"), "20270101");
eq("창 1/1", windowStart("20270101"), "20270101");
eq("창 1/2", windowStart("20270102"), "20270101");
eq("창 2028", windowStart("20280615"), "20270101");
// 기준판 = 창 첫날 전날까지 시행된 판
eq("기준 전날 2027", shiftDay(windowStart("20270301"), -1), "20261231");
eq("기준 전날 12/22", shiftDay(windowStart("20261222"), -1), "20261222");
eq("하루 더하기 윤년", shiftDay("20280228", 1), "20280229");
eq("하루 빼기 해 넘김", shiftDay("20270101", -1), "20261231");

// 칩 날짜: 시행 전 날짜가 있으면 가장 이른 시행예정일, 모두 지났으면 가장 최근 시행일
const pick = (dates: string[], today: string) => dates.reduce<string | undefined>((c, d) => pickChipDate(c, d, today), undefined);
eq("칩 모두 시행 전", pick(["20270101", "20280101"], "20261222"), "20270101");
eq("칩 하나 지남", pick(["20270101", "20280101"], "20270301"), "20280101");
eq("칩 모두 지남", pick(["20270101", "20270309"], "20271231"), "20270309");
eq("칩 시행일 당일은 시행됨", pick(["20270101", "20280101"], "20270101"), "20280101");
eq("칩 순서 무관", pick(["20280101", "20270101"], "20261222"), "20270101");
eq("칩 순서 무관(지남)", pick(["20270309", "20270101"], "20271231"), "20270309");

console.log(`연도별 세법 개정 날짜 점검: ${n - fail}/${n} 통과`);
if (fail) process.exit(1);
