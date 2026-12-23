// 연도별 세법 개정 실자료 점검 (법제처 API가 열리는 PC에서): npm run lawchg:live
// 1) 오늘 목록의 2027년 이후 조문이 시행일 뒤(2027-03-01·2028-03-01로 가정)에도 그대로 남는지
// 2) 조문 칩: 오늘은 시행예정 날짜, 시행 뒤에는 가장 최근 시행일(2027 개정)로 바뀌는지
// 3) 각 조문 딥링크(d·law·a)가 같은 조문(조 번호·제목)의 비교를 여는지, 법령 링크가 그 법령 화면인지
import { getChangeDetail, getChangeIndex, getUpcomingChips, koreaYmd } from "../src/lib/lawChanges.ts";
import { FIRST_DAY } from "../src/lib/lawChangeTargets.ts";

const today = koreaYmd();
const LATER = ["20270301", "20280301"];
const key = (lawId: string, date: string, anchor: string) => `${lawId}|${date}|${anchor}`;
let fail = 0;
const bad = (m: string) => {
  fail++;
  console.log("✗ " + m);
};

for (const g of ["tax", "realty"] as const) {
  const now = await getChangeIndex(g, 280_000, today);
  if (now.pending) bad(`${g} 오늘 목록 준비 중(다시 실행)`);
  const nowKeys = new Map<string, string>();
  for (const d of now.dates) for (const doc of d.docs) for (const a of doc.articles) if (d.date >= FIRST_DAY) nowKeys.set(key(doc.lawId, d.date, a.anchor), `${doc.name} ${a.label}`);
  console.log(`[${g}] 오늘(${today}) 2027년 이후 조문 ${nowKeys.size}개, 시행일 ${now.dates.map((d) => d.date).join(",")}`);
  for (const day of LATER) {
    const later = await getChangeIndex(g, 280_000, day);
    if (later.pending) bad(`${g} ${day} 목록 준비 중(다시 실행)`);
    const laterKeys = new Set<string>();
    for (const d of later.dates) for (const doc of d.docs) for (const a of doc.articles) laterKeys.add(key(doc.lawId, d.date, a.anchor));
    const missing = [...nowKeys].filter(([k]) => !laterKeys.has(k));
    console.log(`  ${day} 가정: 조문 ${laterKeys.size}개, 오늘 목록 중 빠진 조문 ${missing.length}개`);
    for (const [, n] of missing.slice(0, 10)) bad(`${g} ${day}에 빠짐: ${n}`);
  }
  // 딥링크·법령 링크
  let ok = 0;
  let n = 0;
  for (const d of now.dates) {
    for (const doc of d.docs) {
      if (!/^\/(tax|other-laws)\//.test(doc.href) && !doc.href.includes("law.go.kr")) bad(`${doc.name} 법령 링크 이상: ${doc.href}`);
      for (const a of doc.articles) {
        n++;
        const det = await getChangeDetail(doc.lawId, d.date, a.anchor, 60_000, today).catch(() => null);
        if (det && det.label === a.label && det.title === a.title && det.date === d.date) ok++;
        else bad(`딥링크 불일치 ${doc.name} ${d.date} ${a.label}: ${det ? `${det.label} ${det.title}` : "열리지 않음"}`);
      }
    }
  }
  console.log(`  딥링크 ${n}개 중 같은 조문 ${ok}개`);
  // 칩
  const lawIds = [...new Set(now.dates.flatMap((d) => d.docs.map((x) => x.lawId)))];
  for (const id of lawIds) {
    const a = await getUpcomingChips(id, 60_000, today);
    const b = await getUpcomingChips(id, 60_000, "20280301");
    const keysA = Object.keys(a.chips);
    const lost = keysA.filter((k) => a.chips[k] >= FIRST_DAY && !b.chips[k]);
    const wrongNow = keysA.filter((k) => a.chips[k] <= today);
    console.log(`  칩 ${id}: 오늘 ${keysA.length}개(시행예정이 아닌 칩 ${wrongNow.length}) → 2028-03-01 가정 ${Object.keys(b.chips).length}개, 사라진 칩 ${lost.length}`);
    if (wrongNow.length) bad(`칩 ${id} 오늘인데 지난 날짜 ${wrongNow.length}개`);
    if (lost.length) bad(`칩 ${id} 시행 뒤 사라짐 ${lost.slice(0, 5).join(",")}`);
  }
}
console.log(fail ? `문제 ${fail}건` : "문제 0건");
process.exit(fail ? 1 : 0);
