// 건물 정보 칸 실자료 점검: 건축물대장 API 가 표제부를 빼고 주는 필지가 "건물 없음"으로 보이지 않는지,
// 동마다 층별 합계가 연면적과 맞는지(층별 자료 섞임) 센다. 공공데이터포털이 열리는 곳(운영·미리보기 주소)에 대고 돌린다.
//   node scripts/check-building-outline.mjs https://bethestar.vercel.app
// 미리보기는 Vercel 로그인이 필요해 브라우저 콘솔에서 같은 요청을 돌린다.
const BASE = (process.argv[2] ?? "https://bethestar.vercel.app").replace(/\/$/, "");
/** [이름, PNU, 기대] — need: 건물 1동 이상, outline: 표제부 없이 기본개요·층별개요로 세운 줄이어야 함 */
const CASES = [
  ["수원 인계동 946-6 (표제부 0건)", "4111514100109460006", { outline: true }],
  ["수원 인계동 952 (표제부 0건)", "4111514100109520000", { outline: true }],
  ["수원 인계동 1043-9 (표제부 0건)", "4111514100110430009", { outline: true }],
  ["수원 인계동 1111 수원시청 (총괄표제부만)", "4111514100111110000", { outline: true }],
  ["수원 인계동 1173 (22자리 관리번호, 55동)", "4111514100111730000", { outline: false }],
  ["서울 대치동 316 은마 (31동)", "1168010600103160000", { outline: false }],
];
const excluded = (f) => f.areaExcluded || /연면적\s*제외/.test(`${f.purpose} ${f.etcPurpose}`);
let bad = 0;
for (const [label, pnu, want] of CASES) {
  const r = await fetch(`${BASE}/api/realty/building?pnu=${pnu}&floors=1&_=${Date.now()}`).then((x) => x.json());
  const b = r.buildings?.data ?? [];
  const f = r.floors?.data ?? [];
  const pks = new Set(b.map((x) => x.pk));
  let match = 0;
  for (const x of b) {
    const sum = f.filter((y) => y.pk === x.pk && !excluded(y)).reduce((a, y) => a + (y.area ?? 0), 0);
    if (x.totalArea !== null && Math.abs(sum - x.totalArea) <= 1) match++;
  }
  const outline = b.filter((x) => x.fromOutline).length;
  const problems = [];
  if (r.buildings?.source !== "live") problems.push(`조회 ${r.buildings?.source} ${r.buildings?.message ?? ""}`);
  if (!b.length) problems.push("건물 0동");
  if (pks.size !== b.length) problems.push(`관리번호 겹침 ${b.length - pks.size}`);
  if (match !== b.length) problems.push(`층 합계 불일치 ${b.length - match}`);
  if (want.outline !== outline > 0) problems.push(`기본개요 줄 ${outline}`);
  if (problems.length) bad++;
  console.log(`${problems.length ? "✗" : "✓"} ${label}: ${b.length}동, 층 합계 일치 ${match}/${b.length}${problems.length ? ` — ${problems.join(", ")}` : ""}`);
  await new Promise((z) => setTimeout(z, 1500)); // 공공데이터포털 초당 한도
}
console.log(bad ? `문제 ${bad}건` : "문제 0건");
process.exit(bad ? 1 : 0);
